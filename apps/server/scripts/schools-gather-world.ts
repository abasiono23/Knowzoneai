/**
 * Course lists for the open universities outside Africa that scripts/schools-build.ts has no gatherer
 * for. Reads official PUBLIC catalogue pages, programme pages and prospectus PDFs only (never a login),
 * politely: robots.txt and its crawl-delay are obeyed, one request every few seconds per site, and every
 * file is kept under .schools/raw/world/ so a re-run asks for nothing twice.
 *
 * Where a page's structure is not regular enough to parse by hand, a Vultr model reads the page text and
 * returns programmes and courses (code, title, credits, level, semester). Nothing a model returns is kept
 * unless the code and most of the title are literally in the text it was given, so a course can't be
 * invented. Every paid call goes to the shared ledger (.schools/spend.json, .schools/calls.jsonl) with
 * "who":"world"; this script stops at WORLD_CAP ($5) or at the shared HARD_CAP, whichever comes first.
 *
 * Run from apps/server:
 *
 *   npx tsx scripts/schools-gather-world.ts peek <url> [--links <regex>] [--text <chars>] [--grep <regex>]
 *   npx tsx scripts/schools-gather-world.ts run <id>[,<id>…]      # gather, then write data/schools/<id>.json
 *   npx tsx scripts/schools-gather-world.ts write <id>[,<id>…]    # the data files again from what was gathered (no fetch, no cost)
 *   npx tsx scripts/schools-gather-world.ts blocked [<ids>]       # record why a school has no course list
 *   npx tsx scripts/schools-gather-world.ts export-catalogs       # copy gathered schools to .schools/catalog/ for schools-build's build stage
 *   npx tsx scripts/schools-gather-world.ts spend
 */
import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { join, resolve } from 'node:path';
import tls from 'node:tls';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

import * as cheerio from 'cheerio';
import { PDFParse } from 'pdf-parse';
import { z } from 'zod';

import { config } from '../src/config.js';
import { parseModelJson, vultrCost } from '../src/services/vultr.js';
import type { Course, Programme } from './schools-schema.js';
import { SCHOOLS } from './schools-list.js';

