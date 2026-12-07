/**
 * Plans, prices and promo codes. The server is the source of truth for what a payment costs
 * (the app shows the same figures from apps/mobile/src/lib/billing/plans.ts; keep them in step).
 */
export type PaidPlan = 'PLUS' | 'PRO';
export type BillingPeriod = 'month' | 'term' | 'year';

export type Currency = 'NGN' | 'USD' | 'GHS' | 'KES';
export const CURRENCIES: Currency[] = ['NGN', 'USD', 'GHS', 'KES'];

/**
 * Price per period in each currency: naira, US dollars, Ghana cedis and Kenya shillings. This table is the
 * only place a charge amount comes from (the app never sends one).
 *
 * GHS and KES match the naira prices (approved by the owner on 2026-12-02) at about ₦120 = GH₵1 and
 * ₦10.5 = KSh1 (mid-market, mid-2026), rounded to amounts people recognise.
 * To change a price, change it here and in apps/mobile/src/lib/billing/plans.ts.
 */
export const PRICES: Record<Currency, Record<PaidPlan, Record<BillingPeriod, number>>> = {
  NGN: {
    PLUS: { month: 5000, term: 13000, year: 43000 },
    PRO: { month: 9000, term: 23500, year: 77000 },
  },
  USD: {
    PLUS: { month: 3.99, term: 10.49, year: 34.49 },
    PRO: { month: 7.49, term: 18.99, year: 61.49 },
  },
  GHS: {
    PLUS: { month: 42, term: 109, year: 359 },
    PRO: { month: 75, term: 195, year: 645 },
  },
  KES: {
    PLUS: { month: 479, term: 1249, year: 4099 },
    PRO: { month: 859, term: 2249, year: 7349 },
  },
};

/**
 * What Flutterwave's payment page offers in each currency. Naira also has direct bank transfer and USSD
 * (routes/billing.ts); cedis add mobile money (MTN, Telecel, AirtelTigo) and shillings add M-Pesa.
 */
export const PAYMENT_OPTIONS: Record<Currency, string> = {
  NGN: 'card,banktransfer,ussd',
  USD: 'card',
  GHS: 'card,mobilemoneyghana',
  KES: 'card,mpesa',
};

/** Currencies paid with mobile money on the payment page. */
export const MOBILE_MONEY: Currency[] = ['GHS', 'KES'];

/** How each currency is named in messages to the learner (English; the app translates by reason code). */
export const CURRENCY_NAMES: Record<Currency, string> = {
  NGN: 'naira',
  USD: 'dollars',
  GHS: 'cedis',
  KES: 'shillings',
};

/** Payments are stored in minor units (kobo, cents, pesewas) so prices stay exact. */
export const toMinor = (amount: number) => Math.round(amount * 100);
export const fromMinor = (minor: number) => minor / 100;

export const PERIOD_DAYS: Record<BillingPeriod, number> = {
  month: 30,
  term: 91,
  year: 365,
};

/** AI credits added each month of a paid plan (fair use). */
export const MONTHLY_CREDITS: Record<PaidPlan, number> = { PLUS: 60, PRO: 200 };

/**
 * Google Play (the Android app): one subscription product per plan, each with three base plans, one per
 * period. The ids are typed into Play Console by hand (docs/play-billing-setup.md) and can't be renamed
 * there, so change them here and in apps/mobile/src/lib/billing/play-products.ts only before launch.
 */
export const PLAY_PRODUCTS: Record<string, PaidPlan> = { knowzone_plus: 'PLUS', knowzone_pro: 'PRO' };
/** Base plan id → period: monthly bills every month (P1M), term every 3 months (P3M), yearly every year (P1Y). */
export const PLAY_BASE_PLANS: Record<string, BillingPeriod> = { monthly: 'month', term: 'term', yearly: 'year' };

/**
 * Apple In-App Purchase (the iOS app): one auto-renewable subscription product per plan × period, all in a
 * single subscription group ("knowzone") so a learner can only hold one at a time (Apple handles the
 * upgrade/downgrade/crossgrade). The ids are typed into App Store Connect by hand (docs/apple-iap-setup.md)
 * and can't be renamed there, so change them here and in apps/mobile/src/lib/billing/apple-products.ts only
 * before launch. iOS has no "base plan" like Google Play; the period lives in the product id itself.
 */
export const APPLE_SUBSCRIPTION_GROUP = 'knowzone';
export const APPLE_PRODUCTS: Record<string, { plan: PaidPlan; period: BillingPeriod }> = {
  knowzone_plus_month: { plan: 'PLUS', period: 'month' },
  knowzone_plus_term: { plan: 'PLUS', period: 'term' },
  knowzone_plus_year: { plan: 'PLUS', period: 'year' },
  knowzone_pro_month: { plan: 'PRO', period: 'month' },
  knowzone_pro_term: { plan: 'PRO', period: 'term' },
  knowzone_pro_year: { plan: 'PRO', period: 'year' },
};

/** Promo codes: `months` limits a code to some periods; one use per account. */
export const PROMOS: Record<
  string,
  {
    percent: number;
    label: string;
    months?: BillingPeriod[];
    expired?: boolean;
  }
> = {
  EXAM25: { percent: 25, label: '25% off your first payment' },
  WELCOME50: {
    percent: 50,
    label: '50% off your first month',
    months: ['month'],
  },
  SCHOOL2025: { percent: 20, label: 'Back-to-school 2025', expired: true },
};

/** Full refund, no questions asked, within this many days of a first (non-renewal) payment. */
export const REFUND_DAYS = 7;
