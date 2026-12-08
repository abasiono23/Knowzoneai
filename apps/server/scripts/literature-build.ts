/**
 * Builds the Knowzone "Literature in English" course library from the prescribed set-text catalogue
 * (src/data/literature/set-texts.ts).
 *
 * DETERMINISTIC. No AI, no paid APIs, no database. Only HTTP to Gutendex / Project Gutenberg and
 * local file writes. Running it costs nothing and never touches Postgres — it writes repo JSON that
 * scripts/literature-import.ts later upserts into the database.
 *
 *   npm run lit:build                       # all texts
 *   npm run lit:build -- --only=macbeth,othello
 *
 * For each public-domain text it resolves the book on Gutendex (GET https://gutendex.com/books/),
 * downloads the Gutenberg plain text, strips the Project Gutenberg header/footer boilerplate and
 * splits it into reading lessons — by Act/Scene for plays, by Chapter for prose, otherwise ~1800-word
 * chunks — then writes a full Course to prisma/seed/courses/generated-literature/<id>.json.
 *
 * For each in-copyright text it writes a guide/buy-link stub: an "About this text" overview from the
 * catalogue note, a clearly-labelled "Study guide — coming soon" placeholder (Part B fills the real
 * guide later), and a source.buy record ({ title, authors, isbn, free:false }) the course detail can
 * pass to services/buy-links.ts. The full text is NEVER hosted for these.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ALL_TEXTS, type Genre, type Origin, type SetText } from '../src/data/literature/set-texts.js';

// ─── Output shape (read back by scripts/literature-import.ts) ───────────────────

type Block = { type: 'p' | 'h'; text: string };
type Section = { heading: string; blocks: Block[] };
type LessonContent = {
  objectives?: string[];
  reading?: Section[];
  keyPoints?: string[];
  resources?: { id: string; kind: string; title: string; meta: string; body?: string }[];
};
type Lesson = { slug: string; title: string; kind: 'reading'; minutes: number; summary: string; content: LessonContent };
type Module = { id: string; title: string; summary: string; lessons: Lesson[] };
type BuyBook = { title: string; authors: string[]; isbn: string | null; free: boolean };
type Source = {
  book: string;
  authors: string;
  publisher: string;
  url: string;
  license: string;
  licenseUrl: string;
  version: string;
  attribution: string;
  /** In-copyright texts only: what services/buy-links.ts needs to build a "where to buy" link. */
  buy?: BuyBook;
};
type Course = {
  id: string;
  title: string;
  subtitle: string;
  subjectId: 'literature';
  level: string;
  emoji: string;
  colors: [string, string];
  description: string;
  outcomes: string[];
  requirements: string[];
  exams: string[];
  tags: string[];
  featured: boolean;
  position: number;
  published: boolean;
  source: Source;
  modules: Module[];
};

// ─── Config ─────────────────────────────────────────────────────────────────────

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const only = arg('only')?.split(',').map((s) => s.trim()).filter(Boolean);

const OUT = resolve(import.meta.dirname, '../prisma/seed/courses/generated-literature');
const LIT_COLORS: [string, string] = ['#7A3E9D', '#D38CFF']; // matches the 'literature' subject in catalog.ts
const TARGET_CHUNK_WORDS = 1800;
const MAX_UNIT_WORDS = 3600; // a single Act/Scene/Chapter bigger than this is sub-chunked
const WORDS_PER_MINUTE = 180;

// ─── Fetching ─────────────────────────────────────────────────────────────────

async function get(url: string, tries = 6, perTryMs = 45_000): Promise<string> {
  let lastErr: unknown;
  for (let i = 1; i <= tries; i++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), perTryMs);
    try {
      const res = await fetch(url, { redirect: 'follow', signal: ac.signal });
      if (res.ok) return await res.text();
      if (res.status === 404) throw new Error(`404 ${url}`);
      lastErr = new Error(`HTTP ${res.status} ${url}`);
    } catch (e) {
      lastErr = e;
      if ((e as Error).message?.startsWith('404')) throw e;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 1500 * i));
  }
  throw lastErr instanceof Error ? lastErr : new Error(`failed ${url}`);
}

// ─── Gutendex resolution ────────────────────────────────────────────────────────

type GutendexBook = {
  id: number;
  title: string;
  authors: { name: string }[];
  formats: Record<string, string>;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'in', 'on', 'to', 'for']);