// Small helpers, the same as in schools-build.ts (copied so this script runs on its own).
const HERE = import.meta.dirname;
const WORK = resolve(HERE, '../.schools');
const DATA = resolve(HERE, '../data/schools');
/** The shared limit is the one constant in schools-build.ts: read from there, never repeated here. */
const HARD_CAP = Number(/export const HARD_CAP = ([\d.]+);/.exec(readFileSync(join(HERE, 'schools-build.ts'), 'utf8'))?.[1] ?? 0);
const WRITER = 'deepseek-v4.1-flash-1017';
const TODAY = new Date().toISOString().slice(0, 10);
const AWARDS = ['certificate', 'diploma', 'foundation', 'bachelor', 'postgraduate-diploma', 'master', 'doctorate'] as const;
type Award = (typeof AWARDS)[number];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readJson = <T>(file: string, otherwise: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : otherwise);
const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 1)}
`);
const log = (...parts: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...parts);
const clean = (text: string) =>
  text
    .replace(/&nbsp;| /g, ' ')
    .replace(/&amp;|&#0?38;/g, '&')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with', 'by', 'de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'en', 'al', 'para', 'por', 'con', 'da', 'do', 'das', 'dos', 'em', 'et', 'le', 'les', 'des', 'du', 'un', 'une', 'di', 'der', 'und', 'dan', 'van', 'het', 'een']);
const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/i;
/** A title shouted in capitals, written as a title. */
function titled(text: string) {
  return clean(text)
    .replace(/\s*[:;,.-]+$/, '')
    .toLowerCase()
    .split(' ')
    .map((w, i) => (ROMAN.test(w) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w.replace(/(^|[-/(])(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase())))
    .join(' ');
}
const slug = (text: string) =>
  clean(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
/** The kind of award a programme's name says it is; undefined when the name doesn't say. */
function awardOf(name: string): Award | undefined {
  const n = ` ${name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\u0131/g, 'i').replace(/\./g, '').replace(/\s+/g, ' ')} `;
  if (/\b(especialidad|especializacion)\b/.test(n)) return 'postgraduate-diploma';
  if (/\b(tecnico superior|tsu|onlisans|tecnicatura|tecnologia en)\b/.test(n)) return 'diploma';
  if (/\b(phd|dphil|doctor|doctorate|doctorat|doctorado|edd|dba)\b/.test(n)) return 'doctorate';
  if (/\b(pgd|pgde|pgdip|postgraduate diploma|post graduate diploma|pg diploma|graduate diploma|postgraduate certificate|pgcert|graduate certificate)\b/.test(n)) return 'postgraduate-diploma';
  if (/\b(msc|m sc|ma|m a|med|m ed|mba|mpa|mph|llm|ll m|mphil|m phil|ms|master|masters|magister|mtech|mcom|mca|msw|maestria|maitrise|mestrado|mastere|masterado|yuksek lisans)\b/.test(n)) return 'master';
  if (/\b(associate|adp|ad in)\b/.test(n) || /^ ad /.test(n)) return 'diploma';
  if (/\b(bsc|b sc|ba|b a|bs|bed|b ed|llb|ll b|blis|bachelor|bachelors|bcom|bba|bca|btech|beng|bsw|licence|licenciatura|grado|baccalaureat|honours|hons|ingenieria|lisans|sarjana|profesorado)\b/.test(n)) return 'bachelor';
  if (/\b(foundation|access|bridging)\b/.test(n)) return 'foundation';
  if (/\b(diploma|diplome)\b/.test(n)) return 'diploma';
  if (/\b(certificate|cert|certificat|certificado)\b/.test(n)) return 'certificate';
  return undefined;
}

const RAW = join(WORK, 'raw', 'world');
mkdirSync(join(RAW, 'llm'), { recursive: true });
mkdirSync(join(RAW, 'catalog'), { recursive: true });
const sha = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 20);

// ─── Polite reading ───────────────────────────────────────────────────────────

const AGENT = 'Mozilla/5.0 (compatible; CourseDirectoryBot/1.0; reads public catalogue pages only)';
const resolver = new Resolver();
resolver.setServers(['8.8.8.8', '1.1.1.1']);
type LookupDone = (error: Error | null, address?: string | { address: string; family: number }[], family?: number) => void;
const lookup = (host: string, options: { all?: boolean }, done: LookupDone) =>
  resolver.resolve4(host, (error, found) => {
    if (error || !found.length) return done(error ?? new Error(`No address for ${host}`));
    if (options.all) done(null, found.map((address) => ({ address, family: 4 })));
    else done(null, found[0], 4);
  });

/**
 * Some university servers leave the intermediate certificate out of the chain they send. The missing
 * intermediates (downloaded from the certificate authority's own address and checked against the trusted
 * roots with "openssl verify") are kept in .schools/raw/world/ca/ and offered beside the usual roots.
 * Certificates are still verified on every request.
 */
const CA_DIR = join(RAW, 'ca');
const extraCa = existsSync(CA_DIR) ? readdirSync(CA_DIR).filter((f) => f.endsWith('.pem')).map((f) => readFileSync(join(CA_DIR, f), 'utf8')) : [];
const ca = extraCa.length ? [...tls.rootCertificates, ...extraCa] : undefined;

type Got = { status: number; url: string; type: string; body: Buffer };
function request(url: string, hops = 0): Promise<Got> {
  return new Promise((done, fail) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { lookup: lookup as never, ...(ca && url.startsWith('https') && { ca }), timeout: 90_000, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/pdf,application/json;q=0.9,*/*;q=0.5' } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location && hops < 6) {
        res.resume();
        return done(request(new URL(res.headers.location, url).href, hops + 1));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        chunks.push(c);
        size += c.length;
        if (size > 60_000_000) req.destroy(new Error('too large'));
      });
      res.on('end', () => {
        let body = Buffer.concat(chunks);
        // Some servers compress whether asked to or not.
        const packed = String(res.headers['content-encoding'] ?? '');
        try {
          if (/gzip/.test(packed) || (body[0] === 0x1f && body[1] === 0x8b)) body = gunzipSync(body);
          else if (/br/.test(packed)) body = brotliDecompressSync(body);
          else if (/deflate/.test(packed)) body = inflateSync(body);
        } catch {
          /* left as sent */
        }
        done({ status, url, type: String(res.headers['content-type'] ?? ''), body });
      });
      res.on('error', fail);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', fail);
  });
}

type Robots = { rules: { allow: boolean; path: string }[]; delayMs: number };
const robots = new Map<string, Robots>();
const lastAsked = new Map<string, number>();
const MIN_GAP = 3000;
async function robotsOf(origin: string): Promise<Robots> {
  if (robots.has(origin)) return robots.get(origin)!;
  const file = join(RAW, new URL(origin).hostname, 'robots.txt');
  let text = '';
  if (existsSync(file)) text = readFileSync(file, 'utf8');
  else {
    try {
      const r = await request(`${origin}/robots.txt`);
      lastAsked.set(origin, Date.now());
      // A robots.txt that is really an HTML page (a soft 404) says nothing.
      if (r.status === 200 && !/<html|<!doctype/i.test(r.body.subarray(0, 600).toString('utf8'))) text = r.body.toString('utf8');
    } catch {
      text = '';
    }
    mkdirSync(join(RAW, new URL(origin).hostname), { recursive: true });
    writeFileSync(file, text);
  }
  const found: Robots = { rules: [], delayMs: 0 };
  let mine = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const [key, value] = [m[1]!.toLowerCase(), m[2]!.trim()];
    if (key === 'user-agent') {
      mine = lastWasAgent ? mine || value === '*' : value === '*';
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!mine) continue;
    if ((key === 'disallow' || key === 'allow') && value) found.rules.push({ allow: key === 'allow', path: value });
    if (key === 'crawl-delay' && Number(value) > 0) found.delayMs = Math.min(Number(value), 60) * 1000;
  }
  robots.set(origin, found);
  return found;
}
const ruleMatches = (rule: string, path: string) => new RegExp(`^${rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`).test(path);
async function allowed(url: string) {
  const u = new URL(url);
  const { rules } = await robotsOf(u.origin);
  const path = u.pathname + u.search;
  let best: { allow: boolean; path: string } | undefined;
  for (const r of rules) if (ruleMatches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return !best || best.allow;
}

export class Blocked extends Error {}
const rawFile = (url: string) => join(RAW, new URL(url).hostname, sha(url));
/** A public file's bytes, from .schools/raw/world/ when it was read before. */
async function fetchRaw(url: string): Promise<{ body: Buffer; type: string }> {
  const { origin, hostname } = new URL(url);
  const file = rawFile(url);
  if (existsSync(`${file}.bin`)) return { body: readFileSync(`${file}.bin`), type: readJson<{ type: string }>(`${file}.json`, { type: '' }).type };
  if (existsSync(`${file}.err`)) throw new Blocked(readFileSync(`${file}.err`, 'utf8'));
  if (!(await allowed(url))) throw new Blocked(`robots.txt keeps crawlers out of ${url}`);
  const gap = Math.max(MIN_GAP, (await robotsOf(origin)).delayMs);
  let problem = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = (lastAsked.get(origin) ?? 0) + gap * (attempt + 1) - Date.now();
    if (wait > 0) await pause(wait);
    lastAsked.set(origin, Date.now());
    try {
      const r = await request(url);
      lastAsked.set(origin, Date.now());
      if (r.status === 200) {
        mkdirSync(join(RAW, hostname), { recursive: true });
        writeFileSync(`${file}.bin`, r.body);
        writeJson(`${file}.json`, { url, final: r.url, type: r.type, at: new Date().toISOString(), bytes: r.body.length });
        return { body: r.body, type: r.type };
      }
      problem = `HTTP ${r.status}`;
      if ([400, 401, 403, 404, 410].includes(r.status)) break;
    } catch (e) {
      problem = e instanceof Error ? e.message || (e as { code?: string }).code || e.name : String(e);
    }
  }
  // Only a plain refusal is remembered; a network fault is tried again on the next run.
  if (/^HTTP 4/.test(problem)) {
    mkdirSync(join(RAW, hostname), { recursive: true });
    writeFileSync(`${file}.err`, `${url}: ${problem}`);
  }
  throw new Blocked(`${url}: ${problem}`);
}

const isPdf = (got: { body: Buffer; type: string }) => /pdf/i.test(got.type) || got.body.subarray(0, 5).toString('latin1') === '%PDF-';
async function html(url: string) {
  const got = await fetchRaw(url);
  return got.body.toString('utf8');
}
/** HTML as plain text: one table row per line with " | " between cells, one block per line. */
function htmlText(source: string) {
  const $ = cheerio.load(source);
  // (An ASP.NET page is one big form, so forms stay.)
  $('script,style,noscript,svg,nav,footer,header,iframe,select,input[type=hidden]').remove();
  $('tr').each((_, tr) => {
    const cells = $(tr).children('td,th').toArray().map((c) => clean($(c).text()));
    $(tr).replaceWith(`<p>${cells.join(' | ').replace(/</g, '&lt;')}</p>`);
  });
  $('br').replaceWith('\n');
  $('p,div,li,h1,h2,h3,h4,h5,h6,section,article,dt,dd,option').each((_, el) => {
    $(el).append('\n');
    $(el).prepend('\n');
  });
  return $('body').text().replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
}
/** A page's or a PDF's text (the PDF's text is kept beside the file). */
async function textOf(url: string): Promise<string> {
  const file = rawFile(url);
  if (existsSync(`${file}.txt`)) return readFileSync(`${file}.txt`, 'utf8');
  const got = await fetchRaw(url);
  let text: string;
  if (isPdf(got)) {
    const parser = new PDFParse({ data: new Uint8Array(got.body) });
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  } else text = htmlText(got.body.toString('utf8'));
  writeFileSync(`${file}.txt`, text);
  return text;
}
function linksOf(source: string, base: string) {
  const $ = cheerio.load(source);
  const out: { href: string; text: string }[] = [];
  const seen = new Set<string>();
  $('a[href]').each((_, a) => {
    try {
      const href = new URL($(a).attr('href')!.trim(), base).href.replace(/#.*$/, '');
      if (!/^https?:/.test(href) || seen.has(href)) return;
      seen.add(href);
      out.push({ href, text: clean($(a).text()).slice(0, 90) });
    } catch {
      /* not a link */
    }
  });
  return out;
}

// ─── The model, and the ledger ────────────────────────────────────────────────

const WORLD_CAP = 5;
const SPEND = join(WORK, 'spend.json');
const CALLS = join(WORK, 'calls.jsonl');
type Ledger = { vultrUsd: number; calls: number; byModel: Record<string, number> };
/** What this script has spent, all runs together: the rows it wrote in the shared ledger. */
function worldSpent() {
  if (!existsSync(CALLS)) return 0;
  let usd = 0;
  for (const line of readFileSync(CALLS, 'utf8').split('\n')) if (line.includes('"who":"world"')) usd += (JSON.parse(line) as { usd?: number }).usd ?? 0;
  return usd;
}
let mine = worldSpent();
const canSpend = () => mine < WORLD_CAP - 0.1 && readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} }).vultrUsd < HARD_CAP - 0.15;
function charge(model: string, usd: number) {
  const money = readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} });
  money.vultrUsd = Math.round((money.vultrUsd + usd) * 1e6) / 1e6;
  money.calls++;
  money.byModel[model] = Math.round(((money.byModel[model] ?? 0) + usd) * 1e6) / 1e6;
  writeFileSync(SPEND, JSON.stringify(money, null, 1));
  mine += usd;
}
class OutOfMoney extends Error {}

type Completion = { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
/** One JSON answer from the Vultr model, thinking off. Charged and logged with "who":"world". */
async function ask<T>(task: string, prompt: string, schema: z.ZodType<T>, maxTokens = 12_000): Promise<T | null> {
  const model = WRITER;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let data: Completion | null = null;
    for (let tries = 0; tries < 4 && !data; tries++) {
      if (tries) await pause(3000 * 2 ** tries);
      if (!canSpend()) throw new OutOfMoney();
      try {
        const res = await fetch('https://api.vultrinference.com/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.VULTR_INFERENCE_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens, temperature: 0, response_format: { type: 'json_object' }, chat_template_kwargs: { thinking: false } }),
          signal: AbortSignal.timeout(300_000),
        });
        if (res.status === 429 || res.status >= 500) continue;
        if (!res.ok) throw new Error(`Vultr refused the request (HTTP ${res.status})`);
        data = (await res.json()) as Completion;
      } catch (e) {
        if (e instanceof Error && /refused/.test(e.message)) throw e;
      }
    }
    if (!data) {
      appendFileSync(CALLS, `${JSON.stringify({ at: new Date().toISOString(), who: 'world', model, task, error: 'no answer' })}\n`);
      return null;
    }
    const usage = { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 };
    const usd = vultrCost(model, usage);
    charge(model, usd);
    const choice = data.choices?.[0];
    let problem = '';
    try {
      if (choice?.finish_reason === 'length') throw new Error('cut off');
      const parsed = schema.safeParse(parseModelJson(choice?.message?.content ?? ''));
      if (!parsed.success) throw new Error(parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      appendFileSync(CALLS, `${JSON.stringify({ at: new Date().toISOString(), who: 'world', model, task, ...usage, usd: Math.round(usd * 1e6) / 1e6, attempt })}\n`);
      return parsed.data;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
      appendFileSync(CALLS, `${JSON.stringify({ at: new Date().toISOString(), who: 'world', model, task, ...usage, usd: Math.round(usd * 1e6) / 1e6, attempt, error: problem.slice(0, 200) })}\n`);
      if (problem === 'cut off') return null;
    }
  }
  return null;
}

// ─── Extraction ───────────────────────────────────────────────────────────────

type Found = Course;
type Prog = { name: string; award?: Award; faculty?: string; url?: string; courses: string[] };
type Catalog = { source: string; catalogueUrl?: string; programmes: Prog[]; courses: Found[]; notes: string[]; sources: string[] };

const num = z.union([z.number(), z.string(), z.null()]).optional();
const Extracted = z.object({
  programmes: z.array(
    z.object({
      name: z.string(),
      award: z.string().nullish(),
      faculty: z.string().nullish(),
      courses: z.array(z.tuple([z.string(), z.string(), num, num, num]).or(z.array(z.union([z.string(), z.number(), z.null()])))),
    }),
  ),
});
type Extracted = z.infer<typeof Extracted>;

const squash = (text: string) => text.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** A course code as the schema wants it: capitals, no spaces. '' when it can't be one. */
export function codeOf(raw: string) {
  // A code with letters outside A-Z can't be kept as the university writes it: it is left out, never cut down.
  if (/[^\u0000-\u007f]/.test(String(raw).trim())) return '';
  const c = clean(String(raw)).toUpperCase().replace(/\s+/g, '').replace(/[/_]/g, '-').replace(/[^A-Z0-9.&-]/g, '');
  // Two or three codes written as a range ("55317-55331", "91021-22-23") are not one code.
  return /^[A-Z0-9][A-Z0-9.&-]{1,23}$/.test(c) && /\d/.test(c) && !/^\d{1,2}$/.test(c) && !/^\d+(-\d+)+$/.test(c) ? c : '';
}
const toNum = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

type Hint = { school: string; what: string; codeHint: string; programme?: string; levelHint?: string };
/**
 * Programmes and courses in a stretch of official text, as a model reads them. A course is kept only when
 * its code and at least two thirds of the words of its title are in the text itself.
 */
async function extractChunk(id: string, url: string, text: string, hint: Hint): Promise<Extracted['programmes']> {
  const key = sha(`v3|${id}|${JSON.stringify(hint)}|${text}`);
  const file = join(RAW, 'llm', `${id}-${key}.json`);
  let answer = readJson<Extracted | null>(file, null);
  if (!answer) {
    const prompt = `Below is text (possibly a slice from the middle of a longer document, with table cells broken over lines) from an official public page or prospectus of ${hint.school} (${hint.what}). List the academic programmes and the courses (also called modules, papers, subjects or units) that the text itself lists, each course under the programme whose curriculum it belongs to.

Rules:
- Copy course codes and titles exactly as written, in the language they are written in. ${hint.codeHint}
- Only courses that have a course code in the text. Never invent, guess or complete a code or a title. If the text lists no coded courses, return {"programmes":[]}.
- ${hint.programme ? `All of this text is about the programme "${hint.programme}"; use that exact name unless the text clearly names a different programme for some courses.` : 'Use the programme name as the text gives it (for example "BS Computer Science"). If courses belong to no named programme, use the name "".'}
- Each course is an array: [code, title, credits or null, level or null, semester or null]. Credits: the credit value as a number. Level: ${hint.levelHint ?? 'the year of study (1, 2, 3…) or the level number (100, 200… or 4, 5, 6, 7) as the text gives it'}, else null. Semester: 1 or 2 (odd-numbered semesters or terms are 1, even are 2) when the text says, else null.
- award is one of: ${AWARDS.join(', ')}; null when unclear. faculty: the faculty, school or department when the text names it, else null.
- No commentary.

Answer with one JSON object and nothing else, in exactly this shape: {"programmes":[{"name":"…","award":"bachelor","faculty":null,"courses":[["ABC101","Title",3,1,1]]}]}

TEXT:
${text}`;
    answer = await ask(`extract ${id} ${url.slice(0, 80)}`, prompt, Extracted, 16_000);
    if (!answer) return [];
    writeJson(file, answer);
  }
  return answer.programmes;
}

/** Splits long text at line ends into pieces a model can answer in one go; each piece starts with the end of the one before. */
function pieces(text: string, size = 26_000, overlap = 3500) {
  const lines = text.split('\n');
  const out: string[] = [];
  let now: string[] = [];
  let length = 0;
  for (const line of lines) {
    if (length + line.length > size && now.length) {
      out.push(now.join('\n'));
      const tail: string[] = [];
      let kept = 0;
      for (let i = now.length - 1; i >= 0 && kept < overlap; i--) {
        tail.unshift(now[i]!);
        kept += now[i]!.length + 1;
      }
      now = tail;
      length = kept;
    }
    now.push(line.slice(0, 4000));
    length += Math.min(line.length, 4000) + 1;
  }
  if (now.length) out.push(now.join('\n'));
  return out;
}

class Gathering {
  programmes = new Map<string, Prog>();
  courses = new Map<string, Found>();
  notes: string[] = [];
  sources = new Set<string>();
  dropped = 0;
  constructor(readonly id: string) {}

  course(c: Found) {
    // Only values the directory can hold are kept (a credit value of 0 says nothing).
    if (!(c.credits !== undefined && c.credits > 0 && c.credits <= 240)) delete c.credits;
    if (!(c.level !== undefined && Number.isInteger(c.level) && c.level >= 0 && c.level <= 9000)) delete c.level;
    if (!(c.semester !== undefined && Number.isInteger(c.semester) && c.semester >= 1 && c.semester <= 4)) delete c.semester;
    c.title = c.title.slice(0, 200);
    const old = this.courses.get(c.code);
    if (!old) this.courses.set(c.code, c);
    else for (const k of ['credits', 'level', 'semester', 'url'] as const) if (old[k] === undefined && c[k] !== undefined) (old as Record<string, unknown>)[k] = c[k];
  }
  programme(p: Omit<Prog, 'courses'>, codes: string[]) {
    // "72/Ilmu Komunikasi (S1)" is Ilmu Komunikasi (S1); a faculty shouted in capitals is written as a title.
    const tidy = clean(p.name.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\.pdf\b.*$/i, '').replace(/^\d{1,3}[A-Z]?\s?\/\s*/, ''));
    const shouted = (t: string) => !/\p{Ll}/u.test(t) && t.split(' ').length >= 3;
    p = { ...p, name: shouted(tidy) ? titled(tidy) : tidy, ...(p.faculty && { faculty: shouted(p.faculty) ? titled(p.faculty) : p.faculty }) };
    if (p.name.length < 2) return;
    const key = slug(p.name) || `p-${sha(p.name).slice(0, 10)}`;
    const old = this.programmes.get(key);
    if (!old) this.programmes.set(key, { ...p, courses: [...new Set(codes)] });
    else {
      for (const c of codes) if (!old.courses.includes(c)) old.courses.push(c);
      if (!old.award && p.award) old.award = p.award;
      if (!old.faculty && p.faculty) old.faculty = p.faculty;
    }
  }

  /** Reads `text` (from `url`) with the model and keeps what can be checked against the text. */
  async read(url: string, text: string, hint: Hint, opts: { faculty?: string; award?: Award; size?: number; filter?: (line: string) => boolean } = {}) {
    const body = opts.filter ? text.split('\n').filter(opts.filter).join('\n') : text;
    if (body.trim().length < 40) return 0;
    let kept = 0;
    const chunks = pieces(body, opts.size);
    const answers: Extracted['programmes'][] = new Array(chunks.length);
    let next = 0;
    const worker = async () => {
      while (next < chunks.length) {
        const i = next++;
        answers[i] = await extractChunk(this.id, url, chunks[i]!, hint);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    chunks.forEach((chunk, i) => {
      const flat = squash(chunk);
      const words = new Set(chunk.toUpperCase().split(/[^\p{L}\p{N}]+/u));
      for (const p of answers[i] ?? []) {
        const codes: string[] = [];
        for (const row of p.courses) {
          const code = codeOf(String(row[0] ?? ''));
          const title = clean(String(row[1] ?? ''));
          if (!code || title.length < 2 || title.length > 200) {
            this.dropped++;
            continue;
          }
          const titleWords = title.toUpperCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
          const hit = titleWords.filter((w) => words.has(w)).length;
          // A code of digits only must stand on its own in the text ("416" is not found inside "14160").
          const there = /^\d+$/.test(code) ? words.has(code) : flat.includes(squash(code));
          if (!there || (titleWords.length && hit / titleWords.length < 0.67)) {
            this.dropped++;
            continue;
          }
          const credits = toNum(row[2]);
          const level = toNum(row[3]);
          const semester = toNum(row[4]);
          this.course({
            code,
            title: /\p{Ll}/u.test(title) ? title.replace(/[\u200b-\u200d\ufeff]/g, '') : titled(title),
            ...(credits && credits > 0 && credits <= 240 && { credits }),
            ...(level !== undefined && Number.isInteger(level) && level >= 0 && level <= 9000 && { level }),
            ...(semester !== undefined && Number.isInteger(semester) && semester >= 1 && semester <= 4 && { semester }),
            url,
          });
          codes.push(code);
          kept++;
        }
        const name = clean(hint.programme ?? p.name ?? '');
        if (name.length >= 2 && codes.length) {
          const award = opts.award ?? awardOf(name) ?? (/\.pdf(\?|$)/i.test(url) ? undefined : awardFromUrl(url)) ?? ((AWARDS as readonly string[]).includes(p.award ?? '') ? (p.award as Award) : undefined);
          this.programme({ name, award, faculty: opts.faculty ?? (p.faculty ? clean(p.faculty) : undefined), url }, codes);
        }
      }
    });
    if (kept) this.sources.add(url);
    return kept;
  }

  /** Fetches a page or PDF and reads it; a blocked or empty source is noted, not fatal. */
  async readUrl(url: string, hint: Hint, opts: Parameters<Gathering['read']>[3] = {}) {
    try {
      const text = await textOf(url);
      const kept = await this.read(url, text, hint, opts);
      log(`${this.id}: ${kept} course rows from ${url}`);
      if (!kept) this.notes.push(`No coded courses found on ${url}`);
      return kept;
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      const why = e instanceof Error ? e.message : String(e);
      this.notes.push(why.slice(0, 300));
      log(`${this.id}: ${why.slice(0, 200)}`);
      return 0;
    }
  }

  /**
   * PDFs set in old Urdu, Arabic or Indic fonts often come out as scrambled letters. The model reads the
   * titles that are not in Latin script and says which are not readable words; those courses and
   * programme names are left out (a scrambled title is not the title the university wrote).
   */
  async dropGarbled(language: string) {
    const odd = (t: string) => /[^\u0000-ɏ -⁯]/.test(t);
    const texts = [...new Set([...[...this.courses.values()].map((c) => c.title), ...[...this.programmes.values()].map((p) => p.name)].filter(odd))];
    const bad = new Set<string>();
    for (let i = 0; i < texts.length; i += 120) {
      const batch = texts.slice(i, i + 120);
      const file = join(RAW, 'llm', this.id + '-garbled-' + sha(batch.join('\n')) + '.json');
      let answer = readJson<{ garbled: number[] } | null>(file, null);
      if (!answer) {
        const prompt = [
          'These are course and programme titles in ' + language + ', taken from PDF files. Some came out scrambled by the PDF font (letters in the wrong order, words joined together, broken conjuncts: not readable ' + language + ' words). Give the numbers of the lines whose ' + language + ' part is scrambled or not readable as correct ' + language + '. Lines that read correctly must not be listed. Judge only the ' + language + ' script, not any English beside it.',
          'Answer with one JSON object and nothing else, in exactly this shape: {"garbled":[3,17]}',
          batch.map((t, n) => String(n + 1) + '. ' + t).join('\n'),
        ].join('\n\n');
        answer = await ask('garbled ' + this.id, prompt, z.object({ garbled: z.array(z.number()) }), 3000);
        if (!answer) answer = { garbled: batch.map((_, n) => n + 1) };
        else writeJson(file, answer);
      }
      for (const n of answer.garbled) if (batch[n - 1]) bad.add(batch[n - 1]!);
    }
    // A scrambled title beside an English one ("... Functional Arabic-I") keeps the English.
    const latin = (t: string) => clean(t.replace(/[^\u0000-ɏ -⁯]+/g, ' ').replace(/^[\s\-:,.()/'"]+|[\s\-:,(/'"]+$/g, ''));
    let gone = 0;
    for (const [code, c] of this.courses) {
      if (!bad.has(c.title)) continue;
      const rest = latin(c.title);
      if (/[A-Za-z]{3,}.*[A-Za-z]{3,}/.test(rest)) c.title = rest;
      else gone += Number(this.courses.delete(code));
    }
    for (const [key, p] of this.programmes) {
      p.courses = p.courses.filter((c) => this.courses.has(c));
      if (!bad.has(p.name)) continue;
      const rest = latin(p.name);
      if (/[A-Za-z]{3,}.*[A-Za-z]{3,}/.test(rest)) p.name = rest;
      else this.programmes.delete(key);
    }
    if (gone) this.notes.push(String(gone) + ' courses left out: their ' + language + ' titles came out of the PDF scrambled');
    log(this.id + ': ' + texts.length + ' titles in ' + language + ', ' + bad.size + ' scrambled, ' + gone + ' courses left out');
  }

  done(source: string, catalogueUrl?: string): Catalog {
    return { source, catalogueUrl, programmes: [...this.programmes.values()], courses: [...this.courses.values()], notes: this.notes, sources: [...this.sources] };
  }
}

/** Links on a page that match, in page order. */
async function links(url: string, match: RegExp, textMatch?: RegExp) {
  const source = await html(url);
  return linksOf(source, url).filter((l) => match.test(l.href) && (!textMatch || textMatch.test(l.text)));
}

// ─── The schools ──────────────────────────────────────────────────────────────

const GATHERERS: Record<string, () => Promise<Catalog>> = {};

// (gatherers are registered below, one per school)

GATHERERS['aiou-pk'] = async () => {
  const g = new Gathering('aiou-pk');
  const index = 'https://www.aiou.edu.pk/prospectus';
  const hint: Hint = { school: 'Allama Iqbal Open University, Pakistan', what: 'an admission prospectus with schemes of study', codeHint: 'Course codes here are 3- or 4-digit numbers such as 1423 or 9006 (sometimes two codes like "6595 & 6596" for a two-part course: list each).', levelHint: 'the semester number is NOT the level; give the year of study (semesters 1-2 are year 1, 3-4 year 2…) when the text gives semesters' };
  // The current prospectuses for post-secondary programmes (Matric and FA/FSc are school certificates).
  const wanted = (await links(index, /Autumn_2026\/.+\.pdf$/i)).filter((l) => !/Matric|HSSC|ATTC/i.test(l.href));
  for (const l of wanted) await g.readUrl(l.href, hint);
  await g.dropGarbled('Urdu');
  return g.done(`Admission prospectuses for Autumn 2026 published on aiou.edu.pk (schemes of study), read ${TODAY}`, index);
};

/** The page's own name for itself: its first heading, else its title. */
function headingOf(source: string) {
  const $ = cheerio.load(source);
  return clean($('h1').first().text()) || clean($('title').text()).split(/\s[|–-]\s/)[0]!;
}
/**
 * Reads one page per programme: every link on the list pages that matches is a programme, named by its
 * link text (or, failing that, the page's heading), and its page is read for the courses it lists.
 */
async function programmePages(g: Gathering, lists: string[], match: RegExp, hint: Hint, opts: { skip?: RegExp; name?: (text: string, heading: string) => string; filter?: (line: string) => boolean; extra?: (source: string, url: string) => string[] } = {}) {
  const seen = new Map<string, string>();
  for (const list of lists) {
    try {
      for (const l of await links(list, match)) if (!(opts.skip?.test(l.href) ?? false) && (!seen.has(l.href) || (!seen.get(l.href) && l.text))) seen.set(l.href, l.text);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
  log(`${g.id}: ${seen.size} programme pages`);
  for (const [href, text] of seen) {
    try {
      const source = await html(href);
      const heading = headingOf(source);
      const name = opts.name ? opts.name(text, heading) : text.length > 3 ? text : heading;
      if (!name) continue;
      const kept = await g.read(href, htmlText(source), { ...hint, programme: name }, { filter: opts.filter });
      if (!kept) {
        // A programme whose page lists no coded courses is still a programme the university offers.
        g.programme({ name, award: awardOf(name) ?? awardFromUrl(href), url: href }, []);
      }
      for (const more of opts.extra?.(source, href) ?? []) await g.readUrl(more, { ...hint, programme: name });
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
}

GATHERERS['uwi-jm'] = async () => {
  const g = new Gathering('uwi-jm');
  const lists = Array.from({ length: 8 }, (_, i) => `https://global.uwi.edu/all-programmes${i ? `?page=${i}` : ''}`);
  await programmePages(g, lists, /^https:\/\/global\.uwi\.edu\/programmes\/[a-z0-9]/, { school: 'The University of the West Indies Global Campus', what: 'a programme page with its course of study', codeHint: 'Course codes look like ACCT1002 or ECON1001 (four letters, four digits); the title may be on the line after the code.', levelHint: 'the level 1, 2 or 3 as the text gives it (Level I, II, III), or the first digit of the course number' });
  return g.done(`Programme pages on global.uwi.edu (courses of study), read ${TODAY}`, 'https://global.uwi.edu/all-programmes');
};

