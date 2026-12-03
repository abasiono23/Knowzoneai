import { randomBytes } from 'node:crypto';

import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';

import { prisma } from '../db.js';
import { AppError, notFound } from '../lib/errors.js';
import { mergeSettings, settingsOf } from '../services/account.js';
import { restrictionOf } from '../services/help.js';
import { requestLanguage } from '../services/language.js';
import {
  checkUpload,
  fileType,
  MAX_UPLOAD_BYTES,
  opensInline,
  REPORT_REASONS,
  REPORTS_PER_HOUR,
  REPORTS_TO_HOLD,
  sha256,
  toPublicUpload,
  UPLOAD_KINDS,
  UPLOADS_PER_DAY,
  uploadSelect,
  validHeldAccess,
} from '../services/school-uploads.js';
import {
  courseOf,
  findCourses,
  findSchools,
  hasCourse,
  materialFor,
  normaliseCode,
  notesFor,
  programmePage,
  schoolCard,
  SchoolId,
  schoolNamed,
  schoolPage,
  notesView,
  searchSchools,
} from '../services/schools.js';
import { me, optionalAuth, requireAuth } from '../services/sessions.js';
import { isStaff } from '../services/staff.js';

/**
 * Schools and course codes: find your school, its programmes and each course code, with Knowzone's notes,
 * free textbooks and videos that fit, the school's own course page, and what students and lecturers have
 * shared. Reading is public, like the book shelves; sharing, reporting and "my school" need an account.
 */
export const schoolsRouter = Router();

// Lists and pages are read from files in memory, but they're open to people not signed in.
const readLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  keyGenerator: (req) => req.userId ?? ipKeyGenerator(req.ip ?? ''),
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Slow down a little — try again in a minute.', reason: 'rate-limited' },
});
// Each upload is stored and checked: a per-minute cap on top of the daily one.
const writeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 6,
  keyGenerator: (req) => req.userId ?? 'anon',
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Slow down a little — try again in a minute.', reason: 'rate-limited' },
});

const base = (req: Request) => `${req.protocol}://${req.get('host')}`;
const Param = z.object({ school: SchoolId, code: z.string().trim().min(2).max(24).transform(normaliseCode) });
const school = (req: Request) => SchoolId.parse(req.params.school);

// ─── My school (saved in the account's settings) ──────────────────────────────

schoolsRouter.use(['/me/school'], requireAuth);

/** What "Your school" shows: the saved school and programme, or a suggestion from the onboarding answer. */
function mySchool(req: Request) {
  const user = me(req);
  const saved = settingsOf(user).school ?? null;
  const card = saved && schoolCard(saved.id);
  const programme = card && saved?.programme ? programmePage(saved.id, saved.programme)?.programme : null;
  const typed = (user.personalization as { institution?: string } | null)?.institution ?? '';
  return {
    school: card ?? null,
    programme: programme ? { id: programme.id, name: programme.name, award: programme.award } : null,
    // Typed a listed school's name in onboarding: one tap makes it theirs.
    suggestion: card ? null : schoolNamed(typed),
  };
}

schoolsRouter.get('/me/school', (req, res) => {
  res.json(mySchool(req));
});

const Mine = z.object({ school: SchoolId, programme: z.string().trim().max(80).optional() });

schoolsRouter.post('/me/school', async (req, res) => {
  const user = me(req);
  const input = Mine.parse(req.body);
  const card = schoolCard(input.school);
  if (!card) throw notFound('School not found');
  if (input.programme && !programmePage(input.school, input.programme)) throw notFound('Programme not found');
  const before = settingsOf(user).school;
  // Choosing the school again keeps the programme already chosen there.
  const programme = input.programme ?? (before?.id === input.school ? before.programme : undefined);
  const settings = mergeSettings(settingsOf(user), { school: { id: input.school, ...(programme && { programme }) } });
  // The profile's school line follows, unless the student wrote their own.
  req.user = await prisma.user.update({
    where: { id: user.id },
    data: { settings, ...(!user.school && { school: card.name.slice(0, 80) }) },
  });
  res.json(mySchool(req));
});

schoolsRouter.delete('/me/school', async (req, res) => {
  const user = me(req);
  const settings = mergeSettings(settingsOf(user), { school: null });
  req.user = await prisma.user.update({ where: { id: user.id }, data: { settings } });
  res.json(mySchool(req));
});

// ─── Finding a school, a programme and a course code ──────────────────────────

const Find = z.object({
  q: z.string().trim().max(80).default(''),
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((c) => c.toUpperCase())
    .optional(),
});

/** Schools by name and country, with how many programmes each lists. */
schoolsRouter.get('/schools', readLimiter, (req, res) => {
  const { q, country } = Find.parse(req.query);
  res.json(findSchools(q, country));
});

/** Schools and course codes across every school, for the app's main search. */
schoolsRouter.get('/schools/search', readLimiter, (req, res) => {
  const { q } = Find.parse(req.query);
  res.json(searchSchools(q));
});

