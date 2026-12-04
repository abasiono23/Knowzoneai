/**
 * Full study guides per course code (data/school-notes/<school>/<CODE>.json, `format: "guide"`): 5 to 8
 * topics with a real explanation, a worked example where the subject suits one and key terms; multiple
 * choice and short-answer practice; exam tips; free readings; and every source with its licence.
 *
 * What a guide is written from, best first (its `basis`):
 *   outline+open  the official outline (as topic phrases in our words) and passages of open textbooks
 *   outline       the official outline only
 *   open          open textbook passages only
 *   title         the course title alone, when there is neither: the app calls these "Basic notes"
 *
 * Open textbooks come from data/open-texts/ (scripts/open-texts-build.ts): CC BY, CC BY-SA, CC0 and
 * public domain only, never an NC or ND licence, and never a university's own course material. A guide
 * that draws on a CC BY-SA source carries that licence itself.
 *
 * Three models, as for the first notes: the writer; a reviewer (a different model) that reads the guide
 * against the sources, flags anything wrong or unsupported and answers every practice question without
 * the key; and a judge (a third model) that says whether the reviewer's short answers agree with the
 * model answers. Only questions answered the same way are kept. A guide whose topics the reviewer faults
 * is written again once with the faults listed; topics still faulted are dropped, and a guide left with
 * fewer than four topics is not published (the earlier notes for that course, if any, stay).
 *
 * Run through the build script, as several workers side by side:
 *   npx tsx scripts/schools-build.ts --stages guides --share 1/4 [--schools noun-ng] [--max-notes 30]
 *   --upgrade      also rewrite guides written without open passages, where the index now has some
 *   --wait-for-open  leave courses with no outline and no matching passage for a later run
 *   --redo-failed  try again the courses that failed
 *   --dry          list what would be written and the passages found, spend nothing
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { z } from 'zod';

import { materialFor, topicWords } from '../src/services/schools.js';
import { AUDITOR, CALLS, CHECKER, NOTES, ONLY, TODAY, WORK, WRITER, args, ask, canSpend, catalogOf, citesLetter, flag, levelWords, log, money, onProgrammes, outlineFile, pool, readJson, reorder, writeJson, type Found } from './schools-build.js';
import { SCHOOLS, type SchoolInfo } from './schools-list.js';
import { StudyGuide } from './schools-schema.js';

const DIR = join(WORK, 'guides');
mkdirSync(DIR, { recursive: true });
const OPEN = resolve(import.meta.dirname, '../data/open-texts');
const [SHARE, SHARES] = (flag('share') ?? '1/1').split('/').map(Number) as [number, number];
const MAX = Number(flag('max-notes') ?? Infinity);
const DRY = args.includes('--dry');
const UPGRADE = args.includes('--upgrade');
const WAIT = args.includes('--wait-for-open');
/** --writer: another writing model, so several can share the load (the reviewer is always a different model). */
const GWRITER = flag('writer') ?? WRITER;
const CODES = flag('codes')?.split(',');
const OUT = flag('out');

// ─── Open textbooks: which passages fit a course ──────────────────────────────

type Book = { id: string; title: string; url: string; publisher?: string; licence: string; subjects: string[]; chapters: { id: string; title: string; url: string; keywords: string[] }[] };
type Chapter = { book: Book; id: string; title: string; url: string; inTitle: Set<string>; inKeys: Set<string>; inBook: Set<string> };
type Passage = { book: Book; chapter: string; chapterUrl: string; section: string; text: string };

/** Only these licences are ever drawn on, whatever the index holds. */
const ALLOWED = /^(CC BY( |-SA |$)|CC0|Public domain)/i;
const usable = (licence: string) => ALLOWED.test(licence) && !/\b(NC|ND)\b/i.test(licence);

