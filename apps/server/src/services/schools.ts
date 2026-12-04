import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import { config } from '../config.js';
import { allCourseBooks, visibleBooks } from './books.js';
import type { LanguageId } from './personalization.js';
import { fold } from './search-all.js';
import { allVideoTopics } from './subject-videos.js';

/**
 * Schools and their course codes: a student finds their school, their programme and each course code,
 * and gets study material for it. The lists live in data/schools/<id>.json (one file per school, written
 * by scripts/schools-*.ts from the school's public catalogue) and Knowzone's own notes per course code in
 * data/school-notes/<id>/<CODE>.json. The app works with however many schools are there, including none.
 * School names, codes and titles are shown as the school writes them, in every language.
 */
export const AWARDS = [
  'certificate',
  'diploma',
  'foundation',
  'bachelor',
  'postgraduate-diploma',
  'master',
  'doctorate',
] as const;
export type Award = (typeof AWARDS)[number];
/** The order awards are listed in on a school's page: what most students are on first. */
const AWARD_ORDER: Award[] = [
  'bachelor',
  'master',
  'postgraduate-diploma',
  'doctorate',
  'diploma',
  'certificate',
  'foundation',
];

export const SchoolId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60);
/** A course code as stored: no spaces, upper case ("CIT101"). Some schools use dots, dashes or slashes. */
const Code = z.string().regex(/^[A-Z0-9][A-Z0-9.&_/-]{1,23}$/);
/** What a student types ("cit 101") as the stored code. */
export const normaliseCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

const Course = z.object({
  code: Code,
  title: z.string().min(1),
  credits: z.number().positive().optional(),
  level: z.number().int().positive().optional(),
  semester: z.number().int().positive().optional(),
  url: z.string().url().optional(),
  /**
   * The official course material on the school's own site (a PDF or page), and what to call it
   * ("NOUN e-Courseware"). The app only links to it: these are licensed, so they're never copied or framed.
   */
  materialUrl: z.string().url().optional(),
  materialSource: z.string().min(1).optional(),
  outline: z.array(z.string().min(1)).optional(),
});
const Programme = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1),
  award: z.enum(AWARDS),
  faculty: z.string().optional(),
  url: z.string().url().optional(),
  courses: z.array(Code),
  /** The same courses by year of study and semester, where the school publishes a study plan. */
  terms: z
    .array(z.object({ year: z.number().int().positive().optional(), semester: z.number().int().positive().optional(), courses: z.array(Code) }))
    .optional(),
});
const School = z.object({
  id: SchoolId,
  name: z.string().min(1),
  short: z.string().min(1),
  country: z.string().min(1),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  website: z.string().url().optional(),
  catalogueUrl: z.string().url().optional(),
  updated: z.string().optional(),
  source: z.string().optional(),
  programmes: z.array(Programme),
  courses: z.array(Course),
});
export type School = z.infer<typeof School>;
export type SchoolCourse = z.infer<typeof Course>;
/** What every file in data/schools must fit: for the scripts that write them and the tests. */
export const SchoolSchema = School;

const Notes = z.object({
  code: Code,
  school: SchoolId,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** The first notes' short topics. A study guide has `topics` instead; one of the two is always there. */
  keyTopics: z.array(z.object({ title: z.string().min(1), notes: z.string().min(1) })).default([]),
  /** A study guide's topics: a full explanation, a worked example where the subject suits one, key terms. */
  topics: z
    .array(
      z.object({
        title: z.string().min(1),
        explanation: z.string().min(1),
        workedExample: z.string().min(1).optional(),
        keyTerms: z.array(z.object({ term: z.string().min(1), definition: z.string().min(1) })).default([]),
      }),
    )
    .default([]),
  /** Short-answer questions with a model answer. */
  written: z.array(z.object({ q: z.string().min(1), modelAnswer: z.string().min(1), why: z.string().default('') })).default([]),
  examTips: z.array(z.string().min(1)).default([]),
  /** Free things to read or watch that fit the course, chosen when the guide was written. */
  readings: z
    .array(
      z.object({
        title: z.string().min(1),
        url: z.string().url(),
        kind: z.enum(['chapter', 'book', 'video']),
        by: z.string().optional(),
        licence: z.string().optional(),
      }),
    )
    .default([]),
  /** The openly licensed sources the guide drew on, each with its licence. */
  sources: z.array(z.object({ title: z.string().min(1), url: z.string().url(), licence: z.string().min(1) })).default([]),
  /** The licence the guide itself carries when a source asks for the same (CC BY-SA). */
  licence: z.string().optional(),
  practice: z
    .array(
      z.object({
        q: z.string().min(1),
        options: z.array(z.string().min(1)).min(2),
        answer: z.number().int().min(0),
        why: z.string().default(''),
      }),
    )
    .default([]),
  generated: z.string().optional(),
  model: z.string().optional(),
  /** True once a second model has checked the notes; the app says which it is. */
  checked: z.boolean().default(false),
  /**
   * What the notes were written from: the official outline and an openly licensed textbook, one of the
   * two, or (where there is neither) the course title alone, which the app calls "Basic notes".
   */
  basis: z.enum(['outline+open', 'outline', 'open', 'title']).optional(),
}).refine((n) => n.keyTopics.length > 0 || n.topics.length > 0, 'no topics');
export type SchoolNotes = z.infer<typeof Notes>;
export const SchoolNotesSchema = Notes;

