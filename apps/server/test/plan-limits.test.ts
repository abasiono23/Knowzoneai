import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import { useAppSettings } from '../src/services/app-settings.js';
import { usePapers, type Paper } from '../src/services/exams.js';
import { accessFor, FREE_CLASSES, TUTOR_DAILY } from '../src/services/plan-limits.js';
import type { TutorAnswer } from '../src/services/tutor-ai.js';
import { signIn } from './helpers.js';

/**
 * The free / Plus / Pro split, limit by limit, with the dashboard's "everything is free" switch on
 * (the pre-launch default) and off (paid plans on).
 */

// Moderation and the tutor's model are fakes; counting, plans and every check are real.
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({ moderations: { create: async () => ({ results: [{ flagged: false }] }) } }),
}));
vi.mock('../src/services/tutor-ai.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/tutor-ai.js')>();
  return {
    ...real,
    tutorAnswer: vi.fn(async (userId: string): Promise<TutorAnswer> => {
      await prisma.usageEvent.create({
        data: { userId, feature: 'tutor_question', model: 'fake', inputTokens: 1, outputTokens: 1 },
      });
      return {
        summary: 'A short answer.',
        body: [{ type: 'p', text: 'More.' }],
        keyTerms: [],
        steps: [],
        finalAnswer: '',
        examples: [],
        commonMistakes: [],
        followUps: [],
        flashcards: [],
        quiz: [],
        subject: 'General',
        sources: [],
      };
    }),
  };
});

const paper = (id: string, number: number | null, year: number | null): Paper => ({
  id,
  exam: 'jamb',
  subject: 'physics',
  year,
  number,
  source: year ? 'licensed' : 'ai',
  minutes: 10,
  questions: [{ n: 1, topic: 'Motion', q: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'Because.' }],
});
const PAPERS = [paper('jamb-physics-p1', 1, null), paper('jamb-physics-p2', 2, null), paper('jamb-physics-2019', null, 2019)];

beforeAll(() => usePapers(PAPERS));
afterAll(() => usePapers(null));
afterEach(() => useAppSettings(null));

const paid = () => useAppSettings({ allFree: false });
const free = () => useAppSettings({ allFree: true });
type Plan = 'FREE' | 'PLUS' | 'PRO';
const setPlan = (id: string, plan: Plan) => prisma.user.update({ where: { id }, data: { plan } });

async function teacher() {
  const t = await signIn({ email: 'ngozi@example.com' });
  await t.as.post('/me/personalization', { learnerType: 'teacher', teacherRole: 'school-teacher', institution: 'Unity College' }).expect(200);
  await t.as.post('/me/onboarding/complete').expect(200);
  return t;
}
const newClass = (t: Awaited<ReturnType<typeof signIn>>, name: string) =>
  t.as.post('/teacher/classes', { name, subject: 'Chemistry', level: 'sss' });

const usedToday = (userId: string, n: number) =>
  prisma.usageEvent.createMany({
    data: Array.from({ length: n }, () => ({ userId, feature: 'tutor_question', model: 'fake', inputTokens: 0, outputTokens: 0 })),
  });

const pack = (userId: string, id: string) =>
  prisma.material.create({
    data: {
      id,
      userId,
      title: 'Mole concept',
      sourceType: 'topic',
      sourceLabel: 'Mole concept',
      options: { depth: 'Quick', difficulty: 'Intermediate', outputs: ['quiz'] },
      status: 'READY',
    },
  });

