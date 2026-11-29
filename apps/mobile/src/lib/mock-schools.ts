import type {
  Award,
  CourseNotes,
  CoursePage,
  CourseRow,
  CourseUpload,
  MatchedBook,
  MatchedVideo,
  MySchool,
  SchoolCard,
} from './schools';
import { storage } from './storage';

/**
 * Demo mode's schools: a few open universities with a handful of programmes and course codes, one set of
 * Knowzone notes, and some shared files, so every school screen can be seen without a server. The real
 * lists come from the server (apps/server/data/schools), read from each school's public catalogue.
 */
type DemoCourse = CourseRow & { url?: string; materialUrl?: string; materialSource?: string; outline?: string[] };
type DemoSchool = Omit<SchoolCard, 'programmes' | 'courses'> & {
  website: string;
  programmes: { id: string; name: string; award: Award; faculty?: string; courses: string[] }[];
  courses: DemoCourse[];
};

const NOUN: DemoSchool = {
  id: 'noun-ng',
  name: 'National Open University of Nigeria',
  short: 'NOUN',
  country: 'Nigeria',
  countryCode: 'NG',
  open: true,
  website: 'https://nou.edu.ng',
  programmes: [
    {
      id: 'bsc-computer-science',
      name: 'B.Sc. Computer Science',
      award: 'bachelor',
      faculty: 'Faculty of Sciences',
      courses: ['GST101', 'GST107', 'CIT101', 'CIT104', 'MTH101', 'PHY101', 'CIT102', 'MTH102', 'CIT211', 'CIT215', 'CIT212'],
    },
    {
      id: 'bsc-economics',
      name: 'B.Sc. Economics',
      award: 'bachelor',
      faculty: 'Faculty of Social Sciences',
      courses: ['GST101', 'GST107', 'ECO121', 'ECO122', 'MTH101', 'CIT101'],
    },
    {
      id: 'bsc-mathematics',
      name: 'B.Sc. Mathematics',
      award: 'bachelor',
      faculty: 'Faculty of Sciences',
      courses: ['GST101', 'MTH101', 'MTH102', 'PHY101', 'CIT101'],
    },
    {
      id: 'msc-information-technology',
      name: 'M.Sc. Information Technology',
      award: 'master',
      faculty: 'Faculty of Sciences',
      courses: ['CIT801', 'CIT802'],
    },
    {
      id: 'pgd-information-technology',
      name: 'PGD Information Technology',
      award: 'postgraduate-diploma',
      faculty: 'Faculty of Sciences',
      courses: ['CIT701', 'CIT801'],
    },
  ],
  courses: [
    {
      code: 'GST101',
      title: 'Use of English and Communication Skills I',
      credits: 2,
      level: 100,
      semester: 1,
      outline: ['Listening and note-taking', 'Reading for understanding', 'Writing clear paragraphs'],
    },
    { code: 'GST107', title: 'A Study Guide for the Distance Learner', credits: 2, level: 100, semester: 1 },
    {
      code: 'CIT101',
      title: 'Computers in Society',
      credits: 2,
      level: 100,
      semester: 1,
      url: 'https://nou.edu.ng',
      materialUrl: 'https://nou.edu.ng',
      materialSource: 'NOUN e-Courseware',
      outline: [
        'What a computer is and the parts it is made of',
        'How computers developed over time',
        'How computers are used at work, in schools and at home',
        'Privacy, safety and good conduct when using computers',
      ],
    },
    {
      code: 'CIT104',
      title: 'Introduction to Computer Science',
      credits: 2,
      level: 100,
      semester: 1,
      outline: ['Number systems', 'Hardware and software', 'Algorithms and flowcharts'],
    },
    { code: 'MTH101', title: 'Elementary Mathematics I', credits: 3, level: 100, semester: 1 },
    { code: 'PHY101', title: 'Elementary Mechanics, Heat and Properties of Matter', credits: 2, level: 100, semester: 1 },
    { code: 'CIT102', title: 'Software Application Skills', credits: 2, level: 100, semester: 2 },
    { code: 'MTH102', title: 'Elementary Mathematics II', credits: 3, level: 100, semester: 2 },
    {
      code: 'ECO121',
      title: 'Principles of Economics I',
      credits: 3,
      level: 100,
      semester: 1,
      outline: ['Scarcity and choice', 'Demand and supply', 'Elasticity'],
    },
    { code: 'ECO122', title: 'Principles of Economics II', credits: 3, level: 100, semester: 2 },
    { code: 'CIT211', title: 'Introduction to Operating Systems', credits: 3, level: 200, semester: 1 },
    { code: 'CIT215', title: 'Introduction to Programming Languages', credits: 3, level: 200, semester: 1 },
    { code: 'CIT212', title: 'Systems Analysis and Design', credits: 3, level: 200, semester: 2 },
    { code: 'CIT701', title: 'Foundations of Information Technology', credits: 3, level: 700 },
    { code: 'CIT801', title: 'Technology Management', credits: 3, level: 800 },
    { code: 'CIT802', title: 'Research Methods in Information Technology', credits: 3, level: 800 },
  ],
};

