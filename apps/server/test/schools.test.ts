import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import { useCourseBooks } from '../src/services/books.js';
import { fileType, heldAccess, validHeldAccess } from '../src/services/school-uploads.js';
import { materialFor, SchoolSchema, useSchools, type School, type SchoolNotes } from '../src/services/schools.js';
import { useSubjectVideos } from '../src/services/subject-videos.js';
import { http, signIn } from './helpers.js';

// Moderation: anything containing "nasty" is flagged, and so is the picture BAD_JPEG. `down` makes it fail.
const moderation = vi.hoisted(() => ({ down: false, inputs: [] as unknown[] }));
vi.mock('../src/services/ai.js', async (original) => ({
  ...(await original<typeof import('../src/services/ai.js')>()),
  openaiClient: () => ({
    moderations: {
      create: async ({ input }: { input: unknown }) => {
        if (moderation.down) throw new Error('moderation is down');
        moderation.inputs.push(input);
        const sent = JSON.stringify(input);
        return { results: [{ flagged: /nasty/i.test(sent) || sent.includes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x0b, 0xad, 0xff, 0xd9]).toString('base64')) }] };
      },
    },
  }),
}));

// ─── Fixtures: two small schools, one set of notes, a few books and videos ────

const NOUN: School & { open: boolean } = {
  id: 'noun-ng',
  name: 'National Open University of Nigeria',
  short: 'NOUN',
  country: 'Nigeria',
  countryCode: 'NG',
  website: 'https://nou.edu.ng',
  updated: '2026-11-27',
  source: 'Public course catalogue pages, read 2026-11-27',
  open: true,
  programmes: [
    { id: 'bsc-computer-science', name: 'B.Sc. Computer Science', award: 'bachelor', faculty: 'Faculty of Sciences', courses: ['CIT101', 'CIT102', 'ECO121', 'GST999'] },
    { id: 'bsc-economics', name: 'B.Sc. Economics', award: 'bachelor', courses: ['ECO121'] },
    { id: 'msc-information-technology', name: 'M.Sc. Information Technology', award: 'master', courses: ['CIT801'] },
    { id: 'pgd-education', name: 'PGD Education', award: 'postgraduate-diploma', courses: [] },
  ],
  courses: [
    {
      code: 'CIT101',
      title: 'Computers in Society',
      credits: 2,
      level: 100,
      semester: 1,
      url: 'https://nou.edu.ng/courses/cit101',
      materialUrl: 'https://nou.edu.ng/coursewarecontent/CIT101.pdf',
      materialSource: 'NOUN e-Courseware',
      outline: ['What a computer is and its parts', 'How computers changed work and schooling', 'Privacy and safe use'],
    },
    { code: 'CIT102', title: 'Software Application Skills', credits: 2, level: 100, semester: 2 },
    { code: 'ECO121', title: 'Principles of Zyloeconomics', credits: 3, level: 100, outline: ['Demand and supply', 'Elasticity', 'Market structures'] },
    { code: 'CIT801', title: 'Operating Zylosystems', credits: 3, level: 800, semester: 1, outline: ['Processes and threads', 'Memory management', 'File systems'] },
  ],
};
const OU: School = {
  id: 'ou-gb',
  name: 'The Open University',
  short: 'OU',
  country: 'United Kingdom',
  countryCode: 'GB',
  programmes: [{ id: 'bsc-computing', name: 'BSc Computing and IT', award: 'bachelor', courses: ['TM111'] }],
  courses: [{ code: 'TM111', title: 'Introduction to Computing and Information Technology 1', credits: 30 }],
};
const NOTES: SchoolNotes = {
  code: 'CIT101',
  school: 'noun-ng',
  title: 'Computers in Society',
  summary: 'This course looks at what computers are and how they changed daily life.',
  keyTopics: [{ title: 'Parts of a computer', notes: 'Input, processing, storage and output work together.' }],
  practice: [{ q: 'Which part stores data?', options: ['Monitor', 'Hard disk'], answer: 1, why: 'A disk keeps data.' }],
  generated: '2026-11-27',
  model: 'a-model',
  checked: true,
  basis: 'title',
};

const book = (id: string, title: string, course: string, extra: object = {}) => ({
  id,
  title,
  series: null,
  authors: ['A. Writer'],
  publisher: 'Open Press',
  free: true,
  readUrl: 'https://example.com/read',
  placements: [{ course, levels: ['intro' as const] }],
  sources: ['https://example.com/source'],
  ...extra,
});
const video = (youtubeId: string, title: string) => ({ youtubeId, title, channel: 'A Channel', seconds: 600 });

const ADMIN = 'schools-boss@example.com';
const adminBefore = config.ADMIN_EMAILS;

