import type { User } from '../api';

/**
 * What the account's plan opens. The server works it out (apps/server/src/services/plan-limits.ts) and sends
 * it with the account as `user.access`; the server refuses what a plan doesn't include, and the app uses this
 * to show an upgrade prompt before that happens. While "everything is free" is on in the dashboard, everything
 * here is open and the app shows no locks.
 *
 *   Free  the whole library, practice paper 1 of each exam subject, 1 active class for teachers
 *   Plus  every practice paper, offline saves, study plans, unlimited classes
 *   Pro   detailed progress insights (and real clips in AI videos)
 *
 * This file is rules only (the demo's mock server uses it too); the hook and the upgrade prompts are in
 * ./use-access.ts. The daily tutor allowance is separate (lib/tutor/store.tsx) and applies whatever the switch says.
 */
export type Access = {
  /** False while everything is free: no locks anywhere. */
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
  /** Every game subject, not only the free English games. */
  games: boolean;
  /** The Future-skills video lessons (coding, cyber-security …); other library videos are always free. */
  futureVideos: boolean;
  /** Making (hosting) a study room; joining a room you're invited to is always free. */
  createRooms: boolean;
};

/** Active (not archived) classes on the Free plan. */
export const FREE_CLASSES = 1;

/** The same rule as the server's accessFor. `paidPlans` false is the dashboard's "everything is free". */
export function accessFor(plan: User['plan'] | undefined, paidPlans: boolean): Access {
  const plus = !paidPlans || plan === 'PLUS' || plan === 'PRO';
  const pro = !paidPlans || plan === 'PRO';
  return {
    paidPlans,
    allPapers: plus,
    offline: plus,
    studyPlans: plus,
    insights: pro,
    maxClasses: plus ? null : FREE_CLASSES,
    games: plus,
    futureVideos: plus,
    createRooms: plus,
  };
}

/** A server from before plan limits sends no `access`: it enforces none, so nothing is locked. */
export const accessOf = (user: Pick<User, 'access'> | null | undefined): Access =>
  user?.access ?? accessFor(undefined, false);
