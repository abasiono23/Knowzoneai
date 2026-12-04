/**
 * Helpers for scripts/schools-gather-africa.ts: polite reading of public pages and PDFs (kept under
 * .schools/raw/africa/ so nothing is asked for twice), and paid Vultr calls that are written to the shared
 * ledger (.schools/spend.json and .schools/calls.jsonl) with "who":"africa" and stop at this job's own share.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Resolver } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { join, resolve } from 'node:path';

import type { z } from 'zod';

import { config } from '../src/config.js';
import { parseModelJson, vultrCost } from '../src/services/vultr.js';

// Copied from schools-build.ts rather than imported: that file is being changed by another job while this
// one runs, and importing it would also start its folder set-up.
export const WORK = resolve(import.meta.dirname, '../.schools');
export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const readJson = <T>(file: string, otherwise: T): T => {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : otherwise;
  } catch {
    return otherwise;
  }
};
export const log = (...parts: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...parts);
/** The shared cap is whatever schools-build.ts says it is today. */
const HARD_CAP = Number(/export const HARD_CAP = ([\d.]+);/.exec(readFileSync(resolve(import.meta.dirname, 'schools-build.ts'), 'utf8'))?.[1] ?? 0);

const AGENT = 'Mozilla/5.0 (compatible; CourseDirectoryReader/1.0; public catalogue pages only)';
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
    const req = lib.get(url, { lookup: lookup as never, timeout: 90_000, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5', 'Accept-Language': 'en' } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location && hops < 6) {
        res.resume();
        return done(request(new URL(res.headers.location, url).href, hops + 1));
      }
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done({ status, url, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }));
      res.on('error', fail);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', fail);
  });
}

export const RAW = join(WORK, 'raw', 'africa');
mkdirSync(RAW, { recursive: true });

// ─── Public pages ─────────────────────────────────────────────────────────────

type Robots = { disallow: string[]; allow: string[]; delayMs: number };
const robots = new Map<string, Robots>();
const lastAsked = new Map<string, number>();
const MISSES = join(RAW, 'misses.json');
const misses = readJson<Record<string, string>>(MISSES, {});

async function robotsOf(origin: string): Promise<Robots> {
  const known = robots.get(origin);
  if (known) return known;
  const rules: Robots = { disallow: [], allow: [], delayMs: 0 };
  const file = join(RAW, new URL(origin).hostname, 'robots.txt');
  let text = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (text === null) {
    try {
      const r = await request(`${origin}/robots.txt`);
      text = r.status === 200 && !/<html/i.test(r.body.toString('utf8').slice(0, 500)) ? r.body.toString('utf8') : '';
      mkdirSync(join(RAW, new URL(origin).hostname), { recursive: true });
      writeFileSync(file, text);
    } catch {
      text = '';
    }
    lastAsked.set(origin, Date.now());
  }
  // The group for every crawler ("*"); a group naming us would win, but nobody names us.
  let mine = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+):\s*(.*)$/i.exec(line);
    if (!m) continue;
    const [key, value] = [m[1]!.toLowerCase(), m[2]!.trim()];
    if (key === 'user-agent') {
      mine = lastWasAgent ? mine || value === '*' : value === '*';
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!mine) continue;
    if (key === 'disallow' && value) rules.disallow.push(value);
    if (key === 'allow' && value) rules.allow.push(value);
    if (key === 'crawl-delay' && Number(value) > 0) rules.delayMs = Math.min(Number(value), 60) * 1000;
  }
  robots.set(origin, rules);
  return rules;
}

const ruleHits = (rule: string, path: string) => {
  const pattern = new RegExp(`^${rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`);
  return pattern.test(path);
};
export async function allowedByRobots(url: string) {
  const u = new URL(url);
  const r = await robotsOf(u.origin);
  const path = u.pathname + u.search;
  const longest = (rules: string[]) => Math.max(-1, ...rules.filter((rule) => ruleHits(rule, path)).map((rule) => rule.length));
  return longest(r.allow) >= longest(r.disallow);
}

