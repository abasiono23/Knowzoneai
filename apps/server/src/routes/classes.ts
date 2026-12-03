import { randomBytes, randomInt } from 'node:crypto';

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { prisma } from '../db.js';
import { Prisma, type AssignmentSubmission, type ClassAssignment, type User } from '../generated/prisma/client.js';
import { AppError, conflict, forbidden, notFound } from '../lib/errors.js';
import { localDayKey } from '../lib/time.js';
import { regionOf, settingsOf } from '../services/account.js';
import { allPapers, canOpen, paperById } from '../services/exams.js';
import { examsForRegion } from '../data/exams.js';
import { limited } from '../services/leagues.js';
import { accessFor, needsPlan } from '../services/plan-limits.js';
import { flagged } from '../services/moderation.js';
import type { Template } from '../services/notifications.js';
import { recordActivity, requestTimeZone } from '../services/progress.js';
import { refuseContact } from '../services/text-safety.js';
import { me, requireAuth } from '../services/sessions.js';
import { youtubeId, type StudyContent } from '../services/study-ai.js';
import { shortName } from '../services/users.js';
import { holdCredit, processMaterial } from './materials.js';

/**
 * Teachers' classes. A teacher makes a class and shares its join code (or the link that carries it);
 * students join, do the work set for the class and read its announcements. Teachers only ever see
 * the students of their own classes, and only what those students did in the class: names, class
 * work and scores, never email addresses or anything else from the student's account.
 */
export const classesRouter = Router();
classesRouter.use(['/teacher', '/teacher/*rest', '/classes', '/classes/*rest'], requireAuth);
classesRouter.use(['/teacher', '/teacher/*rest'], (req, _res, next) => {
  if (me(req).role !== 'teacher') throw forbidden('This is for teacher accounts.', 'not-teacher');
  next();
});

export const MAX_CLASSES = 30;
export const MAX_STUDENTS = 200;
const MAX_ASSIGNMENTS = 200;
/** Announcements a class can be sent in a day (each one notifies every student). */
export const ANNOUNCEMENTS_PER_DAY = 10;
/** How long before the same assignment's stragglers can be nudged again. */
export const REMIND_EVERY_MS = 12 * 60 * 60_000;
const DAY = 86_400_000;
/** An AI quiz still "preparing" this long after it was set was interrupted (e.g. a server restart). */
const PREPARE_MS = 12 * 60_000;
const COLORS = ['#7C5CFF', '#14B8A6', '#F59E0B', '#2F80ED', '#E5486A', '#8B5CF6'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

// Guessing join codes is slowed to a crawl.
const joinLimiter = rateLimit({
  windowMs: 10 * 60_000,
  limit: 20,
  keyGenerator: (req) => req.userId ?? 'anon',
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many tries. Check the code with your teacher and try again in a few minutes.', reason: 'rate-limited' },
});
const aiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 6,
  keyGenerator: (req) => req.userId ?? 'anon',
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Slow down a little — try again in a minute.', reason: 'rate-limited' },
});

// ─── Shapes ───────────────────────────────────────────────────────────────────

type Question = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  passage?: string;
};
type Kind = 'quiz' | 'reading' | 'video' | 'kora';
type Content = {
  title?: string;
  href?: string;
  url?: string;
  text?: string;
  summary?: StudyContent['summary'];
  notes?: StudyContent['notes'];
};

const fullInclude = {
  members: { include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: 'asc' } },
  assignments: { include: { submissions: true }, orderBy: { createdAt: 'desc' } },
} satisfies Prisma.TeachClassInclude;
type FullClass = Prisma.TeachClassGetPayload<{ include: typeof fullInclude }>;
type FullAssignment = FullClass['assignments'][number];

const questionsOf = (a: Pick<ClassAssignment, 'questions'>) => (a.questions ?? []) as unknown as Question[];
const answersOf = (s: Pick<AssignmentSubmission, 'answers'>) => (s.answers ?? []) as (number | null)[];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const scoreOf = (s: Pick<AssignmentSubmission, 'score' | 'total'>) => (s.total ? s.score / s.total : null);
const scores = (subs: Pick<AssignmentSubmission, 'score' | 'total'>[]) =>
  subs.map(scoreOf).filter((x): x is number => x !== null);
const isOpen = (a: Pick<ClassAssignment, 'dueAt' | 'status'>) => a.status !== 'failed' && a.dueAt.getTime() > Date.now();

/** Only work by people still in the class counts (leaving or being removed deletes theirs anyway). */
function memberSubs(c: FullClass, a: FullAssignment) {
  const ids = new Set(c.members.map((m) => m.userId));
  return a.submissions.filter((s) => ids.has(s.userId));
}

function summary(c: FullClass) {
  const quizSubs = c.assignments.filter((a) => a.kind === 'quiz').flatMap((a) => memberSubs(c, a));
  return {
    id: c.id,
    name: c.name,
    subject: c.subject,
    level: c.level,
    joinCode: c.joinCode,
    color: c.color,
    archived: !!c.archivedAt,
    studentCount: c.members.length,
    avgScore: mean(scores(quizSubs)),
    activeAssignments: c.archivedAt ? 0 : c.assignments.filter(isOpen).length,
    createdAt: c.createdAt.toISOString(),
  };
}