// ─── Reading the files ────────────────────────────────────────────────────────

function folder(name: 'schools' | 'school-notes') {
  // Works from src/ (tsx, tests) and dist/src/ (built server), whatever the working folder.
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const f = join(dir, 'data', name);
    if (existsSync(f)) return f;
    dir = dirname(dir);
  }
  return null;
}

/** Schools are added while the server runs, so the folder is looked at again after this long. */
const RESCAN_MS = 60_000;
type Loaded = { school: School; mtime: number; open: boolean; byCode: Map<string, SchoolCourse> };
let schools = new Map<string, Loaded>();
let scannedAt = 0;
let fixed = false;

const index = (school: School, open: boolean, mtime = 0): Loaded => ({
  school,
  mtime,
  open,
  byCode: new Map(school.courses.map((c) => [c.code, c])),
});

/**
 * Every school file that reads cleanly. A file that's half-written or malformed is left out (and logged)
 * rather than stopping the server: one school's mistake shouldn't hide the others.
 */
function all(): Map<string, Loaded> {
  if (fixed || Date.now() - scannedAt < RESCAN_MS) return schools;
  scannedAt = Date.now();
  const dir = folder('schools');
  if (!dir) return (schools = new Map());
  // index.json says which schools are open universities; everything else comes from each school's file.
  let open = new Set<string>();
  try {
    const list = z
      .array(z.object({ id: z.string(), open: z.boolean().optional() }))
      .parse(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')));
    open = new Set(list.filter((s) => s.open).map((s) => s.id));
  } catch {
    // No index yet (or it's being written): the schools still list.
  }
  const next = new Map<string, Loaded>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.json') || file === 'index.json') continue;
    const path = join(dir, file);
    try {
      const mtime = statSync(path).mtimeMs;
      const known = schools.get(file.slice(0, -5));
      if (known && known.mtime === mtime) {
        next.set(known.school.id, { ...known, open: open.has(known.school.id) });
        continue;
      }
      const school = School.parse(JSON.parse(readFileSync(path, 'utf8')));
      if (`${school.id}.json` !== file) throw new Error(`id "${school.id}" doesn't match the file name`);
      next.set(school.id, index(school, open.has(school.id), mtime));
    } catch (e) {
      console.error(`School file ${file} was skipped:`, e instanceof Error ? e.message.slice(0, 300) : e);
    }
  }
  return (schools = next);
}

const noteCache = new Map<string, { mtime: number; notes: SchoolNotes | null }>();
let fixedNotes: Map<string, SchoolNotes> | null = null;

/** Knowzone's notes for a course code, or null when there are none yet (or the file doesn't read). */
export function notesFor(schoolId: string, code: string): SchoolNotes | null {
  const key = `${schoolId}/${code}`;
  if (fixedNotes) return fixedNotes.get(key) ?? null;
  const dir = folder('school-notes');
  // File names keep letters, digits, dots, ampersands and dashes; anything else in a code is an underscore.
  const path = dir && join(dir, schoolId, `${code.replace(/[^A-Z0-9.&-]/g, '_')}.json`);
  if (!path || !existsSync(path)) return null;
  try {
    const mtime = statSync(path).mtimeMs;
    const known = noteCache.get(key);
    if (known?.mtime === mtime) return known.notes;
    const parsed = Notes.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    const notes = parsed.success && parsed.data.practice.every((p) => p.answer < p.options.length) ? parsed.data : null;
    if (!notes) console.error(`School notes ${key} were skipped: they don't fit the agreed shape`);
    noteCache.set(key, { mtime, notes });
    return notes;
  } catch {
    return null;
  }
}

