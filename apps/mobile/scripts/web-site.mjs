// Runs after `expo export --platform web` (see vercel.json). Puts the public website around the web app:
// the homepage, features, pricing, about, blog and FAQ pages (from apps/webapp) at clean addresses, and
// moves the app's own page to app.html, which vercel.json serves for every other address.
//
//   /             the homepage (signed-in visitors go straight to /home)
//   /features …   the other site pages
//   /practice-questions, /study-notes, /textbooks, /course-guides
//                 the study pages made from Knowzone's data, for search engines (scripts/seo/build.mjs)
//   /login, /sign-up, /home, /tutor …   the app
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ANALYTICS } from './analytics-loader.mjs';
import { blockedInlineScripts, deployedPolicy, framedHosts, readerHosts } from './csp.mjs';
import { BOOT_SCRIPT, SIGNED_IN } from './inline-scripts.mjs';
import { studyPages } from './seo/build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SITE = resolve(here, '../../webapp');
// KZ_DIST: another folder than dist, for checking a build without touching the one that is deployed.
const DIST = resolve(process.env.KZ_DIST ?? join(here, '../dist'));
if (!existsSync(join(DIST, 'index.html'))) throw new Error('Run expo export --platform web first');
if (existsSync(join(DIST, 'app.html'))) throw new Error('dist already has the site; export again first');

