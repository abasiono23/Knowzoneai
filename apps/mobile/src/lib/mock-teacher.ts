/**
 * Mock classes for frontend-first (demo) mode: the teacher's endpoints and the student's. A teacher's
 * first class is seeded with demo students, work and results so every report has something to show,
 * and a demo class (code K7M2QX) is always there for students to join. Marking, retries, removal,
 * archiving and the CSV follow the same rules as the server (apps/server/src/routes/classes.ts).
 */
import type { Access } from './billing/access';
import type { FirstClass } from './personalization';
// Type-only imports: a value import here would create an api → mock-api → teacher → api cycle.
import type {
  Announcement,
  Assignment,
  AssignmentKind,
  AssignmentSource,
  NewAssignment,
  QuizQuestion,
  WorkContent,
} from './teacher';

const CLASS_COLORS = ['#7C5CFF', '#14B8A6', '#F59E0B', '#2F80ED', '#E5486A', '#8B5CF6'];
const VERSION = 3;
const DAY = 86_400_000;
/** The class code shown as the example on the join screen: in demo mode it really works. */
export const DEMO_CODE = 'K7M2QX';

type Question = Required<Pick<QuizQuestion, 'id' | 'question' | 'options' | 'topic' | 'correctIndex' | 'explanation'>>;
type Submission = {
  answers: (number | null)[];
  score: number;
  total: number;
  weakTopics: string[];
  attempts: number;
  submittedAt: string;
};
type StoredAssignment = {
  id: string;
  kind: AssignmentKind;
  title: string;
  topic: string;
  instructions: string;
  dueAt: string;
  status: Assignment['status'];
  source: Assignment['source'];
  questions: Question[];
  content?: WorkContent;
  allowRetries: boolean;
  showAnswers: boolean;
  createdAt: string;
  /** Keyed by student id. */
  subs: Record<string, Submission>;
};
type StoredClass = {
  id: string;
  name: string;
  subject: string;
  level: string;
  joinCode: string;
  color: string;
  archived: boolean;
  createdAt: string;
  students: { id: string; name: string; joinedAt: string }[];
  assignments: StoredAssignment[];
  announcements: Announcement[];
};
export type TeacherDb = { classes: StoredClass[]; ownerName: string; v?: number };

/** What the mock answers with for a refused request (same fields as the app's ApiError). */
class Refused extends Error {
  constructor(
    public status: number,
    message: string,
    public reason?: string,
  ) {
    super(message);
  }
}
const notFound = (what = 'Not found') => new Refused(404, what);

const NAMES = [
  'Adaeze Okafor',
  'Tunde Bakare',
  'Zainab Musa',
  'Chidi Eze',
  'Funmi Adeyemi',
  'Ibrahim Sani',
  'Ngozi Obi',
  'Emeka Nwosu',
  'Halima Bello',
  'Seun Ogunleye',
  'Blessing Udo',
  'Yusuf Abdullahi',
];

const TOPICS: Record<string, string[]> = {
  Chemistry: ['Mole concept', 'Chemical bonding', 'Organic chemistry', 'Electrolysis', 'Rates of reaction'],
  Physics: ['Motion', 'Forces', 'Waves', 'Electricity', 'Energy'],
  Biology: ['Cell biology', 'Genetics', 'Ecology', 'Nutrition', 'Reproduction'],
  Mathematics: ['Algebra', 'Quadratic equations', 'Geometry', 'Statistics', 'Trigonometry'],
  'English Language': ['Comprehension', 'Summary writing', 'Lexis and structure', 'Essay writing', 'Oral English'],
};
const topicsFor = (subject: string) =>
  TOPICS[subject] ?? ['Foundations', 'Key concepts', 'Applications', 'Problem solving', 'Revision'];