/**
 * The notes as the app reads them. The fields the first app versions read (keyTopics and multiple-choice
 * practice) are always there: for a study guide each topic's explanation and worked example are joined
 * into the old notes text. `already` are addresses the page lists elsewhere (matched books and videos),
 * so the guide's readings don't repeat them.
 */
export function notesView(notes: SchoolNotes, already: string[] = []) {
  const guide = notes.topics.length > 0;
  const shown = new Set(already);
  return {
    format: guide ? ('guide' as const) : ('notes' as const),
    summary: notes.summary,
    keyTopics: guide
      ? notes.topics.map((t) => ({
          title: t.title,
          notes: t.workedExample ? `${t.explanation}

**Worked example**

${t.workedExample}` : t.explanation,
        }))
      : notes.keyTopics,
    topics: notes.topics.map((t) => ({ ...t, workedExample: t.workedExample ?? null })),
    practice: notes.practice,
    written: notes.written,
    examTips: notes.examTips,
    readings: notes.readings.filter((r) => !shown.has(r.url)),
    sources: notes.sources,
    licence: notes.licence ?? null,
    generated: notes.generated ?? null,
    checked: notes.checked,
    // "title": written from the course title alone, which the app says under the notes' label.
    basis: notes.basis ?? 'outline',
    // The notes are in English for now; the app says so to readers of other languages.
    language: 'en',
  };
}

/** Tests can put schools and notes in without the files. `null` goes back to the files. */
export function useSchools(list: (School & { open?: boolean })[] | null, notes: SchoolNotes[] = []) {
  fixed = !!list;
  scannedAt = 0;
  noteCache.clear();
  schools = new Map((list ?? []).map(({ open, ...s }) => [s.id, index(School.parse(s), !!open)]));
  fixedNotes = list ? new Map(notes.map((n) => [`${n.school}/${n.code}`, Notes.parse(n)])) : null;
}

// ─── What the app reads ───────────────────────────────────────────────────────

/**
 * Whether a school's official course material may be shown inside the app (COURSEWARE_IN_APP). Off unless
 * the school is named there: without a written agreement the app only links to the school's own site.
 * Either way the material is loaded from the school's address and never copied, stored or given to the AI.
 */
export const inAppMaterial = (schoolId: string) =>
  config.COURSEWARE_IN_APP.split(',')
    .map((id) => id.trim().toLowerCase())
    .includes(schoolId);

const card = ({ school: s, open }: Loaded) => ({
  id: s.id,
  name: s.name,
  short: s.short,
  country: s.country,
  countryCode: s.countryCode,
  open,
  programmes: s.programmes.length,
  courses: s.courses.length,
  inAppMaterial: inAppMaterial(s.id),
});
export type SchoolCard = ReturnType<typeof card>;

const words = (q: string) => fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** A school's card, for "my school". */
export const schoolCard = (id: string): SchoolCard | null => {
  const s = all().get(id);
  return s ? card(s) : null;
};

/** The school whose name (or short name) is exactly this, as typed in onboarding. */
export function schoolNamed(name: string): SchoolCard | null {
  const typed = fold(name).trim();
  if (typed.length < 2) return null;
  const found = [...all().values()].find((s) => fold(s.school.name) === typed || fold(s.school.short) === typed);
  return found ? card(found) : null;
}

/**
 * Schools by name and country: every word must be in the name, short name or country. Names that start
 * with the search come first, then by name. `countries` is every country with a school, for the filter.
 */