function assignmentRow(c: FullClass, a: FullAssignment) {
  const subs = memberSubs(c, a);
  const source = a.source as { type: string; label?: string };
  return {
    id: a.id,
    classId: a.classId,
    kind: a.kind as Kind,
    title: a.title,
    topic: a.topic,
    instructions: a.instructions,
    dueAt: a.dueAt.toISOString(),
    status: a.status as 'preparing' | 'ready' | 'failed',
    source: { type: source.type, ...(source.label && { label: source.label }) },
    questionCount: questionsOf(a).length,
    submitted: subs.length,
    total: c.members.length,
    avgScore: a.kind === 'quiz' ? mean(scores(subs)) : null,
    allowRetries: a.allowRetries,
    showAnswers: a.showAnswers,
    createdAt: a.createdAt.toISOString(),
  };
}

/** Topics ranked by how many answers were wrong, from the topics each submission lists. */
function weakTopics(subs: Pick<AssignmentSubmission, 'weakTopics'>[], take = 3) {
  const count = new Map<string, number>();
  for (const s of subs) for (const t of s.weakTopics) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, take)
    .map(([topic]) => topic);
}

function roster(c: FullClass) {
  const ready = c.assignments.filter((a) => a.status === 'ready');
  return c.members.map((m) => {
    const subs = ready.flatMap((a) => a.submissions.filter((s) => s.userId === m.userId).map((s) => ({ ...s, kind: a.kind })));
    const last = Math.max(0, ...subs.map((s) => s.submittedAt.getTime()));
    return {
      id: m.userId,
      name: m.user.name,
      joinedAt: m.joinedAt.toISOString(),
      assigned: ready.length,
      completed: subs.length,
      avgScore: mean(scores(subs.filter((s) => s.kind === 'quiz'))),
      lastActiveAt: last ? new Date(last).toISOString() : null,
      weakTopics: weakTopics(subs),
    };
  });
}

/** How the class did on each quiz topic: answers right out of all given, and how many students got one wrong. */
function topicStats(c: FullClass) {
  const stats = new Map<string, { right: number; total: number; struggling: Set<string> }>();
  for (const a of c.assignments) {
    if (a.kind !== 'quiz') continue;
    const qs = questionsOf(a);
    for (const s of memberSubs(c, a)) {
      const answers = answersOf(s);
      qs.forEach((q, i) => {
        const row = stats.get(q.topic) ?? { right: 0, total: 0, struggling: new Set<string>() };
        row.total++;
        if (answers[i] === q.correctIndex) row.right++;
        else row.struggling.add(s.userId);
        stats.set(q.topic, row);
      });
    }
  }
  return [...stats.entries()]
    .map(([topic, r]) => ({ topic, right: r.right, total: r.total, studentsStruggling: r.struggling.size }))
    .sort((a, b) => a.right / a.total - b.right / b.total);
}

async function ownClass(id: string, teacherId: string): Promise<FullClass> {
  const c = await prisma.teachClass.findFirst({ where: { id, teacherId }, include: fullInclude });
  if (!c) throw notFound('Class not found');
  return c;
}

async function ownAssignment(id: string, teacherId: string) {
  const a = await prisma.classAssignment.findFirst({ where: { id, class: { teacherId } }, select: { classId: true } });
  if (!a) throw notFound('Assignment not found');
  const c = await ownClass(a.classId, teacherId);
  const found = c.assignments.find((x) => x.id === id);
  // Deleted between the two reads.
  if (!found) throw notFound('Assignment not found');
  return { c, a: found };
}

/**
 * Text a teacher writes for students is screened like anything else people post for others. It also
 * can't carry a way to reach the teacher outside Knowzone (a phone number, an email address, an
 * @name or a link): "teacher" is self-declared, and students here are often children.
 */
export async function screened(user: Pick<User, 'restriction'>, text: string) {
  if (limited(user, 'comments')) throw new AppError(403, 'Posting is turned off on your account for now.', 'restricted');
  if (!text.trim()) return;
  refuseContact(text, 'Please leave out phone numbers, email addresses, @names and links. Students can reach you through the class.');
  if (await flagged(text)) throw new AppError(422, 'This can’t be posted. Please keep it kind and about learning.', 'blocked');
}

/** An inbox notification for everyone in the class who hasn't switched class notifications off. */
async function notifyClass(
  classId: string,
  n: { template: Template; params: Record<string, string | number>; href: string },
  only?: string[],
) {
  const members = await prisma.classMember.findMany({
    where: { classId, ...(only && { userId: { in: only } }) },
    include: { user: true },
  });
  const data = members
    .filter((m) => settingsOf(m.user).notifications.categories.classes)
    .map((m) => ({ userId: m.userId, type: 'class', template: n.template, params: n.params, href: n.href }));
  if (data.length) await prisma.notification.createMany({ data });
  return data.length;
}

// ─── Teacher: classes ─────────────────────────────────────────────────────────

const ClassInput = z.object({
  name: z.string().trim().min(1, 'Give the class a name').max(60),
  subject: z.string().trim().min(1, 'Choose a subject').max(60),
  level: z.string().trim().min(1).max(40),
});

/**
 * The Free plan has room for one active class; Plus and Pro for as many as a teacher needs. Classes a
 * teacher already has are never taken away: the limit only stops another one being made or brought back.
 */
function requireClassRoom(plan: User['plan'], active: number) {
  const { maxClasses } = accessFor(plan);
  if (maxClasses !== null && active >= maxClasses)
    throw needsPlan(
      `The Free plan has ${maxClasses} active class. Upgrade to Plus for more, or archive this one first.`,
      'class-limit',
    );
}