/** Deterministic pseudo-random so demo data is stable between reloads. */
const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * 32)]).join('');
const id = () => Math.random().toString(36).slice(2, 10);
const iso = (ms: number) => new Date(ms).toISOString();
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Demo questions on a topic (the demo has no AI): four options, a spread of sub-topics. */
function demoQuestions(topic: string, subject: string, count: number): Question[] {
  const stems = [
    'Which statement best defines {t}?',
    'Which of these is an example of {t}?',
    'What is the first step when solving a problem on {t}?',
    'Which mistake is most common in {t}?',
    'Which idea does {t} build on?',
  ];
  const topics = [topic, ...topicsFor(subject).filter((t) => t !== topic)];
  return Array.from({ length: count }, (_, i) => {
    const sub = topics[i % Math.min(3, topics.length)]!;
    const correctIndex = (i * 3 + 1) % 4;
    return {
      id: `q${i + 1}`,
      question: stems[i % stems.length]!.replace('{t}', sub.toLowerCase()),
      // The right statement sits at `correctIndex`; the other three are the usual wrong turns.
      options: (() => {
        const wrong = [
          `A common mix-up with ${topics[(i + 1) % topics.length]!.toLowerCase()}`,
          'A rule that only works in special cases',
          'A step that skips the units',
        ];
        const all = [...wrong];
        all.splice(correctIndex, 0, `The textbook rule for ${sub.toLowerCase()}`);
        return all;
      })(),
      correctIndex,
      explanation: `Option ${'ABCD'[correctIndex]} is right: it follows the rule for ${sub.toLowerCase()} in the syllabus.`,
      topic: sub,
    };
  });
}

const DEMO_NOTES: WorkContent = {
  title: 'Lesson notes',
  summary: {
    tldr: 'The key ideas of this topic in one page, with a worked example.',
    overview: ['Start from the definition.', 'Work through the example step by step.', 'Try the practice questions.'],
  },
  notes: [
    {
      heading: 'The main idea',
      blocks: [
        { type: 'p', text: 'Read the definition twice, then say it in your own words.' },
        { type: 'tip', text: 'Write the formula or rule at the top of your page before you start.' },
        { type: 'list', items: ['Underline what the question asks', 'List what you are given', 'Check the units'] },
      ],
    },
  ],
};

function mark(a: StoredAssignment, answers: (number | null)[]) {
  const score = a.questions.filter((q, i) => answers[i] === q.correctIndex).length;
  const weakTopics = [...new Set(a.questions.filter((q, i) => answers[i] !== q.correctIndex).map((q) => q.topic))];
  return { score, total: a.questions.length, weakTopics };
}

function makeAssignment(cls: StoredClass, input: NewAssignment, at = Date.now()): StoredAssignment {
  const s = input.source;
  const quiz = input.kind === 'quiz';
  const count = 'count' in s && s.count ? s.count : 10;
  const content: WorkContent | undefined = quiz
    ? undefined
    : s.type === 'notes'
      ? { text: s.text }
      : s.type === 'pack'
        ? DEMO_NOTES
        : s.type === 'link'
          ? {
              ...(/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(s.link)
                ? { url: s.link }
                : { href: s.link.replace(/^https?:\/\/[^/]+/, '') }),
              ...(s.label && { title: s.label }),
            }
          : undefined;
  return {
    id: id(),
    kind: input.kind,
    title: input.title,
    topic: input.topic ?? '',
    instructions: input.instructions ?? '',
    dueAt: input.dueAt,
    // An AI quiz takes a moment, as it does on the server.
    status: quiz && s.type === 'ai' ? 'preparing' : 'ready',
    source: { type: s.type, ...('label' in s && s.label ? { label: s.label } : {}) },
    questions: quiz ? demoQuestions(input.topic || input.title, cls.subject, Math.min(count, 20)) : [],
    content,
    allowRetries: input.allowRetries ?? true,
    showAnswers: input.showAnswers ?? true,
    createdAt: iso(at),
    subs: {},
  };
}

/** Fills in demo students' work on an assignment: `share` of them have handed it in. */
function simulate(cls: StoredClass, a: StoredAssignment, share: number, seed: number) {
  cls.students.forEach((s, i) => {
    if (rand(seed + i) >= share) return;
    const skill = 0.35 + rand(seed * 7 + i * 13) * 0.6;
    const answers = a.questions.map((q, n) =>
      rand(seed + i * 31 + n * 17) < skill ? q.correctIndex : (q.correctIndex + 1 + Math.floor(rand(seed + n) * 3)) % 4,
    );
    a.subs[s.id] = {
      answers,
      ...mark(a, answers),
      attempts: 1,
      submittedAt: iso(Math.min(Date.now(), new Date(a.dueAt).getTime()) - Math.floor(rand(seed + i) * 3 * DAY) - 3_600_000),
    };
  });
}

