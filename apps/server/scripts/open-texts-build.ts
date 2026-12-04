/**
 * Builds data/open-texts/: an index of openly licensed textbooks, split into chapters of plain text, for
 * the study-guide writer to ground course guides in real, citable material.
 *
 * Only licences that allow paid use are taken: CC BY, CC BY-SA, CC0 and public domain. Every NC or ND
 * licence is left out. The licence is read from each book's OWN page (never assumed from the publisher)
 * and written down with its URL; books left out for their licence are listed in the work folder.
 *
 * Sources, each one a stage that can be stopped and started again (every page read is kept, gzipped, in
 * .schools/raw/opentexts/pages/, so a re-run asks for nothing twice):
 *
 *   openstax    every live English OpenStax book whose own page says CC BY
 *   libretexts  LibreTexts bookshelf books tagged CC BY or CC BY-SA (each page's own tag is checked too)
 *   wikibooks   a chosen list of Wikibooks (CC BY-SA) for subjects the others miss
 *   otl         Open Textbook Library books marked CC BY that are published on Pressbooks
 *   index       writes data/open-texts/index.json from what the stages above have finished
 *
 * robots.txt and Crawl-delay are obeyed per site, requests to one site go one at a time, and the client
 * names itself generically. No model is used anywhere: keywords come from headings and marked terms.
 *
 *   npx tsx scripts/open-texts-build.ts --stages openstax,index
 *   npx tsx scripts/open-texts-build.ts --stages libretexts --max-books 60
 *   npx tsx scripts/open-texts-build.ts --stages index,stats
 */
import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync, inflateSync, brotliDecompressSync } from 'node:zlib';

import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const STAGES = (flag('stages') ?? 'index,stats').split(',');
const ONLY = flag('only')?.split(',');
const MAX_BOOKS = Number(flag('max-books') ?? Infinity);
const TODAY = flag('today') ?? new Date().toISOString().slice(0, 10);
/** Stop taking new books once the chunks are this big (the whole folder is meant to stay under 300 MB). */
const MAX_BYTES = Number(flag('max-mb') ?? 280) * 1024 * 1024;
/** A stage stops starting new books after this many minutes (what is finished stays). */
const DEADLINE = Date.now() + Number(flag('minutes') ?? 600) * 60_000;

const WORK = resolve(import.meta.dirname, '../.schools/raw/opentexts');
const OUT = resolve(import.meta.dirname, '../data/open-texts');
const CHUNKS = join(OUT, 'chunks');
const RECORDS = join(WORK, 'books');
for (const dir of [WORK, join(WORK, 'pages'), RECORDS, OUT, CHUNKS]) mkdirSync(dir, { recursive: true });

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readJson = <T>(file: string, otherwise: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : otherwise);
const writeJson = (file: string, data: unknown) => writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
const log = (...parts: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...parts);

// ─── The format (another script reads these files) ────────────────────────────

export const ALLOWED_LICENCES = ['CC BY', 'CC BY-SA', 'CC0', 'Public domain'] as const;
type Chapter = { id: string; title: string; url: string; keywords: string[] };
type Book = { id: string; title: string; url: string; publisher: string; licence: string; licenceUrl: string; subjects: string[]; chapters: Chapter[] };
type Section = { title: string; text: string };
type Chunk = { book: string; chapter: string; url: string; licence: string; sections: Section[] };

/**
 * A licence as we write it ("CC BY 4.0"), from a Creative Commons URL or a tag. Null for anything that is
 * not CC BY, CC BY-SA, CC0 or public domain, so NC and ND can never get through.
 */
export function licenceOf(urlOrTag: string): { licence: string; licenceUrl: string } | null {
  const text = urlOrTag.trim().toLowerCase();
  const cc = /creativecommons\.org\/licenses\/([a-z-]+)\/(\d\.\d)/.exec(text);
  if (cc) {
    if (cc[1] !== 'by' && cc[1] !== 'by-sa') return null;
    return { licence: `CC ${cc[1]!.toUpperCase()} ${cc[2]}`, licenceUrl: `https://creativecommons.org/licenses/${cc[1]}/${cc[2]}/` };
  }
  if (/creativecommons\.org\/publicdomain\/zero\/1\.0/.test(text)) return { licence: 'CC0 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  if (/creativecommons\.org\/publicdomain\/mark\/1\.0/.test(text)) return { licence: 'Public domain', licenceUrl: 'https://creativecommons.org/publicdomain/mark/1.0/' };
  return null;
}

// ─── Reading public pages ─────────────────────────────────────────────────────

const AGENT = 'Mozilla/5.0 (compatible; OpenTextbookIndexer/1.0; open-licensed textbook pages only)';
/** This machine's own name lookups fail now and then, so public resolvers answer first (as in schools-build.ts). */
const resolver = new Resolver();
resolver.setServers(['8.8.8.8', '1.1.1.1']);
type LookupDone = (error: Error | null, address?: string | { address: string; family: number }[], family?: number) => void;
const names = new Map<string, { at: number; found: string[] }>();
const lookup = (host: string, options: { all?: boolean }, done: LookupDone) => {
  const answer = (found: string[]) => (options.all ? done(null, found.map((address) => ({ address, family: 4 }))) : done(null, found[0], 4));
  const known = names.get(host);
  if (known && Date.now() - known.at < 600_000) return answer(known.found);
  resolver.resolve4(host, (error, found) => {
    if (error || !found.length) return known ? answer(known.found) : done(error ?? new Error(`No address for ${host}`));
    names.set(host, { at: Date.now(), found });
    answer(found);
  });
};
const agents = { http: new http.Agent({ keepAlive: true }), https: new https.Agent({ keepAlive: true }) };

type Got = { status: number; url: string; type: string; body: Buffer; retryAfter?: number };
function request(url: string, hops = 0): Promise<Got> {
  return new Promise((done, fail) => {
    const secure = url.startsWith('https');
    const req = (secure ? https : http).get(
      url,
      { lookup: lookup as never, agent: secure ? agents.https : agents.http, timeout: 60_000, headers: { 'User-Agent': AGENT, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5', 'Accept-Language': 'en', 'Accept-Encoding': 'gzip, deflate, br' } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location && hops < 6) {
          res.resume();
          return done(request(new URL(res.headers.location, url).href, hops + 1));
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          let body = Buffer.concat(chunks);
          try {
            const how = String(res.headers['content-encoding'] ?? '');
            if (how === 'gzip') body = gunzipSync(body);
            else if (how === 'deflate') body = inflateSync(body);
            else if (how === 'br') body = brotliDecompressSync(body);
          } catch (e) {
            return fail(e as Error);
          }
          done({ status, url, type: String(res.headers['content-type'] ?? ''), body, retryAfter: Number(res.headers['retry-after']) || undefined });
        });
        res.on('error', fail);
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', fail);
  });
}

/** What robots.txt says to every crawler, per site (read once, kept in the work folder for a day). */
type Robots = { rules: { allow: boolean; match: RegExp; length: number }[]; delayMs: number; aiInput?: boolean };
/** Sites whose robots.txt says "ai-input=no" for every crawler: nothing of theirs is taken for the study-guide writer. */
const aiInputRefused = new Set<string>();
const robots = new Map<string, Promise<Robots>>();
export function parseRobots(text: string): Robots {
  const out: Robots = { rules: [], delayMs: 0 };
  let mine = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const pair = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!pair) continue;
    const key = pair[1]!.toLowerCase();
    const value = pair[2]!.trim();
    if (key === 'user-agent') {
      mine = lastWasAgent ? mine || value === '*' : value === '*';
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!mine) continue;
    if ((key === 'disallow' || key === 'allow') && value) {
      const end = value.endsWith('$');
      const source = (end ? value.slice(0, -1) : value).split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      out.rules.push({ allow: key === 'allow', match: new RegExp(`^${source}${end ? '$' : ''}`), length: value.length });
    } else if (key === 'crawl-delay' && Number(value) > 0) out.delayMs = Math.max(out.delayMs, Number(value) * 1000);
    else if (key === 'content-signal') {
      const signal = /ai-input\s*=\s*(yes|no)/i.exec(value);
      if (signal) out.aiInput = signal[1]!.toLowerCase() === 'yes';
    } else if (key === 'request-rate') {
      const rate = /^(\d+)\s*\/\s*(\d+)/.exec(value);
      if (rate && Number(rate[1]) > 0) out.delayMs = Math.max(out.delayMs, (Number(rate[2]) / Number(rate[1])) * 1000);
    }
  }
  return out;
}
function robotsFor(origin: string) {
  if (!robots.has(origin))
    robots.set(
      origin,
      (async () => {
        const file = join(WORK, 'pages', `robots-${new URL(origin).hostname}.txt`);
        if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 86_400_000) {
          const kept = parseRobots(readFileSync(file, 'utf8'));
          if (kept.aiInput === false) aiInputRefused.add(origin);
          return kept;
        }
        let text = '';
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const r = await request(`${origin}/robots.txt`);
            if (r.status === 200 && /text\/plain/.test(r.type)) text = r.body.toString('utf8');
            if (r.status < 500) break;
          } catch {
            if (attempt === 2) throw new Blocked(`robots.txt of ${origin} could not be read`);
          }
          await pause(3000);
        }
        writeFileSync(file, text);
        const parsed = parseRobots(text);
        if (parsed.aiInput === false) aiInputRefused.add(origin);
        return parsed;
      })(),
    );
  return robots.get(origin)!;
}
export function allowedBy(rules: Robots, path: string) {
  let best: Robots['rules'][number] | undefined;
  for (const rule of rules.rules) if (rule.match.test(path) && (!best || rule.length > best.length || (rule.length === best.length && rule.allow))) best = rule;
  return !best || best.allow;
}

