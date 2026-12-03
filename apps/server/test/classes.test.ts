import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import { usePapers, type Paper } from '../src/services/exams.js';
import type { StudyContent } from '../src/services/study-ai.js';
import { ANNOUNCEMENTS_PER_DAY, REMIND_EVERY_MS } from '../src/routes/classes.js';
import { http, signIn } from './helpers.js';

// Moderation flags anything containing "nasty". The study-pack AI is a fake; credits, the
// background processing, marking and every permission check are real.
const moderation = vi.hoisted(() => ({ down: false }));
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({
    moderations: {
      create: async ({ input }: { input: string }) => {
        if (moderation.down) throw new Error('moderation is down');
        return { results: [{ flagged: /nasty/i.test(input) }] };
      },
    },
  }),
}));

const ai = vi.hoisted(() => ({ fail: false, topics: [] as (string | undefined)[] }));
const question = (i: number, topic: string) => ({
  id: `q${i}`,
  type: 'mcq' as const,
  question: `Question ${i}?`,
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 1,
  explanation: `Because b (${i}).`,
  concept: topic,
  difficulty: 'easy' as const,
});
const CONTENT = (): StudyContent => ({
  summary: { tldr: 'Moles count particles.', overview: ['One mole is 6.02 × 10²³ particles.'] },
  notes: [{ heading: 'The mole', blocks: [{ type: 'p', text: 'n = m ÷ M' }] }],
  concepts: [{ term: 'Mole', definition: 'An amount of substance' }],
  keyPoints: [{ text: 'n = m ÷ M', importance: 'high' }],
  flashcards: [{ id: 'c1', front: 'n = ?', back: 'm ÷ M' }],
  quiz: [question(1, 'Moles'), question(2, 'Moles'), question(3, 'Molar mass'), question(4, 'Molar mass')],
  mindMap: { center: 'Moles', branches: [] },
  readingMinutes: 2,
});
vi.mock('../src/services/study-ai.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/study-ai.js')>();
  return {
    ...real,
    generateStudyContent: vi.fn(async (_u: string, src: { topic?: string }) => {
      ai.topics.push(src.topic);
      if (ai.fail) throw new Error('OpenAI timed out');
      return { content: CONTENT(), title: 'Mole concept', subject: 'Chemistry' };
    }),
  };
});

// A practice paper whose right answer is always option 2.
const PAPERS: Paper[] = [
  {
    id: 'jamb-physics-p1',
    exam: 'jamb',
    subject: 'physics',
    year: null,
    number: 1,
    source: 'ai',
    minutes: 40,
    questions: Array.from({ length: 6 }, (_, i) => ({
      n: i + 1,
      topic: i < 3 ? 'Motion' : 'Waves',
      q: `Paper question ${i + 1}?`,
      options: ['a', 'b', 'c', 'd'],
      answer: 2,
      explanation: 'Because c.',
    })),
  },
];
beforeAll(() => usePapers(PAPERS));
afterAll(() => usePapers(null));

type Person = Awaited<ReturnType<typeof signIn>>;
const NEXT_WEEK = () => new Date(Date.now() + 7 * 86_400_000).toISOString();

async function teacher(name = 'Ngozi Adeyemi', email = 'ngozi@example.com') {
  const t = await signIn({ email, metadata: { name, consent: { terms: true, privacy: true, age: true, marketing: false } } });
  await t.as.post('/me/personalization', { learnerType: 'teacher', teacherRole: 'school-teacher', institution: 'Unity College' }).expect(200);
  await t.as.post('/me/onboarding/complete').expect(200);
  return t;
}
const student = (name: string, email: string) =>
  signIn({ email, metadata: { name, consent: { terms: true, privacy: true, age: true, marketing: false } } });

async function classOf(t: Person, name = 'SS2 Chemistry') {
  const { body } = await t.as.post('/teacher/classes', { name, subject: 'Chemistry', level: 'sss' }).expect(201);
  return body.class as { id: string; joinCode: string; name: string };
}

/** A ready study pack that belongs to the teacher. */
async function pack(userId: string, id = 'packmoles1') {
  await prisma.material.create({
    data: {
      id,
      userId,
      title: 'Mole concept',
      subject: 'Chemistry',
      sourceType: 'topic',
      sourceLabel: 'Mole concept',
      options: { depth: 'Quick', difficulty: 'Intermediate', outputs: ['quiz'] },
      status: 'READY',
      content: CONTENT() as object,
    },
  });
  return id;
}

const quizFromPack = (t: Person, classId: string, materialId: string, extra: object = {}) =>
  t.as.post('/teacher/assignments', {
    classId,
    kind: 'quiz',
    title: 'Moles check-in',
    topic: 'Mole concept',
    dueAt: NEXT_WEEK(),
    source: { type: 'pack', materialId },
    ...extra,
  });

const inbox = async (p: Person) => (await p.as.get('/me/notifications').expect(200)).body.items as { template: string; href: string; params: Record<string, string> }[];