function makeClass(input: FirstClass, index: number, withDemo: boolean, joinCode = newCode()): StoredClass {
  const topics = topicsFor(input.subject);
  const cls: StoredClass = {
    id: id(),
    name: input.name,
    subject: input.subject,
    level: input.level || 'sss',
    joinCode,
    color: CLASS_COLORS[index % CLASS_COLORS.length]!,
    archived: false,
    createdAt: iso(Date.now() - (withDemo ? 30 * DAY : 0)),
    students: withDemo
      ? NAMES.map((name, i) => ({ id: `demo-${index}-${i}`, name, joinedAt: iso(Date.now() - (28 - i) * DAY) }))
      : [],
    assignments: [],
    announcements: [],
  };
  if (!withDemo) return cls;
  const add = (kind: AssignmentKind, title: string, topic: string, dueInDays: number, share: number, source: AssignmentSource) => {
    const a = makeAssignment(
      cls,
      { classId: cls.id, kind, title, topic, dueAt: iso(Date.now() + dueInDays * DAY), source },
      Date.now() + (dueInDays - 7) * DAY,
    );
    a.status = 'ready';
    simulate(cls, a, share, cls.assignments.length * 97 + index * 11 + 5);
    cls.assignments.unshift(a);
  };
  add('quiz', `${topics[0]} check-in`, topics[0]!, -9, 0.95, { type: 'ai', count: 10 });
  add('reading', `Read: ${topics[1]}`, topics[1]!, -5, 0.85, { type: 'pack', materialId: 'demo' });
  add('quiz', `${topics[1]} quiz`, topics[1]!, -2, 0.9, { type: 'ai', count: 8 });
  add('quiz', `${topics[2]} practice`, topics[2]!, 3, 0.5, { type: 'ai', count: 10 });
  add('video', `Watch: ${topics[3]}`, topics[3]!, 5, 0.25, { type: 'link', link: '/videos' });
  cls.announcements = [
    { id: id(), body: `Well done on the ${topics[1]!.toLowerCase()} quiz. We go over question 4 on Monday.`, createdAt: iso(Date.now() - DAY) },
    { id: id(), body: 'Welcome to the class on Knowzone. Your work for the week appears here.', createdAt: iso(Date.now() - 20 * DAY) },
  ];
  return cls;
}

// ─── Reports (the same sums as the server) ────────────────────────────────────

const subsOf = (c: StoredClass, a: StoredAssignment) =>
  c.students.flatMap((s) => (a.subs[s.id] ? [{ ...a.subs[s.id]!, userId: s.id }] : []));
const ratio = (s: Submission) => (s.total ? s.score / s.total : null);
const ratios = (subs: Submission[]) => subs.map(ratio).filter((x): x is number => x !== null);
const isOpen = (a: StoredAssignment) => a.status !== 'failed' && new Date(a.dueAt).getTime() > Date.now();

function summary(c: StoredClass) {
  return {
    id: c.id,
    name: c.name,
    subject: c.subject,
    level: c.level,
    joinCode: c.joinCode,
    color: c.color,
    archived: c.archived,
    studentCount: c.students.length,
    avgScore: mean(ratios(c.assignments.filter((a) => a.kind === 'quiz').flatMap((a) => subsOf(c, a)))),
    activeAssignments: c.archived ? 0 : c.assignments.filter(isOpen).length,
    createdAt: c.createdAt,
  };
}

function row(c: StoredClass, a: StoredAssignment): Assignment {
  const subs = subsOf(c, a);
  return {
    id: a.id,
    classId: c.id,
    kind: a.kind,
    title: a.title,
    topic: a.topic,
    instructions: a.instructions,
    dueAt: a.dueAt,
    status: a.status,
    source: a.source,
    questionCount: a.status === 'ready' ? a.questions.length : 0,
    submitted: subs.length,
    total: c.students.length,
    avgScore: a.kind === 'quiz' ? mean(ratios(subs)) : null,
    allowRetries: a.allowRetries,
    showAnswers: a.showAnswers,
    createdAt: a.createdAt,
  };
}

function weak(subs: Submission[], take = 3) {
  const count = new Map<string, number>();
  for (const s of subs) for (const t of s.weakTopics) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, take)
    .map(([t]) => t);
}

function roster(c: StoredClass) {
  const ready = c.assignments.filter((a) => a.status === 'ready');
  return c.students.map((s) => {
    const subs = ready.flatMap((a) => (a.subs[s.id] ? [{ ...a.subs[s.id]!, kind: a.kind }] : []));
    const last = subs.map((x) => x.submittedAt).sort().at(-1) ?? null;
    return {
      id: s.id,
      name: s.name,
      joinedAt: s.joinedAt,
      assigned: ready.length,
      completed: subs.length,
      avgScore: mean(ratios(subs.filter((x) => x.kind === 'quiz'))),
      lastActiveAt: last,
      weakTopics: weak(subs),
    };
  });
}