class Blocked extends Error {}
/** One request at a time per site: each site has a queue, and the gap is at least the site's Crawl-delay. */
const queues = new Map<string, Promise<unknown>>();
const lastAsked = new Map<string, number>();
const cacheFile = (url: string) => join(WORK, 'pages', new URL(url).hostname, `${createHash('sha1').update(url).digest('hex').slice(0, 20)}.gz`);
let asked = 0;

/**
 * A public page, from the work folder when it was read before. `keep` cuts the page down to what is worth
 * keeping before it is stored. Tries three times; a 404 or a robots.txt rule throws Blocked.
 */
async function page(url: string, gapMs = 1000, keep?: (body: string) => string): Promise<string> {
  const file = cacheFile(url);
  if (existsSync(file)) return gunzipSync(readFileSync(file)).toString('utf8');
  const { origin, pathname, search } = new URL(url);
  const rules = await robotsFor(origin);
  if (rules.aiInput === false) throw new Blocked(`${origin} asks that its pages are not used as AI input`);
  if (!allowedBy(rules, pathname + search)) throw new Blocked(`robots.txt keeps crawlers out of ${url}`);
  const gap = Math.max(gapMs, rules.delayMs);
  const turn = (queues.get(origin) ?? Promise.resolve()).then(async () => {
    if (existsSync(file)) return gunzipSync(readFileSync(file)).toString('utf8');
    let problem = '';
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = (lastAsked.get(origin) ?? 0) + gap * (attempt + 1) - Date.now();
      if (wait > 0) await pause(wait);
      lastAsked.set(origin, Date.now());
      try {
        const r = await request(url);
        lastAsked.set(origin, Date.now());
        asked++;
        if (r.status === 200) {
          const text = r.body.toString('utf8');
          const kept = keep ? keep(text) : text;
          mkdirSync(join(WORK, 'pages', new URL(url).hostname), { recursive: true });
          writeFileSync(file, gzipSync(kept));
          return kept;
        }
        problem = `HTTP ${r.status}`;
        if ([400, 401, 403, 404, 410].includes(r.status)) break;
        if (r.status === 429 || r.status === 503) await pause(Math.min((r.retryAfter ?? 30) * 1000, 300_000));
      } catch (e) {
        problem = e instanceof Error ? e.message : String(e);
        await pause(5000);
      }
    }
    throw new Blocked(`${url}: ${problem}`);
  });
  queues.set(origin, turn.catch(() => undefined));
  return turn;
}

// ─── Plain text from a page ───────────────────────────────────────────────────

const clean = (text: string) =>
  text
    .replace(/[​-‍⁠﻿­]/g, '')
    .replace(/ /g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/ +([,.;:!?])(?=\s|$)/g, '$1')
    .trim();

export const slug = (text: string, max = 60) =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');

/** MathML written on one line: fractions as (a)/(b), powers as a^b, roots as sqrt(a). TeX is used when the page carries it. */
function mathText($: cheerio.CheerioAPI, node: Element): string {
  const tex = $(node).find('annotation[encoding="application/x-tex"], annotation[encoding="TeX"]').first().text().trim();
  if (tex) return ` ${tex} `;
  const wrap = (s: string) => (/^[\w.]+$/.test(s) || s === '' ? s : `(${s})`);
  const go = (n: AnyNode): string => {
    if (n.type === 'text') return n.data.replace(/\s+/g, ' ').trim();
    if (n.type !== 'tag') return '';
    const kids = n.children.filter((c) => c.type === 'tag' || (c.type === 'text' && c.data.trim()));
    const part = (i: number) => (kids[i] ? go(kids[i]!) : '');
    switch (n.name.toLowerCase()) {
      case 'annotation':
      case 'annotation-xml':
        return '';
      case 'mfrac':
        return `${wrap(part(0))}/${wrap(part(1))}`;
      case 'msup':
      case 'mover':
        return `${wrap(part(0))}^${wrap(part(1))}`;
      case 'msub':
      case 'munder':
        return `${wrap(part(0))}_${wrap(part(1))}`;
      case 'msubsup':
      case 'munderover':
        return `${wrap(part(0))}_${wrap(part(1))}^${wrap(part(2))}`;
      case 'msqrt':
        return `sqrt(${kids.map(go).join(' ')})`;
      case 'mroot':
        return `root(${part(0)}, ${part(1)})`;
      case 'mtr':
        return `${kids.map(go).join(' ')}; `;
      case 'mtext':
        return ` ${$(n).text().replace(/\s+/g, ' ')} `;
      case 'mo': {
        const op = kids.map(go).join('');
        return /^[=<>≤≥≠≈+\-−×·÷±→⇌⟶]$/.test(op) ? ` ${op} ` : op;
      }
      default:
        return kids.map(go).join(n.name.toLowerCase() === 'mrow' || n.name.toLowerCase() === 'mtd' ? '' : ' ');
    }
  };
  return ` ${go(node).replace(/\s+/g, ' ').trim()} `;
}

const SKIP = new Set(['script', 'style', 'noscript', 'figure', 'img', 'svg', 'nav', 'button', 'iframe', 'video', 'audio', 'object', 'embed', 'form', 'input', 'select', 'textarea', 'canvas', 'map', 'link', 'meta', 'head', 'template']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'ul', 'ol', 'li', 'dl', 'dd', 'blockquote', 'pre', 'details', 'summary', 'figcaption', 'address', 'center', 'hr', 'caption']);
type Piece = { heading?: number; text: string; terms?: string[] };

/**
 * A page as an ordered list of headings and paragraphs. Pictures, scripts, navigation and forms are left
 * out; tables become one line per row. `terms` collects the words the page marks as key terms.
 */
function pieces($: cheerio.CheerioAPI, root: cheerio.Cheerio<AnyNode>, terms: Set<string>): Piece[] {
  const out: Piece[] = [];
  let line = '';
  const flush = () => {
    const text = clean(line);
    if (text) out.push({ text });
    line = '';
  };
  const inline = (n: AnyNode): string => {
    if (n.type === 'text') return n.data.replace(/\s+/g, ' ');
    if (n.type !== 'tag') return '';
    const name = n.name.toLowerCase();
    if (SKIP.has(name)) return '';
    if (name === 'math') return mathText($, n);
    if (name === 'br') return ' ';
    return n.children.map(inline).join('');
  };
  const walk = (n: AnyNode) => {
    if (n.type === 'text') {
      line += n.data.replace(/\s+/g, ' ');
      return;
    }
    if (n.type !== 'tag') return;
    const name = n.name.toLowerCase();
    if (SKIP.has(name)) return;
    if (name === 'math') {
      line += mathText($, n);
      return;
    }
    if (name === 'sup' && !$(n).find('a').length && /^[−\-+]?\d{1,3}[+\-−]?$/.test($(n).text().trim())) {
      line += `^${$(n).text().trim()}`;
      return;
    }
    if (name === 'br') {
      line += '\n';
      return;
    }
    if (/^h[1-6]$/.test(name)) {
      flush();
      const text = clean(inline(n));
      if (text) out.push({ heading: Number(name[1]), text });
      return;
    }
    if (name === 'table') {
      flush();
      const rows: string[] = [];
      $(n)
        .find('tr')
        .each((_, tr) => {
          if ($(tr).closest('table')[0] !== n) return;
          const cells = $(tr)
            .children('th, td')
            .map((__, cell) => clean(inline(cell)).replace(/\n/g, ' '))
            .get();
          if (cells.some(Boolean)) rows.push(cells.join(' | '));
        });
      const caption = clean(inline($(n).children('caption')[0] ?? ({ type: 'text', data: '' } as never)));
      if (rows.length) out.push({ text: [caption, ...rows].filter(Boolean).join('\n') });
      return;
    }
    if (name === 'dt') {
      flush();
      const term = clean(inline(n));
      if (term) {
        if (term.length <= 60) terms.add(term);
        line += `${term}: `;
      }
      return;
    }
    if (name === 'pre') {
      flush();
      const code = $(n).text().replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
      if (code) out.push({ text: code });
      return;
    }
    if ((name === 'dfn' || name === 'strong' || name === 'b' || n.attribs['data-type'] === 'term') && !$(n).closest('a').length) {
      const term = clean(inline(n)).replace(/[.,;:]+$/, '');
      if (term.length >= 3 && term.length <= 50 && term.split(' ').length <= 5 && /[a-z]/i.test(term) && (name === 'dfn' || n.attribs['data-type'] === 'term' || !/[.!?:]$|^\d|^(note|example|figure|table|solution|answer|step|tip|warning|hint|exercise|problem|question|definition|theorem|proof)\b/i.test(term))) terms.add(term);
    }
    if (BLOCK.has(name)) {
      if (!(name === 'dd' && /:\s*$/.test(line))) flush();
      if (name === 'li') line += '- ';
      for (const child of n.children) walk(child);
      flush();
      return;
    }
    for (const child of n.children) walk(child);
  };
  root.each((_, n) => walk(n));
  flush();
  return out;
}