let chapters: Chapter[] | null = null;
const seenIn = new Map<string, number>();
const sections = new Map<string, { title: string; text: string }[]>();
let looked = 0;
let stamp = 0;
/** Every usable chapter. The index grows while guides are written, so it is read again when it changes. */
function library(): Chapter[] {
  if (chapters && Date.now() - looked < 120_000) return chapters;
  looked = Date.now();
  let index: { books: Book[] } | null = null;
  try {
    const changed = statSync(join(OPEN, 'index.json')).mtimeMs;
    if (chapters && changed === stamp) return chapters;
    index = JSON.parse(readFileSync(join(OPEN, 'index.json'), 'utf8')) as { books: Book[] };
    stamp = changed;
  } catch {
    // No index yet, or it is being written this moment: what was read before stands.
    if (chapters) return chapters;
  }
  chapters = [];
  seenIn.clear();
  sections.clear();
  for (const book of index?.books ?? []) {
    if (!usable(book.licence)) continue;
    const inBook = topicWords(`${book.title} ${book.subjects.join(' ')}`);
    // Words that name a whole faculty rather than a subject say too little to match a course on.
    for (const w of topicWords("science sciences social studies humanities arts technology engineering american")) inBook.delete(w);
    for (const c of book.chapters) {
      if (!existsSync(join(OPEN, 'chunks', book.id, `${c.id}.json`))) continue;
      chapters.push({ book, id: c.id, title: c.title, url: c.url, inTitle: topicWords(c.title), inKeys: topicWords(c.keywords.join(' ')), inBook });
    }
  }
  for (const c of chapters) for (const w of new Set([...c.inTitle, ...c.inKeys])) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
  return chapters;
}
const rare = (w: string) => Math.log(1 + library().length / (seenIn.get(w) ?? 0.5));

/** A section's words, worked out once: thousands of courses are tried against the same sections. */
const sectionWords = new WeakMap<object, { inHead: Set<string>; inText: Set<string> }>();
function wordsOf(s: { title: string; text: string }) {
  let words = sectionWords.get(s);
  if (!words) sectionWords.set(s, (words = { inHead: topicWords(s.title), inText: topicWords(s.text.slice(0, 6000)) }));
  return words;
}
function sectionsOf(c: Chapter) {
  const key = `${c.book.id}/${c.id}`;
  if (!sections.has(key)) sections.set(key, readJson<{ sections: { title: string; text: string }[] }>(join(OPEN, 'chunks', c.book.id, `${c.id}.json`), { sections: [] }).sections);
  return sections.get(key)!;
}

/** How much of a course's title a chapter must cover (rare words counting for more) to be read at all. */
const CHAPTER_BAR = 0.6;
const PASSAGE_CHARS = 11_000;
const SECTION_CHARS = 3200;

/**
 * Passages of open textbooks for a course: chapters whose title and keywords cover the course title (and
 * share words with its outline), then the sections of those chapters that say most about it.
 */
