import type { Ionicons } from '@expo/vector-icons';
import { getLocales } from 'expo-localization';
import type { TFunction } from 'i18next';

import i18n, { formatNumber } from '../../i18n';
import type en from '../../i18n/locales/en/billing';
import { currentRegion, DEFAULT_REGION, examNames, listOf } from '../region';
import { FREE_CLASSES } from './access';

/**
 * Plans and prices, set by the owner on 13 November 2026: Plus ₦5,000 and Pro ₦9,000 a month, with a term
 * (3 months) about 13% cheaper and a year about 28% cheaper than paying monthly. Dollar prices are the naira
 * price at $1 = ₦1,350 plus 7.5% VAT, rounded up to the next .49 or .99.
 */

export type PlanId = 'FREE' | 'PLUS' | 'PRO';
export type PaidPlan = Exclude<PlanId, 'FREE'>;
export type BillingPeriod = 'month' | 'term' | 'year';

export type Currency = 'NGN' | 'USD' | 'GHS' | 'KES';
export const CURRENCIES: Currency[] = ['NGN', 'USD', 'GHS', 'KES'];

/**
 * Price per period in naira, US dollars, Ghana cedis and Kenya shillings. The server charges from its own
 * copy of this table (apps/server/src/data/plans.ts) and never from the app, so change both together.
 *
 * GHS and KES match the naira prices (approved by the owner on 2026-12-02) at about ₦120 = GH₵1 and
 * ₦10.5 = KSh1 (mid-market, mid-2026), rounded to amounts people recognise.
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

/** How each currency is written before an amount, and in the "Pay in" switch. */
export const CURRENCY_SYMBOL: Record<Currency, string> = { NGN: '₦', USD: '$', GHS: 'GH₵', KES: 'KSh' };

/** Cedis and shillings are paid by card or mobile money on Flutterwave's page; bank transfer and USSD are naira only. */
export const MOBILE_MONEY: readonly Currency[] = ['GHS', 'KES'];
export const isMobileMoney = (c: Currency): c is 'GHS' | 'KES' => MOBILE_MONEY.includes(c);

const BY_REGION: Record<string, Currency> = { NG: 'NGN', GH: 'GHS', KE: 'KES' };
const BY_ZONE: Record<string, Currency> = { 'Africa/Lagos': 'NGN', 'Africa/Accra': 'GHS', 'Africa/Nairobi': 'KES' };

/**
 * Naira for learners in Nigeria, cedis in Ghana, shillings in Kenya (by the device's region, then its time
 * zone), dollars elsewhere. They can switch at checkout.
 */
export function defaultCurrency(): Currency {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {}
  return BY_REGION[getLocales()[0]?.regionCode ?? ''] ?? BY_ZONE[zone] ?? 'USD';
}

type PeriodInfo = {
  /** "Monthly", "School term", "Yearly" in the current language. */
  readonly label: string;
  /** The label for use inside a sentence ("monthly"). */
  readonly lower: string;
  readonly short: string;
  readonly note: string;
  days: number;
  months: number;
};

/** Text is read through getters, so it follows the current language and is never fixed at import time. */
const period = (id: BillingPeriod, days: number, months: number): PeriodInfo => ({
  days,
  months,
  get label() {
    return i18n.t(`billing:periods.${id}.label`);
  },
  get lower() {
    return i18n.t(`billing:periods.${id}.lower`);
  },
  get short() {
    return i18n.t(`billing:periods.${id}.short`);
  },
  get note() {
    return i18n.t(`billing:periods.${id}.note`);
  },
});

export const PERIOD: Record<BillingPeriod, PeriodInfo> = {
  month: period('month', 30, 1),
  term: period('term', 91, 3),
  year: period('year', 365, 12),
};

/** AI credits added each month of a paid plan (fair use). Free accounts get welcome and invite credits. */
export const MONTHLY_CREDITS: Record<PaidPlan, number> = { PLUS: 60, PRO: 200 };
/** Tutor questions a day; the server counts them (a day starts at midnight in Lagos). */
export const TUTOR_DAILY: Record<PlanId, number> = { FREE: 10, PLUS: 100, PRO: 300 };