const LIMIT = 4000;
/** Text cut into parts no longer than LIMIT, at paragraph ends where it can and sentence ends where it must. */
export function parts(text: string, limit = LIMIT): string[] {
  if (text.length <= limit) return [text];
  const units: string[] = [];
  for (const para of text.split(/\n\n/)) {
    if (para.length <= limit) units.push(para);
    else {
      let rest = para;
      while (rest.length > limit) {
        const window = rest.slice(0, limit);
        let cut = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('? '), window.lastIndexOf('! '));
        if (cut < limit * 0.4) cut = window.lastIndexOf(' ');
        if (cut < limit * 0.4) cut = limit - 1;
        units.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1).trim();
      }
      if (rest) units.push(rest);
    }
  }
  const out: string[] = [];
  let now = '';
  for (const unit of units) {
    if (now && now.length + unit.length + 2 > limit) {
      out.push(now);
      now = unit;
    } else now = now ? `${now}\n\n${unit}` : unit;
  }
  if (now) out.push(now);
  return out;
}

/** Box labels that are printed as headings but name nothing ("Example 3", "Try It #2", "How To"). */
const PLAIN_HEADING = /^(example|try it|how to|solution|analysis|q&a|learning (objectives|outcomes)|chapter (outline|objectives)|check your (understanding|learning)|figure|table|exercise|answers?|notes?|tips?|hints?|problem-solving strategy|strategy|checkpoint|definition|theorem|proof|media|activity|key takeaways?|summary|review|contributors?( and attributions)?|attributions?|references|footnotes)\b[\s#\d.:)(a-z]{0,6}$/i;

/** A page's pieces as titled sections: one per heading, small ones folded into the one before, long ones split. */
function sectionsOf(pageTitle: string, list: Piece[], headings: Set<string>): Section[] {
  const groups: { title: string; paras: string[] }[] = [{ title: pageTitle, paras: [] }];
  for (const piece of list) {
    if (piece.heading) {
      if (piece.text.toLowerCase() === pageTitle.toLowerCase() && !groups[0]!.paras.length && groups.length === 1) continue;
      if (piece.heading <= 3 && piece.text.length <= 110 && !PLAIN_HEADING.test(piece.text)) {
        headings.add(piece.text);
        groups.push({ title: `${pageTitle}: ${piece.text}`, paras: [] });
      } else groups.at(-1)!.paras.push(piece.text);
    } else groups.at(-1)!.paras.push(piece.text);
  }
  const merged: { title: string; text: string }[] = [];
  for (const group of groups) {
    const text = group.paras.join('\n\n');
    if (!text) continue;
    const before = merged.at(-1);
    if (before && (text.length < 400 || before.text.length < 400) && before.text.length + text.length + 80 < LIMIT) {
      const sub = group.title.slice(pageTitle.length + 2);
      before.text += `\n\n${sub ? `${sub}\n` : ''}${text}`;
    } else merged.push({ title: group.title, text });
  }
  const out: Section[] = [];
  for (const group of merged) {
    const cut = parts(group.text);
    cut.forEach((text, i) => out.push({ title: cut.length > 1 ? `${group.title} (part ${i + 1} of ${cut.length})` : group.title, text }));
  }
  return out;
}

const STOP = new Set(
  'a an and are as at be by for from how in into is it its of on or that the their this to what when where which who why with your you we our can do does not more most other than then there these those using use used introduction overview summary chapter section part unit conclusion review key terms about between through during over under some many such also may will has have had was were been being i ii iii iv v vi vii viii ix x one two three'.split(' '),
);
/** Search words for a chapter: its headings, the terms its pages mark, and the single words those are made of. */
export function keywordsOf(title: string, headings: Iterable<string>, terms: Iterable<string>, max = 80): string[] {
  const tidy = (s: string) =>
    s
      .toLowerCase()
      .replace(/^[\d.\s]+/, '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^\p{L}\p{N}'’+\-/ ]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const phrases: string[] = [];
  const seen = new Set<string>();
  const add = (s: string) => {
    if (s.length >= 3 && s.length <= 60 && !seen.has(s) && !STOP.has(s) && /\p{L}{2}/u.test(s) && !/^(key (terms|concepts|equations|takeaways?)|(chapter |section )?summary|glossary|learning (objectives|outcomes)|contributors and attributions|see also|external links|further reading)$/.test(s)) {
      seen.add(s);
      phrases.push(s);
    }
  };
  const heads = [title, ...headings].map(tidy);
  for (const h of heads) add(h);
  const marked = [...terms].map(tidy);
  for (const t of marked.slice(0, max)) add(t);
  const count = new Map<string, number>();
  for (const phrase of [...heads, ...heads, ...marked]) for (const word of phrase.split(/[ /]/)) if (word.length >= 4 && !STOP.has(word) && !/^\d/.test(word)) count.set(word, (count.get(word) ?? 0) + 1);
  for (const [word] of [...count].sort((a, b) => b[1] - a[1]).slice(0, 30)) add(word);
  // A chapter called only "Overview" or "Summary" still needs a word to be found by.
  if (!phrases.length) phrases.push(tidy(title).length >= 3 ? tidy(title) : 'chapter');
  return phrases.slice(0, max + 30);
}

// ─── Subjects ─────────────────────────────────────────────────────────────────

const SUBJECTS: [string, RegExp][] = [
  ['accounting', /\baccount|bookkeep|audit/i],
  ['finance', /\bfinanc|invest|banking|money/i],
  ['economics', /\becon|microecon|macroecon/i],
  ['management', /\bmanage|organi[sz]ational|leadership|human resource|operations|project management|supply chain|strategy/i],
  ['marketing', /\bmarket|advertis|consumer behavio|public relations/i],
  ['entrepreneurship', /\bentrepreneur|small business/i],
  ['business', /\bbusiness|commerce|workplace/i],
  ['law', /\blaw\b|legal|contract|constitution|criminal justice|jurisprud|paralegal/i],
  ['biology', /\bbiolog|microbio|genetic|ecolog|botan|zoolog|cell\b|evolution|life science/i],
  ['anatomy-physiology', /\banatom|physiolog/i],
  ['chemistry', /\bchemi|biochem/i],
  ['physics', /\bphysic|mechanics|thermodynam|electromagnet|optics|quantum/i],
  ['astronomy', /\bastronom|cosmolog/i],
  ['earth-science', /\bgeolog|earth science|geograph|oceanograph|meteorolog|climat|environment/i],
  ['mathematics', /\bmath|algebra|calculus|trigonom|geometry|precalculus|differential equation|linear|discrete|number theory|analysis\b|proof/i],
  ['statistics', /\bstatist|probabilit|data analysis|biostat/i],
  ['data-science', /\bdata science|machine learning|data analytics|artificial intelligence/i],
  ['computer-science', /\bcomput|programming|software|python|java\b|javascript|algorithm|data structure|database|sql\b|operating system|network|web development|html|linux|c\+\+|information (system|technology)|cyber|coding/i],
  ['engineering', /\bengineer|circuit|electronic|signal|statics|materials science|manufactur|fluid/i],
  ['psychology', /\bpsycholog|cognit|behavio(u)?r(al)? (science|neuro)|neurosci/i],
  ['sociology', /\bsociolog|social (problem|work|science)|anthropolog|gender|criminolog/i],
  ['political-science', /\bpolitic|government|international relations|public (policy|administration)|civic/i],
  ['history', /\bhistor|civili[sz]ation/i],
  ['philosophy', /\bphilosoph|ethic|logic|critical thinking|religio/i],
  ['education', /\beducat|teach|pedagog|learning (theor|design)|instruction|classroom|child development|curriculum/i],
  ['nursing', /\bnurs|pharmacolog|clinical|patient|midwif/i],
  ['health', /\bhealth|medic|nutrition|disease|epidemiolog|kinesiolog/i],
  ['agriculture', /\bagricult|agronom|soil|crop|horticult|animal science|livestock|forestry|food science/i],
  ['writing-communication', /\bwriting|composition|rhetoric|communicat|public speaking|journalis|media|literature|english\b/i],
  ['languages', /\bspanish|french|german|arabic|chinese|japanese|portuguese|swahili|language|linguist|grammar/i],
  ['study-skills', /\bcollege success|study skills|student success|career/i],
];
function subjectsOf(...hints: string[]): string[] {
  const text = hints.join(' | ');
  const found = SUBJECTS.filter(([, re]) => re.test(text)).map(([name]) => name);
  return found.length ? found.slice(0, 5) : ['general'];
}

// ─── Writing a book ───────────────────────────────────────────────────────────

type Excluded = { source: string; title: string; url: string; licence: string };
const listFiles = (start: string) => readdirSync(WORK).filter((f) => f.startsWith(start) && f.endsWith('.json'));
const excluded = listFiles('excluded').flatMap((f) => readJson<Excluded[]>(join(WORK, f), []));
function exclude(entry: Excluded) {
  if (excluded.some((e) => e.url === entry.url)) return;
  excluded.push(entry);
  writeJson(join(WORK, `excluded-${entry.source.toLowerCase().replace(/\W+/g, '-')}.json`), excluded.filter((e) => e.source === entry.source));
}
const recordFile = (id: string) => join(RECORDS, `${id}.json`);
/**
 * A stage passes over the books that are done. With --redo it is the other way round: only finished books
 * are built again (from the pages already kept), which is how a change to the reading rules reaches them.
 */
const done = (id: string) => existsSync(recordFile(id)) !== args.includes('--redo');
const failures: Record<string, string> = Object.assign({}, ...listFiles('failed').map((f) => readJson<Record<string, string>>(join(WORK, f), {})));
const saveFailures = (id: string) => {
  const source = id.split('-')[0]!;
  writeJson(join(WORK, `failed-${source}.json`), Object.fromEntries(Object.entries(failures).filter(([key]) => key.startsWith(`${source}-`))));
};
const failed = (id: string, why: string) => {
  failures[id] = why;
  saveFailures(id);
  log(`  FAILED ${id}: ${why}`);
};

function folderBytes(dir: string): number {
  let total = 0;
  if (!existsSync(dir)) return 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) total += entry.isDirectory() ? folderBytes(join(dir, entry.name)) : statSync(join(dir, entry.name)).size;
  return total;
}
let written = folderBytes(CHUNKS);
const roomLeft = () => written < MAX_BYTES && Date.now() < DEADLINE;