describe('what each plan opens', () => {
  it('opens everything while everything is free, whatever the plan', () => {
    free();
    for (const plan of ['FREE', 'PLUS', 'PRO', undefined] as const)
      expect(accessFor(plan)).toEqual({
        paidPlans: false,
        allPapers: true,
        offline: true,
        studyPlans: true,
        insights: true,
        maxClasses: null,
      });
  });

  it('follows the plan once paid plans are on', () => {
    paid();
    expect(accessFor('FREE')).toEqual({
      paidPlans: true,
      allPapers: false,
      offline: false,
      studyPlans: false,
      insights: false,
      maxClasses: FREE_CLASSES,
    });
    expect(accessFor('PLUS')).toEqual({
      paidPlans: true,
      allPapers: true,
      offline: true,
      studyPlans: true,
      insights: false,
      maxClasses: null,
    });
    expect(accessFor('PRO')).toMatchObject({ allPapers: true, offline: true, studyPlans: true, insights: true, maxClasses: null });
    expect(TUTOR_DAILY).toEqual({ FREE: 10, PLUS: 100, PRO: 300 });
    expect(FREE_CLASSES).toBe(1);
  });

  it('tells the app what the account can open, and updates when the switch or the plan changes', async () => {
    const { as, user } = await signIn();
    expect(user.access).toMatchObject({ paidPlans: false, offline: true, insights: true, maxClasses: null });
    paid();
    expect((await as.get('/me').expect(200)).body.user.access).toMatchObject({
      paidPlans: true,
      allPapers: false,
      offline: false,
      studyPlans: false,
      insights: false,
      maxClasses: 1,
    });
    await setPlan(user.id, 'PLUS');
    expect((await as.get('/me').expect(200)).body.user.access).toMatchObject({ offline: true, studyPlans: true, insights: false, maxClasses: null });
    await setPlan(user.id, 'PRO');
    expect((await as.get('/me').expect(200)).body.user.access).toMatchObject({ insights: true });
  });
});

describe('tutor questions a day', () => {
  // Every answer costs money, so the allowance holds whether or not everything else is free.
  for (const [name, mode] of [['paid plans on', paid], ['everything free', free]] as const) {
    it(`stops Free at 10, Plus at 100 and Pro at 300 (${name})`, async () => {
      mode();
      const { as, user } = await signIn();
      await usedToday(user.id, 9);
      await as.post('/tutor/conversations/limit001/messages', { text: 'The tenth' }).expect(201);
      const over = await as.post('/tutor/conversations/limit001/messages', { text: 'The eleventh' }).expect(429);
      expect(over.body.reason).toBe('tutor-limit');
      expect((await as.get('/tutor/usage').expect(200)).body.usage).toMatchObject({ limit: 10, used: 10, remaining: 0 });

      await setPlan(user.id, 'PLUS');
      await as.post('/tutor/conversations/limit001/messages', { text: 'On Plus' }).expect(201);
      await usedToday(user.id, 89);
      expect((await as.post('/tutor/conversations/limit001/messages', { text: 'Over 100' }).expect(429)).body.reason).toBe('tutor-limit');

      await setPlan(user.id, 'PRO');
      await as.post('/tutor/conversations/limit001/messages', { text: 'On Pro' }).expect(201);
      await usedToday(user.id, 199);
      expect((await as.get('/tutor/usage').expect(200)).body.usage).toMatchObject({ limit: 300, used: 300, remaining: 0 });
      await as.post('/tutor/conversations/limit001/messages', { text: 'Over 300' }).expect(429);
    });
  }

  it('counts a day from midnight in Lagos: yesterday’s questions are forgotten', async () => {
    paid();
    const { as, user } = await signIn();
    await usedToday(user.id, 10);
    await as.post('/tutor/conversations/limit002/messages', { text: 'Too many' }).expect(429);
    await prisma.usageEvent.updateMany({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 86_400_000) } });
    const usage = (await as.get('/tutor/usage').expect(200)).body.usage;
    expect(usage).toMatchObject({ used: 0, remaining: 10 });
    // The allowance starts again at the next 23:00 UTC, which is midnight in Lagos.
    expect(new Date(usage.resetAt).getUTCHours()).toBe(23);
    await as.post('/tutor/conversations/limit002/messages', { text: 'A new day' }).expect(201);
  });
});