beforeAll(() => {
  config.ADMIN_EMAILS = ADMIN;
  useSchools([NOUN, OU], [NOTES]);
  useCourseBooks([
    book('principles-of-microeconomics-3e', 'Principles of Zyloeconomics 3e', 'economics'),
    book('principles-of-macroeconomics-3e', 'Principles of Macroeconomics 3e', 'economics'),
    book('operating-systems-three-easy-pieces', 'Operating Zylosystems: Three Easy Pieces', 'computer-science'),
    book('paid-microeconomics', 'Zyloeconomics', 'economics', { free: false, readUrl: null }),
    book('organic-chemistry', 'Organic Chemistry', 'chemistry'),
    book('computer-networking', 'Computer Networking: Principles, Protocols and Practice', 'computer-science'),
  ]);
  useSubjectVideos([
    {
      id: 'uni-economics',
      name: { en: 'Economics', fr: 'Économie' },
      topics: [
        { id: 'microeconomics', title: { en: 'Zyloeconomics', fr: 'Zyloéconomie' }, flashcards: [], videos: [video('aaaaaaaaaa1', 'Supply and demand'), video('aaaaaaaaaa2', 'Elasticity'), video('aaaaaaaaaa3', 'Market structures')] },
        { id: 'macroeconomics', title: { en: 'Macroeconomics' }, flashcards: [], videos: [video('aaaaaaaaaa4', 'GDP explained')] },
      ],
    },
    {
      id: 'uni-computer-science',
      name: { en: 'Computer Science' },
      topics: [
        { id: 'operating-systems', title: { en: 'Operating zylosystems' }, flashcards: [], videos: [video('bbbbbbbbbb1', 'Processes and threads')] },
        { id: 'databases', title: { en: 'Databases' }, flashcards: [], videos: [video('bbbbbbbbbb2', 'SQL basics')] },
      ],
    },
  ]);
});
afterAll(() => {
  config.ADMIN_EMAILS = adminBefore;
  useSchools(null);
  useCourseBooks(null);
  useSubjectVideos(null);
});

// ─── Small real files ─────────────────────────────────────────────────────────