/** The least text (characters) a book needs to be kept. */
const THIN = 25_000;
type ChapterDraft = { title: string; url: string; sections: Section[]; headings: Set<string>; terms: Set<string>; licence?: { licence: string; licenceUrl: string } };
/** Writes a finished book: one chunk file per chapter, then its record (which is what marks it done). */
function saveBook(book: Omit<Book, 'chapters'>, drafts: ChapterDraft[]) {
  if (!ALLOWED_LICENCES.some((l) => book.licence === l || book.licence.startsWith(`${l} `))) throw new Error(`Licence not allowed: ${book.licence}`);
  const dir = join(CHUNKS, book.id);
  rmSync(dir, { recursive: true, force: true });
  // A stub of a book (a few pages of outline) would only mislead whoever matches courses to it.
  if (drafts.reduce((sum, d) => sum + d.sections.reduce((n, sec) => n + sec.text.length, 0), 0) < THIN) {
    rmSync(recordFile(book.id), { force: true });
    throw new Error('too thin to be a textbook');
  }
  mkdirSync(dir, { recursive: true });
  const chapters: Chapter[] = [];
  const used = new Set<string>();
  let n = 0;
  for (const draft of drafts) {
    const sections = draft.sections.filter((s) => s.text.length >= 40);
    if (sections.reduce((sum, s) => sum + s.text.length, 0) < 300) continue;
    n++;
    let id = `${String(n).padStart(2, '0')}-${slug(draft.title.replace(/^(chapter\s+)?[\d.]+[:.\s]+(?=\S)/i, ''), 50) || 'chapter'}`;
    while (used.has(id)) id += '-b';
    used.add(id);
    const chunk: Chunk = { book: book.id, chapter: id, url: draft.url, licence: draft.licence?.licence ?? book.licence, sections };
    const body = `${JSON.stringify(chunk, null, 1)}\n`;
    writeFileSync(join(dir, `${id}.json`), body);
    written += Buffer.byteLength(body);
    chapters.push({ id, title: draft.title, url: draft.url, keywords: keywordsOf(draft.title, draft.headings, draft.terms) });
  }
  if (!chapters.length) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error('no chapter with text');
  }
  writeJson(recordFile(book.id), { ...book, chapters } satisfies Book);
  log(`  saved ${book.id}: ${chapters.length} chapters, ${drafts.reduce((sum, d) => sum + d.sections.length, 0)} sections, ${book.licence}`);
}

/** Runs `work` over the items, `width` at a time. */
async function pool<T>(items: T[], width: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (next < items.length) await work(items[next++]!);
    }),
  );
}

// ─── OpenStax ─────────────────────────────────────────────────────────────────

type OsNode = { id: string; title: string; slug?: string; toc_type?: string; toc_target_type?: string; contents?: OsNode[] };
type OsBook = { title: string; slug: string; language: string; license: { url: string; name: string }; tree: OsNode };
const OS = 'https://openstax.org';
/** Keeps the book's contents tree and licence (first page only needs them) and the page's own content. */
const osKeep = (html: string) => {
  const $ = cheerio.load(html);
  const state = /__PRELOADED_STATE__\s*=\s*(\{.*?\});?<\/script>/s.exec(html);
  let book: OsBook | null = null;
  if (state) {
    try {
      const b = (JSON.parse(state[1]!) as { content: { book: OsBook } }).content.book;
      book = { title: b.title, slug: b.slug, language: b.language, license: b.license, tree: b.tree };
    } catch {
      book = null;
    }
  }
  const licenceLinks = $('a[href*="creativecommons.org"]')
    .map((_, a) => $(a).attr('href'))
    .get();
  return JSON.stringify({ title: $('title').text(), book, licenceLinks, main: $('#main-content').html() ?? '' });
};
type OsPage = { title: string; book: OsBook | null; licenceLinks: string[]; main: string };
const osText = (html: string) => clean(cheerio.load(`<i>${html}</i>`)('i').text()).replace(/\s+/g, ' ');
/** Page kinds that are reading matter. Exercises, answer keys, references and indexes are not taken. */
const OS_READ = /^(intro|numbered-section|unnumbered-section|key-terms|glossary|key-concepts|summary|section-summary|chapter-summary)$|^$/;
/** The end-of-chapter pages worth reading: the terms with their definitions and the summary. */
const OS_END = /^(key terms|glossary|summary|chapter summary|section summary|key concepts)$/i;
const OS_SKIP_TITLE = /exercise|problem|question|review|practice|homework|answer|solution|reference|bibliograph|further (reading|research)|suggested|assessment|quiz|test prep|index|check your|case (questions|study)|chapter (wrap|test)|projects?$|activities|critical thinking|formula review|bringing it together|writing|discussion|video activit|web links|resources|what would you do|think about|key equations/i;

async function openstax() {
  const list = JSON.parse(await page(`${OS}/apps/cms/api/v2/pages/?type=books.Book&fields=title,cnx_id,license_name,license_url,book_state,book_subjects,book_categories&limit=250`, 700)) as {
    items: { title: string; book_state: string; license_name: string | null; meta: { slug: string; locale: string; html_url: string }; book_subjects?: { subject_name: string }[]; book_categories?: { subject_category: string }[] }[];
  };
  // OpenStax moved its current editions to CC BY-NC-SA; many earlier editions stay CC BY on their own pages.
  // So every English book is asked, whatever its state, and only what its own page says decides.
  const english = list.items.filter((b) => b.meta.locale === 'en' && b.book_state !== 'coming_soon' && !/-ap-|ap-courses|-ap$|courseware/.test(b.meta.slug));
  log(`openstax: ${list.items.length} listed, ${english.length} in English to check`);
  type Ready = { entry: (typeof english)[number]; id: string; book: OsBook; licence: { licence: string; licenceUrl: string } };
  const ready: Ready[] = [];
  for (const entry of english) {
    const id = `openstax-${slug(entry.meta.slug)}`;
    try {
      // The book's own reading pages: its sitemap gives one, and that page carries the contents tree and the licence.
      const map = await page(`${OS}/rex/sitemaps/${entry.meta.slug}.xml`, 700);
      const first = /<loc>([^<]+)<\/loc>/.exec(map)?.[1];
      if (!first) throw new Error('no reading pages in the sitemap');
      const start = JSON.parse(await page(first, 400, osKeep)) as OsPage;
      const book = start.book;
      if (!book) throw new Error('no contents tree on the page');
      if (book.language !== 'en') continue;
      const said = [book.license.url, ...start.licenceLinks.slice(0, 1)];
      const licence = licenceOf(book.license.url);
      // The licence in the page's data and the licence sentence printed on the page have to agree.
      if (!licence || said.some((l) => licenceOf(l)?.licence !== licence.licence)) {
        exclude({ source: 'OpenStax', title: book.title, url: `${OS}/details/books/${entry.meta.slug}`, licence: book.license.name || book.license.url });
        continue;
      }
      ready.push({ entry, id, book, licence });
    } catch (e) {
      if (!done(id)) failed(id, e instanceof Error ? e.message : String(e));
    }
  }
  // Of several openly licensed editions of one book, the latest is taken.
  const edition = (s: string) => {
    const m = /^(.*?)-(\d)e$/.exec(s);
    return { base: m ? m[1]! : s, n: m ? Number(m[2]) : 1 };
  };
  const order = (s: string) => (/econom|account|manage|business|statistic|biology|chemistry|physics|calculus|algebra|psycholog|sociolog|government|nursing|python|computer|data-science|law|financ|marketing|entrepreneur|anatomy|microbio|precalculus|math|philosophy|political|anthropolog/.test(s) ? 0 : 1);
  const books = ready
    .filter((r) => !ready.some((o) => edition(o.entry.meta.slug).base === edition(r.entry.meta.slug).base && edition(o.entry.meta.slug).n > edition(r.entry.meta.slug).n))
    .sort((a, b) => order(a.entry.meta.slug) - order(b.entry.meta.slug));
  log(`openstax: ${ready.length} say CC BY on their own page, ${books.length} after keeping the latest edition of each`);
  let count = 0;
  for (const { entry, id, book, licence } of books) {
    if (ONLY && !ONLY.includes(id) && !ONLY.includes(entry.meta.slug)) continue;
    if (done(id)) continue;
    if (!roomLeft() || count >= MAX_BOOKS) break;
    count++;
    try {
      // A chapter is a group of pages in the tree. Groups inside a chapter ("Chapter Review") belong to it;
      // a unit above the chapters is a group of its own only for the pages filed directly under it.
      type Group = { title: string; pages: OsNode[] };
      const groups: Group[] = [];
      const visit = (node: OsNode, trail: string[], chapter?: Group) => {
        const kids = node.contents ?? [];
        let here = chapter;
        if (!here && trail.length && (kids.some((k) => !k.contents) || node.toc_type === 'chapter')) {
          here = { title: trail.at(-1)!, pages: [] };
          groups.push(here);
        }
        for (const kid of kids) {
          if (!kid.contents) here?.pages.push(kid);
          else visit(kid, [...trail, osText(kid.title)], chapter || node.toc_type === 'chapter' ? here : undefined);
        }
      };
      visit(book.tree, []);
      // A book with no chapter groups (short ones) is read page by page.
      if (!groups.length) for (const leaf of book.tree.contents ?? []) if (!leaf.contents && !/preface|index|appendix/i.test(osText(leaf.title))) groups.push({ title: osText(leaf.title), pages: [leaf] });
      const drafts: ChapterDraft[] = [];
      for (const group of groups) {
        const wanted = group.pages.filter((p) => p.slug && (OS_END.test(osText(p.title)) || (OS_READ.test(p.toc_target_type ?? '') && !OS_SKIP_TITLE.test(osText(p.title).replace(/^[\d.\s]+/, '')))));
        if (!wanted.length) continue;
        const draft: ChapterDraft = { title: group.title, url: `${OS}/books/${book.slug}/pages/${wanted[0]!.slug}`, sections: [], headings: new Set(), terms: new Set() };
        for (const leaf of wanted) {
          const url = `${OS}/books/${book.slug}/pages/${leaf.slug}`;
          let got: OsPage;
          try {
            got = JSON.parse(await page(url, 400, osKeep)) as OsPage;
          } catch (e) {
            log(`  missed ${url}: ${e instanceof Error ? e.message : e}`);
            continue;
          }
          const $ = cheerio.load(got.main);
          $('.os-figure, [data-type="media"], [data-type="footnote-refs"], [data-type="footnote-number"], [role="doc-noteref"], [role="doc-footnote"], [data-type="exercise"], [data-type="injected-exercise"], section.review-questions, section.section-exercises, section.exercises, section.practice, section.homework, section.references, .os-reference-container, [data-type="cite"], .os-teacher, .visually-hidden, [hidden]').remove();
          $('[data-type="note"]').each((_, note) => {
            if (/link-to|linkup|media|video|interactive|watch|explore|resource|simulation|concept-check|check-understanding|teacher/i.test($(note).attr('class') ?? '')) $(note).remove();
          });
          $('sup').each((_, sup) => {
            if ($(sup).find('a').length) $(sup).remove();
          });
          const pageTitle = osText(leaf.title);
          draft.headings.add(pageTitle);
          draft.sections.push(...sectionsOf(pageTitle, pieces($, $('body').children(), draft.terms), draft.headings));
        }
        drafts.push(draft);
      }
      saveBook({ id, title: book.title, url: `${OS}/details/books/${entry.meta.slug}`, publisher: 'OpenStax', ...licence, subjects: subjectsOf(entry.meta.slug.replace(/-/g, ' '), book.title) }, drafts);
    } catch (e) {
      failed(id, e instanceof Error ? e.message : String(e));
    }
  }
}