const DEMO_SCHOOLS: DemoSchool[] = [
  NOUN,
  {
    id: 'ou-gb',
    name: 'The Open University',
    short: 'OU',
    country: 'United Kingdom',
    countryCode: 'GB',
    open: true,
    website: 'https://www.open.ac.uk',
    programmes: [
      { id: 'bsc-computing-and-it', name: 'BSc (Honours) Computing and IT', award: 'bachelor', courses: ['TM111', 'TM112'] },
      { id: 'msc-computing', name: 'MSc in Computing', award: 'master', courses: ['M811'] },
    ],
    courses: [
      { code: 'TM111', title: 'Introduction to computing and information technology 1', credits: 30, level: 1 },
      { code: 'TM112', title: 'Introduction to computing and information technology 2', credits: 30, level: 1 },
      { code: 'M811', title: 'Information security', credits: 30 },
    ],
  },
  {
    id: 'unisa-za',
    name: 'University of South Africa',
    short: 'UNISA',
    country: 'South Africa',
    countryCode: 'ZA',
    open: true,
    website: 'https://www.unisa.ac.za',
    programmes: [
      { id: 'bsc-computing', name: 'Bachelor of Science in Computing', award: 'bachelor', courses: ['COS1501', 'COS1511'] },
      { id: 'dip-information-technology', name: 'Diploma in Information Technology', award: 'diploma', courses: ['ICT1511'] },
    ],
    courses: [
      { code: 'COS1501', title: 'Theoretical Computer Science I', credits: 12, level: 5 },
      { code: 'COS1511', title: 'Introduction to Programming I', credits: 12, level: 5 },
      { code: 'ICT1511', title: 'Introduction to Programming', credits: 12, level: 5 },
    ],
  },
  {
    id: 'ignou-in',
    name: 'Indira Gandhi National Open University',
    short: 'IGNOU',
    country: 'India',
    countryCode: 'IN',
    open: true,
    website: 'https://www.ignou.ac.in',
    programmes: [{ id: 'bca', name: 'Bachelor of Computer Applications', award: 'bachelor', courses: ['BCS011', 'BCS012'] }],
    courses: [
      { code: 'BCS011', title: 'Computer Basics and PC Software', credits: 3, semester: 1 },
      { code: 'BCS012', title: 'Basic Mathematics', credits: 4, semester: 1 },
    ],
  },
];

const NOTES: Record<string, CourseNotes> = {
  'noun-ng/CIT101': {
    summary:
      'CIT101 introduces what computers are, how they came to be, and how they have changed work, learning and daily life. It also covers using computers safely and fairly.',
    keyTopics: [
      {
        title: 'What a computer is',
        notes:
          'A computer is a machine that takes **input**, processes it by following stored instructions, and gives **output**. Its main parts are:\n\n- **Input devices**: keyboard, mouse, microphone, scanner\n- **The processor (CPU)**: carries out the instructions\n- **Memory and storage**: RAM holds work in progress; disks keep files for later\n- **Output devices**: screen, printer, speakers\n\nHardware is what you can touch. Software is the set of instructions that tells the hardware what to do.',
      },
      {
        title: 'Generations of computers',
        notes:
          'Computers are often grouped into generations by the technology inside them: vacuum tubes, then transistors, then integrated circuits, then microprocessors. Each step made computers smaller, faster, cheaper and more reliable, which is why a phone today does more than a room-sized machine of the 1950s.',
      },
      {
        title: 'Computers in everyday life',
        notes:
          'Banks use computers to keep accounts and move money. Schools use them for teaching, records and distance learning. Hospitals keep patient records and read scans with them. Knowing where computers are used, and what could go wrong, is a regular exam theme.',
      },
      {
        title: 'Privacy, safety and conduct',
        notes:
          'Using computers well means protecting personal data, using strong passwords, respecting copyright and not harming others online. A **virus** is a program that copies itself and damages files; antivirus software and careful habits reduce the risk.',
      },
    ],
    practice: [
      {
        q: 'Which part of a computer carries out instructions?',
        options: ['The monitor', 'The central processing unit', 'The keyboard', 'The printer'],
        answer: 1,
        why: 'The CPU fetches and carries out the instructions of a program. The others are input or output devices.',
      },
      {
        q: 'Which of these is software?',
        options: ['A hard disk', 'A mouse', 'A word processor', 'A memory chip'],
        answer: 2,
        why: 'A word processor is a program. The other three are hardware you can touch.',
      },
      {
        q: 'What did the second generation of computers use in place of vacuum tubes?',
        options: ['Transistors', 'Microprocessors', 'Punched cards', 'Integrated circuits'],
        answer: 0,
        why: 'Transistors replaced vacuum tubes, making computers smaller and more reliable.',
      },
    ],
    generated: '2026-11-27',
    checked: true,
    language: 'en',
  },
};

