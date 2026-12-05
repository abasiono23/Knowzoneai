/**
 * Picking a good installed voice for on-device text-to-speech (Kora's whiteboard and the video
 * narrator's fallback). `Speech.speak` without a `voice` identifier falls back to the system default,
 * which on iOS is the low-quality "compact" voice and sounds robotic. Here we list the device's voices
 * once and choose, for a language, an "Enhanced" (high-quality) voice where one is installed, preferring
 * the study region's accent. When none fits we return undefined and the caller speaks with no identifier
 * — the old behaviour — so nothing breaks on the web, on headless builds or where no voice is installed.
 *
 * iOS and macOS ship some Enhanced/Premium voices by default and let the user download more in Settings →
 * Accessibility → Spoken Content → Voices; when a language has only the compact voice, that is still used.
 */
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { currentRegion } from '@/lib/region';

/** The device's voices, loaded once. null until the first load resolves. */
let voices: Speech.Voice[] | null = null;
let started = false;

/**
 * Loads the installed voices and keeps them. Idempotent: safe to call on every mount. On the web the
 * list loads asynchronously, so we refresh when the browser fires `voiceschanged`.
 */
export function primeVoices(): void {
  if (started) return;
  started = true;
  const load = () => {
    Speech.getAvailableVoicesAsync()
      .then((v) => {
        if (v?.length) voices = v;
      })
      .catch(() => {
        // No speech engine here (some browsers, headless): the default voice is used.
      });
  };
  load();
  if (Platform.OS === 'web') {
    try {
      const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
      synth?.addEventListener?.('voiceschanged', load);
    } catch {
      // No Web Speech API: fall back to the default voice.
    }
  }
}

/** Lower case, hyphenated, so "en_US", "en-US" and "EN-us" compare equal. */
const norm = (lang: string) => lang.toLowerCase().replace('_', '-');

/**
 * Full locales to prefer for a language, best first. For English the exact app locale (e.g. en-NG) is
 * rarely installed, so we fall back to the study region's nearest widely-shipped English accent, then to
 * British and American English.
 */
function preferredLocales(locale: string): string[] {
  const list = [locale];
  const base = norm(locale).split('-')[0];
  if (base === 'en') {
    const byRegion: Record<string, string> = {
      NG: 'en-GB', GH: 'en-GB', SL: 'en-GB', LR: 'en-GB', GM: 'en-GB',
      KE: 'en-GB', ZA: 'en-ZA', RW: 'en-GB', TZ: 'en-GB', UG: 'en-GB', ZM: 'en-GB', ZW: 'en-GB',
      GB: 'en-GB', IE: 'en-IE', IN: 'en-IN', AU: 'en-AU', CA: 'en-CA', US: 'en-US',
    };
    const r = byRegion[safeRegion()];
    if (r) list.push(r);
    list.push('en-GB', 'en-US');
  }
  return list.map(norm);
}

function safeRegion(): string {
  try {
    return currentRegion();
  } catch {
    return '';
  }
}

const isEnhanced = (v: Speech.Voice) =>
  v.quality === Speech.VoiceQuality.Enhanced || String(v.quality).toLowerCase() === 'enhanced';

/**
 * The best installed voice's identifier for a BCP-47 locale (e.g. "en-NG", "fr-FR"), or undefined when no
 * voice matches the language or the list hasn't loaded yet. Among voices of the right language it strongly
 * prefers Enhanced quality, then a natural-sounding engine, then the region's accent.
 */
export function pickVoice(locale: string): string | undefined {
  if (!voices?.length) return undefined;
  const prefs = preferredLocales(locale);
  const base = prefs[0]!.split('-')[0];
  let best: Speech.Voice | undefined;
  let bestScore = -1;
  for (const v of voices) {
    if (!v.identifier || !v.language) continue;
    const vl = norm(v.language);
    if (vl.split('-')[0] !== base) continue; // a different language entirely
    let score = 0;
    // Closeness to the preferred accent (exact app locale > region accent > other English).
    const idx = prefs.indexOf(vl);
    if (idx !== -1) score += (prefs.length - idx) * 2;
    // Quality matters most for the "robotic" complaint.
    if (isEnhanced(v)) score += 20;
    // Lean towards natural engines and away from the low-quality or novelty ones by their identifier.
    const id = `${v.identifier} ${v.name}`.toLowerCase();
    if (/premium|enhanced|neural|siri/.test(id)) score += 10;
    if (/compact/.test(id)) score -= 10;
    if (/eloquence|novelty|whisper|organ|cellos|bells|zarvox|trinoids/.test(id)) score -= 40;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best?.identifier;
}