// ─── LibreTexts ───────────────────────────────────────────────────────────────

type LtBook = { bookID: string; title: string; author?: string; library: string; subject?: string; location: string; program?: string; license: string; links: { online: string }; libraryTags?: string[]; rating?: number };
type LtNode = { id: string; title: string; url: string; children: LtNode[] };
type LtPage = { title: string; tags: string[]; licenceHref: string; main: string };
type Licence = { licence: string; licenceUrl: string };
const LT_COMMONS = 'https://commons.libretexts.org/api/v1/commons';
/** How many reading pages one LibreTexts site is asked for in a run (each site asks for 5 seconds between requests). */
const LT_PAGES = Number(flag('lt-pages') ?? 1400);
const LT_BOOK_MAX = Number(flag('lt-book-max') ?? 260);

const ltKeep = (html: string) => {
  const $ = cheerio.load(html);
  let tags: string[] = [];
  try {
    tags = JSON.parse($('#pageTagsHolder').text() || '[]') as string[];
  } catch {
    tags = [];
  }
  const main = $('section.mt-content-container').first();
  const licenceHref = $('.autoattribution a[href*="creativecommons.org"]').attr('href') ?? '';
  main.find('script, style, footer, .autoattribution, .autoattribution-divider, .mt-category-container, .mt-guide-content, .mt-video-widget, .licensing, .mt-toc, #mt-toc-container').remove();
  return JSON.stringify({ title: clean($('#title').text() || $('h1').first().text()), tags, licenceHref, main: main.html() ?? '' } satisfies LtPage);
};

/**
 * The licence a LibreTexts page declares in its own tags (and in the sentence under the page). Null when
 * it declares none, or anything other than CC BY, CC BY-SA or public domain.
 */
