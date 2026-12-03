import { describe, expect, it, vi } from 'vitest';

import { prisma } from '../src/db.js';
import type { GenerateOptions, StudyContent } from '../src/services/study-ai.js';
import { http, signIn } from './helpers.js';

// OpenAI and YouTube are replaced with fakes; reading text and Word files, the background
// processing, credits and marking are real.
const ai = vi.hoisted(() => ({
  fail: 0,
  /** While set, the AI doesn't answer: a pack stays "being made" until the test lets go. */
  hold: null as Promise<void> | null,
  stages: [] as number[],
  calls: [] as { text: string; topic?: string; opts: GenerateOptions; language: string }[],
}));

const CONTENT = (): StudyContent => ({
  summary: { tldr: 'Cells make energy in mitochondria.', overview: ['Respiration releases energy.'] },
  notes: [{ heading: 'Respiration', blocks: [{ type: 'p', text: 'Glucose + oxygen → energy' }] }],
  concepts: [{ term: 'ATP', definition: 'The energy currency of the cell' }],
  keyPoints: [{ text: 'Mitochondria are the powerhouse', importance: 'high' }],
  flashcards: [
    { id: 'card1', front: 'What makes ATP?', back: 'Mitochondria' },
    { id: 'card2', front: 'ATP stands for?', back: 'Adenosine triphosphate' },
  ],
  quiz: [
    {
      id: 'q1',
      type: 'mcq',
      question: 'Where is ATP made?',
      options: ['Nucleus', 'Mitochondria', 'Wall', 'Ribosome'],
      correctIndex: 1,
      explanation: '…',
      concept: 'Mitochondria',
      difficulty: 'easy',
    },
    {
      id: 'q2',
      type: 'tf',
      question: 'Plants respire.',
      options: ['True', 'False'],
      correctIndex: 0,
      explanation: '…',
      concept: 'Respiration',
      difficulty: 'medium',
    },
  ],
  mindMap: { center: 'Cells', branches: [{ label: 'Energy', color: '#9B82FF', children: ['ATP'] }] },
  readingMinutes: 3,
});

vi.mock('../src/services/study-ai.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/services/study-ai.js')>();
  return {
    ...real,
    readSource: vi.fn(async (userId: string, source: Parameters<typeof real.readSource>[1]) => {
      if (source.type === 'video')
        return { text: 'Captions about cells and energy '.repeat(10), title: 'Cells explained' };
      if (source.type === 'image') return { text: 'Photo notes about cells '.repeat(10) };
      return real.readSource(userId, source);
    }),
    generateStudyContent: vi.fn(
      async (
        _u: string,
        src: { text: string; topic?: string },
        opts: GenerateOptions,
        language: string,
        onStage: (n: number) => Promise<unknown>,
      ) => {
        ai.calls.push({ text: src.text, topic: src.topic, opts, language });
        if (ai.hold) await ai.hold;
        for (const s of [1, 2, 3, 4]) {
          await onStage(s);
          ai.stages.push(s);
        }
        if (ai.fail > 0) {
          ai.fail--;
          throw new Error('OpenAI timed out');
        }
        return { content: CONTENT(), title: 'How cells make energy', subject: 'Biology' };
      },
    ),
    studyDiagram: vi.fn(async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9])),
  };
});

// Only textbook packs get card pictures (test/textbooks.test.ts); here the chooser must never run.
const cardPictures = vi.hoisted(() => ({ plans: 0 }));
vi.mock('../src/services/card-pictures.js', () => ({
  planCardPictures: vi.fn(async () => {
    cardPictures.plans++;
    return [];
  }),
  makeCardPicture: vi.fn(async () => {
    throw new Error('never');
  }),
}));