const titleWords = (s: string) => norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w));
/** The surname tokens of a catalogue author, e.g. "George Gordon, Lord Byron" → ["byron"]. */
const surnames = (authors: string[]) =>
  authors.map((a) => {
    const parts = norm(a).split(' ').filter(Boolean);
    return parts[parts.length - 1] ?? '';
  });

/** The best plain-text download URL for a Gutendex book, preferring UTF-8, or null if none. */
function plainTextUrl(formats: Record<string, string>): string | null {
  const keys = Object.keys(formats);
  const utf8 = keys.find((k) => /^text\/plain;\s*charset=utf-8/i.test(k));
  if (utf8) return formats[utf8];
  const anyPlain = keys.find((k) => /^text\/plain/i.test(k) && !/\.zip$/i.test(formats[k]));
  return anyPlain ? formats[anyPlain] : null;
}

type Resolved = { id: number; title: string; url: string };

/** Best scored match for one Gutendex search, or null. */
function bestMatch(results: GutendexBook[], wantTitle: Set<string>, wantSurnames: string[]): { score: number; book: GutendexBook; url: string } | null {
  let best: { score: number; book: GutendexBook; url: string } | null = null;
  for (const book of results) {
    const url = plainTextUrl(book.formats);
    if (!url) continue; // we can only host a text we can download as plain text
    const authorBlob = norm(book.authors.map((a) => a.name).join(' '));
    const authorMatch = wantSurnames.some((s) => s && authorBlob.includes(s));
    const got = new Set(titleWords(book.title));
    const overlap = [...wantTitle].filter((w) => got.has(w)).length;
    const titleScore = wantTitle.size ? overlap / wantTitle.size : 0;
    // Gutendex returns the most-downloaded editions first, so ties keep the canonical one.
    const score = (authorMatch ? 3 : 0) + titleScore * 2;
    if (!best || score > best.score) best = { score, book, url };
  }
  return best;
}

/**
 * Resolve a text on Gutendex, preferring an author-surname + title-word match with a plain-text file.
 * Gutendex's search is accent-sensitive (a catalogue query "Bronte" misses "Brontë"), so we fall back
 * from the catalogue query to the bare title and then title + surname before giving up.
 */
async function resolveOnGutendex(text: SetText): Promise<Resolved | null> {
  const wantTitle = new Set(titleWords(text.title));
  const wantSurnames = surnames(text.authors);
  const queries = [
    text.gutenbergQuery ?? `${text.title} ${text.authors[0] ?? ''}`.trim(),
    text.title,
    `${text.title} ${wantSurnames[0] ?? ''}`.trim(),
  ].filter((q, i, a) => q && a.indexOf(q) === i);

  for (const query of queries) {
    const raw = await get(`https://gutendex.com/books/?search=${encodeURIComponent(query)}`);
    const data = JSON.parse(raw) as { results?: GutendexBook[] };
    const best = bestMatch(data.results ?? [], wantTitle, wantSurnames);
    // Require a real match: the author, or a strong title overlap.
    if (best && best.score >= 1.2) return { id: best.book.id, title: best.book.title, url: best.url };
  }
  return null;
}

// ─── Boilerplate stripping + text splitting ──────────────────────────────────────

