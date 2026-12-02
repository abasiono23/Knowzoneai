/**
 * Makes the Lessons with Kora: three-minute lessons that a cartoon Kora teaches live in the app (her
 * mouth is drawn by the app and follows her voice; nothing here is a rendered video). Open models on
 * Vultr Serverless Inference do the work; OpenAI is not used.
 *
 * For every topic in scripts/kora-lessons-topics.ts:
 *
 *  1. script    the writer drafts what Kora says (hook, explanation, worked example, quick check with a
 *               pause, common mistakes, recap, one tip); a different model checks the facts and the
 *               teaching and sends back a corrected script
 *  2. board     the writer lays out what appears on the board beside her, tied to the line she is saying
 *               (headings, key terms, formulas, steps, pictures); the reviewer checks it against the script
 *  3. voice     each line is spoken in Kora's voice (qwen3-tts, cloned from data/kora-lessons/voice-ref.wav),
 *               joined into one narration, and every word is timed by aligner-1; a line the aligner isn't
 *               sure it heard is spoken again
 *  4. pictures  real, credited pictures from Wikimedia Commons where one fits, else a drawn one
 *  5. build     word times become mouth shapes (src/services/kora-visemes.ts), the narration becomes a
 *               small mp3, and everything is written to apps/mobile/public/kora-lessons/<id>/
 *               (lesson.json, voice.mp3, pictures), with index.json listing the lessons
 *
 * The steps themselves live in src/services/kora-lesson.ts, which the server shares to make a lesson from a
 * student's notes (src/services/kora-video.ts); this job adds the topics, the work folder and the spending cap.
 *
 * Every step is saved in the work folder (apps/server/.kora-lessons/<id>/) as it's made, so a re-run only
 * does what's missing; delete a step's file to make it again. Every paid call goes to
 * .kora-lessons/spend.jsonl, and the job stops before the total would pass the cap.
 *
 * Run from apps/server (needs ffmpeg: on the PATH, or its path in KORA_FFMPEG):
 *
 *   npx tsx scripts/kora-lessons.ts                          # every lesson, every step
 *   npx tsx scripts/kora-lessons.ts --only phishing,passwords
 *   npx tsx scripts/kora-lessons.ts --group course            # one kind of lesson: exam, cyber, skills, future, course
 *   npx tsx scripts/kora-lessons.ts --group course --share 1/3   # one of three workers run side by side (then --steps index)
 *   npx tsx scripts/kora-lessons.ts --group course --units    # fewer, longer speech requests: quicker under a requests-a-minute limit
 *   npx tsx scripts/kora-lessons.ts --steps index             # write index.json from the lessons that are built
 *   npx tsx scripts/kora-lessons.ts --steps script,board     # stop after these steps
 *   npx tsx scripts/kora-lessons.ts --steps build            # rebuild the app files from what's saved
 *   npx tsx scripts/kora-lessons.ts --cap 38 --parallel 4 --lessons 3
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import sharp from 'sharp';

import { config } from '../src/config.js';
import {
  countWords,
  designBoard,
  findCommonsPicture,
  KORA_REVIEWER,
  KORA_WRITER,
  lessonFile,
  narrate,
  pool,
  readWav,
  tidyScript,
  voiceUnits,
  vultrCall,
  writeLessonScript,
  writeWav,
  type Aligned,
  type Board,
  type ClipStore,
  type Credit,
  type KoraRun,
  type LessonFile,
  type Narration,
  type Script,
} from '../src/services/kora-lesson.js';
import { loudness } from '../src/services/kora-visemes.js';
import { TOPICS, type Topic } from './kora-lessons-topics.js';

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);

const SERVER = resolve(import.meta.dirname, '..');
const WORK = resolve(flag('work') ?? join(SERVER, '.kora-lessons'));
const OUT = resolve(flag('out') ?? join(SERVER, '../mobile/public/kora-lessons'));
const WRITER = flag('writer') ?? KORA_WRITER;
const REVIEWER = flag('reviewer') ?? KORA_REVIEWER;
const CAP = Number(flag('cap') ?? 38);
const PARALLEL = Number(flag('parallel') ?? 4);
const LESSONS_AT_ONCE = Number(flag('lessons') ?? 3);
const ONLY = flag('only')?.split(',').filter(Boolean);
const STEPS = (flag('steps') ?? 'script,board,voice,pictures,build').split(',');
const KEY = config.VULTR_INFERENCE_API_KEY;
if (!KEY) throw new Error('not-configured: set VULTR_INFERENCE_API_KEY in apps/server/.env');
const AUTH = { Authorization: `Bearer ${KEY}` };
const scrub = (s: string) => s.split(KEY).join('[key]').slice(0, 400);
mkdirSync(WORK, { recursive: true });
mkdirSync(OUT, { recursive: true });

// ─── Money ────────────────────────────────────────────────────────────────────

const LEDGER = join(WORK, 'spend.jsonl');
let spent = existsSync(LEDGER)
  ? readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).reduce((a, l) => a + (JSON.parse(l).cost as number), 0)
  : 0;
function spend(what: string, model: string, cost: number, note = '') {
  spent += cost;
  appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), what, model, cost, note }) + '\n');
}
const ledgerTotal = () =>
  existsSync(LEDGER) ? readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).reduce((a, l) => a + cost(l), 0) : 0;
/** A ledger line's cost; a line another worker is still writing counts as nothing yet. */
function cost(line: string) {
  try {
    return JSON.parse(line).cost as number;
  } catch {
    return 0;
  }
}
let budgetChecks = 0;
/** Call before a paid request: refuses one that could take the total past the cap. Other workers spend too, so the total is read from the ledger now and then. */
function budget(next: number) {
  if (++budgetChecks % 20 === 0) spent = Math.max(spent, ledgerTotal());
  if (spent + next > CAP) throw new Error(`Budget stop: spent $${spent.toFixed(2)} of $${CAP}`);
}

