import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { bankLevel } from '../data/world/bank.js';
import { ACHIEVEMENT_ITEMS } from '../data/world-items.js';
import { prisma } from '../db.js';
import { acceptFriend, addFriend, friendsView, removeFriend } from '../services/friends.js';
import { leagueView, limited, schoolView } from '../services/leagues.js';
import { me, requireAuth } from '../services/sessions.js';
import { Avatar, earnItems, ownedItems, saveAvatar, worldProfile } from '../services/world.js';

/** Knowzone World on the server: your avatar and items, weekly leagues, school board and friends. */
export const worldRouter = Router();
worldRouter.use(['/me/world', '/me/world/*rest', '/me/leagues', '/me/leagues/*rest', '/me/friends', '/me/friends/*rest'], requireAuth);

async function profileView(userId: string) {
  const p = await worldProfile(userId);
  const owned = await ownedItems(userId, p);
  return { avatar: p.avatar, owned, onLeaderboards: p.onLeaderboards, anonymous: p.anonymous };
}

/**
 * One level of a world's question bank (the adventure's levels 1–10). Open to everyone: the adventure's
 * progress is kept on the learner's device, so the questions come with their answers and explanations.
 */
worldRouter.get('/world/bank/:world/:level', (req, res) => {
  const bank = bankLevel(String(req.params.world), Number(req.params.level));
  if (!bank) {
    res.status(404).json({ error: 'No such level', reason: 'not-found' });
    return;
  }
  res.set('Cache-Control', 'public, max-age=3600');
  res.json(bank);
});

worldRouter.get('/me/world', async (req, res) => {
  res.json(await profileView(me(req).id));
});

worldRouter.put('/me/world/avatar', async (req, res) => {
  const { avatar } = z.object({ avatar: Avatar }).parse(req.body);
  await saveAvatar(me(req).id, avatar);
  res.json(await profileView(me(req).id));
});

/** Achievement items the app worked out (cosmetic only; only achievement items are accepted). */
worldRouter.post('/me/world/earned', async (req, res) => {
  const { items } = z.object({ items: z.array(z.enum(ACHIEVEMENT_ITEMS as [string, ...string[]])).max(10) }).parse(req.body);
  await earnItems(me(req).id, items);
  res.json(await profileView(me(req).id));
});

worldRouter.patch('/me/world/settings', async (req, res) => {
  const patch = z.object({ onLeaderboards: z.boolean().optional(), anonymous: z.boolean().optional() }).parse(req.body);
  await worldProfile(me(req).id);
  await prisma.worldProfile.update({ where: { userId: me(req).id }, data: patch });
  res.json(await profileView(me(req).id));
});

worldRouter.get('/me/leagues', async (req, res) => {
  const user = me(req);
  res.json({ ...(await leagueView(user)), restricted: limited(user, 'leaderboards') });
});

worldRouter.get('/me/leagues/school', async (req, res) => {
  res.json(await schoolView(me(req)));
});

worldRouter.get('/me/friends', async (req, res) => {
  res.json(await friendsView(me(req)));
});

/**
 * Adding a friend looks an account up by its code or username, so it is also a way to test which
 * usernames exist. 20 tries in 10 minutes for one account and 60 for one connection, and 40 requests
 * a day for one account.
 */
const test = () => process.env.NODE_ENV === 'test';
const slowDown = { error: 'Too many tries. Please wait a few minutes and try again.', reason: 'rate-limited' };
const friendLimiter = [
  rateLimit({ windowMs: 10 * 60_000, limit: 60, skip: test, message: slowDown }),
  rateLimit({ windowMs: 10 * 60_000, limit: 20, keyGenerator: (req) => req.userId ?? 'anon', skip: test, message: slowDown }),
  rateLimit({ windowMs: 24 * 60 * 60_000, limit: 40, keyGenerator: (req) => req.userId ?? 'anon', skip: test, message: slowDown }),
];

worldRouter.post('/me/friends', ...friendLimiter, async (req, res) => {
  const { code } = z.object({ code: z.string().trim().min(3).max(40) }).parse(req.body);
  const result = await addFriend(me(req), code);
  res.status(result.status === 'pending' ? 201 : 200).json({ ...result, ...(await friendsView(me(req))) });
});

worldRouter.post('/me/friends/:id/accept', async (req, res) => {
  await acceptFriend(me(req), String(req.params.id));
  res.json(await friendsView(me(req)));
});

worldRouter.delete('/me/friends/:id', async (req, res) => {
  await removeFriend(me(req), String(req.params.id));
  res.json(await friendsView(me(req)));
});