const reset = () => {
  ai.fail = 0;
  ai.hold = null;
  ai.stages.length = 0;
  ai.calls.length = 0;
};
/** Stops the fake AI until the returned function is called. */
function holdAi() {
  let release!: () => void;
  ai.hold = new Promise<void>((r) => (release = r));
  return () => {
    ai.hold = null;
    release();
  };
}
const until = async (ok: () => boolean | Promise<boolean>, what = 'condition') => {
  for (let i = 0; i < 100; i++) {
    if (await ok()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error(`timed out waiting for ${what}`);
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NOTES = 'Cells are the basic unit of life. Mitochondria release energy from glucose in respiration. '.repeat(4);

/** Waits for background processing to finish. */
async function settled(as: Awaited<ReturnType<typeof signIn>>['as'], id: string) {
  for (let i = 0; i < 50; i++) {
    const { body } = await as.get(`/materials/${id}`).expect(200);
    if (body.material.status !== 'processing') return body.material;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('still processing');
}

const credits = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).aiCredits;

describe('making a study pack', () => {
  it('makes a pack from pasted text in the background, for 1 credit', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/me/personalization', { learnerType: 'school', language: 'ha' }).expect(200);
    const before = await credits(sub);
    const res = await as
      .post('/materials/pack0001', {
        type: 'text',
        text: NOTES,
        options: { depth: 'Quick', difficulty: 'Beginner', outputs: ['summary', 'flashcards', 'quiz'] },
      })
      .expect(202);
    expect(res.body.material).toMatchObject({
      id: 'pack0001',
      status: 'processing',
      source: { type: 'text', label: 'Pasted text' },
    });
    expect(await credits(sub)).toBe(before - 1);

    const m = await settled(as, 'pack0001');
    expect(m).toMatchObject({
      status: 'ready',
      stage: 4,
      title: 'How cells make energy',
      subject: 'Biology',
      folder: 'Biology',
    });
    expect(m.content.flashcards).toHaveLength(2);
    // Pictures on cards are for textbook packs only.
    expect(m.content.flashcards.some((c: { image?: string }) => c.image)).toBe(false);
    expect(cardPictures.plans).toBe(0);
    expect(m.options).toEqual({ depth: 'Quick', difficulty: 'Beginner', outputs: ['summary', 'flashcards', 'quiz'] });
    expect(ai.calls[0]).toMatchObject({ language: 'ha', opts: { depth: 'Quick' } });
    expect(ai.calls[0].text).toContain('Mitochondria');
    expect(await credits(sub)).toBe(before - 1);
    expect(await prisma.creditEntry.count({ where: { userId: sub, reason: 'spend' } })).toBe(1);
  });

  it('keeps a title the learner chose; uses a video’s title otherwise', async () => {
    reset();
    const { as } = await signIn();
    await as.post('/materials/mytitle1', { type: 'text', text: NOTES, title: 'My biology notes' }).expect(202);
    expect((await settled(as, 'mytitle1')).title).toBe('My biology notes');
    await as.post('/materials/video001', { type: 'video', url: 'https://youtu.be/UPBMG5EYydo' }).expect(202);
    const v = await settled(as, 'video001');
    expect(v).toMatchObject({
      title: 'Cells explained',
      source: { type: 'video', url: 'https://youtu.be/UPBMG5EYydo' },
    });
    await as.post('/materials/topic001', { type: 'topic', topic: 'Photosynthesis' }).expect(202);
    await settled(as, 'topic001');
    expect(ai.calls.at(-1)).toMatchObject({ topic: 'Photosynthesis', text: '' });
  });

  it('uploads a photo, stores it in the database, and checks file types', async () => {
    reset();
    const { token } = await signIn();
    const up = (id: string) => http().post(`/materials/${id}`).set('Authorization', `Bearer ${token}`);
    await up('photo001')
      .field('type', 'image')
      .field('options', JSON.stringify({ depth: 'Standard' }))
      .attach('file', Buffer.from([0xff, 0xd8, 0xff, 0xd9]), { filename: 'notes.jpg', contentType: 'image/jpeg' })
      .expect(202);
    const file = await prisma.materialFile.findFirst({ where: { materialId: 'photo001' } });
    expect(file).toMatchObject({ kind: 'source', name: 'notes.jpg', mimeType: 'image/jpeg' });
    await up('olddoc01')
      .field('type', 'doc')
      .attach('file', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]), { filename: 'notes.doc', contentType: 'application/msword' })
      .expect(415);
    await up('nofile01').field('type', 'pdf').expect(400);
  });

  it('goes by what a file is, not what it is called or sent as, and serves it as that', async () => {
    reset();
    const { token, as } = await signIn();
    const up = (id: string) => http().post(`/materials/${id}`).set('Authorization', `Bearer ${token}`);
    const page = Buffer.from('<html><script>alert(document.domain)</script></html>');
    // A web page sent as a photo, as a PDF and as a Word file: none of them is one.
    await up('fake0001').field('type', 'image').attach('file', page, { filename: 'notes.jpg', contentType: 'image/jpeg' }).expect(415);
    await up('fake0002').field('type', 'pdf').attach('file', page, { filename: 'notes.pdf', contentType: 'application/pdf' }).expect(415);
    await up('fake0003').field('type', 'doc').attach('file', Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]), { filename: 'notes.docx', contentType: 'text/html' }).expect(415);
    expect(await prisma.materialFile.count()).toBe(0);

    // A real photo sent with a web page's type is stored, and served, as the photo it is.
    await up('real0001').field('type', 'image').attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), { filename: 'notes.html', contentType: 'text/html' }).expect(202);
    const photo = await prisma.materialFile.findFirstOrThrow({ where: { materialId: 'real0001' } });
    expect(photo.mimeType).toBe('image/png');
    const shown = await http().get(`/materials/files/${photo.token}`).expect(200);
    expect(shown.headers['content-type']).toBe('image/png');
    expect(shown.headers['content-disposition']).toMatch(/^inline/);
    expect(shown.headers['x-content-type-options']).toBe('nosniff');

    // Text (whatever it says) is text: stored as text/plain, and only ever downloaded.
    await up('text0001').field('type', 'doc').attach('file', page, { filename: 'page.docx', contentType: 'text/html' }).expect(202);
    const text = await prisma.materialFile.findFirstOrThrow({ where: { materialId: 'text0001' } });
    expect(text.mimeType).toBe('text/plain');
    const got = await http().get(`/materials/files/${text.token}`).expect(200);
    expect(got.headers['content-type']).toMatch(/^text\/plain/);
    expect(got.headers['content-disposition']).toMatch(/^attachment/);

    // A file stored before types were read from the bytes, with a type someone made up: read again when served.
    await prisma.materialFile.update({ where: { id: text.id }, data: { mimeType: 'text/html' } });
    const old = await http().get(`/materials/files/${text.token}`).expect(200);
    expect(old.headers['content-type']).toMatch(/^text\/plain/);
    expect(old.headers['content-disposition']).toMatch(/^attachment/);
    await prisma.materialFile.update({ where: { id: photo.id }, data: { mimeType: 'text/html', data: new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]) } });
    const unknown = await http().get(`/materials/files/${photo.token}`).expect(200);
    expect(unknown.headers['content-type']).toBe('application/octet-stream');
    expect(unknown.headers['content-disposition']).toMatch(/^attachment/);
    // The packs these uploads started finish (or fail) before the next test begins.
    await settled(as, 'real0001');
    await settled(as, 'text0001');
  });

  it('fails unreadable files without charging, and retries failures (70)', async () => {
    reset();
    const { as, token, sub } = await signIn();
    const before = await credits(sub);
    // Not a real PDF: reading fails for good, and the credit comes back.
    await http()
      .post('/materials/badpdf01')
      .set('Authorization', `Bearer ${token}`)
      .field('type', 'pdf')
      .attach('file', Buffer.from('%PDF-1.4\nnot really a pdf'), { filename: 'notes.pdf', contentType: 'application/pdf' })
      .expect(202);
    const bad = await settled(as, 'badpdf01');
    expect(bad).toMatchObject({ status: 'failed', error: { code: 'unreadable-file', retryable: false } });
    expect(await credits(sub)).toBe(before);
    await as.post('/materials/badpdf01/retry').expect(409);

    ai.fail = 1;
    await as.post('/materials/retry001', { type: 'text', text: NOTES }).expect(202);
    expect(await settled(as, 'retry001')).toMatchObject({
      status: 'failed',
      error: { code: 'ai-failed', retryable: true },
    });
    expect(await credits(sub)).toBe(before);
    await as.post('/materials/retry001/retry').expect(202);
    expect((await settled(as, 'retry001')).status).toBe('ready');
    expect(await credits(sub)).toBe(before - 1);
  });

  it('refuses with no credits, and checks the input', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/materials/short001', { type: 'text', text: 'Too short' }).expect(400);
    await as.post('/materials/vid00001', { type: 'video', url: 'https://vimeo.com/123' }).expect(400);
    await as.post('/materials/bad id!', { type: 'topic', topic: 'x' }).expect(400);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: 0 } });
    const broke = await as.post('/materials/nocred01', { type: 'topic', topic: 'Algebra' }).expect(402);
    expect(broke.body.reason).toBe('no-credits');
    expect(await prisma.material.count({ where: { userId: sub } })).toBe(0);
  });

  it('shows a pack interrupted by a restart as failed, with its credit back', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: { decrement: 1 } } });
    await prisma.material.create({
      data: {
        id: 'stuck001',
        userId: sub,
        title: 'Stuck',
        sourceType: 'topic',
        sourceLabel: 'Stuck',
        options: {},
        creditHeld: true,
        status: 'PROCESSING',
      },
    });
    await prisma.$executeRaw`UPDATE "Material" SET "updatedAt" = (now() at time zone 'utc') - interval '20 minutes' WHERE id = 'stuck001'`;
    const m = (await as.get('/materials/stuck001').expect(200)).body.material;
    expect(m).toMatchObject({ status: 'failed', error: { code: 'ai-failed', retryable: true } });
    expect(await credits(sub)).toBe(before);
  });
});