/** This job, as the shared steps see it: its key and models, its cap and its ledger. */
const run: KoraRun = { key: KEY, writer: WRITER, reviewer: REVIEWER, parallel: PARALLEL, budget, spend, log: (message) => console.log(message) };

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const saveJson = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value, null, 1));

// ─── 1. The script ────────────────────────────────────────────────────────────

async function makeScript(t: Topic, dir: string): Promise<Script> {
  const file = join(dir, 'script.json');
  if (existsSync(file)) return tidyScript(readJson<Script>(file));
  const draftFile = join(dir, 'script-draft.json');
  const r = await writeLessonScript(run, t, { draft: existsSync(draftFile) ? readJson<Script>(draftFile) : undefined, onDraft: (draft) => saveJson(draftFile, draft) });
  saveJson(join(dir, 'script-review.json'), { issues: r.issues, left: r.left });
  if (r.failed) throw new Error(`${t.id}: script still has problems: ${r.left.join(' | ')}`);
  saveJson(file, r.script);
  return r.script;
}

// ─── 2. The board ─────────────────────────────────────────────────────────────

async function makeBoard(t: Topic, s: Script, dir: string): Promise<Board> {
  const file = join(dir, 'board.json');
  if (existsSync(file)) return readJson<Board>(file);
  const draftFile = join(dir, 'board-draft.json');
  const r = await designBoard(run, t, s, { draft: existsSync(draftFile) ? readJson<Board>(draftFile) : undefined, onDraft: (draft) => saveJson(draftFile, draft) });
  saveJson(join(dir, 'board-review.json'), { issues: r.issues });
  saveJson(file, r.board);
  return r.board;
}

// ─── 3. The voice ─────────────────────────────────────────────────────────────

async function makeVoice(t: Topic, s: Script, dir: string): Promise<{ narration: Narration; aligned: Aligned }> {
  const voiceDir = join(dir, 'voice');
  mkdirSync(voiceDir, { recursive: true });
  const clips: ClipStore = { read: (file) => readFileSync(join(voiceDir, file)), write: (file, wav) => writeFileSync(join(voiceDir, file), wav) };
  const texts = s.sections.flatMap((x) => x.lines);
  const scriptKey = JSON.stringify(texts);
  // What each clip says. (Lessons voiced line by line before clips.json kept the list as lines.json.)
  const keyFile = join(voiceDir, 'clips.json');
  const oldKeyFile = join(voiceDir, 'lines.json');
  const before: Record<string, string> = existsSync(keyFile)
    ? readJson<Record<string, string>>(keyFile)
    : existsSync(oldKeyFile)
      ? Object.fromEntries(readJson<string[]>(oldKeyFile).map((text, i) => [`${i}.wav`, text]))
      : {};
  // A lesson already voiced line by line stays that way; a new one is voiced in units when asked.
  const byLine = existsSync(oldKeyFile) || existsSync(join(voiceDir, '0.wav')) || Object.keys(before).some((f) => /^\d+\.wav$/.test(f));
  const units = voiceUnits(s, UNITS && !byLine);
  // A changed script changes its clips: only those that differ are spoken again.
  // (A run that was cut off leaves clips but no list: those clips are kept.)
  const known = Object.keys(before).length > 0;
  const stale = units.map((u) => (known && before[u.file] !== undefined && before[u.file] !== u.text) || !existsSync(join(voiceDir, u.file)));

  const alignFile = join(dir, 'alignment.json');
  let aligned = existsSync(alignFile) && !stale.some(Boolean) ? readJson<Aligned & { key?: string }>(alignFile) : null;
  if (aligned && aligned.key !== scriptKey) aligned = null;
  const voiced = await narrate(run, t, s, units, clips, { stale, aligned, onSpoken: () => saveJson(keyFile, Object.fromEntries(units.map((u) => [u.file, u.text]))) });
  saveJson(alignFile, { ...voiced.aligned, key: scriptKey });
  writeFileSync(join(dir, 'narration.wav'), writeWav(voiced.wav));
  saveJson(join(dir, 'narration.json'), voiced.narration);
  return { narration: voiced.narration, aligned: voiced.aligned };
}

