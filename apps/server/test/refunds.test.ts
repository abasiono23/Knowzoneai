import { beforeEach, describe, expect, it, vi } from 'vitest';

import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import { billingUpkeep } from '../src/services/billing.js';
import { http, signIn } from './helpers.js';

/**
 * The refund policy and what guards it: an automatic refund only for an account's first-ever payment,
 * its credits taken back, one refund however many requests arrive at once, and payments that turn up late.
 * Flutterwave is a fake that keeps transactions in memory and can be told to fail or to answer slowly.
 */
const flw = vi.hoisted(() => ({
  tx: new Map<string, { id: string; amount: number; currency: string; status: string }>(),
  refunds: [] as { id: string; amount: number }[],
  refundFails: false,
  refundDelay: 0,
  verified: [] as string[],
}));

vi.mock('../src/services/flutterwave.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/flutterwave.js')>();
  return {
    ...real,
    flutterwaveConfigured: () => true,
    hostedPayment: vi.fn(async (i: { reference: string; amount: number; currency: string }) => {
      flw.tx.set(i.reference, { id: String(5000 + flw.tx.size), amount: i.amount, currency: i.currency, status: 'pending' });
      return { link: `https://checkout.flutterwave.com/v3/hosted/pay/${i.reference}` };
    }),
    verify: vi.fn(async (ref: string) => {
      flw.verified.push(ref);
      const t = flw.tx.get(ref);
      return t ? { id: t.id, status: t.status, amount: t.amount, currency: t.currency, method: 'card' } : null;
    }),
    refund: vi.fn(async (id: string, amount: number) => {
      if (flw.refundDelay) await new Promise((r) => setTimeout(r, flw.refundDelay));
      if (flw.refundFails) throw new real.FlutterwaveRejected('/refund', 'Insufficient balance');
      flw.refunds.push({ id, amount });
      return { status: 'completed' };
    }),
  };
});

beforeEach(() => {
  flw.tx.clear();
  flw.refunds.length = 0;
  flw.verified.length = 0;
  flw.refundFails = false;
  flw.refundDelay = 0;
});

type As = Awaited<ReturnType<typeof signIn>>['as'];
const checkout = (as: As, body: object = {}) =>
  as.post('/me/billing/checkout', { plan: 'PLUS', period: 'month', method: { type: 'card', label: 'Card' }, ...body });

/** Checks out and pays: a paid payment, plan on. */
async function buy(as: As, body: object = {}) {
  const { payment } = (await checkout(as, body).expect(201)).body;
  flw.tx.get(payment.reference)!.status = 'successful';
  const done = (await as.post('/me/billing/confirm', { id: payment.id }).expect(200)).body;
  expect(done.payment.status).toBe('paid');
  return payment as { id: string; reference: string };
}
const askRefund = (as: As, paymentId: string) => as.post('/me/billing/support', { topic: 'refund', paymentId, message: 'Changed my mind' });
const userOf = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });

