import { afterEach, describe, expect, it, vi } from 'vitest';

import { config } from '../src/config.js';
import { currencyRefused, FlutterwaveRejected, hostedPayment } from '../src/services/flutterwave.js';

/** What Knowzone sends to Flutterwave's payment page for each currency. No request leaves the machine. */
describe('Flutterwave payment page', () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const answer = (status: number, body: object) =>
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify(body), { status });
    });
  const start = (currency: 'NGN' | 'USD' | 'GHS' | 'KES', amount: number) =>
    hostedPayment({
      reference: `KZ-${currency}`,
      amount,
      currency,
      redirectUrl: 'http://localhost:8081/billing/pending?id=1',
      customer: { email: 'amara@example.com', name: 'Amara Okeke' },
      description: 'Knowzone Plus (month)',
    });
  (config as { FLW_SECRET_KEY?: string }).FLW_SECRET_KEY = 'FLWSECK_TEST-not-a-real-key';
  afterEach(() => {
    vi.unstubAllGlobals();
    sent.length = 0;
  });

  it('offers card and mobile money in cedis, card and M-Pesa in shillings', async () => {
    answer(200, { status: 'success', data: { link: 'https://checkout.flutterwave.com/v3/hosted/pay/abc' } });
    expect(await start('GHS', 45)).toEqual({ link: 'https://checkout.flutterwave.com/v3/hosted/pay/abc' });
    await start('KES', 499);
    await start('NGN', 5000);
    await start('USD', 3.99);
    expect(sent.every((s) => s.url.endsWith('/v3/payments'))).toBe(true);
    expect(sent.map((s) => [s.body.currency, s.body.amount, s.body.payment_options])).toEqual([
      ['GHS', 45, 'card,mobilemoneyghana'],
      ['KES', 499, 'card,mpesa'],
      ['NGN', 5000, 'card,banktransfer,ussd'],
      ['USD', 3.99, 'card'],
    ]);
  });

  it('tells a currency that isn’t switched on from other failures', async () => {
    answer(400, { status: 'error', message: 'Currency not supported for this merchant' });
    const refused = await start('GHS', 45).catch((e) => e);
    expect(refused).toBeInstanceOf(FlutterwaveRejected);
    expect(currencyRefused(refused)).toBe(true);
    answer(400, { status: 'error', message: 'Invalid customer email' });
    expect(currencyRefused(await start('KES', 499).catch((e) => e))).toBe(false);
    expect(currencyRefused(new Error('fetch failed'))).toBe(false);
  });
});
