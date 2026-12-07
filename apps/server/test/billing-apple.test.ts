import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import type { AppleNotification, AppleSubscription } from '../src/services/apple-store.js';
import { billingUpkeep } from '../src/services/billing.js';
import { http, signIn } from './helpers.js';

// Apple is replaced with a fake that keeps subscriptions in memory, so no test ever calls Apple.
// The webhook's signature check (decodeNotification) and the "Apple says no" error are the real ones.
const apple = vi.hoisted(() => ({
  subs: new Map<string, AppleSubscription>(),
  down: false,
}));

vi.mock('../src/services/apple-store.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/apple-store.js')>();
  const find = (id: string) =>
    [...apple.subs.values()].find((s) => s.transactionId === id || s.originalTransactionId === id);
  return {
    ...real,
    appleIapConfigured: () => true,
    getSubscriptionStatus: vi.fn(async (transactionId: string) => {
      if (apple.down) throw new Error('Apple 503: backend error');
      const s = find(transactionId);
      if (!s) throw new real.AppleRejected(404, 'Apple 404: transaction not found');
      return { ...s };
    }),
    decodeNotification: vi.fn(async (signedPayload: string): Promise<AppleNotification> => {
      // Tests send a plain JSON string; a forged/unreadable one is 'bad-signature'.
      if (signedPayload === 'bad-signature') throw new real.AppleRejected(400, 'Signature does not match');
      return JSON.parse(signedPayload) as AppleNotification;
    }),
  };
});

// Flutterwave must never be reached from these tests either.
vi.mock('../src/services/flutterwave.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/services/flutterwave.js')>()),
  flutterwaveConfigured: () => true,
  hostedPayment: vi.fn(async () => ({ link: 'https://checkout.flutterwave.com/v3/hosted/pay/test' })),
  verify: vi.fn(async () => null),
  refund: vi.fn(async () => ({ status: 'completed' })),
}));

const DAY = 86_400_000;
const BUNDLE = 'ai.knowzone.app';

/** A subscription as Apple would describe it: Plus monthly, active, bought by `accountId`. */
function subscription(accountId: string | null, over: Partial<AppleSubscription> = {}) {
  const original = `${2_000_000_000 + apple.subs.size}`;
  const s: AppleSubscription = {
    status: 1,
    productId: 'knowzone_plus_month',
    transactionId: original,
    originalTransactionId: original,
    expiresAt: Date.now() + 30 * DAY,
    autoRenew: true,
    bundleId: BUNDLE,
    accountId,
    environment: 'Production',
    revoked: false,
    price: { amount: 500000, currency: 'NGN' },
    ...over,
  };
  apple.subs.set(s.originalTransactionId, s);
  return s;
}

/** An App Store Server Notification as our mock decodes it. */
const push = (s: AppleSubscription, notificationType: string, subtype?: string) =>
  http()
    .post('/webhooks/apple')
    .send({
      signedPayload: JSON.stringify({
        notificationType,
        subtype,
        transactionId: s.transactionId,
        bundleId: s.bundleId,
        environment: s.environment,
      } satisfies AppleNotification),
    });

const account = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });
const sub = (userId: string) => prisma.subscription.findUnique({ where: { userId } });

beforeEach(() => {
  apple.subs.clear();
  apple.down = false;
});