describe('credits are returned once, and a refunded pack is never also delivered', () => {
  const spends = (userId: string) => prisma.creditEntry.count({ where: { userId, reason: 'spend' } });

  it('deleting a pack that is being made stops the job and doesn’t return its credit', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    const release = holdAi();
    await as.post('/materials/gone0001', { type: 'text', text: NOTES }).expect(202);
    // The AI has been asked: money is being spent.
    await until(() => ai.calls.length === 1, 'the AI call');
    expect(await prisma.material.findUniqueOrThrow({ where: { id: 'gone0001' } })).toMatchObject({ spendStarted: true, creditHeld: true });
    await as.delete('/materials/gone0001').expect(200);
    expect(await credits(sub)).toBe(before - 1);
    expect(await spends(sub)).toBe(1);

    // The job finds the pack gone before its next step, and stops: nothing more is asked of the AI.
    release();
    await pause(300);
    expect(ai.stages).toEqual([]);
    expect(await prisma.material.count({ where: { id: 'gone0001' } })).toBe(0);
    expect(await credits(sub)).toBe(before - 1);
    expect(await spends(sub)).toBe(1);
    expect(await prisma.coinTransaction.count({ where: { userId: sub, reason: 'study-pack:gone0001' } })).toBe(0);
  });

  it('deleting a pack before its job has spent anything returns the credit, once', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: { decrement: 1 } } });
    await prisma.material.create({
      data: { id: 'early001', userId: sub, title: 'Early', sourceType: 'topic', sourceLabel: 'Early', options: {}, creditHeld: true, status: 'PROCESSING' },
    });
    await Promise.all([as.delete('/materials/early001').expect(200), as.delete('/materials/early001').expect(200), as.delete('/materials/early001').expect(200)]);
    expect(await credits(sub)).toBe(before);
    expect(await spends(sub)).toBe(0);
  });

  it('returns the credit once when a pack fails from several places at once', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    await prisma.user.update({ where: { id: sub }, data: { aiCredits: { decrement: 1 } } });
    await prisma.material.create({
      data: { id: 'twice001', userId: sub, title: 'Stuck', sourceType: 'topic', sourceLabel: 'Stuck', options: {}, creditHeld: true, status: 'PROCESSING' },
    });
    await prisma.$executeRaw`UPDATE "Material" SET "updatedAt" = (now() at time zone 'utc') - interval '20 minutes' WHERE id = 'twice001'`;
    // The app's list, the pack's own page and a retry all notice the interrupted pack at the same moment.
    await Promise.all([as.get('/materials/twice001'), as.get('/materials/twice001'), as.get('/materials'), as.get('/materials/twice001'), as.get('/materials')]);
    expect(await prisma.material.findUniqueOrThrow({ where: { id: 'twice001' } })).toMatchObject({ status: 'FAILED', creditHeld: false });
    expect(await credits(sub)).toBe(before);
  });

  it('doesn’t hand over a pack that failed and was refunded while its job was still running', async () => {
    reset();
    const { as, sub } = await signIn();
    const before = await credits(sub);
    const release = holdAi();
    await as.post('/materials/late0001', { type: 'text', text: NOTES }).expect(202);
    await until(() => ai.calls.length === 1, 'the AI call');
    // The job looks dead (no sign of life for 20 minutes): the pack is failed and its credit returned.
    await prisma.$executeRaw`UPDATE "Material" SET "updatedAt" = (now() at time zone 'utc') - interval '20 minutes' WHERE id = 'late0001'`;
    expect((await as.get('/materials/late0001').expect(200)).body.material.status).toBe('failed');
    expect(await credits(sub)).toBe(before);

    // The job wasn't dead after all, and finishes: the refunded pack stays failed, with nothing delivered.
    release();
    await pause(400);
    const after = await prisma.material.findUniqueOrThrow({ where: { id: 'late0001' } });
    expect(after).toMatchObject({ status: 'FAILED', creditHeld: false });
    expect(after.content).toBeNull();
    expect(await credits(sub)).toBe(before);
    expect(await spends(sub)).toBe(0);
    // Trying again is a new, paid, making.
    await as.post('/materials/late0001/retry').expect(202);
    expect((await settled(as, 'late0001')).status).toBe('ready');
    expect(await credits(sub)).toBe(before - 1);
    expect(await spends(sub)).toBe(1);
  });
});