export function ltLicence(tags: string[], licenceHref: string): Licence | null {
  const tag = tags.find((t) => t.startsWith('license:'))?.slice(8);
  if (/creativecommons\.org\/licenses\/[a-z-]*(nc|nd)/.test(licenceHref)) return null;
  const version = /^(\d)(\d)$/.exec(tags.find((t) => t.startsWith('licenseversion:'))?.slice(15) ?? '');
  const number = version ? `${version[1]}.${version[2]}` : '';
  if (tag === 'ccby' || tag === 'ccbysa') {
    const code = tag === 'ccby' ? 'by' : 'by-sa';
    return { licence: `CC ${code.toUpperCase()}${number ? ` ${number}` : ''}`, licenceUrl: number ? `https://creativecommons.org/licenses/${code}/${number}/` : `https://creativecommons.org/licenses/${code}/` };
  }
  if (tag === 'publicdomain') return { licence: 'Public domain', licenceUrl: /creativecommons\.org\/publicdomain/.test(licenceHref) ? licenceHref : 'https://creativecommons.org/publicdomain/mark/1.0/' };
  if (tag === 'cc0') return { licence: 'CC0 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  return null;
}
const strictness = (l: Licence) => (/BY-SA/.test(l.licence) ? 2 : /BY/.test(l.licence) ? 1 : 0);
const stricter = (a: Licence | undefined, b: Licence) => (!a || strictness(b) > strictness(a) ? b : a);

/** Subjects wanted first from each LibreTexts site, in order; a site not listed here is not read. */
const LT_WANT: Record<string, RegExp[]> = {
  biz: [/Accounting/, /Management/, /Finance/, /^Business/, /Marketing/, /Law/],
  socialsci: [/Economics/, /Psychology/, /Sociology/, /Political/, /Education/, /Communication/, /Anthropology/, /Human Development/, /Social Work/],
  math: [/Calculus/, /Linear Algebra/, /^Algebra/, /Precalculus/, /Differential/, /Discrete/, /Applied/, /Logic/, /Analysis/],
  stats: [/Introductory/, /Applied/, /Probability/],
  chem: [/General/, /Introductory/, /Organic/, /Inorganic/, /Analytical/, /Physical/],
  phys: [/University/, /College/, /Conceptual/, /Electricity/, /Quantum/, /Thermo/, /Astronomy/],
  bio: [/Introductory and General/, /Microbiology/, /Agriculture/, /Genetics/, /Cell/, /Ecology/, /Botany/, /Biochemistry/, /Human Biology/],
  med: [/Nursing/, /Anatomy/, /Pharmacology/, /Nutrition/, /Health/, /Medicine/],
  eng: [/Computer Science/, /Data Science/, /Electrical/, /Mechanical/, /Civil/],
  human: [/Composition/, /Philosophy/, /Languages/, /History/, /Research/],
  geo: [/Soil/, /Physical/, /Geology/, /Meteorology/],
  workforce: [/Information Technology/],
};
const LT_NICHE = /lab(oratory)? manual|bibliograph|toolkit|case stud|workbook|starter kit|construction guide|accessib|annotated|handbook for|perspectives|proceedings|certification|texas|california|\bTIP \d|pharo|squeak|ontology|reengineering|crime analysis|deaf|translanguag|event-related|meaning of love|dress,|precarious|capability approach/i;
const LT_CORE = /introduct|principles|fundamentals|foundations|general|basic|elementary|college|essentials|concepts|first course|beginning|\bfor (beginners|everyone)/i;
const LT_SKIP_PAGE = /^(front|back) matter$|^index$|^glossary$|detailed licensing|^(title|info) ?page$|^table of contents$|^licensing$|\b(exercises?|homework|answer key|answers|quiz(zes)?|review questions|practice (test|problems|questions|exam)|end of chapter|bibliography|references|acknowledge?ments?|dedication|about the authors?|attributions?)\b|\((exercises|problems|answers)\)|\.E:|^E:|^cover\b|program page/i;

async function libretexts() {
  const catalog = JSON.parse(await page(`${LT_COMMONS}/catalog?limit=5000&page=1&sort=title`, 1000)) as { books: LtBook[] };
  const shelves = catalog.books.filter((b) => b.location === 'central' && b.links?.online?.includes('/Bookshelves/'));
  const openstaxCopy = (b: LtBook) => /openstax/i.test(`${b.program ?? ''} ${b.author ?? ''} ${(b.libraryTags ?? []).join(' ')}`);
  for (const b of shelves) {
    // Every NC or ND book on the shelves is written down as left out (the report quotes a few).
    if (/nc|nd/.test(b.license)) exclude({ source: 'LibreTexts', title: b.title, url: b.links.online, licence: b.license.replace(/^cc/, 'CC ').replace(/by/, 'BY-').replace(/-(nc)?(sa|nd)?$/, (_, nc, tail) => `${nc ? 'NC' : ''}${nc && tail ? '-' : ''}${(tail ?? '').toUpperCase()}`).replace(/-$/, '') });
    // LibreTexts still tags its copies of OpenStax books CC BY, but OpenStax's own pages now say CC BY-NC-SA
    // for current editions. The editions that are still CC BY are read from OpenStax itself, so no copy is taken.
    else if (/^(ccby|ccbysa|publicdomain)$/.test(b.license) && openstaxCopy(b)) exclude({ source: 'LibreTexts', title: `${b.title} (copy of an OpenStax book)`, url: b.links.online, licence: `tagged ${b.license} here; the publisher's own page decides, so the copy is not used` });
  }
  const open = shelves.filter((b) => /^(ccby|ccbysa|publicdomain)$/.test(b.license) && !openstaxCopy(b));
  log(`libretexts: ${catalog.books.length} in the catalogue, ${shelves.length} on the bookshelves, ${open.length} tagged CC BY, CC BY-SA or public domain (OpenStax copies aside)`);
  const sites = Object.keys(LT_WANT).filter((site) => !ONLY || ONLY.includes(site));
  await pool(sites, sites.length, async (site) => {
    // One book per wanted subject in turn, the core texts of each subject first.
    const score = (b: LtBook) => (LT_NICHE.test(b.title) ? -5 : 0) + (LT_CORE.test(b.title) ? 3 : 0) + (b.rating ?? 0) / 2;
    const bySubject = LT_WANT[site]!.map((want) => open.filter((b) => b.library === site && want.test(b.subject ?? '')).sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title)));
    const order: LtBook[] = [];
    for (let round = 0; round < 40; round++) for (const list of bySubject) if (list[round] && !order.includes(list[round]!)) order.push(list[round]!);
    let pagesLeft = LT_PAGES;
    let taken = 0;
    for (const entry of order) {
      const id = `libretexts-${slug(`${site} ${entry.title}`, 70)}`;
      if (done(id) || failures[id]) continue;
      if (!roomLeft() || taken >= MAX_BOOKS || pagesLeft < 20) break;
      try {
        const toc = (JSON.parse(await page(`${LT_COMMONS}/book/${entry.bookID}/toc`, 1000)) as { toc: LtNode }).toc;
        const groups: { title: string; url: string; pages: LtNode[] }[] = [];
        const wanted = (n: LtNode) => !LT_SKIP_PAGE.test(n.title.replace(/^[\d.]+:\s*/, '').trim()) && !LT_SKIP_PAGE.test(n.title.trim());
        const visit = (node: LtNode, top: boolean) => {
          const leaves = node.children.filter((k) => !k.children.length && wanted(k));
          if (top) for (const leaf of leaves) groups.push({ title: leaf.title, url: leaf.url, pages: [leaf] });
          else if (leaves.length) groups.push({ title: node.title, url: node.url, pages: leaves });
          for (const kid of node.children) if (kid.children.length && wanted(kid)) visit(kid, false);
        };
        visit(toc, true);
        // A book filed as one long list of pages has no chapters to speak of: each page is then its own chapter.
        for (const group of groups.splice(0)) {
          if (group.pages.length > 14) for (const leaf of group.pages) groups.push({ title: leaf.title, url: leaf.url, pages: [leaf] });
          else groups.push(group);
        }
        const total = groups.reduce((n, g) => n + g.pages.length, 0);
        if (total < 5) throw new Error(`only ${total} reading pages`);
        if (total > LT_BOOK_MAX || total > pagesLeft) {
          log(`  ${site}: passing over ${entry.title} (${total} pages, ${pagesLeft} left for this site)`);
          continue;
        }
        // The book's own page has to declare an allowed licence before any of it is read.
        const home = JSON.parse(await page(toc.url || entry.links.online, 1000, ltKeep)) as LtPage;
        pagesLeft--;
        const declared = ltLicence(home.tags, home.licenceHref);
        if (!declared) {
          exclude({ source: 'LibreTexts', title: entry.title, url: entry.links.online, licence: home.tags.find((t) => t.startsWith('license:')) ?? 'not declared on the book page' });
          failures[id] = 'licence';
          saveFailures(id);
          continue;
        }
        const drafts: ChapterDraft[] = [];
        let bookLicence: Licence | undefined;
        let skipped = 0;
        for (const group of groups) {
          const draft: ChapterDraft = { title: clean(group.title), url: group.url, sections: [], headings: new Set(), terms: new Set() };
          for (const leaf of group.pages) {
            pagesLeft--;
            let got: LtPage;
            try {
              got = JSON.parse(await page(leaf.url, 1000, ltKeep)) as LtPage;
            } catch (e) {
              log(`  missed ${leaf.url}: ${e instanceof Error ? e.message : e}`);
              continue;
            }
            // Each page declares its own licence; a page that is not openly licensed is not taken.
            const own = ltLicence(got.tags, got.licenceHref);
            if (!own) {
              skipped++;
              continue;
            }
            draft.licence = stricter(draft.licence, own);
            const $ = cheerio.load(got.main.replace(/\\\(\\PageIndex\{(\d+)\}\\\)/g, '$1').replace(/\\(label|tag)\{[^}]*\}|\\nonumber/g, ''));
            $('.footnotes, .mt-footnotes, a.mt-disabled, .glossarizer-tooltip, .MathJax_Preview, .box-objectives ~ .hidden, [style*="display:none"], [style*="display: none"]').remove();
            $('sup').each((_, sup) => {
              if ($(sup).find('a').length) $(sup).remove();
            });
            const pageTitle = clean(leaf.title);
            draft.headings.add(pageTitle);
            draft.sections.push(...sectionsOf(pageTitle, pieces($, $('body').children(), draft.terms), draft.headings));
          }
          if (draft.licence) {
            bookLicence = stricter(bookLicence, draft.licence);
            drafts.push(draft);
          }
        }
        if (!bookLicence || skipped > total / 2) {
          exclude({ source: 'LibreTexts', title: entry.title, url: entry.links.online, licence: `${skipped} of ${total} pages declare no open licence of their own` });
          failures[id] = 'licence';
          saveFailures(id);
          continue;
        }
        saveBook({ id, title: entry.title, url: entry.links.online, publisher: `LibreTexts${entry.author ? ` (${clean(entry.author)})` : ''}`, ...bookLicence, subjects: subjectsOf(entry.subject ?? '', entry.title) }, drafts);
        if (skipped) log(`  ${id}: ${skipped} pages left out for their own licence`);
        taken++;
      } catch (e) {
        failed(id, e instanceof Error ? e.message : String(e));
      }
    }
    log(`libretexts: ${site} finished with ${taken} books`);
  });
}

// ─── Wikibooks ────────────────────────────────────────────────────────────────

