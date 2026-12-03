/**
 * A student's video, made as a Lesson with Kora: the same steps as Knowzone's own lessons
 * (services/kora-lesson.ts), from the student's notes, in the background of a request.
 *
 * The lesson is kept like a video's other files: its narration (an MP3), its pictures and lesson.json
 * are rows of VideoFile, served by token from /videos/files/<token>. lesson.json names its narration and
 * pictures by those addresses, so the app's Kora player needs nothing else.
 */
import { randomBytes } from 'node:crypto';

import { Mp3Encoder } from '@breezystack/lamejs';

import { config } from '../config.js';
import { prisma } from '../db.js';
import { AppError } from '../lib/errors.js';
import { logUsage } from './ai.js';
import {
  designBoard,
  ENGLISH,
  findCommonsPicture,
  KORA_REVIEWER,
  KORA_VOICE_MODEL,
  KORA_WRITER,
  lessonFile,
  narrate,
  voiceUnits,
  writeLessonScript,
  type ClipStore,
  type Credit,
  type KoraRun,
  type LessonFile,
  type LessonLanguage,
  type LessonSpec,
  type SectionId,
  type Wav,
} from './kora-lesson.js';
import { loudness } from './kora-visemes.js';
import { LANGUAGES, type LanguageId } from './personalization.js';
import type { LengthId, Scene, SceneKind } from './video-ai.js';
import { vultrLogModel } from './vultr.js';

export const koraVideosOn = () => !!config.VULTR_INFERENCE_API_KEY;

/** The video was deleted (or ended some other way) while it was being made: the job stops, and there is nothing to refund. */
export class VideoCancelled extends Error {
  constructor() {
    super('The video was deleted while it was being made');
  }
}

/** The most one lesson may spend at Vultr before it is stopped (a five-minute one costs about a quarter of this). */
const CAP_USD = 0.75;
/** As much of the student's notes as the writer and the reviewer read. */
const MAX_NOTES = 20_000;

/**
 * The languages Kora's cloned voice speaks well enough to teach in, from a test of every app language
 * (each spoken, then written down again by a speech recogniser and compared; 30 November 2026): English,
 * French, Spanish and Portuguese come back word for word, and Nigerian Pidgin, said as English, does too.
 * The speech model has no Swahili, Hausa, Yoruba, Igbo or Arabic, and reads them wrongly; in those
 * languages Kora speaks English and the board is written in the student's language.
 */
const SPOKEN: Partial<Record<LanguageId, LessonLanguage>> = {
  en: ENGLISH,
  pcm: { id: 'pcm', name: 'Nigerian Pidgin (natural Naijá, as Nigerians really speak it, not broken English)', tts: 'English', pauseLine: 'Pause here make you try am. I go wait.' },
  fr: { id: 'fr', name: 'French', tts: 'French', pauseLine: "Fais une pause ici et essaie. Je t'attends." },
  es: { id: 'es', name: 'Spanish', tts: 'Spanish', pauseLine: 'Haz una pausa aquí e inténtalo. Te espero.' },
  pt: { id: 'pt', name: 'Portuguese', tts: 'Portuguese', pauseLine: 'Faz uma pausa aqui e tenta. Eu espero.' },
};

/** What Kora speaks and what the board is written in, for a student whose app is in `language`. */
export function lessonLanguages(language: LanguageId): Pick<LessonSpec, 'speech' | 'board'> {
  const speech = SPOKEN[language];
  return speech ? { speech } : { speech: ENGLISH, board: { id: language, name: LANGUAGES[language] } };
}

// Speech requests from every lesson being made share the service's requests-a-minute limit.
const SPEECH_AT_ONCE = 12;
let speaking = 0;
const waiting: (() => void)[] = [];
async function speechGate<T>(work: () => Promise<T>): Promise<T> {
  if (speaking >= SPEECH_AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else speaking++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else speaking--;
  }
}

const tick = () => new Promise<void>((r) => setImmediate(r));

/** The narration as a small MP3 (mono, 48 kbps), encoded here: a server has no ffmpeg to call. */
export async function encodeMp3({ rate, samples }: Wav): Promise<Buffer> {
  const encoder = new Mp3Encoder(1, rate, 48);
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767)));
  const parts: Uint8Array[] = [];
  const BLOCK = 1152 * 40;
  for (let i = 0; i < pcm.length; i += BLOCK) {
    const out = encoder.encodeBuffer(pcm.subarray(i, i + BLOCK));
    if (out.length) parts.push(Uint8Array.from(out));
    // Minutes of sound take a second or two: other requests are answered in between.
    if ((i / BLOCK) % 8 === 7) await tick();
  }
  const end = encoder.flush();
  if (end.length) parts.push(Uint8Array.from(end));
  return Buffer.concat(parts);
}

const KIND: Record<SectionId, SceneKind> = { hook: 'title', explain: 'concept', explain2: 'concept', example: 'example', check: 'concept', answer: 'concept', mistakes: 'concept', recap: 'recap' };
const EMOJI: Record<SectionId, string> = { hook: '👋', explain: '💡', explain2: '🔎', example: '✏️', check: '❓', answer: '✅', mistakes: '⚠️', recap: '⭐' };

