// The web app's Content-Security-Policy: what its pages may load, and from where. The policy is a header
// in vercel.json, and this script writes it, from the two things that change:
//
//   - the sites free books are read on (the book reader shows them in a frame): every `readUrl` host in the
//     server's book lists (apps/server/data/books);
//   - the small scripts written into the pages (scripts/inline-scripts.mjs), allowed by their hashes.
//
//   npm run csp            writes the policy into vercel.json
//   npm run csp -- --check says whether vercel.json is up to date (exit code 1 if it isn't)
//
// Run it after adding books from a new site, or changing an inline script. apps/server's tests fail when a
// book site is missing, and the web build (scripts/web-site.mjs) stops when an inline script's hash is.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { INLINE_SCRIPTS } from './inline-scripts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const VERCEL = resolve(here, '../vercel.json');
const BOOKS = resolve(here, '../../server/data/books');

/** The API, and the Supabase project that signs people in (and pushes live updates over a web socket). */
export const API = 'https://knowzone-api.onrender.com';
export const SUPABASE = 'eqywwpiopweafabfymac.supabase.co';

/** `'sha256-…'` for an inline `<script>…</script>`: the hash of exactly what is between the tags. */
export function scriptHash(tag) {
  const body = /^<script[^>]*>([\s\S]*)<\/script>$/.exec(tag)?.[1];
  if (body === undefined) throw new Error(`Not an inline script: ${tag.slice(0, 60)}`);
  return `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
}

/** Every site a book in the server's lists is read on (https only), sorted. */
export function readerHosts(dir = BOOKS) {
  const hosts = new Set();
  if (!existsSync(dir)) return [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const { books = [] } = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const b of books) {
      try {
        const u = new URL(b.readUrl);
        if (u.protocol === 'https:') hosts.add(u.hostname.toLowerCase());
      } catch {
        // No online reader.
      }
    }
  }
  return [...hosts].sort();
}

export function contentSecurityPolicy({ hosts = readerHosts(), scripts = INLINE_SCRIPTS } = {}) {
  const directives = {
    // Anything not named below comes from the app's own address only.
    'default-src': ["'self'"],
    // The app's own code, and the inline scripts in the pages by hash. No 'unsafe-inline', no eval.
    'script-src': ["'self'", ...scripts.map(scriptHash)],
    // react-native-web writes its styles into the page as it runs; the site pages use Google Fonts' stylesheet.
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
    // Pictures come from many places (book covers, Wikimedia, YouTube thumbnails, the API): any https address.
    'img-src': ["'self'", 'https:', 'data:', 'blob:'],
    // Narration, videos and clips: the app's own files and the API's.
    'media-src': ["'self'", API, 'blob:'],
    // The API and Supabase (https, and wss for live updates). blob: and data: are files picked on this device,
    // read before they are uploaded.
    'connect-src': ["'self'", API, `https://${SUPABASE}`, `wss://${SUPABASE}`, 'blob:', 'data:'],
    // YouTube lessons, and the sites free books are read on. Nothing else can be shown in a frame.
    'frame-src': ['https://www.youtube.com', 'https://www.youtube-nocookie.com', ...hosts.map((h) => `https://${h}`)],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    // Paying (Flutterwave) and signing in with Google or Apple leave the page by a link, not a form.
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** The policy vercel.json has now, or null. */
export function deployedPolicy(file = VERCEL) {
  const config = JSON.parse(readFileSync(file, 'utf8'));
  for (const rule of config.headers ?? [])
    for (const h of rule.headers ?? []) if (h.key === 'Content-Security-Policy') return h.value;
  return null;
}

/** Hosts a policy lets be framed. */
export const framedHosts = (policy) =>
  (/(?:^|;\s*)frame-src ([^;]*)/.exec(policy ?? '')?.[1] ?? '')
    .split(/\s+/)
    .filter((s) => s.startsWith('https://'))
    .map((s) => s.slice(8));

/** Inline scripts in a page that the policy wouldn't run (their hash isn't in it). */
export function blockedInlineScripts(html, policy) {
  const blocked = [];
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>[\s\S]*?<\/script>/g)) {
    if (/type=["']application\/(ld\+)?json["']/.test(m[1])) continue;
    if (!(policy ?? '').includes(scriptHash(m[0]))) blocked.push(m[0].slice(0, 80));
  }
  return blocked;
}

function write() {
  const config = JSON.parse(readFileSync(VERCEL, 'utf8'));
  const all = config.headers.find((r) => r.source === '/(.*)');
  if (!all) throw new Error('vercel.json has no headers for "/(.*)"');
  const value = contentSecurityPolicy();
  const at = all.headers.findIndex((h) => h.key === 'Content-Security-Policy');
  if (at >= 0) all.headers[at].value = value;
  else all.headers.push({ key: 'Content-Security-Policy', value });
  writeFileSync(VERCEL, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`csp: written to vercel.json (${readerHosts().length} book sites, ${INLINE_SCRIPTS.length} inline scripts, ${value.length} characters)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    if (deployedPolicy() !== contentSecurityPolicy()) {
      console.error('csp: vercel.json is out of date. Run `npm run csp` in apps/mobile.');
      process.exit(1);
    }
    console.log('csp: vercel.json is up to date');
  } else write();
}