const WB = 'https://en.wikibooks.org';
/** Books chosen for subjects the other sources leave thin: computing and languages first. */
const WIKIBOOKS: [string, string[]][] = [
  ['Python_Programming', ['computer-science']],
  ['Non-Programmer\'s_Tutorial_for_Python_3', ['computer-science']],
  ['C_Programming', ['computer-science']],
  ['Java_Programming', ['computer-science']],
  ['JavaScript', ['computer-science']],
  ['C++_Programming', ['computer-science']],
  ['Data_Structures', ['computer-science']],
  ['Algorithms', ['computer-science']],
  ['Structured_Query_Language', ['computer-science']],
  ['Relational_Database_Design', ['computer-science']],
  ['Operating_System_Design', ['computer-science']],
  ['Communication_Networks', ['computer-science']],
  ['Introduction_to_Software_Engineering', ['computer-science']],
  ['Foundations_of_Computer_Science', ['computer-science']],
  ['HyperText_Markup_Language', ['computer-science']],
  ['Cascading_Style_Sheets', ['computer-science']],
  ['Guide_to_Unix', ['computer-science']],
  ['Cryptography', ['computer-science']],
  ['Digital_Circuits', ['computer-science', 'engineering']],
  ['Artificial_Intelligence', ['computer-science', 'data-science']],
  ['Introduction_to_Computer_Information_Systems', ['computer-science', 'business']],
  ['A-level_Computing/AQA', ['computer-science']],
  ['Discrete_Mathematics', ['mathematics', 'computer-science']],
  ['Linear_Algebra', ['mathematics']],
  ['Calculus', ['mathematics']],
  ['Statistics', ['statistics']],
  ['French', ['languages']],
  ['Spanish', ['languages']],
  ['German', ['languages']],
  ['Arabic', ['languages']],
  ['Portuguese', ['languages']],
  ['Japanese', ['languages']],
  ['Swahili', ['languages']],
  ['Yoruba', ['languages']],
  ['English_Grammar', ['languages', 'writing-communication']],
  ['Rhetoric_and_Composition', ['writing-communication']],
  ['Principles_of_Economics', ['economics']],
  ['Microeconomics', ['economics']],
  ['Macroeconomics', ['economics']],
  ['Accountancy', ['accounting']],
  ['Financial_Accounting', ['accounting']],
  ['Business_Strategy', ['management', 'business']],
  ['Principles_of_Management', ['management']],
  ['Introduction_to_Sociology', ['sociology']],
  ['Introduction_to_Psychology', ['psychology']],
  ['Cognitive_Psychology_and_Cognitive_Neuroscience', ['psychology']],
  ['Contemporary_Educational_Psychology', ['education', 'psychology']],
  ['Foundations_of_Education_and_Instructional_Assessment', ['education']],
  ['Human_Physiology', ['anatomy-physiology', 'nursing']],
  ['General_Biology', ['biology']],
  ['General_Chemistry', ['chemistry']],
  ['Organic_Chemistry', ['chemistry']],
  ['Physics_Study_Guide', ['physics']],
  ['Introduction_to_Philosophy', ['philosophy']],
  ['Political_Theory', ['political-science']],
  ['Introduction_to_Political_Science', ['political-science']],
  ['US_Constitutional_Law', ['law']],
  ['Canadian_Criminal_Law', ['law']],
  ['Legal_and_Regulatory_Issues_in_the_Information_Economy', ['law']],
  ['Agriculture', ['agriculture']],
  ['Horticulture', ['agriculture']],
  ['Soil_Science', ['agriculture']],
  ['Nursing_Study_Guide', ['nursing']],
  ['Research_Methods', ['study-skills']],
  ['Managing_Groups_and_Teams', ['management']],
  ['Project_Management', ['management']],
  ['Marketing', ['marketing']],
  ['Social_Psychology', ['psychology', 'sociology']],
  ['Sociological_Theory', ['sociology']],
  ['Abstract_Algebra', ['mathematics']],
  ['Trigonometry', ['mathematics']],
  ['Probability', ['statistics', 'mathematics']],
  ['Electronics', ['engineering', 'physics']],
  ['Biochemistry', ['biology', 'chemistry']],
  ['Cell_Biology', ['biology']],
  ['Anatomy_and_Physiology_of_Animals', ['biology', 'agriculture']],
  ['Ecology', ['biology']],
  ['Introduction_to_Mass_Media', ['writing-communication']],
  ['Development_Economics', ['economics']],
  ['International_Relations', ['political-science']],
  ['Public_International_Law', ['law']],
  ['Instructional_Design', ['education']],
  ['Classroom_Management_Theorists_and_Theories', ['education']],
  ['Learning_Theories', ['education', 'psychology']],
];
const WB_SKIP = /print[_ ]version|printable|all[_ ]chapters|\/index$|contributors|authors|licen[sc]e|cover$|table[_ ]of[_ ]contents|\/contents$|glossary|about|foreword|todo|external[_ ]links|links$|bibliography|references|answers|solutions|\/exercises|further[_ ]reading|template|planning|style[_ ]guide|manual[_ ]of[_ ]style|collaborat|book[_ ]search|gfdl|pdf/i;
type WbPage = { title: string; licenceLinks: string[]; main: string; links?: string[] };
const wbKeep = (html: string) => {
  const $ = cheerio.load(html);
  const main = $('#mw-content-text .mw-parser-output').first();
  // Every link of the page as it stood (contents boxes are often marked "noprint" and go with the trimming below).
  const links = $('#mw-content-text a[href^="/wiki/"]:not(.new)')
    .map((_, a) => $(a).attr('href'))
    .get();
  main.find('script, style, .mw-editsection, .navbox, .noprint, .toc, #toc, .metadata, .ambox, .thumb, .reference, .reflist, .references, .catlinks, .hatnote, .mw-empty-elt, .printfooter, .infobox, .mw-jump-link, .sistersitebox, .mbox-small, .mw-cite-backlink, .navigation-not-searchable, .mw-references-wrap, .wikitable.noprint, table.navigation, .magnify, .gallery').remove();
  return JSON.stringify({
    title: clean($('#firstHeading').text()),
    licenceLinks: $('#footer-info-copyright a[href*="creativecommons.org"], #footer a[href*="creativecommons.org"]')
      .map((_, a) => $(a).attr('href'))
      .get(),
    main: main.html() ?? '',
    links,
  } satisfies WbPage);
};

