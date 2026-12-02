import type { Plan } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';
import { appSettings } from './app-settings.js';

/**
 * What each plan includes (agreed with the owner on 30 November 2026). The app's plan screens say the same
 * (apps/mobile/src/lib/billing/plans.ts and src/lib/billing/access.ts); keep the three in step.
 *
 *   Free  10 tutor questions a day · the whole library (books, summaries, Kora lessons, courses, videos,
 *         school notes, games) · practice paper 1 of each exam subject · 1 active class for teachers
 *   Plus  100 tutor questions a day · every practice paper · offline saves · study plans · unlimited classes
 *   Pro   300 tutor questions a day · real clips in AI videos (routes/videos.ts) · detailed progress insights
 *
 * While "everything is free" is on in the dashboard (app-settings `allFree`, the pre-launch default), every
 * limit in `accessFor` is lifted for everyone. Things that cost money per use are NOT lifted by it: the daily
 * tutor allowance, AI credits, and real clips in AI videos (paid plans only).
 */

/** Tutor questions a day. Days start at midnight in Lagos (see routes/tutor.ts); applies whatever `allFree` says. */
export const TUTOR_DAILY: Record<Plan, number> = { FREE: 10, PLUS: 100, PRO: 300 };

/** Active (not archived) classes a teacher on the Free plan can have. Paid plans: up to MAX_CLASSES. */
export const FREE_CLASSES = 1;

export type Access = {
  /** False while everything is free: the app shows no locks at all. */
  paidPlans: boolean;
  /** Every practice paper, not only paper 1 of each subject. */
  allPapers: boolean;
  /** Keeping books, study packs and videos for offline use. */
  offline: boolean;
  /** The personal weekly study plan. */
  studyPlans: boolean;
  /** The detailed half of the progress screen. */
  insights: boolean;
  /** Active classes a teacher may have; null means no plan limit. */
  maxClasses: number | null;
};

export function accessFor(plan: Plan | undefined): Access {
  const open = appSettings().allFree;
  const plus = open || plan === 'PLUS' || plan === 'PRO';
  const pro = open || plan === 'PRO';
  return {
    paidPlans: !open,
    allPapers: plus,
    offline: plus,
    studyPlans: plus,
    insights: pro,
    maxClasses: plus ? null : FREE_CLASSES,
  };
}

/**
 * The refusal for something the plan doesn't include: 402 with a reason the app turns into its upgrade
 * screen (`upgrade`, or a more exact one such as `class-limit`).
 */
export const needsPlan = (message: string, reason = 'upgrade') => new AppError(402, message, reason);

/** Throws unless the plan may keep things offline (study packs, videos). */
export function requireOffline(plan: Plan | undefined) {
  if (!accessFor(plan).offline) throw needsPlan('Offline saves are part of Knowzone Plus.');
}
