/**
 * Builds the directory of the world's open universities (data/schools/) and the Knowzone study notes
 * written per course code (data/school-notes/). Three jobs, each one resumable:
 *
 *   1. gather  reads each university's PUBLIC catalogue pages (never a login, never a student portal),
 *              politely (one request every few seconds per site, every page kept in .schools/pages/ so a
 *              re-run asks for nothing twice), and keeps the facts: programmes, course codes, titles,
 *              credits, level, semester and the official page. Official course descriptions stay in the
 *              work folder only; they are never written to data/.
 *   2. outline turns each official outline into short topic phrases in our own words (a Vultr model).
 *   3. notes   writes study notes per course code with open models on Vultr Serverless Inference: a
 *              writer (deepseek-v4.1-flash-1017), a checker (qwen3.8-27b, a different model) that
 *              answers every practice question without seeing the key and reads the notes for wrong
 *              facts, and an auditor (glm-5.3-flash, a third model) that reads a sample of what passed.
 *              Only questions the checker answered the same way are kept.
 *
 * Money is counted in .schools/spend.json across runs; --budget is the most ever spent and can never be
 * more than HARD_CAP ($60.37: the $18.37 spent by 2026-12-03 plus the course-materials job, for which the owner approved $70 that day and lowered it to $42 on 2026-12-04; raise the constant only when the owner approves more). Run from apps/server:
 *
 *   npx tsx scripts/schools-build.ts --stages gather,build            # catalogues, then the data files
 *   npx tsx scripts/schools-build.ts --stages gather --schools noun-ng
 *   npx tsx scripts/schools-build.ts --stages outline,notes,build --max-notes 400
 *   npx tsx scripts/schools-build.ts --stages stats
 *
 * Since 2026-12-03 (the course-materials job):
 *
 *   4. handbooks  (scripts/schools-handbooks.ts) reads NOUN's faculty student handbooks (PDFs) for the
 *                 programmes whose course lists are not on the faculty sites: courses by year and
 *                 semester (`Programme.terms`), new course codes, and outlines as topic phrases.
 *   5. guides     (scripts/schools-guides.ts) writes the full study guides (`format: "guide"` in
 *                 data/school-notes/): topics with explanations, worked examples and key terms, multiple
 *                 choice and short-answer practice, exam tips, readings and sources with licences. A
 *                 guide draws on the official outline and on the open textbooks in data/open-texts/
 *                 (CC BY, CC BY-SA, CC0, public domain only) and says which in `basis`. Run it as
 *                 several workers: --share 1/6 ... 6/6. The first notes stay where no guide is written.
 *
 * Athabasca's programme requirements come from its academic calendar (in `gather`). Schools gathered by
 * scripts/schools-gather-*.ts write their own data/schools/<id>.json; `build` leaves those files alone,
 * counts them in index.json, and `guides` reads their courses from them.
 *
 *   npx tsx scripts/schools-build.ts --stages handbooks,build
 *   npx tsx scripts/schools-build.ts --stages guides --schools noun-ng --share 1/6 --wait-for-open
 *   npx tsx scripts/schools-build.ts --stages guides --upgrade          # once data/open-texts/READY exists
 */
import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cheerio from 'cheerio';
import { z } from 'zod';

import { config } from '../src/config.js';
import { parseModelJson, vultrConfigured, vultrCost, type VultrUsage } from '../src/services/vultr.js';
import { AWARDS, School, SchoolNote, type Course, type Programme } from './schools-schema.js';
import { SCHOOLS, type SchoolInfo } from './schools-list.js';
import type { Extra } from './schools-handbooks.js';

export const args = process.argv.slice(2);
export const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const STAGES = (flag('stages') ?? 'gather,build,stats').split(',');
export const ONLY = flag('schools')?.split(',');
/** The most ever spent on Vultr for this job, all runs together. Never more than this, whatever is asked for. */
// 2026-12-03: the ledger stood at $18.37 and the owner approved $70 more ("start the course materials work with a $70 spending limit").
// 2026-12-04: the owner lowered the job's limit to $42 ("once you get to $42 just plan to round up"): $18.37 + $42.
export const HARD_CAP = 60.37;
export const BUDGET = Math.min(Number(flag('budget') ?? HARD_CAP), HARD_CAP);
export const CALLS = Number(flag('calls') ?? 8);
const MAX_NOTES = Number(flag('max-notes') ?? Infinity);
export const TODAY = flag('today') ?? new Date().toISOString().slice(0, 10);
export const WRITER = 'deepseek-v4.1-flash-1017';
export const CHECKER = 'qwen3.8-27b';
export const AUDITOR = 'glm-5.3-flash';
/** One note in this many is read by the auditor. */
const AUDIT_ONE_IN = 6;

export const WORK = resolve(import.meta.dirname, '../.schools');
export const DATA = resolve(import.meta.dirname, '../data/schools');
export const NOTES = resolve(import.meta.dirname, '../data/school-notes');
for (const dir of [WORK, join(WORK, 'pages'), join(WORK, 'catalog'), join(WORK, 'outlines'), join(WORK, 'notes'), DATA, NOTES]) mkdirSync(dir, { recursive: true });

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const readJson = <T>(file: string, otherwise: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : otherwise);
export const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
export const log = (...parts: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...parts);

// ─── Reading public pages ─────────────────────────────────────────────────────

export const AGENT = 'Mozilla/5.0 (compatible; CourseDirectoryBot/1.0; public catalogue pages only)';
/** This machine's own name lookups fail now and then, so public resolvers answer first. */
const resolver = new Resolver();
resolver.setServers(['8.8.8.8', '1.1.1.1']);
type LookupDone = (error: Error | null, address?: string | { address: string; family: number }[], family?: number) => void;
const lookup = (host: string, options: { all?: boolean }, done: LookupDone) =>
  resolver.resolve4(host, (error, found) => {
    if (error || !found.length) return done(error ?? new Error(`No address for ${host}`));
    if (options.all) done(null, found.map((address) => ({ address, family: 4 })));
    else done(null, found[0], 4);
  });

type Got = { status: number; url: string; type: string; body: Buffer };
export function request(url: string, hops = 0): Promise<Got> {
  return new Promise((done, fail) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(
      url,
      { lookup: lookup as never, timeout: 60_000, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5', 'Accept-Language': 'en' } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location && hops < 6) {
          res.resume();
          return done(request(new URL(res.headers.location, url).href, hops + 1));
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done({ status, url, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }));
        res.on('error', fail);
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', fail);
  });
}

