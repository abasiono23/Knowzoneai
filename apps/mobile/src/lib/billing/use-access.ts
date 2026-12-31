import { router } from 'expo-router';

import { useSession } from '../session';
import { accessOf, type Access } from './access';

/** What the signed-in account's plan opens right now. */
export function useAccess(): Access {
  return accessOf(useSession().user);
}

/** Why the upgrade screen is being shown; each has its own title, text and plan (billing/upgrade.tsx). */
export type UpgradeReason =
  | 'papers'
  | 'offline'
  | 'study-plans'
  | 'classes'
  | 'insights'
  | 'games'
  | 'future-videos'
  | 'create-room';

/** Opens the upgrade screen for something the plan doesn't include. */
export const showUpgrade = (reason: UpgradeReason, replace = false) =>
  router[replace ? 'replace' : 'push']({ pathname: '/billing/upgrade', params: { reason } });

/** Server 402 reason codes (plan-limits.ts) → the upgrade screen they open. */
const REFUSAL: Record<string, UpgradeReason> = {
  'class-limit': 'classes',
  games: 'games',
  'future-videos': 'future-videos',
  'create-room': 'create-room',
};

/** True (after opening the upgrade screen) when a refused request was about the plan, not a real failure. */
export function upgradeIfRefused(e: unknown, replace = false) {
  const reason = (e as { reason?: string } | null)?.reason;
  if (reason && REFUSAL[reason]) showUpgrade(REFUSAL[reason], replace);
  else if (reason === 'upgrade') router[replace ? 'replace' : 'push']('/billing/upgrade');
  else return false;
  return true;
}