type Icon = keyof typeof Ionicons.glyphMap;
/** `text` is translated each time it's read. */
export type Feature = { icon: Icon; readonly text: string };

const feature = (icon: Icon, text: () => string): Feature => ({
  icon,
  get text() {
    return text();
  },
});

type Plan = {
  readonly name: string;
  readonly tagline: string;
  colors: readonly [string, string];
  features: Feature[];
};

/**
 * What each plan includes, as agreed with the owner on 30 November 2026. Every line here is something the
 * server or the app really does: the limits live in apps/server/src/services/plan-limits.ts (and ./access.ts
 * here), so change those and these lists together. "Knowzone Plus" and "Knowzone Pro" are brand names;
 * "Free" is translated. The upgrade prompts show the first five lines of a plan.
 */
export const PLANS: Record<PlanId, Plan> = {
  FREE: {
    get name() {
      return i18n.t('billing:plans.free');
    },
    get tagline() {
      return i18n.t('billing:plans.taglines.FREE');
    },
    colors: ['#262E66', '#1A2150'],
    features: [
      feature('chatbubbles', () => i18n.t('billing:features.tutorDaily', { count: TUTOR_DAILY.FREE })),
      feature('flash', () => i18n.t('billing:features.welcomeCredits')),
      feature('library', () => i18n.t('billing:features.freeLibrary')),
      feature('layers', () => i18n.t('billing:features.studyTools')),
      feature('trophy', () => i18n.t('billing:features.examSample')),
      feature('planet', () => i18n.t('billing:features.world')),
      feature('people', () => i18n.t('billing:features.teacherOneClass')),
      feature('stats-chart', () => i18n.t('billing:features.basicProgress')),
    ],
  },
  PLUS: {
    name: 'Knowzone Plus',
    get tagline() {
      return i18n.t('billing:plans.taglines.PLUS');
    },
    colors: ['#6A45FF', '#B04CFF'],
    features: [
      feature('chatbubbles', () => i18n.t('billing:features.tutorDaily', { count: TUTOR_DAILY.PLUS })),
      feature('flash', () => i18n.t('billing:features.monthlyCredits', { count: MONTHLY_CREDITS.PLUS })),
      feature('trophy', () => examPapersFeature()),
      feature('cloud-download', () => i18n.t('billing:features.offline')),
      feature('calendar', () => i18n.t('billing:features.studyPlans')),
      feature('people', () => i18n.t('billing:features.teacherClasses')),
      feature('videocam', () => i18n.t('billing:features.longerVideos')),
      feature('checkmark-done', () => i18n.t('billing:features.everythingFree')),
    ],
  },
  PRO: {
    name: 'Knowzone Pro',
    get tagline() {
      return i18n.t('billing:plans.taglines.PRO');
    },
    colors: ['#9C6B1E', '#FFC857'],
    features: [
      feature('chatbubbles', () => i18n.t('billing:features.tutorDailyFair', { count: TUTOR_DAILY.PRO })),
      feature('flash', () => i18n.t('billing:features.monthlyCredits', { count: MONTHLY_CREDITS.PRO })),
      feature('film', () => i18n.t('billing:features.realClips')),
      feature('analytics', () => i18n.t('billing:features.insights')),
      feature('rocket', () => i18n.t('billing:features.priority')),
      feature('checkmark-done', () => i18n.t('billing:features.everythingPlus')),
    ],
  },
};

/** "Full WAEC, NECO and JAMB practice papers" in Nigeria; the student's own exams elsewhere, or none named. */
export function examPapersFeature(region = currentRegion()) {
  if (region === DEFAULT_REGION) return i18n.t('billing:features.examPapers');
  const names = examNames(region);
  return names.length
    ? i18n.t('billing:features.examPapersFor', { exams: listOf(names) })
    : i18n.t('billing:features.examPapersAny');
}

type ComparisonValue = string | boolean;
type ComparisonValues = [ComparisonValue, ComparisonValue, ComparisonValue];
export type ComparisonGroup = {
  id: string;
  group: string;
  rows: { id: string; label: string; values: ComparisonValues }[];
};

