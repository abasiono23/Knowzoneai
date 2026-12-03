import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { conflict, notFound } from '../lib/errors.js';
import { uploadSelect, uploadUrl } from '../services/school-uploads.js';
import { schoolCard } from '../services/schools.js';
import { recordAction } from '../services/staff.js';

/**
 * The staff dashboard's queue for what students and lecturers share on course-code pages: uploads the
 * automatic check held, and any that people reported. Staff open the file, then approve or remove it.
 * Mounted inside the admin router, behind its staff check.
 */
export const adminSchoolsRouter = Router();

const PAGE = 50;
/** What needs a decision: held uploads, and live ones with reports. */
const WAITING: Prisma.SchoolUploadWhereInput = { OR: [{ status: 'held' }, { status: 'live', reports: { gt: 0 } }] };

/** How many uploads are waiting for staff, for the dashboard's counts. */
export const uploadsWaiting = () => prisma.schoolUpload.count({ where: WAITING });

const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  status: z.enum(['waiting', 'live', 'held', 'removed', 'all']).default('waiting'),
});

adminSchoolsRouter.get('/admin/school-uploads', async (req, res) => {
  const { page, status } = Query.parse(req.query);
  const where = status === 'waiting' ? WAITING : status === 'all' ? {} : { status };
  const [rows, total] = await Promise.all([
    prisma.schoolUpload.findMany({
      where,
      orderBy: [{ reports: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        ...uploadSelect,
        user: { select: { id: true, email: true, name: true, role: true } },
        reportList: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { reason: true, details: true, createdAt: true, user: { select: { email: true } } },
        },
      },
    }),
    prisma.schoolUpload.count({ where }),
  ]);
  const base = `${req.protocol}://${req.get('host')}`;
  res.json({
    items: rows.map(({ token, sha256: _hash, reportList, ...u }) => ({
      ...u,
      schoolName: schoolCard(u.schoolId)?.short ?? u.schoolId,
      // Held files open only for their uploader and for staff: this link is signed for the next hour.
      url: uploadUrl({ token, status: u.status }, base, true),
      reportList: reportList.map((r) => ({ reason: r.reason, details: r.details, at: r.createdAt, by: r.user.email })),
    })),
    total,
    pageSize: PAGE,
  });
});

const Decision = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }),
  z.object({ action: z.literal('remove'), reason: z.string().trim().min(3).max(300) }),
]);

/**
 * Approve: the upload is shown (again) and its reports are closed. Remove: it disappears for everyone and
 * the file is deleted; the row stays, so the same file can't simply be shared again.
 */
adminSchoolsRouter.post('/admin/school-uploads/:id', async (req, res) => {
  const body = Decision.parse(req.body);
  const id = String(req.params.id);
  const found = await prisma.schoolUpload.findUnique({ where: { id }, select: { id: true, courseCode: true, schoolId: true, status: true } });
  if (!found) throw notFound('No such upload');
  // A removed upload's file is gone: it can't come back.
  if (found.status === 'removed') throw conflict('This upload was removed and its file deleted', 'removed');
  if (body.action === 'approve') {
    await prisma.$transaction([
      prisma.schoolUploadReport.deleteMany({ where: { uploadId: id } }),
      prisma.schoolUpload.update({
        where: { id },
        data: { status: 'live', heldFor: null, reports: 0, removedBy: null, removedReason: null },
      }),
    ]);
  } else {
    await prisma.schoolUpload.update({
      where: { id },
      data: {
        status: 'removed',
        data: new Uint8Array(),
        removedBy: req.user!.email,
        removedReason: body.reason,
      },
    });
  }
  await recordAction(
    req.user!.email,
    body.action === 'approve' ? 'approved school upload' : 'removed school upload',
    `${id} (${found.schoolId} ${found.courseCode})${body.action === 'remove' ? `: ${body.reason}` : ''}`,
  );
  res.json({ ok: true });
});