const BOOKS: Record<string, MatchedBook[]> = {
  'noun-ng/CIT101': [
    {
      id: 'introduction-to-computer-science',
      title: 'Introduction to Computer Science',
      authors: ['Jean-Claude Franchitti'],
      cover: null,
      free: true,
      readUrl: 'https://openstax.org/books/introduction-computer-science/pages/1-introduction',
      provider: 'OpenStax',
      license: 'CC BY 4.0',
      shelf: '/books/subject/computer-science?stage=undergraduate',
    },
    {
      id: 'workplace-software-and-skills',
      title: 'Workplace Software and Skills',
      authors: ['Tammie Bolling', 'Angela Mitchell'],
      cover: null,
      free: true,
      readUrl: 'https://openstax.org/books/workplace-software-skills/pages/1-chapter-scenario',
      provider: 'OpenStax',
      license: 'CC BY 4.0',
      shelf: '/books/subject/computer-science?stage=undergraduate',
    },
  ],
};

const DEMO_LIBRARY = 'demo-computing';
const DEMO_TOPIC = 'computers-in-society';
const VIDEOS: Record<string, MatchedVideo[]> = {
  'noun-ng/CIT101': [
    ['QXjU9qTsYCc', 'How do computers read code?', 'Frame of Essence', 721],
    ['MwxMsaFFycg', 'IP addresses and DNS | Internet 101 | Computer Science | Khan Academy', 'Khan Academy', 405],
    ['rL8X2mlNHPM', 'Intro to Algorithms: Crash Course Computer Science #13', 'CrashCourse', 704],
  ].map(([youtubeId, title, channel, seconds]) => ({
    youtubeId: youtubeId as string,
    title: title as string,
    channel: channel as string,
    seconds: seconds as number,
    library: DEMO_LIBRARY,
    topic: DEMO_TOPIC,
    where: 'Computer Science · Computers and society',
  })),
};

