/**
 * NOUN's programmes that have no course list on the faculty sites: the official student handbooks (PDFs
 * the faculties publish) set out each programme's courses by level and semester, and describe many
 * courses. A Vultr model reads the handbook text a few pages at a time and returns the structure only:
 * programme, level, semester, course code, title, credit units, and, for a described course, short topic
 * phrases in its own words. The handbooks' own wording is never written to data/. Handbooks are not
 * course materials: NOUN's e-courseware is never fetched or read.
 *
 * Run through the build script:  npx tsx scripts/schools-build.ts --stages handbooks,build
 * Resumable: each handbook's pages are kept in .schools/handbooks/ as they are read.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { ask, awardOf, catalogFile, clean, file, lifted, log, outlineFile, pool, readJson, slug, titled, TODAY, WORK, WRITER, writeJson, type Catalog } from './schools-build.js';
import type { Programme } from './schools-schema.js';

const DIR = join(WORK, 'handbooks');
mkdirSync(DIR, { recursive: true });

/** The handbooks read, by faculty. Each is linked from the faculty's own site. */
const HANDBOOKS: { url: string; faculty: string; /** The programme a one-programme handbook is about, when its tables don't name it. */ only?: string }[] = [
  { faculty: 'Faculty of Social Sciences', url: 'https://fss.nou.edu.ng/wp-content/uploads/sites/3/2022/02/FSS-HANDBOOK-FEB-15-2018_0.pdf' },
  { faculty: 'Faculty of Social Sciences', url: 'https://fss.nou.edu.ng/wp-content/uploads/sites/3/2023/05/PCR-HANDBOOK-PDF.pdf' },
  { faculty: 'Faculty of Social Sciences', url: 'https://fss.nou.edu.ng/wp-content/uploads/sites/3/2023/11/BSc-Economics-Handbook-2022-2006.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2023/10/Faculty-of-Arts-Handbook-CORRECTED-COPY.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2022/11/ENGLISH-PROG-HANDBOOK.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2022/11/FRENCH-PROG-HANDBOOK.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2022/11/Philosophy-Handbook.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2022/11/Handbook_BA-Christian-Theology_Editing-Version.pdf' },
  { faculty: 'Faculty of Arts', url: 'https://foa.nou.edu.ng/wp-content/uploads/2022/11/Handbook_BA-Islamic-Studies_Editing-Version.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2024/07/CSD-2022-HANDBOOK.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2026/07/Information-Systems-and-Technology-Department-HANDBOOK-_UG_-2026.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2025/04/OPP-MSc-Information-Technology.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2025/04/OPP-Postgraduate-Diploma-in-Information-Technology.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2025/04/OPP_and_DPP_MPhil_PhD_Information_Technology-updated.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2025/04/Revised-OPP-PhD-IT-updated.pdf' },
  { faculty: 'Faculty of Computing', url: 'https://foc.nou.edu.ng/wp-content/uploads/sites/5/2026/02/OPP-and-DPP-NOUN-BSc-Cybersecurity-2024.pdf' },
  { faculty: 'Faculty of Education', url: 'https://foe.nou.edu.ng/wp-content/uploads/sites/11/2022/02/EDUCATION-Handbook-updated-June-28-2019.pdf' },
  { faculty: 'Faculty of Education', url: 'https://foe.nou.edu.ng/wp-content/uploads/sites/11/2022/11/DEPT-of-LIS-STUDENT-HANDBOOK-6.54.56-PM1-corrected-August-20221.pdf' },
  { faculty: 'Faculty of Health Sciences', url: 'https://fohs.nou.edu.ng/wp-content/uploads/sites/19/2021/01/FOHS-Student-Handbook.pdf' },
  { faculty: 'Faculty of Law', only: 'Bachelor of Law (LL.B)', url: 'https://fol.nou.edu.ng/wp-content/uploads/sites/18/2022/06/Faculty-of-Law-Students-Handbook-2018_2023.pdf' },
  { faculty: 'Faculty of Sciences', url: 'https://fos.nou.edu.ng/wp-content/uploads/sites/20/2022/04/FOS-Student-Handbook-updated-2019.pdf' },
  { faculty: 'Faculty of Management Sciences', url: 'https://fms.nou.edu.ng/wp-content/uploads/sites/10/2022/11/Public-Admin-Handbook.pdf' },
  { faculty: 'Faculty of Management Sciences', url: 'https://nou.edu.ng/sites/default/files/2019-06/FMS%20HANDBOOK.pdf' },
];