describe('practice papers', () => {
  it('opens every paper to everyone while everything is free', async () => {
    free();
    const { as } = await signIn();
    for (const p of PAPERS) await as.get(`/exams/papers/${p.id}`).expect(200);
    expect((await as.get('/exams/jamb/physics').expect(200)).body.papers.every((p: { locked: boolean }) => !p.locked)).toBe(true);
  });

  it('gives Free paper 1 of each subject, and Plus and Pro all of them', async () => {
    paid();
    const { as, user } = await signIn();
    await as.get('/exams/papers/jamb-physics-p1').expect(200);
    expect((await as.get('/exams/papers/jamb-physics-p2').expect(403)).body.reason).toBe('pro');
    expect((await as.get('/exams/papers/jamb-physics-2019').expect(403)).body.reason).toBe('pro');
    // A locked paper can't be sat either.
    await as.post('/exams/papers/jamb-physics-p2/attempts', { mode: 'practice', answers: [0], seconds: 5 }).expect(403);
    const locked = (await as.get('/exams/jamb/physics').expect(200)).body.papers.map((p: { id: string; locked: boolean }) => [p.id, p.locked]);
    expect(locked).toEqual([
      ['jamb-physics-2019', true],
      ['jamb-physics-p1', false],
      ['jamb-physics-p2', true],
    ]);
    for (const plan of ['PLUS', 'PRO'] as const) {
      await setPlan(user.id, plan);
      for (const p of PAPERS) await as.get(`/exams/papers/${p.id}`).expect(200);
    }
  });

  it('lets a Free teacher set only paper 1 for a class', async () => {
    paid();
    const t = await teacher();
    const c = (await newClass(t, 'SS2 Physics').expect(201)).body.class;
    const set = (paperId: string) =>
      t.as.post('/teacher/assignments', {
        classId: c.id,
        kind: 'quiz',
        title: 'Paper',
        dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        source: { type: 'paper', paperId },
      });
    await set('jamb-physics-p1').expect(201);
    expect((await set('jamb-physics-p2').expect(402)).body.reason).toBe('upgrade');
    await setPlan(t.user.id, 'PLUS');
    await set('jamb-physics-p2').expect(201);
  });
});

describe('teacher classes', () => {
  it('has no plan limit while everything is free', async () => {
    free();
    const t = await teacher();
    await newClass(t, 'SS1 Chemistry').expect(201);
    await newClass(t, 'SS2 Chemistry').expect(201);
    await newClass(t, 'SS3 Chemistry').expect(201);
  });

  it('gives Free one active class, and Plus and Pro as many as they need', async () => {
    paid();
    const t = await teacher();
    const first = (await newClass(t, 'SS1 Chemistry').expect(201)).body.class;
    const refused = await newClass(t, 'SS2 Chemistry').expect(402);
    expect(refused.body.reason).toBe('class-limit');
    expect((await t.as.get('/teacher/classes').expect(200)).body.classes).toHaveLength(1);

    // Archiving the class makes room for another; the archived one can't then come back on Free.
    await t.as.patch(`/teacher/classes/${first.id}`, { archived: true }).expect(200);
    await newClass(t, 'SS2 Chemistry').expect(201);
    expect((await t.as.patch(`/teacher/classes/${first.id}`, { archived: false }).expect(402)).body.reason).toBe('class-limit');
    // Renaming an archived class is not bringing it back.
    await t.as.patch(`/teacher/classes/${first.id}`, { name: 'Old SS1' }).expect(200);

    await setPlan(t.user.id, 'PLUS');
    await t.as.patch(`/teacher/classes/${first.id}`, { archived: false }).expect(200);
    await newClass(t, 'SS3 Chemistry').expect(201);
    await setPlan(t.user.id, 'PRO');
    await newClass(t, 'JSS3 Science').expect(201);
  });

  it('keeps the classes a teacher already has when paid plans are switched on', async () => {
    free();
    const t = await teacher();
    const a = (await newClass(t, 'SS1 Chemistry').expect(201)).body.class;
    await newClass(t, 'SS2 Chemistry').expect(201);
    paid();
    const classes = (await t.as.get('/teacher/classes').expect(200)).body.classes;
    expect(classes.filter((c: { archived: boolean }) => !c.archived)).toHaveLength(2);
    // Both still work: only a third is refused.
    await t.as.post(`/teacher/classes/${a.id}/announcements`, { body: 'Test on Friday.' }).expect(201);
    await newClass(t, 'SS3 Chemistry').expect(402);
  });

  it('still makes the first class a teacher sets up while signing up', async () => {
    paid();
    const t = await signIn({ email: 'tunde@example.com' });
    await t.as
      .post('/me/personalization', {
        learnerType: 'teacher',
        teacherRole: 'school-teacher',
        institution: 'Unity College',
        firstClass: { name: 'SS2 Physics', subject: 'Physics', level: 'sss' },
      })
      .expect(200);
    await t.as.post('/me/onboarding/complete').expect(200);
    expect((await t.as.get('/teacher/classes').expect(200)).body.classes).toHaveLength(1);
    await newClass(t, 'SS3 Physics').expect(402);
  });
});

