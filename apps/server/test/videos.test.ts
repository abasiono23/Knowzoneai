import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import type { LessonFile } from '../src/services/kora-lesson.js';
import type { Scene, VideoSettings } from '../src/services/video-ai.js';
import { http, signIn } from './helpers.js';

/**
 * New videos are Lessons with Kora, made by open models on Vultr. Vultr is replaced with a fake that
 * answers each kind of request at once (the writer, the reviewer, the voice, the aligner) and keeps what
 * it was asked; Wikimedia Commons finds nothing. Everything else is real: the lesson's steps, the MP3,
 * the files in the database. OpenAI (the first kind of video's narration, and the moving clip) is faked too.
 */
const ai = vi.hoisted(() => ({
  /** The next chat requests that fail. */
  fail: 0,
  /** What the writer was asked for each script, and the reviewer after it. */
  drafts: [] as string[],
  reviews: [] as string[],
  boards: [] as string[],
  /** The language asked of the voice for each clip. */
  spoken: [] as string[],
  narrated: [] as string[],
  clips: 0,
  clipStyles: [] as string[],
  clipFail: false,
  /** While set, the writer doesn't answer: a video stays "being made" until the test lets go. */
  hold: null as Promise<void> | null,
  /** Every request made of the fake Vultr, by kind. */
  asked: [] as string[],
}));

vi.mock('../src/services/video-ai.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/video-ai.js')>();
  return {
    ...real,
    clipsOn: () => true,
    makeClip: vi.fn(async (_u: string, _t: string, _p: string | undefined, styleId: string) => {
      ai.clips++;
      ai.clipStyles.push(styleId);
      if (ai.clipFail) throw new Error('Sora is busy');
      return Buffer.from('fakemp4');
    }),
    narrate: vi.fn(async (_u: string, text: string) => {
      ai.narrated.push(text);
      return { mp3: Buffer.from('ID3fake'), seconds: 5.2 };
    }),
  };
});

// ─── The fake Vultr ───────────────────────────────────────────────────────────

const WORDS = 'Plants make their own food from light water and air every day.'; // twelve words
const PLANS: Record<string, { ids: string[]; lines: number }> = {
  'thirty-second': { ids: ['explain', 'check', 'answer', 'recap'], lines: 2 },
  'one-minute': { ids: ['hook', 'explain', 'example', 'check', 'answer', 'recap'], lines: 2 },
  'three-minute': { ids: ['hook', 'explain', 'example', 'check', 'answer', 'mistakes', 'recap'], lines: 5 },
  'five-minute': { ids: ['hook', 'explain', 'explain2', 'example', 'check', 'answer', 'mistakes', 'recap'], lines: 8 },
};

/** A script that fits the brief it was asked with: the right sections, about the right length, the pause line. */
function fakeScript(brief: string) {
  const plan = PLANS[/a (thirty-second|one-minute|three-minute|five-minute) lesson/.exec(brief)![1]];
  const pause = /must be exactly: "([^"]+)"/.exec(brief)![1];
  return {
    title: 'How plants make food',
    subject: 'Biology',
    level: 'Beginner',
    summary: 'How plants make their own food.',
    sections: plan.ids.map((id) => ({
      id,
      title: id,
      lines: id === 'check' ? ['Which gas do plants take in from the air around them?', pause] : Array.from({ length: plan.lines }, () => WORDS),
    })),
  };
}

/** A board with one scene for each section but the quick check, at the section's first line. */
function fakeBoard(brief: string) {
  const scenes: { line: number; heading: string; items: { line: number; kind: string; text: string }[] }[] = [];
  let section = '';
  let fresh = false;
  for (const row of brief.slice(brief.indexOf('=== SCRIPT ===')).split('\n')) {
    const head = /^\[section (\w+):/.exec(row);
    if (head) {
      section = head[1];
      fresh = true;
    }
    const line = /^L(\d+):/.exec(row);
    if (line && fresh && section !== 'check') scenes.push({ line: Number(line[1]), heading: `About ${section}`, items: [{ line: Number(line[1]), kind: 'text', text: 'Plants make food' }] });
    if (line) fresh = false;
  }
  return { scenes, images: [], check: { question: 'Which gas do plants take in?', answer: 'Carbon dioxide' } };
}

/** A short tone for each clip, longer for more words: a tenth of the time the words would take to say, to keep the tests quick. */
function fakeWav(text: string) {
  const rate = 24000;
  const n = Math.round((text.length / 155) * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 17) * 9000), 44 + i * 2);
  return buf;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const answer = (content: unknown) => json({ choices: [{ message: { content: JSON.stringify(content) }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 50 } });

async function fakeVultr(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes('commons.wikimedia.org')) return json({ query: { pages: {} } });
  if (!url.startsWith('https://api.vultrinference.com/')) throw new Error(`Unexpected request to ${url}`);
  if ((init?.headers as Record<string, string>).Authorization !== 'Bearer test-key') return json({ error: 'bad key' }, 401);
  ai.asked.push(url.endsWith('/audio/alignments') ? 'align' : url.endsWith('/audio/speech') ? 'speech' : 'chat');
  if (url.endsWith('/audio/alignments')) return json({ duration: 1, lines: [], words: [] });
  const body = JSON.parse(String(init!.body)) as { messages?: { content: string }[]; input?: string; language?: string };
  if (url.endsWith('/audio/speech')) {
    ai.spoken.push(body.language!);
    return new Response(new Uint8Array(fakeWav(body.input!)), { headers: { 'x-usage-seconds': '4' } });
  }
  const prompt = body.messages![0].content;
  if (ai.fail > 0) {
    ai.fail--;
    return json({ error: 'model unavailable' }, 400);
  }
  if (prompt.includes('=== DRAFT ===')) {
    ai.reviews.push(prompt);
    return answer({ issues: [], script: JSON.parse(prompt.slice(prompt.indexOf('=== DRAFT ===') + 14)) });
  }
  if (prompt.includes('=== BOARD ===')) return answer({ issues: [], board: JSON.parse(prompt.slice(prompt.indexOf('=== BOARD ===') + 14)) });
  if (prompt.startsWith('You design what appears on the board')) {
    ai.boards.push(prompt);
    return answer(fakeBoard(prompt));
  }
  ai.drafts.push(prompt);
  if (ai.hold) await ai.hold;
  return answer(fakeScript(prompt));
}

