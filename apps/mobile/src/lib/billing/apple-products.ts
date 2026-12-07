import type { BillingPeriod, PaidPlan } from './plans';

/**
 * Apple In-App Purchase product ids (the iOS app). One auto-renewable subscription per plan × period,
 * all in one subscription group ("knowzone") so a learner holds at most one at a time (Apple handles the
 * upgrade/downgrade). The ids are typed into App Store Connect by hand (docs/apple-iap-setup.md) and
 * can't be renamed there; the server maps the same ids in apps/server/src/data/plans.ts. Keep them in step.
 */
export const APPLE_PRODUCT: Record<PaidPlan, Record<BillingPeriod, string>> = {
  PLUS: { month: 'knowzone_plus_month', term: 'knowzone_plus_term', year: 'knowzone_plus_year' },
  PRO: { month: 'knowzone_pro_month', term: 'knowzone_pro_term', year: 'knowzone_pro_year' },
};

export const APPLE_SKUS = Object.values(APPLE_PRODUCT).flatMap((byPeriod) => Object.values(byPeriod));