export function findSchools(q: string, countryCode?: string, limit = 50) {
  const list = [...all().values()];
  const typed = words(q);
  const first = fold(q).trim();
  const found = list
    .filter((s) => !countryCode || s.school.countryCode === countryCode)
    .filter((s) => {
      const hay = fold(`${s.school.name} ${s.school.short} ${s.school.country}`);
      return typed.every((w) => hay.includes(w));
    })
    .map((s) => ({
      s,
      rank:
        first && (fold(s.school.short) === first || fold(s.school.name) === first)
          ? 0
          : first && (fold(s.school.short).startsWith(first) || fold(s.school.name).startsWith(first))
            ? 1
            : 2,
    }))
    // Schools whose course list is in come first; the others are listed as "coming soon".
    .sort(
      (a, b) =>
        Number(b.s.school.courses.length > 0) - Number(a.s.school.courses.length > 0) ||
        a.rank - b.rank ||
        a.s.school.name.localeCompare(b.s.school.name),
    );
  const countries = [...new Map(list.map((s) => [s.school.countryCode, s.school.country])).entries()]
    .map(([code, name]) => ({ code, name, schools: list.filter((s) => s.school.countryCode === code).length }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { schools: found.slice(0, limit).map(({ s }) => card(s)), total: found.length, countries };
}

const courseRow = (c: SchoolCourse) => ({
  code: c.code,
  title: c.title,
  ...(c.credits !== undefined && { credits: c.credits }),
  ...(c.level !== undefined && { level: c.level }),
  ...(c.semester !== undefined && { semester: c.semester }),
});

/** A school's page: its programmes by award, bachelor's first. */
export function schoolPage(id: string) {
  const found = all().get(id);
  if (!found) return null;
  const s = found.school;
  const groups = AWARD_ORDER.map((award) => ({
    award,
    programmes: s.programmes
      .filter((p) => p.award === award)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, name: p.name, faculty: p.faculty ?? null, courses: p.courses.length })),
  })).filter((g) => g.programmes.length);
  return {
    school: {
      ...card(found),
      website: s.website ?? null,
      catalogueUrl: s.catalogueUrl ?? null,
      updated: s.updated ?? null,
      source: s.source ?? null,
    },
    awards: groups,
  };
}

/** Courses in one school by code or title. A typed code ("cit 101") finds its course first. */
export function findCourses(id: string, q: string, limit = 40) {
  const found = all().get(id);
  if (!found) return null;
  const typed = words(q);
  if (!typed.length) return { courses: [], total: 0 };
  const code = normaliseCode(q);
  const hits = found.school.courses
    .filter((c) => {
      if (c.code.includes(code)) return true;
      const hay = fold(`${c.code} ${c.title}`);
      return typed.every((w) => hay.includes(w));
    })
    .map((c) => ({ c, rank: c.code === code ? 0 : c.code.startsWith(code) ? 1 : c.code.includes(code) ? 2 : 3 }))
    .sort((a, b) => a.rank - b.rank || a.c.code.localeCompare(b.c.code));
  return { courses: hits.slice(0, limit).map(({ c }) => courseRow(c)), total: hits.length };
}

/** A programme's course codes, with title and credits where the school lists them. */
export function programmePage(id: string, programmeId: string) {
  const found = all().get(id);
  const p = found?.school.programmes.find((x) => x.id === programmeId);
  if (!found || !p) return null;
  return {
    school: card(found),
    programme: { id: p.id, name: p.name, award: p.award, faculty: p.faculty ?? null, url: p.url ?? null },
    // A code the programme names that isn't in the school's course list still shows, by its code alone.
    courses: [...new Set(p.courses)].map((code) => {
      const c = found.byCode.get(code);
      return c ? courseRow(c) : { code, title: '' };
    }),
    // Where the school sets out a study plan: which codes fall in which year and semester.
    terms: p.terms ?? [],
  };
}

/** One course code: what the school says about it, and the programmes it's part of. */
export function courseOf(id: string, code: string) {
  const found = all().get(id);
  const c = found?.byCode.get(normaliseCode(code));
  if (!found || !c) return null;
  return {
    school: card(found),
    course: {
      ...courseRow(c),
      url: c.url ?? null,
      materialUrl: c.materialUrl ?? null,
      materialSource: c.materialSource ?? null,
      outline: c.outline ?? [],
    },
    programmes: found.school.programmes
      .filter((p) => p.courses.includes(c.code))
      .map((p) => ({ id: p.id, name: p.name, award: p.award })),
  };
}

/** Whether a school has this course code (uploads are only taken for real ones). */
export const hasCourse = (id: string, code: string) => !!all().get(id)?.byCode.has(code);

