import { WORLD_IDS } from './world/types.js';

/**
 * The reward catalogue's rules: what each reward costs and when it can be redeemed. The server is the
 * source of truth (it checks every redemption and sends these to the app, which uses them over its
 * built-in copy). Names, pictures and descriptions live in the app (apps/mobile/src/lib/rewards/catalog.ts).
 * Coins only buy cosmetic things: no cash-outs, subscriptions, answers or progress.
 */
export type RewardRule = {
  id: string;
  price: number;
  /** Account level needed. */
  minLevel?: number;
  /** Local dates (inclusive) for seasonal rewards. */
  from?: string;
  until?: string;
  /** Can be redeemed more than once (boosts). */
  repeatable?: boolean;
};

export const REWARD_RULES: RewardRule[] = [
  { id: 'frame-gold', price: 120 },
  { id: 'frame-galaxy', price: 90 },
  { id: 'frame-kente', price: 200, minLevel: 5 },
  { id: 'frame-independence', price: 60, from: '2026-10-01', until: '2026-10-07' },
  { id: 'title-explorer', price: 40 },
  { id: 'title-scholar', price: 100, minLevel: 3 },
  { id: 'title-genius', price: 250, minLevel: 8 },
  { id: 'boost-freeze', price: 40, repeatable: true },
  // Avatar items (earned-only items, like the graduate hat, can't be bought).
  { id: 'hat-cap', price: 40 },
  { id: 'hat-gele', price: 80 },
  { id: 'hat-headphones', price: 60 },
  { id: 'hat-wizard', price: 150 },
  { id: 'glasses-round', price: 30 },
  { id: 'glasses-shades', price: 70 },
  { id: 'glasses-goggles', price: 50 },
  { id: 'outfit-ankara', price: 90 },
  { id: 'outfit-labcoat', price: 60 },
  { id: 'outfit-jersey', price: 100 },
  { id: 'bg-galaxy', price: 50 },
  { id: 'bg-jungle', price: 50 },
  { id: 'bg-ocean', price: 50 },
];

/** Seven-day daily reward cycle (matches the app). Missing a day pauses the cycle rather than resetting it. */
export const DAILY_CYCLE = [
  { coins: 5, xp: 10 },
  { coins: 5, xp: 10 },
  { coins: 10, xp: 15 },
  { coins: 10, xp: 15 },
  { coins: 15, xp: 20 },
  { coins: 15, xp: 20 },
  { coins: 30, xp: 40 },
];

/**
 * Rewards the app may ask for until Knowzone World is checked by the server. Play still happens on
 * the device, so the server can't tell whether a level was really cleared; what it can do is pay
 * only for levels and quests that exist, never more than each is worth, and never twice.
 *
 * The amounts mirror the app (apps/mobile/src/lib/world/levels.ts and progress.ts). When a level or
 * quest is added or re-priced there, change it here too, or the app's request is refused.
 */
export type GameReward = {
  xp: number;
  coins: number;
  /** How often it can pay: a level once ever, the daily challenge and daily quests once a day, weekly quests once a week. */
  every: 'once' | 'day' | 'week';
  /** Quests pay a fixed amount, whatever the app asks for. Levels pay what the app asks, up to the cap (stars earned). */
  fixed?: boolean;
};

/** XP and coins for a full three-star clear of levels 1–10, the same in every world. */
const LEVEL_LADDER = [
  [40, 10],
  [40, 10],
  [45, 10],
  [55, 12],
  [60, 15],
  [70, 16],
  [75, 18],
  [85, 20],
  [95, 22],
  [120, 30],
] as const;
/** On top of the ladder: 5 XP for finishing with a star and 5 coins for a first three-star clear. */
const LEVEL_BONUS = { xp: 5, coins: 5 };

const quest = (every: 'day' | 'week', xp: number, coins: number): GameReward => ({ xp, coins, every, fixed: true });

export const GAME_REWARDS: Record<string, GameReward> = {
  ...Object.fromEntries(
    WORLD_IDS.flatMap((world) =>
      LEVEL_LADDER.map(([xp, coins], i): [string, GameReward] => [
        `game:${world}-${i + 1}`,
        { xp: xp + LEVEL_BONUS.xp, coins: coins + LEVEL_BONUS.coins, every: 'once' },
      ]),
    ),
  ),
  'game:daily': { xp: 30, coins: 15, every: 'day' },
  'quest:d-levels': quest('day', 20, 10),
  'quest:d-correct': quest('day', 25, 10),
  'quest:d-stars': quest('day', 20, 10),
  'quest:d-daily': quest('day', 15, 10),
  'quest:w-battles': quest('week', 60, 30),
  'quest:w-boss': quest('week', 60, 30),
  'quest:w-words': quest('week', 40, 20),
  'quest:w-daily': quest('week', 50, 25),
  'quest:w-stars': quest('week', 80, 40),
};