beforeAll(() => {
  config.VULTR_INFERENCE_API_KEY = 'test-key';
  vi.stubGlobal('fetch', vi.fn(fakeVultr));
});
afterAll(() => {
  config.VULTR_INFERENCE_API_KEY = '';
  vi.unstubAllGlobals();
});

const reset = () => {
  ai.fail = 0;
  ai.drafts.length = 0;
  ai.reviews.length = 0;
  ai.boards.length = 0;
  ai.spoken.length = 0;
  ai.narrated.length = 0;
  ai.clips = 0;
  ai.clipStyles.length = 0;
  ai.clipFail = false;
  ai.hold = null;
  ai.asked.length = 0;
};
/** Stops the fake writer until the returned function is called. */
function holdAi() {
  let release!: () => void;
  ai.hold = new Promise<void>((r) => (release = r));
  return () => {
    ai.hold = null;
    release();
  };
}
const until = async (ok: () => boolean | Promise<boolean>, what = 'condition') => {
  for (let i = 0; i < 200; i++) {
    if (await ok()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error(`timed out waiting for ${what}`);
};
/** Waits until the fake Vultr has been left alone for a while: the job has stopped. */
async function quiet() {
  let seen = -1;
  while (seen !== ai.asked.length) {
    seen = ai.asked.length;
    await new Promise((r) => setTimeout(r, 400));
  }
}

const SETTINGS: VideoSettings = { length: '1m', voiceId: 'ada', styleId: 'galaxy', captions: true, captionStyle: 'karaoke', language: 'en' };
const NOTES = 'My notes from class. Photosynthesis happens in the chloroplasts of the leaf. Mrs Ade says: remember "light in, sugar out". The leaf takes in carbon dioxide through its stomata.';

async function settled(as: Awaited<ReturnType<typeof signIn>>['as'], id: string) {
  for (let i = 0; i < 200; i++) {
    const { body } = await as.get(`/videos/${id}`).expect(200);
    if (body.video.status !== 'generating') return body.video;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('still generating');
}
const credits = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).aiCredits;
const lessonOf = async (v: { kora: { lesson: string } }) => (await http().get(v.kora.lesson).expect(200)).body as LessonFile;

/** A video of the first kind, as they were made before Lessons with Kora: scenes, each with its own recording. */
async function oldVideo(id: string, userId: string) {
  const scenes: Scene[] = [];
  await prisma.video.create({ data: { id, userId, origin: 'generated', title: 'Atoms', settings: SETTINGS, source: { kind: 'topic', topic: 'Atoms' }, status: 'ready', stage: 4 } });
  for (const [i, heading] of ['Atoms', 'Protons', 'Electrons'].entries()) {
    const token = `old-${id}-${i}`;
    await prisma.videoFile.create({ data: { videoId: id, token, kind: 'audio', mimeType: 'audio/mpeg', data: new Uint8Array(Buffer.from('ID3old')) } });
    scenes.push({ id: `s${i}`, kind: i ? 'concept' : 'title', heading, emoji: '⚛️', caption: `Narration for ${heading}.`, seconds: 5, audio: `/videos/files/${token}` });
  }
  await prisma.video.update({ where: { id }, data: { scenes } });
  return scenes;
}

describe('making a video as a Lesson with Kora', () => {
  it('teaches the student’s own notes: written from them, checked against them, spoken and stored (98–105)', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    const res = await as.post('/videos/mine/vid00001', { title: 'Photosynthesis notes', source: { kind: 'text', text: NOTES, label: 'My notes' }, settings: SETTINGS }).expect(202);
    expect(res.body.video).toMatchObject({ id: 'vid00001', status: 'generating', origin: 'generated', creator: 'You', format: 'kora' });
    expect(await credits(sub)).toBe(before - 1);

    const v = await settled(as, 'vid00001');
    expect(v).toMatchObject({ status: 'ready', stage: 4, format: 'kora', title: 'Photosynthesis notes', subject: 'Biology', level: 'Beginner', description: 'How plants make their own food.' });
    // The writer is given the notes to teach, and the reviewer checks the script against them.
    expect(ai.drafts).toHaveLength(1);
    expect(ai.drafts[0]).toContain(`<notes>\n${NOTES}\n</notes>`);
    expect(ai.drafts[0]).toContain('Teach what THESE notes say');
    expect(ai.reviews[0]).toContain(NOTES);
    expect(ai.reviews[0]).toContain("Anything the student's notes");

    // The lesson is what the Kora player plays: sections, timed lines, the board, the quick check, her mouth.
    expect(v.kora.lesson).toMatch(/^\/videos\/files\//);
    const lesson = await lessonOf(v);
    expect(lesson.sections.map((s) => s.id)).toEqual(['hook', 'explain', 'example', 'check', 'answer', 'recap']);
    expect(lesson).toMatchObject({ id: 'vid00001', title: 'How plants make food', language: 'en', fps: 30, check: { question: 'Which gas do plants take in?', answer: 'Carbon dioxide', seconds: 10 } });
    expect(lesson.lines).toHaveLength(12);
    expect(lesson.lines.every((l, i) => l.b > l.a && (i === 0 || l.a >= lesson.lines[i - 1].a) && l.w.length === l.text.split(' ').length)).toBe(true);
    expect(lesson.check.at).toBeGreaterThan(lesson.sections[3].start);
    expect(lesson.check.at).toBeLessThan(lesson.sections[4].start + 1);
    expect(lesson.scenes.filter((s) => s.items[0].kind === 'question')).toHaveLength(1);
    expect(lesson.scenes).toHaveLength(6);
    expect(lesson.mouth).toHaveLength(lesson.level.length);
    expect(lesson.mouth).toMatch(/[1-9]/);
    expect(Math.abs(lesson.mouth.length / 30 - lesson.duration)).toBeLessThan(0.1);

    // Her voice is one MP3, served like a video's other files (phones ask for byte ranges).
    expect(lesson.audio).toMatch(/^\/videos\/files\//);
    const audio = await http().get(lesson.audio).expect(200);
    expect(audio.headers['content-type']).toBe('audio/mpeg');
    expect(audio.body.length).toBeGreaterThan(lesson.duration * 4000);
    expect(audio.body[0]).toBe(0xff);
    const part = await http().get(lesson.audio).set('Range', 'bytes=0-2').expect(206);
    expect(part.headers['content-range']).toBe(`bytes 0-2/${audio.body.length}`);

    // The library's outline: a scene for each section, as long as the lesson.
    expect(v.scenes.map((s: Scene) => s.heading)).toEqual(['hook', 'explain', 'example', 'check', 'answer', 'recap']);
    expect(v.scenes[3]).toMatchObject({ body: 'Which gas do plants take in?', caption: expect.stringContaining("Pause here and try it. I'll wait.") });
    expect(Math.abs(v.scenes.reduce((n: number, s: Scene) => n + s.seconds, 0) - lesson.duration)).toBeLessThan(0.5);
    expect(await credits(sub)).toBe(before - 1);
    expect(await prisma.creditEntry.count({ where: { userId: sub, reason: 'spend' } })).toBe(1);
    expect(await prisma.videoFile.count({ where: { videoId: 'vid00001' } })).toBe(2);
    expect(await prisma.usageEvent.count({ where: { userId: sub, feature: 'kora_video' } })).toBe(4);
  }, 120_000);

  it('is longer, with more sections and scenes, for the longer lengths, at the same credit prices', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: 10 } });
    const order = async (id: string, length: string) => {
      await as.post(`/videos/mine/${id}`, { title: 'Notes', source: { kind: 'text', text: NOTES, label: 'My notes' }, settings: { ...SETTINGS, length } }).expect(202);
      const v = await settled(as, id);
      expect(v.status).toBe('ready');
      return lessonOf(v);
    };
    const short = await order('len30s01', '30s');
    expect(await credits(sub)).toBe(9);
    expect(short.sections.map((s) => s.id)).toEqual(['explain', 'check', 'answer', 'recap']);
    expect(ai.drafts[0]).toContain('a thirty-second lesson');
    const long = await order('len3m001', '3m');
    expect(await credits(sub)).toBe(7);
    expect(long.sections.map((s) => s.id)).toEqual(['hook', 'explain', 'example', 'check', 'answer', 'mistakes', 'recap']);
    expect(long.duration).toBeGreaterThan(short.duration * 2);
    expect(long.scenes.length).toBeGreaterThan(short.scenes.length);
    const longest = await order('len5m001', '5m');
    expect(await credits(sub)).toBe(4);
    expect(longest.sections).toHaveLength(8);
    expect(longest.duration).toBeGreaterThan(long.duration);
  }, 120_000);

  it('follows the student’s language where Kora’s voice can speak it, and writes the board in it where it can’t', async () => {
    reset();
    const { as } = await signIn();
    await as.post('/videos/mine/langfr01', { title: 'Notes', source: { kind: 'text', text: NOTES, label: 'Mes notes' }, settings: { ...SETTINGS, language: 'fr' } }).expect(202);
    const fr = await lessonOf(await settled(as, 'langfr01'));
    expect(fr.language).toBe('fr');
    expect(fr.board).toBeUndefined();
    expect(ai.drafts[0]).toContain('Everything Kora says is in French');
    expect(ai.drafts[0]).toContain("Fais une pause ici et essaie. Je t'attends.");
    expect(ai.boards[0]).toContain('is in French, like the script');
    expect(new Set(ai.spoken)).toEqual(new Set(['French']));

    reset();
    await as.post('/videos/mine/langyo01', { title: 'Notes', source: { kind: 'text', text: NOTES, label: 'My notes' }, settings: { ...SETTINGS, language: 'yo' } }).expect(202);
    const yo = await lessonOf(await settled(as, 'langyo01'));
    // Kora's voice can't speak Yoruba: she teaches in English, and the board is in Yoruba.
    expect(yo).toMatchObject({ language: 'en', board: 'yo' });
    expect(ai.drafts[0]).toContain('Spoken English');
    expect(ai.drafts[0]).toContain('The section titles and the lesson\'s title are in Yoruba');
    expect(ai.boards[0]).toContain('is in Yoruba, although the teacher speaks English');
    expect(new Set(ai.spoken)).toEqual(new Set(['English']));
  }, 120_000);

  it('teaches a study pack, a lesson or a topic, and fails clearly when the source is gone', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.material.create({
      data: { id: 'pack0001', userId: sub, title: 'Cells', sourceType: 'pdf', sourceLabel: 'cells.pdf', sourceText: 'Cells are the unit of life. '.repeat(5), options: {}, status: 'READY' },
    });
    await as.post('/videos/mine/frompack', { title: 'Cells', source: { kind: 'material', materialId: 'pack0001', label: 'Cells' }, settings: SETTINGS }).expect(202);
    expect((await settled(as, 'frompack')).status).toBe('ready');
    // The text read from the upload is what the writer gets.
    expect(ai.drafts[0]).toContain('<notes>\nCells are the unit of life. Cells are the unit of life.');
    await as.post('/videos/mine/lesson01', { title: 'Energy', source: { kind: 'lesson', lessonId: 'l1', label: 'Energy' }, settings: SETTINGS }).expect(202);
    await settled(as, 'lesson01');
    expect(ai.drafts[1]).toContain('Mitochondria');
    // A topic has no notes: Kora teaches it from textbook knowledge.
    await as.post('/videos/mine/topic001', { title: 'Gravity', source: { kind: 'topic', topic: 'Gravity' }, settings: SETTINGS }).expect(202);
    expect((await settled(as, 'topic001')).status).toBe('ready');
    expect(ai.drafts[2]).toContain('a topic a student asked for: "Gravity"');
    expect(ai.drafts[2]).not.toContain('<notes>');

    const before = await credits(sub);
    await as.post('/videos/mine/gonepack', { title: 'Gone', source: { kind: 'material', materialId: 'nope', label: 'Gone' }, settings: SETTINGS }).expect(202);
    expect(await settled(as, 'gonepack')).toMatchObject({ status: 'failed', error: { code: 'material-missing', retryable: false } });
    expect(await credits(sub)).toBe(before);
  }, 120_000);

  it('refunds failures and retries them (109)', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    ai.fail = 1;
    await as.post('/videos/mine/retry001', { title: 'X', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(202);
    expect(await settled(as, 'retry001')).toMatchObject({ status: 'failed', error: { code: 'render-timeout', retryable: true } });
    expect(await credits(sub)).toBe(before);
    expect(await prisma.videoFile.count({ where: { videoId: 'retry001' } })).toBe(0);
    await as.post('/videos/mine/retry001/retry').expect(202);
    expect(await settled(as, 'retry001')).toMatchObject({ status: 'ready', format: 'kora' });
    expect(await credits(sub)).toBe(before - 1);

    await prisma.user.update({ where: { id: sub }, data: { aiCredits: 0 } });
    const broke = await as.post('/videos/mine/broke001', { title: 'X', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(402);
    expect(broke.body.reason).toBe('no-credits');
    await as.post('/videos/mine/bad', { title: 'X', source: { kind: 'text', text: 'short', label: 'x' }, settings: SETTINGS }).expect(400);
  }, 120_000);

  it('says videos aren’t available, and holds no credit, on a server without the Vultr key', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await as.post('/videos/mine/haskey01', { title: 'X', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(202);
    await settled(as, 'haskey01');
    const old = await oldVideo('oldnokey', sub);
    config.VULTR_INFERENCE_API_KEY = '';
    try {
      const res = await as.post('/videos/mine/nokey001', { title: 'X', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(503);
      expect(res.body.reason).toBe('not-configured');
      expect(await prisma.video.count({ where: { id: 'nokey001' } })).toBe(0);
      expect((await as.post('/videos/mine/haskey01/regenerate', { settings: { ...SETTINGS, length: '30s' } }).expect(503)).body.reason).toBe('not-configured');
      expect(await credits(sub)).toBe(before - 1);
      // Videos already made still play, and a video of the first kind can still have its narration re-recorded.
      expect((await as.get('/videos/haskey01').expect(200)).body.video.status).toBe('ready');
      await http().get(old[0].audio!).expect(200);
      await as.post('/videos/mine/oldnokey/regenerate', { settings: { ...SETTINGS, voiceId: 'tunde' } }).expect(202);
      expect(await settled(as, 'oldnokey')).toMatchObject({ status: 'ready', format: 'scenes' });
    } finally {
      config.VULTR_INFERENCE_API_KEY = 'test-key';
    }
  }, 120_000);

  it('is made again for 1 credit, its old files replaced; its words can’t be edited line by line (106)', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/videos/mine/regen001', { title: 'X', source: { kind: 'text', text: NOTES, label: 'My notes' }, settings: SETTINGS }).expect(202);
    const first = await settled(as, 'regen001');
    const firstLesson = await lessonOf(first);
    const before = await credits(sub);

    // The same settings again is still a whole new lesson: there is no narrator to swap.
    await as.post('/videos/mine/regen001/regenerate', { settings: { ...SETTINGS, voiceId: 'tunde' } }).expect(202);
    const again = await settled(as, 'regen001');
    expect(again).toMatchObject({ status: 'ready', revision: 2, format: 'kora' });
    expect(ai.drafts).toHaveLength(2);
    expect(again.kora.lesson).not.toBe(first.kora.lesson);
    await http().get(first.kora.lesson).expect(404);
    await http().get(firstLesson.audio).expect(404);
    expect(await prisma.videoFile.count({ where: { videoId: 'regen001' } })).toBe(2);

    await as.post('/videos/mine/regen001/regenerate', { settings: { ...SETTINGS, length: '30s' } }).expect(202);
    expect((await lessonOf(await settled(as, 'regen001'))).sections).toHaveLength(4);
    expect(await credits(sub)).toBe(before - 2);

    // An edit changes the title; the lesson, one recording, stays as it is.
    const v = (await as.get('/videos/regen001')).body.video;
    const res = await as.patch('/videos/mine/regen001', { title: 'Leaves, simply', scenes: v.scenes.map((s: Scene) => ({ id: s.id, heading: 'Changed', caption: 'Changed.' })) }).expect(200);
    expect(res.body.video).toMatchObject({ title: 'Leaves, simply', format: 'kora' });
    expect(res.body.video.scenes[0].heading).toBe(v.scenes[0].heading);
    expect(ai.narrated).toHaveLength(0);
    await http().get(v.kora.lesson).expect(200);
    expect(await credits(sub)).toBe(before - 2);
  }, 120_000);

  it('keeps generated videos private; syncs and deletes the library (107, 108)', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/videos/mine/mine0001', { title: 'Mine', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(202);
    const v = await settled(as, 'mine0001');
    const lib = (await as.get('/videos/mine').expect(200)).body;
    expect(lib.ids).toEqual(['mine0001']);
    expect(lib.videos[0]).toMatchObject({ format: 'kora', kora: { lesson: v.kora.lesson } });
    const other = await signIn({ email: 'tunde@example.com' });
    await other.as.get('/videos/mine0001').expect(404);
    await other.as.patch('/videos/mine/mine0001', { title: 'Mine now' }).expect(404);
    await http().get('/videos/mine0001').expect(404);
    const audio = (await lessonOf(v)).audio;
    await as.delete('/videos/mine/mine0001').expect(200);
    await http().get(audio).expect(404);
    await http().get(v.kora.lesson).expect(404);
    expect(await prisma.video.count({ where: { userId: sub } })).toBe(0);
  }, 120_000);
});

describe('videos made before Lessons with Kora', () => {
  it('still play, and a new voice re-records only their narration (106)', async () => {
    reset();
    const { as, sub } = await signIn();
    const scenes = await oldVideo('old00001', sub);
    const before = await credits(sub);
    const v = (await as.get('/videos/old00001').expect(200)).body.video;
    expect(v).toMatchObject({ status: 'ready', format: 'scenes' });
    expect(v.kora).toBeUndefined();
    expect(v.scenes).toHaveLength(3);
    await http().get(v.scenes[0].audio).expect(200);

    await as.post('/videos/mine/old00001/regenerate', { settings: { ...SETTINGS, voiceId: 'tunde' } }).expect(202);
    const voiced = await settled(as, 'old00001');
    expect(voiced).toMatchObject({ status: 'ready', format: 'scenes', revision: 2, settings: { voiceId: 'tunde' } });
    expect(ai.narrated).toEqual(scenes.map((s) => s.caption));
    expect(ai.drafts).toHaveLength(0);
    expect(voiced.scenes.map((s: Scene) => s.id)).toEqual(['s0', 's1', 's2']);
    expect(voiced.scenes[0].audio).not.toBe(scenes[0].audio);
    // The old recordings are gone.
    await http().get(scenes[0].audio!).expect(404);
    expect(await credits(sub)).toBe(before - 1);
  }, 120_000);

  it('take instant edits, re-recording only edited lines for free (106)', async () => {
    reset();
    const { as, sub } = await signIn();
    const old = await oldVideo('edit0001', sub);
    const before = await credits(sub);
    const scenes = old.map((s, i) => ({ id: s.id, heading: i === 0 ? 'New heading' : s.heading, caption: i === 1 ? 'A clearer line.' : s.caption }));
    const res = await as.patch('/videos/mine/edit0001', { title: 'Atoms, simply', scenes, settings: { styleId: 'chalk', captions: false } }).expect(200);
    expect(res.body.video).toMatchObject({ title: 'Atoms, simply', format: 'scenes', settings: { styleId: 'chalk', captions: false, voiceId: 'ada' } });
    expect(res.body.video.scenes[0].heading).toBe('New heading');
    expect(res.body.video.scenes[1].caption).toBe('A clearer line.');
    expect(ai.narrated).toEqual(['A clearer line.']);
    expect(res.body.video.scenes[0].audio).toBe(old[0].audio);
    expect(res.body.video.scenes[1].audio).not.toBe(old[1].audio);
    expect(await credits(sub)).toBe(before);
    // Length and voice changes need a regeneration.
    await as.patch('/videos/mine/edit0001', { settings: { voiceId: 'sam' } }).expect(200);
    expect((await as.get('/videos/edit0001')).body.video.settings.voiceId).toBe('ada');
  }, 120_000);

  it('re-record at most 20 edited lines a day for each video, however the edits arrive', async () => {
    reset();
    const { as, sub } = await signIn();
    const old = await oldVideo('edit0002', sub);
    const before = await credits(sub);
    // An edit of some lines: the others are sent as they were last recorded.
    const said = old.map((s) => s.caption);
    const edit = (n: number, lines = [0, 1, 2]) =>
      as.patch('/videos/mine/edit0002', { scenes: old.map((s, i) => ({ id: s.id, heading: s.heading, caption: lines.includes(i) ? `Take ${n}, line ${i}.` : said[i] })) });
    // Six edits of all three lines: 18 recordings.
    for (let n = 0; n < 6; n++) await edit(n).expect(200);
    said.splice(0, 3, 'Take 5, line 0.', 'Take 5, line 1.', 'Take 5, line 2.');
    expect(ai.narrated).toHaveLength(18);
    // Three more would make 21: refused whole, and nothing is recorded or changed.
    const over = await edit(6).expect(429);
    expect(over.body.reason).toBe('rerecord-limit');
    expect(ai.narrated).toHaveLength(18);
    expect((await as.get('/videos/edit0002').expect(200)).body.video.scenes[0].caption).toBe('Take 5, line 0.');
    // Two lines still fit; sent four times at once, only one of them gets through.
    const burst = await Promise.all([7, 8, 9, 10].map((n) => edit(n, [0, 1])));
    expect(burst.map((r) => r.status).sort()).toEqual([200, 429, 429, 429]);
    expect(ai.narrated).toHaveLength(20);
    // Edits that record nothing (a heading, the title, the style) are never counted or refused.
    await as.patch('/videos/mine/edit0002', { title: 'Atoms again', settings: { styleId: 'paper' } }).expect(200);
    // Another video has its own count, and yesterday's recordings don't count today.
    await oldVideo('edit0003', sub);
    await as.patch('/videos/mine/edit0003', { scenes: [{ id: 's0', heading: 'Atoms', caption: 'A new first line.' }] }).expect(200);
    await prisma.usageEvent.updateMany({ where: { feature: 'video_rerecord', model: 'edit0002' }, data: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    await edit(11).expect(200);
    // Re-recording stays free.
    expect(await credits(sub)).toBe(before);
  }, 120_000);

  it('become Lessons with Kora when they are made again at a new length', async () => {
    reset();
    const { as, sub } = await signIn();
    const old = await oldVideo('old00002', sub);
    await as.post('/videos/mine/old00002/regenerate', { settings: { ...SETTINGS, length: '30s' } }).expect(202);
    const v = await settled(as, 'old00002');
    expect(v).toMatchObject({ status: 'ready', format: 'kora', revision: 2 });
    expect((await lessonOf(v)).sections).toHaveLength(4);
    expect(ai.narrated).toHaveLength(0);
    await http().get(old[0].audio!).expect(404);
  }, 120_000);
});

describe('watching videos', () => {
  async function original(lang = 'en', id = `o-l1-${lang}`) {
    await prisma.video.create({
      data: {
        id,
        origin: 'catalog',
        lessonId: 'l1',
        language: lang,
        title: `Cells (${lang})`,
        settings: SETTINGS,
        scenes: [{ id: 's1', kind: 'title', heading: 'Cells', emoji: '🧬', caption: 'Hi', seconds: 4 }],
        status: 'ready',
        views: 100,
        baseLikes: 8,
      },
    });
  }

  it('serves Originals in the reader’s language, falling back to English (88–90)', async () => {
    await original('en');
    await original('fr');
    await prisma.video.create({
      data: { id: 'o-l2-en', origin: 'catalog', lessonId: 'l2', language: 'en', title: 'Genetics', settings: SETTINGS, status: 'ready' },
    });
    const fr = (await http().get('/videos/originals?lang=fr').expect(200)).body.videos;
    // Shown by lesson, so the id is the same in every language.
    expect(fr.map((v: { id: string; title: string }) => `${v.id} ${v.title}`).sort()).toEqual(['v-l1 Cells (fr)', 'v-l2 Genetics']);
    expect(fr.find((v: { id: string }) => v.id === 'v-l1')).toMatchObject({ creator: 'Knowzone Originals', likes: 8, views: 100 });
    expect((await http().get('/videos/v-l1?lang=fr').expect(200)).body.video.title).toBe('Cells (fr)');
    expect((await http().get('/videos/v-l1?lang=yo').expect(200)).body.video.title).toBe('Cells (en)');
    await http().get('/videos/v-l9').expect(404);
  }, 120_000);

  it('likes, saves into collections, tracks progress and counts views once (89, 95)', async () => {
    await original();
    const { as } = await signIn();
    await as.post('/me/videos/v-l1/like', { liked: true }).expect(200);
    expect((await http().get('/videos/v-l1')).body.video.likes).toBe(9);
    await as.put('/me/videos/v-l1/save', { collection: 'Biology revision', offline: true }).expect(200);
    await as.put('/me/videos/v-l1/progress', { seconds: 12.5 }).expect(200);
    await as.put('/me/videos/v-l1/progress', { seconds: 20 }).expect(200);
    expect((await http().get('/videos/v-l1')).body.video.views).toBe(101);
    // Built-in fallback videos (no row on the server) can be liked and saved too.
    await as.post('/me/videos/v-l9/like', { liked: true }).expect(200);
    await as.post('/me/video-collections', { name: 'Physics' }).expect(200);

    const state = (await as.get('/me/videos').expect(200)).body;
    expect(state).toMatchObject({
      liked: expect.arrayContaining(['v-l1', 'v-l9']),
      saved: { 'v-l1': 'Biology revision' },
      offline: ['v-l1'],
      progress: { 'v-l1': 20 },
    });
    expect(state.collections).toEqual(['Watch later', 'Exam revision', 'Biology revision', 'Physics']);
    await as.delete('/me/videos/v-l1/save').expect(200);
    expect((await as.get('/me/videos')).body).toMatchObject({ saved: {}, offline: [] });
    await http().get('/me/videos').expect(401);
  }, 120_000);

  it('records reports for moderation (97)', async () => {
    await original();
    const { as, sub } = await signIn();
    await as.post('/me/videos/v-l1/report', { reason: 'incorrect', details: 'The formula is wrong' }).expect(201);
    expect(await prisma.videoReport.findFirst({ where: { userId: sub } })).toMatchObject({ videoId: 'v-l1', reason: 'incorrect', status: 'open' });
    await as.post('/me/videos/v-l1/report', { reason: '' }).expect(400);
  }, 120_000);
});

describe('textbook video summaries', () => {
  const book = (id: string, userId: string) =>
    prisma.textbook.create({
      data: {
        id,
        userId,
        title: 'Senior Biology',
        fileName: 'senior-biology.pdf',
        status: 'ready',
        pageCount: 2,
        pages: ['Osmosis is the movement of water across a membrane. '.repeat(6), 'Diffusion and osmosis compared. '.repeat(6)],
        topics: [{ id: 't1', title: 'Osmosis', startPage: 1, endPage: 2 }],
      },
    });
  const source = (textbookId: string) => ({ kind: 'textbook', textbookId, topic: 'Osmosis', label: 'Osmosis · Senior Biology' });
  /** The moving clip on the board of a lesson's opening, if it has one. */
  const clipOf = (lesson: LessonFile) => lesson.scenes.flatMap((s) => s.items).filter((it) => it.kind === 'clip');

  it('are Lessons with Kora from the topic’s pages, opening with a moving AI clip on a paid plan', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { plan: 'PLUS', aiCredits: 20 } });
    await book('bookv001', sub);
    await as.post('/videos/mine/tbclip01', { title: 'Osmosis', source: source('bookv001'), settings: SETTINGS }).expect(202);
    const v = await settled(as, 'tbclip01');
    expect(v).toMatchObject({ status: 'ready', format: 'kora' });
    expect(ai.drafts[0]).toMatch(/<notes>\n.*\nOsmosis is the movement of water/);
    expect(ai.clips).toBe(1);
    expect(ai.clipStyles).toEqual(['real']);
    // The clip is on the board through the opening, and nowhere else.
    const lesson = await lessonOf(v);
    expect(clipOf(lesson)).toHaveLength(1);
    expect(lesson.scenes[0].items[0]).toMatchObject({ kind: 'clip', src: expect.stringMatching(/^\/videos\/files\//) });
    const clip = await http().get(lesson.scenes[0].items[0].src!).expect(200);
    expect(clip.headers['content-type']).toBe('video/mp4');
  }, 120_000);

  it('charge 5 credits with the clip, and a remake never buys another clip', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { plan: 'PLUS', aiCredits: 20 } });
    await book('bookv101', sub);
    await as.post('/videos/mine/tbcost01', { title: 'Osmosis', source: source('bookv101'), settings: SETTINGS }).expect(202);
    const first = await lessonOf(await settled(as, 'tbcost01'));
    expect(await credits(sub)).toBe(15);
    expect(ai.clips).toBe(1);
    // A new language is a new lesson for 1 credit, and shows the same clip again.
    await as.post('/videos/mine/tbcost01/regenerate', { settings: { ...SETTINGS, language: 'fr' } }).expect(202);
    const again = await settled(as, 'tbcost01');
    expect(again.status).toBe('ready');
    expect(ai.clips).toBe(1);
    expect(clipOf(await lessonOf(again))[0].src).toBe(clipOf(first)[0].src);
    expect(await credits(sub)).toBe(14);
  }, 120_000);

  it('are made without the clip, for 1 credit, when there aren’t enough credits for it or the plan is free', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { plan: 'PRO', aiCredits: 3 } });
    await book('bookv102', sub);
    await as.post('/videos/mine/tbcost02', { title: 'Osmosis', source: source('bookv102'), settings: SETTINGS }).expect(202);
    const v = await settled(as, 'tbcost02');
    expect(v.status).toBe('ready');
    expect(ai.clips).toBe(0);
    expect(clipOf(await lessonOf(v))).toHaveLength(0);
    expect(await credits(sub)).toBe(2);

    // The clip stays a paid-plan extra even while everything else is free.
    const free = await signIn({ email: 'free@example.com' });
    await book('bookv002', free.sub);
    await free.as.post('/videos/mine/tbfree01', { title: 'Osmosis', source: source('bookv002'), settings: SETTINGS }).expect(202);
    expect((await settled(free.as, 'tbfree01')).status).toBe('ready');
    expect(ai.clips).toBe(0);
  }, 120_000);

  it('make no clip for other videos, and a failed clip doesn’t fail the video', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { plan: 'PRO', aiCredits: 20 } });
    await as.post('/videos/mine/topic901', { title: 'Leaves', source: { kind: 'topic', topic: 'Leaves' }, settings: SETTINGS }).expect(202);
    expect((await settled(as, 'topic901')).status).toBe('ready');
    expect(ai.clips).toBe(0);

    ai.clipFail = true;
    await book('bookv003', sub);
    await as.post('/videos/mine/tbfail01', { title: 'Osmosis', source: source('bookv003'), settings: SETTINGS }).expect(202);
    const v = await settled(as, 'tbfail01');
    expect(v.status).toBe('ready');
    expect(ai.clips).toBe(1);
    expect(clipOf(await lessonOf(v))).toHaveLength(0);
  }, 120_000);
});