/** A one-page PDF with these lines of text. */
function makePdf(lines: string[]) {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content = `BT /F1 12 Tf 14 TL 72 740 Td ${lines.map((l, i) => `${i ? 'T* ' : ''}(${esc(l)}) Tj`).join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [5 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 4 0 R >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
/** The picture the fake safety check flags. */
const BAD_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x0b, 0xad, 0xff, 0xd9]);
/** A page of ordinary notes: enough text for the automatic check to have really read the file. */
const PAGE = [
  'A computer takes in data, works on it by following stored instructions and gives out information.',
  'Its main parts are the processor, the memory, storage, and the devices for input and output.',
  'Software is the set of instructions; hardware is the machine that carries them out.',
];
const notesPdf = (lines: string[]) => makePdf([...lines, ...PAGE]);
const fetchFile = (url: string, token?: string) => {
  const u = new URL(url);
  const r = http().get(u.pathname + u.search);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

type Fields = { title?: string; kind?: string; rights?: string };
const share = (token: string | null, code: string, file: Buffer, filename: string, fields: Fields = {}) => {
  const r = http().post(`/schools/noun-ng/courses/${code}/uploads`);
  if (token) r.set('Authorization', `Bearer ${token}`);
  const f = { title: 'Week 1 lecture notes', kind: 'notes', rights: 'true', ...fields };
  for (const [k, v] of Object.entries(f)) if (v !== undefined) r.field(k, v);
  return r.attach('file', file, { filename, contentType: 'application/octet-stream' });
};
const uploadsOf = async (as?: Awaited<ReturnType<typeof signIn>>['as']) =>
  (await (as ? as.get('/schools/noun-ng/courses/CIT101/uploads') : http().get('/schools/noun-ng/courses/CIT101/uploads')).expect(200))
    .body.uploads as { id: string; title: string; status: string; url: string | null; mine: boolean; reported: boolean; by: string }[];

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Finding a school, a programme and a course code', () => {
  it('finds schools by name and country, with their programme counts', async () => {
    const all = (await http().get('/schools').expect(200)).body;
    expect(all.schools.map((s: { id: string }) => s.id)).toEqual(['noun-ng', 'ou-gb']);
    expect(all.schools[0]).toMatchObject({ name: 'National Open University of Nigeria', short: 'NOUN', country: 'Nigeria', open: true, programmes: 4, courses: 4 });
    expect(all.countries).toEqual([
      { code: 'NG', name: 'Nigeria', schools: 1 },
      { code: 'GB', name: 'United Kingdom', schools: 1 },
    ]);
    const named = (await http().get('/schools?q=open%20univ').expect(200)).body.schools;
    expect(named).toHaveLength(2);
    expect((await http().get('/schools?q=noun').expect(200)).body.schools.map((s: { id: string }) => s.id)).toEqual(['noun-ng']);
    expect((await http().get('/schools?q=open&country=gb').expect(200)).body.schools.map((s: { id: string }) => s.id)).toEqual(['ou-gb']);
    expect((await http().get('/schools?q=kingdom').expect(200)).body.schools.map((s: { id: string }) => s.id)).toEqual(['ou-gb']);
    expect((await http().get('/schools?q=harvard').expect(200)).body).toMatchObject({ schools: [], total: 0 });
    await http().get('/schools?country=nigeria').expect(400);
  });

  it('lists schools whose course list isn’t in yet after the ones that have courses', async () => {
    onTestFinished(() => useSchools([NOUN, OU], [NOTES]));
    const SOON: School = { id: 'aou-kw', name: 'Arab Open University', short: 'AOU', country: 'Kuwait', countryCode: 'KW', programmes: [], courses: [] };
    useSchools([SOON, NOUN, OU], [{ ...NOTES, basis: undefined }]);
    const all = (await http().get('/schools').expect(200)).body.schools;
    // "Arab…" sorts first by name, but has no courses yet.
    expect(all.map((s: { id: string }) => s.id)).toEqual(['noun-ng', 'ou-gb', 'aou-kw']);
    expect(all[2]).toMatchObject({ programmes: 0, courses: 0 });
    // Its page opens, with nothing listed.
    expect((await http().get('/schools/aou-kw').expect(200)).body).toMatchObject({ school: { short: 'AOU' }, awards: [] });
    // Notes that don't say what they were written from were written from the outline.
    expect((await http().get('/schools/noun-ng/courses/CIT101').expect(200)).body.notes.basis).toBe('outline');
  });

  it('shows a school’s programmes by award and finds a course by code or title', async () => {
    const page = (await http().get('/schools/noun-ng').expect(200)).body;
    expect(page.school).toMatchObject({ short: 'NOUN', website: 'https://nou.edu.ng', updated: '2026-11-27' });
    expect(page.awards.map((a: { award: string }) => a.award)).toEqual(['bachelor', 'master', 'postgraduate-diploma']);
    expect(page.awards[0].programmes).toEqual([
      { id: 'bsc-computer-science', name: 'B.Sc. Computer Science', faculty: 'Faculty of Sciences', courses: 4 },
      { id: 'bsc-economics', name: 'B.Sc. Economics', faculty: null, courses: 1 },
    ]);
    await http().get('/schools/nowhere-xx').expect(404);
    await http().get('/schools/Not%20An%20Id').expect(400);

    const byCode = (await http().get('/schools/noun-ng/courses?q=cit%20101').expect(200)).body;
    expect(byCode.courses).toEqual([{ code: 'CIT101', title: 'Computers in Society', credits: 2, level: 100, semester: 1 }]);
    const prefix = (await http().get('/schools/noun-ng/courses?q=CIT').expect(200)).body.courses;
    expect(prefix.map((c: { code: string }) => c.code)).toEqual(['CIT101', 'CIT102', 'CIT801']);
    const byTitle = (await http().get('/schools/noun-ng/courses?q=zyloeconomics').expect(200)).body.courses;
    expect(byTitle.map((c: { code: string }) => c.code)).toEqual(['ECO121']);
    expect((await http().get('/schools/noun-ng/courses?q=').expect(200)).body.courses).toEqual([]);
  });

  it('lists a programme’s course codes with title, credits, level and semester where known', async () => {
    const page = (await http().get('/schools/noun-ng/programmes/bsc-computer-science').expect(200)).body;
    expect(page.programme).toMatchObject({ name: 'B.Sc. Computer Science', award: 'bachelor', faculty: 'Faculty of Sciences' });
    expect(page.school.short).toBe('NOUN');
    expect(page.courses).toEqual([
      { code: 'CIT101', title: 'Computers in Society', credits: 2, level: 100, semester: 1 },
      { code: 'CIT102', title: 'Software Application Skills', credits: 2, level: 100, semester: 2 },
      { code: 'ECO121', title: 'Principles of Zyloeconomics', credits: 3, level: 100 },
      // Named by the programme, missing from the school's course list: the code alone.
      { code: 'GST999', title: '' },
    ]);
    await http().get('/schools/noun-ng/programmes/bsc-astrology').expect(404);
  });

  it('gives a course code its notes, official page and programmes', async () => {
    const page = (await http().get('/schools/noun-ng/courses/cit101').expect(200)).body;
    expect(page.course).toMatchObject({ code: 'CIT101', title: 'Computers in Society', credits: 2, url: 'https://nou.edu.ng/courses/cit101' });
    expect(page.course.outline).toHaveLength(3);
    // The school's own course material is linked, never copied: the app gets its address and what to call it.
    expect(page.course).toMatchObject({ materialUrl: 'https://nou.edu.ng/coursewarecontent/CIT101.pdf', materialSource: 'NOUN e-Courseware' });
    expect(page.programmes).toEqual([{ id: 'bsc-computer-science', name: 'B.Sc. Computer Science', award: 'bachelor' }]);
    expect(page.notes).toMatchObject({ summary: NOTES.summary, checked: true, language: 'en', generated: '2026-11-27' });
    // Written from the title alone: the app says so.
    expect(page.notes.basis).toBe('title');
    expect(page.notes.keyTopics[0].title).toBe('Parts of a computer');
    expect(page.notes.practice[0]).toMatchObject({ answer: 1, options: ['Monitor', 'Hard disk'] });
    // The writer's model isn't the reader's business.
    expect(page.notes.model).toBeUndefined();

    // No notes yet: the app offers the tutor instead, with the title and outline it gets here.
    const bare = (await http().get('/schools/noun-ng/courses/ECO121').expect(200)).body;
    expect(bare.notes).toBeNull();
    expect(bare.course).toMatchObject({ url: null, materialUrl: null, materialSource: null, outline: ['Demand and supply', 'Elasticity', 'Market structures'] });
    await http().get('/schools/noun-ng/courses/XYZ999').expect(404);
    await http().get('/schools/ou-gb/courses/CIT101').expect(404);
  });

  it('gives a full study guide with its topics, written questions, tips, readings and sources, and still the first shape', async () => {
    onTestFinished(() => useSchools([NOUN, OU], [NOTES]));
    const guide = {
      code: 'CIT801',
      school: 'noun-ng',
      title: 'Operating Zylosystems',
      summary: 'How an operating system shares the processor, memory and files between programs.',
      topics: [
        { title: 'Processes', explanation: 'A **process** is a program that is running.', workedExample: 'Step 1: list the ready queue.', keyTerms: [{ term: 'Process', definition: 'A running program.' }] },
        { title: 'Memory', explanation: 'Paging splits memory into frames.', keyTerms: [] },
      ],
      practice: [{ q: 'What is a process?', options: ['A running program', 'A file', 'A disk'], answer: 0, why: 'It is a program in execution.' }],
      written: [{ q: 'Why does an operating system page memory?', modelAnswer: 'To give each process its own space.', why: 'Names isolation.' }],
      examTips: ['Draw the process state diagram.'],
      readings: [
        { title: 'Open Systems: Processes', url: 'https://example.org/os/processes', kind: 'chapter', by: 'Open Press', licence: 'CC BY 4.0' },
        { title: 'Already on the page', url: 'https://example.com/read', kind: 'book' },
      ],
      sources: [{ title: 'Open Systems (Open Press)', url: 'https://example.org/os', licence: 'CC BY-SA 4.0' }],
      licence: 'CC BY-SA 4.0',
      generated: '2026-12-03',
      model: 'a-model',
      checked: true,
      basis: 'outline+open',
    } as unknown as SchoolNotes;
    useSchools([NOUN, OU], [NOTES, guide]);
    const { notes } = (await http().get('/schools/noun-ng/courses/CIT801').expect(200)).body;
    expect(notes).toMatchObject({ format: 'guide', basis: 'outline+open', licence: 'CC BY-SA 4.0', checked: true, language: 'en' });
    expect(notes.topics).toHaveLength(2);
    expect(notes.topics[0]).toMatchObject({ title: 'Processes', workedExample: 'Step 1: list the ready queue.', keyTerms: [{ term: 'Process', definition: 'A running program.' }] });
    expect(notes.topics[1].workedExample).toBeNull();
    // An app from before the guides still finds its topics, with the worked example in the text.
    expect(notes.keyTopics.map((t: { title: string }) => t.title)).toEqual(['Processes', 'Memory']);
    expect(notes.keyTopics[0].notes).toContain('Worked example');
    expect(notes.written[0].modelAnswer).toContain('own space');
    expect(notes.examTips).toEqual(['Draw the process state diagram.']);
    expect(notes.readings.some((r: { url: string }) => r.url === 'https://example.org/os/processes')).toBe(true);
    expect(notes.sources).toEqual([{ title: 'Open Systems (Open Press)', url: 'https://example.org/os', licence: 'CC BY-SA 4.0' }]);
    expect(notes.model).toBeUndefined();
    // The first notes say which format they are, with the new lists empty.
    const first = (await http().get('/schools/noun-ng/courses/CIT101').expect(200)).body.notes;
    expect(first).toMatchObject({ format: 'notes', topics: [], written: [], examTips: [], readings: [], sources: [], licence: null });
  });

  it('matches free textbooks and videos to the course, and shows only good matches', async () => {
    const eco = (await http().get('/schools/noun-ng/courses/ECO121').set('X-Language', 'fr').expect(200)).body;
    // The paid book and the macroeconomics one are left out.
    expect(eco.books.map((b: { id: string }) => b.id)).toEqual(['principles-of-microeconomics-3e']);
    expect(eco.books[0]).toMatchObject({ free: true, readUrl: 'https://example.com/read', shelf: '/books/subject/economics?stage=undergraduate' });
    // (The video sets on disk are searched too, so the fixtures use made-up words and only they are checked.)
    const fixture = (videos: { youtubeId: string }[], prefix: string) => videos.map((v) => v.youtubeId).filter((id) => id.startsWith(prefix));
    expect(fixture(eco.videos, 'aaaa')).toEqual(['aaaaaaaaaa1', 'aaaaaaaaaa2', 'aaaaaaaaaa3']);
    expect(eco.videos.length).toBeLessThanOrEqual(6);
    // Where a video sits is in the reader's language.
    expect(eco.videos[0]).toMatchObject({ library: 'uni-economics', topic: 'microeconomics', where: 'Économie · Zyloéconomie' });

    const os = (await http().get('/schools/noun-ng/courses/CIT801').expect(200)).body;
    expect(os.books.map((b: { id: string }) => b.id)).toEqual(['operating-systems-three-easy-pieces']);
    expect(fixture(os.videos, 'bbbb')).toEqual(['bbbbbbbbbb1']);

    // "Computers in Society" shares one common word with the computing books: not a good match.
    const cit = (await http().get('/schools/noun-ng/courses/CIT101').expect(200)).body;
    expect(cit.books).toEqual([]);
    expect(fixture(cit.videos, 'aaaa')).toEqual([]);
    expect(fixture(cit.videos, 'bbbb')).toEqual([]);
    expect(materialFor({ title: 'Seminar II', outline: [] }, 'en')).toEqual({ books: [], videos: [] });
  });

  it('finds schools and course codes for the main search', async () => {
    const code = (await http().get('/schools/search?q=cit%20101').expect(200)).body;
    expect(code.courses).toEqual([{ school: 'noun-ng', schoolName: 'NOUN', code: 'CIT101', title: 'Computers in Society' }]);
    const title = (await http().get('/schools/search?q=computing').expect(200)).body;
    expect(title.courses.map((c: { code: string }) => c.code)).toEqual(['TM111']);
    const school = (await http().get('/schools/search?q=noun').expect(200)).body;
    expect(school.schools.map((s: { id: string }) => s.id)).toEqual(['noun-ng']);
    expect((await http().get('/schools/search?q=a').expect(200)).body).toEqual({ schools: [], courses: [] });
  });
});

describe('Official course material inside the app (COURSEWARE_IN_APP)', () => {
  const school = async (id: string) => (await http().get(`/schools/${id}`).expect(200)).body.school;
  const course = async () => (await http().get('/schools/noun-ng/courses/CIT101').expect(200)).body;

  it('is off by default: every school’s material opens on its own site', async () => {
    expect(config.COURSEWARE_IN_APP).toBe('');
    expect((await school('noun-ng')).inAppMaterial).toBe(false);
    expect((await school('ou-gb')).inAppMaterial).toBe(false);
    const page = await course();
    expect(page.school.inAppMaterial).toBe(false);
    // The link itself is there either way.
    expect(page.course.materialUrl).toBe('https://nou.edu.ng/coursewarecontent/CIT101.pdf');
    expect((await http().get('/schools').expect(200)).body.schools.every((s: { inAppMaterial: boolean }) => !s.inAppMaterial)).toBe(true);
  });

  it('is on only for the schools named in the setting', async () => {
    onTestFinished(() => {
      config.COURSEWARE_IN_APP = '';
    });
    config.COURSEWARE_IN_APP = ' NOUN-NG , somewhere-xx';
    expect((await school('noun-ng')).inAppMaterial).toBe(true);
    expect((await school('ou-gb')).inAppMaterial).toBe(false);
    const page = await course();
    expect(page.school).toMatchObject({ id: 'noun-ng', inAppMaterial: true });
    // Still only the school's own address: nothing is hosted or copied by Knowzone.
    expect(page.course.materialUrl).toBe('https://nou.edu.ng/coursewarecontent/CIT101.pdf');
    expect((await http().get('/schools/noun-ng/programmes/bsc-computer-science').expect(200)).body.school.inAppMaterial).toBe(true);
    const { as } = await signIn({ email: 'reader@schools.example' });
    expect((await as.post('/me/school', { school: 'noun-ng' }).expect(200)).body.school.inAppMaterial).toBe(true);

    // Switched off again, it's back to the browser at once.
    config.COURSEWARE_IN_APP = '';
    expect((await course()).school.inAppMaterial).toBe(false);
  });
});

describe('School files', () => {
  it('accepts official course material links, and refuses ones that aren’t web addresses', () => {
    const course = { code: 'CIT101', title: 'Computers in Society' };
    const school = (extra: object) => SchoolSchema.safeParse({ ...OU, courses: [{ ...course, ...extra }] });
    expect(school({}).success).toBe(true);
    expect(school({ materialUrl: 'https://nou.edu.ng/CIT101.pdf', materialSource: 'NOUN e-Courseware' }).success).toBe(true);
    expect(school({ materialUrl: 'https://www.open.edu/openlearn/x', materialSource: 'OpenLearn (CC BY-NC-SA)' }).success).toBe(true);
    expect(school({ materialUrl: 'CIT101.pdf' }).success).toBe(false);
    expect(school({ materialUrl: 'https://nou.edu.ng/CIT101.pdf', materialSource: '' }).success).toBe(false);
  });
});

describe('My school', () => {
  it('needs an account, saves the school and programme in settings, and clears', async () => {
    await http().get('/me/school').expect(401);
    const { as, sub } = await signIn({ email: 'mine@schools.example' });
    expect((await as.get('/me/school').expect(200)).body).toEqual({ school: null, programme: null, suggestion: null });
    await as.post('/me/school', { school: 'nowhere-xx' }).expect(404);
    await as.post('/me/school', { school: 'noun-ng', programme: 'bsc-astrology' }).expect(404);

    const saved = (await as.post('/me/school', { school: 'noun-ng' }).expect(200)).body;
    expect(saved).toMatchObject({ school: { id: 'noun-ng', short: 'NOUN', programmes: 4 }, programme: null });
    const withProgramme = (await as.post('/me/school', { school: 'noun-ng', programme: 'bsc-computer-science' }).expect(200)).body;
    expect(withProgramme.programme).toEqual({ id: 'bsc-computer-science', name: 'B.Sc. Computer Science', award: 'bachelor' });
    // Choosing the same school again keeps the programme.
    expect((await as.post('/me/school', { school: 'noun-ng' }).expect(200)).body.programme.id).toBe('bsc-computer-science');

    // It lives in the settings, and survives other settings being saved; the profile's school line follows.
    const settings = (await as.post('/me/settings', { appLanguage: 'fr' }).expect(200)).body.settings;
    expect(settings).toMatchObject({ appLanguage: 'fr', school: { id: 'noun-ng', programme: 'bsc-computer-science' } });
    expect((await as.get('/me').expect(200)).body.user.school).toBe('National Open University of Nigeria');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: sub } })).settings).toMatchObject({ school: { id: 'noun-ng' } });

    // Another school drops the old programme.
    expect((await as.post('/me/school', { school: 'ou-gb' }).expect(200)).body).toMatchObject({ school: { id: 'ou-gb' }, programme: null });
    expect((await as.delete('/me/school').expect(200)).body).toMatchObject({ school: null, programme: null });
    expect((await as.get('/me/settings').expect(200)).body.settings.school).toBeNull();
  });

  it('suggests the school typed in onboarding', async () => {
    const { as, sub } = await signIn({ email: 'typed@schools.example' });
    await prisma.user.update({ where: { id: sub }, data: { personalization: { learnerType: 'university', institution: ' noun ' } } });
    expect((await as.get('/me/school').expect(200)).body).toMatchObject({ school: null, suggestion: { id: 'noun-ng' } });
    await prisma.user.update({ where: { id: sub }, data: { personalization: { institution: 'Some Other College' } } });
    expect((await as.get('/me/school').expect(200)).body.suggestion).toBeNull();
  });
});

describe('Uploads by students and lecturers', () => {
  it('tells real files from renamed ones', () => {
    expect(fileType(makePdf(['Hello']), 'notes.pdf')).toBe('application/pdf');
    expect(fileType(JPEG, 'page.jpg')).toBe('image/jpeg');
    expect(fileType(Buffer.from('MZ this is a program'), 'notes.pdf')).toBeNull();
    expect(fileType(Buffer.from('<html><script>alert(1)</script></html>'), 'notes.pdf')).toBeNull();
    // A zip isn't a Word file just because it's named one.
    expect(fileType(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]), 'notes.docx')).toBeNull();
    expect(fileType(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('word/document.xml')]), 'notes.docx')).toContain('wordprocessingml');
  });

  it('takes a file with a title, a type and the rights box ticked, from signed-in people only', async () => {
    const pdf = notesPdf(['CIT101 week one', 'What a computer is']);
    await share(null, 'CIT101', pdf, 'week1.pdf').expect(401);
    const amara = await signIn({ email: 'amara@schools.example' });

    // The rights box is required, and so are a title and a type.
    expect((await share(amara.token, 'CIT101', pdf, 'week1.pdf', { rights: undefined }).expect(400)).body.error).toMatch(/permission to share/);
    expect((await share(amara.token, 'CIT101', pdf, 'week1.pdf', { rights: 'false' }).expect(400)).body.error).toMatch(/permission to share/);
    await share(amara.token, 'CIT101', pdf, 'week1.pdf', { title: 'x' }).expect(400);
    await share(amara.token, 'CIT101', pdf, 'week1.pdf', { kind: 'film' }).expect(400);
    // Only real PDFs, pictures and documents; only for course codes the school has.
    expect((await share(amara.token, 'CIT101', Buffer.from('MZ program'), 'week1.pdf').expect(415)).body.reason).toBe('unsupported-file');
    await share(amara.token, 'XYZ999', pdf, 'week1.pdf').expect(404);
    expect(await prisma.schoolUpload.count()).toBe(0);

    const made = (await share(amara.token, 'cit101', pdf, 'week1.pdf').expect(201)).body.upload;
    expect(made).toMatchObject({ title: 'Week 1 lecture notes', kind: 'notes', fileName: 'week1.pdf', mimeType: 'application/pdf', size: pdf.length, status: 'live', mine: true, by: 'Amara O.', lecturer: false });
    const row = await prisma.schoolUpload.findUniqueOrThrow({ where: { id: made.id } });
    expect(row).toMatchObject({ schoolId: 'noun-ng', courseCode: 'CIT101', userId: amara.sub });
    expect(row.rightsAt).toBeInstanceOf(Date);

    // The same file twice is refused; another file is fine.
    expect((await share(amara.token, 'CIT101', pdf, 'again.pdf').expect(409)).body.reason).toBe('exists');
    await share(amara.token, 'CIT101', JPEG, 'page.jpg', { title: '2024 past questions', kind: 'past-questions' }).expect(201);

    // Everyone sees it, signed in or not, newest first; the file opens from its link.
    const seen = await uploadsOf();
    expect(seen.map((u) => u.title)).toEqual(['2024 past questions', 'Week 1 lecture notes']);
    expect(seen[1]).toMatchObject({ mine: false, reported: false });
    const file = await http().get(new URL(seen[1]!.url!).pathname).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['content-disposition']).toContain('inline');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(file.body as Buffer, pdf)).toBe(0);
    await http().get('/schools/uploads/files/not-a-token').expect(404);
    await http().get('/schools/noun-ng/courses/XYZ999/uploads').expect(404);

    // Only the person who shared it can take it back.
    const bola = await signIn({ email: 'bola@schools.example' });
    await bola.as.delete(`/schools/uploads/${made.id}`).expect(404);
    await amara.as.delete(`/schools/uploads/${made.id}`).expect(200);
    expect((await uploadsOf()).map((u) => u.title)).toEqual(['2024 past questions']);
  });

  it('limits how much one person shares in a day, and respects a sharing restriction', async () => {
    const { token, sub } = await signIn({ email: 'busy@schools.example' });
    await prisma.schoolUpload.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        token: `tok-${i}`,
        schoolId: 'noun-ng',
        courseCode: 'CIT102',
        userId: sub,
        title: `File ${i}`,
        kind: 'notes',
        fileName: 'f.pdf',
        mimeType: 'application/pdf',
        size: 1,
        sha256: `hash-${i}`,
        data: new Uint8Array([1]),
        rightsAt: new Date(),
      })),
    });
    expect((await share(token, 'CIT101', makePdf(['One more']), 'more.pdf').expect(429)).body.reason).toBe('rate-limited');

    const limited = await signIn({ email: 'limited@schools.example' });
    await prisma.user.update({ where: { id: limited.sub }, data: { restriction: { kind: 'restricted', reason: 'Spam', at: Date.now(), limits: ['sharing'] } } });
    expect((await share(limited.token, 'CIT101', makePdf(['Hi']), 'hi.pdf').expect(403)).body.reason).toBe('restricted');
  });

  it('holds what the automatic check flags until staff have looked', async () => {
    const amara = await signIn({ email: 'amara@schools.example' });
    // The safety check reads the title and the opening text.
    const unsafeTitle = (await share(amara.token, 'CIT101', makePdf(['Fine text']), 'a.pdf', { title: 'Nasty things' }).expect(201)).body.upload;
    expect(unsafeTitle).toMatchObject({ status: 'held', heldFor: 'safety' });
    const unsafeText = (await share(amara.token, 'CIT101', makePdf(['Something nasty inside']), 'b.pdf').expect(201)).body.upload;
    expect(unsafeText).toMatchObject({ status: 'held', heldFor: 'safety' });
    // A publisher's notice at the front looks like a copied textbook.
    const textbook = (await share(amara.token, 'CIT101', makePdf(['Computing for All', 'All rights reserved. No part of this publication may be reproduced.']), 'c.pdf').expect(201)).body.upload;
    expect(textbook).toMatchObject({ status: 'held', heldFor: 'copyright' });

    // Others don't see held uploads; the person who shared them does, marked as waiting.
    expect(await uploadsOf()).toEqual([]);
    const mine = await uploadsOf(amara.as);
    expect(mine.map((u) => u.status)).toEqual(['held', 'held', 'held']);

    // They're in the staff queue, and counted on the dashboard.
    const boss = await signIn({ email: ADMIN });
    await amara.as.get('/admin/school-uploads').expect(403);
    expect((await boss.as.get('/admin/overview').expect(200)).body.queues.schoolUploads).toBe(3);
    const queue = (await boss.as.get('/admin/school-uploads').expect(200)).body;
    expect(queue.total).toBe(3);
    expect(queue.items[0]).toMatchObject({ schoolName: 'NOUN', courseCode: 'CIT101', status: 'held', user: { email: 'amara@schools.example' } });
    expect(queue.items[0].url).toContain('/schools/uploads/files/');
    expect(queue.items[0].token).toBeUndefined();

    // Staff approve one and remove another.
    await boss.as.post(`/admin/school-uploads/${textbook.id}`, { action: 'remove' }).expect(400);
    await boss.as.post(`/admin/school-uploads/${textbook.id}`, { action: 'remove', reason: 'A published textbook' }).expect(200);
    await boss.as.post(`/admin/school-uploads/${unsafeTitle.id}`, { action: 'approve' }).expect(200);
    expect((await uploadsOf()).map((u) => u.id)).toEqual([unsafeTitle.id]);
    // The removed file is gone for good, and can't be approved back.
    const gone = await prisma.schoolUpload.findUniqueOrThrow({ where: { id: textbook.id } });
    expect(gone).toMatchObject({ status: 'removed', removedBy: ADMIN, removedReason: 'A published textbook' });
    expect(gone.data).toHaveLength(0);
    await http().get(`/schools/uploads/files/${gone.token}`).expect(404);
    await boss.as.post(`/admin/school-uploads/${textbook.id}`, { action: 'approve' }).expect(409);
    await boss.as.post('/admin/school-uploads/nothing', { action: 'approve' }).expect(404);
    expect((await uploadsOf(amara.as)).find((u) => u.id === textbook.id)).toMatchObject({ status: 'removed', url: null });
    // Sharing the removed file again doesn't put it back up.
    const again = (await share(amara.token, 'CIT102', makePdf(['Computing for All', 'All rights reserved. No part of this publication may be reproduced.']), 'c2.pdf').expect(201)).body.upload;
    expect(again.status).toBe('held');
    expect((await boss.as.get('/admin/school-uploads?status=removed').expect(200)).body.total).toBe(1);
    const log = await prisma.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
    expect(log.map((a) => a.action)).toEqual(['removed school upload', 'approved school upload']);
  });

  it('lets anyone signed in report an upload: it joins the staff queue, and several reports take it down', async () => {
    const amara = await signIn({ email: 'amara@schools.example' });
    const upload = (await share(amara.token, 'CIT101', notesPdf(['My own notes']), 'mine.pdf').expect(201)).body.upload;
    const report = (who: Awaited<ReturnType<typeof signIn>>, body: object = { reason: 'copyright', details: 'From a textbook' }) =>
      who.as.post(`/schools/uploads/${upload.id}/report`, body);

    await http().post(`/schools/uploads/${upload.id}/report`).send({ reason: 'spam' }).expect(401);
    await report(amara).expect(400);
    const bola = await signIn({ email: 'bola@schools.example' });
    await report(bola, { reason: 'because' }).expect(400);
    await report(bola).expect(200);
    // Reporting again changes the report rather than counting twice.
    await report(bola, { reason: 'wrong-course' }).expect(200);
    expect(await prisma.schoolUploadReport.count()).toBe(1);
    expect((await uploadsOf(bola.as))[0]).toMatchObject({ reported: true, status: 'live' });

    // One report: still up, and already waiting for staff.
    const boss = await signIn({ email: ADMIN });
    const queue = (await boss.as.get('/admin/school-uploads').expect(200)).body;
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0]).toMatchObject({ id: upload.id, status: 'live', reports: 1 });
    expect(queue.items[0].reportList).toEqual([expect.objectContaining({ reason: 'wrong-course', by: 'bola@schools.example' })]);

    // Three people: taken down until staff decide.
    await report(await signIn({ email: 'chidi@schools.example' })).expect(200);
    expect(await uploadsOf()).toHaveLength(1);
    await report(await signIn({ email: 'dayo@schools.example' }), { reason: 'spam' }).expect(200);
    expect(await uploadsOf()).toEqual([]);
    expect(await prisma.schoolUpload.findUniqueOrThrow({ where: { id: upload.id } })).toMatchObject({ status: 'held', heldFor: 'reports', reports: 3 });

    // Staff find it fine: it's back, and its reports are closed.
    await boss.as.post(`/admin/school-uploads/${upload.id}`, { action: 'approve' }).expect(200);
    expect((await uploadsOf())[0]).toMatchObject({ id: upload.id, status: 'live' });
    expect(await prisma.schoolUploadReport.count()).toBe(0);
    expect((await boss.as.get('/admin/school-uploads').expect(200)).body.total).toBe(0);

    // An account that's deleted takes its uploads with it.
    await prisma.user.delete({ where: { id: amara.sub } });
    expect(await prisma.schoolUpload.count()).toBe(0);
  });

  it('looks at pictures before they go live', async () => {
    const amara = await signIn({ email: 'amara@schools.example' });
    moderation.inputs.length = 0;
    const fine = (await share(amara.token, 'CIT101', JPEG, 'page.jpg', { title: 'Past questions 2024' }).expect(201)).body.upload;
    expect(fine.status).toBe('live');
    // The picture itself went to the safety check, with its title.
    expect(moderation.inputs).toEqual([
      [
        { type: 'text', text: 'Past questions 2024' },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${JPEG.toString('base64')}` } },
      ],
    ]);
    const bad = (await share(amara.token, 'CIT101', BAD_JPEG, 'bad.jpg', { title: 'Lecture slide' }).expect(201)).body.upload;
    expect(bad).toMatchObject({ status: 'held', heldFor: 'safety' });
    const badTitle = (await share(amara.token, 'CIT101', Buffer.concat([JPEG, Buffer.from([1])]), 't.jpg', { title: 'Nasty picture' }).expect(201)).body.upload;
    expect(badTitle).toMatchObject({ status: 'held', heldFor: 'safety' });
    expect((await uploadsOf()).map((u) => u.id)).toEqual([fine.id]);
  });

  it('holds for staff what the check can’t read, and everything while the check is down', async () => {
    const amara = await signIn({ email: 'amara@schools.example' });
    const held = { status: 'held', heldFor: 'unchecked' };
    // A scanned PDF (no text), an old Word file, PowerPoints old and new: nothing reads them.
    expect((await share(amara.token, 'CIT101', makePdf([]), 'scan.pdf').expect(201)).body.upload).toMatchObject(held);
    expect((await share(amara.token, 'CIT101', makePdf(['p. 1']), 'almost-empty.pdf').expect(201)).body.upload).toMatchObject(held);
    const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 1, 2, 3]);
    expect((await share(amara.token, 'CIT101', ole, 'old.doc').expect(201)).body.upload).toMatchObject(held);
    expect((await share(amara.token, 'CIT101', Buffer.concat([ole, Buffer.from([9])]), 'slides.ppt').expect(201)).body.upload).toMatchObject(held);
    const pptx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('ppt/slides/slide1.xml')]);
    expect((await share(amara.token, 'CIT101', pptx, 'slides.pptx').expect(201)).body.upload).toMatchObject(held);
    // A Word file that isn't a readable zip (or is a zip bomb) is never unpacked: held, unread.
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('word/document.xml')]);
    expect((await share(amara.token, 'CIT101', docx, 'notes.docx').expect(201)).body.upload).toMatchObject(held);

    // The safety check is down: a file that would have passed waits for staff instead of going live.
    moderation.down = true;
    onTestFinished(() => void (moderation.down = false));
    expect((await share(amara.token, 'CIT101', notesPdf(['Good notes']), 'good.pdf').expect(201)).body.upload).toMatchObject(held);
    expect((await share(amara.token, 'CIT101', JPEG, 'page.jpg').expect(201)).body.upload).toMatchObject(held);
    moderation.down = false;

    expect(await uploadsOf()).toEqual([]);
    const boss = await signIn({ email: ADMIN });
    expect((await boss.as.get('/admin/school-uploads').expect(200)).body.total).toBe(8);
  });

  it('opens a held file only for the person who shared it and for staff', async () => {
    const amara = await signIn({ email: 'amara@schools.example' });
    const bola = await signIn({ email: 'bola@schools.example' });
    const boss = await signIn({ email: ADMIN });
    const pdf = notesPdf(['Something nasty inside']);
    const made = (await share(amara.token, 'CIT101', pdf, 'held.pdf').expect(201)).body.upload;
    expect(made).toMatchObject({ status: 'held', heldFor: 'safety' });
    const row = await prisma.schoolUpload.findUniqueOrThrow({ where: { id: made.id } });
    const bare = `http://x/schools/uploads/files/${row.token}`;

    // The link by itself opens nothing: not signed out, not for another learner.
    await fetchFile(bare).expect(404);
    await fetchFile(bare, bola.token).expect(404);
    // Nobody else is even given a link; the uploader's own carries a signature that opens it in a browser tab.
    expect(await uploadsOf(bola.as)).toEqual([]);
    expect(made.url).toMatch(/\?e=\d+&k=[\w-]+$/);
    const mine = (await uploadsOf(amara.as))[0]!;
    const opened = await fetchFile(mine.url!).expect(200);
    expect(opened.headers['content-type']).toBe('application/pdf');
    expect(opened.headers['cache-control']).toBe('private, no-store');
    // Their sign-in opens it too, and so does a staff member's.
    await fetchFile(bare, amara.token).expect(200);
    await fetchFile(bare, boss.token).expect(200);
    // Staff get a signed link in the queue.
    const queue = (await boss.as.get('/admin/school-uploads').expect(200)).body;
    await fetchFile(queue.items[0].url).expect(200);

    // A signature is for one file and one hour: changed, borrowed or expired, it opens nothing.
    const { e, k } = Object.fromEntries(new URL(mine.url!).searchParams) as { e: string; k: string };
    await fetchFile(`${bare}?e=${e}&k=${k.slice(0, -2)}xx`).expect(404);
    await fetchFile(`${bare}?e=${Number(e) + 1}&k=${k}`).expect(404);
    const other = (await share(amara.token, 'CIT101', notesPdf(['Another nasty file']), 'held2.pdf').expect(201)).body.upload;
    const otherRow = await prisma.schoolUpload.findUniqueOrThrow({ where: { id: other.id } });
    await fetchFile(`http://x/schools/uploads/files/${otherRow.token}?e=${e}&k=${k}`).expect(404);
    const now = Date.now();
    const old = new URLSearchParams(heldAccess(row.token, now - 2 * 3_600_000));
    expect(validHeldAccess(row.token, old.get('e'), old.get('k'), now)).toBe(false);
    const fresh = new URLSearchParams(heldAccess(row.token, now));
    expect(validHeldAccess(row.token, fresh.get('e'), fresh.get('k'), now)).toBe(true);
    expect(validHeldAccess(row.token, String(now + 10 * 3_600_000), fresh.get('k'), now)).toBe(false);
    expect(validHeldAccess(row.token, fresh.get('e'), undefined, now)).toBe(false);

    // Approved: it's an ordinary link again, for everyone.
    await boss.as.post(`/admin/school-uploads/${made.id}`, { action: 'approve' }).expect(200);
    const live = (await uploadsOf()).find((u) => u.id === made.id)!;
    expect(live.url).not.toContain('?');
    await fetchFile(live.url!).expect(200);
  });
});