/** Rows for the comparison table: value per plan (true / false / text), in the current language. */
export function comparison(t: TFunction<'billing'>): ComparisonGroup[] {
  const n = (x: number) => formatNumber(x);
  const upTo = (x: number) => t('comparison.values.upToMin', { n: n(x) });
  const row = (id: keyof typeof en.comparison.rows, values: ComparisonValues) => ({
    id,
    label: t(`comparison.rows.${id}`),
    values,
  });
  return [
    {
      id: 'ai',
      group: t('comparison.groups.ai'),
      rows: [
        row('tutorDaily', [
          n(TUTOR_DAILY.FREE),
          n(TUTOR_DAILY.PLUS),
          t('comparison.values.fairUse', { n: n(TUTOR_DAILY.PRO) }),
        ]),
        row('monthlyCredits', [
          t('comparison.values.toStart', { n: n(5) }),
          n(MONTHLY_CREDITS.PLUS),
          n(MONTHLY_CREDITS.PRO),
        ]),
        row('studyTools', [true, true, true]),
        row('videos', [upTo(1), upTo(5), upTo(5)]),
        row('realClips', [false, false, true]),
        row('priority', [false, false, true]),
      ],
    },
    {
      id: 'learning',
      group: t('comparison.groups.learning'),
      rows: [
        row('freeLibrary', [true, true, true]),
        row('examPapers', [
          t('comparison.values.samples'),
          t('comparison.values.fullPapers'),
          t('comparison.values.fullPapers'),
        ]),
        row('studyPlans', [false, true, true]),
        row('offline', [false, true, true]),
        row('classes', [n(FREE_CLASSES), t('comparison.values.unlimited'), t('comparison.values.unlimited')]),
      ],
    },
    {
      id: 'other',
      group: t('comparison.groups.other'),
      rows: [
        row('world', [true, true, true]),
        row('insights', [t('comparison.values.basic'), t('comparison.values.basic'), t('comparison.values.detailed')]),
        row('ads', [t('comparison.values.never'), t('comparison.values.never'), t('comparison.values.never')]),
      ],
    },
  ];
}

/**
 * Promo codes the mock server accepts. The real list lives on the server. `label` is the server's
 * (English) text; the app shows a translation with promoLabel() when it knows the code.
 */
export const PROMOS: Record<string, { percent: number; label: string; months?: BillingPeriod[]; expired?: boolean }> = {
  EXAM25: { percent: 25, label: '25% off your first payment' },
  WELCOME50: { percent: 50, label: '50% off your first month', months: ['month'] },
  SCHOOL2025: { percent: 20, label: 'Back-to-school 2025', expired: true },
};

/** A promo's label in the current language, falling back to the server's text for unknown codes. */
export function promoLabel(promo: { code: string; label: string }, t: TFunction<'billing'>) {
  const key = `promos.${promo.code}` as `promos.${keyof typeof en.promos}`;
  return i18n.exists(`billing:${key}`) ? t(key) : promo.label;
}

/**
 * An amount with its currency symbol (₦3,500, $4.99, GH₵45, KSh 499); digits and grouping follow the current
 * language. Google Play can charge in other currencies; those show their code (ZAR 79.99).
 */
export const money = (n: number, currency: string) =>
  currency === 'USD'
    ? `$${formatNumber(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : currency === 'NGN'
      ? `₦${formatNumber(Math.round(n))}`
      : currency === 'GHS'
        ? `GH₵${formatNumber(n, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
        : `${currency === 'KES' ? 'KSh' : currency} ${formatNumber(n, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const priceOf = (plan: PaidPlan, period: BillingPeriod, currency: Currency) => PRICES[currency][plan][period];
/** Monthly equivalent, for comparing periods. */
export const perMonth = (plan: PaidPlan, period: BillingPeriod, currency: Currency) =>
  PRICES[currency][plan][period] / PERIOD[period].months;
export const savingVsMonthly = (plan: PaidPlan, period: BillingPeriod, currency: Currency) =>
  period === 'month' ? 0 : Math.round((1 - perMonth(plan, period, currency) / PRICES[currency][plan].month) * 100);
/** A promo discount, rounded to the kobo or cent as the server does. */
export const discountOf = (price: number, percent: number) => Math.round(price * percent) / 100;
