/**
 * The small scripts written straight into the web pages (rather than loaded from a file), because they
 * must run before anything else arrives. The site's Content-Security-Policy (vercel.json) allows inline
 * scripts only by their hash, so each one is listed here, where scripts/csp.mjs can hash it: change one,
 * then run `npm run csp` to put the new hash in vercel.json (the build stops if you forget).
 */
import { ANALYTICS } from './analytics-loader.mjs';

/** "Loading Knowzone…" on the app's loading screen, in the student's language. */
export const LOADING = {
  en: 'Loading Knowzone…',
  pcm: 'Knowzone dey load…',
  yo: 'Knowzone ń ṣí…',
  ig: 'Knowzone na-ebudata…',
  ha: 'Ana buɗe Knowzone…',
  fr: 'Chargement de Knowzone…',
  ar: 'جارٍ تحميل Knowzone…',
  sw: 'Knowzone inapakia…',
  pt: 'A carregar o Knowzone…',
  es: 'Cargando Knowzone…',
};

/** Puts the loading text in the student's language (app.html). */
export const BOOT_SCRIPT = `<script>try{var l=(localStorage.getItem('knowzone.language')||navigator.language||'en').split('-')[0],t=${JSON.stringify(LOADING)};document.getElementById('kz-boot-text').textContent=t[l]||t.en;if(l==='ar')document.getElementById('kz-boot').dir='rtl'}catch(e){}</script>`;

/** Visitors who are already signed in skip the homepage, as in a chat app (index.html). */
export const SIGNED_IN = `<script>try{for(var k in localStorage)if(/^sb-.*-auth-token$/.test(k)&&localStorage.getItem(k)){location.replace('/home');break}}catch(e){}</script>`;

/** Every inline script the pages carry. `<script type="application/ld+json">` is data, not a script, and needs no hash. */
export const INLINE_SCRIPTS = [BOOT_SCRIPT, SIGNED_IN, ANALYTICS];