/**
 * The lesson as the video library knows a video: one scene for each section, with what Kora says in it.
 * The Kora player doesn't use these; the library's thumbnail, length, transcript and moments do.
 */
export function scenesOfLesson(lesson: LessonFile): Scene[] {
  return lesson.sections.map((sec, i) => ({
    id: `k${i}`,
    kind: KIND[sec.id],
    heading: sec.title,
    ...(sec.id === 'check' ? { body: lesson.check.question } : sec.id === 'answer' ? { body: lesson.check.answer } : {}),
    emoji: EMOJI[sec.id],
    caption: lesson.lines.filter((l) => l.s === i).map((l) => l.text).join(' '),
    seconds: +(sec.end - sec.start).toFixed(1),
  }));
}

const newToken = () => randomBytes(24).toString('base64url');
export const videoFileUrl = (token: string) => `/videos/files/${token}`;

export type KoraVideoInput = {
  videoId: string;
  userId: string;
  /** The student's title for the video. */
  title: string;
  /** The student's notes (typed, or read from their upload, study pack or textbook), or just a topic. */
  text?: string;
  topic?: string;
  length: LengthId;
  language: LanguageId;
  /** The subjects a lesson can be filed under. */
  subjects: string[];
  /**
   * Told as each step starts: 0 script, 1 board, 2 voice, 3 pictures and timing, 4 building. It throws
   * VideoCancelled when the video is no longer being made, which stops the lesson before the step's cost.
   */
  onStage: (stage: number) => Promise<unknown>;
  /**
   * For a video that opens with a moving clip: makes it (or finds the one it has), given what its picture
   * would show, and answers its address, or null. Asked for while the voice is made; the clip is silent
   * and plays on the board through the lesson's opening.
   */
  clip?: (picture?: string) => Promise<string | null>;
};

export type KoraVideoResult = {
  /** lesson.json's address. */
  lesson: string;
  /** Every file this making stored: the video's other files are old and can go. */
  tokens: string[];
  scenes: Scene[];
  subject: string;
  level: string;
  description: string;
  seconds: number;
  costUsd: number;
};

/**
 * Makes the lesson and stores its files. Throws AppError 503 'not-configured' on a server without the
 * Vultr key; any other failure is the caller's to turn into a failed video with its credits returned.
 */
export async function makeKoraVideo(input: KoraVideoInput): Promise<KoraVideoResult> {
  // Deleting the video is how making it is cancelled. Every paid call first looks at `gone` (run.budget
  // below), which is kept fresh here: asked of the database every second while the lesson is made, and
  // again after every paid call. Each step and the moving clip ask the database themselves (onStage, clip).
  const watch = { gone: false };
  const look = () =>
    prisma.video
      .findFirst({ where: { id: input.videoId, status: 'generating' }, select: { id: true } })
      .then((v) => {
        if (!v) watch.gone = true;
      })
      .catch(() => {});
  const timer = setInterval(look, 1000);
  timer.unref();
  try {
    return await makeLesson(input, watch, look);
  } finally {
    clearInterval(timer);
  }
}

