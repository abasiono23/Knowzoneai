import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import { usePapers, type Paper } from '../src/services/exams.js';
import { cleanCode, QUIZ, QUIZ_MS, roomReminders } from '../src/services/study-rooms.js';
import { signIn } from './helpers.js';

// Moderation: anything containing "nasty" is flagged, and "hurt myself" is flagged as self-harm. It can
// be switched off (`moderation.down`) to check what happens when the service can't be reached.
// Kora answers with a fixed reply.
const moderation = vi.hoisted(() => ({ down: false }));
const kora = vi.fn(async (_: { input: string; instructions?: string }) => ({ output_text: 'Speed = distance ÷ time.', usage: { input_tokens: 50, output_tokens: 20 } }));
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({
    moderations: {
      create: async ({ input }: { input: string }) => {
        if (moderation.down) throw new Error('moderation is down');
        const selfHarm = /hurt myself/i.test(input);
        return { results: [{ flagged: selfHarm || /nasty/i.test(input), categories: { 'self-harm': selfHarm } }] };
      },
    },
    responses: { create: kora },
  }),
}));

// A physics paper for quiz battles: the right answer is always option 2 ("c").
const PAPERS: Paper[] = [
  {
    id: 'jamb-physics-p1',
    exam: 'jamb',
    subject: 'physics',
    year: null,
    number: 1,
    source: 'ai',
    minutes: 40,
    questions: Array.from({ length: 12 }, (_, i) => ({
      n: i + 1,
      topic: 'Motion',
      q: `Question ${i + 1}?`,
      options: ['a', 'b', 'c', 'd'],
      answer: 2,
      explanation: 'Because c.',
    })),
  },
];
beforeAll(() => usePapers(PAPERS));
afterAll(() => usePapers(null));

type As = Awaited<ReturnType<typeof signIn>>['as'];
const person = (email: string, name: string, school?: string) =>
  signIn({ email, metadata: { name } }).then(async (p) => {
    if (school) await prisma.user.update({ where: { id: p.user.id }, data: { school } });
    return p;
  });
const befriend = (a: string, b: string) => prisma.friendship.create({ data: { requesterId: a, addresseeId: b, status: 'accepted' } });
const state = async (as: As, id: string, since?: number) => (await as.get(`/me/study-rooms/${id}${since ? `?since=${since}` : ''}`).expect(200)).body;