// ─── 4. Pictures ──────────────────────────────────────────────────────────────

/** A real picture from Wikimedia Commons, kept as a small WebP. */
async function findPicture(t: Topic, want: Board['images'][number], dir: string): Promise<Credit | null> {
  const found = await findCommonsPicture(run, t, want);
  if (!found) return null;
  const file = `${want.id}.webp`;
  await sharp(found.data).flatten({ background: '#ffffff' }).resize({ width: 880, height: 620, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(join(dir, file));
  return { file, ...found.credit };
}

async function drawPicture(want: Board['images'][number], dir: string): Promise<Credit> {
  budget(0.03);
  const res = await vultrCall(run, '/images/generations', {
    method: 'POST',
    headers: { ...AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'z-image-turbo', prompt: `${want.ai} Clean modern educational illustration, flat colours, white background. Absolutely no text, no letters, no numbers, no labels.`, size: '1024x704', response_format: 'b64_json' }),
  });
  const j = (await res.json()) as { data: { b64_json?: string; url?: string }[]; usage?: { cost?: number } };
  const d = j.data[0];
  const buf = d.b64_json ? Buffer.from(d.b64_json, 'base64') : Buffer.from(await (await vultrCall(run, d.url!, {})).arrayBuffer());
  spend('image', 'z-image-turbo', j.usage?.cost ?? 0.0145, want.id);
  const file = `${want.id}.webp`;
  await sharp(buf).resize({ width: 880 }).webp({ quality: 78 }).toFile(join(dir, file));
  return { file, title: want.caption, author: 'Drawn by AI for Knowzone', licence: 'Knowzone', source: '' };
}

async function makePictures(t: Topic, board: Board, dir: string): Promise<Credit[]> {
  const picDir = join(dir, 'pictures');
  mkdirSync(picDir, { recursive: true });
  const file = join(picDir, 'credits.json');
  const credits = existsSync(file) ? readJson<Credit[]>(file) : [];
  for (const want of board.images) {
    const have = credits.find((c) => c.file === `${want.id}.webp`);
    if (have && existsSync(join(picDir, have.file))) continue;
    let credit: Credit | null = null;
    try {
      credit = await findPicture(t, want, picDir);
    } catch (e) {
      console.log(`  ${t.id}: Wikimedia search failed for ${want.id} (${e instanceof Error ? e.message.slice(0, 80) : e})`);
    }
    credit ??= await drawPicture(want, picDir);
    credits.push(credit);
    saveJson(file, credits);
  }
  return credits.filter((c) => board.images.some((w) => `${w.id}.webp` === c.file) && existsSync(join(picDir, c.file)));
}

// ─── 5. The app's files ───────────────────────────────────────────────────────

function ffmpeg() {
  const named = process.env.KORA_FFMPEG;
  if (named && existsSync(named)) return named;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    throw new Error('ffmpeg not found: put it on the PATH or set KORA_FFMPEG to its path');
  }
}