schoolsRouter.get('/schools/:school', readLimiter, (req, res) => {
  const page = schoolPage(school(req));
  if (!page) throw notFound('School not found');
  res.json(page);
});

/** A course code or title within one school. */
schoolsRouter.get('/schools/:school/courses', readLimiter, (req, res) => {
  const found = findCourses(school(req), Find.parse(req.query).q);
  if (!found) throw notFound('School not found');
  res.json(found);
});

schoolsRouter.get('/schools/:school/programmes/:programme', readLimiter, (req, res) => {
  const page = programmePage(school(req), String(req.params.programme).slice(0, 80));
  if (!page) throw notFound('Programme not found');
  res.json(page);
});

/**
 * A course code's page: Knowzone's notes (when written), free textbooks and videos that fit its title and
 * outline, and the school's own course page. Uploads are a separate call, since they change.
 */
schoolsRouter.get('/schools/:school/courses/:code', readLimiter, (req, res) => {
  const { school: id, code } = Param.parse(req.params);
  const found = courseOf(id, code);
  if (!found) throw notFound('Course not found');
  const notes = notesFor(id, found.course.code);
  const material = materialFor(found.course, requestLanguage(req));
  const listed = [
    ...material.books.flatMap((b) => (b.readUrl ? [b.readUrl] : [])),
    ...material.videos.map((v) => `https://www.youtube.com/watch?v=${v.youtubeId}`),
  ];
  res.json({ ...found, notes: notes && notesView(notes, listed), ...material });
});

// ─── Uploads by students and lecturers ────────────────────────────────────────

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
/** The file, with a clear answer (not a 500) when it's over the size limit. */
const uploadFile = (req: Request, res: Response, next: NextFunction) =>
  upload.single('file')(req, res, (err?: unknown) =>
    next(
      (err as { code?: string } | undefined)?.code === 'LIMIT_FILE_SIZE'
        ? new AppError(413, 'That file is too big. Files up to 20 MB work.', 'file-too-large')
        : err,
    ),
  );

async function reportedBy(userId: string | undefined, ids: string[]) {
  if (!userId || !ids.length) return new Set<string>();
  const rows = await prisma.schoolUploadReport.findMany({
    where: { userId, uploadId: { in: ids } },
    select: { uploadId: true },
  });
  return new Set(rows.map((r) => r.uploadId));
}

/** What's been shared for a course code, newest first. People see their own uploads whatever their state. */
schoolsRouter.get('/schools/:school/courses/:code/uploads', readLimiter, optionalAuth, async (req, res) => {
  const { school: id, code } = Param.parse(req.params);
  if (!hasCourse(id, code)) throw notFound('Course not found');
  const userId = req.user?.id;
  const rows = await prisma.schoolUpload.findMany({
    where: {
      schoolId: id,
      courseCode: code,
      OR: [{ status: 'live' }, ...(userId ? [{ userId }] : [])],
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: uploadSelect,
  });
  const reported = await reportedBy(
    userId,
    rows.map((r) => r.id),
  );
  res.json({
    uploads: rows.map((r) => toPublicUpload(r, base(req), userId ? { id: userId, reported } : undefined)),
    limits: { maxBytes: MAX_UPLOAD_BYTES, perDay: UPLOADS_PER_DAY },
  });
});

const NewUpload = z.object({
  title: z.string().trim().min(3, 'Give it a title of at least 3 characters').max(120),
  kind: z.enum(UPLOAD_KINDS, 'Choose what kind of material this is'),
  // Multipart fields arrive as text. Nothing is stored without it.
  rights: z.literal('true', 'Confirm that you created this or have permission to share it'),
});

/**
 * Share a file for a course code: multipart with `file`, `title`, `kind` and `rights=true`. It's checked
 * before the answer comes back, and is `live` (everyone sees it) or `held` (waiting for staff).
 */
schoolsRouter.post(
  '/schools/:school/courses/:code/uploads',
  requireAuth,
  writeLimiter,
  uploadFile,
  async (req, res) => {
    const user = me(req);
    const { school: id, code } = Param.parse(req.params);
    if (!hasCourse(id, code)) throw notFound('Course not found');
    if (restrictionOf(user)?.limits?.includes('sharing'))
      throw new AppError(403, 'Sharing is turned off on your account for now.', 'restricted');
    const input = NewUpload.parse(req.body);
    const file = req.file;
    if (!file?.size) throw new AppError(400, 'Choose a file to share', 'invalid');
    const mimeType = fileType(file.buffer, file.originalname);
    if (!mimeType)
      throw new AppError(415, 'Share a PDF, a picture (JPG, PNG, WebP) or a Word or PowerPoint file', 'unsupported-file');
    const today = await prisma.schoolUpload.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } },
    });
    if (today >= UPLOADS_PER_DAY)
      throw new AppError(429, 'You’ve shared a lot today. Try again tomorrow.', 'rate-limited');
    const hash = sha256(file.buffer);
    const same = await prisma.schoolUpload.findFirst({
      where: { schoolId: id, courseCode: code, sha256: hash, status: { not: 'removed' } },
      select: { id: true },
    });
    if (same) throw new AppError(409, 'This file has already been shared for this course', 'exists');
    // The same file removed by staff before doesn't come back by being shared again.
    const removed = await prisma.schoolUpload.findFirst({
      where: { sha256: hash, status: 'removed', removedBy: { not: null } },
      select: { id: true },
    });
    const checked = removed
      ? ({ status: 'held', heldFor: 'copyright' } as const)
      : await checkUpload({ title: input.title, file: file.buffer, mimeType });
    const created = await prisma.schoolUpload.create({
      data: {
        token: randomBytes(24).toString('base64url'),
        schoolId: id,
        courseCode: code,
        userId: user.id,
        title: input.title,
        kind: input.kind,
        fileName: file.originalname.replace(/[\\/\0-\x1f]/g, '_').slice(-120),
        mimeType,
        size: file.size,
        sha256: hash,
        data: new Uint8Array(file.buffer),
        rightsAt: new Date(),
        status: checked.status,
        ...(checked.status === 'held' && { heldFor: checked.heldFor }),
      },
      select: uploadSelect,
    });
    res.status(201).json({ upload: toPublicUpload(created, base(req), { id: user.id, reported: new Set() }) });
  },
);