/**
 * Schools and course codes for the app's main search. A search that looks like a course code ("CIT101",
 * "cit 101") finds that code in every school; otherwise course titles are matched in full.
 */
export function searchSchools(q: string) {
  const typed = words(q);
  if (!typed.length || typed.join('').length < 2) return { schools: [], courses: [] };
  const code = normaliseCode(q);
  const codeLike = /^[A-Z]{2,5}\d{2,4}[A-Z]?$/.test(code);
  const courses: { school: string; schoolName: string; code: string; title: string }[] = [];
  for (const s of all().values()) {
    for (const c of s.school.courses) {
      if (courses.length >= 12) break;
      const hit = codeLike ? c.code === code : c.code === code || typed.every((w) => fold(c.title).includes(w));
      if (hit) courses.push({ school: s.school.id, schoolName: s.school.short, code: c.code, title: c.title });
    }
  }
  return { schools: findSchools(q, undefined, 6).schools, courses };
}

// ─── Free textbooks and videos for a course code ──────────────────────────────

/** Words that say nothing about what a course covers. */
const STOP = new Set(
  (
    'a an and the of in on to for with from by at as or its into is are be this that these those their it ' +
    'introduction introductory intro principle fundamental foundation basic element general advanced topic study ' +
    'course i ii iii iv v vi 1 2 3 4 part theory practice practical application applied use using selected special ' +
    'concept overview aspect issue method approach perspective level first second year semester student university ' +
    'seminar project textbook book edition open volume vol guide handbook how what why key main'
  ).split(' '),
);

/** A word's stem, enough to match "computers" with "computing" and "economies" with "economics". */
function stem(word: string) {
  let w = word;
  if (w.length > 5 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && w.endsWith('es') && !w.endsWith('ses')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is'))
    w = w.slice(0, -1);
  if (w.length > 6 && w.endsWith('ing')) w = w.slice(0, -3);
  if (w.length > 7 && (w.endsWith('ical') || w.endsWith('ally'))) w = w.slice(0, -2);
  if (w.length > 5 && w.endsWith('e')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('y')) w = w.slice(0, -1);
  if (w.length > 6 && w.endsWith('ic')) w = w.slice(0, -2);
  return w;
}

/** The telling words of a text, stemmed, once each. */
export function topicWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of fold(text).split(/[^\p{L}\p{N}]+/u)) {
    if (w.length < 3 && !/^\d+$/.test(w)) continue;
    const s = stem(w);
    if (!STOP.has(w) && !STOP.has(s) && !/^\d+$/.test(s)) out.add(s);
  }
  return out;
}

/** How close a match must be (0 to 1) to be shown. Set by trying real course titles against the libraries. */
const GOOD_MATCH = 0.73;
/** A one-word course title ("Psychology") is little to go on, so the match must be closer. */
const ONE_WORD_MATCH = 0.8;
/** At least this much of the course title's weight must be in the thing's own title. */
const TITLE_SHARE = 0.6;
/** More when only one part of its title is counted ("Marketing research: design and analysis"). */
const PART_SHARE = 0.8;
const MAX_BOOKS = 4;
const MAX_VIDEOS = 6;

/** Something a course can be matched to: its title, and other words that describe it. */
type Candidate<T> = { item: T; title: string; more: string };

/**
 * Scores things against a course by the words they share, both ways, with rare words counting for more:
 *  - how much of the course title is in the thing's title (words only in its description count half);
 *  - how much of the thing's title is about this course (its words found in the course title or outline).
 * A book on "Media, Society, Culture and You" shares a word with "Computers in Society" but is mostly
 * about something else, so it isn't shown; "Principles of Microeconomics 3e" is all about ECO121's title.
 * A title with a subtitle ("Operating Systems: Three Easy Pieces") is also tried as each part alone.
 */