/** Drop the Project Gutenberg header (through the "*** START OF …" line) and footer ("*** END OF …"). */
function stripBoilerplate(raw: string): string {
  let text = raw.replace(/\r\n?/g, '\n').replace(/^﻿/, '');
  const start = text.match(/^\*\*\*\s*START OF (THE |THIS )?PROJECT GUTENBERG EBOOK.*$/im);
  if (start && start.index !== undefined) text = text.slice(start.index + start[0].length);
  const end = text.match(/^\*\*\*\s*END OF (THE |THIS )?PROJECT GUTENBERG EBOOK.*$/im);
  if (end && end.index !== undefined) text = text.slice(0, end.index);
  // Some texts carry a short "Produced by …" / transcriber note right after the START line.
  text = text.replace(/^\s*(produced by|this etext was prepared|transcriber'?s? note)[^\n]*\n/gim, '');
  return text.trim();
}

const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const minutesFor = (words: number) => Math.max(2, Math.round(words / WORDS_PER_MINUTE));

/** Blank-line-separated paragraphs, trimmed, empties removed. */
const paragraphs = (text: string) => text.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter(Boolean);

const ACT_RE = /^(ACT|Act)\s+([IVXLCDM]+|\d+)\b/;
const SCENE_RE = /^(SCENE|Scene)\s+([IVXLCDM]+|\d+)\b/;
const CHAPTER_RE = /^(CHAPTER|Chapter)\s+([IVXLCDM]+|\d+|[A-Z][a-z]+)\b/;

const isHeadingPara = (p: string, re: RegExp) => !p.includes('\n') && re.test(p.trim());

type Unit = { title: string; text: string };

/** A play split by Scene (Act carried in the title), or by Act when there are no scenes. Null if neither. */
function splitDrama(text: string): Unit[] | null {
  const paras = dropContents(paragraphs(text));
  const scenesExist = paras.some((p) => isHeadingPara(p, SCENE_RE));
  const actsExist = paras.some((p) => isHeadingPara(p, ACT_RE));
  if (!scenesExist && !actsExist) return null;

  const units: Unit[] = [];
  let currentAct = '';
  let cur: Unit | null = null;
  const push = (p: string) => {
    if (!cur) cur = { title: 'Opening', text: '' };
    cur.text += (cur.text ? '\n\n' : '') + p;
  };
  for (const p of paras) {
    const line = p.trim();
    if (isHeadingPara(p, ACT_RE)) {
      currentAct = line.replace(/\.$/, '');
      if (scenesExist) continue; // acts only label scenes when scenes exist
      if (cur) units.push(cur);
      cur = { title: currentAct, text: '' };
      continue;
    }
    if (scenesExist && isHeadingPara(p, SCENE_RE)) {
      if (cur) units.push(cur);
      const scene = line.replace(/\.$/, '');
      cur = { title: currentAct ? `${currentAct} — ${scene}` : scene, text: '' };
      continue;
    }
    push(p);
  }
  if (cur) units.push(cur);
  return units.filter((u) => wordCount(u.text) >= 20);
}

/** Prose split by Chapter headings, or null when there aren't at least two. */
function splitProse(text: string): Unit[] | null {
  const paras = dropContents(paragraphs(text));
  const headings = paras.filter((p) => isHeadingPara(p, CHAPTER_RE)).length;
  if (headings < 2) return null;

  const units: Unit[] = [];
  let cur: Unit | null = null;
  const push = (p: string) => {
    if (!cur) cur = { title: 'Opening', text: '' };
    cur.text += (cur.text ? '\n\n' : '') + p;
  };
  for (const p of paras) {
    if (isHeadingPara(p, CHAPTER_RE)) {
      if (cur) units.push(cur);
      cur = { title: p.trim().replace(/\.$/, ''), text: '' };
      continue;
    }
    push(p);
  }
  if (cur) units.push(cur);
  return units.filter((u) => wordCount(u.text) >= 20);
}

/** Drop a "Contents" table-of-contents block (a "Contents" marker + the paragraph that follows it). */
function dropContents(paras: string[]): string[] {
  const i = paras.findIndex((p) => /^contents\b/i.test(p.trim()) && wordCount(p) < 8);
  if (i < 0) return paras;
  // Remove the marker and the next paragraph (the list of chapters/scenes), which has no prose.
  const next = paras[i + 1];
  const removeNext = next && wordCount(next) < 200 && !/[.!?]"?$/.test(next.trim());
  return [...paras.slice(0, i), ...paras.slice(i + (removeNext ? 2 : 1))];
}

/** Chunk arbitrary text to ~TARGET_CHUNK_WORDS at paragraph boundaries. */
function chunk(text: string, label: string): Unit[] {
  const paras = paragraphs(text);
  const units: Unit[] = [];
  let buf: string[] = [];
  let words = 0;
  const flush = () => {
    if (!buf.length) return;
    units.push({ title: `${label} (part ${units.length + 1})`, text: buf.join('\n\n') });
    buf = [];
    words = 0;
  };
  for (const p of paras) {
    buf.push(p);
    words += wordCount(p);
    if (words >= TARGET_CHUNK_WORDS) flush();
  }
  flush();
  if (units.length === 1) units[0].title = label; // a single chunk doesn't need "(part 1)"
  return units;
}

/** Sub-chunk any unit longer than MAX_UNIT_WORDS so no reading lesson is overwhelming. */
function capUnits(units: Unit[]): Unit[] {
  const out: Unit[] = [];
  for (const u of units) {
    if (wordCount(u.text) <= MAX_UNIT_WORDS) {
      out.push(u);
      continue;
    }
    const parts = chunk(u.text, u.title);
    out.push(...parts);
  }
  return out;
}

// ─── Reading sections / blocks ────────────────────────────────────────────────

const genreLabel = (g: Genre) => (g === 'prose' ? 'Prose' : g === 'drama' ? 'Drama' : 'Poetry');
const originLabel = (o: Origin) => (o === 'african' ? 'African' : 'Non-African');
/** Prose is hard-wrapped by Gutenberg; join wrapped lines. Verse/drama keep their line breaks. */
const preserveLines = (g: Genre) => g !== 'prose';

function unitToSection(u: Unit, genre: Genre): Section {
  const blocks: Block[] = [];
  for (const para of paragraphs(u.text)) {
    const text = preserveLines(genre) ? para.replace(/\n{2,}/g, '\n') : para.replace(/\s*\n\s*/g, ' ');
    if (text.trim()) blocks.push({ type: 'p', text: text.trim() });
  }
  return { heading: u.title, blocks };
}

function readingLesson(u: Unit, genre: Genre, index: number): Lesson {
  const words = wordCount(u.text);
  const section = unitToSection(u, genre);
  const first = section.blocks[0]?.text ?? u.title;
  return {
    slug: `read-${index}`,
    title: u.title,
    kind: 'reading',
    minutes: minutesFor(words),
    summary: first.slice(0, 150),
    content: { reading: [section] },
  };
}

// ─── Course assembly ────────────────────────────────────────────────────────────

const emojiFor = (g: Genre) => (g === 'prose' ? '📖' : g === 'drama' ? '🎭' : '🪶');

function overviewBlocks(text: SetText): Block[] {
  const blocks: Block[] = [];
  const authorList = text.authors.join(' and ');
  blocks.push({ type: 'p', text: `${text.title} is a work of ${genreLabel(text.genre).toLowerCase()} (${originLabel(text.origin).toLowerCase()}) by ${authorList}.` });
  if (text.note) blocks.push({ type: 'p', text: text.note });
  if (text.exams.length)
    blocks.push({
      type: 'p',
      text: `It appears on the ${text.exams.join(', ')} Literature-in-English list for this cycle. Exam lists rotate, so always confirm against the current official syllabus.`,
    });
  if (text.publicDomain)
    blocks.push({ type: 'p', text: 'This work is in the public domain, so the full text is included in the lessons that follow, transcribed from Project Gutenberg. You can read it straight through in the app.' });
  else
    blocks.push({ type: 'p', text: "This work is still in copyright, so Knowzone does not reproduce the text. Study it with Knowzone's guide, and use the in-app link to buy your own copy." });
  return blocks;
}

function overviewLesson(text: SetText): Lesson {
  const blocks = overviewBlocks(text);
  return {
    slug: 'about',
    title: 'About this text',
    kind: 'reading',
    minutes: 2,
    summary: `${genreLabel(text.genre)} by ${text.authors.join(', ')}.`,
    content: {
      reading: [{ heading: 'About this text', blocks }],
      keyPoints: [
        `Genre: ${genreLabel(text.genre)} (${originLabel(text.origin)})`,
        `Author: ${text.authors.join(', ')}`,
      ],
    },
  };
}

function baseCourse(text: SetText, position: number, source: Source, modules: Module[]): Course {
  return {
    id: text.id,
    title: text.title,
    subtitle: `${genreLabel(text.genre)} · ${text.authors.join(', ')}`,
    subjectId: 'literature',
    level: 'Intermediate',
    emoji: emojiFor(text.genre),
    colors: LIT_COLORS,
    description:
      `${text.title} by ${text.authors.join(', ')} — ${genreLabel(text.genre).toLowerCase()} on the Literature-in-English set-text list. ` +
      (text.publicDomain
        ? 'Read the full text in short lessons, chapter by chapter.'
        : 'An overview of the text, with a study guide and a link to buy your own copy.'),
    outcomes: [
      `Know the plot and structure of ${text.title}`,
      'Recognise the main characters and their roles',
      'Discuss the central themes for exam answers',
    ],
    requirements: ['No prior reading needed'],
    exams: [...text.exams],
    tags: [genreLabel(text.genre), originLabel(text.origin), ...text.authors],
    featured: false,
    position,
    published: true,
    source,
    modules,
  };
}

function buildFullText(text: SetText, position: number, resolved: Resolved, body: string): Course {
  let units: Unit[] | null = null;
  if (text.genre === 'drama') units = splitDrama(body);
  if (!units && text.genre === 'prose') units = splitProse(body);
  if (!units) units = chunk(body, text.genre === 'poetry' ? 'Poem' : 'Reading');
  units = capUnits(units);

  const lessons = units.map((u, i) => readingLesson(u, text.genre, i + 1));
  const source: Source = {
    book: resolved.title,
    authors: text.authors.join(', '),
    publisher: 'Project Gutenberg',
    url: `https://www.gutenberg.org/ebooks/${resolved.id}`,
    license: 'Public domain',
    licenseUrl: 'https://www.gutenberg.org/policy/license.html',
    version: `Gutendex #${resolved.id}`,
    attribution: `Full text transcribed from Project Gutenberg (ebook #${resolved.id}), which is in the public domain.`,
  };
  const modules: Module[] = [
    { id: `${text.id}/m1`, title: 'About this text', summary: 'What it is, who wrote it and why it matters.', lessons: [overviewLesson(text)] },
    { id: `${text.id}/m2`, title: 'Read the text', summary: `${lessons.length} reading lesson${lessons.length === 1 ? '' : 's'} covering the whole work.`, lessons },
  ];
  return baseCourse(text, position, source, modules);
}

function buildStub(text: SetText, position: number): Course {
  const placeholder: Lesson = {
    slug: 'study-guide',
    title: 'Study guide — coming soon',
    kind: 'reading',
    minutes: 2,
    summary: 'Summary, themes, characters and sample questions are on the way.',
    content: {
      reading: [
        {
          heading: 'Study guide — coming soon',
          blocks: [
            { type: 'p', text: `A full Knowzone study guide for ${text.title} (summary, themes, characters and exam-style questions) is coming soon.` },
            { type: 'p', text: 'Because this text is still in copyright, the full work is not reproduced here. You can buy your own copy using the link in the app.' },
          ],
        },
      ],
    },
  };
  const source: Source = {
    book: text.title,
    authors: text.authors.join(', '),
    publisher: text.publisher ?? '',
    url: '',
    license: 'In copyright',
    licenseUrl: '',
    version: '',
    attribution: "Studied through Knowzone's own study guide. The full text is in copyright and is not reproduced in the app.",
    buy: { title: text.title, authors: [...text.authors], isbn: text.isbn ?? null, free: false },
  };
  const modules: Module[] = [
    {
      id: `${text.id}/m1`,
      title: 'About this text',
      summary: 'Overview, study guide and where to buy the book.',
      lessons: [overviewLesson(text), placeholder],
    },
  ];
  return baseCourse(text, position, source, modules);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  mkdirSync(OUT, { recursive: true });
  const fullText: string[] = [];
  const stubs: string[] = [];
  const failed: { id: string; reason: string }[] = [];

  for (const [position, text] of ALL_TEXTS.entries()) {
    if (only && !only.includes(text.id)) continue;
    try {
      let course: Course;
      if (!text.publicDomain) {
        course = buildStub(text, position);
        stubs.push(text.id);
        console.log(`• ${text.id}: in-copyright → guide/buy-link stub`);
      } else {
        const resolved = await resolveOnGutendex(text);
        if (!resolved) {
          failed.push({ id: text.id, reason: 'no confident Gutendex match with a plain-text file' });
          console.warn(`✗ ${text.id}: could not resolve on Gutendex`);
          continue;
        }
        const body = stripBoilerplate(await get(resolved.url));
        if (wordCount(body) < 200) {
          failed.push({ id: text.id, reason: `downloaded text too short (${wordCount(body)} words)` });
          console.warn(`✗ ${text.id}: text too short after stripping boilerplate`);
          continue;
        }
        course = buildFullText(text, position, resolved, body);
        const readings = course.modules.find((m) => m.id.endsWith('/m2'))?.lessons.length ?? 0;
        fullText.push(`${text.id} (${readings} reading lessons)`);
        console.log(`✓ ${text.id}: Gutendex #${resolved.id} → ${readings} reading lessons`);
      }
      writeFileSync(resolve(OUT, `${text.id}.json`), JSON.stringify(course, null, 2));
    } catch (e) {
      failed.push({ id: text.id, reason: (e as Error).message });
      console.error(`✗ ${text.id}:`, (e as Error).message);
    }
  }

  console.log('\n─── Summary ───');
  console.log(`Full-text courses (${fullText.length}): ${fullText.join(', ') || 'none'}`);
  console.log(`Buy-link stubs (${stubs.length}): ${stubs.join(', ') || 'none'}`);
  console.log(`Failed to resolve (${failed.length}): ${failed.map((f) => `${f.id} — ${f.reason}`).join('; ') || 'none'}`);
  console.log(`\nWrote ${fullText.length + stubs.length} course file(s) to ${OUT}`);
  if (fullText.length === 0 && stubs.length > 0 && failed.length > 0)
    console.warn('\nNOTE: no public-domain text was fetched. If every failure is a network error, gutendex.com / gutenberg.org may be unreachable right now — re-run when they are back up.');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