describe('buying in the iOS app', () => {
  it('unlocks the plan once Apple confirms, with the first month’s credits and a receipt', async () => {
    const { as, sub: userId } = await signIn();
    const before = (await account(userId)).aiCredits;
    const s = subscription(userId);

    const res = await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    expect(res.body).toMatchObject({ status: 'active', acknowledged: false });
    expect(res.body.user).toMatchObject({ plan: 'PLUS', aiCredits: before + 60 });
    expect(res.body.payment).toMatchObject({
      status: 'paid',
      provider: 'apple_app_store',
      plan: 'PLUS',
      period: 'month',
      amount: 5000,
      currency: 'NGN',
      reference: s.transactionId,
      method: { type: 'store', label: 'App Store' },
    });

    const { body } = await as.get('/me/billing').expect(200);
    expect(body.billing.subscription).toMatchObject({
      plan: 'PLUS',
      period: 'month',
      status: 'active',
      provider: 'apple_app_store',
      autoRenew: true,
      currentPeriodEnd: s.expiresAt,
    });
    expect(body.billing.payments).toHaveLength(1);
  });

  it('maps each product id to its plan and period', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId, {
      productId: 'knowzone_pro_year',
      expiresAt: Date.now() + 365 * DAY,
      price: { amount: 7700000, currency: 'NGN' },
    });
    const res = await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    expect(res.body.user.plan).toBe('PRO');
    expect(res.body.payment).toMatchObject({ plan: 'PRO', period: 'year', amount: 77000 });
    expect(res.body.billing.subscription.period).toBe('year');
  });

  it('is safe to send twice: one receipt, one set of credits', async () => {
    const { as, sub: userId } = await signIn();
    const before = (await account(userId)).aiCredits;
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    // …and Apple's own notification about the same transaction changes nothing more.
    await push(s, 'SUBSCRIBED').expect(200);
    expect((await account(userId)).aiCredits).toBe(before + 60);
    expect(await prisma.payment.count({ where: { userId } })).toBe(1);
  });

  it('refuses a subscription bought for another account, and a transaction already linked to one', async () => {
    const buyer = await signIn({ email: 'buyer@example.com' });
    const other = await signIn({ email: 'other@example.com' });
    const owned = subscription(buyer.sub);

    const res = await other.as.post('/me/billing/apple/verify', { transactionId: owned.transactionId });
    expect(res.status).toBe(409);
    expect(res.body.reason).toBe('store-other-account');
    expect((await account(other.sub)).plan).toBe('FREE');

    // A subscription without an account token goes to whoever claims it first, and nobody else after.
    const loose = subscription(null);
    await buyer.as.post('/me/billing/apple/verify', { transactionId: loose.transactionId }).expect(200);
    await other.as.post('/me/billing/apple/verify', { transactionId: loose.transactionId }).expect(409);
    expect((await account(other.sub)).plan).toBe('FREE');
  });

  it('refuses a transaction Apple doesn’t know, and a product that isn’t a plan', async () => {
    const { as, sub: userId } = await signIn();
    const unknown = await as.post('/me/billing/apple/verify', { transactionId: 'made-up-999' });
    expect(unknown.status).toBe(400);
    expect(unknown.body.reason).toBe('store-invalid');

    const odd = subscription(userId, { productId: 'coins_100' });
    const notPlan = await as.post('/me/billing/apple/verify', { transactionId: odd.transactionId });
    expect(notPlan.status).toBe(400);
    expect((await account(userId)).plan).toBe('FREE');
    expect(await prisma.payment.count()).toBe(0);
  });

  it('doesn’t unlock a subscription that is expired or on hold', async () => {
    const { as, sub: userId } = await signIn();
    for (const status of [2, 3, 5]) {
      const s = subscription(userId, { status, expiresAt: Date.now() - 1000 });
      const r = await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
      expect(r.body.status).toBe('inactive');
      expect(r.body.user.plan).toBe('FREE');
    }
  });

  it('says so when Apple can’t be reached', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    apple.down = true;
    const res = await as.post('/me/billing/apple/verify', { transactionId: s.transactionId });
    expect(res.status).toBe(502);
    expect((await account(userId)).plan).toBe('FREE');
  });

  it('needs a signed-in account', async () => {
    await http().post('/me/billing/apple/verify').send({ transactionId: 'x' }).expect(401);
    await http().post('/me/billing/apple/restore').send({ transactions: [] }).expect(401);
  });
});

