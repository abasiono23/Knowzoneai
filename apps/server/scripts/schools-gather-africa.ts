/**
 * Course lists for the African open universities that had none: UNISA, OUT, ZOU, OUK, ZAOU, OUM, BOU and
 * OUS. Reads PUBLIC catalogue pages only (never a login or a student portal), politely and once (every
 * page is kept in .schools/raw/africa/), keeps the facts (programmes, course codes, titles, credits, year
 * and semester) and writes data/schools/<id>.json for these eight schools and nothing else.
 *
 * A code is kept only when it stands in the page it was read from; nothing is made up. Where a page is
 * plain prose (BOU) a Vultr model lists the courses and a second model checks the list; both are then
 * held against the page text. Official descriptions never reach data/: a model turns them into short
 * topic phrases in our own words (`outline`). Paid calls go in the shared ledger with "who":"africa" and
 * stop at this job's share ($5) or at the shared cap, whichever comes first.
 *
 * Run from apps/server:
 *   npx tsx scripts/schools-gather-africa.ts                      # all eight
 *   npx tsx scripts/schools-gather-africa.ts --schools ouk-ke,zou-zw
 *   npx tsx scripts/schools-gather-africa.ts --no-paid            # no model calls at all
 *   npx tsx scripts/schools-gather-africa.ts --offline --no-paid  # rebuild from the pages already kept
 *   (--force lets a run that found much less than is published replace the published file)
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import * as cheerio from 'cheerio';
import { z } from 'zod';

import { OutOfMoney, RAW, Refused, SHARE, ask, canSpend, fetchPdfText, fetchRaw, fetchText, log, readJson, spentHere } from './schools-africa-lib.js';

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const ONLY = flag('schools')?.split(',');
const PAID = !args.includes('--no-paid');
const TODAY = flag('today') ?? new Date().toISOString().slice(0, 10);
const WRITER = 'deepseek-v4.1-flash-1017';
const CHECKER = 'qwen3.8-27b';
const DATA = resolve(import.meta.dirname, '../data/schools');
for (const dir of ['catalog', 'outlines']) mkdirSync(join(RAW, dir), { recursive: true });
const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);

const AWARDS = ['certificate', 'diploma', 'foundation', 'bachelor', 'postgraduate-diploma', 'master', 'doctorate'] as const;
type Award = (typeof AWARDS)[number];
type Term = { year?: number; semester?: number; courses: string[] };
type Programme = { id: string; name: string; award: Award; faculty?: string; url?: string; courses: string[]; terms?: Term[] };
/** A course as gathered. `synopsis` is the official text: work folder only, never in data/. */
type Found = { code: string; title: string; credits?: number; level?: number; semester?: number; url?: string; synopsis?: string };
type Catalog = { source: string; catalogueUrl?: string; programmes: Programme[]; courses: Found[]; notes: string[]; sources: string[]; status: 'done' | 'partial' | 'blocked' };

// ─── Text ─────────────────────────────────────────────────────────────────────