export const lastAsked = new Map<string, number>();
/** What robots.txt keeps every crawler out of, per site (read once). */
const robots = new Map<string, string[]>();
export async function allowed(url: string) {
  const { origin, pathname } = new URL(url);
  if (!robots.has(origin)) {
    let rules: string[] = [];
    try {
      const r = await request(`${origin}/robots.txt`);
      if (r.status === 200 && /text\/plain/.test(r.type)) {
        let mine = false;
        for (const raw of r.body.toString('utf8').split(/\r?\n/)) {
          const line = raw.replace(/#.*/, '').trim();
          const agent = /^user-agent:\s*(.+)$/i.exec(line);
          if (agent) mine = agent[1]!.trim() === '*';
          const no = /^disallow:\s*(\S+)$/i.exec(line);
          if (mine && no) rules.push(no[1]!);
        }
      }
    } catch {
      rules = [];
    }
    robots.set(origin, rules);
    lastAsked.set(origin, Date.now());
  }
  return !robots.get(origin)!.some((rule) => pathname.startsWith(rule.replace(/\*.*$/, '')) && rule !== '');
}

export class Blocked extends Error {}
/**
 * A public page's text, from .schools/pages/ when it was read before. Waits `gapMs` between two requests
 * to the same site, obeys robots.txt and tries three times before giving up.
 */
export async function page(url: string, gapMs = 2500): Promise<string> {
  const { origin, hostname } = new URL(url);
  const dir = join(WORK, 'pages', hostname);
  const file = join(dir, `${createHash('sha1').update(url).digest('hex').slice(0, 20)}.txt`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  if (!(await allowed(url))) throw new Blocked(`robots.txt keeps crawlers out of ${url}`);
  let problem = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = (lastAsked.get(origin) ?? 0) + gapMs * (attempt + 1) - Date.now();
    if (wait > 0) await pause(wait);
    lastAsked.set(origin, Date.now());
    try {
      const r = await request(url);
      lastAsked.set(origin, Date.now());
      if (r.status === 200) {
        mkdirSync(dir, { recursive: true });
        const text = r.body.toString('utf8');
        writeFileSync(file, text);
        appendFileSync(join(WORK, 'pages', 'index.jsonl'), `${JSON.stringify({ url, file: file.slice(WORK.length + 1), at: new Date().toISOString(), bytes: r.body.length })}\n`);
        return text;
      }
      problem = `HTTP ${r.status}`;
      if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) break;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Blocked(`${url}: ${problem}`);
}

/**
 * A public file (a prospectus or handbook PDF), kept in .schools/files/ so it is asked for once. Returns
 * where it was saved. The same manners as `page`: robots.txt, a gap between requests, three tries.
 */
export async function file(url: string, gapMs = 4000): Promise<string> {
  const { origin, hostname, pathname } = new URL(url);
  const dir = join(WORK, 'files', hostname);
  const ext = /\.([a-z0-9]{2,5})$/i.exec(pathname)?.[1]?.toLowerCase() ?? 'bin';
  const saved = join(dir, `${createHash('sha1').update(url).digest('hex').slice(0, 20)}.${ext}`);
  if (existsSync(saved)) return saved;
  if (!(await allowed(url))) throw new Blocked(`robots.txt keeps crawlers out of ${url}`);
  let problem = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = (lastAsked.get(origin) ?? 0) + gapMs * (attempt + 1) - Date.now();
    if (wait > 0) await pause(wait);
    lastAsked.set(origin, Date.now());
    try {
      const r = await request(url);
      lastAsked.set(origin, Date.now());
      if (r.status === 200 && r.body.length > 1000) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(saved, r.body);
        appendFileSync(join(WORK, 'pages', 'index.jsonl'), `${JSON.stringify({ url, file: saved.slice(WORK.length + 1), at: new Date().toISOString(), bytes: r.body.length })}\n`);
        return saved;
      }
      problem = `HTTP ${r.status}`;
      if ([400, 401, 403, 404, 410].includes(r.status)) break;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Blocked(`${url}: ${problem}`);
}

// ─── What a gatherer returns ──────────────────────────────────────────────────

/** A course as gathered. `synopsis` is the official outline text: work folder only, never in data/. */
export type Found = Course & { synopsis?: string; /** Taken in the first year of some programme (work folder only). */ first?: boolean };
export type Catalog = { source: string; programmes: Programme[]; courses: Found[]; notes: string[]; /** Read from a data file another script wrote. */ external?: boolean };

export const clean = (text: string) =>
  text
    .replace(/&nbsp;| /g, ' ')
    .replace(/&amp;|&#0?38;/g, '&')
    .replace(/&#8211;|&#8212;|[–—]/g, '-')
    .replace(/&#8217;|&#8216;|[‘’]/g, "'")
    .replace(/&#8220;|&#8221;|[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with', 'by']);
const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/i;
/** A title shouted in capitals, written as a title. Titles already in mixed case are left alone. */
export function titled(text: string) {
  const t = clean(text).replace(/\s*[:;,.-]+$/, '');
  // "Introduction To Biotechnology": small words inside a title are written small.
  if (/[a-z]/.test(t) && t !== t.toLowerCase()) return t.replace(/(?<=[a-z,] )(A|An|And|As|At|For|From|In|Into|Of|On|Or|The|To|With|By)(?= )/g, (w) => w.toLowerCase());
  return t
    .toLowerCase()
    .split(' ')
    .map((w, i) => (ROMAN.test(w) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w.replace(/(^|[-/(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())))
    .join(' ');
}
export const slug = (text: string) =>
  clean(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export type Award = (typeof AWARDS)[number];
/** The kind of award a programme's name says it is; undefined when the name doesn't say. */
export function awardOf(name: string): Award | undefined {
  const n = ` ${name.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ')} `;
  if (/\b(phd|dphil|doctor|doctorate|edd|dba)\b/.test(n) && !/\b(msc|ma|med|mphil|master)\b.*\/|\/.*\b(msc|med)\b/.test(n)) return 'doctorate';
  if (/\b(pgd|pgde|postgraduate diploma|post graduate diploma|pg diploma|graduate diploma)\b/.test(n)) return 'postgraduate-diploma';
  if (/\b(msc|m sc|ma|m a|med|m ed|mba|mpa|mph|llm|ll m|mphil|m phil|master|masters|magister|cemba|cempa|mtech|mcom|mca|msw)\b/.test(n)) return 'master';
  if (/\b(honours|hons)\b/.test(n) && /\bbachelor|\bb[a-z]{1,4}\b/.test(n)) return 'bachelor';
  if (/\b(bsc|b sc|ba|b a|bed|b ed|bnsc|b nsc|llb|ll b|blis|bagric|b agric|bachelor|bcom|bba|bca|btech|beng|bsw|bdp|licence|licenciatura|grado)\b/.test(n)) return 'bachelor';
  if (/\b(foundation|access|bridging)\b/.test(n)) return 'foundation';
  if (/\bdiploma\b/.test(n)) return 'diploma';
  if (/\b(certificate|cert)\b/.test(n)) return 'certificate';
  return undefined;
}

// ─── NOUN ─────────────────────────────────────────────────────────────────────

const NOUN_CODE = /^([A-Za-z]{3})\s*-?\s*(\d{3})$/;
const NOUN_ECW = ['degs', 'faculty-of-agric', 'faculty-of-arts', 'faculty-of-computing-2', 'faculty-of-edu', 'faculty-of-health-sc', 'faculty-of-law', 'faculty-of-management-sc', 'faculty-of-sciences', 'faculty-of-social-sc'];
const NOUN_FACULTIES: Record<string, string> = {
  fas: 'Faculty of Agricultural Sciences',
  foa: 'Faculty of Arts',
  foc: 'Faculty of Computing',
  foe: 'Faculty of Education',
  fohs: 'Faculty of Health Sciences',
  fol: 'Faculty of Law',
  fms: 'Faculty of Management Sciences',
  fos: 'Faculty of Sciences',
  fss: 'Faculty of Social Sciences',
};
/**
 * A course title as NOUN's e-Courseware table gives it, tidied: some cells hold broken link markup or
 * the file name of the course material ("CLL805 LAW OF SECURED CREDIT TRANSACTIONS I.pdf"), some were
 * saved in the wrong character set. Empty when the cell holds no title (the course is then left out).
 */
function nounTitle(raw: string, code: string) {
  let t = raw;
  const lead = new RegExp(`^${code.slice(0, 3)}[ _-]?${code.slice(3)}[ _:-]*`, 'i');
  if (/href=|<a\b/i.test(t)) {
    const after = t.split('">').pop() ?? '';
    const file = /([^/"]+)\.pdf/i.exec(t)?.[1]?.replace(/%20/g, ' ').trim() ?? '';
    if (after !== t && /[A-Za-z]{3}/.test(after) && !/href=|\.pdf/i.test(after)) t = after;
    else t = lead.test(file) ? file : '';
  }
  t = t
    .replace(/\.pdf$/i, '')
    .replace(lead, '')
    .replace(/â€™|â€˜/g, "'")
    .replace(/â€"|â€“|â€”/g, '-')
    .replace(/â€œ|â€\u009d/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length < 3 || !/[A-Za-z]{3}/.test(t) || /^\d{4}_/.test(t) || /href=|[<>]/.test(t)) return '';
  return titled(t)
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii)\b/g, (w) => w.toUpperCase())
    .replace(/\bSiwes\b/g, 'SIWES');
}

type WpPage = { id: number; link: string; title: { rendered: string }; content: { rendered: string } };

/**
 * National Open University of Nigeria. Courses come from the e-Courseware tables on nou.edu.ng (code,
 * title, credit units, level, semester), programmes from the nine faculty sites: each programme page has
 * its course tables ("Outlined Programme Proposal") and, often, the synopsis of every course.
 */
async function noun(): Promise<Catalog> {
  const notes: string[] = [];
  const courses = new Map<string, Found>();
  for (const part of NOUN_ECW) {
    const url = `https://nou.edu.ng/ecourseware-${part}/`;
    const $ = cheerio.load(await page(url));
    let rows = 0;
    $('table tr').each((_, tr) => {
      const cells = $(tr).find('td').toArray().map((td) => clean($(td).text()));
      const m = NOUN_CODE.exec(cells[0] ?? '');
      if (!m || !cells[1]) return;
      const code = `${m[1]!.toUpperCase()}${m[2]}`;
      const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
      const [credits, level, semester] = [num(cells[2]), num(cells[3]), num(cells[4])];
      const title = nounTitle(cells[1], code);
      if (!title) return;
      rows++;
      // The title links to the course material NOUN publishes (non-commercial use only): the link is
      // kept so the app can send a learner to it. The file itself is never fetched, stored or read.
      const cell = $(tr).find('td').eq(1);
      const href = (cell.find('a[href]').attr('href') ?? /https:\/\/nou\.edu\.ng\/coursewarecontent\/[^"<>]+?\.pdf/i.exec(cell.text())?.[0] ?? '').trim();
      let materialUrl = '';
      if (/^https:\/\/nou\.edu\.ng\/coursewarecontent\/.+\.pdf$/i.test(href)) {
        try {
          materialUrl = new URL(href).href;
        } catch {
          materialUrl = '';
        }
      }
      const old = courses.get(code);
      if (old) {
        if (!old.materialUrl && materialUrl) Object.assign(old, { materialUrl, materialSource: 'NOUN e-Courseware' });
        return;
      }
      courses.set(code, {
        code,
        title,
        ...(credits && credits <= 12 && { credits }),
        ...(level !== undefined && level >= 100 && level <= 900 && level % 100 === 0 && { level }),
        ...((semester === 1 || semester === 2) && { semester }),
        url,
        ...(materialUrl && { materialUrl, materialSource: 'NOUN e-Courseware' }),
      });
    });
    log(`noun e-courseware ${part}: ${rows} rows`);
    if (!rows) notes.push(`No course table on ${url}`);
  }

  // The official list of faculties, departments and programmes.
  type Listed = { name: string; award: Award; faculty: string; url: string; codes: string[]; official: boolean; paged: boolean };
  const listed: Listed[] = [];
  const facultyOf = (text: string) =>
    Object.values(NOUN_FACULTIES).find((f) => slug(f.replace(/^Faculty of/, '')).startsWith(slug(text.replace(/^faculty of/i, '')).slice(0, 5))) ?? (/^(centre|directorate)/i.test(text) ? text : `Faculty of ${text}`);
  const AWARD_WORDS = new Set('b m a sc ba ma bsc msc phd mphil pgd pgde llb llm ll bnsc nsc bagric agric blis mba mpa cert in of and the for bachelor master masters doctor postgraduate diploma certificate hons science sciences courses course programme'.split(' '));
  /** What a programme is in, without the award: "B.Sc (Ed) Biology" is "biology ed". */
  const subject = (name: string) => {
    const plain = name.replace(/\./g, '').replace(/(doctor(ate)?|master) of philosophy|registe?rable|list of|students?/gi, ' ').replace(/\bm ?ed\b|\bb ?ed\b/gi, ' ed ');
    // Two master's degrees in one subject are two programmes: the M.Sc., the MBA, the MPhil.
    const n = ` ${name.toLowerCase().replace(/\./g, '')} `;
    const kinds = [
      /m ?phil|master of philosophy/.test(n) && 'mphil',
      /ph ?d\b|doctor/.test(n) && 'phd',
      /\bmba\b|master of business administration/.test(n) && 'mba',
      /\bmpa\b|masters? of public administration/.test(n) && 'mpa',
      /\bm ?s ?c\b/.test(n) && 'msc',
      /\bcemba\b/.test(n) && 'cemba',
      /\bcempa\b/.test(n) && 'cempa',
    ].filter(Boolean);
    return [...new Set(slug(plain).split('-').filter((w) => w && !AWARD_WORDS.has(w))), ...kinds.map((k) => `=${k}`)].sort().join(' ');
  };
  const loose = (name: string) => subject(name).split(' ').filter((w) => w !== 'ed' && !w.startsWith('=')).join(' ');
  try {
    const $ = cheerio.load(await page('https://nou.edu.ng/programmes/'));
    $('table tr').each((_, tr) => {
      const cells = $(tr).find('td').toArray().map((td) => clean($(td).text()));
      if (cells.length < 4 || !/^\d+$/.test(cells[0]!)) return;
      const name = cells[3]!;
      const award = awardOf(name);
      if (!name || !award || listed.some((l) => l.name === name)) return;
      listed.push({ name, award, faculty: facultyOf(cells[1]!), url: 'https://nou.edu.ng/programmes/', codes: [], official: true, paged: false });
    });
    log(`noun: ${listed.length} programmes on the official list`);
  } catch (e) {
    notes.push(`The official programme list could not be read: ${e instanceof Error ? e.message : e}`);
  }

  const synopses = new Map<string, string>();
  const band = (code: string): Award | undefined => {
    const level = Number(code[3]);
    return level >= 1 && level <= 5 ? 'bachelor' : level === 7 ? 'postgraduate-diploma' : level === 8 ? 'master' : level === 9 ? 'doctorate' : undefined;
  };
  for (const [host, faculty] of Object.entries(NOUN_FACULTIES)) {
    const pages: WpPage[] = [];
    try {
      for (let n = 1; n <= 6; n++) {
        const batch = JSON.parse(await page(`https://${host}.nou.edu.ng/wp-json/wp/v2/pages?per_page=50&page=${n}&_fields=id,link,title,content`)) as WpPage[];
        pages.push(...batch);
        if (batch.length < 50) break;
      }
    } catch (e) {
      // The page after the last one answers 400: that is the end, not a failure.
      if (!pages.length) notes.push(`${host}.nou.edu.ng could not be read: ${e instanceof Error ? e.message : e}`);
    }
    /** Pages named after a programme, and pages that only list courses ("Economics Courses"). */
    const homes: Listed[] = [];
    const lists: { name: string; url: string; codes: string[] }[] = [];
    for (const p of pages) {
      const name = clean(cheerio.load(`<i>${p.title.rendered}</i>`).text()).replace(/￼/g, '').trim();
      const html = p.content.rendered.replace(/\[\/?et_pb[^\]]*\]/g, ' ');
      const $ = cheerio.load(html);
      const codes: string[] = [];
      $('tr').each((_, tr) => {
        const cells = $(tr).find('td,th').toArray().map((c) => clean($(c).text()));
        const at = cells.findIndex((c) => NOUN_CODE.test(c));
        if (at < 0) return;
        const m = NOUN_CODE.exec(cells[at]!)!;
        const code = `${m[1]!.toUpperCase()}${m[2]}`;
        const title = cells.slice(at + 1).find((c) => c.length > 3 && /[A-Za-z]{3}/.test(c) && !NOUN_CODE.test(c));
        const credits = cells.slice(at + 1).find((c) => /^\d{1,2}$/.test(c));
        if (!courses.has(code)) {
          if (!title || title.length > 150) return;
          const level = Number(m[2]![0]) * 100;
          const named = nounTitle(title, code);
          if (!named) return;
          courses.set(code, { code, title: named, ...(credits && Number(credits) > 0 && Number(credits) <= 12 && { credits: Number(credits) }), ...(level >= 100 && { level }), url: p.link });
        }
        if (!codes.includes(code)) codes.push(code);
      });
      // Synopses: a line that starts with a course code, then the lines up to the next such line.
      const prose = cheerio.load(html);
      prose('table').remove();
      const lines = prose.root().html()!.replace(/<\/(p|div|li|h\d|tr)>|<br\s*\/?>/gi, '\n').split('\n').map((l) => clean(cheerio.load(`<i>${l}</i>`).text())).filter(Boolean);
      let current = '';
      let buffer: string[] = [];
      const flush = () => {
        const text = buffer.join(' ').trim();
        // A staff profile or a reading list is not an outline.
        const outline = text.length >= 90 && text.length <= 1600 && /[,;]/.test(text) && !/\b(journal|isbn|et al|vol\.|pp\.|published|conference|supervis|ph\.?d|b\.sc|m\.sc)\b|\(\d{4}\)|@/i.test(text);
        if (current && outline && text.length > (synopses.get(current)?.length ?? 0)) synopses.set(current, text);
        buffer = [];
        current = '';
      };
      for (const line of lines) {
        const head = /^([A-Za-z]{3})\s?(\d{3})\b\s*[:.-]?\s*(.*)$/.exec(line);
        if (head && !/^(and|the|for)$/i.test(head[1]!)) {
          flush();
          current = `${head[1]!.toUpperCase()}${head[2]}`;
          // What follows the code on its own line is the title; a long tail after it is already outline.
          if (head[3]!.length > 160) buffer.push(head[3]!);
        } else if (current) {
          if (/^(\d{3}\s+level|\d\s?(st|nd|rd|th)\s+semester|total\b|staff|academic staff|list of|name of|admission|entry requirement|s\/n\b|year \d)/i.test(line) || buffer.join(' ').length > 1600) flush();
          else buffer.push(line);
        }
      }
      flush();
      if (/\bold$/i.test(name)) continue;
      if (/\bcourses\b/i.test(name)) {
        if (codes.length >= 8) lists.push({ name, url: p.link, codes });
      } else if (awardOf(name) && !/^(dr|prof|professor|reader|mr|mrs)\b/i.test(name)) homes.push({ name, award: awardOf(name)!, faculty, url: p.link, codes, official: false, paged: true });
    }
    // A programme page with its own course tables is a programme; so is one the official list names.
    // The first page read wins: faculty sites list their newest pages first, and an older copy of a
    // programme that has since moved to another faculty is left alone.
    for (const home of homes) {
      const same = listed.find((l) => l.award === home.award && subject(l.name) === subject(home.name) && l.faculty === faculty) ?? listed.find((l) => l.award === home.award && subject(l.name) === subject(home.name));
      if (!same) listed.push(home);
      else if (!same.codes.length && (home.codes.length || !same.paged) && (same.faculty === faculty || !same.official)) {
        same.name = home.name;
        same.url = home.url;
        same.paged = true;
        same.codes = [...home.codes];
      }
    }
    // A page that only lists courses belongs to the programme with the same subject; NOUN's course
    // numbers say the award (1xx-5xx first degree, 7xx postgraduate diploma, 8xx master's, 9xx doctorate).
    for (const list of lists) {
      const named = awardOf(list.name);
      const key = loose(list.name) || (host === 'fol' && named ? 'law' : '');
      let placed = 0;
      for (const award of ['bachelor', 'postgraduate-diploma', 'master', 'doctorate'] as const) {
        const codes = list.codes.filter((c) => (named ? named === award : band(c) === award));
        if (!codes.length || !key || (!named && codes.length < 8)) continue;
        let target = listed.find((l) => l.award === award && loose(l.name) === key && l.faculty === faculty) ?? listed.find((l) => l.award === award && subject(l.name) === key);
        if (!target && named && loose(list.name)) {
          target = { name: list.name.replace(/\s*(registe?rable\s+)?courses\b.*$/i, ''), award, faculty, url: list.url, codes: [], official: false, paged: true };
          listed.push(target);
        }
        if (!target) continue;
        placed += codes.length;
        if (target.codes.length) continue;
        target.codes = [...codes];
        if (!target.paged) target.url = list.url;
      }
      if (!placed) notes.push(`"${list.name}" (${list.url}) lists ${list.codes.length} courses but its programme could not be told: the courses are kept, on no programme.`);
    }
    log(`noun ${host}: ${pages.length} pages, ${homes.length} programme pages, ${lists.length} course-list pages`);
  }
  const programmes: Programme[] = [];
  for (const l of listed) {
    // A page with a degree in its name but no course list, which the official list doesn't name, is not kept.
    if (!l.official && !l.codes.length) continue;
    // An old copy, on another faculty's site, of a programme the official list puts elsewhere.
    const twins = listed.filter((o) => o.official && loose(o.name) === loose(l.name));
    if (!l.official && twins.length && !twins.some((o) => o.faculty === l.faculty)) continue;
    let id = slug(l.name);
    if (programmes.some((p) => p.id === id)) id = `${id}-${l.award}`;
    if (programmes.some((p) => p.id === id)) continue;
    programmes.push({ id, name: l.name, award: l.award, faculty: l.faculty, url: l.url, courses: l.codes });
  }

  for (const [code, synopsis] of synopses) if (courses.has(code)) courses.get(code)!.synopsis = synopsis;
  for (const p of programmes) p.courses = p.courses.filter((c) => courses.has(c));
  notes.push('spgs.nou.edu.ng (postgraduate school) serves unrelated content and was not read.');
  return {
    source: `Public e-Courseware tables and programme pages on nou.edu.ng and its faculty sites, read ${TODAY}`,
    programmes,
    courses: [...courses.values()],
    notes,
  };
}

// ─── Athabasca ────────────────────────────────────────────────────────────────

/**
 * Athabasca University. Its public course finder loads one listing of every course (code, title,
 * credits, undergraduate or graduate, and the syllabus page), and another of every programme. Which
 * courses a programme names is in its regulations in the academic calendar.
 */
async function athabasca(): Promise<Catalog> {
  const base = 'https://www.athabascau.ca/scripts/university-relations/mainsite/course-program-listings';
  const courses = new Map<string, Found>();
  const $ = cheerio.load(await page(`${base}/course-listings.php`));
  $('div.card').each((_, card) => {
    const link = $(card).find('h3 a').first();
    const m = /^([A-Z]{3,4})\s?(\d{3})\s*:?$/.exec(clean(link.find('strong').first().text()));
    const title = clean(link.find('span').first().text());
    const href = link.attr('href') ?? '';
    if (!m || !title || !/^https:\/\/www\.athabascau\.ca\/syllabi\//.test(href)) return;
    const code = `${m[1]}${m[2]}`;
    const credits = Number(clean($(card).find('p.credits > span').first().text()));
    // AU numbers junior courses 2xx, senior 3xx and 4xx, graduate 5xx and up.
    if (!courses.has(code)) courses.set(code, { code, title, ...(credits > 0 && credits <= 12 && { credits }), level: Number(m[2]![0]) * 100, url: href });
  });
  const programmes: Programme[] = [];
  const $p = cheerio.load(await page(`${base}/program-listings.php`));
  $p('div.card').each((_, card) => {
    const link = $p(card).find('h3 a').first();
    const kind = clean(link.find('.cp-area-tags').first().text()).replace(/[,: ]+$/, '');
    const special = clean(link.find('.specialization').first().text());
    const name = special && !kind.toLowerCase().includes(special.toLowerCase()) ? `${kind}: ${special}` : kind || special;
    const url = link.attr('href') ?? '';
    const award =
      awardOf(name.replace(/–.*?(:|$)/, '$1')) ?? (/university (certificate|diploma)/i.test(name) ? (/diploma/i.test(name) ? 'diploma' : 'certificate') : undefined);
    const id = slug(name);
    if (!name || !award || !/^https:\/\/www\.athabascau\.ca\//.test(url) || programmes.some((p) => p.id === id)) return;
    programmes.push({ id, name, award, url, courses: [] });
  });
  // Which courses a programme names: its summary page links to its regulations in the academic calendar,
  // and the regulations name the required courses and the lists to choose from. AU sets no year or term.
  const notes: string[] = [];
  let unread = 0;
  for (const p of programmes) {
    try {
      const $s = cheerio.load(await page(p.url!));
      const plain = (u: string) => u.replace(/\.html$/, '').split('/').pop()!.replace(/-(in|of|and|major|the)(?=-|$)/g, '');
      const mine = plain(p.url!);
      const links = [...new Set($s('a[href]').toArray().map((a) => new URL($s(a).attr('href')!, p.url).href.replace(/#.*$/, '')))]
        .filter((h) => /athabascau\.ca\/calendar\/undergraduate\/program-regulations\/.+\.html$/.test(h) || (/athabascau\.ca\/calendar\/graduate\/[a-z-]+\/[a-z0-9-]+\.html$/.test(h) && (mine.startsWith(plain(h)) || plain(h).startsWith(mine))))
        .slice(0, 3);
      for (const link of links) {
        const $c = cheerio.load(await page(link));
        $c('nav,header,footer,script,style').remove();
        for (const m of ($c('main').text() || $c('body').text()).matchAll(/\b([A-Z]{3,4})[\s ]?(\d{3})\b/g)) {
          const code = `${m[1]}${m[2]}`;
          if (courses.has(code) && !p.courses.includes(code)) p.courses.push(code);
        }
      }
      if (!p.courses.length) unread++;
    } catch {
      unread++;
    }
  }
  if (unread) notes.push(`${unread} programmes name no course in their calendar regulations (or the page could not be read): they choose from broad areas rather than set courses.`);
  return {
    source: `Athabasca University's public course and programme listings and the programme regulations in its academic calendar on athabascau.ca, read ${TODAY}`,
    programmes,
    courses: [...courses.values()],
    notes,
  };
}

// ─── University of the People ─────────────────────────────────────────────────

/**
 * University of the People. Its online catalogue (catalog.uopeople.edu) has a page per programme with
 * the required courses in tables, and a page per department with every course: title, outline, then
 * "Course Code: CS 1102 / Prerequisites / Credits". robots.txt asks for ten seconds between requests.
 */
async function uopeople(): Promise<Catalog> {
  const GAP = 10_500;
  const CODE = /^([A-Z]{2,5})\s?(\d{4})$/;
  const notes: string[] = [];
  const courses = new Map<string, Found>();
  const tabled = new Map<string, string>();
  const programmes: Programme[] = [];
  const sameTitle = (a: string, b: string) => slug(a.replace(/\(.*?\)/g, '')) === slug(b.replace(/\(.*?\)/g, ''));
  for (const [index, part] of [
    ['https://catalog.uopeople.edu/undergraduate-catalog-term-1', '/ug_term1_item/'],
    ['https://catalog.uopeople.edu/graduate-term1', '/graduate-catalog-t1/graduate-program-of-study/'],
  ] as const) {
    const $ = cheerio.load(await page(index, GAP));
    const links: { url: string; name: string }[] = [];
    $('a[href]').each((_, a) => {
      const url = $(a).attr('href')!;
      const name = clean($(a).text());
      const last = url.replace(/\/$/, '').split('/').pop()!;
      if (!url.startsWith('https://catalog.uopeople.edu') || !url.includes(part) || /arabic/i.test(url) || links.some((l) => l.url === url)) return;
      if (/^(associate|bachelor|master|certificate|doctor|courses-in|general-education-courses|the-curriculum-?\d*$)/.test(last) || /-courses$/.test(last)) links.push({ url, name });
    });
    let current: Programme | undefined;
    for (const link of links) {
      const $p = cheerio.load(await page(link.url, GAP));
      const last = link.url.replace(/\/$/, '').split('/').pop()!;
      const isProgramme = /^(associate|bachelor|master|certificate|doctor)/.test(last) && !/courses$/.test(last);
      const isCurriculum = /^the-curriculum/.test(last) && part.includes('graduate');
      if (isProgramme) {
        const name = link.name.replace(/\s+/g, ' ');
        const award = /^associate/i.test(name) ? 'diploma' : awardOf(name);
        current = award ? { id: slug(name), name, award, url: link.url, courses: [] } : undefined;
        if (current && !programmes.some((p) => p.id === current!.id)) programmes.push(current);
      } else if (!isCurriculum) current = undefined;
      // Tables of "code | title": the required and elective courses of a programme.
      $p('tr').each((_, tr) => {
        const cells = $p(tr).find('td,th').toArray().map((c) => clean($p(c).text()));
        const m = CODE.exec(cells[0] ?? '');
        if (!m || !cells[1] || cells[1].length > 140) return;
        const code = `${m[1]}${m[2]}`;
        if (!tabled.has(code)) tabled.set(code, cells[1].replace(/\s*\((proctored|proctored course)\)\s*$/i, ''));
        if (current && (isProgramme || isCurriculum) && !current.courses.includes(code)) current.courses.push(code);
      });
      // Graduate programmes list their courses as bullet points: "BUS 5110 Managerial Accounting".
      if (current && (isProgramme || isCurriculum))
        $p('.entry-content li').each((_, li) => {
          const m = /^([A-Z]{2,5})\s?(\d{4})\b/.exec(clean($p(li).text()));
          if (m && !current!.courses.includes(`${m[1]}${m[2]}`)) current!.courses.push(`${m[1]}${m[2]}`);
        });
      // Course pages: each course is a heading, its outline, then the paragraph with its code.
      $p('p').each((_, p) => {
        const text = clean($p(p).text());
        const m = /Course Code(?: in English)?:\s*([A-Z]{2,5})\s?(\d{4})\b/.exec(text);
        if (!m) return;
        const code = `${m[1]}${m[2]}`;
        const heading = $p(p).prevAll('h3,h4').first();
        const title = clean(heading.text()).replace(/\s*\((proctored|proctored course|\d+ credits?)\)\s*$/i, '');
        const credits = Number(/Credits:\s*(\d+)/.exec(text)?.[1] ?? 0);
        if (!title || title.length > 140 || courses.has(code)) return;
        const between = $p(p).prevUntil('h3,h4').toArray().reverse().map((el) => clean($p(el).text())).filter((t) => t && !/Course Code:/.test(t));
        const synopsis = between.join(' ').slice(0, 1800);
        courses.set(code, { code, title, ...(credits > 0 && credits <= 12 && { credits }), level: Number(m[2]![0]) * 1000, url: link.url, ...(synopsis.length >= 90 && { synopsis }) });
      });
    }
  }
  // A course's title is on its programme's table too: where the two disagree the course page was
  // misread, so the table's title stands and the outline is dropped.
  let disagreed = 0;
  for (const [code, title] of tabled) {
    const course = courses.get(code);
    if (!course) continue;
    if (!sameTitle(course.title, title)) {
      disagreed++;
      course.title = title;
      delete course.synopsis;
    }
  }
  if (disagreed) notes.push(`${disagreed} course titles differed between a programme table and the course page; the table's title was kept and the outline dropped.`);
  for (const p of programmes) p.courses = p.courses.filter((c) => courses.has(c));
  return {
    source: `University of the People's online catalogue (catalog.uopeople.edu, undergraduate and graduate), read ${TODAY}`,
    programmes: programmes.filter((p) => p.courses.length),
    courses: [...courses.values()],
    notes,
  };
}

// ─── IGNOU ────────────────────────────────────────────────────────────────────

const IGNOU_SCHOOL_PAGES = [28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];

/**
 * Indira Gandhi National Open University. Each of its 21 Schools of Studies has a page on ignou.ac.in
 * listing its programmes; each programme page lists its courses (code, title, credits, semester) and,
 * for many, a short introduction to the course.
 */
async function ignou(): Promise<Catalog> {
  const base = 'https://www.ignou.ac.in';
  const notes: string[] = [];
  const courses = new Map<string, Found>();
  const programmes: Programme[] = [];
  const seen = new Set<string>();
  let unnamed = 0;
  for (const n of IGNOU_SCHOOL_PAGES) {
    let $: cheerio.CheerioAPI;
    try {
      $ = cheerio.load(await page(`${base}/pages/${n}`));
    } catch (e) {
      notes.push(`School page ${n} could not be read: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    // The breadcrumb's last link is the school itself ("School of Sciences").
    const faculty = $(`a[href="${n}"], a[href="/pages/${n}"]`).toArray().map((a) => clean($(a).text()).replace(/\s*\([A-Z]+\)$/, '')).find((t) => /^School of/i.test(t)) ?? '';
    const links = $('a[href^="/schools/programme/"]').toArray().map((a) => ({ href: $(a).attr('href')!, text: clean($(a).text()) }));
    for (const link of links) {
      const pcode = decodeURIComponent(link.href.split('/').pop()!);
      if (seen.has(pcode) || !/^[A-Za-z0-9_()-]+$/.test(pcode)) continue;
      seen.add(pcode);
      let $p: cheerio.CheerioAPI;
      try {
        $p = cheerio.load(await page(`${base}${link.href}`));
      } catch {
        notes.push(`Programme page ${pcode} could not be read.`);
        continue;
      }
      const heading = $p('h1,h2,h3,h4,h5').toArray().map((h) => clean($p(h).text())).find((t) => t.startsWith(`${pcode}:`)) ?? '';
      const online = /\(online\)\s*$/i.test(heading);
      const name = `${link.text.replace(new RegExp(`\\s*\\(${pcode.replace(/[()]/g, '\\$&')}\\)\\s*$`), '').trim()}${online ? ' (Online)' : ''}`;
      const codes: string[] = [];
      $p('div.detail-box').each((_, box) => {
        const m = /^([A-Za-z]{2,8}[A-Za-z0-9() -]{0,12}?)\s*:\s*(.{2,})$/.exec(clean($p(box).find('h5').first().text()));
        if (!m) return;
        const code = m[1]!.replace(/\s+/g, '').toUpperCase();
        // A few laboratory components carry a bracketed suffix ("LSE-04(L)"): they are left out.
        if (!/\d/.test(code) || !/^[A-Z]{2,8}[A-Z0-9-]*$/.test(code) || code.length > 16) return;
        const facts = clean($p(box).find('p').first().text());
        const credits = Number(/Credits:\s*(\d+)/.exec(facts)?.[1] ?? 0);
        const term = Number(/Semester\s*(\d+)/i.exec(facts)?.[1] ?? 0) || (/Year\s*1\b/i.test(facts) ? 1 : 0);
        if (!codes.includes(code)) codes.push(code);
        const target = $p(box).find('a[data-bs-target]').attr('data-bs-target');
        let synopsis = '';
        if (target && /^#[\w-]+$/.test(target))
          $p(target).find('tr').each((_, tr) => {
            if (/course introduction/i.test(clean($p(tr).find('th').text()))) synopsis = clean($p(tr).find('td').text()).slice(0, 1800);
          });
        const old = courses.get(code);
        if (old) {
          if (term >= 1 && term <= 2) old.first = true;
          if (!old.synopsis && synopsis.length >= 90) old.synopsis = synopsis;
          return;
        }
        courses.set(code, {
          code,
          // Titles in Hindi, Sanskrit or Urdu are kept exactly as written.
          title: /[^\u0000-ɏ]/.test(m[2]!) ? clean(m[2]!) : titled(m[2]!),
          ...(credits > 0 && credits <= 40 && { credits }),
          url: `${base}${link.href}`,
          ...(synopsis.length >= 90 && { synopsis }),
          ...(term >= 1 && term <= 2 && { first: true }),
        });
      });
      const award = awardOf(name);
      if (!award) {
        unnamed++;
        continue;
      }
      programmes.push({ id: slug(pcode), name, award, ...(faculty && { faculty }), url: `${base}${link.href}`, courses: codes });
    }
    log(`ignou ${faculty}: ${links.length} programme links, ${courses.size} courses so far`);
  }
  if (unnamed) notes.push(`${unnamed} offerings whose name states no award (awareness and appreciation programmes, qualification packs) are not listed as programmes; their courses are kept.`);
  return {
    source: `Programme pages of IGNOU's Schools of Studies on ignou.ac.in, read ${TODAY}`,
    programmes,
    courses: [...courses.values()],
    notes,
  };
}

// ─── Wawasan Open University ──────────────────────────────────────────────────

/**
 * Wawasan Open University (Malaysia). The site's sitemap names every programme page, and each page has
 * its course tables: number, course code, course title, credit hours. WOU writes a code with its credit
 * hours after a slash ("DDS501/03"); the code here is the part before the slash.
 */
async function wawasan(): Promise<Catalog> {
  const notes: string[] = [];
  const courses = new Map<string, Found>();
  const programmes: Programme[] = [];
  const urls = [...(await page('https://www.wou.edu.my/programmes-sitemap.xml')).matchAll(/<loc>(https:\/\/www\.wou\.edu\.my\/programmes\/(diploma|bachelor|master|doctorate)\/[a-z0-9-]+\/)<\/loc>/g)].map((m) => ({ url: m[1]!, kind: m[2]! }));
  for (const { url, kind } of urls) {
    let $: cheerio.CheerioAPI;
    try {
      $ = cheerio.load(await page(url));
    } catch {
      notes.push(`${url} could not be read.`);
      continue;
    }
    // The page heading is the programme's name; the browser title adds search words ("... in Malaysia").
    const name =
      clean($('h1.dsm-dual-heading-main').first().find('span').toArray().map((span) => $(span).text()).join(' ')).replace(/^Your \S+\s+/i, '') ||
      clean($('title').first().text())
        .replace(/\s*\|.*$/, '')
        .replace(/\s+(in\s+)?Malaysia$/i, '');
    const codes: string[] = [];
    $('tr').each((_, tr) => {
      const cells = $(tr).find('td').toArray().map((c) => clean($(c).text()));
      const at = cells.findIndex((c) => /^[A-Z]{3,4}\d{3,4}(\/\d{2})?$/.test(c));
      if (at < 0 || at > 1 || !cells[at + 1]) return;
      const code = cells[at]!.split('/')[0]!;
      // Footnote marks and the "APEL.C" tag are not part of a title.
      const title = cells[at + 1]!
        .replace(/\(?\s*(OR\s+)?APEL[ .]?C\s*\)?/g, ' ')
        .replace(/\s*\*+\s?[A-Za-z]{0,2}\.?(\s[a-z])?(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\s+OR$/, '');
      const credits = Number(cells[at + 2]);
      if (title.length < 3 || title.length > 140) return;
      if (!codes.includes(code)) codes.push(code);
      if (!courses.has(code)) courses.set(code, { code, title, ...(credits > 0 && credits <= 40 && { credits }), url });
    });
    const award = (kind === 'doctorate' ? 'doctorate' : kind === 'master' ? 'master' : kind === 'bachelor' ? 'bachelor' : 'diploma') satisfies Award;
    if (!name || programmes.some((p) => p.id === slug(name))) continue;
    programmes.push({ id: slug(name), name, award, url, courses: codes });
  }
  return {
    source: `Programme pages on wou.edu.my (from the site's programme sitemap), read ${TODAY}`,
    programmes,
    courses: [...courses.values()],
    notes,
  };
}

// ─── Gather ───────────────────────────────────────────────────────────────────

const GATHERERS: Record<string, () => Promise<Catalog>> = { 'noun-ng': noun, 'au-ca': athabasca, 'uopeople-us': uopeople, 'ignou-in': ignou, 'wou-my': wawasan };

export const catalogFile = (id: string) => join(WORK, 'catalog', `${id}.json`);
async function gather() {
  for (const school of SCHOOLS) {
    if (ONLY && !ONLY.includes(school.id)) continue;
    const gatherer = GATHERERS[school.id];
    if (!gatherer) continue;
    try {
      const catalog = await gatherer();
      const order = (a: Found, b: Found) => a.code.localeCompare(b.code, 'en', { numeric: true });
      catalog.courses.sort(order);
      writeJson(catalogFile(school.id), catalog);
      log(`${school.id}: ${catalog.programmes.length} programmes, ${catalog.courses.length} courses, ${catalog.courses.filter((c) => c.synopsis).length} with an official outline`);
      for (const n of catalog.notes) log(`  note: ${n}`);
    } catch (e) {
      log(`${school.id}: FAILED ${e instanceof Error ? e.message : e}`);
      if (!existsSync(catalogFile(school.id))) writeJson(catalogFile(school.id), { source: '', programmes: [], courses: [], notes: [`Catalogue could not be read: ${e instanceof Error ? e.message : e}`] });
    }
  }
}
const catalogs = new Map<string, Catalog | null>();
/**
 * A school's catalogue as gathered, with what the handbooks added (NOUN: scripts/schools-handbooks.ts).
 * A school gathered by another script (scripts/schools-gather-*.ts write data/schools/<id>.json
 * themselves) has no catalogue here: its data file is read instead and is never rewritten by `build`.
 */
export function catalogOf(id: string, fresh = false): Catalog | null {
  if (!fresh && catalogs.has(id)) return catalogs.get(id)!;
  let catalog = readJson<Catalog | null>(catalogFile(id), null);
  // Only the five schools gathered here are built from a catalogue; any other school with courses in its
  // data file is read from that file, whatever is in the catalogue folder.
  if (!GATHERERS[id] || !catalog?.courses.length) {
    const made = readJson<{ source?: string; programmes?: Programme[]; courses?: Found[] } | null>(join(DATA, `${id}.json`), null);
    if (made?.courses?.length) catalog = { source: made.source ?? '', programmes: made.programmes ?? [], courses: made.courses, notes: [], external: true };
  }
  const extra = readJson<Extra | null>(join(WORK, 'catalog', `${id}.extra.json`), null);
  if (catalog && extra && !catalog.external) {
    const codes = new Set(catalog.courses.map((c) => c.code));
    for (const c of extra.courses) if (!codes.has(c.code)) catalog.courses.push(c), codes.add(c.code);
    catalog.courses.sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
    for (const p of extra.added ?? []) if (!catalog.programmes.some((x) => x.id === p.id)) catalog.programmes.push({ ...p, courses: p.courses.filter((c) => codes.has(c)), ...(p.terms && { terms: p.terms.map((t) => ({ ...t, courses: t.courses.filter((c) => codes.has(c)) })).filter((t) => t.courses.length) }) });
    for (const p of catalog.programmes) {
      const more = extra.programmes[p.id];
      if (!more) continue;
      const listed = more.courses.filter((c) => codes.has(c));
      // A programme that already has its list keeps it; the handbook adds the year and semester when
      // it is plainly the same list (most of its courses are on it).
      if (p.courses.length && listed.filter((c) => p.courses.includes(c)).length < listed.length * 0.5) continue;
      if (!p.courses.length) p.url = more.url;
      for (const c of listed) if (!p.courses.includes(c)) p.courses.push(c);
      const terms = more.terms.map((t) => ({ ...t, courses: t.courses.filter((c) => codes.has(c)) })).filter((t) => t.courses.length && (t.year || t.semester));
      if (terms.length) p.terms = terms;
    }
  }
  catalogs.set(id, catalog);
  return catalog;
}

// ─── Vultr ────────────────────────────────────────────────────────────────────

const VULTR_BASE = 'https://api.vultrinference.com/v1';
const SPEND = join(WORK, 'spend.json');
type Ledger = { vultrUsd: number; calls: number; byModel: Record<string, number> };
export const money = readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} });
function charge(model: string, usd: number) {
  // Two jobs may run at once (catalogues and guides): the file, not this process, holds the total.
  Object.assign(money, readJson<Ledger>(SPEND, money));
  money.vultrUsd = Math.round((money.vultrUsd + usd) * 1e6) / 1e6;
  money.calls++;
  money.byModel[model] = Math.round(((money.byModel[model] ?? 0) + usd) * 1e6) / 1e6;
  writeFileSync(SPEND, JSON.stringify(money, null, 1));
}
export class OutOfMoney extends Error {}
/** Calls in flight can each add a cent or so, so stop with a little left. */
const RESERVE = 0.15;
export const canSpend = () => money.vultrUsd < BUDGET - RESERVE;

const queues = new Map<string, { running: number; waiting: (() => void)[] }>();
async function slot<T>(model: string, work: () => Promise<T>): Promise<T> {
  if (!queues.has(model)) queues.set(model, { running: 0, waiting: [] });
  const q = queues.get(model)!;
  if (q.running >= CALLS) await new Promise<void>((r) => q.waiting.push(r));
  q.running++;
  try {
    return await work();
  } finally {
    q.running--;
    q.waiting.shift()?.();
  }
}

type Completion = { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
/**
 * One JSON answer from a Vultr model with its thinking turned off (as scripts/word-games-content.ts does:
 * left on, these models think for thousands of tokens per call). A wrong shape goes back to the model
 * once. Null when the answer was unusable twice. Every call is charged and logged in .schools/calls.jsonl.
 */
export async function ask<T>(model: string, task: string, prompt: string, schema: z.ZodType<T>, shape: string, temperature: number, maxTokens = 6000): Promise<T | null> {
  if (!canSpend()) throw new OutOfMoney();
  const messages: { role: string; content: string }[] = [{ role: 'user', content: `${prompt}\n\nAnswer with one JSON object and nothing else, in exactly this shape: ${shape}` }];
  let problem = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const data = await slot(model, async () => {
      for (let tries = 0; tries < 5; tries++) {
        if (tries) await pause(3000 * 2 ** tries);
        if (!canSpend()) throw new OutOfMoney();
        try {
          const res = await fetch(`${VULTR_BASE}/chat/completions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${config.VULTR_INFERENCE_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages,
              max_tokens: maxTokens,
              temperature,
              response_format: { type: 'json_object' },
              chat_template_kwargs: model.startsWith('qwen') ? { enable_thinking: false } : { thinking: false },
            }),
            signal: AbortSignal.timeout(240_000),
          });
          if (res.status === 429 || res.status >= 500) continue;
          if (!res.ok) throw new Error(`Vultr refused the request (HTTP ${res.status})`);
          return (await res.json()) as Completion;
        } catch (e) {
          if (e instanceof Error && /refused/.test(e.message)) throw e;
        }
      }
      return null;
    });
    if (!data) {
      appendFileSync(join(WORK, 'calls.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), model, task, error: 'no answer' })}\n`);
      return null;
    }
    const usage: Pick<VultrUsage, 'inputTokens' | 'outputTokens'> = { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 };
    const usd = vultrCost(model, usage);
    charge(model, usd);
    const choice = data.choices?.[0];
    const text = choice?.message?.content ?? '';
    try {
      if (choice?.finish_reason === 'length') throw new Error('The answer was cut off before the JSON ended; write it shorter');
      const parsed = schema.safeParse(parseModelJson(text));
      if (!parsed.success) throw new Error(parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      appendFileSync(join(WORK, 'calls.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), model, task, ...usage, usd: Math.round(usd * 1e6) / 1e6, attempt })}\n`);
      return parsed.data;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
      appendFileSync(join(WORK, 'calls.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), model, task, ...usage, usd: Math.round(usd * 1e6) / 1e6, attempt, error: problem.slice(0, 200) })}\n`);
      messages.push({ role: 'assistant', content: text.slice(0, 6000) }, { role: 'user', content: `That answer can't be used: ${problem.slice(0, 1200)}\nSend the whole JSON object again, corrected. JSON only.` });
    }
  }
  return null;
}

/** Runs `work` over `items`, `width` at a time; stops quietly when the money runs out. */
export async function pool<T>(items: T[], width: number, work: (item: T) => Promise<void>) {
  let next = 0;
  let out = false;
  await Promise.all(
    Array.from({ length: Math.min(width, items.length) }, async () => {
      while (!out && next < items.length) {
        const item = items[next++]!;
        try {
          await work(item);
        } catch (e) {
          if (e instanceof OutOfMoney) out = true;
          else log(`  failed: ${e instanceof Error ? e.message : e}`);
        }
      }
    }),
  );
  return out;
}

// ─── Outlines in our own words ────────────────────────────────────────────────

export const outlineFile = (school: string) => join(WORK, 'outlines', `${school}.json`);
const Outlines = z.object({ courses: z.array(z.object({ code: z.string(), outline: z.array(z.string().min(3).max(110)).min(3).max(10) })) });

/** Topic phrases must be ours: none may lift a run of seven or more words from the official text. */
export function lifted(phrase: string, synopsis: string) {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const source = ` ${words(synopsis).join(' ')} `;
  const w = words(phrase);
  for (let i = 0; i + 7 <= w.length; i++) if (source.includes(` ${w.slice(i, i + 7).join(' ')} `)) return true;
  return false;
}

async function outline() {
  if (!vultrConfigured()) throw new Error('not-configured: set VULTR_INFERENCE_API_KEY in apps/server/.env');
  for (const school of SCHOOLS) {
    if (ONLY && !ONLY.includes(school.id)) continue;
    const catalog = catalogOf(school.id);
    if (!catalog) continue;
    const done = readJson<Record<string, string[]>>(outlineFile(school.id), {});
    const todo = catalog.courses.filter((c) => c.synopsis && !done[c.code]);
    if (!todo.length) continue;
    const batches: Found[][] = [];
    for (let i = 0; i < todo.length; i += 8) batches.push(todo.slice(i, i + 8));
    log(`${school.id}: outlines for ${todo.length} courses in ${batches.length} calls`);
    const stopped = await pool(batches, CALLS, async (batch) => {
      const prompt = `Below are official course outlines from ${school.name}. For each course, list what it covers as 4 to 8 short topic phrases (2 to 8 words each) in YOUR OWN WORDS: plain names of the topics a student will study, in a sensible study order. Do not copy sentences or long runs of words from the text, do not add topics that are not there, and leave out admin (credit units, prerequisites, assessment).

${batch.map((c) => `### ${c.code}: ${c.title}\n${c.synopsis}`).join('\n\n')}`;
      const answer = await ask(WRITER, `outline ${school.id} ${batch[0]!.code}`, prompt, Outlines, '{"courses":[{"code":"ABC101","outline":["topic phrase","topic phrase"]}]}', 0.3, 4000);
      if (!answer) return;
      for (const item of answer.courses) {
        const course = batch.find((c) => c.code === item.code.replace(/\s+/g, '').toUpperCase());
        if (!course) continue;
        const phrases = item.outline.map((p) => clean(p).replace(/[.;]$/, '')).filter((p) => p.length >= 3 && !lifted(p, course.synopsis!));
        if (phrases.length >= 3) done[course.code] = phrases.slice(0, 8);
      }
      writeJson(outlineFile(school.id), done);
    });
    log(`${school.id}: ${Object.keys(done).length} outlines so far ($${money.vultrUsd.toFixed(3)} spent)`);
    if (stopped) return log('Out of money: stopped.');
  }
}

// ─── Notes ────────────────────────────────────────────────────────────────────

const Draft = z.object({
  summary: z.string().min(40).max(900),
  keyTopics: z.array(z.object({ title: z.string().min(2).max(120), notes: z.string().min(450).max(4000) })).min(4).max(6),
  practice: z
    .array(z.object({ q: z.string().min(8).max(600), options: z.array(z.string().min(1).max(300)).length(4), answer: z.number().int().min(0).max(3), why: z.string().min(8).max(700) }))
    .min(5)
    .max(8),
});
type Draft = z.infer<typeof Draft>;
const Check = z.object({
  answers: z.array(z.object({ n: z.number().int(), answer: z.number().int().min(-1).max(3), why: z.string().max(600) })),
  wrongFacts: z.array(z.string().max(400)),
});
const Audit = z.object({ ok: z.boolean(), problems: z.array(z.string().max(400)) });

export type NoteState = { status: 'done' | 'failed'; tries: number; kept?: number; dropped?: number; audited?: boolean; why?: string };
export const stateFile = join(WORK, 'notes', 'state.json');
export const noteState = readJson<Record<string, NoteState>>(stateFile, {});
export const saveState = () => writeJson(stateFile, noteState);

export function levelWords(school: SchoolInfo, c: Found) {
  if (school.id === 'noun-ng' && c.level) {
    if (c.level <= 500) return `${c.level}-level (year ${c.level / 100} of a Nigerian bachelor's degree)`;
    if (c.level === 700) return '700-level (postgraduate diploma)';
    return `${c.level}-level (${c.level >= 900 ? 'doctoral' : "master's"})`;
  }
  if (school.id === 'au-ca' && c.level) {
    if (c.level < 300) return `${c.level}-level (junior undergraduate: first or second year of a Canadian bachelor's degree)`;
    if (c.level < 500) return `${c.level}-level (senior undergraduate)`;
    return `${c.level}-level (graduate)`;
  }
  return c.level !== undefined ? `level ${c.level} as ${school.short} numbers its courses` : 'university level (see the programmes it belongs to)';
}

/** The programmes a course is on, by school and code: context for a course with no published outline. */
const programmesOf = new Map<string, string[]>();
export function onProgrammes(school: SchoolInfo, code: string) {
  if (!programmesOf.has(school.id)) {
    const byCode: Record<string, string[]> = {};
    for (const p of catalogOf(school.id)?.programmes ?? []) for (const c of p.courses) (byCode[c] ??= []).push(`${p.name} (${p.award})`);
    for (const [c, names] of Object.entries(byCode)) programmesOf.set(`${school.id}/${c}`, names);
    programmesOf.set(school.id, []);
  }
  return programmesOf.get(`${school.id}/${code}`) ?? [];
}

/** A fair, repeatable shuffle of a question's options, so the right answer isn't always the first. */
export function reorder(seed: string, q: Draft['practice'][number]) {
  const order = q.options.map((_, i) => i).sort((a, b) => createHash('sha1').update(`${seed}:${a}`).digest('hex').localeCompare(createHash('sha1').update(`${seed}:${b}`).digest('hex')));
  return { q: q.q, options: order.map((i) => q.options[i]!), answer: order.indexOf(q.answer), why: q.why };
}
export const citesLetter = (text: string) => /\b(option|choice|answer)\s+\(?[A-D]\)?\b|\b(all|none) of the above\b/i.test(text);

async function writeNote(school: SchoolInfo, course: Found, topics: string[] | undefined) {
  const key = `${school.id}/${course.code}`;
  const state = noteState[key] ?? { status: 'failed', tries: 0 };
  const basis = topics?.length
    ? `The course's outline, as topic phrases:\n${topics.map((t) => `- ${t}`).join('\n')}${course.synopsis ? `\n\nThe official outline it was taken from (for accuracy only; do not copy its wording):\n${course.synopsis}` : ''}`
    : 'No outline is published for this course: cover what a course with exactly this title, at this level and on these programmes, standardly covers, and nothing exotic.';
  const taughtOn = onProgrammes(school, course.code);
  const head = `University: ${school.name} (${school.country})\nCourse: ${course.code}: ${course.title}\nLevel: ${levelWords(school, course)}${course.credits ? `\nCredits: ${course.credits}` : ''}${taughtOn.length ? `\nTaught on: ${taughtOn.slice(0, 5).join('; ')}` : ''}`;
  let feedback = '';
  for (; state.tries < 2; ) {
    state.tries++;
    const draft = await ask(
      WRITER,
      `write ${key}`,
      `You write study notes for Knowzone, a study app used mostly by Nigerian and African students and by adult learners worldwide. Write notes for one university course.

${head}

${basis}

Write, in clear English:
- "summary": 2-3 sentences on what the course covers and why it matters.
- "keyTopics": exactly 5 topics that together cover the outline. Each has a short "title" and "notes": 150-300 words of markdown (short paragraphs, a few bullet points, **bold** key terms; formulas in plain text such as F = ma, no LaTeX). Teach the content itself at this course's level: define terms, explain how and why, and give one concrete example (from Nigeria or Africa where that is natural, otherwise from anywhere). Every statement must be accurate and standard for the subject.
- "practice": exactly 6 multiple-choice questions on the notes, mixing recall with understanding and application. Each has "q", exactly 4 "options" with ONE clearly correct option, "answer" (the 0-based position of the correct option) and "why" (1-2 sentences explaining it without naming an option's letter or position). No "all of the above" or "none of the above". Wrong options must be plausible but definitely wrong.

Never mention this university's lecturers, exams, grading, textbooks or course materials, and never say "this course material". Do not invent statistics, dates, case names, statute sections or quotations; state only what you are sure of.${feedback}`,
      Draft,
      '{"summary":"...","keyTopics":[{"title":"...","notes":"markdown"}],"practice":[{"q":"...","options":["...","...","...","..."],"answer":0,"why":"..."}]}',
      0.6,
      7000,
    );
    if (!draft) {
      state.why = 'the writer gave no usable answer';
      continue;
    }
    const usable = draft.practice.filter((q) => !citesLetter(`${q.q} ${q.why} ${q.options.join(' ')}`) && new Set(q.options.map((o) => o.trim().toLowerCase())).size === 4);
    const check = await ask(
      CHECKER,
      `check ${key}`,
      `You are checking study notes and practice questions written for a university course. Be strict and independent.

${head}

NOTES
${draft.keyTopics.map((t) => `## ${t.title}\n${t.notes}`).join('\n\n')}

QUESTIONS (the answer key is hidden from you)
${usable.map((q, n) => `${n + 1}. ${q.q}\n${q.options.map((o, i) => `   (${i}) ${o}`).join('\n')}`).join('\n')}

1. Answer every question yourself from your own knowledge of the subject. For each give "n" (its number), "answer" (the number in brackets of the one correct option) and "why" (one sentence). If no option is correct, or more than one is defensibly correct, or the question is unclear, give "answer": -1.
2. "wrongFacts": every statement in the NOTES that is factually wrong or seriously misleading for this subject, quoted briefly with the correction. Only real errors: not style, not omissions. An empty list if there are none.`,
      Check,
      '{"answers":[{"n":1,"answer":0,"why":"..."}],"wrongFacts":["..."]}',
      0.1,
      3000,
    );
    if (!check) {
      state.why = 'the checker gave no usable answer';
      continue;
    }
    const kept = usable.filter((q, n) => check.answers.find((a) => a.n === n + 1)?.answer === q.answer);
    writeJson(join(WORK, 'notes', `${school.id}__${course.code.replace(/[^A-Z0-9]/g, '_')}.try${state.tries}.json`), { draft, check, kept: kept.length });
    if (check.wrongFacts.length) {
      state.why = `wrong facts: ${check.wrongFacts.join(' | ').slice(0, 500)}`;
      feedback = `\n\nAn earlier draft was turned away for these errors; do not repeat them:\n${check.wrongFacts.map((f) => `- ${f}`).join('\n')}`;
      continue;
    }
    if (kept.length < 3) {
      state.why = `the checker agreed with only ${kept.length} of ${draft.practice.length} answers`;
      continue;
    }
    const note: SchoolNote = {
      code: course.code,
      school: school.id,
      title: course.title,
      summary: draft.summary.trim(),
      keyTopics: draft.keyTopics.map((t) => ({ title: t.title.trim(), notes: t.notes.trim() })),
      practice: kept.map((q, n) => reorder(`${key}:${n}`, q)),
      generated: TODAY,
      model: WRITER,
      checked: true,
      basis: topics?.length ? 'outline' : 'title',
    };
    const audited = parseInt(createHash('sha1').update(key).digest('hex').slice(0, 6), 16) % AUDIT_ONE_IN === 0;
    if (audited) {
      const audit = await ask(
        AUDITOR,
        `audit ${key}`,
        `You are the final reviewer of study notes for a university course, before students see them.

${head}
${topics?.length ? `Outline: ${topics.join('; ')}` : ''}

${JSON.stringify({ summary: note.summary, keyTopics: note.keyTopics, practice: note.practice })}

Set "ok" to false only if you find a real problem: a factual error, a practice question whose marked answer ("answer" is the 0-based position in "options") is wrong or which has two correct options, content that is clearly off the course's title and outline, or content far below or above the course's level. List each problem briefly in "problems". If it is sound, answer ok true with an empty list.`,
        Audit,
        '{"ok":true,"problems":[]}',
        0.1,
        1500,
      );
      appendFileSync(join(WORK, 'notes', 'audits.jsonl'), `${JSON.stringify({ key, try: state.tries, ...(audit ?? { ok: null, problems: ['no answer'] }) })}\n`);
      if (audit && !audit.ok) {
        state.why = `auditor: ${audit.problems.join(' | ').slice(0, 500)}`;
        feedback = `\n\nAn earlier draft was turned away by a reviewer for these problems; avoid them:\n${audit.problems.map((f) => `- ${f}`).join('\n')}`;
        continue;
      }
    }
    SchoolNote.parse(note);
    mkdirSync(join(NOTES, school.id), { recursive: true });
    writeJson(join(NOTES, school.id, `${course.code.replace(/[^A-Z0-9.&-]/g, '_')}.json`), note);
    noteState[key] = { status: 'done', tries: state.tries, kept: kept.length, dropped: draft.practice.length - kept.length, audited };
    return saveState();
  }
  noteState[key] = { ...state, status: 'failed' };
  saveState();
}

/** NOUN's general (GST) and 100-200 level courses first, then the rest of NOUN, then other schools' first years. */
function noteOrder(): { school: SchoolInfo; course: Found; topics?: string[] }[] {
  const out: { school: SchoolInfo; course: Found; topics?: string[]; rank: number }[] = [];
  for (const school of SCHOOLS) {
    if (ONLY && !ONLY.includes(school.id)) continue;
    const catalog = catalogOf(school.id);
    if (!catalog?.courses.length) continue;
    const outlines = readJson<Record<string, string[]>>(outlineFile(school.id), {});
    const taught = new Set(catalog.programmes.flatMap((p) => p.courses));
    for (const course of catalog.courses) {
      // Notes are in English only for now: a course titled in another script waits.
      if (/[^\u0000-ɏ -⁯]/.test(course.title)) continue;
      // A project, seminar, teaching practice or industrial attachment has nothing to write notes on.
      if (/\b(project|seminar|practicum|siwes|industrial (training|attachment|work)|teaching practice|dissertation|thesis|research project|internship|field ?work|field trip|practical attachment)\b/i.test(course.title)) continue;
      const topics = outlines[course.code] ?? course.outline;
      let rank: number;
      if (school.id === 'noun-ng') {
        const general = /^(GST|NOU|ENT)/.test(course.code);
        const level = course.level ?? 900;
        rank = general ? 0 : level <= 200 ? 1 : level <= 400 ? 3 : level <= 500 ? 4 : 6;
      } else {
        const first = course.first ?? school.firstYear?.(course) ?? false;
        // Other schools: courses with a published outline first, and first-year courses first among those.
        rank = 7 + (topics ? 0 : 2) + (first ? 0 : 1);
      }
      // Within a band, courses with an official outline and on a programme come first.
      out.push({ school, course, topics, rank: rank + (topics ? 0 : 0.5) + (taught.has(course.code) ? 0 : 0.2) });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || (a.course.level ?? 0) - (b.course.level ?? 0) || a.course.code.localeCompare(b.course.code));
}

async function notes() {
  if (!vultrConfigured()) throw new Error('not-configured: set VULTR_INFERENCE_API_KEY in apps/server/.env');
  // --redo-failed gives the courses the checker or the auditor turned away two fresh tries.
  if (args.includes('--redo-failed')) {
    for (const [key, state] of Object.entries(noteState)) if (state.status === 'failed' && (!ONLY || ONLY.includes(key.split('/')[0]!))) delete noteState[key];
    saveState();
  }
  const todo = noteOrder()
    .filter(({ school, course }) => !noteState[`${school.id}/${course.code}`] || (noteState[`${school.id}/${course.code}`]!.status === 'failed' && noteState[`${school.id}/${course.code}`]!.tries < 2 && args.includes('--retry')))
    .slice(0, MAX_NOTES);
  log(`notes: ${todo.length} course codes to write, $${money.vultrUsd.toFixed(3)} of $${BUDGET} spent`);
  let made = 0;
  const stopped = await pool(todo, CALLS, async ({ school, course, topics }) => {
    await writeNote(school, course, topics);
    if (++made % 25 === 0) log(`  ${made}/${todo.length} tried, ${Object.values(noteState).filter((s) => s.status === 'done').length} notes in all, $${money.vultrUsd.toFixed(3)} spent`);
  });
  log(stopped ? `Stopped at the budget: $${money.vultrUsd.toFixed(3)} of $${BUDGET}.` : `notes: done, $${money.vultrUsd.toFixed(3)} spent`);
}

// ─── Build the data files ─────────────────────────────────────────────────────

function build() {
  const index = [];
  for (const school of SCHOOLS) {
    const catalog = catalogOf(school.id, true);
    const outlines = readJson<Record<string, string[]>>(outlineFile(school.id), {});
    const courses: Course[] = catalog?.external ? (catalog.courses as Course[]) : (catalog?.courses ?? []).map(({ synopsis: _synopsis, first: _first, ...c }) => ({ ...c, ...(outlines[c.code] ? { outline: outlines[c.code] } : {}) }));
    const codes = new Set(courses.map((c) => c.code));
    const programmes = (catalog?.programmes ?? []).map((p) => ({ ...p, courses: p.courses.filter((c) => codes.has(c)) }));
    // A school another script gathered: its file stays exactly as that script wrote it.
    const theirs = !GATHERERS[school.id] ? readJson<{ updated?: string; programmes?: unknown[]; courses?: unknown[] } | null>(join(DATA, `${school.id}.json`), null) : null;
    if (theirs) {
      const fits = School.safeParse(theirs);
      if (!fits.success) log(`${school.id}: its data file does not fit the schema: ${fits.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    }
    const file = theirs ? null : School.parse({
      id: school.id,
      name: school.name,
      short: school.short,
      country: school.country,
      countryCode: school.countryCode,
      website: school.website,
      catalogueUrl: school.catalogueUrl,
      updated: TODAY,
      source: catalog?.source || `Listed from ${new URL(school.website).hostname}; its course catalogue has not been read yet (${TODAY})`,
      programmes,
      courses,
    });
    // Schools gathered elsewhere are only given a placeholder file here when they have none at all.
    if (file && (GATHERERS[school.id] || !existsSync(join(DATA, `${school.id}.json`)))) writeJson(join(DATA, `${school.id}.json`), file);
    // Notes follow the catalogue: a note for a code that has gone, or written from a title that has
    // since been corrected to something else, is removed (the next notes run writes it again).
    const dir = join(NOTES, school.id);
    if (existsSync(dir))
      for (const name of readdirSync(dir)) {
        const note = readJson<SchoolNote | null>(join(dir, name), null);
        const course = note && courses.find((c) => c.code === note.code);
        // Notes from before `basis` existed: every outline was written before its school's notes were.
        const basis = note?.basis ?? (note && outlines[note.code] ? 'outline' : 'title');
        if (note && course && note.title === course.title && note.basis) continue;
        if (note && course && slug(note.title) === slug(course.title)) writeJson(join(dir, name), { ...note, title: course.title, basis });
        else {
          rmSync(join(dir, name));
          if (note) delete noteState[`${school.id}/${note.code}`];
          saveState();
        }
      }
    index.push({ id: school.id, name: school.name, short: school.short, country: school.country, countryCode: school.countryCode, website: school.website, open: true, programmes: theirs?.programmes?.length ?? programmes.length, courses: theirs?.courses?.length ?? courses.length, updated: theirs?.updated ?? TODAY });
  }
  writeJson(join(DATA, 'index.json'), index);
  // A file for a school that is no longer listed, or a note for a code that is no longer in the catalogue, goes.
  const ids = new Set(SCHOOLS.map((s) => s.id));
  for (const f of readdirSync(DATA)) if (f.endsWith('.json') && f !== 'index.json' && !ids.has(f.slice(0, -5))) rmSync(join(DATA, f));
  log(`build: ${index.length} schools, ${index.filter((s) => s.courses).length} with courses, ${index.reduce((n, s) => n + s.programmes, 0)} programmes, ${index.reduce((n, s) => n + s.courses, 0)} courses`);
}

function stats() {
  const index = readJson<{ id: string; short: string; programmes: number; courses: number }[]>(join(DATA, 'index.json'), []);
  for (const s of index) {
    const dir = join(NOTES, s.id);
    const made = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).length : 0;
    const catalog = catalogOf(s.id);
    if (s.courses || s.programmes) log(`${s.id.padEnd(16)} ${String(s.programmes).padStart(4)} programmes ${String(s.courses).padStart(5)} courses ${String(catalog?.courses.filter((c) => c.synopsis).length ?? 0).padStart(5)} outlines ${String(made).padStart(5)} notes`);
  }
  log(`no course data: ${index.filter((s) => !s.courses).map((s) => s.short).join(', ')}`);
  const states = Object.values(noteState);
  log(`notes: ${states.filter((s) => s.status === 'done').length} done, ${states.filter((s) => s.status === 'failed').length} failed; Vultr $${money.vultrUsd.toFixed(3)} of $${BUDGET} (${money.calls} calls) ${JSON.stringify(money.byModel)}`);
}

// Run as a script (other schools-*.ts scripts import the helpers above without starting a stage). The
// stages start once this module has loaded, because the handbook and guide stages import it back.
async function main() {
  for (const stage of STAGES) {
    if (stage === 'gather') await gather();
    else if (stage === 'outline') await outline();
    else if (stage === 'notes') await notes();
    else if (stage === 'handbooks') await (await import('./schools-handbooks.js')).handbooks();
    else if (stage === 'guides') await (await import('./schools-guides.js')).guides();
    else if (stage === 'build') build();
    else if (stage === 'stats') stats();
    else throw new Error(`Unknown stage: ${stage}`);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  setImmediate(() => {
    main().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
  });