export function passagesFor(course: { title: string }, topics: string[] | undefined): Passage[] {
  const all = library();
  if (!all.length) return [];
  const title = topicWords(course.title);
  if (!title.size) return [];
  const outline = topicWords((topics ?? []).join(' '));
  for (const w of title) outline.delete(w);
  const sum = (words: Iterable<string>) => [...words].reduce((n, w) => n + rare(w), 0);
  const fullTitle = sum(title);
  const fullOutline = sum(outline);
  const scored = all
    .map((c) => {
      // A word of the course title counts fully when it names the chapter or the book; a word that is
      // only among a chapter's keywords is a weak sign ("finance" in a chapter on election campaigns).
      const strong = (w: string) => c.inTitle.has(w) || c.inBook.has(w);
      const part = (w: string) => (strong(w) ? 1 : c.inKeys.has(w) ? 0.8 : 0);
      const ofStrong = [...title].reduce((n, w) => n + (strong(w) ? rare(w) : 0), 0) / fullTitle;
      const ofTitle = [...title].reduce((n, w) => n + rare(w) * part(w), 0) / fullTitle;
      const own = (w: string) => c.inTitle.has(w) || c.inKeys.has(w);
      const ofOutline = fullOutline ? [...outline].reduce((n, w) => n + (own(w) ? rare(w) : 0), 0) / fullOutline : 0;
      const shared = [...title].filter((w) => strong(w) || c.inKeys.has(w)).length;
      // The chapter or its book must be on the course's subject: most of the title names it, or (a
      // title of several words) nearly all of it is in the chapter. And the chapter itself, not only
      // its book, must touch something the course names.
      const about = ofStrong >= CHAPTER_BAR || (title.size >= 2 && shared >= 2 && ofTitle >= 0.75);
      const touches = [...title, ...outline].some(own);
      return { c, ofTitle, score: about && touches ? ofTitle * 0.65 + ofOutline * 0.35 + (fullOutline ? 0 : ofTitle * 0.35) : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    // Only chapters about as good as the best: a far weaker match is another subject sharing a word.
    .filter((x, _, list) => x.score >= list[0]!.score * 0.7)
    .slice(0, 5);
  if (!scored.length) return [];
  const want = new Set([...title, ...outline]);
  const found: (Passage & { score: number })[] = [];
  for (const { c, score } of scored) {
    for (const s of sectionsOf(c)) {
      if (s.text.length < 400) continue;
      const { inHead, inText } = wordsOf(s);
      const hits = [...want].filter((w) => inHead.has(w) || inText.has(w));
      if (hits.length < Math.min(2, want.size)) continue;
      const fit = hits.reduce((n, w) => n + rare(w) * (title.has(w) ? 2 : 1) * (inHead.has(w) ? 2 : 1), 0) / (2 * fullTitle + fullOutline);
      found.push({ book: c.book, chapter: c.title, chapterUrl: c.url, section: s.title, text: s.text, score: fit * (0.5 + score) });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const picked: Passage[] = [];
  let room = PASSAGE_CHARS;
  for (const p of found) {
    if (room < 800 || picked.length >= 6) break;
    // No more than three sections of one chapter: a second book's view is worth more than a fourth.
    if (picked.filter((x) => x.chapterUrl === p.chapterUrl).length >= 3) continue;
    const text = p.text.slice(0, Math.min(SECTION_CHARS, room)).replace(/\s+\S*$/, '');
    picked.push({ book: p.book, chapter: p.chapter, chapterUrl: p.chapterUrl, section: p.section, text });
    room -= text.length;
  }
  return picked;
}

// ─── Which courses, in what order ─────────────────────────────────────────────

const AFRICA = ['unisa-za', 'out-tz', 'zou-zw', 'ouk-ke', 'zaou-zm', 'oum-mu', 'bou-bw', 'ous-sd', 'uvt-tn', 'unchk-sn', 'uvci-ci'];
const THEN = ['ignou-in', 'uopeople-us', 'au-ca', 'wou-my'];
const schoolRank = (id: string) => (id === 'noun-ng' ? 0 : AFRICA.includes(id) ? 1 : THEN.includes(id) ? 2 + THEN.indexOf(id) : 6);

type Job = { school: SchoolInfo; course: Found; topics?: string[] };
/** NOUN first (general and 100-200 level courses first), then other African schools, IGNOU, UoPeople, Athabasca, Wawasan, the rest. */
function order(): Job[] {
  const out: (Job & { rank: number })[] = [];
  for (const school of SCHOOLS) {
    if (ONLY && !ONLY.includes(school.id)) continue;
    const catalog = catalogOf(school.id);
    if (!catalog?.courses.length) continue;
    const outlines = readJson<Record<string, string[]>>(outlineFile(school.id), {});
    const taught = new Set(catalog.programmes.flatMap((p) => p.courses));
    for (const course of catalog.courses) {
      // Guides are in English only for now: a course titled in another script waits.
      if (/[^\u0000-ɏ -⁯]/.test(course.title)) continue;
      // A project, seminar, teaching practice or industrial attachment has nothing to write a guide on.
      if (/\b(project|seminar|practicum|siwes|industrial (training|attachment|work)|teaching practice|dissertation|thesis|research project|internship|field ?work|field trip|practical attachment)\b/i.test(course.title)) continue;
      const topics = outlines[course.code] ?? course.outline;
      let within: number;
      if (school.id === 'noun-ng') {
        const level = course.level ?? 900;
        within = /^(GST|NOU|ENT)/.test(course.code) ? 0 : level <= 200 ? 1 : level <= 400 ? 3 : level <= 500 ? 4 : 6;
      } else within = (topics ? 0 : 2) + ((course.first ?? school.firstYear?.(course) ?? false) ? 0 : 1);
      out.push({ school, course, topics, rank: schoolRank(school.id) * 100 + within + (topics ? 0 : 0.5) + (taught.has(course.code) ? 0 : 0.2) });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || (a.course.level ?? 0) - (b.course.level ?? 0) || a.course.code.localeCompare(b.course.code));
}

// ─── Writing and reviewing one guide ──────────────────────────────────────────

/** The shortest explanation kept. The writer is asked for 300 to 400 words. */
const MIN_WORDS = 200;
const Draft = z.object({
  summary: z.string().min(40).max(1000),
  topics: z
    .array(
      z.object({
        title: z.string().min(2).max(120),
        explanation: z.string().min(300).max(4800),
        workedExample: z.string().max(2200).default(''),
        keyTerms: z.array(z.object({ term: z.string().min(1).max(80), definition: z.string().min(8).max(320) })).max(8).default([]),
      }),
    )
    .max(9)
    // A topic explained too briefly is left out rather than the whole draft sent back.
    .transform((topics) => topics.filter((t) => t.explanation.split(/ +/).length >= MIN_WORDS))
    .refine((topics) => topics.length >= 5, `fewer than 5 topics have an explanation of ${200}+ words: write every explanation at 300-400 words`),
  practice: z
    .array(z.object({ q: z.string().min(8).max(600), options: z.array(z.string().min(1).max(300)).length(4), answer: z.number().int().min(0).max(3), why: z.string().min(8).max(700) }))
    .min(7)
    .max(10),
  written: z.array(z.object({ q: z.string().min(8).max(500), modelAnswer: z.string().min(20).max(900), why: z.string().min(8).max(500) })).min(2).max(4),
  examTips: z.array(z.string().min(15).max(320)).min(3).max(6),
  usedPassages: z.array(z.number().int()).default([]),
});
type Draft = z.infer<typeof Draft>;
const Review = z.object({
  answers: z.array(z.object({ n: z.number().int(), answer: z.number().int().min(-1).max(3) })),
  written: z.array(z.object({ n: z.number().int(), answer: z.string().transform((t) => t.slice(0, 900)) })).default([]),
  problems: z.array(z.object({ topic: z.number().int().min(0).max(8), issue: z.string().transform((t) => t.slice(0, 500)) })).default([]),
  /** The passages that really are about this course's subject, in the reviewer's judgement. */
  onSubject: z.array(z.number().int()).default([]),
});
const Judged = z.object({ agree: z.array(z.object({ n: z.number().int(), same: z.boolean() })) });

const fileOf = (school: string, code: string) => join(NOTES, school, `${code.replace(/[^A-Z0-9.&-]/g, '_')}.json`);
const failedFile = join(DIR, `failed.${SHARE}of${SHARES}.jsonl`);
function failures() {
  const failed = new Map<string, string>();
  for (const f of readdirSync(DIR)) if (/^failed\..*\.jsonl$/.test(f)) for (const line of readFileSync(join(DIR, f), 'utf8').split('\n')) if (line) failed.set((JSON.parse(line) as { key: string }).key, line);
  return failed;
}

async function writeGuide({ school, course, topics }: Job): Promise<string> {
  const key = `${school.id}/${course.code}`;
  const passages = passagesFor(course, topics);
  const taughtOn = onProgrammes(school, course.code);
  const head = `University: ${school.name} (${school.country})\nCourse: ${course.code}: ${course.title}\nLevel: ${levelWords(school, course)}${course.credits ? `\nCredits: ${course.credits}` : ''}${taughtOn.length ? `\nTaught on: ${taughtOn.slice(0, 5).join('; ')}` : ''}`;
  const outlineText = topics?.length
    ? `OFFICIAL OUTLINE (as topic phrases):\n${topics.map((t) => `- ${t}`).join('\n')}${course.synopsis ? `\n\nThe official description the phrases were taken from (for accuracy only; never copy its wording):\n${course.synopsis}` : ''}`
    : '';
  const passageText = passages.length
    ? `OPEN TEXTBOOK PASSAGES (openly licensed; they may be drawn on freely, in your own words):\n${passages.map((p, i) => `[P${i + 1}] ${p.book.title}, "${p.chapter}" - ${p.section}\n${p.text}`).join('\n\n')}`
    : '';
  const sources = [outlineText, passageText].filter(Boolean).join('\n\n');
  let feedback = '';
  let why = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const draft = await ask(
      GWRITER,
      `gwrite ${key}`,
      `You write study guides for a study app used mostly by Nigerian and African university students and by adult learners worldwide. Write the study guide for one university course.

${head}

${sources || 'No outline is published for this course and no open textbook passage matches it: cover what a course with exactly this title, at this level and on these programmes, standardly covers, and nothing exotic.'}

How to use the material above: ${topics?.length ? 'the outline says WHAT the guide must cover; cover all of it, in a sensible study order.' : passages.length ? 'there is no official outline, so cover what a course with this title standardly covers at this level.' : ''} ${passages.length ? 'The passages are your factual grounding wherever they are relevant to this course: prefer their definitions, facts, figures and methods to your memory. A passage that is not about this course must be ignored. Where the passages do not cover a topic, write what is standard and certain for the subject.' : ''}

Write, in clear plain English, one JSON object:
- "summary": 2-3 sentences on what the course covers and why it matters.
- "topics": 6 topics that together cover the course. Each has:
  - "title": short.
  - "explanation": 300-400 words of markdown (count them: never fewer than 280 words, which is longer than you tend to write) that TEACH the topic at this course's level: define the terms, explain how and why, give the steps or the argument, and one concrete example (from Nigeria or Africa where that is natural). Three to five short paragraphs separated by blank lines, a few bullet points, **bold** for key terms. Formulas in plain text (F = ma), no LaTeX, no tables, no numbered lists (write "Step 1:", "Step 2:" as plain lines instead).
  - "workedExample": for a topic with calculation, method, procedure, analysis of a case or a text: a worked example of 80-200 words (the problem, then the solution step by step, then the answer). "" where a worked example makes no sense. At least two topics must have one.
  - "keyTerms": 3-6 terms from the topic, each with a one-sentence "definition".
- "practice": 9 multiple-choice questions on the guide, mixing recall with understanding and application. Each has "q", exactly 4 "options" with ONE clearly correct option, "answer" (0-based position of the correct option) and "why" (1-2 sentences explaining it without naming an option's letter or position). No "all of the above" or "none of the above". Wrong options must be plausible but definitely wrong.
- "written": 3 short-answer questions (answerable in 2-4 sentences), each with "q", a "modelAnswer" and "why" (what a marker looks for).
- "examTips": 4-5 specific tips for revising and answering exam questions on THIS subject (common mistakes, what to memorise, how to structure answers). Not generic study advice.
- "usedPassages": the numbers of the passages that are about this course's own subject AND that you actually drew facts from ([] if none, or if none were given). A passage from another field that only shares a word with the course title does not count.

Never mention this university's lecturers, exams, grading, textbooks or course materials, and never say "this course material" or "the passage". Do not invent statistics, dates, case names, statute sections or quotations; state only what the sources support or what you are sure is standard.${feedback}`,
      Draft,
      '{"summary":"...","topics":[{"title":"...","explanation":"markdown","workedExample":"markdown or empty","keyTerms":[{"term":"...","definition":"..."}]}],"practice":[{"q":"...","options":["...","...","...","..."],"answer":0,"why":"..."}],"written":[{"q":"...","modelAnswer":"...","why":"..."}],"examTips":["..."],"usedPassages":[1]}',
      0.5,
      11_000,
    );
    if (!draft) {
      why = 'the writer gave no usable answer';
      continue;
    }
    const usable = draft.practice.filter((q) => !citesLetter(`${q.q} ${q.why} ${q.options.join(' ')}`) && new Set(q.options.map((o) => o.trim().toLowerCase())).size === 4);
    const review = await ask(
      CHECKER,
      `greview ${key}`,
      `You are reviewing a study guide written for a university course before students see it. Be strict and independent.

${head}

${sources ? `SOURCES the guide should agree with\n${sources}` : 'No sources were available: judge the guide against what is standard and certain for this subject.'}

THE GUIDE
${draft.topics.map((t, i) => `## Topic ${i + 1}: ${t.title}\n${t.explanation}${t.workedExample ? `\n\nWorked example: ${t.workedExample}` : ''}\n\nKey terms: ${t.keyTerms.map((k) => `${k.term}: ${k.definition}`).join(' | ')}`).join('\n\n')}

MULTIPLE-CHOICE QUESTIONS (the answer key is hidden from you)
${usable.map((q, n) => `${n + 1}. ${q.q}\n${q.options.map((o, i) => `   (${i}) ${o}`).join('\n')}`).join('\n')}

SHORT-ANSWER QUESTIONS (the model answers are hidden from you)
${draft.written.map((q, n) => `${n + 1}. ${q.q}`).join('\n')}

1. "answers": answer every multiple-choice question yourself. For each give "n" (its number) and "answer" (the number in brackets of the one correct option). If no option is correct, more than one is defensibly correct, or the question is unclear, give -1.
2. "written": answer every short-answer question yourself in 1-3 sentences: "n" and "answer".
3. "problems": every statement in THE GUIDE that contradicts the sources, is factually wrong, is seriously misleading, or is a specific claim (a statistic, date, name, case, statute, quotation) that neither the sources nor standard knowledge of the subject supports; and any worked example whose working or answer is wrong. For each give "topic" (the topic's number) and "issue" (the statement, briefly, and the correction). Only real errors you are certain of: not style, not omissions, not level of detail, and never a statement you find to be correct after all. An empty list if there are none.${passages.length ? `\n4. "onSubject": the numbers of the textbook passages [P1], [P2]... that are genuinely about this course's own subject (the same discipline and a topic this course teaches). A passage from another field that merely shares a word with the course title is NOT on subject. [] if none are.` : ''}`,
      Review,
      '{"answers":[{"n":1,"answer":0}],"written":[{"n":1,"answer":"..."}],"problems":[{"topic":1,"issue":"..."}],"onSubject":[1]}',
      0.1,
      5000,
    );
    if (!review) {
      why = 'the reviewer gave no usable answer';
      continue;
    }
    // A reviewer that talks itself out of an objection ("this is factually correct", "wait, no") has not found a fault.
    review.problems = review.problems.filter((p) => !/\b(this|that|which|statement|guide|example) is (factually |technically |actually |indeed )?(correct|accurate)\b(?!.*\b(but|however)\b)|\bwait[,.]|\blet'?s check\b|\bno, actually\b|\bnot (an|a real) error\b/i.test(p.issue));
    const kept = usable.filter((q, n) => review.answers.find((a) => a.n === n + 1)?.answer === q.answer);
    const faulted = new Set(review.problems.map((p) => p.topic - 1).filter((i) => i >= 0 && i < draft.topics.length));
    writeJson(join(DIR, `${school.id}__${course.code.replace(/[^A-Z0-9]/g, '_')}.try${attempt}.json`), { draft, review, kept: kept.length, passages: passages.map((p) => `${p.book.id}: ${p.chapter} - ${p.section}`) });
    // The first draft goes back with its faults; in the second, a faulted topic is dropped.
    const sound = draft.topics.filter((_, i) => !faulted.has(i));
    if (review.problems.length && (attempt === 1 || sound.length < 4)) {
      why = `faults: ${review.problems.map((p) => p.issue).join(' | ').slice(0, 500)}`;
      feedback = `\n\nAn earlier draft was turned away by a reviewer for these errors; do not repeat them:\n${review.problems.map((p) => `- ${p.issue}`).join('\n')}`;
      continue;
    }
    if (kept.length < 4) {
      why = `the reviewer agreed with only ${kept.length} of ${draft.practice.length} answers`;
      continue;
    }
    // Short answers: kept where a third model says the reviewer's own answer makes the same points.
    let written: Draft['written'] = [];
    const answered = draft.written.map((q, n) => ({ q, theirs: review.written.find((a) => a.n === n + 1)?.answer ?? '' })).filter((x) => x.theirs.length > 10);
    if (answered.length) {
      const judged = await ask(
        AUDITOR,
        `gjudge ${key}`,
        `Two people answered the same short exam questions for the course "${course.title}". For each question say whether answer B is consistent with answer A: it makes the same main point and contradicts nothing in A (B may be shorter).

${answered.map((x, n) => `${n + 1}. ${x.q.q}\nA: ${x.q.modelAnswer}\nB: ${x.theirs}`).join('\n\n')}`,
        Judged,
        '{"agree":[{"n":1,"same":true}]}',
        0.1,
        2500,
      );
      written = answered.filter((_, n) => judged?.agree.find((a) => a.n === n + 1)?.same).map((x) => x.q);
    }
    // A source is named only when the writer drew on it AND the reviewer finds it on the course's subject.
    const used = passages.filter((_, i) => draft.usedPassages.includes(i + 1) && review.onSubject.includes(i + 1));
    const books = [...new Map(used.map((p) => [p.book.id, p.book])).values()];
    const matched = materialFor({ title: course.title, outline: topics ?? [] }, 'en');
    const readings = [
      ...[...new Map(used.map((p) => [p.chapterUrl, p])).values()].slice(0, 4).map((p) => ({ title: `${p.book.title}: ${p.chapter}`, url: p.chapterUrl, kind: 'chapter' as const, ...(p.book.publisher && { by: p.book.publisher }), licence: p.book.licence })),
      ...matched.books.filter((b) => b.readUrl).map((b) => ({ title: b.title, url: b.readUrl!, kind: 'book' as const, ...(b.provider && { by: b.provider }), ...(b.license && { licence: b.license }) })),
      ...matched.videos.map((v) => ({ title: v.title, url: `https://www.youtube.com/watch?v=${v.youtubeId}`, kind: 'video' as const, by: v.channel })),
    ];
    const shareAlike = books.find((b) => /BY-SA/i.test(b.licence));
    const basis = topics?.length ? (used.length ? 'outline+open' : 'outline') : used.length ? 'open' : 'title';
    const guide = StudyGuide.safeParse({
      code: course.code,
      school: school.id,
      title: course.title,
      summary: draft.summary.trim(),
      generated: TODAY,
      model: GWRITER,
      checked: true,
      format: 'guide',
      topics: sound.map((t) => ({ title: t.title.trim(), explanation: t.explanation.trim(), ...(t.workedExample.trim().length >= 40 && { workedExample: t.workedExample.trim() }), keyTerms: t.keyTerms.map((k) => ({ term: k.term.trim(), definition: k.definition.trim() })) })),
      practice: kept.map((q, n) => reorder(`${key}:${n}`, q)),
      written: written.map((q) => ({ q: q.q.trim(), modelAnswer: q.modelAnswer.trim(), why: q.why.trim() })),
      examTips: draft.examTips.map((t) => t.trim()),
      readings: readings.filter((r, i) => readings.findIndex((x) => x.url === r.url) === i).slice(0, 14),
      sources: books.map((b) => ({ title: b.publisher && !b.title.includes(b.publisher) ? `${b.title} (${b.publisher})` : b.title, url: b.url, licence: b.licence })),
      basis,
      ...(shareAlike && { licence: shareAlike.licence }),
      reviewer: CHECKER,
    });
    if (!guide.success) {
      why = `the guide did not fit: ${guide.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`;
      continue;
    }
    mkdirSync(join(NOTES, school.id), { recursive: true });
    if (OUT) {
      // A trial: the guide goes to a folder in the work directory, not to data/.
      mkdirSync(join(WORK, OUT), { recursive: true });
      writeJson(join(WORK, OUT, `${course.code}.json`), guide.data);
      return basis;
    }
    writeJson(fileOf(school.id, course.code), guide.data);
    appendFileSync(join(DIR, 'done.jsonl'), `${JSON.stringify({ key, basis, attempt, topics: sound.length, mcq: kept.length, written: written.length, books: books.map((b) => b.id), offered: [...new Set(passages.map((p) => p.book.id))] })}\n`);
    return basis;
  }
  if (!OUT) appendFileSync(failedFile, `${JSON.stringify({ key, why })}\n`);
  return 'failed';
}

type Made = { format?: string; basis?: string; title?: string; topics?: { explanation: string }[]; sources?: { url: string }[] };
export async function guides() {
  const failed = args.includes('--redo-failed') ? new Map<string, string>() : failures();
  const offeredBefore = new Map<string, string[]>();
  if (existsSync(join(DIR, 'done.jsonl')))
    for (const line of readFileSync(join(DIR, 'done.jsonl'), 'utf8').split('\n')) {
      if (!line) continue;
      const made = JSON.parse(line) as { key: string; offered?: string[] };
      if (made.offered) offeredBefore.set(made.key, made.offered);
    }
  const mine = (key: string) => parseInt(createHash('sha1').update(key).digest('hex').slice(0, 8), 16) % SHARES === SHARE - 1;
  const todo = order()
    .filter(({ school, course, topics }) => {
      const key = `${school.id}/${course.code}`;
      if (CODES) return CODES.includes(course.code);
      if (!mine(key) || failed.has(key)) return false;
      const made = readJson<Made | null>(fileOf(school.id, course.code), null);
      // --wait-for-open: a course with no outline waits until the open textbooks have something for it,
      // rather than being written from its title now and again later.
      if (WAIT && !topics?.length && !passagesFor(course, topics).length) return false;
      if (made?.format !== 'guide') return true;
      // The measuring run's guides had explanations under the agreed length: they are written again.
      if (made.topics?.some((t) => t.explanation.split(/\s+/).length < 190)) return true;
      // A guide written before the open textbooks were indexed is written again when passages now fit.
      if (!UPGRADE) return false;
      const now = passagesFor(course, topics);
      // Already written with these very books on offer (the reviewer found none on subject, say): not again.
      const before = offeredBefore.get(key);
      if (before && now.every((p) => before.includes(p.book.id))) return false;
      // Or it named a source before the matching was tightened that would not be offered to it today
      // : it is written again from what fits now, or from none.
      if (made.basis?.includes('open')) return !made.sources?.some((x) => now.some((p) => p.book.url === x.url));
      return now.length > 0;
    })
    .slice(0, MAX);
  log(`guides ${SHARE}/${SHARES}: ${todo.length} to write, ${library().length} open chapters indexed, $${money.vultrUsd.toFixed(3)} spent`);
  if (DRY) {
    for (const job of todo.slice(0, 60)) {
      const p = passagesFor(job.course, job.topics);
      log(`${job.school.id}/${job.course.code} ${job.course.title} [${job.topics ? 'outline' : 'no outline'}] -> ${p.length ? p.map((x) => `${x.book.title.slice(0, 28)} | ${x.chapter.slice(0, 30)} | ${x.section.slice(0, 30)}`).join(' ;; ') : 'no passages'}`);
    }
    return;
  }
  const made: Record<string, number> = {};
  let n = 0;
  const stopped = await pool(todo, CALLS, async (job) => {
    if (!canSpend()) return;
    const basis = await writeGuide(job);
    made[basis] = (made[basis] ?? 0) + 1;
    if (++n % 20 === 0) log(`  ${SHARE}/${SHARES}: ${n}/${todo.length} tried ${JSON.stringify(made)}, $${money.vultrUsd.toFixed(3)} spent`);
  });
  log(`guides ${SHARE}/${SHARES}: ${stopped || !canSpend() ? 'stopped at the budget' : 'done'} ${JSON.stringify(made)}, $${money.vultrUsd.toFixed(3)} spent`);
}