export function scoreMatches<T>(course: { title: string; outline: string[] }, candidates: Candidate<T>[]) {
  const title = topicWords(course.title);
  if (!title.size || !candidates.length) return [];
  const known = new Set([...title, ...topicWords(course.outline.join(' '))]);
  const read = candidates.map((c) => {
    const all = topicWords(`${c.title} ${c.more}`);
    const parts = c.title.split(/:|\s[-–—]\s|\(/).filter((part) => part.trim());
    return { item: c.item, all, titles: [c.title, ...(parts.length > 1 ? parts : [])].map(topicWords) };
  });
  const seen = new Map<string, number>();
  for (const c of read) for (const w of c.all) seen.set(w, (seen.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log(1 + read.length / (seen.get(w) ?? 0.5));
  const sum = (words: Iterable<string>) => [...words].reduce((n, w) => n + weight(w), 0);
  const full = sum(title);
  return read
    .map((c) => {
      const scores = c.titles.map((own, i) => {
        const inTitle = [...title].filter((w) => own.has(w));
        const nearby = [...title].filter((w) => !own.has(w) && c.all.has(w));
        const ofCourse = (sum(inTitle) + 0.5 * sum(nearby)) / full;
        const total = sum(own);
        const aboutCourse = total ? sum([...own].filter((w) => known.has(w))) / total : 0;
        const enough = ofCourse >= (i === 0 ? TITLE_SHARE : PART_SHARE);
        return inTitle.length > 0 && enough ? Math.sqrt(Math.min(1, ofCourse) * aboutCourse) : 0;
      });
      return { item: c.item, score: Math.max(...scores) };
    })
    .sort((a, b) => b.score - a.score);
}

function bestMatches<T>(course: { title: string; outline: string[] }, candidates: Candidate<T>[], limit: number) {
  const bar = topicWords(course.title).size === 1 ? ONE_WORD_MATCH : GOOD_MATCH;
  return scoreMatches(course, candidates)
    .filter((m) => m.score >= bar)
    .slice(0, limit)
    .map((m) => m.item);
}

/**
 * Free textbooks and YouTube lessons that fit a course's title and outline: the open university
 * textbooks in the books library, and the topics of the video sets (the university course sets first).
 * Matched by words only, so it costs nothing; only close matches are shown, and often there are none.
 */
export function materialFor(course: { title: string; outline: string[] }, lang: LanguageId) {
  const titles = new Set<string>();
  const library = visibleBooks(allCourseBooks()).filter((b) => {
    // Free books to read now; a title listed twice (two editions) is offered once.
    if (!b.free || !b.readUrl || titles.has(fold(b.title))) return false;
    titles.add(fold(b.title));
    return true;
  });
  const books = bestMatches(
    course,
    library.map((b) => ({
      item: b,
      title: b.title,
      more: b.placements.map((p) => p.course.replace(/-/g, ' ')).join(' '),
    })),
    MAX_BOOKS,
  ).map((b) => ({
    id: b.id,
    title: b.title,
    authors: b.authors,
    cover: b.cover ?? null,
    free: b.free,
    readUrl: b.readUrl ?? null,
    provider: b.provider ?? null,
    license: b.license ?? null,
    shelf: `/books/subject/${b.placements[0]!.course}?stage=undergraduate`,
  }));

  // Matched on the English names (course titles are in English), shown with the reader's.
  const english = allVideoTopics('en');
  const shown = lang === 'en' ? english : allVideoTopics(lang);
  const topics = english
    .map((t, i) => ({ t, shown: shown[i] ?? t }))
    .filter(({ t }) => t.videos.length)
    // University course sets before school subjects' when both fit.
    .sort((a, b) => Number(b.t.library.startsWith('uni-')) - Number(a.t.library.startsWith('uni-')));
  const picked = bestMatches(
    course,
    topics.map((x) => ({
      item: x,
      title: x.t.title,
      more: `${x.t.libraryName} ${x.t.videos.map((v) => v.title).join(' ')}`,
    })),
    3,
  );
  const videos: {
    youtubeId: string;
    title: string;
    channel: string;
    seconds: number;
    library: string;
    topic: string;
    where: string;
  }[] = [];
  // The first two of each topic, then the rest, so one topic doesn't fill the list.
  for (const round of [0, 1])
    for (const { t, shown: s } of picked)
      for (const v of round ? t.videos.slice(2) : t.videos.slice(0, 2)) {
        if (videos.length >= MAX_VIDEOS || videos.some((x) => x.youtubeId === v.youtubeId)) continue;
        videos.push({
          youtubeId: v.youtubeId,
          title: v.title,
          channel: v.channel,
          seconds: v.seconds,
          library: t.library,
          topic: t.id,
          where: `${s.libraryName} · ${s.title}`,
        });
      }
  return { books, videos };
}