const Read = z.object({
  tables: z
    .array(
      z.object({
        programme: z.string().max(200),
        level: z.number().int().min(0).max(900).nullable().optional(),
        semester: z.number().int().min(0).max(3).nullable().optional(),
        rows: z.array(z.object({ code: z.string().max(12), title: z.string().max(200), credits: z.number().min(0).max(30).nullable().optional() })),
      }),
    )
    .default([]),
  described: z.array(z.object({ code: z.string().max(12), topics: z.array(z.string().max(140)).max(10) })).default([]),
  programmeAtEnd: z.string().max(200).default(''),
});
type Read = z.infer<typeof Read>;
type Chunk = Read & { from: number; to: number };

const CODE = /^([A-Z]{3})\s*-?\s*(\d{3})$/;
const tidy = (code: string) => {
  const m = CODE.exec(code.trim().toUpperCase());
  return m ? `${m[1]}${m[2]}` : '';
};

function pagesOf(pdf: string): string[] {
  const txt = pdf.replace(/\.pdf$/i, '.txt');
  if (!existsSync(txt)) execFileSync('pdftotext', ['-layout', pdf, txt]);
  return readFileSync(txt, 'utf8').split('\f');
}

/** One handbook, a few pages at a time, in order: a table often belongs to the programme named pages earlier. */
async function readHandbook(book: (typeof HANDBOOKS)[number]): Promise<Chunk[] | null> {
  const saved = join(DIR, `${createHash('sha1').update(book.url).digest('hex').slice(0, 16)}.json`);
  const state = readJson<{ url: string; done: boolean; chunks: Chunk[] }>(saved, { url: book.url, done: false, chunks: [] });
  if (state.done) return state.chunks;
  let pdf: string;
  try {
    pdf = await file(book.url);
  } catch (e) {
    log(`  handbook not read: ${e instanceof Error ? e.message : e}`);
    return null;
  }
  const pages = pagesOf(pdf);
  let at = state.chunks.length ? state.chunks[state.chunks.length - 1]!.to : 0;
  let current = state.chunks.length ? state.chunks[state.chunks.length - 1]!.programmeAtEnd : '';
  while (at < pages.length) {
    let to = at;
    let text = '';
    while (to < pages.length && (to === at || text.length + pages[to]!.length < 15_000)) text += `\n${pages[to++]}`;
    text = text.replace(/[ \t]{3,}/g, '   ').replace(/\n{3,}/g, '\n\n').slice(0, 24_000);
    let found: Read = { tables: [], described: [], programmeAtEnd: current };
    // A page with no course code on it has nothing for the model to read.
    if (/\b[A-Z]{3}\s?\d{3}\b/.test(text) || /\b[A-Z]{3}\b[^\n]*\n[^\n]*\b\d{3}\b/.test(text)) {
      const answer = await ask(
        WRITER,
        `handbook ${book.url.split('/').pop()!.slice(0, 40)} p${at + 1}`,
        `Below is text from pages ${at + 1}-${to} of an official student handbook of the National Open University of Nigeria (${book.faculty}), taken from a PDF, so table columns may be broken across lines (a course code such as "EDU 112" can appear as "EDU" on one line and "112" on the next).

The programme being described when these pages begin: ${current ? `"${current}"` : 'not known yet'}.

Extract only what the text states:
1. "tables": every list of a programme's courses. For each: "programme" (the degree programme it belongs to, named as the handbook names it, e.g. "B.Sc. Criminology and Security Studies", "M.Sc. Economics", "PGD Mass Communication"; use the programme given above when the pages continue it; "" if it cannot be told), "level" (100-900, or null), "semester" (1 or 2, or null) and "rows": each course's "code" (three letters and three digits, e.g. "CSS111"), "title" exactly as printed, and "credits" (credit units, or null).
2. "described": for every course whose content is described (a synopsis or course description after its code and title), "code" and "topics": 4 to 8 short topic phrases (2 to 8 words each) IN YOUR OWN WORDS naming what the course covers, in study order. Never copy a run of words from the description. Skip a course with no description.
3. "programmeAtEnd": the programme being described at the end of these pages ("" if none).

Do not invent codes, titles or courses. If the pages hold no course lists and no descriptions, return empty lists.

PAGES
${text}`,
        Read,
        '{"tables":[{"programme":"...","level":100,"semester":1,"rows":[{"code":"ABC101","title":"...","credits":2}]}],"described":[{"code":"ABC101","topics":["...","..."]}],"programmeAtEnd":"..."}',
        0.1,
        9000,
      );
      if (answer) {
        // Only codes whose letters and digits are both on these pages are kept, and no phrase lifted from them.
        const there = (code: string) => text.toUpperCase().includes(code.slice(0, 3)) && text.includes(code.slice(3));
        found = {
          tables: answer.tables
            .map((t) => ({ ...t, programme: clean(t.programme) || current, rows: t.rows.map((r) => ({ ...r, code: tidy(r.code), title: clean(r.title) })).filter((r) => r.code && there(r.code)) }))
            .filter((t) => t.rows.length),
          described: answer.described
            .map((d) => ({ code: tidy(d.code), topics: d.topics.map((p) => clean(p).replace(/[.;]$/, '')).filter((p) => p.length >= 3 && p.length <= 110 && p.split(/\s+/).length <= 12 && !lifted(p, text)) }))
            .filter((d) => d.code && there(d.code) && d.topics.length >= 3),
          programmeAtEnd: clean(answer.programmeAtEnd) || current,
        };
      }
    }
    current = found.programmeAtEnd;
    state.chunks.push({ ...found, from: at, to });
    writeJson(saved, state);
    at = to;
  }
  state.done = true;
  writeJson(saved, state);
  return state.chunks;
}