function topicStats(c: StoredClass) {
  const stats = new Map<string, { right: number; total: number; struggling: Set<string> }>();
  for (const a of c.assignments) {
    if (a.kind !== 'quiz' || a.status !== 'ready') continue;
    for (const s of subsOf(c, a))
      a.questions.forEach((q, i) => {
        const r = stats.get(q.topic) ?? { right: 0, total: 0, struggling: new Set<string>() };
        r.total++;
        if (s.answers[i] === q.correctIndex) r.right++;
        else r.struggling.add(s.userId);
        stats.set(q.topic, r);
      });
  }
  return [...stats.entries()]
    .map(([topic, r]) => ({ topic, right: r.right, total: r.total, studentsStruggling: r.struggling.size }))
    .sort((a, b) => a.right / a.total - b.right / b.total);
}

const detail = (c: StoredClass) => ({
  ...summary(c),
  students: roster(c),
  assignments: c.assignments.map((a) => row(c, a)),
  announcements: c.announcements,
  topics: topicStats(c),
});

/** The demo "AI" finishes a quiz a few seconds after it was set. */
function settle(c: StoredClass) {
  for (const a of c.assignments)
    if (a.status === 'preparing' && Date.now() - new Date(a.createdAt).getTime() > 4000) a.status = 'ready';
}

const cell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const pct = (x: number | null) => (x === null ? '' : Math.round(x * 100));

export function seedTeacher(db: TeacherDb, firstClass: FirstClass | null) {
  // Demo data saved by an older version of the app is replaced.
  if (db.v !== VERSION) db.classes = [];
  db.v = VERSION;
  if (db.classes.length) return;
  db.classes.push(makeClass(firstClass ?? { name: 'My first class', subject: 'Mathematics', level: 'sss' }, 0, true));
}

/** Paper 1 of each subject is the free sample; the rest come with Plus (as on the server). */
const demoPapers = (allPapers: boolean) =>
  (['mathematics', 'english', 'physics', 'chemistry', 'biology'] as const).flatMap((subject) =>
    [1, 2].map((number) => ({
      id: `jamb-${subject}-p${number}`,
      exam: 'jamb',
      subject,
      year: null,
      number,
      questions: 40,
      locked: !allPapers && number > 1,
    })),
  );