async function makeLesson(input: KoraVideoInput, watch: { gone: boolean }, look: () => Promise<void>): Promise<KoraVideoResult> {
  const key = config.VULTR_INFERENCE_API_KEY;
  if (!key) throw new AppError(503, 'Lessons with Kora aren’t set up on this server yet', 'not-configured');
  const { videoId, userId } = input;

  let spent = 0;
  let stage = 0;
  let lastBeat = Date.now();
  let speechSeconds = 0;
  const setStage = async (n: number) => {
    stage = n;
    lastBeat = Date.now();
    await input.onStage(n);
  };
  const run: KoraRun = {
    key,
    writer: KORA_WRITER,
    reviewer: KORA_REVIEWER,
    // The voice is made about as fast as it is spoken, a request at a time: eight at once keeps a lesson to minutes.
    parallel: 8,
    tries: 4,
    timeoutMs: 240_000,
    lenientAlign: true,
    gate: speechGate,
    budget(next) {
      // Checked before every paid call: a deleted video costs nothing more.
      if (watch.gone) throw new VideoCancelled();
      if (spent + next > CAP_USD) throw new Error(`Lesson stopped at its spending cap ($${spent.toFixed(2)})`);
    },
    spend(what, model, cost, note, tokens) {
      spent += cost;
      if (what === 'speech') speechSeconds += Number.parseFloat(note) || 0;
      if (tokens) logUsage(userId, 'kora_video', vultrLogModel(model), { input_tokens: tokens.inputTokens, output_tokens: tokens.outputTokens }).catch(() => {});
      // A long step still shows the video is being made (a video untouched for a while counts as interrupted).
      if (Date.now() - lastBeat > 20_000) {
        lastBeat = Date.now();
        prisma.video
          .updateMany({ where: { id: videoId, status: 'generating' }, data: { stage } })
          .then((r) => {
            if (!r.count) watch.gone = true;
          })
          .catch(() => {});
      } else void look();
    },
    log: (message) => console.log(`Kora video ${videoId}:${message}`),
  };

  const notes = input.text?.trim().slice(0, MAX_NOTES);
  const spec: LessonSpec = {
    id: videoId,
    title: input.title,
    subject: 'General',
    label: 'General',
    group: 'notes',
    exams: [],
    spelling: 'UK',
    pictures: true,
    length: input.length,
    subjects: input.subjects,
    ...lessonLanguages(input.language),
    ...(notes
      ? { material: notes, brief: input.title }
      : {
          brief: `The topic the student asked for: "${input.topic ?? input.title}". Teach it from accurate, standard textbook knowledge, at the level of a student meeting it properly for the first time (the secondary-school or first-year syllabus where it fits). Cover the core idea, its key terms and one worked example. Never make up a fact, a figure or a formula.`,
        }),
  };

  // How long each step took, for the server's log.
  const took: string[] = [];
  let mark = Date.now();
  const lap = (what: string) => {
    took.push(`${what} ${((Date.now() - mark) / 1000).toFixed(0)}s`);
    mark = Date.now();
  };

  // 1. The script, checked against the notes.
  await setStage(0);
  const written = await writeLessonScript(run, spec);
  if (written.failed) throw new Error(`The script still has problems: ${written.left.join(' | ')}`);
  const script = written.script;
  const subject = input.subjects.find((s) => s.toLowerCase() === script.subject?.trim().toLowerCase()) ?? 'General';
  spec.title = script.title;
  spec.subject = subject;
  spec.label = subject;
  lap('script');

  // 2. The board.
  await setStage(1);
  const { board } = await designBoard(run, spec, script);
  lap('board');

  // 3. The voice, while the pictures are looked for (a picture that can't be had is left out).
  await setStage(2);
  const pictures = Promise.all(
    board.images.map(async (want) => {
      try {
        const found = await findCommonsPicture(run, spec, want);
        return found ? { want, ...found } : null;
      } catch (e) {
        run.log(` no picture for ${want.id} (${e instanceof Error ? e.message.slice(0, 80) : e})`);
        return null;
      }
    }),
  );
  const clip = input.clip?.(board.images[0]?.ai).catch(() => null) ?? Promise.resolve(null);
  const wavs = new Map<string, Buffer>();
  const clips: ClipStore = { read: (file) => wavs.get(file)!, write: (file, wav) => void wavs.set(file, wav) };
  // Two or three lines a request: fewer requests, so the voice is ready sooner.
  const voiced = await narrate(run, spec, script, voiceUnits(script, true), clips);
  wavs.clear();
  took.push(`speaking ${(voiced.took.speakingMs / 1000).toFixed(0)}s`, `timing ${(voiced.took.aligningMs / 1000).toFixed(0)}s`);
  mark = Date.now();

  await setStage(3);
  const found = (await pictures).filter((p) => p !== null);
  const clipUrl = await clip;
  lap('pictures');

  // 4. The files.
  await setStage(4);
  const tokens: string[] = [];
  const store = async (kind: string, mimeType: string, data: Uint8Array) => {
    const token = newToken();
    await prisma.videoFile.create({ data: { videoId, token, kind, mimeType, data: new Uint8Array(data) } });
    tokens.push(token);
    return videoFileUrl(token);
  };
  const credits: Credit[] = [];
  for (const p of found) credits.push({ file: `${p.want.id}.picture`, ...p.credit });
  const lesson = lessonFile(spec, script, board, voiced.narration, voiced.aligned, credits, loudness(voiced.wav.samples, voiced.wav.rate), false);
  const address = new Map<string, string>();
  for (const p of found) address.set(`${p.want.id}.picture`, await store('image', p.mimeType, p.data));
  for (const scene of lesson.scenes) for (const item of scene.items) if (item.src) item.src = address.get(item.src) ?? item.src;
  // The board shows one picture or clip at a time: the clip takes the opening's.
  if (clipUrl && lesson.scenes[0]) {
    const first = lesson.scenes[0];
    first.items = [{ at: first.at, kind: 'clip', text: '', src: clipUrl }, ...first.items.filter((it) => it.kind !== 'image')];
  }
  lesson.audio = await store('audio', 'audio/mpeg', await encodeMp3(voiced.wav));
  const lessonUrl = await store('lesson', 'application/json', Buffer.from(JSON.stringify(lesson)));
  logUsage(userId, 'kora_video_voice', vultrLogModel(KORA_VOICE_MODEL)).catch(() => {});
  lap('files');
  run.log(` ${lesson.words} words, ${lesson.seconds}s, ${lesson.scenes.length} scenes, ${found.length} pictures, ${Math.round(speechSeconds)}s of speech, $${spent.toFixed(3)} (${took.join(', ')})`);

  return {
    lesson: lessonUrl,
    tokens,
    scenes: scenesOfLesson(lesson),
    subject,
    level: script.level ?? 'Your level',
    description: script.summary ?? '',
    seconds: lesson.seconds,
    costUsd: spent,
  };
}