const clean = (text: string) =>
  text
    .replace(/&nbsp;| /g, ' ')
    .replace(/&amp;|&#0?38;/g, '&')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with', 'by']);
const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/i;
/** A title shouted in capitals, written as a title. Titles already in mixed case are left alone. */
function titled(text: string) {
  const t = clean(text).replace(/\s*[:;,.-]+$/, '');
  if (/[a-z]/.test(t)) return t;
  return t
    .toLowerCase()
    .split(' ')
    .map((w, i) => (ROMAN.test(w) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w.replace(/(^|[-/(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())))
    .join(' ');
}
/** A programme name printed in capitals, written as a name; a short form in brackets stays in capitals. */
const named = (text: string) => (/[a-z]/.test(text) ? clean(text) : titled(text).replace(/([([])([A-Za-z.&-]{2,12})([)\]])/g, (_, a: string, b: string, c: string) => a + b.toUpperCase() + c));
const slug = (text: string) =>
  clean(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const CODE = /^[A-Z0-9][A-Z0-9.&-]{1,23}$/;
const normCode = (raw: string) => raw.replace(/\s+/g, '').toUpperCase();

/** The kind of award a programme's name says it is; undefined when the name doesn't say. */
function awardOf(name: string): Award | undefined {
  const n = ` ${name.toLowerCase().replace(/\./g, '').replace(/[()/,-]/g, ' ').replace(/\s+/g, ' ')} `;
  if (/\b(phd|dphil|d phil|doctor|doctorate|doctoral|edd|dba)\b/.test(n)) return 'doctorate';
  if (/\b(pgd|pgde|pgce|postgraduate diploma|post graduate diploma|pg diploma|graduate diploma|postgraduate certificate|post graduate certificate|higher diploma)\b/.test(n)) return 'postgraduate-diploma';
  if (/\b(msc|m sc|ma|m a|med|m ed|mba|emba|mpa|mph|llm|ll m|mphil|m phil|master|masters|master's|magister|mtech|mcom|msw)\b/.test(n)) return 'master';
  if (/\b(bsc|b sc|ba|b a|bed|b ed|llb|ll b|bachelor|bachelor's|bcom|bba|btech|beng|bsw|honours|hons)\b/.test(n)) return 'bachelor';
  if (/\b(foundation|access|bridging)\b/.test(n)) return 'foundation';
  if (/\bdiploma\b/.test(n)) return 'diploma';
  if (/\b(certificate|cert)\b/.test(n)) return 'certificate';
  return undefined;
}

/** A page's readable text, one block per line, without menus, scripts or the footer. */
function pageText(html: string, keep = 'body') {
  const $ = cheerio.load(html);
  $('script,style,noscript,nav,header,footer,form,svg').remove();
  $('br').replaceWith('\n');
  $('p,div,li,tr,h1,h2,h3,h4,h5,h6,table,ul,ol,section,td,th').each((_, el) => {
    $(el).append('\n');
  });
  return $(keep)
    .text()
    .split('\n')
    .map((l) => clean(l))
    .filter(Boolean)
    .join('\n');
}

const NUMBER: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, i: 1, ii: 2, iii: 3, iv: 4, first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
const numberOf = (word: string | undefined) => (word ? (/^\d$/.test(word) ? Number(word) : NUMBER[word.toLowerCase()]) : undefined);
/** "YEAR ONE SEMESTER TWO", "Level 2.1", "Semester 1": what a heading says about where courses fall. */
function placeOf(text: string): { year?: number; semester?: number } {
  const t = clean(text);
  const year = numberOf(/\b(?:year|level|part|stage)\s*[:-]?\s*(\d|one|two|three|four|five|six|i{1,3}|iv)\b/i.exec(t)?.[1]) ?? numberOf(/\b(first|second|third|fourth|fifth)\s+(?:year|level)\b/i.exec(t)?.[1]);
  const semester = numberOf(/\b(?:semester|term)\s*[:-]?\s*(\d|one|two|three|four|i{1,3})\b/i.exec(t)?.[1]) ?? numberOf(/\b(first|second|third)\s+semester\b/i.exec(t)?.[1]);
  return { ...(year && year <= 8 && { year }), ...(semester && semester <= 4 && { semester }) };
}

/** Collects courses and the programmes that list them; a course seen twice keeps its first full record. */
class Book {
  courses = new Map<string, Found>();
  programmes: Programme[] = [];
  private mixed = new Set<string>();
  private mixedSemester = new Set<string>();
  add(c: Found) {
    if (!CODE.test(c.code) || c.title.length < 2) return false;
    const title = c.title.slice(0, 200);
    const old = this.courses.get(c.code);
    if (!old) this.courses.set(c.code, { ...c, title });
    else {
      if (old.credits === undefined && c.credits !== undefined) old.credits = c.credits;
      // Level and semester are kept only while every programme that lists the course puts it in the same place.
      if (c.level !== undefined && old.level !== undefined && c.level !== old.level) this.mixed.add(c.code);
      if (c.semester !== undefined && old.semester !== undefined && c.semester !== old.semester) {
        delete old.semester;
        this.mixedSemester.add(c.code);
      }
      if (old.level === undefined && c.level !== undefined && !this.mixed.has(c.code)) old.level = c.level;
      if (old.semester === undefined && c.semester !== undefined && !this.mixedSemester.has(c.code)) old.semester = c.semester;
      if (this.mixed.has(c.code)) {
        delete old.level;
        delete old.semester;
      }
      if (!old.synopsis && c.synopsis) old.synopsis = c.synopsis;
    }
    return true;
  }
  /** `placed`: each course with the year and semester the programme page puts it in. */
  programme(p: Omit<Programme, 'id' | 'courses' | 'terms'> & { id?: string }, placed: { code: string; year?: number; semester?: number }[]) {
    let id = p.id ?? slug(p.name);
    if (!id) return;
    for (let n = 2; this.programmes.some((x) => x.id === id); n++) id = `${p.id ?? slug(p.name)}-${n}`;
    const codes = [...new Set(placed.map((x) => x.code).filter((c) => this.courses.has(c)))];
    const terms: Term[] = [];
    for (const x of placed) {
      if (!this.courses.has(x.code) || (x.year === undefined && x.semester === undefined)) continue;
      let term = terms.find((t) => t.year === x.year && t.semester === x.semester);
      if (!term) terms.push((term = { ...(x.year !== undefined && { year: x.year }), ...(x.semester !== undefined && { semester: x.semester }), courses: [] }));
      if (!term.courses.includes(x.code)) term.courses.push(x.code);
    }
    terms.sort((a, b) => (a.year ?? 99) - (b.year ?? 99) || (a.semester ?? 99) - (b.semester ?? 99));
    const { id: _id, ...rest } = p;
    this.programmes.push({ id, ...rest, courses: codes, ...(terms.length > 0 && { terms }) });
  }
}

/** A page, or null (with a note) when the site refuses it. */
async function tryText(url: string, notes: string[], gapMs?: number) {
  try {
    return await fetchText(url, gapMs);
  } catch (e) {
    notes.push(e instanceof Error ? e.message : String(e));
    return null;
  }
}

// ─── Tables of courses (ZOU and any page that prints its plan as a table) ─────

/** Rows of a course table: the cell that is a code, the title beside it, credits, and the year and semester from the heading rows above. */
function tableCourses($: cheerio.CheerioAPI, codeLike: RegExp) {
  const out: { code: string; title: string; credits?: number; year?: number; semester?: number }[] = [];
  $('table').each((_, table) => {
    let place: { year?: number; semester?: number } = {};
    let titleCol = -1;
    let creditCol = -1;
    $(table)
      .find('tr')
      .each((__, tr) => {
        const cells = $(tr).find('td,th').toArray().map((c) => clean($(c).text()));
        const at = cells.findIndex((c) => codeLike.test(c));
        if (at < 0) {
          const line = cells.join(' ');
          if (/\bcode\b/i.test(line) && cells.length >= 2) {
            titleCol = cells.findIndex((c) => /course|module|title|name|description/i.test(c) && !/code|status|credit/i.test(c));
            creditCol = cells.findIndex((c) => /credit|units?\b/i.test(c));
            return;
          }
          const p = placeOf(line);
          if (p.year !== undefined) place = { year: p.year, ...(p.semester !== undefined && { semester: p.semester }) };
          else if (p.semester !== undefined) place = { ...(place.year !== undefined && { year: place.year }), semester: p.semester };
          return;
        }
        const others = cells.map((c, i) => ({ c, i })).filter(({ c, i }) => i !== at && /[A-Za-z]{3}/.test(c) && !/^(core|elective|compulsory|optional|required|exemption|none|n\/a)$/i.test(c) && !codeLike.test(c));
        const title = (titleCol >= 0 && titleCol !== at && others.find((o) => o.i === titleCol)?.c) || others.sort((a, b) => b.c.length - a.c.length)[0]?.c;
        if (!title) return;
        const credit = creditCol >= 0 && /^\d{1,3}$/.test(cells[creditCol] ?? '') ? Number(cells[creditCol]) : cells.map((c) => (/^\d{1,3}$/.test(c) ? Number(c) : NaN)).find((n) => n >= 1 && n <= 240);
        out.push({ code: normCode(cells[at]!), title: titled(title), ...(credit && credit >= 1 && credit <= 240 && { credits: credit }), ...place });
      });
  });
  return out;
}

// ─── Open University of Kenya ─────────────────────────────────────────────────

/**
 * ouk.ac.ke: every programme page carries its course units (code, title, "Year 1 Semester 2") in the
 * page's own data, which is what the visitor sees under "Structure".
 */
async function ouk(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const origin = 'https://ouk.ac.ke';
  const links = new Map<string, string>();
  for (const list of [`${origin}/programmes`, `${origin}/programmes?level=Undergraduate`, `${origin}/programmes?level=Postgraduate`]) {
    const html = await tryText(list, notes);
    if (!html) continue;
    sources.push(list);
    const $ = cheerio.load(html);
    $('a[href^="/programmes/"], a[href^="https://ouk.ac.ke/programmes/"]').each((_, a) => {
      const href = new URL($(a).attr('href')!, origin).href.replace(/[#?].*$/, '');
      if (/\/programmes\/[a-z0-9-]+$/.test(href) && !links.has(href)) links.set(href, clean($(a).text()).replace(/View details$/i, '').trim());
    });
  }
  log(`ouk: ${links.size} programme pages`);
  for (const [url, linkText] of links) {
    const html = await tryText(url, notes);
    if (!html) continue;
    const $ = cheerio.load(html);
    const name = clean($('h1').first().text()) || linkText;
    const data = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]!) as string).join('');
    const placed: { code: string; year?: number; semester?: number }[] = [];
    const start = data.indexOf('"units":[');
    if (start >= 0) {
      // The array is plain JSON: read to its closing bracket.
      let depth = 0;
      let end = -1;
      let inString = false;
      for (let i = start + 8; i < data.length; i++) {
        const ch = data[i];
        if (inString) {
          if (ch === '\\') i++;
          else if (ch === '"') inString = false;
        } else if (ch === '"') inString = true;
        else if (ch === '[') depth++;
        else if (ch === ']' && --depth === 0) {
          end = i;
          break;
        }
      }
      try {
        const units = JSON.parse(data.slice(start + 8, end + 1)) as { unit_code?: string; title?: string; credits?: number | string | null; year_level?: string | null; status?: string }[];
        for (const u of units) {
          if (!u.unit_code || !u.title) continue;
          const code = normCode(u.unit_code);
          const place = placeOf(u.year_level ?? '');
          const credits = Number(u.credits);
          if (book.add({ code, title: titled(u.title), ...(credits >= 1 && credits <= 240 && { credits }), ...(place.year && { level: place.year }), ...(place.semester && { semester: place.semester }), url })) placed.push({ code, ...place });
        }
      } catch {
        notes.push(`${url}: the course units could not be read`);
      }
    }
    const award = awardOf(name);
    if (!award) {
      notes.push(`${url}: "${name}" does not say what award it is; left out`);
      continue;
    }
    const faculty = /"school":\{"id":"[^"]+","name":"([^"]+)"/.exec(data)?.[1];
    book.programme({ name, award, ...(faculty && { faculty: clean(faculty) }), url }, placed);
    sources.push(url);
    if (!placed.length) notes.push(`${url}: no course units published yet`);
  }
  return { source: `Programme pages on ouk.ac.ke (each lists its course units by year and semester), read ${TODAY}`, catalogueUrl: `${origin}/programmes`, programmes: book.programmes, courses: [...book.courses.values()], notes, sources, status: book.courses.size ? 'done' : 'blocked' };
}

// ─── Zimbabwe Open University ─────────────────────────────────────────────────

const ZOU_CODE = /^[A-Z]{2,6}\s?-?\s?\d{3,4}[A-Z]?$/;
/** zou.ac.zw: programme pages (found through the site map) print the study plan as a table with course codes. */
async function zou(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const pages: string[] = [];
  for (let n = 1; n <= 4; n++) {
    let xml: string;
    try {
      xml = await fetchText(`https://www.zou.ac.zw/wp-sitemap-posts-page-${n}.xml`);
    } catch {
      break;
    }
    pages.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.trim()));
  }
  log(`zou: ${pages.length} pages in the site map`);
  const skip = /(campus|contact|staff|gallery|careers|terms-and-conditions|portfolio|wishlist|apply|store|library|src|radio|report|strategic|council|leadership|event|draft|email|professor|\/dr-|\/mr-|\/mrs-|\/prof-|photo|scholarship|about|vacanc|privacy|news|harare|manicaland|mashonaland|matabeleland|matebeleland|midlands|masvingo|bulawayo)/i;
  // Faculty and department pages say which faculty a programme belongs to.
  const facultyOf = new Map<string, string>();
  const key = (u: string) => new URL(u).pathname.replace(/\/+$/, '');
  const htmlOf = new Map<string, string>();
  for (const url of pages) {
    if (skip.test(new URL(url).pathname) || new URL(url).pathname === '/') continue;
    const html = await tryText(url, notes);
    if (html) htmlOf.set(url, html);
  }
  const content = (html: string) => {
    const $ = cheerio.load(html);
    $('script,style,nav,header,footer,.widget,aside').remove();
    return $;
  };
  const linksOf = (html: string) => {
    const $ = content(html);
    return [...new Set($('a[href]').toArray().map((a) => $(a).attr('href')!).filter((h) => /^https?:\/\/(www\.)?zou\.ac\.zw\//.test(h)).map(key))];
  };
  const titleOf = (html: string) => clean(cheerio.load(html)('title').text()).replace(/\s*[-|\u2013]\s*ZOU\s*$/i, '');
  const urlOf = new Map([...htmlOf.keys()].map((u) => [key(u), u]));
  // Faculty page -> department pages -> programme pages.
  const programmePages = new Set<string>();
  for (const f of [...htmlOf.keys()].filter((u) => /\/(faculty|facaulty)-/.test(u))) {
    const name = titleOf(htmlOf.get(f)!).replace(/^faculty/, 'Faculty');
    if (!/^faculty of/i.test(name)) continue;
    for (const dept of linksOf(htmlOf.get(f)!)) {
      if (/\/(faculty|facaulty)-|wp-login/.test(dept) || !urlOf.has(dept)) continue;
      if (!facultyOf.has(dept)) facultyOf.set(dept, name);
      for (const prog of linksOf(htmlOf.get(urlOf.get(dept)!)!)) {
        if (/\/(faculty|facaulty)-|wp-login/.test(prog) || !urlOf.has(prog)) continue;
        if (!facultyOf.has(prog)) facultyOf.set(prog, name);
        programmePages.add(prog);
      }
    }
  }
  const seen = new Set<string>();
  const bare: { name: string; award: Award; url: string }[] = [];
  for (const [url, html] of htmlOf) {
    const $ = content(html);
    const rows = tableCourses($, ZOU_CODE);
    const name = named(clean($('h1').first().text()) || titleOf(html));
    const award = awardOf(name);
    if (rows.length < 4) {
      // A programme page with no study plan on it: the programme is listed, without courses.
      if (award && programmePages.has(key(url)) && !/^department|^faculty/i.test(name)) bare.push({ name, award, url });
      continue;
    }
    const placed: { code: string; year?: number; semester?: number }[] = [];
    for (const r of rows) {
      if (book.add({ code: r.code, title: r.title, ...(r.credits && { credits: r.credits }), ...(r.year && { level: r.year }), ...(r.semester && { semester: r.semester }), url })) placed.push({ code: r.code, ...(r.year && { year: r.year }), ...(r.semester && { semester: r.semester }) });
    }
    if (!award) {
      notes.push(`${url}: "${name}" does not say what award it is; its ${placed.length} courses are kept, the programme is left out`);
      continue;
    }
    // The same programme published at two addresses is one programme.
    const fingerprint = [...new Set(placed.map((x) => x.code))].sort().join(' ');
    if (seen.has(fingerprint) || seen.has(slug(name))) continue;
    seen.add(fingerprint).add(slug(name));
    const faculty = facultyOf.get(key(url));
    book.programme({ name, award, ...(faculty && { faculty }), url }, placed);
    sources.push(url);
  }
  for (const p of bare) {
    // "Honours in Media Studies" is "Bachelor of Arts Honours in Media Studies" again, without its plan.
    const short = squash(p.name.replace(/\s*\([^()]*\)\s*/g, ' '));
    if (seen.has(slug(p.name)) || book.programmes.some((x) => squash(x.name).includes(short) || short.includes(squash(x.name.replace(/\s*[([][^()[\]]*[)\]]\s*/g, ' '))))) continue;
    seen.add(slug(p.name));
    const faculty = facultyOf.get(key(p.url));
    book.programme({ name: p.name, award: p.award, ...(faculty && { faculty }), url: p.url }, []);
    sources.push(p.url);
  }
  return { source: `Programme pages on zou.ac.zw (study plans with course codes and credit points), read ${TODAY}`, catalogueUrl: 'https://www.zou.ac.zw/programs/', programmes: book.programmes, courses: [...book.courses.values()], notes, sources, status: book.courses.size ? 'partial' : 'blocked' };
}

// ─── Botswana Open University ─────────────────────────────────────────────────

const Listed = z.object({
  courses: z.array(z.object({ code: z.string().max(30), title: z.string().max(220), year: z.number().int().min(1).max(8).nullable().optional(), semester: z.number().int().min(1).max(4).nullable().optional(), credits: z.number().min(1).max(240).nullable().optional() })).max(200),
});
const Wrong = z.object({ wrong: z.array(z.string().max(30)).max(200) });
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Courses a model reads out of a page of prose, kept only when (1) the code stands in the page, (2) the
 * title stands in the page, and (3) a second model, shown the page and the list, does not call the pair wrong.
 */
async function modelCourses(school: string, url: string, text: string, notes: string[]) {
  const cacheFile = join(RAW, 'catalog', `model-${school}-${slug(new URL(url).pathname)}.json`);
  const cached = readJson<z.infer<typeof Listed> | null>(cacheFile, null);
  if (cached) return cached.courses;
  if (!PAID || !canSpend()) {
    notes.push(`${url}: not read by the model (no paid calls)`);
    return null;
  }
  const body = text.slice(0, 24_000);
  const answer = await ask(
    WRITER,
    `extract ${school} ${new URL(url).pathname.slice(-40)}`,
    `Below is the text of a public programme page from a university. List every course (module) it names that has a COURSE CODE printed next to it, exactly as printed. Copy codes and titles character for character; never guess, repair or invent a code, and leave out any course that has no code in the text. Give the year of study and the semester the page puts each course in when it says so, and credits when printed; otherwise null.\n\n---\n${body}\n---`,
    Listed,
    '{"courses":[{"code":"ABC123","title":"Course title","year":1,"semester":1,"credits":null}]}',
  );
  if (!answer) {
    notes.push(`${url}: the model gave no usable list`);
    return null;
  }
  const flat = squash(body);
  let kept = answer.courses.filter((c) => /\d/.test(c.code) && CODE.test(normCode(c.code)) && flat.includes(squash(c.code)) && flat.includes(squash(c.title)) && squash(c.title).length >= 4);
  if (kept.length && canSpend()) {
    const check = await ask(
      CHECKER,
      `check ${school} ${new URL(url).pathname.slice(-40)}`,
      `A list of courses was copied from the page text below. Name the codes of entries that are WRONG: the code is not printed in the text, or it is printed next to a different title than the one listed. If all are right, answer with an empty list.\n\nList:\n${kept.map((c) => `${c.code} = ${c.title}`).join('\n')}\n\n---\n${body}\n---`,
      Wrong,
      '{"wrong":["ABC123"]}',
      2000,
    );
    if (!check) {
      notes.push(`${url}: the check gave no answer; the list is left out`);
      return null;
    }
    const wrong = new Set(check.wrong.map(normCode));
    if (wrong.size) notes.push(`${url}: the check refused ${[...wrong].join(', ')}`);
    kept = kept.filter((c) => !wrong.has(normCode(c.code)));
  }
  writeJson(cacheFile, { courses: kept });
  return kept;
}

/** bou.ac.bw: each faculty page lists its programmes; a programme page names its courses in prose, most with a code in brackets. */
async function bou(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const origin = 'https://www.bou.ac.bw';
  const faculties = ['faculty-of-education', 'faculty-of-business-management-studies', 'faculty-of-science-technology', 'faculty-of-social-sciences', 'centre-for-graduate-studies'];
  const progs = new Map<string, { name: string; faculty: string }>();
  for (const f of faculties) {
    const url = `${origin}/index.php/study-at-bou/faculties/${f}`;
    const html = await tryText(url, notes);
    if (!html) continue;
    sources.push(url);
    const $ = cheerio.load(html);
    const faculty = clean($('title').text()).replace(/\s*[-|].*$/, '') || titled(f.replace(/-/g, ' '));
    $('.sppb-addon-module ul.mod-menu a[href], #sp-component ul.mod-menu a[href]').each((_, a) => {
      const href = new URL($(a).attr('href')!, origin).href;
      const name = clean($(a).text());
      if (/all-programmes|study-at-bou|\.pdf$/i.test(href) || !name || /^all programmes$/i.test(name) || !href.startsWith(origin)) return;
      if (!progs.has(href)) progs.set(href, { name, faculty });
    });
  }
  log(`bou: ${progs.size} programme pages`);
  for (const [url, p] of progs) {
    const html = await tryText(url, notes);
    if (!html) continue;
    const text = pageText(html, '#sp-component, #sp-main-body, body');
    const award = awardOf(p.name);
    const listed = /\([A-Z]{2,5}\s?\d{3,4}\)|\b[A-Z]{3,5}\s?\d{3,4}\b/.test(text) ? await modelCourses('bou-bw', url, text, notes) : [];
    const placed: { code: string; year?: number; semester?: number }[] = [];
    const lines = text.split('\n');
    for (const c of listed ?? []) {
      const code = normCode(c.code);
      // Year and semester are kept only when the headings above the course on the page say the same as the model.
      const at = lines.findIndex((l) => squash(l).includes(squash(c.code)));
      const seen: { year?: number; semester?: number } = {};
      for (let n = at; n >= 0 && seen.year === undefined; n--) {
        // On the course's own line only what stands before the code counts.
        const line = n === at ? lines[n]!.slice(0, Math.max(0, lines[n]!.toUpperCase().indexOf(c.code.toUpperCase().slice(0, 3)))) : lines[n]!;
        const here = placeOf(line);
        if (seen.semester === undefined && here.semester !== undefined) seen.semester = here.semester;
        if (here.year !== undefined) seen.year = here.year;
      }
      const year = c.year && seen.year === c.year ? c.year : undefined;
      const semester = year && c.semester && seen.semester === c.semester ? c.semester : undefined;
      // No credits here: the pages print none beside the codes.
      if (book.add({ code, title: titled(c.title.replace(/\s*\(\s*$/, '')), ...(year && { level: year }), ...(semester && { semester }), url })) placed.push({ code, ...(year && { year }), ...(semester && { semester }) });
    }
    if (!award) {
      notes.push(`${url}: "${p.name}" does not say what award it is; left out`);
      continue;
    }
    book.programme({ name: p.name, award, faculty: p.faculty, url }, placed);
    sources.push(url);
    if (!placed.length) notes.push(`${url}: no course codes on the page`);
  }
  return { source: `Faculty and programme pages on bou.ac.bw, read ${TODAY}; only courses printed with a code are listed`, catalogueUrl: `${origin}/index.php/all-programmes`, programmes: book.programmes, courses: [...book.courses.values()], notes, sources, status: 'partial' };
}

// ─── Open University of Mauritius ─────────────────────────────────────────────

/** open.ac.mu: the programme lists by level. Programme pages name their modules but print no module codes, so no courses are listed. */
async function oum(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const levels: [string, Award | undefined, Award | undefined][] = [
    ['foundation', 'foundation', 'foundation'],
    ['undergraduate', undefined, 'bachelor'],
    ['postgraduate', undefined, 'master'],
    ['doctorate', 'doctorate', 'doctorate'],
  ];
  for (const [level, force, otherwise] of levels) {
    const url = `https://open.ac.mu/${level}/`;
    const html = await tryText(url, notes);
    if (!html) continue;
    sources.push(url);
    const $ = cheerio.load(html);
    let targets: { class: string; url: string }[] = [];
    try {
      targets = JSON.parse(/et_link_options_data\s*=\s*(\[.*?\]);/s.exec(html)?.[1] ?? '[]') as typeof targets;
    } catch {
      notes.push(`${url}: programme links could not be read`);
    }
    const foundation: { code: string }[] = [];
    for (const t of targets) {
      const el = $(`.${t.class}`).first();
      const beside = clean(el.parent().text());
      // The programme's own code ("OUbs037") stands under or after its name.
      const ouCode = /\bOU[a-z]{2}\d{3}[A-Z]?\b/i.exec(beside)?.[0];
      const name = clean(clean(el.text()).replace(ouCode ?? '\u0000', ''));
      if (!name || !t.url.startsWith('https://open.ac.mu/') || /not on offer/i.test(beside) || el.closest('footer, #main-footer, .et-l--footer').length) continue;
      if (level === 'foundation') {
        // The foundation programme's courses, each with its code.
        if (ouCode && book.add({ code: normCode(ouCode), title: name, url: t.url })) foundation.push({ code: normCode(ouCode) });
        continue;
      }
      if (!ouCode && !awardOf(name)) continue;
      const named = awardOf(name);
      const award = force ?? (level === 'postgraduate' && (named === 'certificate' || named === 'diploma') ? 'postgraduate-diploma' : named) ?? otherwise;
      if (!award) continue;
      book.programme({ name, award, url: t.url }, []);
    }
    if (foundation.length) book.programme({ name: 'Foundation Programme', award: 'foundation', url }, foundation);
  }
  if (book.programmes.length) notes.push('Degree programme pages list module titles by year and semester but print no module codes, so only the foundation courses (which have codes) are stored as courses.');
  return { source: `Programme lists on open.ac.mu, read ${TODAY}; degree pages print module titles without module codes, so they are listed as programmes only`, catalogueUrl: 'https://open.ac.mu/academics/', programmes: book.programmes, courses: [...book.courses.values()], notes, sources, status: book.programmes.length ? 'partial' : 'blocked' };
}

// ─── Open University of Sudan ─────────────────────────────────────────────────

const Names = z.object({ names: z.array(z.object({ n: z.number().int(), english: z.string().min(2).max(160) })) });
const Doubts = z.object({ wrong: z.array(z.number().int()) });
/** ous.edu.sd (Arabic): programme pages give the degree, college and credit hours, and no course list. */
async function ous(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const origin = 'https://ous.edu.sd';
  const links = new Set<string>();
  for (let pageNo = 1; pageNo <= 12; pageNo++) {
    const url = pageNo === 1 ? `${origin}/ar/programs` : `${origin}/ar/programs?page=${pageNo}`;
    const html = await tryText(url, notes);
    if (!html) break;
    const before = links.size;
    const $ = cheerio.load(html);
    $('a[href*="/ar/programs/"]').each((_, a) => {
      links.add(new URL($(a).attr('href')!, origin).href.replace(/[#?].*$/, ''));
    });
    sources.push(url);
    if (links.size === before) break;
  }
  log(`ous: ${links.size} programme pages`);
  const found: { url: string; name: string; degree: string; college: string }[] = [];
  for (const url of links) {
    const html = await tryText(url, notes);
    if (!html) continue;
    const lines = pageText(html).split('\n');
    const after = (label: string) => {
      const i = lines.indexOf(label);
      return i >= 0 ? (lines[i + 1] ?? '') : '';
    };
    const name = clean(cheerio.load(html)('h1').first().text());
    const [degree, college] = [after('الدرجة العلمية'), after('الكلية')];
    if (name && degree) found.push({ url, name, degree, college });
    else notes.push(`${url}: no programme name or degree on the page`);
  }
  const awardAr = (d: string): Award | undefined => (/دكتوراه/.test(d) ? 'doctorate' : /ماجستير/.test(d) ? 'master' : /دبلوم عال|الدبلوم العالي|دبلوم فوق/.test(d) ? 'postgraduate-diploma' : /بكالوريوس/.test(d) ? 'bachelor' : /دبلوم/.test(d) ? 'diploma' : /شهادة/.test(d) ? 'certificate' : undefined);
  // English names: a model translates, a second one is asked which translations are wrong.
  const cacheFile = join(RAW, 'catalog', 'model-ous-sd-names.json');
  const english = readJson<Record<string, string>>(cacheFile, {});
  const phrases = [...new Set(found.flatMap((f) => [`${f.degree} - ${f.name}`, f.college]).filter(Boolean))].filter((p) => !english[p]);
  if (phrases.length && PAID && canSpend()) {
    const numbered = phrases.map((p, i) => `${i + 1}. ${p}`).join('\n');
    const answer = await ask(WRITER, 'translate ous-sd names', `These are names of degree programmes ("degree - field") and colleges at the Open University of Sudan, in Arabic. Translate each into plain English as a university would print it (for a programme, the degree first: "Bachelor (General) in Business Administration", "Master's in Educational Technology"). Translate only; add nothing.\n\n${numbered}`, Names, '{"names":[{"n":1,"english":"..."}]}', 4000);
    const check = answer && (await ask(CHECKER, 'check ous-sd names', `Arabic names of university programmes and colleges with an English translation each. Give the numbers of translations that are WRONG in meaning (wrong field or wrong degree). An empty list if all are right.\n\n${answer.names.map((x) => `${x.n}. ${phrases[x.n - 1] ?? '?'} => ${x.english}`).join('\n')}`, Doubts, '{"wrong":[3]}', 1000));
    if (answer && check) {
      const wrong = new Set(check.wrong);
      for (const x of answer.names) if (!wrong.has(x.n) && phrases[x.n - 1]) english[phrases[x.n - 1]!] = clean(x.english);
      if (wrong.size) notes.push(`The check refused ${wrong.size} translated names; those programmes are left out`);
      writeJson(cacheFile, english);
    }
  }
  for (const f of found) {
    const name = english[`${f.degree} - ${f.name}`];
    const award = awardAr(f.degree);
    if (!name || !award) {
      notes.push(`${f.url}: left out (no checked English name, or the degree is not one we list)`);
      continue;
    }
    const faculty = english[f.college];
    book.programme({ name: `${name} (${f.name})`, id: slug(name), award, ...(faculty && { faculty }), url: f.url }, []);
  }
  if (book.programmes.length) notes.push('Programme pages give the degree, college and credit hours but no course list, so no courses are stored.');
  return { source: `Programme pages on ous.edu.sd (Arabic), read ${TODAY}; the site publishes no course lists, so only programmes are listed, with names translated`, catalogueUrl: `${origin}/ar/programs`, programmes: book.programmes, courses: [], notes, sources, status: book.programmes.length ? 'partial' : 'blocked' };
}

// ─── Sites that could not be read ─────────────────────────────────────────────

/** Tries the pages a visitor would open; a site that answers none of them is recorded as blocked, with the reason. */
async function unreachable(label: string, tries: string[], why: (problems: string[]) => string): Promise<Catalog> {
  const problems: string[] = [];
  for (const url of tries) {
    try {
      await fetchRaw(url);
      problems.push(`${url}: answered, but holds no course list`);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { source: why(problems), programmes: [], courses: [], notes: problems, sources: [], status: 'blocked' };
}
const zaou = () =>
  unreachable(
    'zaou',
    ['https://zaouapiweb.dibolinksystems.com/api/programmes/public', 'https://zaouapiweb.dibolinksystems.com/api/faculties/public'],
    (problems) =>
      problems.some((x) => /answered/.test(x))
        ? `zaou.ac.zm draws its programme list from its own data service, which returned an empty list of faculties and programmes on ${TODAY}; the site publishes no programmes or courses at present`
        : `zaou.ac.zm draws its programme list from a data service that did not answer on ${TODAY} (connection refused or timed out), and the site prints nothing without it; no courses listed yet`,
  );

// ─── The Open University of Tanzania ──────────────────────────────────────────

const WAYBACK = 'https://web.archive.org';
/** The two prospectuses OUT publishes each year, with the copy the Internet Archive took from out.ac.tz in case the site does not answer. */
const OUT_BOOKS = [
  { key: 'ug', label: 'Undergraduate Prospectus 2026/27', url: 'https://www.out.ac.tz/documents/UG-PROSPECTUS-%202026-27.pdf', stamp: '20261105081011' },
  { key: 'pg', label: 'Postgraduate Prospectus 2026/27', url: 'https://www.out.ac.tz/documents/PG%20Prospectus%202026-27.pdf', stamp: '20261021175655' },
];
const Structure = z.object({
  programmes: z
    .array(z.object({ name: z.string().max(240), courses: z.array(z.object({ code: z.string().max(30), title: z.string().max(240), level: z.number().int().min(-1).max(8).nullable().optional(), credits: z.number().nullable().optional() })).max(300) }))
    .max(60),
});
type Structure = z.infer<typeof Structure>;
const OUT_ROW = /^\s*([A-Z]{3}\s?\d{3}[A-Z]?)\s+(.+?)\s+(?:core|elective|compulsory|optional|c|e)\*?\s+(\d{1,3})\s+(\d+(?:\.\d+)?)\s*$/i;

/**
 * out.ac.tz: the prospectus prints every programme's structure as tables of course rows (code, title,
 * status, credits, units) by level. A model sorts the rows under their programmes; every row it gives is
 * then held against the page text (the code followed by that title must stand there), credits are read
 * from the row itself, and a second model is asked which rows sit under the wrong programme.
 */
async function out(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const progs = new Map<string, { name: string; url: string; faculty?: string; placed: { code: string; year?: number }[] }>();
  let fromArchive = false;
  for (const b of OUT_BOOKS) {
    let text: string;
    let used = b.url;
    try {
      text = await fetchPdfText(b.url, undefined, 'raw');
      sources.push(b.url);
    } catch (e) {
      notes.push(e instanceof Error ? e.message : String(e));
      try {
        const copy = `${WAYBACK}/web/${b.stamp}id_/${b.url}`;
        text = await fetchPdfText(copy, 5000, 'raw');
        used = copy;
        sources.push(copy);
        fromArchive = true;
      } catch (e2) {
        notes.push(e2 instanceof Error ? e2.message : String(e2));
        continue;
      }
    }
    const pages = text.split('\f');
    const chunks: string[] = [];
    /** The first and last page of each part. */
    const span: [number, number][] = [];
    let current = '';
    let first = 0;
    for (const [n, p] of pages.entries()) {
      if (current.length + p.length > 11_000 && current) {
        chunks.push(current);
        span.push([first, n - 1]);
        current = '';
        first = n;
      }
      current += `${p}\n`;
    }
    if (current.trim()) {
      chunks.push(current);
      span.push([first, pages.length - 1]);
    }
    log(`out: ${b.label}: ${pages.length} pages in ${chunks.length} parts`);
    const whole = squash(text);
    // The same pages as they look (top to bottom, each table row on one line): the model reads the file's
    // own order, which on some pages is not the order on the page, so positions are taken from this text.
    const seenPages = (await fetchPdfText(used, undefined, 'simple')).split('\f').map((pg) => pg.split('\n'));
    const pageStart: number[] = [];
    seenPages.reduce((n, pg) => (pageStart.push(n), n + pg.length), 0);
    const docLines = seenPages.flat();
    const answers: { at: number; end: number; answer: Structure }[] = [];
    let carry = '';
    for (const [i, chunk] of chunks.entries()) {
      // Parts with no course rows (rules, fees, staff) are not sent to the model.
      const rows = chunk.split('\n').filter((l) => /^\s*(?:\d{1,2}[.)]?\s+)?[A-Z]{3}\s?\d{3}[A-Z]?\s+\S/.test(l)).length;
      if (rows < 2) continue;
      const cacheFile = join(RAW, 'catalog', `model-out-tz-${b.key}-${i}.json`);
      let answer = readJson<Structure | null>(cacheFile, null);
      if (!answer) {
        if (!PAID || !canSpend()) {
          notes.push(`${b.label} part ${i + 1}: not read by the model (no paid calls)`);
          continue;
        }
        const listed = await ask(
          WRITER,
          `extract out-tz ${b.key} ${i}`,
          `Below are pages from the ${b.label} of The Open University of Tanzania. Under each programme's name they print the programme structure: tables of course rows (code, title, status, credits, units), usually grouped by "Level I", "Level II", "Level III" (or year). List every course row under the programme it belongs to.\n- Copy each code and title exactly as printed. Never guess, repair or invent one; skip a row whose code or title is unclear.\n- "name" is the programme's full name as printed in its heading (for example "Bachelor of Business Administration in Finance (BBA Finance)"), copied exactly.\n- "level" is the level or year the row is under, as a number (Level II is 2), or null.\n- Skip the table of contents, fees, calendars, staff lists and entry requirements.${carry ? `\n- Rows at the very start that continue a table begun on the page before belong to: "${carry}".` : ''}\n\n---\n${chunk}\n---`,
          Structure,
          '{"programmes":[{"name":"Programme name as printed","courses":[{"code":"ABC 123","title":"Course title","level":1}]}]}',
          12_000,
        );
        if (!listed) {
          notes.push(`${b.label} part ${i + 1}: the model gave no usable list`);
          continue;
        }
        // Credits as each row prints them, and the proof that code and title stand together.
        const flat = squash(chunk);
        const credit = new Map<string, number>();
        for (const line of chunk.split('\n')) {
          const m = OUT_ROW.exec(line);
          if (m) credit.set(`${normCode(m[1]!)}|${squash(m[2]!)}`, Number(m[3]));
        }
        const proven = listed.programmes
          .map((p) => ({ name: clean(p.name), courses: p.courses.filter((c) => CODE.test(normCode(c.code)) && squash(c.title).length >= 4 && flat.includes(squash(c.code) + squash(c.title))) }))
          .filter((p) => p.courses.length && (whole.includes(squash(p.name)) || p.name === carry));
        const lines = proven.flatMap((p) => p.courses.map((c) => `${normCode(c.code)} | ${c.title} | ${p.name}${c.level ? ` | level ${c.level}` : ''}`));
        let wrong = new Set<string>();
        if (lines.length) {
          const check = await ask(CHECKER, `check out-tz ${b.key} ${i}`, `Course rows were sorted under programmes from the prospectus pages below, as "code | title | programme | level". Name the codes of rows placed under the WRONG programme or the wrong level according to the pages. An empty list if all are right.\n\n${lines.join('\n')}\n\n---\n${chunk}\n---`, Wrong, '{"wrong":["ABC123"]}', 3000);
          if (!check) {
            notes.push(`${b.label} part ${i + 1}: the check gave no answer; left out`);
            continue;
          }
          wrong = new Set(check.wrong.map(normCode));
        }
        answer = {
          programmes: proven.map((p) => ({
            name: p.name,
            // A refused row keeps its code and title (proven above) but is not placed in the programme.
            courses: p.courses.map((c) => ({ code: normCode(c.code), title: clean(c.title), level: wrong.has(normCode(c.code)) ? -1 : (c.level ?? null), credits: credit.get(`${normCode(c.code)}|${squash(c.title)}`) ?? null })),
          })),
        };
        writeJson(cacheFile, answer);
      }
      const [from, to] = span[i]!;
      answers.push({ at: pageStart[from] ?? 0, end: pageStart[to + 1] ?? docLines.length, answer });
      carry = answer.programmes.at(-1)?.name ?? carry;
    }

    // Where each row stands in the book decides its programme: the nearest programme heading above it.
    // A row is placed only when that heading is also the programme the model named; otherwise the
    // course is kept (its code and title are proven) but no programme claims it.
    const flatLines = docLines.map((l) => squash(l));
    // Rows as they begin, without the serial number some tables print before the code ("3 ODL 603 ...").
    const rowLines = docLines.map((l) => squash(l.replace(/^\s*\d{1,2}[.)]?\s+(?=[A-Z]{2,4}\s?\d{3})/, '')));
    const contents = docLines
      .map((l, n) => {
        const entry = /^(.+?)\s*\.{5,}\s*\d*\s*$/.exec(l)?.[1];
        // An entry that wrapped: its first line stands above, without the dots.
        return entry && /^\([A-Z]{2,8}\)$/.test(clean(entry)) && n > 0 ? `${docLines[n - 1]} ${entry}` : entry;
      })
      .filter((x): x is string => !!x)
      .map(clean);
    const contentsEnd = docLines.reduce((last, l, n) => (/\.{5,}\s*\d*\s*$/.test(l) && n < 1200 ? n : last), 0);
    const isProgramme = (name: string) => !!awardOf(name) && /^(bachelor|diploma|certificate|masters?|postgraduate|ordinary|basic|technician|b\.?\s?sc|ba\b|doctor|phd|integrated|higher|advanced)/i.test(name) && !/\b(fees?|tuition|programmes|degrees|requirements)\b/i.test(name);
    const kinds = new Map<string, { name: string; kind: 'programme' | 'faculty' | 'other' }>();
    for (const name of contents) kinds.set(squash(name), { name, kind: isProgramme(name) ? 'programme' : /\b(faculty|institute|directorate) of\b/i.test(name) ? 'faculty' : 'other' });
    for (const a of answers) for (const p of a.answer.programmes) if (isProgramme(p.name) && !kinds.has(squash(p.name))) kinds.set(squash(p.name), { name: p.name, kind: 'programme' });
    kinds.delete('');
    const headings: { line: number; name: string; kind: 'programme' | 'faculty' | 'other' }[] = [];
    flatLines.forEach((l, n) => {
      const k = n > contentsEnd ? kinds.get(l) : undefined;
      if (k) headings.push({ line: n, ...k });
    });
    const above = (line: number, kind?: string) => {
      for (let h = headings.length - 1; h >= 0; h--) if (headings[h]!.line < line && (!kind || headings[h]!.kind === kind)) return headings[h]!;
      return undefined;
    };
    const facultyName = (h: string) => titled((/\b((?:faculty|institute|directorate) of [^()]+)/i.exec(h)?.[1] ?? h).toUpperCase());
    // Every programme the contents list names is a programme, with or without course rows found for it.
    let faculty = '';
    for (const name of contents) {
      const k = kinds.get(squash(name));
      if (k?.kind === 'faculty') faculty = facultyName(name);
      if (k?.kind !== 'programme' || progs.has(slug(name))) continue;
      progs.set(slug(name), { name, url: b.url, ...(faculty && { faculty }), placed: [] });
    }
    // Credits as the row prints them, taken only when the row's two numbers fit OUT's rule (one unit is ten credits).
    const creditOf = new Map<string, number>();
    for (const line of docLines) {
      const l = line.replace(/^\s*\d{1,2}[.)]?\s+(?=[A-Z]{2,4}\s?\d{3})/, '');
      const m = OUT_ROW.exec(l);
      if (m && Number(m[3]) === Math.round(Number(m[4]) * 10)) creditOf.set(`${normCode(m[1]!)}|${squash(m[2]!)}`, Number(m[3]));
      // Postgraduate tables print credits only ("Core 20"): whole tens, as every OUT course is.
      const one = /^\s*([A-Z]{3}\s?\d{3}[A-Z]?)\s+(.+?)\s+(?:core|elective|compulsory|optional)\s+(\d{2,3})\s*$/i.exec(l);
      if (one && Number(one[3]) % 10 === 0) creditOf.set(`${normCode(one[1]!)}|${squash(one[2]!)}`, Number(one[3]));
    }
    let unplaced = 0;
    for (const a of answers) {
      for (const p of a.answer.programmes) {
        for (const c of p.courses) {
          const refused = c.level === -1;
          const credits = creditOf.get(`${c.code}|${squash(c.title)}`);
          const added = book.add({ code: c.code, title: titled(c.title), ...(credits && credits <= 240 && { credits }), url: b.url });
          if (!added) continue;
          // The row's own line: the code, then the start of the title.
          const [sc, st] = [squash(c.code), squash(c.title)];
          const found: number[] = [];
          for (let n = a.at; n < a.end; n++) {
            const l = rowLines[n]!;
            if (!l.startsWith(sc) || l.length <= sc.length) continue;
            const rest = l.slice(sc.length, sc.length + 14);
            if (st.startsWith(rest.slice(0, Math.min(rest.length, st.length)))) found.push(n);
          }
          // A row printed more than once in these pages: the copy that stands under the named programme, if one does.
          const line = found.find((n) => above(n)?.kind === 'programme' && squash(above(n)!.name) === squash(p.name)) ?? found[0];
          const heading = line === undefined ? undefined : above(line);
          if (refused || line === undefined || !heading || heading.kind !== 'programme' || squash(heading.name) !== squash(p.name)) {
            unplaced++;
            continue;
          }
          // The level, when the heading above the row and the model say the same.
          let year: number | undefined;
          for (let n = line - 1; n > heading.line; n--) {
            const m = /^\s*(?:level|year)\s+(i{1,3}|iv|\d)\b/i.exec(docLines[n]!);
            if (m) {
              year = numberOf(m[1]);
              break;
            }
          }
          const level = year && c.level === year ? year : undefined;
          if (level) {
            const course = book.courses.get(c.code)!;
            if (course.level === undefined || level < course.level) course.level = level;
          }
          if (!progs.has(slug(heading.name))) progs.set(slug(heading.name), { name: heading.name, url: b.url, placed: [] });
          progs.get(slug(heading.name))!.placed.push({ code: c.code, ...(level && { year: level }) });
        }
      }
    }
    if (unplaced) notes.push(`${b.label}: ${unplaced} course rows are kept as courses but not placed in a programme (the model and the page layout did not agree on the programme)`);
  }
  for (const p of progs.values()) {
    const award = awardOf(p.name);
    if (award) book.programme({ name: p.name, award, ...(p.faculty && { faculty: p.faculty }), url: p.url }, p.placed);
  }
  if (!book.courses.size)
    return { source: `www.out.ac.tz did not answer from our network on ${TODAY} (connection timed out) and its prospectus could not be read; no courses listed yet`, programmes: [], courses: [], notes, sources, status: 'blocked' };
  return {
    source: `The Open University of Tanzania's Undergraduate and Postgraduate Prospectus 2026/27 (out.ac.tz/documents)${fromArchive ? ', read from the copies the Internet Archive took in October and November 2026 because out.ac.tz did not answer' : ''}. Read ${TODAY}`,
    catalogueUrl: 'https://www.out.ac.tz',
    programmes: book.programmes,
    courses: [...book.courses.values()],
    notes,
    sources,
    status: 'partial',
  };
}

// ─── UNISA ────────────────────────────────────────────────────────────────────

const UNISA = 'https://www.unisa.ac.za/sites/corporate/default';
const UNISA_QUALS = `${UNISA}/Register-to-study-through-Unisa/Undergraduate-&-honours-qualifications/Find-your-qualification-&-choose-your-modules/All-qualifications/`;
const UNISA_MODULES = `${UNISA}/Register-to-study-through-Unisa/Subjects-&-modules/All-modules/`;

/** Every capture the Internet Archive holds of pages under `prefix` since `from`, newest first per page. */
async function captures(prefix: string, from: string) {
  const url = `${WAYBACK}/cdx/search/cdx?url=${encodeURIComponent(prefix.replace(/^https:\/\//, ''))}*&output=json&from=${from}&filter=statuscode:200&fl=timestamp,original`;
  const rows = JSON.parse(await fetchText(url, 5000)) as string[][];
  const byPage = new Map<string, string[]>();
  for (const [stamp, original] of rows.slice(1)) {
    const page = decodeURIComponent(original!.replace(/^http:/, 'https:').replace(':443', ''));
    if (!byPage.has(page)) byPage.set(page, []);
    byPage.get(page)!.push(stamp!);
  }
  for (const stamps of byPage.values()) stamps.sort().reverse();
  return byPage;
}
const archived = (stamp: string, page: string) => `${WAYBACK}/web/${stamp}id_/${encodeURI(page)}`;

/**
 * UNISA. Its own site shows no curriculum between registration periods ("available closer to the
 * registration phase") and its module pages answer 404 then, so the qualification and module pages are
 * read as the Internet Archive kept them from www.unisa.ac.za during the 2025 and 2026 registration
 * periods: each qualification page lists its modules (code and title) by level, each module page gives
 * credits and the module's purpose.
 */
async function unisa(): Promise<Catalog> {
  const notes: string[] = [];
  const sources: string[] = [];
  const book = new Book();
  const live = await tryText(`${UNISA}/Apply-for-admission/Undergraduate-qualifications/Qualifications/All-qualifications`, notes);
  // The live page for a qualification, by its qualification code ("(98225)").
  const liveUrl = new Map<string, string>();
  if (live) {
    const $ = cheerio.load(live);
    $('a[href*="/All-qualifications/"]').each((_, a) => {
      const id = /\(([^()]+)\)\s*$/.exec(clean($(a).text()))?.[1];
      if (id) liveUrl.set(id.replace(/\s+/g, ''), new URL($(a).attr('href')!, UNISA).href);
    });
  }
  let quals: Map<string, string[]>;
  let mods: Map<string, string[]>;
  try {
    quals = await captures(UNISA_QUALS, '2025');
    mods = await captures(UNISA_MODULES, '2024');
  } catch (e) {
    return { source: `www.unisa.ac.za shows no curriculum outside registration and the archived copies could not be listed on ${TODAY}`, programmes: [], courses: [], notes: [...notes, String(e)], sources, status: 'blocked' };
  }
  log(`unisa: ${quals.size} archived qualification pages, ${mods.size} archived module pages`);
  const moduleUrl = new Map<string, string>();
  for (const page of mods.keys()) {
    const code = /-([A-Z]{3}\d{3}[A-Z0-9])\s*$/.exec(page)?.[1];
    if (code) moduleUrl.set(code, page);
  }
  let n = 0;
  for (const [page, stamps] of quals) {
    if (page.replace(/\/$/, '') === UNISA_QUALS.replace(/\/$/, '')) continue;
    // The newest capture that shows the curriculum (captures made outside registration show none).
    let html: string | null = null;
    let used = '';
    for (const stamp of stamps.slice(0, 5)) {
      const got = await tryText(archived(stamp, page), [], 4000);
      if (got && /All-modules\//.test(got)) {
        html = got;
        used = stamp;
        break;
      }
    }
    if (++n % 25 === 0) log(`unisa: ${n} of ${quals.size} qualification pages`);
    if (!html) {
      notes.push(`${page}: no archived copy with a curriculum`);
      continue;
    }
    const $ = cheerio.load(html);
    const head = clean($('h1').last().text()) || clean($('title').text());
    const idInUrl = (/\(([^()]+)\)\s*$/.exec(page)?.[1] ?? '').replace(/[\s\u2013\u2014-]+/g, '-').replace(/^-|-$/g, '');
    const name = head.replace(/\s*\([^()]*\)\s*$/, '');
    const placed: { code: string; year?: number }[] = [];
    $('a[href*="All-modules/"]').each((_, a) => {
      const m = /^([A-Z]{3}\d{3}[A-Z0-9])\s*-\s*(.+)$/.exec(clean($(a).text()));
      if (!m) return;
      // The level is the tab the module stands under, as the page labels it ("First level"); pages with no such label say none.
      const section = $(a).closest('div.section');
      const label = clean(section.find(`ul.nav a[onclick*="'${section.attr('id') ?? '-'}'"]`).first().text());
      const level = numberOf(/^(first|second|third|fourth|fifth) level$/i.exec(label)?.[1]);
      const [code, title] = [m[1]!, titled(m[2]!)];
      if (book.add({ code, title, ...(level && { level }) })) placed.push({ code, ...(level && { year: level }) });
      if (!moduleUrl.has(code)) {
        const href = $(a).attr('href')!;
        // Remembered so the module's own archived page can be asked for, if one was kept.
        const full = decodeURIComponent(new URL(href, 'https://www.unisa.ac.za').href);
        if (mods.has(full)) moduleUrl.set(code, full);
      }
    });
    const award = awardOf(name);
    if (!award || !name) {
      notes.push(`${page}: "${name}" does not say what award it is; left out`);
      continue;
    }
    if (!placed.length) continue;
    const key = idInUrl.replace(/-/g, '').replace(/[^A-Za-z0-9]/g, '');
    const liveAt = liveUrl.get(idInUrl) ?? [...liveUrl].find(([id]) => id.replace(/[^A-Za-z0-9]/g, '') === key)?.[1];
    book.programme({ id: slug(`${name} ${idInUrl}`), name: idInUrl ? `${name} (${idInUrl})` : name, award, ...(liveAt && { url: liveAt }) }, placed);
    sources.push(archived(used, page));
  }
  // Module pages: credits and what the module is for.
  const wanted = [...book.courses.keys()].filter((c) => moduleUrl.has(c));
  log(`unisa: ${book.courses.size} modules; ${wanted.length} have an archived module page`);
  n = 0;
  for (const code of wanted) {
    const page = moduleUrl.get(code)!;
    const html = await tryText(archived(mods.get(page)![0]!, page), [], 4000);
    if (++n % 50 === 0) log(`unisa: ${n} of ${wanted.length} module pages`);
    if (!html) continue;
    const text = pageText(html);
    if (!text.includes(code)) continue;
    const course = book.courses.get(code)!;
    const credits = Number(/Credits:\s*(\d{1,3})\b/.exec(text)?.[1]);
    if (credits >= 1 && credits <= 240) course.credits = credits;
    const purpose = /Purpose:\s*([\s\S]{40,2500}?)(?:\nBack\b|\nQuick links|$)/.exec(text)?.[1];
    if (purpose) course.synopsis = clean(purpose);
  }
  return {
    source: `Qualification and module pages of www.unisa.ac.za from its 2025 and 2026 registration periods, as kept by the Internet Archive (web.archive.org); UNISA's own site shows no curriculum outside registration. Read ${TODAY}`,
    catalogueUrl: `${UNISA}/Apply-for-admission/Undergraduate-qualifications/Qualifications/All-qualifications`,
    programmes: book.programmes,
    courses: [...book.courses.values()],
    notes,
    sources,
    status: book.courses.size ? 'partial' : 'blocked',
  };
}

// ─── Outlines in our own words ────────────────────────────────────────────────

const Outlines = z.object({ courses: z.array(z.object({ code: z.string(), outline: z.array(z.string().max(120)).max(10) })) });
/** Whether a phrase repeats seven words in a row from the official text. */
function lifted(phrase: string, synopsis: string) {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const source = ` ${words(synopsis).join(' ')} `;
  const w = words(phrase);
  for (let i = 0; i + 7 <= w.length; i++) if (source.includes(` ${w.slice(i, i + 7).join(' ')} `)) return true;
  return false;
}
async function outlines(id: string, schoolName: string, catalog: Catalog) {
  const file = join(RAW, 'outlines', `${id}.json`);
  const done = readJson<Record<string, string[]>>(file, {});
  const todo = catalog.courses.filter((c) => c.synopsis && c.synopsis.length >= 60 && !done[c.code]);
  if (!todo.length || !PAID) return done;
  const batches: Found[][] = [];
  for (let i = 0; i < todo.length; i += 8) batches.push(todo.slice(i, i + 8));
  log(`${id}: outlines for ${todo.length} courses in ${batches.length} calls`);
  let next = 0;
  const worker = async () => {
    while (next < batches.length && canSpend()) {
      const batch = batches[next++]!;
      const prompt = `Below is what ${schoolName} says each course is for. For each course, list what it covers as 3 to 6 short topic phrases (2 to 8 words each) in YOUR OWN WORDS: plain names of the topics a student will study. Do not copy sentences or long runs of words from the text, do not add topics that are not there, and leave out admin (credits, prerequisites, assessment).\n\n${batch.map((c) => `### ${c.code}: ${c.title}\n${c.synopsis}`).join('\n\n')}`;
      const answer = await ask(WRITER, `outline ${id} ${batch[0]!.code}`, prompt, Outlines, '{"courses":[{"code":"ABC101","outline":["topic phrase","topic phrase"]}]}', 3000).catch((e) => {
        if (e instanceof OutOfMoney) return null;
        throw e;
      });
      if (!answer) continue;
      for (const item of answer.courses) {
        const course = batch.find((c) => c.code === normCode(item.code));
        if (!course) continue;
        const phrases = item.outline.map((p) => clean(p).replace(/[.;]$/, '')).filter((p) => p.length >= 3 && p.split(/\s+/).length <= 12 && !lifted(p, course.synopsis!));
        if (phrases.length >= 2) done[course.code] = phrases.slice(0, 8);
      }
      writeJson(file, done);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  return done;
}

// ─── Run ──────────────────────────────────────────────────────────────────────

const GATHERERS: Record<string, () => Promise<Catalog>> = { 'ouk-ke': ouk, 'zou-zw': zou, 'bou-bw': bou, 'oum-mu': oum, 'ous-sd': ous, 'out-tz': out, 'zaou-zm': zaou, 'unisa-za': unisa };

type Entry = { id: string; name: string; short: string; country: string; countryCode: string; website: string };
const index = readJson<Entry[]>(join(DATA, 'index.json'), []);
const report: Record<string, unknown> = readJson(join(RAW, 'report.json'), {});

for (const [id, gather] of Object.entries(GATHERERS)) {
  if (ONLY && !ONLY.includes(id)) continue;
  const entry = index.find((s) => s.id === id);
  if (!entry) throw new Error(`${id} is not in data/schools/index.json`);
  log(`${id}: gathering`);
  let catalog: Catalog;
  try {
    catalog = await gather();
  } catch (e) {
    if (e instanceof OutOfMoney) {
      log(`${id}: stopped, this job's share is spent ($${spentHere().toFixed(3)} of $${SHARE})`);
      break;
    }
    if (e instanceof Refused) {
      log(`${id}: ${e.message}`);
      continue;
    }
    throw e;
  }
  writeJson(join(RAW, 'catalog', `${id}.json`), catalog);
  const topics = await outlines(id, entry.name, catalog);
  const courses = catalog.courses
    .map(({ synopsis: _synopsis, ...c }) => ({ ...c, ...(topics[c.code] ? { outline: topics[c.code] } : {}) }))
    .sort((a, b) => a.code.localeCompare(b.code));
  const file = join(DATA, `${id}.json`);
  const old = readJson<{ catalogueUrl?: string; courses?: unknown[]; programmes?: unknown[] } | null>(file, null);
  // A run that found less than what is already published (a site down for the day) does not replace it.
  if (old && !args.includes('--force') && ((old.courses?.length ?? 0) * 0.8 > courses.length || (old.programmes?.length ?? 0) * 0.8 > catalog.programmes.length)) {
    log(`${id}: this run found much less than is published (${courses.length} courses against ${old.courses?.length}); the published file is kept. Use --force to replace it`);
    continue;
  }
  // Loaded here, not at the top: the schema file is shared with other jobs and is checked at the moment of writing.
  const { School } = await import('./schools-schema.js');
  const school = School.parse({
    id,
    name: entry.name,
    short: entry.short,
    country: entry.country,
    countryCode: entry.countryCode,
    website: entry.website,
    catalogueUrl: catalog.catalogueUrl ?? old?.catalogueUrl ?? entry.website,
    updated: TODAY,
    source: catalog.source,
    programmes: catalog.programmes,
    courses,
  });
  writeJson(file, school);
  report[id] = { status: catalog.status, programmes: school.programmes.length, programmesWithCourses: school.programmes.filter((p) => p.courses.length).length, courses: courses.length, withOutline: courses.filter((c) => 'outline' in c).length, withCredits: courses.filter((c) => c.credits).length, sources: catalog.sources.length, notes: catalog.notes.length };
  writeJson(join(RAW, 'report.json'), report);
  log(`${id}: ${JSON.stringify(report[id])}`);
}
log(`africa: $${spentHere().toFixed(4)} of this job's $${SHARE} spent`);
if (!existsSync(join(RAW, 'report.json'))) writeJson(join(RAW, 'report.json'), report);