async function build(t: Topic, s: Script, board: Board, narration: Narration, aligned: Aligned, credits: Credit[], dir: string) {
  const out = join(OUT, t.id);
  mkdirSync(out, { recursive: true });
  const wav = readWav(readFileSync(join(dir, 'narration.wav')));
  const hasClip = existsSync(join(dir, 'clip.mp4'));
  if (hasClip) copyFileSync(join(dir, 'clip.mp4'), join(out, 'clip.mp4'));
  const lesson = lessonFile(t, s, board, narration, aligned, credits, loudness(wav.samples, wav.rate), hasClip);
  execFileSync(ffmpeg(), ['-y', '-loglevel', 'error', '-i', join(dir, 'narration.wav'), '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '48k', join(out, 'voice.mp3')]);
  for (const c of credits) copyFileSync(join(dir, 'pictures', c.file), join(out, c.file));
  writeFileSync(join(out, 'lesson.json'), JSON.stringify(lesson));
  return lesson;
}

/** index.json: the list the app shows, in the topics' order, for the lessons that are built. */
function writeIndex() {
  const lessons = TOPICS.filter((t) => existsSync(join(OUT, t.id, 'lesson.json'))).map((t) => {
    const l = readJson<LessonFile>(join(OUT, t.id, 'lesson.json'));
    return { id: l.id, title: l.title, subject: l.subject, label: l.label, group: t.group, ...(t.skill ? { skill: t.skill } : {}), ...(t.course ? { course: t.course } : {}), exams: l.exams, language: l.language, seconds: l.seconds };
  });
  writeFileSync(join(OUT, 'index.json'), JSON.stringify({ version: 1, lessons }));
  let bytes = 0;
  for (const d of readdirSync(OUT, { withFileTypes: true }))
    if (d.isDirectory()) for (const f of readdirSync(join(OUT, d.name))) bytes += statSync(join(OUT, d.name, f)).size;
  console.log(`index.json: ${lessons.length} lessons, ${(bytes / 1e6).toFixed(1)} MB in all`);
}

// ─── Run ──────────────────────────────────────────────────────────────────────

/** Voice two or three neighbouring lines in one request (lessons not yet voiced line by line). */
const UNITS = args.includes('--units');
const GROUP = flag('group');
// Several workers at once: --share 2/3 takes every third lesson, starting from the second. Each worker
// writes only its own lessons' folders; none of them writes index.json (run --steps index once at the end).
const [SHARE, SHARES] = (flag('share') ?? '1/1').split('/').map(Number);
const WORKER = SHARES > 1;
const topics = TOPICS.filter((t) => (!ONLY || ONLY.includes(t.id)) && (!GROUP || t.group === GROUP)).filter((_, i) => i % SHARES === SHARE - 1);
const failed: string[] = [];
await pool(STEPS.join() === 'index' ? [] : topics, LESSONS_AT_ONCE, async (t) => {
  const dir = join(WORK, t.id);
  mkdirSync(dir, { recursive: true });
  try {
    const has = (step: string) => STEPS.includes(step);
    const need = (file: string) => {
      if (!existsSync(join(dir, file))) throw new Error(`no ${file} yet: run the earlier steps`);
    };
    if (!has('script')) need('script.json');
    const script = await makeScript(t, dir);
    if (!has('board') && !has('voice') && !has('pictures') && !has('build')) return console.log(`${t.id}: script ${countWords(script.sections.flatMap((x) => x.lines))} words`);
    if (!has('board')) need('board.json');
    const board = await makeBoard(t, script, dir);
    if (!has('voice') && !has('pictures') && !has('build')) return console.log(`${t.id}: board ${board.scenes.length} scenes`);
    let voice: { narration: Narration; aligned: Aligned } | null = null;
    if (has('voice')) voice = await makeVoice(t, script, dir);
    const credits = has('pictures') ? await makePictures(t, board, dir) : existsSync(join(dir, 'pictures/credits.json')) ? readJson<Credit[]>(join(dir, 'pictures/credits.json')) : [];
    if (!has('build')) return console.log(`${t.id}: done to ${STEPS.at(-1)}`);
    if (!voice) {
      need('narration.json');
      voice = { narration: readJson<Narration>(join(dir, 'narration.json')), aligned: readJson<Aligned>(join(dir, 'alignment.json')) };
    }
    const lesson = await build(t, script, board, voice.narration, voice.aligned, credits.filter((c) => board.images.some((w) => `${w.id}.webp` === c.file)), dir);
    console.log(`${t.id}: ${lesson.words} words, ${Math.floor(lesson.seconds / 60)}:${String(lesson.seconds % 60).padStart(2, '0')}, ${lesson.scenes.length} scenes, ${lesson.credits.length} pictures · spent $${spent.toFixed(2)}`);
  } catch (e) {
    failed.push(t.id);
    console.log(`${t.id}: FAILED ${e instanceof Error ? scrub(e.message) : e}`);
  }
});
if ((STEPS.includes('build') && !WORKER) || STEPS.includes('index')) writeIndex();
console.log(`spent $${spent.toFixed(3)} of $${CAP}${failed.length ? ` · failed: ${failed.join(', ')}` : ''}`);
