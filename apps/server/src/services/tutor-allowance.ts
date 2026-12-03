import { prisma } from '../db.js';
import type { Plan } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';
import { TUTOR_DAILY } from './plan-limits.js';

/**
 * The tutor's daily allowance (60): questions a day by plan, counted from the usage log. It applies even
 * while "everything is free" is on in the dashboard: every answer costs money, and that switch only opens content.
 *
 * A question is reserved before the AI is asked, so any number of requests sent at once can't go past the
 * limit: each one takes its place in the count first, one at a time, and gives it back when its call ends
 * (the answer itself is logged as `tutor_question` by the AI call, which is what counts from then on).
 */
export const DAILY_LIMITS = TUTOR_DAILY;
const DAY = 86_400_000;
/** Days start at midnight in Lagos (UTC+1, no daylight saving). */
const OFFSET = 3_600_000;
export const dayStart = (now = Date.now()) => new Date(Math.floor((now + OFFSET) / DAY) * DAY - OFFSET);

const ANSWERED = 'tutor_question';
const RESERVED = 'tutor_reserved';
/** A reservation whose request died (a restart mid-answer) stops counting after this long. */
const RESERVATION_MS = 10 * 60_000;

type Db = Pick<typeof prisma, 'usageEvent'>;

const countUsed = (db: Db, userId: string, start: Date) =>
  db.usageEvent.count({
    where: {
      userId,
      OR: [
        { feature: ANSWERED, createdAt: { gte: start } },
        { feature: RESERVED, createdAt: { gte: new Date(Math.max(start.getTime(), Date.now() - RESERVATION_MS)) } },
      ],
    },
  });

export async function usageOf(userId: string, plan: Plan) {
  const start = dayStart();
  const used = await countUsed(prisma, userId, start);
  const limit = DAILY_LIMITS[plan];
  return { limit, used, remaining: Math.max(0, limit - used), resetAt: start.getTime() + DAY };
}

const usedUp = (limit: number) => new AppError(429, `You’ve used all ${limit} tutor questions for today.`, 'tutor-limit');

/** A quick check with nothing held: for answering "no" early. The reservation is what enforces the limit. */
export async function requireAllowance(userId: string, plan: Plan) {
  const usage = await usageOf(userId, plan);
  if (usage.remaining <= 0) throw usedUp(usage.limit);
  return usage;
}

/**
 * Takes one of today's questions before the AI is asked, or answers 429 when there are none left.
 * `usage` is the count before this question. Call `release()` when the AI call has ended, whether it
 * worked (its own log entry now counts) or failed (the question is given back).
 */
export async function reserveAllowance(userId: string, plan: Plan) {
  const start = dayStart();
  const limit = DAILY_LIMITS[plan];
  const held = await prisma.$transaction(async (tx) => {
    // One at a time for each learner: the count and the reservation can't interleave with another request's.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tutor-allowance:${userId}`}))`;
    const used = await countUsed(tx, userId, start);
    if (used >= limit) return { used, id: null };
    const row = await tx.usageEvent.create({
      data: { userId, feature: RESERVED, model: 'reserved', inputTokens: 0, outputTokens: 0 },
      select: { id: true },
    });
    return { used, id: row.id };
  });
  if (!held.id) throw usedUp(limit);
  const id = held.id;
  return {
    usage: { limit, used: held.used, remaining: Math.max(0, limit - held.used), resetAt: start.getTime() + DAY },
    release: () => prisma.usageEvent.deleteMany({ where: { id } }).then(() => undefined, () => undefined),
  };
}

/** The same, for a caller that only knows who is asking. */
export async function reserveAllowanceFor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  if (!user) throw new AppError(401, 'Please sign in', 'unauthorized');
  return reserveAllowance(userId, user.plan);
}