describe('offline saves', () => {
  it('are open to everyone while everything is free', async () => {
    free();
    const { as, user } = await signIn();
    await pack(user.id, 'packfree01');
    expect((await as.patch('/materials/packfree01', { saved: true, offline: true }).expect(200)).body.material.offline).toBe(true);
    await as.put('/me/videos/video-one/save', { collection: 'Saved', offline: true }).expect(200);
    expect((await as.get('/me/videos').expect(200)).body.offline).toEqual(['video-one']);
  });

  it('need Plus for study packs once paid plans are on', async () => {
    paid();
    const { as, user } = await signIn();
    await pack(user.id, 'packpaid01');
    // Saving to the library is free; keeping it offline is not.
    await as.patch('/materials/packpaid01', { saved: true }).expect(200);
    expect((await as.patch('/materials/packpaid01', { offline: true }).expect(402)).body.reason).toBe('upgrade');
    expect((await prisma.material.findUniqueOrThrow({ where: { id: 'packpaid01' } })).offline).toBe(false);
    await as.patch('/materials/packpaid01', { offline: false }).expect(200);

    await setPlan(user.id, 'PLUS');
    await as.patch('/materials/packpaid01', { offline: true }).expect(200);
    // Back on Free, what was kept offline stays, can be edited, and can be taken off.
    await setPlan(user.id, 'FREE');
    await as.patch('/materials/packpaid01', { offline: true, folder: 'Chemistry' }).expect(200);
    await as.patch('/materials/packpaid01', { offline: false }).expect(200);
    await as.patch('/materials/packpaid01', { offline: true }).expect(402);
  });

  it('need Plus for videos once paid plans are on', async () => {
    paid();
    const { as, user } = await signIn();
    await as.put('/me/videos/video-one/save', { collection: 'Saved' }).expect(200);
    expect((await as.put('/me/videos/video-one/save', { collection: 'Saved', offline: true }).expect(402)).body.reason).toBe('upgrade');
    expect((await as.get('/me/videos').expect(200)).body.offline).toEqual([]);
    await setPlan(user.id, 'PRO');
    await as.put('/me/videos/video-one/save', { collection: 'Saved', offline: true }).expect(200);
    expect((await as.get('/me/videos').expect(200)).body.offline).toEqual(['video-one']);
    // Back on Free, the video already kept offline can still be moved between collections.
    await setPlan(user.id, 'FREE');
    await as.put('/me/videos/video-one/save', { collection: 'Watch later', offline: true }).expect(200);
    await as.put('/me/videos/video-two/save', { collection: 'Saved', offline: true }).expect(402);
  });
});