describe('the study library', () => {
  it('syncs only what changed, organises, and deletes (84–87)', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/materials/lib00001', { type: 'text', text: NOTES }).expect(202);
    await as.post('/materials/lib00002', { type: 'topic', topic: 'Algebra' }).expect(202);
    await settled(as, 'lib00001');
    await settled(as, 'lib00002');

    const first = (await as.get('/materials').expect(200)).body;
    expect(first.ids).toEqual(['lib00002', 'lib00001']);
    expect(first.materials).toHaveLength(2);
    // Changes in the second before a sync are sent again so none slip through; after that, quiet.
    await new Promise((r) => setTimeout(r, 1100));
    const quiet = (await as.get(`/materials?since=${first.serverTime}`).expect(200)).body;
    await new Promise((r) => setTimeout(r, 1100));
    expect((await as.get(`/materials?since=${quiet.serverTime}`)).body.materials).toEqual([]);

    const edited = await as
      .patch('/materials/lib00001', { title: 'Renamed', folder: 'Exams', tags: ['waec'], saved: true, offline: true })
      .expect(200);
    expect(edited.body.material).toMatchObject({
      title: 'Renamed',
      folder: 'Exams',
      tags: ['waec'],
      saved: true,
      offline: true,
    });
    const next = (await as.get(`/materials?since=${quiet.serverTime}`).expect(200)).body;
    expect(next.materials.map((m: { id: string }) => m.id)).toEqual(['lib00001']);

    await as.delete('/materials/lib00002').expect(200);
    expect((await as.get(`/materials?since=${next.serverTime}`)).body.ids).toEqual(['lib00001']);
    await as.get('/materials/lib00002').expect(404);

    const other = await signIn({ email: 'tunde@example.com' });
    await other.as.get('/materials/lib00001').expect(404);
    await other.as.patch('/materials/lib00001', { title: 'Mine now' }).expect(404);
    expect((await other.as.get('/materials')).body.ids).toEqual([]);
    expect(await prisma.material.count({ where: { userId: sub } })).toBe(1);
  });

  it('marks quizzes on the server and rewards them (78–81)', async () => {
    reset();
    const { as } = await signIn();
    await as.post('/materials/quiz0001', { type: 'text', text: NOTES }).expect(202);
    await settled(as, 'quiz0001');
    const settings = { count: 2, difficulty: 'mixed', types: ['mcq', 'tf'], timed: false };
    const res = await as
      .post('/materials/quiz0001/attempts', { questionIds: ['q1', 'q2'], answers: [1, 1], seconds: 40, settings })
      .expect(201);
    expect(res.body.attempt).toMatchObject({ score: 1, total: 2, answers: [1, 1], seconds: 40 });
    expect(res.body).toMatchObject({ xpEarned: 20, coinsEarned: 5 });
    expect(res.body.user.xp).toBeGreaterThan(0);
    const m = (await as.get('/materials/quiz0001')).body.material;
    expect(m.attempts).toHaveLength(1);
    expect(m.mastery).toBe(0.5);
    await as.post('/materials/quiz0001/attempts', { questionIds: ['nope'], answers: [0], settings }).expect(400);
    await as.post('/materials/quiz0001/attempts', { questionIds: ['q1'], answers: [0, 1], settings }).expect(400);
  });

  it('spaces flashcard reviews (76)', async () => {
    reset();
    const { as } = await signIn();
    await as.post('/materials/cards001', { type: 'text', text: NOTES }).expect(202);
    await settled(as, 'cards001');
    const knew = (await as.post('/materials/cards001/cards/card1/review', { knewIt: true }).expect(200)).body.card;
    expect(knew).toMatchObject({ box: 1, reviews: 1 });
    expect(knew.dueAt).toBeGreaterThan(Date.now() + 23 * 3_600_000);
    const missed = (await as.post('/materials/cards001/cards/card1/review', { knewIt: false }).expect(200)).body.card;
    expect(missed).toMatchObject({ box: 0, reviews: 2 });
    expect((await as.get('/materials/cards001')).body.material.cards.card1.reviews).toBe(2);
    await as.post('/materials/cards001/cards/nope/review', { knewIt: true }).expect(404);
  });

  it('draws a diagram for 1 credit, stored in the database, once', async () => {
    reset();
    const { as, sub } = await signIn();
    await as.post('/materials/diag0001', { type: 'text', text: NOTES }).expect(202);
    await settled(as, 'diag0001');
    const before = await credits(sub);
    const drawn = await as.post('/materials/diag0001/diagram').expect(200);
    expect(drawn.body).toMatchObject({ image: expect.stringMatching(/^\/materials\/files\//), credits: before - 1 });
    expect((await http().get(drawn.body.image).expect(200)).headers['content-type']).toBe('image/jpeg');
    expect((await as.post('/materials/diag0001/diagram').expect(200)).body.credits).toBe(before - 1);
    expect((await as.get('/materials/diag0001')).body.material.image).toBe(drawn.body.image);
    // Deleting the pack deletes the drawing.
    await as.delete('/materials/diag0001').expect(200);
    await http().get(drawn.body.image).expect(404);
  });
});

describe('sharing a study pack (90)', () => {
  it('makes a view-only link on request, without quiz or scores, and can stop it', async () => {
    reset();
    const { as } = await signIn();
    await as
      .post('/materials/share001', {
        type: 'text',
        text: NOTES,
        options: { depth: 'Quick', difficulty: 'Beginner', outputs: ['summary', 'notes', 'quiz'] },
      })
      .expect(202);
    await settled(as, 'share001');
    // Not shared yet: there is no link to find.
    expect((await prisma.material.findUniqueOrThrow({ where: { id: 'share001' } })).shareToken).toBeNull();

    const first = (await as.post('/materials/share001/share').expect(200)).body;
    expect(first.token.length).toBeGreaterThanOrEqual(24);
    expect(first.url).toMatch(new RegExp(`/m/${first.token}$`));
    // Sharing again gives the same link.
    expect((await as.post('/materials/share001/share').expect(200)).body.token).toBe(first.token);

    // Anyone with the link sees the notes, never the quiz, scores or progress.
    const { body } = await http().get(`/shared/materials/${first.token}`).expect(200);
    expect(body.material).toMatchObject({ title: 'How cells make energy', subject: 'Biology' });
    expect(body.material.content.notes[0].heading).toBe('Respiration');
    expect(body.material.content.quiz).toBeUndefined();
    expect(body.material.mastery).toBeUndefined();
    expect(body.material.cards).toBeUndefined();

    // Someone else can't make a link for it.
    const other = await signIn({ email: 'friend@example.com', metadata: { name: 'Bola', consent: { terms: true, privacy: true, age: true, marketing: false } } });
    await other.as.post('/materials/share001/share').expect(404);

    // Stopping sharing turns the link off.
    await as.delete('/materials/share001/share').expect(200);
    await http().get(`/shared/materials/${first.token}`).expect(404);
    await http().get('/shared/materials/not-a-real-link').expect(404);
  });
});