// iPhones before iOS 16.4 can't parse a regex lookbehind ("(?<=…)" or "(?<!…)"): one anywhere in the
// app's code stops the whole web app loading on them. Use src/lib/sentences.ts or rewrite the pattern.
const JS = join(DIST, '_expo', 'static', 'js', 'web');
for (const f of readdirSync(JS).filter((n) => n.endsWith('.js'))) {
  const hit = /\/\(\?<[=!]/.exec(readFileSync(join(JS, f), 'utf8'));
  if (hit) throw new Error(`${f} has a regex lookbehind, which breaks the web app on older iPhones`);
}

// The app's page becomes app.html, so the homepage can be index.html. It gets a loading screen that
// shows at once, in the student's language: the app is a large download, and on a phone on mobile data
// the page would otherwise stay blank white until it arrives. The app removes it once it's ready.
const BOOT = `<div id="kz-boot" role="status" style="position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:linear-gradient(160deg,#160a4d,#2a1290 55%,#5a2fe0);font:600 16px/1.4 Manrope,system-ui,sans-serif;color:#e9e3ff;transition:opacity .35s">
<img src="/site/assets/logo.png" alt="" width="84" height="84" style="border-radius:22px;box-shadow:0 20px 50px -14px rgba(0,0,0,.6)">
<div style="width:36px;height:36px;border-radius:50%;border:3px solid rgba(255,255,255,.22);border-top-color:#fff;animation:kzspin .9s linear infinite"></div>
<div id="kz-boot-text">Loading Knowzone…</div>
<style>@keyframes kzspin{to{transform:rotate(360deg)}}</style>
${BOOT_SCRIPT}
</div>`;
const app = readFileSync(join(DIST, 'index.html'), 'utf8');
if (!app.includes('<div id="root"></div>'))
  throw new Error('The app page has changed: put the loading screen in by hand');
writeFileSync(join(DIST, 'app.html'), app.replace('<div id="root"></div>', `${BOOT}<div id="root"></div>`));
rmSync(join(DIST, 'index.html'));

// The site's own files live under /site/, apart from the app's /assets/.
mkdirSync(join(DIST, 'site'), { recursive: true });
for (const f of ['site.css', 'site.js', 'config.js']) copyFileSync(join(SITE, f), join(DIST, 'site', f));
cpSync(join(SITE, 'assets'), join(DIST, 'site', 'assets'), { recursive: true });

/** Links and file paths for the deployed site: clean addresses, and the real app's sign-in. */
function relink(text) {
  return text
    .replace(/(["'`(])assets\//g, '$1/site/assets/')
    .replace(/(["'])(site\.css|site\.js|config\.js)\1/g, '$1/site/$2$1')
    .replace(/signup\.html\?mode=login/g, '/login')
    .replace(/signup\.html/g, '/sign-up')
    .replace(/dashboard\.html/g, '/home')
    .replace(/(["'`])index\.html/g, '$1/')
    .replace(/\$\{id\}\.html/g, '/${id}')
    .replace(/(["'`])([a-z0-9-]+)\.html/g, '$1/$2');
}

// ─── Search engines and visit counts ──────────────────────────────────────────

const ORIGIN = 'https://app.knowzoneai.com';
// Visit counts follow the app's page changes too, and only start once the visitor has agreed (ANALYTICS, from analytics-loader.mjs).
const address = (page) => (page === 'index.html' ? '/' : `/${page.replace(/\.html$/, '')}`);

const pages = readdirSync(SITE).filter((f) => f.endsWith('.html') && !['dashboard.html', 'signup.html'].includes(f));
// post.html shows whichever blog post its address names, so it has no single address to give search engines.
const listed = pages.filter((p) => p !== 'post.html');
for (const page of pages) {
  let html = relink(readFileSync(join(SITE, page), 'utf8'));
  if (page === 'index.html') html = html.replace('</head>', `${SIGNED_IN}</head>`);
  const canonical = listed.includes(page) && !html.includes('rel="canonical"') ? `<link rel="canonical" href="${ORIGIN}${address(page)}">` : '';
  html = html.replace('</head>', `${canonical}${ANALYTICS}</head>`);
  writeFileSync(join(DIST, page), html);
}
writeFileSync(join(DIST, 'app.html'), readFileSync(join(DIST, 'app.html'), 'utf8').replace('</head>', `${ANALYTICS}</head>`));

writeFileSync(join(DIST, 'site', 'site.js'), relink(readFileSync(join(DIST, 'site', 'site.js'), 'utf8')));

// The study pages: practice questions, study notes, textbooks and course guides, as plain pages with the
// site's bar and footer. They take the bar from site/site.js, so that file is relinked first.
const study = studyPages({ dist: DIST, analytics: ANALYTICS });

// The site pages and the study pages are for search engines; the app's own pages (sign-in, home, tutor …)
// are for signed-in students.
const today = new Date().toISOString().slice(0, 10);
const urls = [
  ...listed.map((p) => ({ path: address(p), lastmod: today })),
  // A study page carries its data's date where the data has one, never today's: that would claim a change at every deploy.
  ...study,
];
if (urls.length > 45000) throw new Error('sitemap.xml is close to its limit of 50,000 addresses: write a sitemap index with several files');
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${ORIGIN}${u.path}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`,
);
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
console.log(`site: ${pages.length} pages around the app (${pages.join(', ')}), and ${study.length} study pages`);

// ─── The Content-Security-Policy still fits the pages ─────────────────────────

// The policy (vercel.json) runs an inline script only if its hash is listed. A page with one that isn't
// would lose its loading text, its sign-in shortcut or its visit counts without anyone noticing: stop here instead.
const policy = deployedPolicy();
if (!policy) throw new Error('vercel.json has no Content-Security-Policy. Run `npm run csp`.');
// Every site page, the app's page, and a spread of the study pages (they are all made by the same code).
const step = Math.max(1, Math.floor(study.length / 60));
const sample = ['app.html', ...pages, ...study.filter((_, i) => i % step === 0).map((u) => join(u.path.replace(/^\//, ''), 'index.html'))].filter((p) =>
  existsSync(join(DIST, p)),
);
for (const page of sample) {
  const blocked = blockedInlineScripts(readFileSync(join(DIST, page), 'utf8'), policy);
  if (blocked.length)
    throw new Error(`${page} has an inline script the Content-Security-Policy would block (${blocked[0]}…). List it in scripts/inline-scripts.mjs and run \`npm run csp\`.`);
}
// Books read on a site the policy doesn't allow in a frame won't open in the web reader: say so, loudly.
const unframed = readerHosts().filter((h) => !framedHosts(policy).includes(h));
if (unframed.length) console.warn(`csp: ${unframed.length} book site(s) are missing from vercel.json (${unframed.slice(0, 5).join(', ')}). Run \`npm run csp\` and deploy again.`);
console.log(`csp: checked ${sample.length} pages`);