export class Refused extends Error {}
const down = new Map<string, string>();
const fileFor = (url: string) => join(RAW, new URL(url).hostname, createHash('sha1').update(url).digest('hex').slice(0, 20));

/**
 * The bytes of a public page or file, from the cache when it was read before. Obeys robots.txt and its
 * crawl-delay, never asks one site more often than every `gapMs`, and remembers refusals so a re-run does
 * not ask again.
 */
export async function fetchRaw(url: string, gapMs = 3000): Promise<Buffer> {
  const file = fileFor(url);
  if (existsSync(file)) return readFileSync(file);
  if (misses[url]) throw new Refused(`${url}: ${misses[url]} (remembered)`);
  // --offline: build from what was read before, asking no site for anything.
  if (process.argv.includes('--offline')) throw new Refused(`${url}: not read yet (offline run)`);
  const { origin } = new URL(url);
  if (down.has(origin)) throw new Refused(`${url}: ${down.get(origin)} (the site did not answer earlier in this run)`);
  if (!(await allowedByRobots(url))) throw new Refused(`${url}: robots.txt keeps crawlers out`);
  const gap = Math.max(gapMs, (await robotsOf(origin)).delayMs);
  let problem = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = (lastAsked.get(origin) ?? 0) + gap * (attempt + 1) - Date.now();
    if (wait > 0) await pause(wait);
    lastAsked.set(origin, Date.now());
    try {
      const r = await request(url);
      lastAsked.set(origin, Date.now());
      if (r.status === 200) {
        mkdirSync(join(RAW, new URL(url).hostname), { recursive: true });
        writeFileSync(file, r.body);
        appendFileSync(join(RAW, 'index.jsonl'), `${JSON.stringify({ url, file: file.slice(RAW.length + 1), at: new Date().toISOString(), type: r.type, bytes: r.body.length })}\n`);
        return r.body;
      }
      problem = `HTTP ${r.status}`;
      if ([400, 401, 403, 404, 410, 429].includes(r.status)) {
        misses[url] = problem;
        writeFileSync(MISSES, JSON.stringify(misses, null, 1));
        break;
      }
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  // A site that cannot be reached at all is not asked again in this run.
  if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|No address/.test(problem)) down.set(origin, problem);
  throw new Refused(`${url}: ${problem}`);
}

export const fetchText = async (url: string, gapMs?: number) => (await fetchRaw(url, gapMs)).toString('utf8');

/**
 * The text of a public PDF. `layout` keeps the page layout (columns stay apart); `raw` follows the order
 * the file was written in; `simple` reads each page top to bottom as one column, a table row per line.
 * Needs `pdftotext` (xpdf) on the PATH.
 */
export async function fetchPdfText(url: string, gapMs?: number, mode: 'layout' | 'raw' | 'simple' = 'layout'): Promise<string> {
  await fetchRaw(url, gapMs);
  const file = fileFor(url);
  const out = mode === 'layout' ? `${file}.txt` : `${file}.${mode}.txt`;
  if (!existsSync(out)) execFileSync('pdftotext', [`-${mode}`, '-enc', 'UTF-8', file, out], { stdio: 'ignore' });
  return readFileSync(out, 'utf8');
}

// ─── Paid calls ───────────────────────────────────────────────────────────────

/** This job's share of the approved Vultr money. */
export const SHARE = 5;
const SPEND = join(WORK, 'spend.json');
const CALLS = join(WORK, 'calls.jsonl');
type Ledger = { vultrUsd: number; calls: number; byModel: Record<string, number> };