/** Whether the request is signed in as the person who shared the file, or as staff. */
async function uploaderOrStaff(req: Request, res: Response, uploaderId: string) {
  await optionalAuth(req, res, () => {});
  if (!req.user) return false;
  return req.user.id === uploaderId || (await isStaff(req));
}

/**
 * The file itself, by its unguessable link. Gone once the upload is removed. While it is held (waiting
 * for staff), it opens only for the person who shared it and for staff: by the signed link the API gives
 * those two, or with their sign-in. For everyone else a held file doesn't exist.
 */
schoolsRouter.get('/schools/uploads/files/:token', readLimiter, async (req, res) => {
  const token = String(req.params.token);
  const file = await prisma.schoolUpload.findUnique({
    where: { token },
    select: { status: true, mimeType: true, fileName: true, userId: true },
  });
  if (!file || file.status === 'removed') throw notFound('File not found');
  const held = file.status === 'held';
  if (held && !validHeldAccess(token, req.query.e, req.query.k) && !(await uploaderOrStaff(req, res, file.userId)))
    throw notFound('File not found');
  const stored = await prisma.schoolUpload.findUnique({ where: { token }, select: { data: true } });
  if (!stored) throw notFound('File not found');
  const name = encodeURIComponent(file.fileName);
  res
    .set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `${opensInline(file.mimeType) ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
      // A held file is never kept by a browser or a proxy: it may be removed, or approved, at any time.
      'Cache-Control': held ? 'private, no-store' : 'private, max-age=3600',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
    })
    .send(Buffer.from(stored.data));
});

const UploadId = z.string().regex(/^[a-z0-9]{10,40}$/, 'Invalid id');
const Report = z.object({
  reason: z.enum(REPORT_REASONS, 'Choose a reason'),
  details: z.string().trim().max(1000).default(''),
});

/**
 * Report an upload. It joins the staff queue at once; when several people have reported it, it's taken
 * down until staff have looked. Reporting twice changes the first report.
 */
schoolsRouter.post('/schools/uploads/:id/report', requireAuth, writeLimiter, async (req, res) => {
  const user = me(req);
  const id = UploadId.parse(req.params.id);
  const input = Report.parse(req.body);
  const target = await prisma.schoolUpload.findUnique({ where: { id }, select: { id: true, status: true, userId: true } });
  if (!target || target.status === 'removed') throw notFound('Upload not found');
  if (target.userId === user.id) throw new AppError(400, 'This is your own upload. You can delete it instead.', 'own');
  const recent = await prisma.schoolUploadReport.count({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3_600_000) } },
  });
  if (recent >= REPORTS_PER_HOUR)
    throw new AppError(429, 'You’ve sent a lot of reports this hour. Try again a little later.', 'rate-limited');
  await prisma.schoolUploadReport.upsert({
    where: { uploadId_userId: { uploadId: id, userId: user.id } },
    create: { uploadId: id, userId: user.id, ...input },
    update: input,
  });
  const reports = await prisma.schoolUploadReport.count({ where: { uploadId: id } });
  const hold = reports >= REPORTS_TO_HOLD && target.status === 'live';
  await prisma.schoolUpload.update({
    where: { id },
    data: { reports, ...(hold && { status: 'held', heldFor: 'reports' }) },
  });
  res.json({ ok: true });
});

/** Take back something you shared. */
schoolsRouter.delete('/schools/uploads/:id', requireAuth, async (req, res) => {
  const { count } = await prisma.schoolUpload.deleteMany({
    where: { id: UploadId.parse(req.params.id), userId: me(req).id },
  });
  if (!count) throw notFound('Upload not found');
  res.json({ ok: true });
});