/** Makes a class with a fresh join code. Also used when onboarding ends with a first class. */
export async function createClass(teacher: Pick<User, 'id' | 'plan'>, input: z.infer<typeof ClassInput>) {
  const teacherId = teacher.id;
  const count = await prisma.teachClass.count({ where: { teacherId, archivedAt: null } });
  requireClassRoom(teacher.plan, count);
  if (count >= MAX_CLASSES) throw conflict(`You can have ${MAX_CLASSES} classes at a time. Archive one to make another.`, 'too-many');
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.teachClass.create({
        data: { teacherId, ...input, joinCode: newCode(), color: COLORS[count % COLORS.length]! },
        include: fullInclude,
      });
    } catch (e) {
      // The code is already another class's: draw again.
      if (attempt < 5 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

classesRouter.get('/teacher/overview', async (req, res) => {
  const classes = await prisma.teachClass.findMany({
    where: { teacherId: me(req).id, archivedAt: null },
    include: fullInclude,
    orderBy: { createdAt: 'asc' },
  });
  const weekAgo = Date.now() - 7 * DAY;
  const rows = classes.map(summary);
  const quizSubs = classes.flatMap((c) => c.assignments.filter((a) => a.kind === 'quiz').flatMap((a) => memberSubs(c, a)));
  res.json({
    classes: rows,
    totals: {
      students: new Set(classes.flatMap((c) => c.members.map((m) => m.userId))).size,
      activeAssignments: rows.reduce((n, c) => n + c.activeAssignments, 0),
      avgScore: mean(scores(quizSubs)),
      submissionsThisWeek: classes
        .flatMap((c) => c.assignments.flatMap((a) => memberSubs(c, a)))
        .filter((s) => s.submittedAt.getTime() > weekAgo).length,
    },
    needsAttention: classes.flatMap((c) =>
      topicStats(c)
        .filter((t) => t.studentsStruggling > 0 && t.right / t.total < 0.6)
        .slice(0, 1)
        .map((t) => ({ classId: c.id, className: c.name, topic: t.topic, studentsStruggling: t.studentsStruggling })),
    ),
    upcoming: classes
      .flatMap((c) => c.assignments.filter(isOpen).map((a) => ({ ...assignmentRow(c, a), className: c.name })))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
  });
});

classesRouter.get('/teacher/classes', async (req, res) => {
  const classes = await prisma.teachClass.findMany({
    where: { teacherId: me(req).id },
    include: fullInclude,
    orderBy: { createdAt: 'asc' },
  });
  res.json({ classes: classes.map(summary) });
});

classesRouter.post('/teacher/classes', async (req, res) => {
  const user = me(req);
  const input = ClassInput.parse(req.body);
  await screened(user, input.name);
  res.status(201).json({ class: summary(await createClass(user, input)) });
});

function detail(c: FullClass, announcements: { id: string; body: string; createdAt: Date }[]) {
  return {
    ...summary(c),
    students: roster(c),
    assignments: c.assignments.map((a) => assignmentRow(c, a)),
    announcements: announcements.map((n) => ({ id: n.id, body: n.body, createdAt: n.createdAt.toISOString() })),
    topics: topicStats(c),
  };
}

const announcementsOf = (classId: string) =>
  prisma.classAnnouncement.findMany({ where: { classId }, orderBy: { createdAt: 'desc' }, take: 30 });

classesRouter.get('/teacher/classes/:id', async (req, res) => {
  const c = await ownClass(String(req.params.id), me(req).id);
  res.json({ class: detail(c, await announcementsOf(c.id)) });
});

const ClassPatch = ClassInput.partial().extend({ archived: z.boolean().optional() });

/** Renames a class, or archives it (and brings it back). */
classesRouter.patch('/teacher/classes/:id', async (req, res) => {
  const user = me(req);
  const c = await ownClass(String(req.params.id), user.id);
  const { archived, ...patch } = ClassPatch.parse(req.body);
  if (patch.name) await screened(user, patch.name);
  if (archived === false && c.archivedAt) {
    const count = await prisma.teachClass.count({ where: { teacherId: user.id, archivedAt: null } });
    requireClassRoom(user.plan, count);
    if (count >= MAX_CLASSES) throw conflict(`You can have ${MAX_CLASSES} classes at a time.`, 'too-many');
  }
  await prisma.teachClass.update({
    where: { id: c.id },
    data: { ...patch, ...(archived !== undefined && { archivedAt: archived ? (c.archivedAt ?? new Date()) : null }) },
  });
  res.json({ class: detail(await ownClass(c.id, user.id), await announcementsOf(c.id)) });
});

/** A new join code: the old code and link stop working (for a code that got passed around). */
classesRouter.post('/teacher/classes/:id/code', async (req, res) => {
  const c = await ownClass(String(req.params.id), me(req).id);
  const updated = await prisma.teachClass.update({ where: { id: c.id }, data: { joinCode: newCode() } });
  res.json({ joinCode: updated.joinCode });
});

/** Removes a student from the class, with the work they handed in for it. */
classesRouter.delete('/teacher/classes/:id/students/:studentId', async (req, res) => {
  const c = await ownClass(String(req.params.id), me(req).id);
  await leaveClass(c.id, String(req.params.studentId));
  res.json({ ok: true });
});

async function leaveClass(classId: string, userId: string) {
  const { count } = await prisma.classMember.deleteMany({ where: { classId, userId } });
  if (!count) throw notFound('This student isn’t in the class');
  await prisma.assignmentSubmission.deleteMany({ where: { userId, assignment: { classId } } });
}

/** One student's progress in this class: each piece of work, scores over time and weak topics. */
classesRouter.get('/teacher/classes/:id/students/:studentId', async (req, res) => {
  const c = await ownClass(String(req.params.id), me(req).id);
  const member = c.members.find((m) => m.userId === String(req.params.studentId));
  if (!member) throw notFound('This student isn’t in the class');
  const row = roster(c).find((s) => s.id === member.userId)!;
  const wrong = new Map<string, { wrong: number; total: number }>();
  const results = c.assignments
    .filter((a) => a.status === 'ready')
    .map((a) => {
      const sub = a.submissions.find((s) => s.userId === member.userId);
      if (sub && a.kind === 'quiz') {
        const answers = answersOf(sub);
        questionsOf(a).forEach((q, i) => {
          const t = wrong.get(q.topic) ?? { wrong: 0, total: 0 };
          t.total++;
          if (answers[i] !== q.correctIndex) t.wrong++;
          wrong.set(q.topic, t);
        });
      }
      return {
        assignmentId: a.id,
        title: a.title,
        kind: a.kind,
        dueAt: a.dueAt.toISOString(),
        submittedAt: sub?.submittedAt.toISOString() ?? null,
        score: sub && a.kind === 'quiz' ? scoreOf(sub) : null,
        attempts: sub?.attempts ?? 0,
        late: sub ? sub.submittedAt > a.dueAt : a.dueAt.getTime() < Date.now(),
      };
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  res.json({
    student: { ...row, weakTopics: undefined },
    class: { id: c.id, name: c.name, subject: c.subject },
    results,
    topics: [...wrong.entries()]
      .map(([topic, t]) => ({ topic, ...t }))
      .sort((a, b) => b.wrong / b.total - a.wrong / a.total),
  });
});

/** Cells that start like a formula are quoted, so a spreadsheet never runs a student's name. */
const cell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const pct = (x: number | null) => (x === null ? '' : Math.round(x * 100));

/** The class's progress as a spreadsheet: one row per student, one column per piece of work. */
classesRouter.get('/teacher/classes/:id/export', async (req, res) => {
  const c = await ownClass(String(req.params.id), me(req).id);
  const work = c.assignments.filter((a) => a.status === 'ready').reverse();
  const header = ['Student', 'Joined', 'Completed', 'Assigned', 'Average score (%)', ...work.map((a) => a.title), 'Weak topics'];
  const rows = roster(c).map((s) => [
    s.name,
    s.joinedAt.slice(0, 10),
    s.completed,
    s.assigned,
    pct(s.avgScore),
    ...work.map((a) => {
      const sub = a.submissions.find((x) => x.userId === s.id);
      return !sub ? '' : a.kind === 'quiz' ? pct(scoreOf(sub)) : 'Done';
    }),
    s.weakTopics.join('; '),
  ]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const slug = c.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'class';
  res.json({ filename: `${slug}-progress-${new Date().toISOString().slice(0, 10)}.csv`, csv });
});

// ─── Teacher: announcements ───────────────────────────────────────────────────

const Announcement = z.object({ body: z.string().trim().min(1, 'Write a message').max(1000) });

classesRouter.post('/teacher/classes/:id/announcements', async (req, res) => {
  const user = me(req);
  const c = await ownClass(String(req.params.id), user.id);
  if (c.archivedAt) throw conflict('This class is archived.', 'archived');
  const { body } = Announcement.parse(req.body);
  await screened(user, body);
  // A daily limit per class, kept on the class so deleting an announcement doesn't hand the slot back.
  const today = localDayKey();
  const sentToday = c.announcedDay === today ? c.announcedCount : 0;
  if (sentToday >= ANNOUNCEMENTS_PER_DAY)
    throw new AppError(429, `A class can have ${ANNOUNCEMENTS_PER_DAY} announcements a day. Try again tomorrow.`, 'rate-limited');
  await prisma.teachClass.update({ where: { id: c.id }, data: { announcedDay: today, announcedCount: sentToday + 1 } });
  const n = await prisma.classAnnouncement.create({ data: { classId: c.id, body } });
  await notifyClass(c.id, {
    template: 'classAnnouncement',
    params: { className: c.name, text: body.length > 140 ? `${body.slice(0, 139)}…` : body },
    href: `/my-classes/${c.id}`,
  });
  res.status(201).json({ announcement: { id: n.id, body: n.body, createdAt: n.createdAt.toISOString() } });
});

classesRouter.delete('/teacher/announcements/:id', async (req, res) => {
  const { count } = await prisma.classAnnouncement.deleteMany({
    where: { id: String(req.params.id), class: { teacherId: me(req).id } },
  });
  if (!count) throw notFound('Announcement not found');
  res.json({ ok: true });
});

// ─── Teacher: assignments ─────────────────────────────────────────────────────

/** A page inside the app a class can be sent to: a book, a summary, a practice paper, a video, a course or a Kora lesson. */
const APP_PATH = /^\/(books|exams|videos|courses|kora|lesson)\/[\w\-./%?=&]{1,300}$/;
/** Teachers paste links as well as paths: "https://app.knowzoneai.com/kora/x" is the page "/kora/x". */
function appPath(link: string) {
  const path = link.replace(/^https?:\/\/(app\.|www\.)?knowzoneai\.com/i, '');
  return APP_PATH.test(path) && !path.includes('..') ? path : null;
}

const Count = z.number().int().min(1).max(40);
const NewAssignment = z.object({
  classId: z.string().min(1).max(40),
  kind: z.enum(['quiz', 'reading', 'video', 'kora']),
  title: z.string().trim().min(1, 'Give it a title').max(120),
  topic: z.string().trim().max(200).default(''),
  instructions: z.string().trim().max(1000).default(''),
  dueAt: z.coerce.date(),
  allowRetries: z.boolean().default(true),
  showAnswers: z.boolean().default(true),
  source: z.discriminatedUnion('type', [
    /** Quiz: written by the AI from the topic (1 AI credit, through the study-pack service). */
    z.object({ type: z.literal('ai'), count: Count.default(10) }),
    /** Quiz or reading: from one of the teacher's own study packs. */
    z.object({ type: z.literal('pack'), materialId: z.string().min(1).max(40), count: Count.optional() }),
    /** Quiz: questions from a practice paper. */
    z.object({ type: z.literal('paper'), paperId: z.string().min(1).max(80), count: Count.optional() }),
    /** Reading: the teacher's own notes, typed or pasted. */
    z.object({ type: z.literal('notes'), text: z.string().trim().min(20, 'Write a little more').max(20_000) }),
    /** Reading, video or Kora: something from Knowzone's library, or a YouTube video. */
    z.object({ type: z.literal('link'), link: z.string().trim().min(1).max(500), label: z.string().trim().max(120).optional() }),
  ]),
});

const DIFFICULTY: Record<string, 'Beginner' | 'Intermediate' | 'Advanced'> = {
  primary: 'Beginner',
  jss: 'Beginner',
  university: 'Advanced',
  adult: 'Advanced',
};

async function ownPack(materialId: string, userId: string) {
  const m = await prisma.material.findFirst({ where: { id: materialId, userId } });
  if (!m) throw notFound('Study pack not found');
  if (m.status !== 'READY' || !m.content) throw conflict('This study pack isn’t ready yet.', 'not-ready');
  return { ...m, content: m.content as unknown as StudyContent };
}

const packQuestions = (content: StudyContent, count?: number): Question[] =>
  content.quiz.slice(0, count ?? 40).map((q, i) => ({
    id: `q${i + 1}`,
    question: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    topic: q.concept,
  }));

const announceWork = (c: { id: string; name: string }, a: { id: string; title: string }) =>
  notifyClass(c.id, {
    template: 'classAssignment',
    params: { className: c.name, title: a.title },
    href: `/class-work/${a.id}`,
  });

/**
 * Finishes an AI quiz once its study pack is made: the pack's questions become the assignment's and
 * the class is told. Safe to call more than once; a pack that failed (its credit already returned)
 * or never finished marks the assignment failed.
 */
export async function settleAiQuiz(assignmentId: string) {
  const a = await prisma.classAssignment.findUnique({ where: { id: assignmentId }, include: { class: true } });
  if (!a || a.status !== 'preparing' || !a.materialId) return;
  const m = await prisma.material.findUnique({ where: { id: a.materialId } });
  const count = (a.source as { count?: number }).count ?? 10;
  const questions = m?.status === 'READY' && m.content ? packQuestions(m.content as unknown as StudyContent, count) : [];
  const stale = Date.now() - a.createdAt.getTime() > PREPARE_MS;
  if (m?.status === 'PROCESSING' && !stale) return;
  const ready = questions.length > 0;
  const { count: changed } = await prisma.classAssignment.updateMany({
    where: { id: a.id, status: 'preparing' },
    data: ready ? { status: 'ready', questions } : { status: 'failed' },
  });
  if (changed && ready) await announceWork(a.class, a);
}

classesRouter.post('/teacher/assignments', aiLimiter, async (req, res) => {
  const user = me(req);
  const input = NewAssignment.parse(req.body);
  const c = await ownClass(input.classId, user.id);
  if (c.archivedAt) throw conflict('This class is archived.', 'archived');
  if (c.assignments.length >= MAX_ASSIGNMENTS) throw conflict('This class has a lot of work already. Delete some to add more.', 'too-many');
  if (input.dueAt.getTime() < Date.now() - 60_000) throw new AppError(400, 'Choose a due date in the future', 'invalid');
  await screened(
    user,
    [
      input.title,
      input.topic,
      input.instructions,
      input.source.type === 'notes' ? input.source.text : '',
      // The label a teacher gives a link is shown to students like the title.
      input.source.type === 'link' ? (input.source.label ?? '') : '',
    ].join('\n'),
  );

  const { source, kind } = input;
  const invalid = () => new AppError(400, 'That source doesn’t fit this kind of work', 'invalid');
  let questions: Question[] = [];
  let content: Content | null = null;
  let stored: Record<string, string | number> = { type: source.type };
  let materialId: string | null = null;

  if (kind === 'quiz') {
    if (source.type === 'ai') {
      if (!input.topic) throw new AppError(400, 'Enter a topic for the quiz', 'invalid');
      stored = { type: 'ai', count: source.count };
    } else if (source.type === 'pack') {
      const m = await ownPack(source.materialId, user.id);
      await screened(user, m.title);
      questions = packQuestions(m.content, source.count);
      stored = { type: 'pack', label: m.title };
    } else if (source.type === 'paper') {
      const paper = paperById(source.paperId);
      if (!paper) throw notFound('Paper not found');
      if (!canOpen(user.plan, paper)) throw needsPlan('This paper needs the Plus plan.');
      questions = paper.questions.slice(0, source.count ?? 40).map((q, i) => ({
        id: `q${i + 1}`,
        question: q.q,
        options: q.options,
        correctIndex: q.answer,
        explanation: q.explanation,
        topic: q.topic,
        ...(q.passage && { passage: q.passage }),
      }));
      stored = { type: 'paper', label: source.paperId };
    } else throw invalid();
    if (source.type !== 'ai' && !questions.length) throw conflict('There are no quiz questions in that source.', 'no-questions');
  } else if (kind === 'reading') {
    if (source.type === 'pack') {
      const m = await ownPack(source.materialId, user.id);
      await screened(user, m.title);
      content = { title: m.title, summary: m.content.summary, notes: m.content.notes };
      stored = { type: 'pack', label: m.title };
    } else if (source.type === 'notes') {
      content = { text: source.text };
    } else if (source.type === 'link') {
      const href = appPath(source.link);
      if (!href) throw new AppError(400, 'Choose a page from the Knowzone library', 'invalid');
      content = { href, ...(source.label && { title: source.label }) };
      stored = { type: 'link', ...(source.label && { label: source.label }) };
    } else throw invalid();
  } else {
    if (source.type !== 'link') throw invalid();
    const href = appPath(source.link);
    if (kind === 'kora') {
      if (!href?.startsWith('/kora/')) throw new AppError(400, 'Paste the link to a Kora lesson', 'invalid');
      content = { href };
    } else if (href && /^\/(videos|books\/video)\//.test(href)) {
      content = { href };
    } else if (youtubeId(source.link)) {
      content = { url: `https://www.youtube.com/watch?v=${youtubeId(source.link)}` };
    } else throw new AppError(400, 'Paste a YouTube link or a Knowzone video link', 'not-video');
    if (source.label) content.title = source.label;
    stored = { type: 'link', ...(source.label && { label: source.label }) };
  }

  const preparing = kind === 'quiz' && source.type === 'ai';
  if (preparing) {
    // The existing study-pack service writes the quiz: one credit, held now and returned if it fails.
    await holdCredit(user.id);
    materialId = `t${randomBytes(9).toString('base64url')}`;
    await prisma.material.create({
      data: {
        id: materialId,
        userId: user.id,
        title: input.topic,
        subject: c.subject,
        folder: c.subject,
        sourceType: 'topic',
        sourceLabel: input.topic,
        options: {
          depth: source.count <= 10 ? 'Quick' : source.count <= 16 ? 'Standard' : 'Deep',
          difficulty: DIFFICULTY[c.level] ?? 'Intermediate',
          outputs: ['summary', 'notes', 'concepts', 'points', 'flashcards', 'quiz', 'mindmap'],
          titleSet: true,
        },
        creditHeld: true,
      },
    });
  }
  const created = await prisma.classAssignment.create({
    data: {
      classId: c.id,
      kind,
      title: input.title,
      topic: input.topic,
      instructions: input.instructions,
      dueAt: input.dueAt,
      status: preparing ? 'preparing' : 'ready',
      source: stored,
      questions,
      content: content ?? Prisma.DbNull,
      materialId,
      allowRetries: input.allowRetries,
      showAnswers: input.showAnswers,
    },
    include: { submissions: true },
  });
  if (preparing) {
    processMaterial(materialId!)
      .then(() => settleAiQuiz(created.id))
      .catch((e) => console.error('Class quiz crashed', created.id, e));
  } else await announceWork(c, created);
  res.status(preparing ? 202 : 201).json({ assignment: assignmentRow(c, created) });
});

/** Practice papers a quiz can be made from: the ones for the teacher's region first. */
classesRouter.get('/teacher/papers', (req, res) => {
  const user = me(req);
  const mine = examsForRegion(regionOf(user)) as string[];
  const rank = (exam: string) => (mine.includes(exam) ? mine.indexOf(exam) : 99);
  res.json({
    papers: allPapers()
      .map((p) => ({ id: p.id, exam: p.exam, subject: p.subject, year: p.year, number: p.number, questions: p.questions.length, locked: !canOpen(user.plan, p) }))
      .sort((a, b) => rank(a.exam) - rank(b.exam) || a.exam.localeCompare(b.exam) || a.subject.localeCompare(b.subject) || (a.number ?? a.year ?? 0) - (b.number ?? b.year ?? 0)),
  });
});

/** The report: who has done it, scores, and how the class answered each question. */
classesRouter.get('/teacher/assignments/:id', async (req, res) => {
  const user = me(req);
  await settleAiQuiz(String(req.params.id));
  const { c, a } = await ownAssignment(String(req.params.id), user.id);
  const subs = memberSubs(c, a);
  const qs = questionsOf(a);
  res.json({
    assignment: {
      ...assignmentRow(c, a),
      className: c.name,
      ...(a.content != null && { content: a.content as Content }),
      questions: qs.map((q, i) => {
        const picked = subs.map((s) => answersOf(s)[i] ?? null);
        return {
          ...q,
          correctRate: picked.length ? picked.filter((p) => p === q.correctIndex).length / picked.length : null,
          /** How many students chose each option. */
          picks: q.options.map((_, o) => picked.filter((p) => p === o).length),
        };
      }),
      results: c.members
        .map((m) => {
          const s = subs.find((x) => x.userId === m.userId);
          return {
            studentId: m.userId,
            name: m.user.name,
            score: s && a.kind === 'quiz' ? scoreOf(s) : null,
            right: s?.score ?? 0,
            submittedAt: s?.submittedAt.toISOString() ?? null,
            attempts: s?.attempts ?? 0,
            late: !!s && s.submittedAt > a.dueAt,
            answers: s && a.kind === 'quiz' ? answersOf(s) : [],
          };
        })
        .sort((x, y) => Number(!!y.submittedAt) - Number(!!x.submittedAt) || (y.score ?? -1) - (x.score ?? -1)),
    },
  });
});

classesRouter.delete('/teacher/assignments/:id', async (req, res) => {
  const { a } = await ownAssignment(String(req.params.id), me(req).id);
  await prisma.classAssignment.delete({ where: { id: a.id } });
  res.json({ ok: true });
});

/** Nudges the students who haven't handed it in. */
classesRouter.post('/teacher/assignments/:id/remind', async (req, res) => {
  const { c, a } = await ownAssignment(String(req.params.id), me(req).id);
  if (a.status !== 'ready') throw conflict('This assignment isn’t ready yet.', 'not-ready');
  // One nudge per assignment every 12 hours, claimed first so two taps can't both send.
  const cutoff = new Date(Date.now() - REMIND_EVERY_MS);
  const { count: claimed } = await prisma.classAssignment.updateMany({
    where: { id: a.id, OR: [{ remindedAt: null }, { remindedAt: { lt: cutoff } }] },
    data: { remindedAt: new Date() },
  });
  if (!claimed) throw new AppError(429, 'You reminded this class a little while ago. You can remind them again in 12 hours.', 'rate-limited');
  const done = new Set(a.submissions.map((s) => s.userId));
  const waiting = c.members.filter((m) => !done.has(m.userId)).map((m) => m.userId);
  const reminded = waiting.length
    ? await notifyClass(c.id, { template: 'classReminder', params: { className: c.name, title: a.title }, href: `/class-work/${a.id}` }, waiting)
    : 0;
  res.json({ reminded, waiting: waiting.length });
});

// ─── Students ─────────────────────────────────────────────────────────────────

const mineInclude = (userId: string) =>
  ({
    teacher: { select: { name: true, teacherVerified: true } },
    assignments: {
      where: { status: 'ready' },
      include: { submissions: { where: { userId } } },
      orderBy: { dueAt: 'asc' },
    },
  }) satisfies Prisma.TeachClassInclude;
type MyClass = Prisma.TeachClassGetPayload<{ include: ReturnType<typeof mineInclude> }>;
type MyAssignment = MyClass['assignments'][number];

function work(c: { id: string; name: string }, a: MyAssignment) {
  const sub = a.submissions[0];
  return {
    id: a.id,
    classId: c.id,
    className: c.name,
    kind: a.kind as Kind,
    title: a.title,
    topic: a.topic,
    dueAt: a.dueAt.toISOString(),
    questionCount: questionsOf(a).length,
    done: !!sub,
    score: sub && a.kind === 'quiz' ? sub.score : null,
    total: sub && a.kind === 'quiz' ? sub.total : null,
    late: sub ? sub.submittedAt > a.dueAt : a.dueAt.getTime() < Date.now(),
  };
}

function myClass(c: MyClass) {
  return {
    id: c.id,
    name: c.name,
    subject: c.subject,
    level: c.level,
    color: c.color,
    /** Students see their teacher's name as the class shows it, never their email. */
    teacherName: c.teacher.name,
    /** False until staff have checked this teacher: the app then says "Unverified teacher" beside the name. */
    teacherVerified: c.teacher.teacherVerified,
    archived: !!c.archivedAt,
    pending: c.archivedAt ? 0 : c.assignments.filter((a) => !a.submissions.length).length,
  };
}

async function memberClass(classId: string, userId: string) {
  const c = await prisma.teachClass.findFirst({
    where: { id: classId, members: { some: { userId } } },
    include: mineInclude(userId),
  });
  if (!c) throw notFound('Class not found');
  return c;
}

const Join = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/, 'Class codes have 6 letters and numbers') });

/** Join a class with its code (typed, or from the teacher's link). */
classesRouter.post('/classes/join', joinLimiter, async (req, res) => {
  const user = me(req);
  const { code } = Join.parse(req.body);
  // Teachers use the learning side too, but being a student in a class stays for student accounts.
  if (user.role === 'teacher') throw forbidden('Teacher accounts can’t join a class as a student.', 'teacher-account');
  const c = await prisma.teachClass.findUnique({
    where: { joinCode: code },
    include: { teacher: { select: { name: true, teacherVerified: true } }, _count: { select: { members: true } } },
  });
  if (!c || c.archivedAt) throw notFound('We couldn’t find a class with that code. Check it with your teacher.');
  if (c.teacherId === user.id) throw conflict('This is your own class.', 'own-class');
  const already = await prisma.classMember.findUnique({ where: { classId_userId: { classId: c.id, userId: user.id } } });
  if (!already) {
    if (c._count.members >= MAX_STUDENTS) throw conflict('This class is full. Ask your teacher.', 'full');
    await prisma.classMember.create({ data: { classId: c.id, userId: user.id } });
    await prisma.notification.create({
      data: {
        userId: c.teacherId,
        type: 'class',
        template: 'classJoined',
        params: { name: shortName(user.name), className: c.name },
        href: `/class/${c.id}`,
      },
    });
  }
  res.json({ classId: c.id, className: c.name, teacherName: c.teacher.name, teacherVerified: c.teacher.teacherVerified, alreadyJoined: !!already });
});

/** My classes, and the work still to do across them (soonest first). */
classesRouter.get('/classes', async (req, res) => {
  const userId = me(req).id;
  const classes = await prisma.teachClass.findMany({
    where: { members: { some: { userId } } },
    include: mineInclude(userId),
    orderBy: { createdAt: 'asc' },
  });
  res.json({
    classes: classes.map(myClass),
    work: classes
      .filter((c) => !c.archivedAt)
      .flatMap((c) => c.assignments.filter((a) => !a.submissions.length).map((a) => work(c, a)))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
  });
});

/** Whether a student who handed the quiz in may see the right answers yet. */
const canReview = (a: Pick<ClassAssignment, 'showAnswers' | 'allowRetries' | 'dueAt'>) =>
  a.showAnswers && (!a.allowRetries || a.dueAt.getTime() < Date.now());

async function myAssignment(id: string, userId: string) {
  const a = await prisma.classAssignment.findFirst({
    where: { id, status: 'ready', class: { members: { some: { userId } } } },
    include: { class: { select: { id: true, name: true, archivedAt: true } }, submissions: { where: { userId } } },
  });
  if (!a) throw notFound('Assignment not found');
  return a;
}

function studentView(a: Awaited<ReturnType<typeof myAssignment>>) {
  const sub = a.submissions[0];
  const qs = questionsOf(a);
  const review = !!sub && a.kind === 'quiz' && canReview(a);
  return {
    ...work(a.class, a),
    instructions: a.instructions,
    // Once the right answers are showing, the quiz can't be taken again (see the submit route).
    allowRetries: a.allowRetries && !review,
    showAnswers: a.showAnswers,
    closed: !!a.class.archivedAt,
    ...(a.content != null && { content: a.content as Content }),
    // The right answers stay on the server until the student may review them.
    questions: qs.map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options,
      topic: q.topic,
      ...(q.passage && { passage: q.passage }),
      ...(review && { correctIndex: q.correctIndex, explanation: q.explanation }),
    })),
    submission: sub
      ? { answers: answersOf(sub), score: sub.score, total: sub.total, attempts: sub.attempts, submittedAt: sub.submittedAt.toISOString() }
      : null,
  };
}