const Matches = z.object({ matches: z.array(z.object({ handbook: z.string(), id: z.string() })) });

export type Extra = {
  /** By programme id: its courses, by year and semester, and the handbook they came from. */
  programmes: Record<string, { courses: string[]; terms: NonNullable<Programme['terms']>; url: string }>;
  /** Programmes a handbook sets out that the official list does not name (a new degree, for instance). */
  added: Programme[];
  courses: { code: string; title: string; credits?: number; level?: number; semester?: number; url: string }[];
  outlines: Record<string, string[]>;
  notes: string[];
};
export const extraFile = (id: string) => join(WORK, 'catalog', `${id}.extra.json`);

export async function handbooks() {
  const catalog = readJson<Catalog | null>(catalogFile('noun-ng'), null);
  if (!catalog) throw new Error('Gather NOUN first: no catalogue in .schools/catalog/noun-ng.json');
  const read: { book: (typeof HANDBOOKS)[number]; chunks: Chunk[] }[] = [];
  const stopped = await pool(HANDBOOKS, 6, async (book) => {
    const chunks = await readHandbook(book);
    if (chunks) read.push({ book, chunks });
    log(`handbook ${book.url.split('/').pop()}: ${chunks ? `${chunks.reduce((n, c) => n + c.tables.reduce((m, t) => m + t.rows.length, 0), 0)} course rows, ${chunks.reduce((n, c) => n + c.described.length, 0)} described` : 'not read'}`);
  });
  if (stopped) return log('Out of money: stopped.');

  const known = new Map(catalog.courses.map((c) => [c.code, c]));
  const extra: Extra = { programmes: {}, added: [], courses: [], outlines: {}, notes: [] };
  const added = new Map<string, Extra['courses'][number]>();
  // Each handbook's programmes, by the name the handbook uses.
  for (const { book, chunks } of read.sort((a, b) => HANDBOOKS.indexOf(a.book) - HANDBOOKS.indexOf(b.book))) {
    const byName = new Map<string, { name: string; terms: Map<string, { year?: number; semester?: number; courses: string[] }> }>();
    for (const chunk of chunks) {
      for (const d of chunk.described) if (!extra.outlines[d.code]) extra.outlines[d.code] = d.topics.slice(0, 8);
      for (const t of chunk.tables) {
        for (const r of t.rows) {
          if (known.has(r.code) || added.has(r.code) || r.title.length < 4 || r.title.length > 150 || !/[A-Za-z]{3}/.test(r.title)) continue;
          const level = Number(r.code[3]) * 100;
          added.set(r.code, { code: r.code, title: titled(r.title), ...(r.credits && r.credits <= 12 && Number.isInteger(r.credits) && { credits: r.credits }), ...(level >= 100 && { level }), ...((t.semester === 1 || t.semester === 2) && { semester: t.semester }), url: book.url });
        }
        const programme = t.programme || book.only || '';
        if (!programme) continue;
        const key = slug(programme);
        if (!byName.has(key)) byName.set(key, { name: programme, terms: new Map() });
        const level = t.level && t.level >= 100 && t.level % 100 === 0 ? t.level : undefined;
        const semester = t.semester === 1 || t.semester === 2 ? t.semester : undefined;
        const year = level && level <= 600 ? level / 100 : undefined;
        const termKey = `${year ?? 0}/${semester ?? 0}`;
        const terms = byName.get(key)!.terms;
        if (!terms.has(termKey)) terms.set(termKey, { ...(year && { year }), ...(semester && { semester }), courses: [] });
        for (const r of t.rows) if ((known.has(r.code) || added.has(r.code)) && ![...terms.values()].some((x) => x.courses.includes(r.code))) terms.get(termKey)!.courses.push(r.code);
      }
    }
    const found = [...byName.values()].map((p) => ({ name: p.name, terms: [...p.terms.values()].filter((t) => t.courses.length) })).filter((p) => p.terms.reduce((n, t) => n + t.courses.length, 0) >= 5);
    if (!found.length) continue;
    // Which listed programme each one is: the same faculty's programmes first, then any.
    const cacheFile = join(DIR, `${createHash('sha1').update(book.url).digest('hex').slice(0, 16)}.match.json`);
    let matches = readJson<{ handbook: string; id: string }[] | null>(cacheFile, null);
    if (!matches) {
      const listed = catalog.programmes.filter((p) => p.faculty === book.faculty);
      const answer = await ask(
        WRITER,
        `handbook match ${book.url.split('/').pop()!.slice(0, 40)}`,
        `A student handbook of the National Open University of Nigeria (${book.faculty}) lists courses for these programmes:
${found.map((p) => `- "${p.name}" (course codes such as ${p.terms.flatMap((t) => t.courses).slice(0, 6).join(', ')})`).join('\n')}

The university's official list has these programmes ("id": name):
${(listed.length ? listed : catalog.programmes).map((p) => `- "${p.id}": ${p.name} (${p.award})`).join('\n')}

Match each handbook programme to the ONE listed programme that is the same degree in the same subject (same award: B.Sc. is a bachelor's, PGD a postgraduate diploma, M.Sc./M.A./M.Ed./MBA a master's, Ph.D. a doctorate; NOUN course numbers 1xx-5xx are bachelor's, 7xx postgraduate diploma, 8xx master's, 9xx doctorate). Leave a handbook programme out if no listed programme is clearly the same.`,
        Matches,
        '{"matches":[{"handbook":"name as given above","id":"listed-programme-id"}]}',
        0.1,
        3000,
      );
      matches = answer?.matches ?? [];
      writeJson(cacheFile, matches);
    }
    for (const m of matches) {
      const from = found.find((p) => p.name === m.handbook);
      const to = catalog.programmes.find((p) => p.id === m.id);
      if (!from || !to || extra.programmes[to.id]) continue;
      const codes = from.terms.flatMap((t) => t.courses);
      // The award must fit the course numbers: a master's programme is not given first-degree courses.
      const band = (c: string) => (Number(c[3]) <= 5 ? 'bachelor' : Number(c[3]) === 7 ? 'postgraduate-diploma' : Number(c[3]) === 8 ? 'master' : 'doctorate');
      const fitting = codes.filter((c) => band(c) === to.award || (to.award === 'doctorate' && band(c) === 'master') || (to.award === 'master' && band(c) === 'doctorate')).length;
      if (!['certificate', 'diploma', 'foundation'].includes(to.award) && fitting < codes.length * 0.6) {
        extra.notes.push(`"${from.name}" in ${book.url} was not put on "${to.name}": its course numbers are for another award.`);
        continue;
      }
      extra.programmes[to.id] = { courses: codes, terms: from.terms, url: book.url };
    }
    // A programme the official list does not name at all is added, unless a listed programme of the
    // same award is on the same subject (then the handbook is an older copy of it).
    const subject = (name: string) => slug(name).split('-').filter((w) => !/^(b|m|a|sc|bsc|msc|ba|ma|ed|hons|honours|in|of|and|with|the|dpp|opp|bachelor|master|science|arts|lis|blis|pgd|phd)$/.test(w)).sort().join(' ');
    for (const from of found) {
      const award = awardOf(from.name);
      const codes = from.terms.flatMap((t) => t.courses);
      if (matches.some((m) => m.handbook === from.name) || !award || codes.length < 20) continue;
      const id = slug(from.name);
      if (catalog.programmes.some((p) => p.id === id || (p.award === award && subject(p.name) === subject(from.name))) || extra.added.some((p) => p.id === id)) continue;
      const terms = from.terms.filter((t) => t.year || t.semester);
      extra.added.push({ id, name: from.name, award, faculty: book.faculty, url: book.url, courses: codes, ...(terms.length && { terms }) });
    }
    log(`handbook ${book.url.split('/').pop()}: ${found.length} programmes with course lists, ${matches.length} matched to the official list`);
  }
  extra.courses = [...added.values()];
  writeJson(extraFile('noun-ng'), extra);
  // Outlines from the handbooks join the ones made from the faculty pages (which stay as they are).
  const outlines = readJson<Record<string, string[]>>(outlineFile('noun-ng'), {});
  let more = 0;
  for (const [code, topics] of Object.entries(extra.outlines))
    if (!outlines[code] && (known.has(code) || added.has(code))) {
      outlines[code] = topics;
      more++;
    }
  writeJson(outlineFile('noun-ng'), outlines);
  const empty = catalog.programmes.filter((p) => !p.courses.length);
  log(`handbooks (${TODAY}): ${extra.added.length} programmes added, ${Object.keys(extra.programmes).length} programmes given courses (${empty.filter((p) => extra.programmes[p.id]).length} of the ${empty.length} that had none), ${extra.courses.length} new course codes, ${more} more outlines`);
}