describe('signing up as a teacher', () => {
  it('gives the teaching role, keeps the school and makes the first class with a join code', async () => {
    const t = await signIn();
    await t.as
      .post('/me/personalization', {
        learnerType: 'teacher',
        teacherRole: 'school-teacher',
        institution: 'Unity College',
        teachLevels: ['sss'],
        subjects: ['Chemistry'],
        teacherGoals: ['save-time'],
        firstClass: { name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' },
      })
      .expect(200);
    const done = await t.as.post('/me/onboarding/complete').expect(200);
    expect(done.body.user).toMatchObject({ role: 'teacher', school: 'Unity College' });
    const { body } = await t.as.get('/teacher/classes').expect(200);
    expect(body.classes).toHaveLength(1);
    expect(body.classes[0]).toMatchObject({ name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss', studentCount: 0, archived: false });
    expect(body.classes[0].joinCode).toMatch(/^[A-Z0-9]{6}$/);
    // Finishing onboarding again never makes a second one.
    await t.as.post('/me/onboarding/complete').expect(200);
    expect((await t.as.get('/teacher/classes')).body.classes).toHaveLength(1);
    // Saying you teach doesn't make you a verified teacher: staff decide that.
    expect(await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).toMatchObject({ role: 'teacher', teacherVerified: false });
  });

  it('screens the first class named while signing up, and still finishes signing up', async () => {
    const signUp = async (email: string, firstClass: object, institution = 'Unity College') => {
      const t = await signIn({ email, metadata: { name: 'Ngozi Adeyemi', consent: { terms: true, privacy: true, age: true, marketing: false } } });
      await t.as.post('/me/personalization', { learnerType: 'teacher', teacherRole: 'school-teacher', institution, firstClass }).expect(200);
      const done = await t.as.post('/me/onboarding/complete').expect(200);
      expect(done.body.user).toMatchObject({ role: 'teacher', onboardingComplete: true });
      return { classes: (await t.as.get('/teacher/classes').expect(200)).body.classes as { name: string }[], user: done.body.user };
    };
    // A name moderation flags, or one carrying a way to reach the teacher outside the app, makes no class.
    expect((await signUp('a@example.com', { name: 'Nasty class', subject: 'Chemistry', level: 'sss' })).classes).toEqual([]);
    expect((await signUp('b@example.com', { name: 'SS2 Chem, WhatsApp 08091116264', subject: 'Chemistry', level: 'sss' })).classes).toEqual([]);
    expect((await signUp('c@example.com', { name: 'SS2 Chem', subject: 'join t.me/mrsbello', level: 'sss' })).classes).toEqual([]);
    // Nor does one that can't be checked because moderation is unreachable.
    moderation.down = true;
    try {
      expect((await signUp('d@example.com', { name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' })).classes).toEqual([]);
    } finally {
      moderation.down = false;
    }
    // The school typed while signing up is shown on the profile: contact details in it are dropped.
    const withPhone = await signUp('e@example.com', { name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' }, 'Unity College 08091116264');
    expect(withPhone.classes.map((c) => c.name)).toEqual(['SS2 Chemistry']);
    expect(withPhone.user).not.toHaveProperty('school');
    expect(await prisma.teachClass.count()).toBe(1);
  });
});

describe('who can use the teacher endpoints', () => {
  it('turns away signed-out visitors and learners from every teacher endpoint', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    const learner = await student('Tunde Bakare', 'tunde@example.com');
    const calls: [method: 'get' | 'post' | 'patch' | 'delete', path: string][] = [
      ['get', '/teacher/overview'],
      ['get', '/teacher/classes'],
      ['get', '/teacher/papers'],
      ['post', '/teacher/classes'],
      ['get', `/teacher/classes/${c.id}`],
      ['patch', `/teacher/classes/${c.id}`],
      ['post', `/teacher/classes/${c.id}/code`],
      ['get', `/teacher/classes/${c.id}/export`],
      ['get', `/teacher/classes/${c.id}/students/x`],
      ['delete', `/teacher/classes/${c.id}/students/x`],
      ['post', `/teacher/classes/${c.id}/announcements`],
      ['delete', '/teacher/announcements/x'],
      ['post', '/teacher/assignments'],
      ['get', `/teacher/assignments/${a.id}`],
      ['delete', `/teacher/assignments/${a.id}`],
      ['post', `/teacher/assignments/${a.id}/remind`],
    ];
    for (const [method, path] of calls) {
      await http()[method](path).expect(401);
      const res = await learner.as[method](path);
      expect([path, res.status, res.body.reason]).toEqual([path, 403, 'not-teacher']);
    }
    // Nothing was changed along the way.
    expect((await t.as.get(`/teacher/assignments/${a.id}`).expect(200)).body.assignment.title).toBe('Moles check-in');
  });

  it('keeps one teacher out of another teacher’s classes, students and work', async () => {
    const mine = await teacher();
    const c = await classOf(mine);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const packId = await pack(mine.sub);
    const a = (await quizFromPack(mine, c.id, packId).expect(201)).body.assignment;
    const note = (await mine.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Test on Friday' }).expect(201)).body.announcement;

    const other = await teacher('Emeka Nwosu', 'emeka@example.com');
    await other.as.get(`/teacher/classes/${c.id}`).expect(404);
    await other.as.patch(`/teacher/classes/${c.id}`, { archived: true }).expect(404);
    await other.as.post(`/teacher/classes/${c.id}/code`).expect(404);
    await other.as.get(`/teacher/classes/${c.id}/export`).expect(404);
    await other.as.get(`/teacher/classes/${c.id}/students/${kid.sub}`).expect(404);
    await other.as.delete(`/teacher/classes/${c.id}/students/${kid.sub}`).expect(404);
    await other.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Hello' }).expect(404);
    await other.as.delete(`/teacher/announcements/${note.id}`).expect(404);
    await other.as.get(`/teacher/assignments/${a.id}`).expect(404);
    await other.as.post(`/teacher/assignments/${a.id}/remind`).expect(404);
    await other.as.delete(`/teacher/assignments/${a.id}`).expect(404);
    // Setting work for someone else's class, or from someone else's study pack, is refused too.
    await quizFromPack(other, c.id, packId).expect(404);
    const theirs = await classOf(other, 'JSS3 Science');
    await quizFromPack(other, theirs.id, packId).expect(404);
    expect((await other.as.get('/teacher/overview').expect(200)).body.totals.students).toBe(0);
    // The student is still there, and so is everything else.
    expect((await mine.as.get(`/teacher/classes/${c.id}`).expect(200)).body.class).toMatchObject({ studentCount: 1, archived: false, joinCode: c.joinCode });
  });

  it('shows class work only to the class’s own students, and never the answers before they hand in', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    const outsider = await student('Chidi Eze', 'chidi@example.com');
    await outsider.as.get(`/classes/${c.id}`).expect(404);
    await outsider.as.get(`/classes/assignments/${a.id}`).expect(404);
    await outsider.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 1] }).expect(404);
    await outsider.as.post(`/classes/${c.id}/leave`).expect(404);

    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const seen = (await kid.as.get(`/classes/assignments/${a.id}`).expect(200)).body.assignment;
    expect(seen.questions).toHaveLength(4);
    expect(JSON.stringify(seen)).not.toMatch(/correctIndex|explanation|Because b/);
    // Students never get a teacher's email, and a teacher's roster never has a student's.
    const mine = (await kid.as.get('/classes').expect(200)).body;
    expect(mine.classes[0]).toMatchObject({ name: 'SS2 Chemistry', teacherName: 'Ngozi Adeyemi', pending: 1 });
    expect(JSON.stringify(mine)).not.toContain('ngozi@example.com');
    const detail = (await t.as.get(`/teacher/classes/${c.id}`).expect(200)).body;
    expect(detail.class.students[0]).toMatchObject({ id: kid.sub, name: 'Zainab Musa' });
    expect(JSON.stringify(detail)).not.toContain('zainab@example.com');
  });
});

describe('classes', () => {
  it('lets students join by code, tells the teacher, and stops at wrong codes and the teacher’s own class', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: 'ZZZZZZ' }).expect(404);
    await kid.as.post('/classes/join', { code: 'no' }).expect(400);
    // Typed in lower case with spaces still works.
    const joined = await kid.as.post('/classes/join', { code: ` ${c.joinCode.toLowerCase()} ` }).expect(200);
    expect(joined.body).toMatchObject({ classId: c.id, className: 'SS2 Chemistry', teacherName: 'Ngozi Adeyemi', alreadyJoined: false });
    expect((await kid.as.post('/classes/join', { code: c.joinCode }).expect(200)).body.alreadyJoined).toBe(true);
    // Teacher accounts don't join classes as students, their own or anyone else's.
    expect((await t.as.post('/classes/join', { code: c.joinCode }).expect(403)).body.reason).toBe('teacher-account');
    const other = await teacher('Emeka Nwosu', 'emeka@example.com');
    expect((await other.as.post('/classes/join', { code: c.joinCode }).expect(403)).body.reason).toBe('teacher-account');
    // …but nothing else students have is closed to them: the same account reads the library and its own study packs.
    await other.as.get('/exams').expect(200);
    await other.as.get('/materials').expect(200);
    await other.as.get('/me/notifications').expect(200);
    expect((await t.as.get(`/teacher/classes/${c.id}`)).body.class.studentCount).toBe(1);
    expect((await inbox(t))[0]).toMatchObject({ template: 'classJoined', href: `/class/${c.id}`, params: { name: 'Zainab M.', className: 'SS2 Chemistry' } });
  });

  it('removes a student with their work, gives a new code, and archives', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 0, 0] }).expect(200);

    await t.as.delete(`/teacher/classes/${c.id}/students/${kid.sub}`).expect(200);
    await t.as.delete(`/teacher/classes/${c.id}/students/${kid.sub}`).expect(404);
    expect(await prisma.assignmentSubmission.count()).toBe(0);
    await kid.as.get(`/classes/${c.id}`).expect(404);
    expect((await kid.as.get('/classes').expect(200)).body.classes).toEqual([]);

    const { body: fresh } = await t.as.post(`/teacher/classes/${c.id}/code`).expect(200);
    expect(fresh.joinCode).not.toBe(c.joinCode);
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(404);
    await kid.as.post('/classes/join', { code: fresh.joinCode }).expect(200);

    const archived = await t.as.patch(`/teacher/classes/${c.id}`, { archived: true, name: 'SS2 Chemistry (2026)' }).expect(200);
    expect(archived.body.class).toMatchObject({ archived: true, name: 'SS2 Chemistry (2026)', activeAssignments: 0 });
    const late = await student('Tunde Bakare', 'tunde@example.com');
    await late.as.post('/classes/join', { code: fresh.joinCode }).expect(404);
    expect((await quizFromPack(t, c.id, 'packmoles1').expect(409)).body.reason).toBe('archived');
    expect((await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 1] }).expect(409)).body.reason).toBe('archived');
    expect((await t.as.get('/teacher/overview').expect(200)).body.classes).toEqual([]);
    const back = await t.as.patch(`/teacher/classes/${c.id}`, { archived: false });
    expect([back.status, back.body.reason, back.body.class?.archived]).toEqual([200, undefined, false]);
  });

  it('lets a student leave, taking their work with them', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 1] }).expect(200);
    await kid.as.post(`/classes/${c.id}/leave`).expect(200);
    expect((await t.as.get(`/teacher/assignments/${a.id}`).expect(200)).body.assignment).toMatchObject({ submitted: 0, total: 0, results: [] });
  });
});