describe('credits are returned once, and a refunded video is never also delivered', () => {
  const book = (id: string, userId: string) =>
    prisma.textbook.create({
      data: {
        id,
        userId,
        title: 'Senior Biology',
        fileName: 'senior-biology.pdf',
        status: 'ready',
        pageCount: 1,
        pages: ['Osmosis is the movement of water across a membrane. '.repeat(6)],
        topics: [{ id: 't1', title: 'Osmosis', startPage: 1, endPage: 1 }],
      },
    });
  const spent = async (userId: string) => (await prisma.creditEntry.findMany({ where: { userId, reason: 'spend' } })).map((e) => e.credits);

  it('deleting a video that is being made stops the job: no refund, no more AI calls, and never the clip', async () => {
    reset();
    const { as, sub } = await signIn();
    await prisma.user.update({ where: { id: sub }, data: { plan: 'PLUS', aiCredits: 20 } });
    await book('bookdel1', sub);
    const release = holdAi();
    // A textbook video on a paid plan: 1 credit, and 4 more for its moving clip.
    await as.post('/videos/mine/delmid01', { title: 'Osmosis', source: { kind: 'textbook', textbookId: 'bookdel1', topic: 'Osmosis', label: 'Osmosis' }, settings: SETTINGS }).expect(202);
    await until(() => ai.drafts.length === 1, 'the script request');
    expect(await prisma.video.findUniqueOrThrow({ where: { id: 'delmid01' } })).toMatchObject({ creditsHeld: 5, spendStarted: true, status: 'generating' });

    await as.delete('/videos/mine/delmid01').expect(200);
    // The credits are spent, not returned: the script was already being written.
    expect(await credits(sub)).toBe(15);
    expect(await spent(sub)).toEqual([-5]);

    // The job looks every second whether its video is still there; the writer answers after that.
    await new Promise((r) => setTimeout(r, 1500));
    release();
    await quiet();
    // The job stopped at its next step: no review, no board, no voice, and the clip (the costly part) was never ordered.
    expect(ai.asked).toEqual(['chat']);
    expect(ai.spoken).toHaveLength(0);
    expect(ai.clips).toBe(0);
    expect(await prisma.video.count({ where: { id: 'delmid01' } })).toBe(0);
    expect(await prisma.videoFile.count({ where: { videoId: 'delmid01' } })).toBe(0);
    expect(await credits(sub)).toBe(15);
    expect(await spent(sub)).toEqual([-5]);
  }, 120_000);

  it('deleting a video before its job has spent anything returns the credits, once', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: { decrement: 3 } } });
    await prisma.video.create({ data: { id: 'early001', userId: sub, origin: 'generated', format: 'kora', title: 'Early', settings: SETTINGS, source: { kind: 'topic', topic: 'Atoms' }, creditsHeld: 3 } });
    await Promise.all([as.delete('/videos/mine/early001').expect(200), as.delete('/videos/mine/early001').expect(200), as.delete('/videos/mine/early001').expect(200)]);
    expect(await credits(sub)).toBe(before);
    expect(await spent(sub)).toEqual([]);
  });

  it('returns the credits once when a video fails from several places at once', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: { decrement: 3 } } });
    await prisma.video.create({ data: { id: 'twice001', userId: sub, origin: 'generated', format: 'kora', title: 'Stuck', settings: SETTINGS, source: { kind: 'topic', topic: 'Atoms' }, creditsHeld: 3, spendStarted: true } });
    await prisma.$executeRaw`UPDATE "Video" SET "updatedAt" = (now() at time zone 'utc') - interval '30 minutes' WHERE id = 'twice001'`;
    await Promise.all([as.get('/videos/twice001'), as.get('/videos/mine'), as.get('/videos/twice001'), as.get('/videos/mine'), as.get('/videos/twice001')]);
    expect(await prisma.video.findUniqueOrThrow({ where: { id: 'twice001' } })).toMatchObject({ status: 'failed', creditsHeld: 0 });
    expect(await credits(sub)).toBe(before);
    // Deleting it now returns nothing more.
    await as.delete('/videos/mine/twice001').expect(200);
    expect(await credits(sub)).toBe(before);
  });

  it('doesn’t hand over a video that failed and was refunded while its job was still running', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    const release = holdAi();
    await as.post('/videos/mine/late0001', { title: 'Atoms', source: { kind: 'topic', topic: 'Atoms' }, settings: SETTINGS }).expect(202);
    await until(() => ai.drafts.length === 1, 'the script request');
    // No sign of life for half an hour: the video is failed and its credit returned.
    await prisma.$executeRaw`UPDATE "Video" SET "updatedAt" = (now() at time zone 'utc') - interval '30 minutes' WHERE id = 'late0001'`;
    expect((await as.get('/videos/late0001').expect(200)).body.video).toMatchObject({ status: 'failed', error: { retryable: true } });
    expect(await credits(sub)).toBe(before);

    // The job wasn't dead after all. It stops at its next step, and the refunded video stays failed.
    release();
    await quiet();
    expect(ai.spoken).toHaveLength(0);
    const after = await prisma.video.findUniqueOrThrow({ where: { id: 'late0001' } });
    expect(after).toMatchObject({ status: 'failed', creditsHeld: 0, koraLesson: null });
    expect(await prisma.videoFile.count({ where: { videoId: 'late0001' } })).toBe(0);
    expect(await credits(sub)).toBe(before);
    expect(await spent(sub)).toEqual([]);
  }, 120_000);
});