// Registered before /classes/:id so "assignments" is never read as a class id.
classesRouter.get('/classes/assignments/:id', async (req, res) => {
  res.json({ assignment: studentView(await myAssignment(String(req.params.id), me(req).id)) });
});

const Submit = z.object({ answers: z.array(z.number().int().min(0).max(9).nullable()).max(60).default([]) });

/** Hands the work in. Quizzes are marked here; a retry keeps the better score. */
classesRouter.post('/classes/assignments/:id/submit', async (req, res) => {
  const user = me(req);
  const a = await myAssignment(String(req.params.id), user.id);
  if (a.class.archivedAt) throw conflict('This class is closed.', 'archived');
  const { answers } = Submit.parse(req.body);
  const prior = a.submissions[0];
  const qs = questionsOf(a);
  if (a.kind === 'quiz') {
    if (answers.length !== qs.length) throw new AppError(400, 'Answer every question (or skip it) before handing in', 'invalid');
    if (prior && !a.allowRetries) throw conflict('You’ve already handed this in.', 'no-retries');
    // After handing in, the right answers show once the due date has passed (or at once, with no
    // retries). From then on another try would just be copying them in.
    if (prior && canReview(a)) throw conflict('The answers have been shown, so this quiz can’t be taken again.', 'answers-shown');
  }
  const score = qs.filter((q, i) => answers[i] === q.correctIndex).length;
  const weak = [...new Set(qs.filter((q, i) => answers[i] !== q.correctIndex).map((q) => q.topic))];
  const better = !prior || score >= prior.score;
  await prisma.assignmentSubmission.upsert({
    where: { assignmentId_userId: { assignmentId: a.id, userId: user.id } },
    create: { assignmentId: a.id, userId: user.id, answers, score, total: qs.length, weakTopics: weak },
    update:
      a.kind === 'quiz'
        ? { attempts: { increment: 1 }, ...(better && { answers, score, total: qs.length, weakTopics: weak, submittedAt: new Date() }) }
        : {},
  });
  // Class work counts towards the streak and XP like other study, once per piece of work.
  if (!prior)
    await recordActivity(user.id, { xp: a.kind === 'quiz' ? 15 : 10, coins: 2, minutes: a.kind === 'quiz' ? 5 : 3 }, { reason: `class-work:${a.id}`, tz: requestTimeZone(req) });
  const fresh = await myAssignment(a.id, user.id);
  res.json({ assignment: studentView(fresh), attempt: { score, total: qs.length } });
});

classesRouter.get('/classes/:id', async (req, res) => {
  const c = await memberClass(String(req.params.id), me(req).id);
  res.json({
    class: {
      ...myClass(c),
      work: c.assignments.map((a) => work(c, a)),
      announcements: (await announcementsOf(c.id)).map((n) => ({ id: n.id, body: n.body, createdAt: n.createdAt.toISOString() })),
    },
  });
});

/** Leave a class: the student's work for it goes with them. */
classesRouter.post('/classes/:id/leave', async (req, res) => {
  const user = me(req);
  await memberClass(String(req.params.id), user.id);
  await leaveClass(String(req.params.id), user.id);
  res.json({ ok: true });
});