/** Teacher endpoints. Returns undefined for paths it doesn't know. */
export function teacherMock(
  path: string,
  method: string,
  body: Record<string, unknown>,
  db: TeacherDb,
  access?: Access,
): unknown {
  // The Free plan has room for one active class; the classes a teacher already has are never taken away.
  const requireClassRoom = () => {
    const max = access?.maxClasses ?? null;
    if (max !== null && db.classes.filter((c) => !c.archived).length >= max)
      throw new Refused(
        402,
        'The Free plan has 1 active class. Upgrade to Plus for more, or archive this one first.',
        'class-limit',
      );
  };
  seedTeacher(db, null);
  db.classes.forEach(settle);
  const cls = (classId: string) => {
    const c = db.classes.find((x) => x.id === classId);
    if (!c) throw notFound('Class not found');
    return c;
  };
  const findAssignment = (assignmentId: string) => {
    for (const c of db.classes) {
      const a = c.assignments.find((x) => x.id === assignmentId);
      if (a) return { c, a };
    }
    throw notFound('Assignment not found');
  };

  if (path === '/teacher/overview') {
    const live = db.classes.filter((c) => !c.archived);
    const rows = live.map(summary);
    const allSubs = live.flatMap((c) => c.assignments.flatMap((a) => subsOf(c, a).map((s) => ({ ...s, kind: a.kind }))));
    return {
      classes: rows,
      totals: {
        students: rows.reduce((n, c) => n + c.studentCount, 0),
        activeAssignments: rows.reduce((n, c) => n + c.activeAssignments, 0),
        avgScore: mean(ratios(allSubs.filter((s) => s.kind === 'quiz'))),
        submissionsThisWeek: allSubs.filter((s) => new Date(s.submittedAt).getTime() > Date.now() - 7 * DAY).length,
      },
      needsAttention: live.flatMap((c) =>
        topicStats(c)
          .filter((t) => t.studentsStruggling > 0 && t.right / t.total < 0.6)
          .slice(0, 1)
          .map((t) => ({ classId: c.id, className: c.name, topic: t.topic, studentsStruggling: t.studentsStruggling })),
      ),
      upcoming: live
        .flatMap((c) => c.assignments.filter(isOpen).map((a) => ({ ...row(c, a), className: c.name })))
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
    };
  }
  if (path === '/teacher/papers') return { papers: demoPapers(access?.allPapers ?? true) };
  if (path === '/teacher/classes' && method === 'GET') return { classes: db.classes.map(summary) };
  if (path === '/teacher/classes' && method === 'POST') {
    requireClassRoom();
    const c = makeClass(body as FirstClass, db.classes.length, false);
    db.classes.push(c);
    return { class: summary(c) };
  }

  let m = path.match(/^\/teacher\/classes\/([^/]+)$/);
  if (m) {
    const c = cls(m[1]!);
    if (method === 'PATCH') {
      const patch = body as { name?: string; subject?: string; level?: string; archived?: boolean };
      if (patch.archived === false && c.archived) requireClassRoom();
      if (patch.name) c.name = patch.name;
      if (patch.subject) c.subject = patch.subject;
      if (patch.level) c.level = patch.level;
      if (patch.archived !== undefined) c.archived = patch.archived;
    }
    return { class: detail(c) };
  }
  m = path.match(/^\/teacher\/classes\/([^/]+)\/code$/);
  if (m) {
    const c = cls(m[1]!);
    c.joinCode = newCode();
    return { joinCode: c.joinCode };
  }
  m = path.match(/^\/teacher\/classes\/([^/]+)\/students\/([^/]+)$/);
  if (m) {
    const c = cls(m[1]!);
    const student = c.students.find((s) => s.id === m![2]);
    if (!student) throw notFound('This student isn’t in the class');
    if (method === 'DELETE') {
      c.students = c.students.filter((s) => s.id !== student.id);
      for (const a of c.assignments) delete a.subs[student.id];
      return { ok: true };
    }
    const wrong = new Map<string, { wrong: number; total: number }>();
    const results = c.assignments
      .filter((a) => a.status === 'ready')
      .map((a) => {
        const sub = a.subs[student.id];
        if (sub && a.kind === 'quiz')
          a.questions.forEach((q, i) => {
            const t = wrong.get(q.topic) ?? { wrong: 0, total: 0 };
            t.total++;
            if (sub.answers[i] !== q.correctIndex) t.wrong++;
            wrong.set(q.topic, t);
          });
        return {
          assignmentId: a.id,
          title: a.title,
          kind: a.kind,
          dueAt: a.dueAt,
          submittedAt: sub?.submittedAt ?? null,
          score: sub && a.kind === 'quiz' ? ratio(sub) : null,
          attempts: sub?.attempts ?? 0,
          late: sub ? sub.submittedAt > a.dueAt : new Date(a.dueAt).getTime() < Date.now(),
        };
      })
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    const { weakTopics: _w, ...rosterRow } = roster(c).find((s) => s.id === student.id)!;
    return {
      student: rosterRow,
      class: { id: c.id, name: c.name, subject: c.subject },
      results,
      topics: [...wrong.entries()].map(([topic, t]) => ({ topic, ...t })).sort((a, b) => b.wrong / b.total - a.wrong / a.total),
    };
  }
  m = path.match(/^\/teacher\/classes\/([^/]+)\/export$/);
  if (m) {
    const c = cls(m[1]!);
    const work = c.assignments.filter((a) => a.status === 'ready').reverse();
    const header = ['Student', 'Joined', 'Completed', 'Assigned', 'Average score (%)', ...work.map((a) => a.title), 'Weak topics'];
    const rows = roster(c).map((s) => [
      s.name,
      s.joinedAt.slice(0, 10),
      s.completed,
      s.assigned,
      pct(s.avgScore),
      ...work.map((a) => (!a.subs[s.id] ? '' : a.kind === 'quiz' ? pct(ratio(a.subs[s.id]!)) : 'Done')),
      s.weakTopics.join('; '),
    ]);
    const slug = c.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'class';
    return {
      filename: `${slug}-progress-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n'),
    };
  }
  m = path.match(/^\/teacher\/classes\/([^/]+)\/announcements$/);
  if (m) {
    const c = cls(m[1]!);
    const announcement = { id: id(), body: String(body.body ?? '').trim().slice(0, 1000), createdAt: iso(Date.now()) };
    if (!announcement.body) throw new Refused(400, 'Write a message', 'invalid');
    c.announcements.unshift(announcement);
    return { announcement };
  }
  m = path.match(/^\/teacher\/announcements\/([^/]+)$/);
  if (m) {
    for (const c of db.classes) c.announcements = c.announcements.filter((n) => n.id !== m![1]);
    return { ok: true };
  }

  if (path === '/teacher/assignments' && method === 'POST') {
    const input = body as unknown as NewAssignment;
    const c = cls(input.classId);
    if (c.archived) throw new Refused(409, 'This class is archived.', 'archived');
    const a = makeAssignment(c, input);
    c.assignments.unshift(a);
    return { assignment: row(c, a) };
  }
  m = path.match(/^\/teacher\/assignments\/([^/]+)\/remind$/);
  if (m) {
    const { c, a } = findAssignment(m[1]!);
    const waiting = c.students.filter((s) => !a.subs[s.id]).length;
    return { reminded: waiting, waiting };
  }
  m = path.match(/^\/teacher\/assignments\/([^/]+)$/);
  if (m) {
    const { c, a } = findAssignment(m[1]!);
    if (method === 'DELETE') {
      c.assignments = c.assignments.filter((x) => x.id !== a.id);
      return { ok: true };
    }
    const subs = subsOf(c, a);
    return {
      assignment: {
        ...row(c, a),
        className: c.name,
        ...(a.content && { content: a.content }),
        questions: (a.status === 'ready' ? a.questions : []).map((q, i) => {
          const picked = subs.map((s) => s.answers[i] ?? null);
          return {
            ...q,
            correctRate: picked.length ? picked.filter((p) => p === q.correctIndex).length / picked.length : null,
            picks: q.options.map((_, o) => picked.filter((p) => p === o).length),
          };
        }),
        results: c.students
          .map((s) => {
            const sub = a.subs[s.id];
            return {
              studentId: s.id,
              name: s.name,
              score: sub && a.kind === 'quiz' ? ratio(sub) : null,
              right: sub?.score ?? 0,
              submittedAt: sub?.submittedAt ?? null,
              attempts: sub?.attempts ?? 0,
              late: !!sub && sub.submittedAt > a.dueAt,
              answers: sub && a.kind === 'quiz' ? sub.answers : [],
            };
          })
          .sort((x, y) => Number(!!y.submittedAt) - Number(!!x.submittedAt) || (y.score ?? -1) - (x.score ?? -1)),
      },
    };
  }
  return undefined;
}

// ─── Students ─────────────────────────────────────────────────────────────────

/** The demo class any student can join in demo mode. */
function demoTeacher(all: Record<string, TeacherDb>) {
  const demo = (all.demo ??= { classes: [], ownerName: 'Mrs Adeyemi', v: VERSION });
  if (demo.v !== VERSION || !demo.classes.length) {
    demo.v = VERSION;
    demo.classes = [makeClass({ name: 'SS2 Chemistry', subject: 'Chemistry', level: 'sss' }, 0, true, DEMO_CODE)];
  }
  return demo;
}

/** Student endpoints (/classes…). Returns undefined for paths it doesn't know. */
export function studentMock(
  path: string,
  method: string,
  body: Record<string, unknown>,
  all: Record<string, TeacherDb>,
  me: { id: string; name: string },
): unknown {
  demoTeacher(all);
  const teachers = Object.entries(all).filter(([, t]) => t.v === VERSION);
  teachers.forEach(([, t]) => t.classes.forEach(settle));
  const mine = teachers.flatMap(([, t]) =>
    t.classes.filter((c) => c.students.some((s) => s.id === me.id)).map((c) => ({ c, teacherName: t.ownerName })),
  );
  const work = (c: StoredClass, a: StoredAssignment) => {
    const sub = a.subs[me.id];
    return {
      id: a.id,
      classId: c.id,
      className: c.name,
      kind: a.kind,
      title: a.title,
      topic: a.topic,
      dueAt: a.dueAt,
      questionCount: a.questions.length,
      done: !!sub,
      score: sub && a.kind === 'quiz' ? sub.score : null,
      total: sub && a.kind === 'quiz' ? sub.total : null,
      late: sub ? sub.submittedAt > a.dueAt : new Date(a.dueAt).getTime() < Date.now(),
    };
  };
  const ready = (c: StoredClass) =>
    c.assignments.filter((a) => a.status === 'ready').sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const myClass = ({ c, teacherName }: (typeof mine)[number]) => ({
    id: c.id,
    name: c.name,
    subject: c.subject,
    level: c.level,
    color: c.color,
    teacherName,
    // Nobody verifies a demo teacher, so the demo shows what students of a new teacher see.
    teacherVerified: false,
    archived: c.archived,
    pending: c.archived ? 0 : ready(c).filter((a) => !a.subs[me.id]).length,
  });
  const view = (c: StoredClass, a: StoredAssignment) => {
    const sub = a.subs[me.id];
    const review = !!sub && a.kind === 'quiz' && a.showAnswers && (!a.allowRetries || new Date(a.dueAt).getTime() < Date.now());
    return {
      ...work(c, a),
      instructions: a.instructions,
      // Once the right answers are showing, the quiz can't be taken again.
      allowRetries: a.allowRetries && !review,
      showAnswers: a.showAnswers,
      closed: c.archived,
      ...(a.content && { content: a.content }),
      questions: a.questions.map(({ correctIndex, explanation, ...q }) => ({ ...q, ...(review && { correctIndex, explanation }) })),
      submission: sub
        ? { answers: sub.answers, score: sub.score, total: sub.total, attempts: sub.attempts, submittedAt: sub.submittedAt }
        : null,
    };
  };

  if (path === '/classes/join') {
    const code = String(body.code ?? '').trim().toUpperCase();
    for (const [teacherId, t] of teachers) {
      const c = t.classes.find((x) => x.joinCode === code && !x.archived);
      if (!c) continue;
      if (teacherId === me.id) throw new Refused(409, 'This is your own class.', 'own-class');
      const alreadyJoined = c.students.some((s) => s.id === me.id);
      if (!alreadyJoined) c.students.push({ id: me.id, name: me.name, joinedAt: iso(Date.now()) });
      return { classId: c.id, className: c.name, teacherName: t.ownerName, teacherVerified: false, alreadyJoined };
    }
    throw notFound('We couldn’t find a class with that code. Check it with your teacher.');
  }
  if (path === '/classes')
    return {
      classes: mine.map(myClass),
      work: mine
        .filter(({ c }) => !c.archived)
        .flatMap(({ c }) => ready(c).filter((a) => !a.subs[me.id]).map((a) => work(c, a)))
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
    };

  let m = path.match(/^\/classes\/assignments\/([^/]+)(\/submit)?$/);
  if (m) {
    for (const { c } of mine) {
      const a = ready(c).find((x) => x.id === m![1]);
      if (!a) continue;
      if (!m[2]) return { assignment: view(c, a) };
      if (c.archived) throw new Refused(409, 'This class is closed.', 'archived');
      const answers = (body.answers as (number | null)[] | undefined) ?? [];
      const prior = a.subs[me.id];
      if (a.kind === 'quiz' && prior && !a.allowRetries) throw new Refused(409, 'You’ve already handed this in.', 'no-retries');
      if (a.kind === 'quiz' && prior && a.showAnswers && new Date(a.dueAt).getTime() < Date.now())
        throw new Refused(409, 'The answers have been shown, so this quiz can’t be taken again.', 'answers-shown');
      const marked = mark(a, answers);
      if (!prior) a.subs[me.id] = { answers, ...marked, attempts: 1, submittedAt: iso(Date.now()) };
      else if (a.kind === 'quiz') {
        prior.attempts++;
        if (marked.score >= prior.score) Object.assign(prior, { answers, ...marked, submittedAt: iso(Date.now()) });
      }
      return { assignment: view(c, a), attempt: { score: marked.score, total: marked.total } };
    }
    throw notFound('Assignment not found');
  }
  m = path.match(/^\/classes\/([^/]+)(\/leave)?$/);
  if (m) {
    const found = mine.find(({ c }) => c.id === m![1]);
    if (!found) throw notFound('Class not found');
    const { c } = found;
    if (m[2]) {
      c.students = c.students.filter((s) => s.id !== me.id);
      for (const a of c.assignments) delete a.subs[me.id];
      return { ok: true };
    }
    return { class: { ...myClass(found), work: ready(c).map((a) => work(c, a)), announcements: c.announcements } };
  }
  return undefined;
}