describe('automatic refunds: the first-ever payment only', () => {
  it('refunds the first payment and takes back the credits it gave, with a ledger entry', async () => {
    const { as, sub } = await signIn();
    const before = (await userOf(sub)).aiCredits;
    const payment = await buy(as);
    expect((await userOf(sub)).aiCredits).toBe(before + 60);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ creditsGranted: 60 });

    const r = (await askRefund(as, payment.id).expect(201)).body;
    expect(r.ticket).toMatchObject({ status: 'resolved', resolution: expect.stringContaining('Refund approved') });
    expect(flw.refunds).toEqual([{ id: flw.tx.get(payment.reference)!.id, amount: 5000 }]);
    expect(r.user).toMatchObject({ plan: 'FREE', aiCredits: before });
    expect(r.billing.payments[0].status).toBe('refunded');
    expect(await prisma.creditEntry.findFirst({ where: { userId: sub, reason: 'refund' } })).toMatchObject({ credits: -60 });
  });

  it('takes back only what is left: credits never go below zero', async () => {
    const { as, sub } = await signIn();
    const payment = await buy(as);
    // Most of the credits are already spent.
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: 7 } });
    const r = (await askRefund(as, payment.id).expect(201)).body;
    expect(r.ticket.status).toBe('resolved');
    expect(r.user.aiCredits).toBe(0);
    expect(await prisma.creditEntry.findFirst({ where: { userId: sub, reason: 'refund' } })).toMatchObject({ credits: -7 });
  });

  it('sends a later payment to staff: no automatic refund after a first one was ever paid', async () => {
    const { as, sub } = await signIn();
    const first = await buy(as);
    await askRefund(as, first.id).expect(201);
    expect(flw.refunds).toHaveLength(1);

    // Buy again and ask again: the buy-refund-repeat loop ends here.
    const second = await buy(as);
    const credits = (await userOf(sub)).aiCredits;
    const r = (await askRefund(as, second.id).expect(201)).body;
    expect(r.ticket).toMatchObject({ status: 'open', paymentId: second.id, resolution: expect.stringContaining('2 working days') });
    expect(flw.refunds).toHaveLength(1);
    expect(r.user).toMatchObject({ plan: 'PLUS', aiCredits: credits });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({ status: 'paid' });
    // It is in the staff queue.
    expect(await prisma.billingTicket.count({ where: { userId: sub, topic: 'refund', status: 'open' } })).toBe(1);
  });

  it('sends a first payment older than 7 days, and a renewal, to staff', async () => {
    const { as } = await signIn();
    const payment = await buy(as);
    await prisma.payment.update({ where: { id: payment.id }, data: { paidAt: new Date(Date.now() - 8 * 86_400_000) } });
    expect((await askRefund(as, payment.id).expect(201)).body.ticket.status).toBe('open');
    await prisma.payment.update({ where: { id: payment.id }, data: { paidAt: new Date(), renewal: true } });
    expect((await askRefund(as, payment.id).expect(201)).body.ticket.status).toBe('open');
    expect(flw.refunds).toHaveLength(0);
  });

  it('pays one refund however many requests arrive at once', async () => {
    const { as, sub } = await signIn();
    const before = (await userOf(sub)).aiCredits;
    const payment = await buy(as);
    flw.refundDelay = 150;
    const answers = await Promise.all(Array.from({ length: 6 }, () => askRefund(as, payment.id).expect(201)));
    expect(flw.refunds).toHaveLength(1);
    expect(answers.filter((a) => a.body.ticket.status === 'resolved')).toHaveLength(1);
    // The credits came back off once, not six times.
    expect((await userOf(sub)).aiCredits).toBe(before);
    expect(await prisma.creditEntry.count({ where: { userId: sub, reason: 'refund' } })).toBe(1);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: 'refunded' });
  });

  it('puts the payment back to paid, with a ticket for staff, when Flutterwave refuses', async () => {
    const { as, sub } = await signIn();
    const payment = await buy(as);
    const credits = (await userOf(sub)).aiCredits;
    flw.refundFails = true;
    const r = (await askRefund(as, payment.id).expect(201)).body;
    expect(r.ticket).toMatchObject({ status: 'open', resolution: expect.stringContaining('process your refund') });
    expect(r.user).toMatchObject({ plan: 'PLUS', aiCredits: credits });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: 'paid', refundedAt: null, refundClaimedAt: null });
    expect(await prisma.creditEntry.count({ where: { userId: sub, reason: 'refund' } })).toBe(0);
    // Once Flutterwave works again the same payment can still be refunded.
    flw.refundFails = false;
    expect((await askRefund(as, payment.id).expect(201)).body.ticket.status).toBe('resolved');
    expect(flw.refunds).toHaveLength(1);
  });

  it('shows a refund in flight as paid, and hands one that never finished to staff', async () => {
    const { as, sub } = await signIn();
    const payment = await buy(as);
    // The server stopped between claiming the refund and hearing from Flutterwave.
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'refunding', refundClaimedAt: new Date(Date.now() - 20 * 60_000) } });
    expect((await as.get('/me/billing').expect(200)).body.billing.payments[0].status).toBe('paid');
    // Claimed means claimed: asking again doesn't refund it.
    expect((await askRefund(as, payment.id).expect(201)).body.ticket.status).toBe('open');
    expect(flw.refunds).toHaveLength(0);
    await prisma.billingTicket.deleteMany({ where: { userId: sub } });
    await billingUpkeep();
    await billingUpkeep();
    const tickets = await prisma.billingTicket.findMany({ where: { userId: sub } });
    expect(tickets).toHaveLength(1);
    expect(tickets[0]).toMatchObject({ topic: 'refund', status: 'open', paymentId: payment.id });
  });

  it('doesn’t free a promo code again when its payment is refunded', async () => {
    const { as } = await signIn();
    expect((await as.post('/me/billing/promo', { code: 'exam25', period: 'month' }).expect(200)).body.promo.percent).toBe(25);
    const payment = await buy(as, { promo: 'EXAM25' });
    expect((await as.post('/me/billing/promo', { code: 'EXAM25', period: 'month' }).expect(409)).body.reason).toBe('promo-used');
    expect((await askRefund(as, payment.id).expect(201)).body.ticket.status).toBe('resolved');
    // Refunded, and the "first payment" discount is still used up.
    expect((await as.post('/me/billing/promo', { code: 'EXAM25', period: 'month' }).expect(409)).body.reason).toBe('promo-used');
    expect((await checkout(as, { promo: 'EXAM25' }).expect(409)).body.reason).toBe('promo-used');
  });
});