/** Courses that stand one to a line in a regular table: no model is needed, the pattern reads them. */
function byPattern(g: Gathering, url: string, text: string, programme: { name: string; award?: Award; faculty?: string } | null, pattern: RegExp, read: (m: RegExpExecArray) => Found | null) {
  const codes: string[] = [];
  for (const line of text.split('\n')) {
    const m = pattern.exec(line);
    const found = m && read(m);
    if (!found || !found.code || found.title.length < 2) continue;
    g.course({ ...found, url });
    codes.push(found.code);
  }
  if (programme && codes.length) g.programme({ ...programme, award: programme.award ?? awardOf(programme.name), url }, codes);
  if (codes.length) g.sources.add(url);
  return codes.length;
}

GATHERERS['ut-id'] = async () => {
  const g = new Gathering('ut-id');
  const index = 'https://www.ut.ac.id/katalog/';
  const hint: Hint = { school: 'Universitas Terbuka, Indonesia', what: 'the curriculum catalogue (Katalog Kurikulum) with the course table of each study programme, in Indonesian', codeHint: 'Course codes (Kode MK) look like EKMA4111, MKDU4110 or PDGK4101: four letters and four digits. Credits are "sks".', levelHint: 'null (give the semester instead)' };
  const wanted = (await links(index, /wp-content\/uploads\/2026\/\d\d\/0[12456]-[^/]*Katalog[^/]*\.pdf$/i));
  if (!wanted.length) g.notes.push(`No 2026/2027 catalogue PDFs linked from ${index}`);
  for (const l of wanted) await g.readUrl(l.href, hint);
  return g.done(`Katalog Kurikulum 2026/2027 (PDF) published on ut.ac.id, read ${TODAY}`, index);
};