describe('Apple’s notifications', () => {
  it('refuses a notification whose signature isn’t Apple’s', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);

    await http().post('/webhooks/apple').send({ signedPayload: 'bad-signature' }).expect(401);
    await http().post('/webhooks/apple').send({}).expect(200); // nothing to do, not an error
    expect((await account(userId)).plan).toBe('PLUS');
  });

  it('renews: a new receipt and a later end date, without a second first-month credit grant', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    const credits = (await account(userId)).aiCredits;

    // A renewal keeps the original id but charges a new transaction id and moves the end date out.
    s.transactionId = `${Number(s.originalTransactionId) + 500}`;
    s.expiresAt = s.expiresAt! + 30 * DAY;
    apple.subs.set(s.originalTransactionId, s);
    await push(s, 'DID_RENEW').expect(200);
    await push(s, 'DID_RENEW').expect(200); // delivered at least once

    const s2 = await sub(userId);
    expect(s2).toMatchObject({ status: 'active', plan: 'PLUS', provider: 'apple_app_store', autoRenew: true });
    expect(s2!.currentPeriodEnd.getTime()).toBe(s.expiresAt);
    const payments = await prisma.payment.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    expect(payments.map((x) => [x.renewal, x.status])).toEqual([
      [false, 'paid'],
      [true, 'paid'],
    ]);
    expect((await account(userId)).aiCredits).toBe(credits);
  });

  it('auto-renew off keeps the plan until the paid time ends; expiry moves the account to Free and says so', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);

    s.autoRenew = false;
    await push(s, 'DID_CHANGE_RENEWAL_STATUS', 'AUTO_RENEW_DISABLED').expect(200);
    expect(await sub(userId)).toMatchObject({ status: 'cancelled', autoRenew: false, plan: 'PLUS' });
    expect((await account(userId)).plan).toBe('PLUS');

    s.status = 2;
    s.expiresAt = Date.now() - 1000;
    await push(s, 'EXPIRED').expect(200);
    expect(await sub(userId)).toMatchObject({ status: 'expired' });
    expect((await account(userId)).plan).toBe('FREE');
    const inbox = await prisma.notification.findMany({ where: { userId } });
    expect(inbox.some((n) => n.template === 'subscriptionExpired')).toBe(true);
  });

  it('a refund ends the plan and marks the receipt refunded', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);

    s.status = 5;
    s.revoked = true;
    s.expiresAt = Date.now() - 1000;
    await push(s, 'REFUND').expect(200);
    expect((await account(userId)).plan).toBe('FREE');
    expect(await prisma.payment.findFirstOrThrow({ where: { userId } })).toMatchObject({ status: 'refunded' });
  });

  it('ignores a notice for another app, and asks for a retry only when Apple is down', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);

    // Another app's bundle id: ignored even though the transaction is real.
    await http()
      .post('/webhooks/apple')
      .send({ signedPayload: JSON.stringify({ notificationType: 'EXPIRED', transactionId: s.transactionId, bundleId: 'com.someone.else' }) })
      .expect(200);
    expect((await account(userId)).plan).toBe('PLUS');

    s.status = 2;
    s.expiresAt = Date.now() - 1000;
    apple.down = true;
    await push(s, 'EXPIRED').expect(503);
    expect((await account(userId)).plan).toBe('PLUS');
    apple.down = false;
    await push(s, 'EXPIRED').expect(200);
    expect((await account(userId)).plan).toBe('FREE');
  });
});

describe('restore, upkeep, and living next to Flutterwave', () => {
  it('restores what the Apple ID owns onto the account that bought it', async () => {
    const { as, sub: userId } = await signIn();
    const nothing = await as.post('/me/billing/apple/restore', { transactions: [] }).expect(200);
    expect(nothing.body).toMatchObject({ restored: false, otherAccount: false });

    const s = subscription(userId);
    const res = await as
      .post('/me/billing/apple/restore', {
        transactions: [{ transactionId: 'made-up-404' }, { transactionId: s.transactionId }],
      })
      .expect(200);
    expect(res.body).toMatchObject({ restored: true, otherAccount: false });
    expect(res.body.user.plan).toBe('PLUS');

    // Someone else on the same device doesn't get the plan.
    const other = await signIn({ email: 'other@example.com' });
    const no = await other.as
      .post('/me/billing/apple/restore', { transactions: [{ transactionId: s.transactionId }] })
      .expect(200);
    expect(no.body).toMatchObject({ restored: false, otherAccount: true });
    expect(no.body.user.plan).toBe('FREE');
  });

  it('sends cancel and a second payment to the App Store instead of doing them here', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);

    const cancel = await as.post('/me/billing/cancel', { reason: 'price' });
    expect(cancel.status).toBe(409);
    expect(cancel.body.reason).toBe('store-managed');
    const pay = await as.post('/me/billing/checkout', { plan: 'PRO', period: 'month', method: { type: 'card', label: 'Card' } });
    expect(pay.status).toBe(409);
    expect(await sub(userId)).toMatchObject({ status: 'active', plan: 'PLUS' });
  });

  it('the hourly upkeep asks Apple before ending a plan whose renewal notice never came', async () => {
    const { as, sub: userId } = await signIn();
    const s = subscription(userId);
    await as.post('/me/billing/apple/verify', { transactionId: s.transactionId }).expect(200);
    await prisma.subscription.update({ where: { userId }, data: { currentPeriodEnd: new Date(Date.now() - 60_000) } });

    // Apple renewed it; the notice was lost.
    s.transactionId = `${Number(s.originalTransactionId) + 9}`;
    s.expiresAt = Date.now() + 30 * DAY;
    apple.subs.set(s.originalTransactionId, s);
    await billingUpkeep();
    expect((await account(userId)).plan).toBe('PLUS');
    expect((await sub(userId))!.currentPeriodEnd.getTime()).toBe(s.expiresAt);

    // It really ended.
    await prisma.subscription.update({ where: { userId }, data: { currentPeriodEnd: new Date(Date.now() - 60_000) } });
    s.status = 2;
    s.expiresAt = Date.now() - 60_000;
    await billingUpkeep();
    expect((await account(userId)).plan).toBe('FREE');
    expect(await sub(userId)).toMatchObject({ status: 'expired' });
  });
});