describe('payments that arrive late', () => {
  const giveUp = async (id: string) => {
    await prisma.payment.update({ where: { id }, data: { createdAt: new Date(Date.now() - 26 * 3_600_000) } });
    await billingUpkeep();
    return prisma.payment.findUniqueOrThrow({ where: { id } });
  };

  it('honours a payment that was given up on, when the learner checks again', async () => {
    const { as, sub } = await signIn();
    const before = (await userOf(sub)).aiCredits;
    const { payment } = (await checkout(as).expect(201)).body;
    expect(await giveUp(payment.id)).toMatchObject({ status: 'failed', failedBy: 'stale' });
    // Still not paid: checking again changes nothing.
    expect((await as.post('/me/billing/confirm', { id: payment.id }).expect(200)).body.payment.status).toBe('failed');

    // The bank transfer lands two days later.
    flw.tx.get(payment.reference)!.status = 'successful';
    const done = (await as.post('/me/billing/confirm', { id: payment.id }).expect(200)).body;
    expect(done.payment.status).toBe('paid');
    expect(done.payment.failureReason).toBeUndefined();
    expect(done.user).toMatchObject({ plan: 'PLUS', aiCredits: before + 60 });
    // And only once.
    await as.post('/me/billing/confirm', { id: payment.id }).expect(200);
    expect((await userOf(sub)).aiCredits).toBe(before + 60);
  });

  it('honours it when Flutterwave’s notice arrives', async () => {
    (config as { FLW_SECRET_HASH?: string }).FLW_SECRET_HASH = 'test-hash';
    const { as, sub } = await signIn();
    const { payment } = (await checkout(as).expect(201)).body;
    await giveUp(payment.id);
    flw.tx.get(payment.reference)!.status = 'successful';
    await http().post('/webhooks/flutterwave').set('verif-hash', 'test-hash').send({ event: 'charge.completed', data: { tx_ref: payment.reference } }).expect(200);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: 'paid', failedBy: null, creditsGranted: 60 });
    expect((await userOf(sub)).plan).toBe('PLUS');
  });

  it('never reopens a payment Flutterwave itself said failed, or one that couldn’t be started', async () => {
    const { as, sub } = await signIn();
    const { payment } = (await checkout(as).expect(201)).body;
    flw.tx.get(payment.reference)!.status = 'failed';
    expect((await as.post('/me/billing/confirm', { id: payment.id }).expect(200)).body.payment.status).toBe('failed');
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ failedBy: 'provider' });

    // Even if Flutterwave later says otherwise for that reference, it isn't asked.
    flw.tx.get(payment.reference)!.status = 'successful';
    flw.verified.length = 0;
    expect((await as.post('/me/billing/confirm', { id: payment.id }).expect(200)).body.payment.status).toBe('failed');
    expect(flw.verified).toEqual([]);
    expect((await userOf(sub)).plan).toBe('FREE');
  });

  it('leaves given-up payments alone in the hourly upkeep: only a notice or a check looks again', async () => {
    const { as } = await signIn();
    const { payment } = (await checkout(as).expect(201)).body;
    await giveUp(payment.id);
    flw.verified.length = 0;
    await billingUpkeep();
    expect(flw.verified).toEqual([]);
  });
});