describe('assignments', () => {
  it('sets a quiz from a study pack, tells the class, marks it and reports per question', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const [zainab, tunde, quiet] = await Promise.all([
      student('Zainab Musa', 'zainab@example.com'),
      student('Tunde Bakare', 'tunde@example.com'),
      student('Halima Bello', 'halima@example.com'),
    ]);
    for (const s of [zainab, tunde, quiet]) await s.as.post('/classes/join', { code: c.joinCode }).expect(200);
    // Halima switched class notifications off.
    await quiet.as
      .post('/me/settings', { notifications: { categories: { reminders: true, streak: true, quests: true, classes: false, referrals: true, news: false } } })
      .expect(200);

    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    expect(a).toMatchObject({ kind: 'quiz', status: 'ready', questionCount: 4, submitted: 0, total: 3, avgScore: null });
    expect((await inbox(zainab))[0]).toMatchObject({ template: 'classAssignment', href: `/class-work/${a.id}`, params: { className: 'SS2 Chemistry', title: 'Moles check-in' } });
    expect((await inbox(quiet)).some((n) => n.template === 'classAssignment')).toBe(false);

    await zainab.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1] }).expect(400);
    const first = await zainab.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 0, null] }).expect(200);
    expect(first.body.attempt).toEqual({ score: 2, total: 4 });
    expect(first.body.assignment).toMatchObject({ done: true, score: 2, total: 4 });
    // Retries are on, so the answers stay hidden until the due date.
    expect(first.body.assignment.questions[0].correctIndex).toBeUndefined();
    // A worse retry doesn't lower the score; a better one raises it.
    await zainab.as.post(`/classes/assignments/${a.id}/submit`, { answers: [0, 0, 0, 0] }).expect(200);
    const best = await zainab.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 0] }).expect(200);
    expect(best.body.assignment.submission).toMatchObject({ score: 3, total: 4, attempts: 3 });
    await tunde.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 0, 0, 0] }).expect(200);
    // Class work earns XP once, not per retry.
    expect((await zainab.as.get('/me')).body.user.xp).toBe(15);

    const report = (await t.as.get(`/teacher/assignments/${a.id}`).expect(200)).body.assignment;
    expect(report).toMatchObject({ className: 'SS2 Chemistry', submitted: 2, total: 3, avgScore: 0.5 });
    expect(report.results.map((r: { name: string; score: number | null }) => [r.name, r.score])).toEqual([
      ['Zainab Musa', 0.75],
      ['Tunde Bakare', 0.25],
      ['Halima Bello', null],
    ]);
    expect(report.results[0]).toMatchObject({ attempts: 3, answers: [1, 1, 1, 0], late: false });
    expect(report.questions[0]).toMatchObject({ correctIndex: 1, correctRate: 1, picks: [0, 2, 0, 0], topic: 'Moles' });
    expect(report.questions[3]).toMatchObject({ correctRate: 0, picks: [2, 0, 0, 0], topic: 'Molar mass' });

    const { body: reminded } = await t.as.post(`/teacher/assignments/${a.id}/remind`).expect(200);
    expect(reminded.waiting).toBe(1);
    expect((await inbox(zainab)).some((n) => n.template === 'classReminder')).toBe(false);

    const detail = (await t.as.get(`/teacher/classes/${c.id}`).expect(200)).body.class;
    expect(detail.avgScore).toBe(0.5);
    expect(detail.topics[0]).toMatchObject({ topic: 'Molar mass', right: 1, total: 4, studentsStruggling: 2 });
    expect(detail.students.find((s: { name: string }) => s.name === 'Tunde Bakare')).toMatchObject({ assigned: 1, completed: 1, avgScore: 0.25, weakTopics: ['Moles', 'Molar mass'] });
    const overview = (await t.as.get('/teacher/overview').expect(200)).body;
    expect(overview.totals).toMatchObject({ students: 3, activeAssignments: 1, avgScore: 0.5, submissionsThisWeek: 2 });
    expect(overview.needsAttention[0]).toMatchObject({ classId: c.id, topic: 'Molar mass', studentsStruggling: 2 });
    expect(overview.upcoming[0]).toMatchObject({ id: a.id, className: 'SS2 Chemistry' });

    const progress = (await t.as.get(`/teacher/classes/${c.id}/students/${tunde.sub}`).expect(200)).body;
    expect(progress.student).toMatchObject({ name: 'Tunde Bakare', completed: 1, assigned: 1, avgScore: 0.25 });
    expect(progress.results[0]).toMatchObject({ assignmentId: a.id, score: 0.25, late: false });
    expect(progress.topics[0]).toEqual({ topic: 'Molar mass', wrong: 2, total: 2 });

    await t.as.delete(`/teacher/assignments/${a.id}`).expect(200);
    await zainab.as.get(`/classes/assignments/${a.id}`).expect(404);
  });

  it('with retries off takes one attempt and then shows the answers', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const a = (await quizFromPack(t, c.id, await pack(t.sub), { allowRetries: false, source: { type: 'pack', materialId: 'packmoles1', count: 2 } }).expect(201)).body.assignment;
    expect(a.questionCount).toBe(2);
    const done = await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 0] }).expect(200);
    expect(done.body.assignment.questions[1]).toMatchObject({ correctIndex: 1, explanation: 'Because b (2).' });
    expect((await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1] }).expect(409)).body.reason).toBe('no-retries');
  });

  it('refuses another try at a quiz once its answers have been shown to that student', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const [kid, late] = await Promise.all([student('Zainab Musa', 'zainab@example.com'), student('Tunde Bakare', 'tunde@example.com')]);
    for (const s of [kid, late]) await s.as.post('/classes/join', { code: c.joinCode }).expect(200);
    // Retries on, answers shown after the due date.
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    const first = await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [0, 0, 0, 0] }).expect(200);
    expect(first.body.attempt).toEqual({ score: 0, total: 4 });
    expect(first.body.assignment).toMatchObject({ allowRetries: true });
    expect(first.body.assignment.questions[0].correctIndex).toBeUndefined();

    // The due date passes: the student who handed in now sees every right answer…
    await prisma.classAssignment.update({ where: { id: a.id }, data: { dueAt: new Date(Date.now() - 60_000) } });
    const shown = (await kid.as.get(`/classes/assignments/${a.id}`).expect(200)).body.assignment;
    expect(shown.questions.map((q: { correctIndex: number }) => q.correctIndex)).toEqual([1, 1, 1, 1]);
    // …so the app is told there are no more tries, and copying the answers in is refused.
    expect(shown.allowRetries).toBe(false);
    const again = await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 1] }).expect(409);
    expect(again.body.reason).toBe('answers-shown');
    expect(await prisma.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: a.id, userId: kid.sub } })).toMatchObject({ score: 0, attempts: 1 });
    expect((await t.as.get(`/teacher/assignments/${a.id}`).expect(200)).body.assignment.results.find((r: { studentId: string }) => r.studentId === kid.sub)).toMatchObject({ score: 0, attempts: 1 });

    // Someone who never handed in hasn't seen the answers: they can still hand in (late), once.
    const before = (await late.as.get(`/classes/assignments/${a.id}`).expect(200)).body.assignment;
    expect(before.questions[0].correctIndex).toBeUndefined();
    expect((await late.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 0, 0, 0] }).expect(200)).body.attempt).toEqual({ score: 1, total: 4 });
    expect((await late.as.post(`/classes/assignments/${a.id}/submit`, { answers: [1, 1, 1, 1] }).expect(409)).body.reason).toBe('answers-shown');

    // With answers never shown, retries stay open after the due date as before.
    const hiddenAnswers = (await quizFromPack(t, c.id, 'packmoles1', { showAnswers: false, title: 'No answers shown' }).expect(201)).body.assignment;
    await kid.as.post(`/classes/assignments/${hiddenAnswers.id}/submit`, { answers: [0, 0, 0, 0] }).expect(200);
    await prisma.classAssignment.update({ where: { id: hiddenAnswers.id }, data: { dueAt: new Date(Date.now() - 60_000) } });
    expect((await kid.as.post(`/classes/assignments/${hiddenAnswers.id}/submit`, { answers: [1, 1, 1, 1] }).expect(200)).body.assignment.submission).toMatchObject({ score: 4, attempts: 2 });
  });

  it('sets a quiz from a practice paper', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const input = { classId: c.id, kind: 'quiz', title: 'JAMB Physics practice', dueAt: NEXT_WEEK() };
    await t.as.post('/teacher/assignments', { ...input, source: { type: 'paper', paperId: 'nope' } }).expect(404);
    expect((await t.as.get('/teacher/papers').expect(200)).body.papers).toEqual([{ id: 'jamb-physics-p1', exam: 'jamb', subject: 'physics', year: null, number: 1, questions: 6, locked: false }]);
    const a = (await t.as.post('/teacher/assignments', { ...input, source: { type: 'paper', paperId: 'jamb-physics-p1', count: 5 } }).expect(201)).body.assignment;
    expect(a.questionCount).toBe(5);
    const done = await kid.as.post(`/classes/assignments/${a.id}/submit`, { answers: [2, 2, 2, 0, 0] }).expect(200);
    expect(done.body.attempt).toEqual({ score: 3, total: 5 });
    expect((await t.as.get(`/teacher/classes/${c.id}`)).body.class.students[0].weakTopics).toEqual(['Waves']);
  });

  it('sets reading, a video and a Kora lesson, which students mark as done', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const base = { classId: c.id, dueAt: NEXT_WEEK() };
    const set = (body: object) => t.as.post('/teacher/assignments', { ...base, ...body });

    const notes = (await set({ kind: 'reading', title: 'Read: the mole', source: { type: 'notes', text: 'One mole is 6.02 × 10²³ particles. Learn n = m ÷ M.' } }).expect(201)).body.assignment;
    const fromPack = (await set({ kind: 'reading', title: 'Lesson notes', source: { type: 'pack', materialId: await pack(t.sub) } }).expect(201)).body.assignment;
    const book = (await set({ kind: 'reading', title: 'Chapter 3', source: { type: 'link', link: '/books/summary/ng-sss/moles', label: 'Moles summary' } }).expect(201)).body.assignment;
    const video = (await set({ kind: 'video', title: 'Watch: moles', source: { type: 'link', link: 'https://youtu.be/dQw4w9WgXcQ' } }).expect(201)).body.assignment;
    const kora = (await set({ kind: 'kora', title: 'Kora: moles', source: { type: 'link', link: 'https://app.knowzoneai.com/kora/chem-moles-1' } }).expect(201)).body.assignment;

    // Links that leave the app, or don't fit the kind of work, are refused.
    await set({ kind: 'reading', title: 'x', source: { type: 'link', link: 'https://evil.example/books/x' } }).expect(400);
    await set({ kind: 'reading', title: 'x', source: { type: 'link', link: '/settings/delete' } }).expect(400);
    await set({ kind: 'kora', title: 'x', source: { type: 'link', link: '/books/read/1' } }).expect(400);
    expect((await set({ kind: 'video', title: 'x', source: { type: 'link', link: 'https://example.com/v' } }).expect(400)).body.reason).toBe('not-video');
    await set({ kind: 'video', title: 'x', source: { type: 'notes', text: 'Some notes that are long enough.' } }).expect(400);
    await set({ kind: 'quiz', title: 'x', source: { type: 'notes', text: 'Some notes that are long enough.' } }).expect(400);
    await set({ kind: 'reading', title: 'x', dueAt: new Date(Date.now() - 86_400_000).toISOString(), source: { type: 'notes', text: 'Some notes that are long enough.' } }).expect(400);
    expect((await set({ kind: 'reading', title: 'A nasty title', source: { type: 'notes', text: 'Some notes that are long enough.' } }).expect(422)).body.reason).toBe('blocked');

    const view = async (id: string) => (await kid.as.get(`/classes/assignments/${id}`).expect(200)).body.assignment;
    expect((await view(notes.id)).content).toEqual({ text: 'One mole is 6.02 × 10²³ particles. Learn n = m ÷ M.' });
    expect((await view(fromPack.id)).content).toMatchObject({ title: 'Mole concept', summary: { tldr: 'Moles count particles.' }, notes: [{ heading: 'The mole' }] });
    expect((await view(book.id)).content).toEqual({ href: '/books/summary/ng-sss/moles', title: 'Moles summary' });
    expect((await view(video.id)).content).toEqual({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    expect((await view(kora.id)).content).toEqual({ href: '/kora/chem-moles-1' });

    expect((await kid.as.get('/classes').expect(200)).body.work).toHaveLength(5);
    const done = await kid.as.post(`/classes/assignments/${video.id}/submit`).expect(200);
    expect(done.body.assignment).toMatchObject({ done: true, score: null });
    const mine = (await kid.as.get(`/classes/${c.id}`).expect(200)).body.class;
    expect(mine.pending).toBe(4);
    expect(mine.work.find((w: { id: string }) => w.id === video.id).done).toBe(true);
    const report = (await t.as.get(`/teacher/assignments/${video.id}`).expect(200)).body.assignment;
    expect(report).toMatchObject({ submitted: 1, avgScore: null, questions: [] });
    expect(report.results[0]).toMatchObject({ name: 'Zainab Musa', score: null });
    expect(report.results[0].submittedAt).toBeTruthy();
  });

  it('writes an AI quiz through the study-pack service for one credit, and tells the class when it is ready', async () => {
    ai.fail = false;
    ai.topics.length = 0;
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const before = (await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).aiCredits;
    const input = { classId: c.id, kind: 'quiz', title: 'Moles quiz', topic: 'Mole concept', dueAt: NEXT_WEEK(), source: { type: 'ai', count: 3 } };
    await t.as.post('/teacher/assignments', { ...input, topic: '' }).expect(400);
    const res = await t.as.post('/teacher/assignments', input).expect(202);
    expect(res.body.assignment).toMatchObject({ status: 'preparing', questionCount: 0 });

    let report;
    for (let i = 0; i < 60; i++) {
      report = (await t.as.get(`/teacher/assignments/${res.body.assignment.id}`).expect(200)).body.assignment;
      if (report.status !== 'preparing') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(report).toMatchObject({ status: 'ready', questionCount: 3 });
    expect(ai.topics).toEqual(['Mole concept']);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).aiCredits).toBe(before - 1);
    // The pack it was made from is in the teacher's own materials.
    expect((await t.as.get('/materials').expect(200)).body.materials[0]).toMatchObject({ title: 'Mole concept', status: 'ready', subject: 'Chemistry' });
    expect((await inbox(kid)).filter((n) => n.template === 'classAssignment')).toHaveLength(1);
    expect((await kid.as.get(`/classes/assignments/${report.id}`).expect(200)).body.assignment.questions).toHaveLength(3);
  });

  it('marks a failed AI quiz as failed, returns the credit and tells no one', async () => {
    ai.fail = true;
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const before = (await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).aiCredits;
    const res = await t.as
      .post('/teacher/assignments', { classId: c.id, kind: 'quiz', title: 'Moles quiz', topic: 'Mole concept', dueAt: NEXT_WEEK(), source: { type: 'ai', count: 5 } })
      .expect(202);
    let report;
    for (let i = 0; i < 60; i++) {
      report = (await t.as.get(`/teacher/assignments/${res.body.assignment.id}`).expect(200)).body.assignment;
      if (report.status !== 'preparing') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    ai.fail = false;
    expect(report.status).toBe('failed');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: t.sub } })).aiCredits).toBe(before);
    expect((await kid.as.get('/classes').expect(200)).body.work).toEqual([]);
    await kid.as.get(`/classes/assignments/${report.id}`).expect(404);
    expect((await inbox(kid)).some((n) => n.template === 'classAssignment')).toBe(false);

    // With no credits left, nothing is set at all.
    await prisma.user.update({ where: { id: t.sub }, data: { aiCredits: 0 } });
    const none = await t.as
      .post('/teacher/assignments', { classId: c.id, kind: 'quiz', title: 'Moles quiz', topic: 'Mole concept', dueAt: NEXT_WEEK(), source: { type: 'ai' } })
      .expect(402);
    expect(none.body.reason).toBe('no-credits');
    expect(await prisma.classAssignment.count()).toBe(1);
  });
});