/** What this job has spent so far: every ledger line marked "who":"africa". */
export function mySpend() {
  if (!existsSync(CALLS)) return 0;
  let usd = 0;
  for (const line of readFileSync(CALLS, 'utf8').split('\n')) {
    if (!line.includes('"who":"africa"')) continue;
    try {
      usd += (JSON.parse(line) as { usd?: number }).usd ?? 0;
    } catch {
      /* a half-written line */
    }
  }
  return usd;
}
let mine = mySpend();
export const spentHere = () => mine;
const sharedTotal = () => readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} }).vultrUsd;
/** Calls in flight can each add a little, so stop with something left. */
export const canSpend = () => mine < SHARE - 0.1 && sharedTotal() < HARD_CAP - 0.15;
export class OutOfMoney extends Error {}

function charge(model: string, usd: number) {
  // Other jobs write this file too: read it, add, write, with nothing awaited in between.
  const money = readJson<Ledger>(SPEND, { vultrUsd: 0, calls: 0, byModel: {} });
  money.vultrUsd = Math.round((money.vultrUsd + usd) * 1e6) / 1e6;
  money.calls++;
  money.byModel[model] = Math.round(((money.byModel[model] ?? 0) + usd) * 1e6) / 1e6;
  writeFileSync(SPEND, JSON.stringify(money, null, 1));
  mine += usd;
}

type Completion = { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
let running = 0;
const waiting: (() => void)[] = [];

/** One JSON answer from a Vultr model, thinking off; as `ask` in schools-build.ts, charged to "africa". */
export async function ask<T>(model: string, task: string, prompt: string, schema: z.ZodType<T>, shape: string, maxTokens = 8000): Promise<T | null> {
  if (!canSpend()) throw new OutOfMoney();
  const messages: { role: string; content: string }[] = [{ role: 'user', content: `${prompt}\n\nAnswer with one JSON object and nothing else, in exactly this shape: ${shape}` }];
  const note = (extra: Record<string, unknown>) => appendFileSync(CALLS, `${JSON.stringify({ at: new Date().toISOString(), who: 'africa', model, task, ...extra })}\n`);
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (running >= 6) await new Promise<void>((r) => waiting.push(r));
    running++;
    let data: Completion | null = null;
    try {
      for (let tries = 0; tries < 4 && !data; tries++) {
        if (tries) await pause(3000 * 2 ** tries);
        if (!canSpend()) throw new OutOfMoney();
        try {
          const res = await fetch('https://api.vultrinference.com/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${config.VULTR_INFERENCE_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages,
              max_tokens: maxTokens,
              temperature: 0,
              response_format: { type: 'json_object' },
              chat_template_kwargs: model.startsWith('qwen') ? { enable_thinking: false } : { thinking: false },
            }),
            signal: AbortSignal.timeout(240_000),
          });
          if (res.status === 429 || res.status >= 500) continue;
          if (!res.ok) throw new Error(`Vultr refused the request (HTTP ${res.status})`);
          data = (await res.json()) as Completion;
        } catch (e) {
          if (e instanceof Error && /refused/.test(e.message)) throw e;
        }
      }
    } finally {
      running--;
      waiting.shift()?.();
    }
    if (!data) {
      note({ error: 'no answer' });
      return null;
    }
    const usage = { inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 };
    const usd = Math.round(vultrCost(model, usage) * 1e6) / 1e6;
    charge(model, usd);
    const choice = data.choices?.[0];
    const text = choice?.message?.content ?? '';
    try {
      if (choice?.finish_reason === 'length') throw new Error('The answer was cut off before the JSON ended; write it shorter');
      const parsed = schema.safeParse(parseModelJson(text));
      if (!parsed.success) throw new Error(parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      note({ ...usage, usd, attempt });
      return parsed.data;
    } catch (e) {
      const problem = e instanceof Error ? e.message : String(e);
      note({ ...usage, usd, attempt, error: problem.slice(0, 200) });
      messages.push({ role: 'assistant', content: text.slice(0, 6000) }, { role: 'user', content: `That answer can't be used: ${problem.slice(0, 1200)}\nSend the whole JSON object again, corrected. JSON only.` });
    }
  }
  return null;
}