GATHERERS['uab-pt'] = async () => {
  const g = new Gathering('uab-pt');
  const seen = new Map<string, string>();
  for (const list of ['https://guiadoscursos.uab.pt/en/', 'https://guiadoscursos.uab.pt/en/mestrados/', 'https://guiadoscursos.uab.pt/en/doutoramentos/'])
    for (const l of await links(list, /guiadoscursos\.uab\.pt\/en\/cursos\/[a-z0-9-]+\/$/)) if (l.text) seen.set(l.href.replace('/en/cursos/', '/cursos/'), l.text);
  for (const [href, name] of seen) {
    try {
      // "2 | S2 | 61024 - Macroeconomia | 6 | Economia": year, semester, code and unit, ECTS.
      const kept = byPattern(g, href, await textOf(href), { name }, /^(\d)? ?\| ?(?:S(\d)|[^|]*) ?\| ?\*? ?(\d{5}) - ([^|]+?) ?\| ?(\d+(?:[.,]\d)?)? ?\|/, (m) => ({ code: m[3]!, title: clean(m[4]!), ...(m[5] && { credits: Number(m[5].replace(',', '.')) }), ...(m[1] && { level: Number(m[1]) }), ...(m[2] && { semester: Number(m[2]) }) }));
      log(`uab-pt: ${kept} units in ${name}`);
      if (!kept) g.programme({ name, award: awardOf(name), url: href }, []);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
  return g.done(`Guia dos Cursos (guiadoscursos.uab.pt): the study plan of each course, read ${TODAY}`, 'https://guiadoscursos.uab.pt');
};

GATHERERS['ouj-jp'] = async () => {
  const g = new Gathering('ouj-jp');
  const wide = (t: string) => t.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  for (const [index, award, match] of [
    ['https://www.ouj.ac.jp/kamoku/kyouyou/C/', 'bachelor', /kamoku\/kyouyou\/C\/[a-z_]+\/$/],
    ['https://www.ouj.ac.jp/kamoku/daigakuin/B/', 'master', /kamoku\/daigakuin\/B\/[a-z_]+\/$/],
  ] as const) {
    for (const l of await links(index, match)) {
      if (/info_map/.test(l.href) || !l.text) continue;
      try {
        // "データベース（'２３） 1579401 | 辻 靖彦 | 2023 |": title with its year of opening, the seven-digit code.
        const kept = byPattern(g, l.href, await textOf(l.href), { name: `${award === 'master' ? '大学院 修士課程 ' : '教養学部 '}${l.text}`, award }, /^(.+?)\s*(\d{7}) \|/, (m) => ({ code: m[2]!, title: clean(wide(m[1]!)) }));
        log(`ouj-jp: ${kept} subjects in ${l.text}`);
      } catch (e) {
        g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
      }
    }
  }
  return g.done(`授業科目案内 (course guide) on ouj.ac.jp, read ${TODAY}`, 'https://www.ouj.ac.jp/kamoku/');
};

GATHERERS['ouc-cy'] = async () => {
  const g = new Gathering('ouc-cy');
  await programmePages(g, ['https://www.ouc.ac.cy/index.php/en/studies'], /ouc\.ac\.cy\/index\.php\/en\/studies\/(studies-degrees-bachelor|master|phd|doctoral)[a-z-]*\/[a-z0-9-]+$/, { school: 'Open University of Cyprus', what: 'a programme page with its table of modules', codeHint: 'Module codes look like NOM111 or MBA61 (letters then digits). Workload is in ECTS: use it as credits.' }, { name: (_t, heading) => heading });
  return g.done(`Programme pages on ouc.ac.cy (module tables), read ${TODAY}`, 'https://www.ouc.ac.cy/index.php/en/studies');
};

GATHERERS['op-nz'] = async () => {
  const g = new Gathering('op-nz');
  const home = 'https://www.openpolytechnic.ac.nz/qualifications-and-courses/';
  const areas = (await links(home, /qualifications-and-courses\/[a-z-]+\/$/)).map((l) => l.href).filter((h) => h !== home && !/contact-us/.test(h));
  const quals = new Map<string, string>();
  for (const area of areas)
    try {
      for (const l of await links(area, /qualifications-and-courses\/[a-z]{2}\d[a-z0-9]*-[a-z0-9-]+\/$/)) if (l.text && !/course-only/.test(l.href)) quals.set(l.href, l.text);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  log(`op-nz: ${quals.size} qualifications`);
  const hint: Hint = { school: 'Open Polytechnic of New Zealand', what: 'the "Programme structure" tab of a qualification, listing its courses', codeHint: 'Course codes look like BUS501, ACCT501 or 71150 (letters and digits, or five digits); each course shows its level and credits.', levelHint: 'the NZQF level of the course (1 to 9) as the text gives it' };
  for (const [href, name] of quals) {
    const tab = `${href}tab//QT04`;
    try {
      const text = await textOf(tab);
      const from = text.indexOf('Programme Structure');
      const kept = await g.read(tab, from > 0 ? text.slice(from) : text, { ...hint, programme: name });
      if (!kept) g.programme({ name, award: awardOf(name), url: href }, []);
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
  return g.done(`Qualification pages on openpolytechnic.ac.nz (programme structure), read ${TODAY}`, home);
};


GATHERERS['ycmou-in'] = async () => {
  const g = new Gathering('ycmou-in');
  const index = 'https://ycmou.ac.in/student-zone/syllabus/';
  const hint: Hint = { school: 'Yashwantrao Chavan Maharashtra Open University (YCMOU), India', what: 'a programme syllabus (in English, Marathi or Hindi)', codeHint: 'Course codes look like ECO501, CMP501, S23011 or MAT-101: letters and digits, often in brackets after the title. The programme code (such as M50 or V151) is not a course code.' };
  const wanted = (await links(index, /ycmou\.ac\.in\/wp-content\/uploads\/.+\.pdf$/i)).filter((l) => l.text.length > 3);
  log(`ycmou-in: ${wanted.length} syllabus files`);
  for (const l of wanted) {
    // "M50 M.A. Economics": the programme code, then its name.
    const name = clean(l.text.replace(/^[A-Z]\d{1,3}\s+/, ''));
    const code = /^[A-Z]\d{1,3}\b/.exec(l.text)?.[0];
    await g.readUrl(l.href, { ...hint, programme: code ? `${name} (${code})` : name });
  }
  await g.dropGarbled('Marathi or Hindi (Devanagari)');
  return g.done(`Programme syllabus files (PDF) linked from ycmou.ac.in/student-zone/syllabus, read ${TODAY}`, index);
};


GATHERERS['vu-pk'] = async () => {
  const g = new Gathering('vu-pk');
  const home = 'https://www.vu.edu.pk/';
  const degrees = (await links(home, /AboutUs\/ProgramsOffered\.aspx\?Degree=/)).filter((l) => l.text && !/Zero Semester/i.test(l.text));
  for (const degree of degrees) {
    let programmes: { href: string; text: string }[] = [];
    try {
      programmes = (await links(degree.href, /AboutUs\/ProgramDetails\.aspx\?StudyProgramID=\d+$/)).filter((l) => l.text);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
    for (const p of programmes) {
      // "BS" + "Computer Science"; a name that already says what it is ("B.Ed. (Hons) Elementary") stands alone.
      const kind = degree.text.replace(/ Programs$/, '');
      const name = awardOf(p.text) || /^(short courses|specialization certificate)$/i.test(kind) || p.text.toLowerCase().startsWith(kind.toLowerCase()) ? p.text : `${kind} ${p.text}`;
      const award: Award | undefined = /short courses|certificate/i.test(kind) ? 'certificate' : /^diploma$/i.test(kind) ? 'diploma' : /^associate/i.test(kind) ? 'diploma' : /^(BS|B\.Ed)/.test(kind) ? 'bachelor' : awardOf(name);
      try {
        // "CS101 | Introduction to Computing | General Education | … | Required | | 3 (Theory:3, Practical:0) |"
        const kept = byPattern(g, p.href, await textOf(p.href), { name, award }, /^([A-Z]{2,4}\d{3,4}[A-Z]{0,2}) \| ([^|]{2,}?) \|.*?\| ?(\d+(?:\.\d)?) \(Theory/, (m) => ({ code: m[1]!, title: clean(m[2]!), credits: Number(m[3]) }));
        if (!kept) g.programme({ name, award, url: p.href }, []);
      } catch (e) {
        g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
      }
    }
    log(`vu-pk: ${degree.text}: ${programmes.length} programmes, ${g.courses.size} courses so far`);
  }
  return g.done(`Programme pages on vu.edu.pk (study scheme tables), read ${TODAY}`, 'https://www.vu.edu.pk/StudyScheme/StudyScheme.aspx');
};

GATHERERS['upou-ph'] = async () => {
  const g = new Gathering('upou-ph');
  const index = 'https://www.upou.edu.ph/academics/';
  const hint: Hint = { school: 'University of the Philippines Open University', what: 'a programme page or brochure with its curriculum', codeHint: 'Course codes look like MMS 101, EDS 113, DE 302, ENRM 221 or COMM 2 (letters, a space, a number); write them without the space.' };
  await programmePages(g, [index, 'https://fmds.upou.edu.ph/academics/'], /^https:\/\/(fics|fmds|fed)\.upou\.edu\.ph\/(programs\/[a-z0-9-]+|academics\/(aa|post-bac)\/[a-z0-9-]+)\/?$/, hint, { skip: /post-bac\/(diploma|academics-post-bac-masters|doctorate-program)\/?$/ });
  // The programme brochures (PDF) linked from the same page cover the programmes whose faculty has no page per programme.
  for (const l of await links(index, /upou\.edu\.ph\/wp-content\/uploads\/.+\.pdf$/i)) {
    const name = titled(decodeURIComponent(l.href.split('/').pop()!).replace(/\.pdf$/i, '').replace(/[-_]+/g, ' '));
    if (!awardOf(name)) continue;
    await g.readUrl(l.href, { ...hint, programme: name });
  }
  return g.done(`Programme pages and brochures on upou.edu.ph and its faculty sites (curricula), read ${TODAY}`, index);
};

GATHERERS['oum-my'] = async () => {
  const g = new Gathering('oum-my');
  const lists = ['undergraduate', 'postgraduate', 'certificate'].map((k) => `https://www.oum.edu.my/programmes-offered-at-oum/${k}/`);
  for (const list of lists)
    for (const l of await links(list, /oum\.edu\.my\/programmes-offered-at-oum\/(undergraduate|postgraduate|certificate)\/[a-z0-9-]+\/$/)) if (l.text.length > 5) g.programme({ name: clean(l.text.replace(/\s\d{3}\s.*$/, '')), award: awardOf(l.text), url: l.href }, []);
  g.notes.push('OUM publishes each programme\'s courses by title and credit hours only; no course codes are on its public pages, so no courses are stored');
  return g.done(`Programme list on oum.edu.my, read ${TODAY}; the public pages give course titles without course codes, so only programmes are listed`, 'https://www.oum.edu.my/programmes-offered-at-oum/');
};

GATHERERS['uoc-es'] = async () => {
  const g = new Gathering('uoc-es');
  const seen = new Map<string, string>();
  for (const list of ['https://www.uoc.edu/en/studies/bachelors-degrees', 'https://www.uoc.edu/en/studies/masters'])
    try {
      for (const l of await links(list, /uoc\.edu\/en\/studies\/(bachelors-degrees|masters)\/[a-z0-9-]+$/)) if (l.text.length > 8 && !seen.has(l.href)) seen.set(l.href, l.text);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  log(`uoc-es: ${seen.size} programme pages`);
  for (const [href, text] of seen) {
    try {
      const source = await html(href);
      const name = headingOf(source) || text;
      // Each subject links to its teaching plan; the subject code is in the link ("SignatureCode=22.660").
      const codes: string[] = [];
      for (const l of linksOf(source, href)) {
        const code = /PlaDocent\?.*SignatureCode=([A-Z0-9.]+)/i.exec(l.href)?.[1];
        const title = clean(l.text.replace(/\s*\((UOC|OUNL|UNED)\)\s*$/, ''));
        if (!code || !codeOf(code) || title.length < 3) continue;
        g.course({ code: codeOf(code), title, url: href });
        codes.push(codeOf(code));
      }
      g.programme({ name, award: /masters\//.test(href) ? 'master' : 'bachelor', url: href }, codes);
      if (codes.length) g.sources.add(href);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
  return g.done(`Programme pages on uoc.edu (curriculum, with the subject codes of the teaching plans), read ${TODAY}`, 'https://www.uoc.edu/en/studies');
};

GATHERERS['uned-cr'] = async () => {
  const g = new Gathering('uned-cr');
  const url = 'https://rg.uned.ac.cr/documentos/instructivo_matricula/instructivo.pdf';
  await g.readUrl(url, { school: 'Universidad Estatal a Distancia (UNED), Costa Rica', what: 'the enrolment booklet with the subjects on offer (oferta de asignaturas), in Spanish', codeHint: 'Subject codes (código) are 5-digit numbers such as 00123 or 03068; keep the leading zeros.', levelHint: 'null' });
  return g.done(`Instructivo de matrícula y oferta de asignaturas (PDF) published by UNED Costa Rica, read ${TODAY}`, 'https://www.uned.ac.cr/oferta-educativa/carreras');
};
GATHERERS['stou-th'] = async () => {
  const g = new Gathering('stou-th');
  const hint: Hint = { school: 'Sukhothai Thammathirat Open University, Thailand', what: 'the curriculum handbook of one school (สาขาวิชา) for the academic year 2569, in Thai, with the structure of each programme', codeHint: 'Course block codes (ชุดวิชา) are 5-digit numbers such as 10111 or 32302. A range such as 55317-55331 is not a code. Each block is usually 6 credits (หน่วยกิต).', levelHint: 'null' };
  // One page per school of study, bachelor's and graduate; each links to that year's handbook (e-book, PDF).
  const schools = new Map<string, string>();
  for (const index of ['https://www.stou.ac.th/Courses/', 'https://www.stou.ac.th/Courses/C_master68.htm'])
    try {
      for (const l of await links(index, /oaa\.stou\.ac\.th\/curriculum\/(ba|ma)_[a-z]+_\d+\/$/)) schools.set(l.href, l.text);
    } catch (e) {
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  log(`stou-th: ${schools.size} schools of study`);
  for (const page of schools.keys()) {
    try {
      const book = (await links(page, /stou\.ac\.th\/.*\/e-book\/[^/]+\.pdf$/i))[0];
      if (!book) {
        g.notes.push(`No handbook linked from ${page}`);
        continue;
      }
      await g.readUrl(book.href, hint);
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      g.notes.push((e instanceof Error ? e.message : String(e)).slice(0, 200));
    }
  }
  await g.dropGarbled('Thai');
  return g.done(`Curriculum handbooks for 2569 (PDF) linked from oaa.stou.ac.th, read ${TODAY}`, 'https://www.stou.ac.th/main/curriculums.html');
};
// ─── A general gatherer: walk the public catalogue, read the pages that list coded courses ───────

const CODE_LIKE = /\b[A-Z]{2,6}[- ]?\d{3,5}[A-Z]?\b/g;
const NOT_CATALOGUE = /news|event|login|signin|admission-notice|contact|staff|gallery|tender|vacanc|career|alumni|library|journal|research|press|blog|privacy|cookie|facebook|twitter|linkedin|youtube|instagram|whatsapp|mailto:|javascript:|\.(jpe?g|png|gif|zip|docx?|xlsx?|pptx?|mp4)(\?|$)/i;
type Walk = {
  seeds: string[];
  /** Links worth following (programme lists, programme pages, curricula). */
  follow: RegExp;
  /** PDFs worth reading (prospectus, curriculum, syllabus). */
  pdf?: RegExp;
  max?: number;
  depth?: number;
  codes?: RegExp;
  /** A page whose address matches is one programme's page: its heading names the programme. */
  programmePage?: RegExp;
  hint: Hint;
  language?: string;
  /** The link's text names the programme better than the page's heading does. */
  nameFromLink?: boolean;
};
/** What a programme's address says it is, when its name doesn't ("/posgrado/maestria-…"). */
function awardFromUrl(url: string): Award | undefined {
  const u = decodeURIComponent(url).toLowerCase();
  if (/doctor|phd|promotion/.test(u)) return 'doctorate';
  if (/master|maestria|mastere|posgrad|postgrad|yuksek|magister/.test(u)) return 'master';
  if (/onlisans|\/tsu|associate|diplom/.test(u)) return 'diploma';
  if (/certific|\/cas-|\/das-|sertifika/.test(u)) return 'certificate';
  if (/bachelor|licen|lisans|grado|undergrad|ingenier/.test(u)) return 'bachelor';
  return undefined;
}
async function walk(id: string, w: Walk, source: string): Promise<Catalog> {
  const g = new Gathering(id);
  const site = new URL(w.seeds[0]!).hostname.replace(/^www\./, '').split('.').slice(-3).join('.');
  const base = site.split('.').length > 2 && !/\.(ac|edu|co|com|org|gov)\.[a-z]{2}$/.test(site) ? site.split('.').slice(-2).join('.') : site;
  const queue: { url: string; depth: number; text: string }[] = w.seeds.map((url) => ({ url, depth: 0, text: '' }));
  const seen = new Set(w.seeds);
  let read = 0;
  let pdfs = 0;
  const report: string[] = [];
  while (queue.length && read < (w.max ?? 60)) {
    const at = queue.shift()!;
    try {
      const got = await fetchRaw(at.url);
      read++;
      const pdf = isPdf(got);
      const text = await textOf(at.url);
      if (!pdf && at.depth < (w.depth ?? 2)) {
        for (const l of linksOf(got.body.toString('utf8'), at.url)) {
          if (seen.has(l.href) || NOT_CATALOGUE.test(l.href)) continue;
          if (!new URL(l.href).hostname.endsWith(base)) continue;
          const isPdfLink = /\.pdf(\?|$)/i.test(l.href);
          if (isPdfLink ? !(w.pdf?.test(`${l.href} ${l.text}`) && pdfs++ < 25) : !w.follow.test(l.href)) continue;
          seen.add(l.href);
          queue.push({ url: l.href, depth: at.depth + 1, text: l.text });
        }
      }
      const found = new Set(text.match(w.codes ?? CODE_LIKE) ?? []);
      report.push(`${String(found.size).padStart(4)} codes ${String(text.length).padStart(7)} chars d${at.depth} ${at.url}`);
      const one = !pdf && w.programmePage?.test(at.url);
      const name = one ? (w.nameFromLink && at.text.length > 5 ? at.text : headingOf(got.body.toString('utf8')) || at.text) : pdf && at.text.length > 8 && awardOf(at.text) ? clean(at.text.replace(/\.pdf\b.*$/i, '').replace(/^(course summary|syllabus|curriculum)( of| for)?\s+/i, '')) : '';
      const kept = found.size < 4 ? 0 : await g.read(at.url, text, { ...w.hint, ...(name && { programme: name }) });
      // A programme whose public page lists no coded courses is still a programme the university offers.
      if (!kept && one && name && name.length < 140 && at.depth > 0 && awardOf(name)) g.programme({ name, award: awardOf(name), url: at.url }, []);
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      const why = (e instanceof Error ? e.message : String(e)).slice(0, 160);
      report.push(`   BLOCKED ${why}`);
      if (at.depth === 0) g.notes.push(why);
    }
  }
  writeFileSync(join(RAW, 'catalog', `${id}.walk.txt`), report.join('\n'));
  log(`${id}: walked ${read} pages (${queue.length} left unread), ${g.courses.size} courses, ${g.programmes.size} programmes`);
  if (queue.length) g.notes.push(`${queue.length} linked pages were not read (limit of ${w.max ?? 60} pages)`);
  if (w.language) await g.dropGarbled(w.language);
  return g.done(source, w.seeds[0]);
}
const WALKS: Record<string, Walk & { name: string; source: string }> = {};
const generic = (school: string, what = 'a public programme or curriculum page', codeHint = 'Course codes are short strings of letters and digits (such as ABC123 or AB-1234); copy them as written.'): Hint => ({ school, what, codeHint });
const PROGRAMMEISH = /program|course|curricul|syllab|degree|bachelor|master|diploma|certificate|faculty|school-of|department|academic|study|studies|undergrad|postgrad|graduate|catalog|prospectus|module|subject/i;
const PDFISH = /prospectus|curricul|syllab|scheme|catalog|handbook|guide|structure|programme|program|course/i;
Object.assign(WALKS, {
  'ousl-lk': { name: 'OUSL', source: 'Programme pages on ou.ac.lk', seeds: ['postgraduate', 'undergraduate', 'diploma', 'advanced-certificate', 'certificate'].map((t) => `https://ou.ac.lk/find-a-programme/?wpv-study-programme=${t}`), follow: /ou\.ac\.lk\/programme\/[a-z0-9-]+\/$/, programmePage: /\/programme\//, pdf: /guide|handbook|prospectus|curricul|structure|brochure/i, max: 110, depth: 1, hint: generic('The Open University of Sri Lanka', 'a programme page', 'Course codes look like EEX3410, BYU3300 or LLU3901: three letters, four digits.') },
  'uned-es': { name: 'UNED', source: 'Degree pages on uned.es', seeds: ['https://www.uned.es/universidad/inicio/estudios/grados.html', 'https://www.uned.es/universidad/inicio/estudios/masteres.html'], follow: /uned\.es\/universidad\/inicio\/estudios\/(grados|masteres)\/[a-z0-9-]+\.html/, programmePage: /estudios\/(grados|masteres)\/./, codes: /\b\d{8}\b|\b\d{7}-\b/g, max: 130, depth: 1, hint: generic('Universidad Nacional de Educación a Distancia (UNED), Spain', 'a degree page with its plan of studies, in Spanish', 'Subject codes (código) are 8-digit numbers such as 64011018 or 7001101-.') },
  'anadolu-tr': { name: 'Anadolu', source: 'Open Education programme pages on anadolu.edu.tr', seeds: ['https://www.anadolu.edu.tr/acikogretim/programlar/turkiye-programlari', 'https://www.anadolu.edu.tr/acikogretim/programlar'], follow: /anadolu\.edu\.tr\/acikogretim\/(programlar|turkiye-programlari|.*(lisans|onlisans|program))/, programmePage: /programlar\/.+\/.+/, codes: /\b[A-ZÇĞİÖŞÜ]{2,4} ?\d{3,4}U?\b/g, max: 80, depth: 3, hint: generic('Anadolu University Open Education System, Türkiye', 'a programme page with its course list, in Turkish', 'Course codes look like İKT101U, MUH103U or TAR201U (letters, digits, often a final U); copy them exactly, Turkish letters included.') },
  'aou-kw': { name: 'AOU', source: 'Faculty programme pages on arabou.edu.kw', seeds: ['business', 'computer', 'language', 'education', 'media', 'law'].flatMap((f) => [`https://www.arabou.edu.kw/faculties/${f}/Pages/undergraduate-programs.aspx`, `https://www.arabou.edu.kw/faculties/${f}/Pages/postgraduate-programs.aspx`]), follow: /arabou\.edu\.kw\/faculties\/[a-z]+\/Pages\/[A-Za-z0-9-]+\.aspx/, programmePage: /Pages\/(?!undergraduate-programs|postgraduate-programs|default)/, pdf: PDFISH, max: 190, depth: 2, hint: generic('Arab Open University', 'a programme page with its study plan', 'Course codes look like TM105, B207, EL117, GR101 or AR112: one to three letters, then digits.'), codes: /\b[A-Z]{1,4} ?\d{3}[AB]?\b/g },
  'ou-nl': { name: 'OU NL', source: 'Programme pages on ou.nl', seeds: ['https://www.ou.nl/bachelor', 'https://www.ou.nl/master'], follow: /ou\.nl\/-\/[a-z]+-20\d\d/, programmePage: /\/-\//, codes: /\b[A-Z]{2}\d{4}\b/g, max: 70, depth: 1, hint: generic('Open Universiteit, the Netherlands', 'a programme page with its courses (cursussen), in Dutch', 'Course codes look like IB0102, PB0014 or RB0104: two letters and four digits. Credits are EC.') },
  'eap-gr': { name: 'EAP', source: 'Programme pages on eap.gr', seeds: ['https://www.eap.gr/en/undergraduate/', 'https://www.eap.gr/en/postgraduate/', 'https://www.eap.gr/en/annual-programs/', 'https://www.eap.gr/en/semi-annual-programs/'], follow: /eap\.gr\/en\/(undergraduate|postgraduate|annual-programs|semi-annual-programs|[a-z-]+\/[a-z0-9-]+)\/?/, programmePage: /eap\.gr\/en\/.+\/.+/, codes: /\b[A-Z]{2,5} ?\d{2,3}\b/g, max: 110, depth: 2, hint: generic('Hellenic Open University', 'a programme page with its course modules', 'Module codes look like ELP10, DEO11, PLH20 or MBA50: letters then two or three digits. Credits are ECTS.') },
  'unidistance-ch': { name: 'UniDistance', source: 'Programme pages on unidistance.ch', seeds: ['https://unidistance.ch/etudes/bachelor', 'https://unidistance.ch/etudes/master'], follow: /unidistance\.ch\/(etudes|[a-z-]+\/(bachelor|master))/, programmePage: /(bachelor|master)/, pdf: /plan|programme|module|studien/i, max: 60, depth: 2, hint: generic('UniDistance Suisse', 'a programme page with its modules, in French or German') },
  'bou-bd': { name: 'BOU', source: 'Programme pages on bou.ac.bd', seeds: ['https://www.bou.ac.bd/BOU/Program'], follow: /bou\.ac\.bd\/(BOU\/Program|Program|School|.*[Pp]rogram)/, programmePage: /Program\/./, pdf: /syllab|curricul|prospectus|course/i, max: 80, depth: 2, hint: generic('Bangladesh Open University', 'a programme page or syllabus') },
  'nou-np': { name: 'NOU', source: 'Faculty and programme pages on nou.edu.np', seeds: ['https://nou.edu.np/category/faculties', 'https://nou.edu.np'], follow: /nou\.edu\.np\/.*(facult|program|curricul|syllab|bachelor|master|mphil|course)/i, pdf: /syllab|curricul|course|program/i, max: 60, depth: 2, hint: generic('Nepal Open University', 'a programme page or curriculum') },
  'unadm-mx': { name: 'UnADM', source: 'Oferta educativa on unadmexico.mx', seeds: ['https://www.unadmexico.mx/ofertaeducativa'], follow: /unadmexico\.mx\/ofertaeducativa\//, programmePage: /ofertaeducativa\/.+\/.+\/.+|posgrado\/./, pdf: /mapa|plan|curricul|asignatura/i, max: 90, depth: 3, hint: generic('Universidad Abierta y a Distancia de México', 'a degree page or curriculum map, in Spanish') },
  'uvt-tn': { name: 'UVT', source: 'Formation pages on uvt.rnu.tn', seeds: ['https://www.uvt.rnu.tn/formations/formations-isefc/licences-appliqu%C3%A9es', 'https://www.uvt.rnu.tn/formations/formations-isefc/masters-professionnels', 'https://www.uvt.rnu.tn/formations/formations-isefc/masters-de-recherche', 'https://www.uvt.rnu.tn/formations/formations-isefc/licences-fondamentales'], follow: /uvt\.rnu\.tn\/formations\//, programmePage: /formations-isefc\/.+\/.+/, pdf: /plan|programme|maquette/i, max: 60, depth: 2, hint: generic('Université Virtuelle de Tunis', 'a programme page or study plan, in French') },
  'unchk-sn': { name: 'UNCHK', source: 'Formation pages on unchk.sn', seeds: ['https://www.unchk.sn/nos-formations/formations-initiales/', 'https://www.unchk.sn/nos-formations/'], follow: /unchk\.sn\/.*(formation|licence|master|pole|filiere)/i, pdf: /maquette|programme|plan|formation/i, max: 60, depth: 2, hint: generic('Université Numérique Cheikh Hamidou Kane, Senegal', 'a programme page or maquette, in French') },
  'uvci-ci': { name: 'UVCI', source: 'Offre de formation on uvci.edu.ci', seeds: ['https://scolarite.uvci.edu.ci/main/public/offre_formation', 'https://uvci.online/portail/main/formation/fr'], follow: /uvci\.(online|edu\.ci)\/.*(offre|formation|licence|master|specialite|parcours)/i, pdf: /maquette|programme|plan|formation/i, max: 50, depth: 2, hint: generic('Université Virtuelle de Côte d’Ivoire', 'a programme page or maquette, in French') },
  'oua-au': { name: 'OUA', source: 'Degree pages on open.edu.au', seeds: ['https://www.open.edu.au/courses/degrees/undergraduate', 'https://www.open.edu.au/courses/degrees/postgraduate'], follow: /open\.edu\.au\/(courses\/degrees\/[a-z-]+|degrees\/[a-z0-9-]+)$/, programmePage: /open\.edu\.au\/degrees\//, max: 170, depth: 2, hint: generic('Open Universities Australia (degrees taught online by Australian universities)', 'a degree page with its subjects', 'Subject codes look like COMP1002, CUR-ISAD1000 or SWI-ACC10007: copy them exactly as written, with the university prefix when shown.'), codes: /\b[A-Z]{3,4}-?[A-Z]{0,4}\d{3,5}\b/g },
  'hou-vn': { name: 'HOU', source: 'Pages on hou.edu.vn', seeds: ['https://hou.edu.vn'], follow: /hou\.edu\.vn\/.*(dao-tao|chuong-trinh|nganh|khoa|tuyen-sinh)/i, pdf: /chuong-trinh|ctdt|khung/i, max: 40, depth: 2, hint: generic('Hanoi Open University', 'a programme page, in Vietnamese') },
  'nou-tw': { name: 'NOU TW', source: 'Pages on nou.edu.tw', seeds: ['https://www.nou.edu.tw'], follow: /nou\.edu\.tw\/.*(course|curricul|dept|academic|program|subject|class)/i, max: 40, depth: 2, hint: generic('National Open University, Taiwan', 'a course list, in Chinese') },
} satisfies Record<string, Walk & { name: string; source: string }>);
Object.assign(WALKS, {
  'fernuni-de': { name: 'FernUni', source: 'Programme pages and module handbooks on fernuni-hagen.de', seeds: ['https://www.fernuni-hagen.de/studium/studienangebot/bachelor.shtml', 'https://www.fernuni-hagen.de/studium/studienangebot/master.shtml'], follow: /fernuni-hagen\.de\/(studium\/studienangebot\/(bachelor|master)-[a-z-]+\.shtml|[a-z/]*studiengaenge\/[a-z0-9/_-]+(\.shtml)?|[a-z/]*(modul|studienverlauf|studieninhalt)[a-z0-9/_-]*(\.shtml)?)$/, programmePage: /studienangebot\/(bachelor|master)-/, pdf: /modulhandbuch|studienplan|studienverlaufsplan/i, codes: /\b\d{5}\b/g, max: 70, depth: 3, hint: generic('FernUniversität in Hagen', 'a programme page or module handbook (Modulhandbuch), in German', 'Module numbers are 5-digit numbers such as 61111, 31011 or 63113. Credits are ECTS (Leistungspunkte). A postcode or a year is not a module number.') },
  'braou-in': { name: 'BRAOU', source: 'Pages on braouonline.in and braou.ac.in', seeds: ['https://www.braouonline.in/'], follow: /braou(online)?\.(ac\.)?in\/.*(syllab|program|course|menu|initiative|prospectus)/i, pdf: /syllab|prospectus|program|course|curricul/i, max: 40, depth: 2, hint: generic('Dr. B.R. Ambedkar Open University, India', 'a programme page, syllabus or prospectus') },
  'oui-il': { name: 'OUI', source: 'Academic studies pages on openu.ac.il', seeds: ['https://www.openu.ac.il/en/academicstudies/pages/EMI.aspx', 'https://www.openu.ac.il/en/academicstudies/'], follow: /openu\.ac\.il\/en\/.*(academicstudies|courses?|program|degree)/i, codes: /\b\d{5}\b/g, max: 40, depth: 2, hint: generic('The Open University of Israel', 'a page listing courses', 'Course numbers are 5-digit numbers such as 10131 or 20417.') },
} satisfies Record<string, Walk & { name: string; source: string }>);
for (const [id, w] of Object.entries(WALKS)) GATHERERS[id] = () => walk(id, w, `${w.source}, read ${TODAY}`);

//@@GATHERERS@@

// ─── Writing the data file ────────────────────────────────────────────────────

async function write(id: string, catalog: Catalog) {
  writeJson(join(RAW, 'catalog', `${id}.json`), catalog);
  const { School } = await import('./schools-schema.js');
  const school = SCHOOLS.find((s) => s.id === id);
  if (!school) throw new Error(`Unknown school: ${id}`);
  const codes = new Set(catalog.courses.map((c) => c.code));
  const used = new Set<string>();
  const programmes: Programme[] = [];
  for (const p of catalog.programmes) {
    let pid = slug(p.name) || `programme-${sha(p.name).slice(0, 8)}`;
    for (let n = 2; used.has(pid); n++) pid = `${slug(p.name) || 'programme'}-${n}`;
    used.add(pid);
    programmes.push({ id: pid, name: p.name, award: p.award ?? awardOf(p.name) ?? 'bachelor', ...(p.faculty && p.faculty.length >= 2 && { faculty: p.faculty }), ...(p.url && { url: p.url }), courses: p.courses.filter((c) => codes.has(c)) });
  }
  const file = School.parse({
    id: school.id,
    name: school.name,
    short: school.short,
    country: school.country,
    countryCode: school.countryCode,
    website: school.website,
    catalogueUrl: catalog.catalogueUrl ?? school.catalogueUrl,
    updated: TODAY,
    source: catalog.source,
    programmes,
    courses: catalog.courses.sort((a, b) => a.code.localeCompare(b.code)),
  });
  if (!file.courses.length && !file.programmes.length) {
    log(`${id}: nothing gathered; data file left as it is. ${catalog.notes.join(' / ').slice(0, 400)}`);
    return;
  }
  writeJson(join(DATA, `${id}.json`), file);
  log(`${id}: wrote ${file.programmes.length} programmes, ${file.courses.length} courses (${file.courses.filter((c) => c.outline).length} with outline); notes: ${catalog.notes.length}`);
}

/** Why nothing is stored for these (each was tried on the day in the file's `updated`). */
const BLOCKED: Record<string, string> = {
  'ou-gb': "open.ac.uk answers HTTP 403 to automated clients on every page tried (/courses, /courses/find/computing-and-it, /robots.txt), and so does openuniversity.edu/courses",
  'hkmu-hk': "hkmu.edu.hk answers HTTP 403 to automated clients (/programmes/, the home page and /sitemap.xml)",
  'teluq-ca': "robots.txt on teluq.ca disallows every crawler except a few named search engines",
  'pnu-ir': "pnu.ac.ir did not answer (the connection timed out)",
  'uninettuno-it': "uninettunouniversity.net answers HTTP 202 with a browser check instead of the page",
  'unad-co': "unad.edu.co closes the connection before the page is sent",
  'una-ve': "una.edu.ve shows only a \"Muy pronto\" (coming soon) page",
  'uvci-ci': "robots.txt on scolarite.uvci.edu.ci keeps crawlers out of the offre de formation, and the public portal page lists no courses",
  'knou-kr': "knou.ac.kr opens on an admissions splash page; no public course list was found on the pages read",
  'ouc-cn': "ouchn.edu.cn publishes news and learning platforms that need an account; no public course list was found on the pages read",
  'nou-tw': "nou.edu.tw keeps its course outlines in a query application (noustud.nou.edu.tw), not on pages that can be read as a list",
  'hou-vn': "no page with course codes was found on hou.edu.vn in the 40 pages read",
  'anadolu-tr': "the Open Education programme pages on anadolu.edu.tr read (80 pages) list no course codes",
  'uvt-tn': "the formation pages on uvt.rnu.tn list programmes by level only, with no course codes",
  'bou-bd': "the programme and school pages on bou.ac.bd that were read (14 pages) list no course codes",
  'unchk-sn': "the formation pages on unchk.sn that were read (60 pages) list no course codes",
  'braou-in': "braou.ac.in did not answer (the connection timed out) and the student portal braouonline.in lists no courses",
  'oui-il': "the English academic pages on openu.ac.il list no courses and the course catalogue address returned an empty page",
//@@BLOCKED@@
};

const [command, target] = process.argv.slice(2);
const opt = (name: string) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined);
if (command === 'peek' && target) {
  // Several addresses are read side by side (the gap between requests is kept per site).
  const urls = process.argv.slice(3).filter((a, i, all) => /^https?:/.test(a) && !/^--/.test(all[i - 1] ?? ''));
  const show = async (url: string) => {
    const out: string[] = [`=== ${url}`];
    try {
      const got = await fetchRaw(url);
      const text = await textOf(url);
      out.push(`${got.type} ${got.body.length} bytes, ${text.length} chars of text`);
      if (opt('links') && !isPdf(got)) for (const l of linksOf(got.body.toString('utf8'), url).filter((l) => new RegExp(opt('links')!, 'i').test(`${l.href} ${l.text}`)).slice(0, Number(opt('max') ?? 60))) out.push(`  ${l.href} | ${l.text}`);
      if (opt('grep')) for (const line of text.split('\n').filter((line) => new RegExp(opt('grep')!, 'i').test(line)).slice(0, Number(opt('max') ?? 60))) out.push(`  > ${line.slice(0, 240)}`);
      const from = Number(opt('from') ?? 0);
      if (opt('text')) out.push(text.slice(from, from + Number(opt('text'))));
    } catch (e) {
      out.push(`BLOCKED ${e instanceof Error ? e.message : e}`);
    }
    return out.join('\n');
  };
  for (const block of await Promise.all(urls.map(show))) console.log(block);
} else if (command === 'run' && target) {
  const one = async (id: string) => {
    const gatherer = GATHERERS[id];
    if (!gatherer) throw new Error(`No gatherer for ${id}`);
    try {
      await write(id, await gatherer());
    } catch (e) {
      if (e instanceof OutOfMoney) throw e;
      log(`${id}: FAILED ${e instanceof Error ? e.message.slice(0, 600) : e}`);
    }
  };
  try {
    // "--together" reads several universities side by side (the gap between requests is per site).
    if (process.argv.includes('--together')) await Promise.all(target.split(',').map(one));
    else for (const id of target.split(',')) await one(id);
  } catch (e) {
    if (!(e instanceof OutOfMoney)) throw e;
    log(`Stopped: the spending limit is reached (world $${mine.toFixed(3)} of $${WORLD_CAP}).`);
  }
  log(`world spend so far: $${mine.toFixed(4)} of $${WORLD_CAP}`);
} else if (command === 'write' && target) {
  // The data files again from what was gathered before (nothing is fetched, nothing is paid for).
  for (const id of target.split(',')) {
    const catalog = readJson<Catalog | null>(join(RAW, 'catalog', `${id}.json`), null);
    if (catalog) await write(id, catalog);
    else log(`${id}: nothing gathered yet`);
  }
} else if (command === 'blocked') {
  // Schools whose course list could not be read: the data file keeps no courses and says why.
  const { School } = await import('./schools-schema.js');
  for (const [id, why] of Object.entries(BLOCKED)) {
    const school = SCHOOLS.find((x) => x.id === id);
    if (!school || (target && !target.split(',').includes(id))) continue;
    const old = readJson<{ courses: unknown[]; programmes: unknown[] } | null>(join(DATA, `${id}.json`), null);
    // Named on the command line, a school is recorded as blocked whatever its file holds.
    if (!target && old && (old.courses.length || old.programmes.length)) {
      log(`${id}: has data, left alone`);
      continue;
    }
    writeJson(join(DATA, `${id}.json`), School.parse({ id, name: school.name, short: school.short, country: school.country, countryCode: school.countryCode, website: school.website, catalogueUrl: school.catalogueUrl, updated: TODAY, source: `No public course list could be read on ${TODAY}: ${why}`, programmes: [], courses: [] }));
    log(`${id}: recorded as blocked`);
  }
} else if (command === 'export-catalogs') {
  // For whoever runs "schools-build.ts --stages build" next: that stage writes every data file again from
  // .schools/catalog/, so a school gathered here needs its catalogue there or its file is emptied. This
  // copies each gathered school's data file into that folder, in the build script's own shape.
  for (const id of target ? target.split(',') : Object.keys(GATHERERS)) {
    const file = readJson<{ source: string; programmes: Programme[]; courses: Course[] } | null>(join(DATA, `${id}.json`), null);
    if (!file || !(file.courses.length || file.programmes.length)) continue;
    writeJson(join(WORK, 'catalog', `${id}.json`), { source: file.source, programmes: file.programmes, courses: file.courses, notes: [] });
    log(`${id}: catalogue copied for the build stage`);
  }
} else if (command === 'spend') {
  log(`world spend: $${mine.toFixed(4)} of $${WORLD_CAP}; shared ledger $${readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} }).vultrUsd} of $${HARD_CAP}`);
} else console.log('Usage: peek <url> [--links re] [--grep re] [--text n] [--from n] | run <ids> | spend');