describe('Study Rooms', () => {
  it('creates a room with a code, invites friends (with a notification) and lets people join by code', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const stranger = await person('s@example.com', 'Sam Lee');
    await befriend(ada.user.id, tobi.user.id);

    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Physics squad', subject: 'Physics' }).expect(201)).body;
    // Codes are 8 characters from an alphabet with no look-alikes (no I, O, 0 or 1).
    expect(room.code).toMatch(/^KZ-[A-HJ-NP-Z2-9]{8}$/);
    expect((await ada.as.post('/me/study-rooms', { name: 'A nasty name' }).expect(422)).body.reason).toBe('blocked');

    // Invites only go to friends.
    expect((await ada.as.post(`/me/study-rooms/${room.id}/invite`, { friends: [tobi.user.id, stranger.user.id] }).expect(200)).body.sent).toBe(1);
    const inbox = (await tobi.as.get('/me/study-rooms').expect(200)).body;
    expect(inbox.invites).toHaveLength(1);
    expect(inbox.invites[0]).toMatchObject({ from: 'Ada', room: { name: 'Physics squad', members: 1 } });
    expect(await prisma.notification.count({ where: { userId: tobi.user.id, template: 'studyRoomInvite' } })).toBe(1);

    // A stranger can't open or join it without the code; the invited friend can join from the invite.
    await stranger.as.get(`/me/study-rooms/${room.id}`).expect(404);
    await stranger.as.post('/me/study-rooms/join', { roomId: room.id }).expect(404);
    await tobi.as.post('/me/study-rooms/join', { roomId: room.id }).expect(200);
    expect((await tobi.as.get('/me/study-rooms').expect(200)).body.invites).toEqual([]);
    // With the code (any spelling), anyone can join.
    await stranger.as.post('/me/study-rooms/join', { code: room.code.slice(3).toLowerCase() }).expect(200);

    const s = await state(ada.as, room.id);
    expect(s.room).toMatchObject({ name: 'Physics squad', host: true, timer: { phase: 'idle' } });
    expect(s.members.map((m: { name: string | null; host: boolean }) => [m.name, m.host])).toEqual([
      ['Ada O.', true],
      ['Tobi A.', false],
      // Not a friend, and nobody here shows their profile to everyone: shown as "a learner".
      [null, false],
    ]);
    expect(s.messages.map((m: { kind: string; text: string }) => m.text)).toEqual(['created', 'joined', 'joined']);
  });

  it('chats (screened, slow mode, shares, reports) and only shows new messages after a check-in', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Maths' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    const before = (await state(ada.as, room.id)).now;

    await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'Let us do quadratics' }).expect(201);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'again' }).expect(429)).body.reason).toBe('slow');
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'you are nasty' }).expect(422)).body.reason).toBe('blocked');
    await tobi.as
      .post(`/me/study-rooms/${room.id}/messages`, { share: { type: 'paper', id: 'jamb-mathematics-p1', title: 'JAMB Maths · Practice paper 1' } })
      .expect(201);

    const fresh = (await state(ada.as, room.id, before)).messages;
    expect(fresh.map((m: { kind: string; text: string; mine?: boolean }) => [m.kind, m.text, m.mine])).toEqual([
      ['text', 'Let us do quadratics', true],
      ['share', 'JAMB Maths · Practice paper 1', false],
    ]);
    expect(fresh[1].data).toEqual({ type: 'paper', id: 'jamb-mathematics-p1', title: 'JAMB Maths · Practice paper 1' });

    // Your own message can't be reported. One person reporting twice counts once, so it stays up…
    await ada.as.post(`/me/study-rooms/${room.id}/messages/${fresh[0].id}/report`).expect(400);
    const third = await person('c@example.com', 'Chi Eze');
    await third.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    await tobi.as.post(`/me/study-rooms/${room.id}/messages/${fresh[0].id}/report`).expect(200);
    await tobi.as.post(`/me/study-rooms/${room.id}/messages/${fresh[0].id}/report`).expect(200);
    await tobi.as.post(`/me/study-rooms/${room.id}/messages/${fresh[0].id}/report`).expect(200);
    expect(await prisma.studyRoomMessage.findUniqueOrThrow({ where: { id: fresh[0].id } })).toMatchObject({ reports: 1, hidden: false });
    expect((await state(tobi.as, room.id)).messages.some((m: { id: string }) => m.id === fresh[0].id)).toBe(true);
    // …and that one report is already in the staff safety queue, with the message and what came before it.
    const tickets = await prisma.helpTicket.findMany({ where: { kind: 'report' } });
    expect(tickets).toHaveLength(1);
    expect(tickets[0]).toMatchObject({ userId: tobi.user.id, topic: 'safety', status: 'open' });
    expect(tickets[0]!.meta).toMatchObject({ type: 'room-message', itemId: fresh[0].id, roomId: room.id, author: ada.user.id, text: 'Let us do quadratics' });
    // A second, different person hides it for everyone (and files their own report).
    await third.as.post(`/me/study-rooms/${room.id}/messages/${fresh[0].id}/report`).expect(200);
    expect((await state(tobi.as, room.id)).messages.some((m: { id: string }) => m.id === fresh[0].id)).toBe(false);
    expect(await prisma.helpTicket.count({ where: { kind: 'report' } })).toBe(2);
    expect((await prisma.helpTicket.findFirstOrThrow({ where: { userId: third.user.id } })).meta).toMatchObject({
      context: expect.stringContaining(`${tobi.user.id}: JAMB Maths`),
    });
  });

  it('runs the shared timer: a finished focus session counts as study time for everyone present', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Focus' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/timer`, { action: 'start' }).expect(403)).body.reason).toBe('host');
    const started = (await ada.as.post(`/me/study-rooms/${room.id}/timer`, { action: 'start', focusMinutes: 25, breakMinutes: 5 }).expect(200)).body;
    expect(started.room.timer).toMatchObject({ phase: 'focus', focusMinutes: 25 });
    await state(tobi.as, room.id);

    // Pretend the 25 minutes have passed.
    await prisma.studyRoom.update({ where: { id: room.id }, data: { phaseEndsAt: new Date(Date.now() - 1000) } });
    const [x, y] = await Promise.all([state(ada.as, room.id), state(tobi.as, room.id)]);
    expect(x.room.timer.phase).toBe('break');
    expect(y.room.timer.phase).toBe('break');
    // Credited once each, even with both checking in at the same time.
    expect(await prisma.coinTransaction.count({ where: { reason: 'study_room' } })).toBe(2);
    expect(x.members.map((m: { focusMinutes: number }) => m.focusMinutes)).toEqual([25, 25]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: tobi.user.id } })).todayMinutes).toBeGreaterThanOrEqual(25);

    await prisma.studyRoom.update({ where: { id: room.id }, data: { phaseEndsAt: new Date(Date.now() - 1000) } });
    const after = await state(ada.as, room.id);
    expect(after.room.timer).toMatchObject({ phase: 'idle', sessions: 1 });
    expect(after.messages.map((m: { text: string }) => m.text)).toEqual(expect.arrayContaining(['focusStarted', 'focusDone', 'breakDone']));
  });

  it('sets a goal, ticks it, and lets the host remove people; leaving hands the room on', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Goals' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    await tobi.as.post(`/me/study-rooms/${room.id}/goal`, { done: true }).expect(400);
    await tobi.as.patch(`/me/study-rooms/${room.id}`, { goal: 'Revise waves' }).expect(403);
    await ada.as.patch(`/me/study-rooms/${room.id}`, { goal: 'Revise waves' }).expect(200);
    const ticked = (await tobi.as.post(`/me/study-rooms/${room.id}/goal`, { done: true }).expect(200)).body;
    expect(ticked.room.goal).toBe('Revise waves');
    expect(ticked.members.map((m: { goalDone: boolean }) => m.goalDone)).toEqual([false, true]);

    // Removed means banned: the code no longer lets them back in, and only the host can invite them again.
    const chi = await person('c@example.com', 'Chi Eze');
    await chi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    await befriend(ada.user.id, tobi.user.id);
    await befriend(chi.user.id, tobi.user.id);
    await ada.as.delete(`/me/study-rooms/${room.id}/members/${tobi.user.id}`).expect(200);
    await tobi.as.get(`/me/study-rooms/${room.id}`).expect(404);
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(404);
    await tobi.as.post('/me/study-rooms/join', { roomId: room.id }).expect(404);
    expect((await chi.as.post(`/me/study-rooms/${room.id}/invite`, { friends: [tobi.user.id] }).expect(200)).body.sent).toBe(0);
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(404);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/invite`, { friends: [tobi.user.id] }).expect(200)).body.sent).toBe(1);
    await tobi.as.post('/me/study-rooms/join', { roomId: room.id }).expect(200);
    await chi.as.post(`/me/study-rooms/${room.id}/leave`).expect(200);
    await ada.as.post(`/me/study-rooms/${room.id}/leave`).expect(200);
    expect((await state(tobi.as, room.id)).room.host).toBe(true);
    await tobi.as.post(`/me/study-rooms/${room.id}/leave`).expect(200);
    expect(await prisma.studyRoom.count({ where: { id: room.id } })).toBe(0);
  });

  it('has no school rooms: sharing a school name neither lists a room nor opens it', async () => {
    const ada = await person('ada@example.com', 'Ada Obi', 'Kings College');
    const mate = await person('m@example.com', 'Mo Bello', 'kings college');
    // App versions from before still send `visibility`; the room is invite or code only all the same.
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Kings maths', visibility: 'school' }).expect(201)).body;
    expect(await prisma.studyRoom.findUniqueOrThrow({ where: { id: room.id } })).toMatchObject({ visibility: 'private', school: null });
    const home = (await mate.as.get('/me/study-rooms').expect(200)).body;
    expect(home).toMatchObject({ rooms: [], school: [], invites: [] });
    await mate.as.post('/me/study-rooms/join', { roomId: room.id }).expect(404);
    expect((await state(ada.as, room.id)).room.visibility).toBe('private');
    // A room left over from before, still marked as a school room, is treated the same.
    await prisma.studyRoom.update({ where: { id: room.id }, data: { visibility: 'school', school: 'Kings College' } });
    expect((await mate.as.get('/me/study-rooms').expect(200)).body.school).toEqual([]);
    await mate.as.post('/me/study-rooms/join', { roomId: room.id }).expect(404);
    await mate.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
  });

  it('keeps old 4-character codes working, and lets the host issue a new code', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const chi = await person('c@example.com', 'Chi Eze');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Old room' }).expect(201)).body;
    await prisma.studyRoom.update({ where: { id: room.id }, data: { code: 'KZ-7F3Q' } });
    for (const typed of ['kz-7f3q', '7f3q', ' KZ7F3Q '])
      expect(cleanCode(typed)).toBe('KZ-7F3Q');
    expect(cleanCode('kz-abcd2345')).toBe('KZ-ABCD2345');
    expect(cleanCode('KZAB2345')).toBe('KZ-KZAB2345');
    await tobi.as.post('/me/study-rooms/join', { code: '7f3q' }).expect(200);

    // Only the host can change the code; the old one stops working, and people already in stay in.
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/code`).expect(403)).body.reason).toBe('host');
    const { code } = (await ada.as.post(`/me/study-rooms/${room.id}/code`).expect(200)).body;
    expect(code).toMatch(/^KZ-[A-HJ-NP-Z2-9]{8}$/);
    await chi.as.post('/me/study-rooms/join', { code: 'KZ-7F3Q' }).expect(404);
    await chi.as.post('/me/study-rooms/join', { code }).expect(200);
    expect((await state(tobi.as, room.id)).room.code).toBe(code);
  });

  it('refuses to join someone into a room whose host they have blocked, or who blocked them', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const chi = await person('c@example.com', 'Chi Eze');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Calm room' }).expect(201)).body;
    await ada.as.post('/me/safety/block', { id: tobi.user.id, name: 'Tobi' }).expect(200);
    await chi.as.post('/me/safety/block', { id: ada.user.id, name: 'Ada' }).expect(200);
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(404);
    await chi.as.post('/me/study-rooms/join', { code: room.code }).expect(404);
    expect(await prisma.studyRoomMember.count({ where: { roomId: room.id } })).toBe(1);
  });

  it('turns off rooms and chat for accounts staff have limited', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Maths' }).expect(201)).body;
    await befriend(ada.user.id, tobi.user.id);
    const limit = (id: string, limits: string[], until?: number) =>
      prisma.user.update({ where: { id }, data: { restriction: { kind: 'restricted', reason: 'Spam', at: Date.now(), limits, ...(until && { until }) } } });

    // "invites": no joining, making rooms or inviting.
    await limit(tobi.user.id, ['invites']);
    expect((await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(403)).body.reason).toBe('restricted');
    expect((await tobi.as.post('/me/study-rooms', { name: 'Mine' }).expect(403)).body.reason).toBe('restricted');
    await limit(ada.user.id, ['invites']);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/invite`, { friends: [tobi.user.id] }).expect(403)).body.reason).toBe('restricted');

    // "comments": in the room, but no chat, no Kora questions, no naming rooms. A limit that has run out no longer applies.
    await limit(ada.user.id, ['comments']);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'hello' }).expect(403)).body.reason).toBe('restricted');
    expect((await ada.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'What is speed?' }).expect(403)).body.reason).toBe('restricted');
    expect((await ada.as.patch(`/me/study-rooms/${room.id}`, { goal: 'Revise' }).expect(403)).body.reason).toBe('restricted');
    expect((await ada.as.post(`/me/study-rooms/${room.id}/board`, { color: '#7C5CFF', width: 8, points: [1, 2, 3, 4] }).expect(403)).body.reason).toBe('restricted');
    await limit(ada.user.id, ['comments'], Date.now() - 1000);
    await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'hello' }).expect(201);
  });

  it('never puts a private or anonymous member’s name in the chat’s system lines', async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const open = await person('o@example.com', 'Ola Ojo');
    const visible = (id: string, profileVisibility: string) =>
      prisma.user.update({
        where: { id },
        data: {
          settings: {
            notifications: { push: true, email: true, categories: { reminders: true, streak: true, quests: true, classes: true, referrals: true, news: false }, quietHours: { enabled: false, from: '21:30', to: '07:00' } },
            reminders: [],
            appLanguage: 'en',
            privacy: { profileVisibility, personalisedRecommendations: true, usageAnalytics: true, improveAi: false },
          },
        },
      });
    await visible(ada.user.id, 'private');
    await visible(open.user.id, 'everyone');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Quiet room' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    await open.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    await ada.as.patch(`/me/study-rooms/${room.id}`, { goal: 'Revise waves' }).expect(200);

    // Nothing stored carries a name: only who did it.
    const stored = await prisma.studyRoomMessage.findMany({ where: { roomId: room.id, kind: 'system' }, orderBy: { createdAt: 'asc' } });
    expect(stored.map((m) => m.data)).toEqual([
      { event: 'created', by: ada.user.id },
      { event: 'joined', by: tobi.user.id },
      { event: 'joined', by: open.user.id },
      { event: 'goalSet', by: ada.user.id },
    ]);
    expect(JSON.stringify(stored)).not.toMatch(/Ada|Tobi|Ola/);

    const lines = async (as: As) => (await state(as, room.id)).messages.map((m: { text: string; data: { name?: string } }) => [m.text, m.data.name]);
    // Tobi isn't Ada's friend: her name is nowhere. Ola shows her profile to everyone.
    expect(await lines(tobi.as)).toEqual([['created', undefined], ['joined', 'Tobi'], ['joined', 'Ola'], ['goalSet', undefined]]);
    expect(JSON.stringify(await state(tobi.as, room.id))).not.toContain('Ada');
    // Ada sees her own name; once they are friends, Tobi does too.
    expect((await lines(ada.as))[0]).toEqual(['created', 'Ada']);
    await befriend(ada.user.id, tobi.user.id);
    expect((await lines(tobi.as))[0]).toEqual(['created', 'Ada']);
    // "Anonymous" in Knowzone World hides an "everyone" profile too.
    await prisma.worldProfile.upsert({ where: { userId: open.user.id }, create: { userId: open.user.id, anonymous: true }, update: { anonymous: true } });
    expect((await lines(tobi.as))[2]).toEqual(['joined', undefined]);
    // A line stored by an older server, with the name in it, is never sent as stored.
    await prisma.studyRoomMessage.create({ data: { roomId: room.id, kind: 'system', text: 'timerStopped', data: { event: 'timerStopped', name: 'Ada' } } });
    expect((await lines(open.as)).at(-1)).toEqual(['timerStopped', undefined]);
  });
});

describe('Study Rooms: quiz battles, Kora, scheduled sessions and streaks', () => {
  const room2 = async () => {
    const ada = await person('ada@example.com', 'Ada Obi');
    const tobi = await person('tobi@example.com', 'Tobi Ade');
    const { room } = (await ada.as.post('/me/study-rooms', { name: 'Physics squad', subject: 'Physics' }).expect(201)).body;
    await tobi.as.post('/me/study-rooms/join', { code: room.code }).expect(200);
    return { ada, tobi, room };
  };
  /** Moves the quiz back in time so `ms` has passed since it started. */
  const elapse = (id: string, ms: number) => prisma.studyRoomQuiz.updateMany({ where: { roomId: id }, data: { startedAt: new Date(Date.now() - ms) } });
  const open = (i: number) => QUIZ.leadMs + i * (QUIZ.questionMs + QUIZ.revealMs);

  it('runs a quiz battle: same questions for everyone, answers hidden until each closes, faster right answers score more', async () => {
    const { ada, tobi, room } = await room2();
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/quiz`, { exam: 'jamb', subject: 'physics' }).expect(403)).body.reason).toBe('host');
    expect((await ada.as.post(`/me/study-rooms/${room.id}/quiz`, { exam: 'waec', subject: 'physics' }).expect(404)).body.reason).toBe('no-questions');
    const started = (await ada.as.post(`/me/study-rooms/${room.id}/quiz`, { exam: 'jamb', subject: 'physics' }).expect(201)).body;
    expect(started.quiz.questions).toHaveLength(10);
    // No answers in what the app gets.
    expect(JSON.stringify(started.quiz)).not.toContain('Because c');
    expect(started.quiz.questions[0]).toEqual({ q: expect.stringMatching(/^Question/), options: ['a', 'b', 'c', 'd'] });
    expect((await ada.as.post(`/me/study-rooms/${room.id}/quiz`, { exam: 'jamb', subject: 'physics' }).expect(409)).body.reason).toBe('running');

    const answer = (as: As, index: number, choice: number) => as.post(`/me/study-rooms/${room.id}/quiz/answer`, { quizId: started.quiz.id, index, choice });
    // Too early for question 1.
    expect((await answer(ada.as, 0, 2).expect(409)).body.reason).toBe('closed');
    await elapse(room.id, open(0) + 1000);
    await answer(ada.as, 0, 2).expect(200);
    await answer(tobi.as, 0, 1).expect(200);
    expect((await answer(ada.as, 0, 1).expect(409)).body.reason).toBe('answered');
    let s = await state(tobi.as, room.id);
    expect(s.quiz.reveals).toEqual([]);
    expect(s.quiz.mine[0]).toBe(1);
    expect(s.quiz.answered[0]).toBe(2);

    // Question 1 closes: its answer and how people picked show.
    await elapse(room.id, open(0) + QUIZ.questionMs + 2000);
    s = await state(tobi.as, room.id);
    expect(s.quiz.reveals).toEqual([{ answer: 2, explanation: 'Because c.', picks: [0, 1, 1, 0] }]);
    expect((await answer(tobi.as, 0, 2).expect(409)).body.reason).toBe('closed');
    await elapse(room.id, open(1) + 10_000);
    await answer(tobi.as, 1, 2).expect(200);

    // The end: results, the winner in the chat, XP once.
    await elapse(room.id, QUIZ_MS + 1000);
    const [end] = await Promise.all([state(ada.as, room.id), state(tobi.as, room.id)]);
    expect(end.quiz.finished).toBe(true);
    expect(end.quiz.reveals).toHaveLength(10);
    // Ada: right after about 1 s (about 148). Tobi: wrong, then right with about 10 s to spare (about 125).
    const [first, second] = end.quiz.scores;
    expect(first).toMatchObject({ me: true, name: 'Ada O.', correct: 1 });
    expect(first.points).toBeGreaterThanOrEqual(145);
    expect(second).toMatchObject({ me: false, correct: 1 });
    expect(second.points).toBeGreaterThanOrEqual(120);
    expect(second.points).toBeLessThanOrEqual(125);
    expect(end.messages.find((m: { text: string }) => m.text === 'quizWon').data).toMatchObject({ name: 'Ada', points: first.points });
    // Tobi isn't Ada's friend and her profile isn't public: he sees that someone won, not who.
    const seenByTobi = (await state(tobi.as, room.id)).messages.find((m: { text: string }) => m.text === 'quizWon').data;
    expect(seenByTobi).toEqual({ event: 'quizWon', points: first.points });
    expect((await prisma.coinTransaction.findMany({ where: { reason: 'room_quiz' }, orderBy: { xp: 'desc' } })).map((t) => t.xp)).toEqual([13, 3]);
  });

  it('no quizzes during focus time', async () => {
    const { ada, room } = await room2();
    await ada.as.post(`/me/study-rooms/${room.id}/timer`, { action: 'start' }).expect(200);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/quiz`, { exam: 'jamb', subject: 'physics' }).expect(409)).body.reason).toBe('focus');
  });

  it('asks Kora in the room: everyone sees the answer, and it uses one of the asker’s tutor questions', async () => {
    const { ada, tobi, room } = await room2();
    await ada.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'What is speed?' }).expect(201);
    const res = (await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'How do I find speed?' }).expect(201)).body;
    const [q, a] = res.messages.slice(-2);
    expect(q).toMatchObject({ kind: 'text', text: 'How do I find speed?', data: { toKora: true }, mine: true });
    expect(a).toMatchObject({ kind: 'kora', text: 'Speed = distance ÷ time.', data: { replyTo: q.id, askedBy: 'Tobi' } });
    // Kora got the recent chat as context, without names.
    expect(kora.mock.calls.at(-1)![0].input).toContain('Student: What is speed?');
    expect(kora.mock.calls.at(-1)![0].input).not.toContain('Ada');
    expect(await prisma.usageEvent.count({ where: { userId: tobi.user.id, feature: 'tutor_question' } })).toBe(1);
    expect((await state(ada.as, room.id)).messages.some((m: { kind: string }) => m.kind === 'kora')).toBe(true);
    // Ada isn't Tobi's friend: she sees the answer, not who asked.
    expect((await state(ada.as, room.id)).messages.at(-1).data).toEqual({ replyTo: q.id });
    // Screened like chat.
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'say something nasty' }).expect(422)).body.reason).toBe('blocked');
  });

  it('screens Kora’s answer before the room sees it, and fails closed', async () => {
    const { ada, tobi, room } = await room2();
    const texts = async () => (await state(ada.as, room.id)).messages.map((m: { kind: string; text: string }) => `${m.kind}:${m.text}`);

    // An answer moderation flags is never saved: the room gets the neutral "Kora couldn't answer" line.
    kora.mockResolvedValueOnce({ output_text: 'Something nasty about your classmate.', usage: { input_tokens: 50, output_tokens: 20 } });
    await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'Tell me about waves' }).expect(201);
    expect((await texts()).slice(-2)).toEqual(['text:Tell me about waves', 'system:koraFailed']);
    expect(await prisma.studyRoomMessage.count({ where: { roomId: room.id, kind: 'kora' } })).toBe(0);
    expect(JSON.stringify(await state(ada.as, room.id))).not.toContain('classmate');

    // The same when the answer can't be checked at all (moderation goes down after the question is screened).
    kora.mockImplementationOnce(async () => {
      moderation.down = true;
      return { output_text: 'Waves carry energy.', usage: { input_tokens: 50, output_tokens: 20 } };
    });
    try {
      await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'And sound waves?' }).expect(201);
    } finally {
      moderation.down = false;
    }
    expect((await texts()).at(-1)).toBe('system:koraFailed');
    expect(await prisma.studyRoomMessage.count({ where: { roomId: room.id, kind: 'kora' } })).toBe(0);

    // A clean answer still goes through.
    await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'And light?' }).expect(201);
    expect((await texts()).at(-1)).toBe('kora:Speed = distance ÷ time.');
  });

  it('shows someone in distress where to get help instead of telling them off, and never posts it to the room', async () => {
    const { ada, tobi, room } = await room2();
    for (const send of [
      () => tobi.as.post(`/me/study-rooms/${room.id}/messages`, { text: 'I want to hurt myself' }),
      () => tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'I want to hurt myself' }),
    ]) {
      const { body } = await send().expect(422);
      expect(body.reason).toBe('crisis');
      // A trusted adult, the helpline whose number was checked, the international directory and the emergency number.
      expect(body.error).toMatch(/parent, a teacher or your school counsellor/);
      expect(body.error).toContain('0809 111 6264');
      expect(body.error).toContain('findahelpline.com');
      expect(body.error).toContain('112');
      expect(body.error).not.toMatch(/study|kind/i);
    }
    expect(JSON.stringify(await state(ada.as, room.id))).not.toContain('hurt myself');
    expect(kora).not.toHaveBeenCalledWith(expect.objectContaining({ input: expect.stringContaining('hurt myself') }));
  });

  it('tells Kora to give help, not study advice, when a learner discloses harm or danger', async () => {
    const { tobi, room } = await room2();
    await tobi.as.post(`/me/study-rooms/${room.id}/kora`, { question: 'How do I find speed?' }).expect(201);
    const prompt = kora.mock.calls.at(-1)![0].instructions!;
    expect(prompt).toMatch(/hurting themselves, thinking about suicide/);
    expect(prompt).toMatch(/being abused/);
    expect(prompt).toMatch(/a parent or guardian, a teacher, or the school counsellor/);
    expect(prompt).toContain('Mentally Aware Nigeria Initiative (MANI) on 0809 111 6264 or 0811 168 0686');
    expect(prompt).toContain('findahelpline.com');
    expect(prompt).toContain('112 in Nigeria');
    expect(prompt).toMatch(/Do not steer back to studying/);
    expect(prompt).toMatch(/in the language the student wrote in/);
    expect(prompt).toMatch(/Never invent a helpline or a phone number/);
  });

  it('schedules a session: members are told and reminded, and it starts on its own', async () => {
    const { ada, tobi, room } = await room2();
    const at = Date.now() + 5 * 60_000;
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/schedule`, { at }).expect(403)).body.reason).toBe('host');
    expect((await ada.as.post(`/me/study-rooms/${room.id}/schedule`, { at: Date.now() - 1000 }).expect(400)).body.reason).toBe('time');
    const s = (await ada.as.post(`/me/study-rooms/${room.id}/schedule`, { at, minutes: 50 }).expect(200)).body;
    expect(s.room.next).toEqual({ at, minutes: 50 });
    expect(await prisma.notification.count({ where: { userId: tobi.user.id, template: 'studyRoomScheduled' } })).toBe(1);
    expect((await tobi.as.get('/me/study-rooms').expect(200)).body.rooms[0].next).toBe(at);

    // Reminders go out once, a few minutes before.
    expect(await roomReminders()).toBe(1);
    expect(await roomReminders()).toBe(0);
    expect(await prisma.notification.count({ where: { template: 'studyRoomStarting' } })).toBe(2);

    // The time comes: focus starts by itself.
    await prisma.studyRoom.update({ where: { id: room.id }, data: { nextSessionAt: new Date(Date.now() - 2000) } });
    const live = await state(tobi.as, room.id);
    expect(live.room.timer).toMatchObject({ phase: 'focus', focusMinutes: 50 });
    expect(live.room.next).toBeNull();
    expect(live.messages.map((m: { text: string }) => m.text)).toContain('scheduledStarted');

    // Cancelling.
    await ada.as.post(`/me/study-rooms/${room.id}/schedule`, { at: Date.now() + 3_600_000 }).expect(200);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/schedule`, { at: null }).expect(200)).body.room.next).toBeNull();
  });

  it('shares a whiteboard: strokes sync to everyone, undo and clear', async () => {
    const { ada, tobi, room } = await room2();
    const stranger = await person('s@example.com', 'Sam Lee');
    const draw = (as: As, color = '#7C5CFF') => as.post(`/me/study-rooms/${room.id}/board`, { color, width: 8, points: [100, 100, 200, 220, 300, 260] });
    const board = async (as: As, since?: number, version?: number) =>
      (
        await as
          .get(`/me/study-rooms/${room.id}/board`)
          .query({ ...(since && { since }), ...(version !== undefined && { version }) })
          .expect(200)
      ).body;

    await stranger.as.get(`/me/study-rooms/${room.id}/board`).expect(404);
    expect((await draw(ada.as).expect(201)).body.stroke).toMatchObject({ color: '#7C5CFF', mine: true });
    await draw(ada.as, '#nope').expect(400);
    await ada.as.post(`/me/study-rooms/${room.id}/board`, { color: '#1B1F3B', width: 8, points: [1, 2, 3] }).expect(400);

    // Tobi gets everything, then only what's new.
    const first = await board(tobi.as);
    expect(first).toMatchObject({ version: 0, full: true, strokes: [{ mine: false, points: [100, 100, 200, 220, 300, 260] }] });
    await new Promise((r) => setTimeout(r, 5));
    await draw(tobi.as, '#E5484D').expect(201);
    const next = await board(ada.as, first.last, first.version);
    expect(next).toMatchObject({ full: false, strokes: [{ color: '#E5484D', mine: false }] });

    // Undo takes back your own last stroke; everyone reloads the board.
    await tobi.as.post(`/me/study-rooms/${room.id}/board/undo`).expect(200);
    const after = await board(ada.as, next.last, next.version);
    expect(after).toMatchObject({ version: 1, full: true });
    expect(after.strokes).toHaveLength(1);

    // Not the host: clears only your own. The host clears everything (and the room hears about it).
    await draw(tobi.as).expect(201);
    expect((await tobi.as.post(`/me/study-rooms/${room.id}/board/clear`).expect(200)).body.all).toBe(false);
    expect((await board(ada.as)).strokes).toHaveLength(1);
    expect((await ada.as.post(`/me/study-rooms/${room.id}/board/clear`).expect(200)).body.all).toBe(true);
    expect((await board(tobi.as)).strokes).toEqual([]);
    expect((await state(tobi.as, room.id)).messages.map((m: { text: string }) => m.text)).toContain('boardCleared');
  });

  it('keeps a room streak and history from finished focus sessions', async () => {
    const { ada, tobi, room } = await room2();
    // Studied together yesterday too.
    const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(Date.now() - 86_400_000));
    await prisma.studyRoom.update({ where: { id: room.id }, data: { streak: 3, bestStreak: 3, lastStudyDay: yesterday } });
    expect((await state(ada.as, room.id)).room).toMatchObject({ streak: 3, studiedToday: false });

    await ada.as.post(`/me/study-rooms/${room.id}/timer`, { action: 'start' }).expect(200);
    await state(tobi.as, room.id);
    await prisma.studyRoom.update({ where: { id: room.id }, data: { phaseEndsAt: new Date(Date.now() - 1000) } });
    const s = await state(ada.as, room.id);
    expect(s.room).toMatchObject({ streak: 4, bestStreak: 4, studiedToday: true });
    expect(s.messages.find((m: { text: string }) => m.text === 'streak').data).toMatchObject({ count: 4 });

    const h = (await tobi.as.get(`/me/study-rooms/${room.id}/history`).expect(200)).body;
    expect(h).toMatchObject({ streak: 4, totalSessions: 1, totalMinutes: 25, quizzes: 0 });
    expect(h.days).toHaveLength(7);
    expect(h.days.at(-1).minutes).toBe(25);
    expect(h.sessions[0]).toMatchObject({ minutes: 25, people: 2 });

    // A missed day resets what's shown.
    await prisma.studyRoom.update({ where: { id: room.id }, data: { lastStudyDay: '2020-01-01' } });
    expect((await state(ada.as, room.id)).room.streak).toBe(0);
  });
});