async function wikibooks() {
  let taken = 0;
  for (const [name, subjects] of WIKIBOOKS) {
    const id = `wikibooks-${slug(name)}`;
    if (ONLY && !ONLY.includes(id) && !ONLY.includes(name)) continue;
    if (done(id) || failures[id]) continue;
    if (!roomLeft() || taken >= MAX_BOOKS) break;
    try {
      const url = `${WB}/wiki/${encodeURI(name).replace(/\+/g, '%2B').replace(/'/g, '%27')}`;
      let home = JSON.parse(await page(url, 1000, wbKeep)) as WbPage;
      // A book page kept before its links were kept with it is asked for once more.
      if (!home.links) {
        rmSync(cacheFile(url), { force: true });
        home = JSON.parse(await page(url, 1000, wbKeep)) as WbPage;
      }
      // The licence in the footer of the book's own page.
      const licence = home.licenceLinks.map(licenceOf).find(Boolean);
      if (!licence || home.licenceLinks.some((l) => /creativecommons\.org\/licenses\//.test(l) && !licenceOf(l))) {
        exclude({ source: 'Wikibooks', title: name.replace(/_/g, ' '), url, licence: home.licenceLinks.join(' ') || 'not stated' });
        continue;
      }
      const prefixes = [`/wiki/${name}/`, `/wiki/${home.title.replace(/ /g, '_')}/`].map((p) => p.toLowerCase());
      const links: { href: string; title: string }[] = [];
      const collect = (raws: string[]) => {
        for (const raw of raws) {
          let href = raw.split('#')[0]!;
          let plain: string;
          try {
            plain = decodeURIComponent(href);
          } catch {
            continue;
          }
          const prefix = prefixes.find((p) => plain.toLowerCase().startsWith(p));
          if (!prefix || WB_SKIP.test(plain.slice(prefix.length - 1))) continue;
          href = `${WB}${href}`;
          if (!links.some((l) => l.href === href)) links.push({ href, title: plain.slice(prefix.length).replace(/_/g, ' ').replace(/\//g, ': ') });
        }
      };
      collect(home.links ?? []);
      // Some books keep their list of chapters on a page of its own.
      const contents = (home.links ?? []).find((l) => prefixes.some((p) => /^(contents|table_of_contents|lessons|chapters)$/i.test(decodeURI(l).toLowerCase().replace(p, ''))));
      if (links.length < 4 && contents) collect((JSON.parse(await page(`${WB}${contents}`, 1000, wbKeep)) as WbPage).links ?? []);
      if (links.length < 4) throw new Error(`only ${links.length} chapter pages linked from the book page`);
      const drafts: ChapterDraft[] = [];
      for (const link of links.slice(0, 110)) {
        let got: WbPage;
        try {
          got = JSON.parse(await page(link.href, 1000, wbKeep)) as WbPage;
        } catch (e) {
          log(`  missed ${link.href}: ${e instanceof Error ? e.message : e}`);
          continue;
        }
        const $ = cheerio.load(got.main);
        // The strip of previous and next links many books put at the top and bottom of a page.
        $('table').each((_, table) => {
          const text = $(table).text();
          if (text.length < 300 && $(table).find('a').length >= 2 && /←|→|previous|next|\bup\b|contents|index/i.test(text)) $(table).remove();
        });
        const draft: ChapterDraft = { title: link.title, url: link.href, sections: [], headings: new Set([link.title]), terms: new Set() };
        draft.sections.push(...sectionsOf(link.title, pieces($, $('body').children(), draft.terms), draft.headings));
        drafts.push(draft);
      }
      saveBook({ id, title: home.title || name.replace(/_/g, ' '), url, publisher: 'Wikibooks', ...licence, subjects }, drafts);
      taken++;
    } catch (e) {
      failed(id, e instanceof Error ? e.message : String(e));
    }
  }
}

// ─── Open Textbook Library ────────────────────────────────────────────────────

type OtlBook = { id: number; title: string; license: string; language: string; description?: string; subjects: { name: string }[]; publishers: { name: string }[]; formats: { type: string; url: string }[] };
const OTL = 'https://open.umn.edu/opentextbooks';
/** The library asks crawlers to wait two minutes between requests, so its catalogue is read a set number of pages per run. */
const OTL_PAGES = Number(flag('otl-pages') ?? 45);
const otlCatalogFile = join(WORK, 'otl-catalog.json');

/** Reads the library's catalogue (ten books a page) into the work folder, carrying on from where the last run stopped. */
async function otlList() {
  const seen = readJson<{ pages: number; total: number; books: OtlBook[] }>(otlCatalogFile, { pages: 0, total: 0, books: [] });
  for (let n = seen.pages + 1; n <= Math.min(OTL_PAGES, seen.total || OTL_PAGES) && Date.now() < DEADLINE; n++) {
    const got = JSON.parse(await page(`${OTL}/textbooks.json?page=${n}`, 1000)) as { data: OtlBook[]; links: { total_pages: number } };
    seen.total = got.links.total_pages;
    seen.pages = n;
    for (const b of got.data) if (!seen.books.some((o) => o.id === b.id)) seen.books.push({ id: b.id, title: b.title, license: b.license, language: b.language, description: b.description, subjects: b.subjects.map((s) => ({ name: s.name })), publishers: b.publishers.map((p) => ({ name: p.name })), formats: b.formats.map((f) => ({ type: f.type, url: f.url })) });
    writeJson(otlCatalogFile, seen);
    if (n % 5 === 0) log(`otl-list: ${n} of ${seen.total} catalogue pages, ${seen.books.length} books, ${seen.books.filter((b) => b.license === 'Attribution').length} marked CC BY`);
  }
  log(`otl-list: ${seen.pages} of ${seen.total} catalogue pages read, ${seen.books.length} books, ${seen.books.filter((b) => b.license === 'Attribution').length} marked CC BY`);
}

type PbPage = { title: string; licenceLinks: string[]; toc: { part: string; title: string; href: string }[]; main: string };
/** A Pressbooks page: the licence it prints, the book's contents list (on the book's first page) and the chapter text. */
const pbKeep = (html: string) => {
  const $ = cheerio.load(html);
  const toc = $('li.toc__chapter')
    .map((_, li) => {
      const a = $(li).find('.toc__title a').first();
      return { part: clean($(li).closest('li.toc__part').children('.toc__title').first().text()), title: clean(a.text()), href: a.attr('href') ?? '' };
    })
    .get()
    .filter((c) => c.href && c.title);
  const main = $('#content section[data-type="chapter"]').first();
  main.find('script, style, header, .footnotes, .footnote, .wp-caption, .media-attributions, [class*="h5p"], .glossary__tooltip, .screen-reader-text, .return-footnote').remove();
  return JSON.stringify({
    title: clean($('.entry-title').first().text() || $('h1').first().text()),
    licenceLinks: $('.license-attribution a[rel="license"], .license-attribution a[href*="creativecommons.org"]')
      .map((_, a) => $(a).attr('href'))
      .get(),
    toc,
    main: main.html() ?? '',
  } satisfies PbPage);
};
/** The subjects asked for first, so the catalogue's CC BY books on them are read before the rest. */
const OTL_FIRST = /account|econom|manage|business|financ|market|biolog|chemi|physic|math|statist|comput|psycholog|sociolog|politic|educat|nurs|agric|law|health/i;

/**
 * Open Textbook Library books the library marks CC BY ("Attribution") that are published on Pressbooks,
 * where chapters are clean web pages. The book's own page has to print a CC BY licence too.
 */
async function otl() {
  const seen = readJson<{ books: OtlBook[] }>(otlCatalogFile, { books: [] });
  for (const b of seen.books) if (/NonCommercial|NoDerivs/.test(b.license)) exclude({ source: 'Open Textbook Library', title: b.title, url: `${OTL}/textbooks/${b.id}`, licence: `CC ${b.license.replace('Attribution', 'BY').replace('NonCommercial', 'NC').replace('ShareAlike', 'SA').replace('NoDerivs', 'ND')}` });
  const elsewhere = /libretexts\.org|openstax\.org|wikibooks\.org|\.pdf($|\?)|archive\.org|github\.com|google\.com|amazon\./i;
  const books = seen.books
    .filter((b) => b.license === 'Attribution' && b.language === 'eng')
    .map((b) => ({ ...b, online: b.formats.find((f) => f.type === 'Online' && /^https:\/\//.test(f.url) && !elsewhere.test(f.url))?.url }))
    .filter((b) => b.online)
    .sort((a, b) => Number(OTL_FIRST.test(b.subjects.map((s) => s.name).join(' '))) - Number(OTL_FIRST.test(a.subjects.map((s) => s.name).join(' '))));
  log(`otl: ${seen.books.length} catalogue entries read, ${seen.books.filter((b) => b.license === 'Attribution').length} marked CC BY, ${books.length} of those with a web edition outside the other sources`);
  let taken = 0;
  for (const entry of books) {
    const id = `otl-${slug(entry.title, 60)}`;
    if (ONLY && !ONLY.includes(id)) continue;
    if (done(id) || failures[id]) continue;
    if (!roomLeft() || taken >= MAX_BOOKS) break;
    try {
      const url = entry.online!;
      // A site that says its pages may not be given to an AI system as input is left alone.
      if (aiInputRefused.has(new URL(url).origin) || ((await robotsFor(new URL(url).origin)), aiInputRefused.has(new URL(url).origin))) throw new Error('the site asks that its pages are not used as AI input');
      const home = JSON.parse(await page(url, 2000, pbKeep)) as PbPage;
      if (home.toc.length < 3) throw new Error('not a Pressbooks book (no contents list on its page)');
      const licence = home.licenceLinks.map(licenceOf).find(Boolean);
      if (!licence || !/^CC BY \d/.test(licence.licence) || home.licenceLinks.slice(0, 1).some((l) => !licenceOf(l))) {
        exclude({ source: 'Open Textbook Library', title: entry.title, url, licence: `marked CC BY in the library, but its own page says ${home.licenceLinks[0] ?? 'nothing'}` });
        failures[id] = 'licence';
        saveFailures(id);
        continue;
      }
      const drafts: ChapterDraft[] = [];
      for (const item of home.toc.slice(0, 80)) {
        if (/^(references|bibliography|glossary|index|answer|about the|acknowledg|version(ing)? history|appendix)/i.test(item.title)) continue;
        let got: PbPage;
        try {
          got = JSON.parse(await page(item.href, 2000, pbKeep)) as PbPage;
        } catch (e) {
          log(`  missed ${item.href}: ${e instanceof Error ? e.message : e}`);
          continue;
        }
        // Pressbooks lets a chapter carry its own licence; a chapter that is not CC BY is not taken.
        if (got.licenceLinks.length && !licenceOf(got.licenceLinks[0]!)) continue;
        const $ = cheerio.load(got.main);
        $('sup').each((_, sup) => {
          if ($(sup).find('a').length) $(sup).remove();
        });
        const draft: ChapterDraft = { title: item.title, url: item.href, sections: [], headings: new Set([item.title, item.part].filter(Boolean)), terms: new Set() };
        draft.sections.push(...sectionsOf(item.title, pieces($, $('body').children(), draft.terms), draft.headings));
        drafts.push(draft);
      }
      saveBook({ id, title: entry.title, url, publisher: `${entry.publishers[0]?.name ?? 'Open Textbook Library'} (via Open Textbook Library)`, ...licence, subjects: subjectsOf(entry.subjects.map((s) => s.name).join(' '), entry.title) }, drafts);
      taken++;
    } catch (e) {
      failed(id, e instanceof Error ? e.message : String(e));
    }
  }
}

// ─── Index and stats ──────────────────────────────────────────────────────────

function index() {
  const books: Book[] = [];
  for (const file of readdirSync(RECORDS).sort()) {
    const book = readJson<Book | null>(join(RECORDS, file), null);
    if (!book || !existsSync(join(CHUNKS, book.id))) continue;
    for (const chapter of book.chapters) if (!chapter.keywords.length) chapter.keywords = keywordsOf(chapter.title, [], []);
    books.push(book);
  }
  // A chunk folder with no record is a book that was cut short; it is not part of the index.
  const ids = new Set(books.map((b) => b.id));
  if (args.includes('--prune')) for (const dir of readdirSync(CHUNKS)) if (!ids.has(dir)) rmSync(join(CHUNKS, dir), { recursive: true, force: true });
  const rank = (b: Book) => ['OpenStax', 'LibreTexts', 'Wikibooks'].indexOf(b.publisher.split(' ')[0]!);
  books.sort((a, b) => (rank(a) < 0 ? 9 : rank(a)) - (rank(b) < 0 ? 9 : rank(b)) || a.id.localeCompare(b.id));
  // Written beside the index and then renamed over it, so a reader never sees half a file.
  writeFileSync(join(OUT, 'index.json.tmp'), `${JSON.stringify({ updated: TODAY, books }, null, 1)}\n`);
  renameSync(join(OUT, 'index.json.tmp'), join(OUT, 'index.json'));
  log(`index: ${books.length} books, ${books.reduce((n, b) => n + b.chapters.length, 0)} chapters`);
}

function stats() {
  const { books } = readJson<{ books: Book[] }>(join(OUT, 'index.json'), { books: [] });
  const bySubject = new Map<string, string[]>();
  let sections = 0;
  for (const book of books) {
    for (const s of book.subjects) bySubject.set(s, [...(bySubject.get(s) ?? []), `${book.title} [${book.licence}]`]);
    for (const c of book.chapters) sections += readJson<Chunk>(join(CHUNKS, book.id, `${c.id}.json`), { sections: [] } as never).sections.length;
  }
  for (const [subject, list] of [...bySubject].sort()) log(`${subject.padEnd(22)} ${list.length}: ${list.join('; ')}`);
  const licences = new Map<string, number>();
  for (const b of books) licences.set(`${b.publisher} ${b.licence}`, (licences.get(`${b.publisher} ${b.licence}`) ?? 0) + 1);
  log(Object.fromEntries(licences));
  log(`${books.length} books, ${books.reduce((n, b) => n + b.chapters.length, 0)} chapters, ${sections} sections, ${(folderBytes(OUT) / 1048576).toFixed(1)} MB; ${excluded.length} left out for their licence; ${Object.keys(failures).length} failed`);
}

const STAGE: Record<string, () => Promise<void> | void> = { openstax, libretexts, wikibooks, 'otl-list': otlList, otl, index, stats };
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  if (flag('probe')) {
    const r = await request(flag('probe')!);
    console.log(r.status, r.type, r.body.length);
    writeFileSync(join(WORK, 'probe.html'), r.body);
  } else
    for (const stage of STAGES) {
      if (!STAGE[stage]) throw new Error(`Unknown stage: ${stage}`);
      await STAGE[stage]!();
      log(`${stage}: done (${asked} pages asked for so far)`);
    }
}