describe('announcements and export', () => {
  it('posts an announcement to the class, screens it, and lets the teacher delete it', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: '  ' }).expect(400);
    expect((await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'You are all nasty' }).expect(422)).body.reason).toBe('blocked');
    const { body } = await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Test on Friday. Revise moles.' }).expect(201);
    expect((await inbox(kid))[0]).toMatchObject({ template: 'classAnnouncement', href: `/my-classes/${c.id}`, params: { className: 'SS2 Chemistry', text: 'Test on Friday. Revise moles.' } });
    expect((await kid.as.get(`/classes/${c.id}`).expect(200)).body.class.announcements[0]).toMatchObject({ id: body.announcement.id, body: 'Test on Friday. Revise moles.' });
    expect((await t.as.get(`/teacher/classes/${c.id}`).expect(200)).body.class.announcements).toHaveLength(1);
    await t.as.delete(`/teacher/announcements/${body.announcement.id}`).expect(200);
    expect((await kid.as.get(`/classes/${c.id}`).expect(200)).body.class.announcements).toEqual([]);
  });

  it('keeps phone numbers, emails, @names and links out of what a teacher posts to a class', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const refused = async (res: { status: number; body: { reason?: string } }, what: string) => {
      expect(res.status, what).toBe(422);
      expect(res.body.reason, what).toBe('contact-info');
    };
    for (const body of [
      'Extra lessons: call me on 0809 111 6264',
      'Message me on +234 809 111 6264',
      'Send your work to mrsbello@example.com',
      'Follow @mrs_bello for answers',
      'Join the group: https://chat.whatsapp.com/AbC123',
      'Join wa.me/2348091116264',
      'My Telegram: mrsbello',
      'Notes are on mrsbello-tutors.com',
    ])
      await refused(await t.as.post(`/teacher/classes/${c.id}/announcements`, { body }), body);
    expect(await prisma.classAnnouncement.count()).toBe(0);
    expect((await inbox(kid)).some((n) => n.template === 'classAnnouncement')).toBe(false);

    // Assignment titles, topics, instructions, typed notes and link labels are checked the same way.
    const work = (extra: object) => t.as.post('/teacher/assignments', { classId: c.id, kind: 'reading', title: 'Read this', dueAt: NEXT_WEEK(), source: { type: 'notes', text: 'Moles count particles. One mole is 6.02 × 10²³ particles.' }, ...extra });
    await refused(await work({ title: 'Read this, then call 08091116264' }), 'title');
    await refused(await work({ topic: 'Ask @mrs_bello' }), 'topic');
    await refused(await work({ instructions: 'Email answers to mrsbello@example.com' }), 'instructions');
    await refused(await work({ source: { type: 'notes', text: 'For private lessons WhatsApp me: 0809 111 6264. Moles count particles.' } }), 'notes');
    await refused(await work({ source: { type: 'link', link: '/books/chemistry-1', label: 'More at t.me/mrsbello' } }), 'label');
    await refused(await work({ kind: 'video', source: { type: 'link', link: 'https://youtu.be/dQw4w9WgXcQ', label: 'Call 08091116264' } }), 'video label');
    // A link label is screened by moderation too (it used to skip it).
    const flaggedLabel = await work({ source: { type: 'link', link: '/books/chemistry-1', label: 'A nasty label' } });
    expect([flaggedLabel.status, flaggedLabel.body.reason]).toEqual([422, 'blocked']);
    expect(await prisma.classAssignment.count()).toBe(0);
    // Class names too.
    await refused(await t.as.post('/teacher/classes', { name: 'Chem 0809 111 6264', subject: 'Chemistry', level: 'sss' }), 'class name');
    await refused(await t.as.patch(`/teacher/classes/${c.id}`, { name: 'Chem @mrs_bello' }), 'rename');

    // Ordinary teaching text goes through: dates, times, page numbers, scores and science.
    await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Test on 12/03/2026 at 10:30. Revise pages 120-135. Avogadro: 6.02214076 × 10^23. Pass mark 50/100.' }).expect(201);
    await work({ title: 'Read chapters 3-4', instructions: 'Due 2026-12-10. Answer questions 1 to 20.', source: { type: 'link', link: '/books/chemistry-1', label: 'Chemistry book 1, chapter 3' } }).expect(201);
    // The video itself is still a YouTube link: only the words around it are checked.
    await work({ kind: 'video', title: 'Watch: the mole', source: { type: 'link', link: 'https://youtu.be/dQw4w9WgXcQ', label: 'The mole explained' } }).expect(201);
  });

  it('limits announcements to 10 a day per class (deleting one frees nothing) and reminders to one per assignment per 12 hours', async () => {
    const t = await teacher();
    const c = await classOf(t);
    await prisma.user.update({ where: { id: t.sub }, data: { plan: 'PLUS' } });
    const other = await classOf(t, 'SS3 Chemistry');
    const kid = await student('Zainab Musa', 'zainab@example.com');
    await kid.as.post('/classes/join', { code: c.joinCode }).expect(200);
    let last = '';
    for (let i = 0; i < ANNOUNCEMENTS_PER_DAY; i++)
      last = (await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: `Note ${i + 1}` }).expect(201)).body.announcement.id;
    const refused = await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'One more' }).expect(429);
    expect(refused.body.reason).toBe('rate-limited');
    await t.as.delete(`/teacher/announcements/${last}`).expect(200);
    await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'One more' }).expect(429);
    expect((await inbox(kid)).filter((n) => n.template === 'classAnnouncement')).toHaveLength(ANNOUNCEMENTS_PER_DAY);
    // The limit is per class, and starts again the next day.
    await t.as.post(`/teacher/classes/${other.id}/announcements`, { body: 'Hello SS3' }).expect(201);
    await prisma.teachClass.update({ where: { id: c.id }, data: { announcedDay: '2026-01-01' } });
    await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'A new day' }).expect(201);

    // Reminders: once per assignment, then again after 12 hours.
    const a = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    const b = (await quizFromPack(t, c.id, 'packmoles1', { title: 'Second quiz' }).expect(201)).body.assignment;
    const reminders = async () => (await inbox(kid)).filter((n) => n.template === 'classReminder').length;
    expect((await t.as.post(`/teacher/assignments/${a.id}/remind`).expect(200)).body).toEqual({ reminded: 1, waiting: 1 });
    expect((await t.as.post(`/teacher/assignments/${a.id}/remind`).expect(429)).body.reason).toBe('rate-limited');
    expect(await reminders()).toBe(1);
    await t.as.post(`/teacher/assignments/${b.id}/remind`).expect(200);
    await prisma.classAssignment.update({ where: { id: a.id }, data: { remindedAt: new Date(Date.now() - REMIND_EVERY_MS - 1000) } });
    await t.as.post(`/teacher/assignments/${a.id}/remind`).expect(200);
    expect(await reminders()).toBe(3);
    // Two taps at once send one reminder.
    await prisma.classAssignment.update({ where: { id: a.id }, data: { remindedAt: null } });
    const both = await Promise.all([t.as.post(`/teacher/assignments/${a.id}/remind`), t.as.post(`/teacher/assignments/${a.id}/remind`)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 429]);
  });

  it('turns posting off for a teacher staff have limited from commenting', async () => {
    const t = await teacher();
    const c = await classOf(t);
    await prisma.user.update({ where: { id: t.sub }, data: { restriction: { kind: 'restricted', reason: 'Spam', at: Date.now(), limits: ['comments'] } } });
    expect((await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Hello class' }).expect(403)).body.reason).toBe('restricted');
    expect((await t.as.post('/teacher/classes', { name: 'Another', subject: 'Chemistry', level: 'sss' }).expect(403)).body.reason).toBe('restricted');
    expect((await quizFromPack(t, c.id, await pack(t.sub)).expect(403)).body.reason).toBe('restricted');
    // A limit that has run out no longer applies.
    await prisma.user.update({ where: { id: t.sub }, data: { restriction: { kind: 'restricted', reason: 'Spam', at: Date.now() - 2000, until: Date.now() - 1000, limits: ['comments'] } } });
    await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Hello class' }).expect(201);
  });

  it('tells students when a teacher hasn’t been verified, and lets them report a class or an announcement to staff', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    const outsider = await student('Tunde Bakare', 'tunde@example.com');
    // Everywhere a student meets the teacher's name: joining, the class list, the class page.
    expect((await kid.as.post('/classes/join', { code: c.joinCode }).expect(200)).body).toMatchObject({ teacherName: 'Ngozi Adeyemi', teacherVerified: false });
    expect((await kid.as.get('/classes').expect(200)).body.classes[0]).toMatchObject({ teacherName: 'Ngozi Adeyemi', teacherVerified: false });
    expect((await kid.as.get(`/classes/${c.id}`).expect(200)).body.class).toMatchObject({ teacherVerified: false });
    await prisma.user.update({ where: { id: t.sub }, data: { teacherVerified: true } });
    expect((await kid.as.get(`/classes/${c.id}`).expect(200)).body.class).toMatchObject({ teacherVerified: true });
    expect((await kid.as.post('/classes/join', { code: c.joinCode }).expect(200)).body).toMatchObject({ teacherVerified: true, alreadyJoined: true });

    // Reporting an announcement files a safety ticket with what staff need to find it.
    const n = (await t.as.post(`/teacher/classes/${c.id}/announcements`, { body: 'Come to my house for extra lessons.' }).expect(201)).body.announcement;
    const report = (body: object) => kid.as.post('/me/report', { reason: 'Asking for personal details or to meet', details: '', ...body });
    const sent = (await report({ type: 'announcement', id: n.id, title: 'SS2 Chemistry' }).expect(201)).body.ticket;
    expect(sent).toMatchObject({ kind: 'report', topic: 'safety', status: 'open', subject: 'Report: announcement in "SS2 Chemistry"' });
    expect((await prisma.helpTicket.findUniqueOrThrow({ where: { id: sent.id } })).meta).toMatchObject({
      type: 'announcement',
      itemId: n.id,
      classId: c.id,
      className: 'SS2 Chemistry',
      teacherId: t.sub,
      text: 'Come to my house for extra lessons.',
    });
    // The words are kept in the report even if the teacher deletes the announcement afterwards.
    await t.as.delete(`/teacher/announcements/${n.id}`).expect(200);
    expect((await prisma.helpTicket.findUniqueOrThrow({ where: { id: sent.id } })).meta).toMatchObject({ text: 'Come to my house for extra lessons.' });
    // And a whole class.
    const whole = (await report({ type: 'class', id: c.id, title: 'SS2 Chemistry' }).expect(201)).body.ticket;
    expect((await prisma.helpTicket.findUniqueOrThrow({ where: { id: whole.id } })).meta).toMatchObject({ type: 'class', classId: c.id, teacherId: t.sub });
    // Only the class's own students can report it, so reports can't be used to probe for classes.
    await outsider.as.post('/me/report', { type: 'class', id: c.id, title: 'x', reason: 'Spam or scam' }).expect(404);
    await outsider.as.post('/me/report', { type: 'announcement', id: n.id, title: 'x', reason: 'Spam or scam' }).expect(404);
    expect(await prisma.helpTicket.count({ where: { kind: 'report' } })).toBe(2);
  });

  it('exports the class as CSV, one row per student, safe to open in a spreadsheet', async () => {
    const t = await teacher();
    const c = await classOf(t);
    const kid = await student('Zainab Musa', 'zainab@example.com');
    const tricky = await student('=HYPERLINK("http://evil"), Sam', 'sam@example.com');
    for (const s of [kid, tricky]) await s.as.post('/classes/join', { code: c.joinCode }).expect(200);
    const quiz = (await quizFromPack(t, c.id, await pack(t.sub)).expect(201)).body.assignment;
    const reading = (
      await t.as
        .post('/teacher/assignments', { classId: c.id, kind: 'reading', title: 'Read: the mole', dueAt: NEXT_WEEK(), source: { type: 'notes', text: 'One mole is 6.02 × 10²³ particles.' } })
        .expect(201)
    ).body.assignment;
    await kid.as.post(`/classes/assignments/${quiz.id}/submit`, { answers: [1, 1, 1, 0] }).expect(200);
    await kid.as.post(`/classes/assignments/${reading.id}/submit`).expect(200);

    const { body } = await t.as.get(`/teacher/classes/${c.id}/export`).expect(200);
    expect(body.filename).toMatch(/^ss2-chemistry-progress-\d{4}-\d{2}-\d{2}\.csv$/);
    const lines = body.csv.split('\r\n');
    expect(lines[0]).toBe('Student,Joined,Completed,Assigned,Average score (%),Moles check-in,Read: the mole,Weak topics');
    expect(lines[1]).toMatch(/^Zainab Musa,\d{4}-\d{2}-\d{2},2,2,75,75,Done,Molar mass$/);
    expect(lines[2]).toMatch(/^"'=HYPERLINK\(""http:\/\/evil""\), Sam",\d{4}-\d{2}-\d{2},0,2,,,,$/);
    expect(body.csv).not.toContain('@example.com');
  });
});