const DAY = 86_400_000;
const seedUploads = (): StoredUpload[] => [
  {
    id: 'demo-upload-1',
    key: 'noun-ng/CIT101',
    title: 'CIT101 summary notes, units 1 to 5',
    kind: 'notes',
    fileName: 'cit101-units-1-5.pdf',
    mimeType: 'application/pdf',
    size: 1_420_000,
    by: 'Chidi O.',
    lecturer: false,
    createdAt: Date.now() - 2 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
  {
    id: 'demo-upload-2',
    key: 'noun-ng/CIT101',
    title: 'Tutor-marked assignment 1 (2026)',
    kind: 'assignment',
    fileName: 'tma1-2026.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: 86_000,
    by: 'Dr Bello A.',
    lecturer: true,
    createdAt: Date.now() - 5 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
  {
    id: 'demo-upload-3',
    key: 'noun-ng/CIT101',
    title: 'Past questions I wrote down after the 2025 exam',
    kind: 'past-questions',
    fileName: 'cit101-2025.jpg',
    mimeType: 'image/jpeg',
    size: 640_000,
    by: 'Zainab M.',
    lecturer: false,
    createdAt: Date.now() - 12 * DAY,
    owner: 'someone-else',
    status: 'live',
    reportedBy: [],
  },
];

type StoredUpload = Omit<CourseUpload, 'mine' | 'reported' | 'url'> & { key: string; owner: string; reportedBy: string[] };
type Store = { mine: Record<string, { school: string; programme?: string }>; uploads: StoredUpload[] };

const KEY = 'knowzone.mock.schools';
async function load(): Promise<Store> {
  try {
    const raw = await storage.get(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    // Start again from the demo files.
  }
  return { mine: {}, uploads: seedUploads() };
}
const save = (store: Store) => storage.set(KEY, JSON.stringify(store));

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/**
 * The in-app reader for official course material is off in demo mode too, as on the server by default.
 * To look at it, set `knowzone.mock.courseware` to `on` in the browser's storage.
 */
let coursewareInApp = false;
const card = (s: DemoSchool): SchoolCard => ({
  id: s.id,
  name: s.name,
  short: s.short,
  country: s.country,
  countryCode: s.countryCode,
  open: s.open,
  programmes: s.programmes.length,
  courses: s.courses.length,
  inAppMaterial: coursewareInApp && s.id === 'noun-ng',
});
const row = ({ url: _u, materialUrl: _m, materialSource: _s, outline: _o, ...c }: DemoCourse): CourseRow => c;
const AWARD_ORDER: Award[] = ['bachelor', 'master', 'postgraduate-diploma', 'doctorate', 'diploma', 'certificate', 'foundation'];

type Fail = (status: number, message: string, reason?: string) => never;
type Me = { id: string; name: string; role?: string; institution?: string } | null;

/**
 * Answers the school requests in demo mode, or `undefined` for a path that isn't one of them.
 * `fail` throws the mock API's error, so the screens see what the server would send.
 */
export async function schoolsMock(path: string, init: RequestInit, me: Me, fail: Fail): Promise<unknown> {
  const [route, query = ''] = path.split('?');
  const method = init.method ?? 'GET';
  const params = new URLSearchParams(query);
  const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  const parts = route!.split('/').filter(Boolean).map(decodeURIComponent);
  const needMe = () => me ?? fail(401, 'Please sign in');
  coursewareInApp = (await storage.get('knowzone.mock.courseware')) === 'on';

  // The demo videos open like the real ones.
  if (route === `/books/videos/${DEMO_LIBRARY}/${DEMO_TOPIC}`)
    return {
      topic: {
        library: DEMO_LIBRARY,
        libraryName: 'Computer Science',
        id: DEMO_TOPIC,
        title: 'Computers and society',
        videos: VIDEOS['noun-ng/CIT101']!.map(({ youtubeId, title, channel, seconds }) => ({ youtubeId, title, channel, seconds })),
        hasSummary: false,
      },
    };

  if (route === '/me/school') {
    const user = needMe();
    const store = await load();
    if (method === 'POST') {
      const school = DEMO_SCHOOLS.find((s) => s.id === body.school) ?? fail(404, 'School not found');
      const before = store.mine[user.id];
      const programme = (body.programme as string | undefined) ?? (before?.school === school.id ? before.programme : undefined);
      store.mine[user.id] = { school: school.id, ...(programme && { programme }) };
      await save(store);
    } else if (method === 'DELETE') {
      delete store.mine[user.id];
      await save(store);
    }
    const saved = store.mine[user.id];
    const school = DEMO_SCHOOLS.find((s) => s.id === saved?.school);
    const programme = school?.programmes.find((p) => p.id === saved?.programme);
    const typed = fold(user.institution ?? '').trim();
    const suggested = !school && typed ? DEMO_SCHOOLS.find((s) => fold(s.name) === typed || fold(s.short) === typed) : null;
    return {
      school: school ? card(school) : null,
      programme: programme ? { id: programme.id, name: programme.name, award: programme.award } : null,
      suggestion: suggested ? card(suggested) : null,
    } satisfies MySchool;
  }

  if (parts[0] !== 'schools') return undefined;

  if (parts.length === 1) {
    const words = fold(params.get('q') ?? '').split(/\s+/).filter(Boolean);
    const country = params.get('country')?.toUpperCase();
    const found = DEMO_SCHOOLS.filter(
      (s) => (!country || s.countryCode === country) && words.every((w) => fold(`${s.name} ${s.short} ${s.country}`).includes(w)),
    );
    return {
      schools: found.map(card),
      total: found.length,
      countries: DEMO_SCHOOLS.map((s) => ({ code: s.countryCode, name: s.country, schools: 1 })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  if (parts[1] === 'search') {
    const q = params.get('q') ?? '';
    const words = fold(q).split(/\s+/).filter(Boolean);
    const code = q.replace(/\s+/g, '').toUpperCase();
    if (words.join('').length < 2) return { schools: [], courses: [] };
    return {
      schools: DEMO_SCHOOLS.filter((s) => words.every((w) => fold(`${s.name} ${s.short} ${s.country}`).includes(w))).map(card),
      courses: DEMO_SCHOOLS.flatMap((s) =>
        s.courses
          .filter((c) => c.code === code || words.every((w) => fold(c.title).includes(w)))
          .map((c) => ({ school: s.id, schoolName: s.short, code: c.code, title: c.title })),
      ).slice(0, 12),
    };
  }

  // Shared files: reporting and taking back.
  if (parts[1] === 'uploads') {
    const user = needMe();
    const store = await load();
    const upload = store.uploads.find((u) => u.id === parts[2]) ?? fail(404, 'Upload not found');
    if (method === 'DELETE') {
      if (upload.owner !== user.id) fail(404, 'Upload not found');
      store.uploads = store.uploads.filter((u) => u !== upload);
    } else if (parts[3] === 'report') {
      if (upload.owner === user.id) fail(400, 'This is your own upload. You can delete it instead.', 'own');
      upload.reportedBy = [...new Set([...upload.reportedBy, user.id])];
    }
    await save(store);
    return { ok: true };
  }

  const school = DEMO_SCHOOLS.find((s) => s.id === parts[1]) ?? fail(404, 'School not found');

  if (parts.length === 2)
    return {
      school: { ...card(school), website: school.website, catalogueUrl: null, updated: '2026-11-27', source: 'Demo data' },
      awards: AWARD_ORDER.map((award) => ({
        award,
        programmes: school.programmes
          .filter((p) => p.award === award)
          .map((p) => ({ id: p.id, name: p.name, faculty: p.faculty ?? null, courses: p.courses.length })),
      })).filter((g) => g.programmes.length),
    };

  if (parts[2] === 'programmes') {
    const p = school.programmes.find((x) => x.id === parts[3]) ?? fail(404, 'Programme not found');
    return {
      school: card(school),
      programme: { id: p.id, name: p.name, award: p.award, faculty: p.faculty ?? null, url: null },
      courses: p.courses.map((code) => {
        const c = school.courses.find((x) => x.code === code);
        return c ? row(c) : { code, title: '' };
      }),
    };
  }

  if (parts[2] === 'courses' && parts.length === 3) {
    const q = params.get('q') ?? '';
    const words = fold(q).split(/\s+/).filter(Boolean);
    const code = q.replace(/\s+/g, '').toUpperCase();
    const found = words.length
      ? school.courses.filter((c) => c.code.includes(code) || words.every((w) => fold(`${c.code} ${c.title}`).includes(w)))
      : [];
    return { courses: found.map(row), total: found.length };
  }

  if (parts[2] === 'courses') {
    const code = (parts[3] ?? '').replace(/\s+/g, '').toUpperCase();
    const course = school.courses.find((c) => c.code === code) ?? fail(404, 'Course not found');
    const key = `${school.id}/${course.code}`;

    if (parts[4] === 'uploads') {
      const store = await load();
      if (method === 'POST') {
        const user = needMe();
        const form = init.body as FormData;
        const file = form.get('file') as unknown as { name?: string; type?: string; size?: number } | null;
        if (form.get('rights') !== 'true') fail(400, 'Confirm that you created this or have permission to share it', 'invalid');
        const name = file?.name ?? String(form.get('fileName') ?? 'file.pdf');
        const made: StoredUpload = {
          id: `demo-upload-${Date.now()}`,
          key,
          title: String(form.get('title') ?? ''),
          kind: String(form.get('kind') ?? 'notes') as CourseUpload['kind'],
          fileName: name,
          mimeType: file?.type || (/\.(jpe?g|png|webp)$/i.test(name) ? 'image/jpeg' : /\.docx?$/i.test(name) ? 'application/msword' : 'application/pdf'),
          size: file?.size ?? 0,
          by: user.name,
          lecturer: user.role === 'teacher',
          createdAt: Date.now(),
          owner: user.id,
          status: 'live',
          reportedBy: [],
        };
        store.uploads.unshift(made);
        await save(store);
        return { upload: { ...made, url: null, mine: true, reported: false } };
      }
      return {
        uploads: store.uploads
          .filter((u) => u.key === key)
          .map(({ key: _k, owner, reportedBy, ...u }) => ({
            ...u,
            // Demo files have nothing behind them.
            url: null,
            mine: owner === me?.id,
            reported: !!me && reportedBy.includes(me.id),
          })),
        limits: { maxBytes: 20 * 1024 * 1024, perDay: 10 },
      };
    }

    return {
      school: card(school),
      course: {
        ...row(course),
        url: course.url ?? null,
        materialUrl: course.materialUrl ?? null,
        materialSource: course.materialSource ?? null,
        outline: course.outline ?? [],
      },
      programmes: school.programmes.filter((p) => p.courses.includes(course.code)).map((p) => ({ id: p.id, name: p.name, award: p.award })),
      notes: NOTES[key] ?? null,
      books: BOOKS[key] ?? [],
      videos: VIDEOS[key] ?? [],
    } satisfies CoursePage;
  }

  return undefined;
}
