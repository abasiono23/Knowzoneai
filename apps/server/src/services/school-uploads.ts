import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

import { config } from '../config.js';
import type { SchoolUpload, User } from '../generated/prisma/client.js';
import { checkZip, MAX_PDF_PAGES } from '../lib/zip-guard.js';
import { flaggedAny, flaggedImage } from './moderation.js';
import { shortName } from './users.js';

/**
 * Study material students and lecturers share for a course code: lecture notes, past questions,
 * handouts and assignments, as a PDF, a picture or a document. Files are kept in the database and served
 * by an unguessable link, like study pack files. Each one passes an automatic check before anyone else
 * sees it (one the check can't read waits for staff instead), anyone signed in can report one, and staff
 * remove what shouldn't be there.
 */
export const UPLOAD_KINDS = ['notes', 'past-questions', 'handout', 'assignment'] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];
export const REPORT_REASONS = ['copyright', 'wrong-course', 'inappropriate', 'spam', 'other'] as const;

/** Lecture notes and past papers are a few megabytes; scans of a whole handout can be more. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const UPLOADS_PER_DAY = 10;
export const REPORTS_PER_HOUR = 20;
/** This many people reporting an upload takes it down until staff have looked. */
export const REPORTS_TO_HOLD = 3;

const OFFICE = {
  doc: 'application/msword',
  ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

const starts = (file: Buffer, ...bytes: number[]) => bytes.every((b, i) => file[i] === b);

/**
 * What a file really is, read from its first bytes rather than its name or the type the app sent: a file
 * named notes.pdf that isn't a PDF is refused. Null for anything that isn't a PDF, picture or document.
 */
export function fileType(file: Buffer, fileName: string): string | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  if (file.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  if (starts(file, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(file, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (file.subarray(0, 4).toString('latin1') === 'RIFF' && file.subarray(8, 12).toString('latin1') === 'WEBP')
    return 'image/webp';
  // Word and PowerPoint: the old formats share one container, the new ones are zip files.
  if (starts(file, 0xd0, 0xcf, 0x11, 0xe0) && (ext === 'doc' || ext === 'ppt')) return OFFICE[ext];
  if (starts(file, 0x50, 0x4b, 0x03, 0x04)) {
    if (ext === 'docx' && file.includes('word/')) return OFFICE.docx;
    if (ext === 'pptx' && file.includes('ppt/')) return OFFICE.pptx;
  }
  return null;
}

/** PDFs and pictures open in the browser; documents download. */
export const opensInline = (mimeType: string) => mimeType === 'application/pdf' || mimeType.startsWith('image/');

export const sha256 = (file: Buffer) => createHash('sha256').update(file).digest('hex');

const within = <T>(work: Promise<T>, ms: number) =>
  Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms).unref())]);

/** The opening text of a PDF or Word file, for the check. Empty for pictures, scans and files that don't read. */
async function openingText(file: Buffer, mimeType: string): Promise<string> {
  try {
    if (mimeType === 'application/pdf') {
      const parser = new PDFParse({ data: new Uint8Array(file) });
      try {
        const read = await within(parser.getText({ first: Math.min(5, MAX_PDF_PAGES) }), 15_000);
        return (read?.text ?? '').slice(0, 20_000);
      } finally {
        await parser.destroy().catch(() => {});
      }
    }
    if (mimeType === OFFICE.docx) {
      // A zip that unpacks to far more than it weighs is never unpacked: it waits for staff, unread.
      if (checkZip(file) !== 'ok') return '';
      const read = await within(mammoth.extractRawText({ buffer: file }), 15_000);
      return (read?.value ?? '').slice(0, 20_000);
    }
  } catch {
    // Scanned, protected or damaged: nothing to read, so the check goes on without it.
  }
  return '';
}

/** A publisher's notice at the front of a file: the sign of a scanned or copied textbook. */
const PUBLISHER_NOTICE =
  /all rights reserved|no part of this (publication|book|work) may be|\bISBN(?:-1[03])?[\s:]*[\d-]{10,}|unauthori[sz]ed (reproduction|copying|distribution)/i;

/** Less text than this in a file's opening pages is a scan, a slide of pictures or an empty file: nothing was really read. */
const MIN_CHECKED_CHARS = 200;

export type UploadCheck = { status: 'live' } | { status: 'held'; heldFor: 'safety' | 'copyright' | 'unchecked' };

/**
 * The automatic check an upload passes before others see it. Nothing goes live unchecked:
 *  - a picture is looked at by the safety check (the free moderation endpoint reads pictures too), with its title;
 *  - a PDF or Word (.docx) file with text has its title and opening pages read by the safety check, and is
 *    held if it opens with a publisher's copyright notice, since the uploader probably can't share it;
 *  - a file the check can't read (a scanned PDF with no text, an old .doc, a PowerPoint) is held for staff;
 *  - if the check itself fails (the moderation service is down, or no key is set), the file is held too.
 * Held uploads wait in the staff queue; only the person who shared one, and staff, can open it meanwhile.
 */
export async function checkUpload(input: { title: string; file: Buffer; mimeType: string }): Promise<UploadCheck> {
  try {
    if (input.mimeType.startsWith('image/'))
      return (await flaggedImage(input.file, input.mimeType, input.title)) ? { status: 'held', heldFor: 'safety' } : { status: 'live' };
    // Old Word files and PowerPoints: nothing here reads them.
    if (input.mimeType !== 'application/pdf' && input.mimeType !== OFFICE.docx) return { status: 'held', heldFor: 'unchecked' };
    const text = await openingText(input.file, input.mimeType);
    const parts = [input.title];
    for (let i = 0; i < text.length; i += 5000) parts.push(text.slice(i, i + 5000));
    if (await flaggedAny(parts)) return { status: 'held', heldFor: 'safety' };
    if (PUBLISHER_NOTICE.test(text)) return { status: 'held', heldFor: 'copyright' };
    if (text.trim().length < MIN_CHECKED_CHARS) return { status: 'held', heldFor: 'unchecked' };
    return { status: 'live' };
  } catch (e) {
    console.warn('Upload check failed, held for staff:', e instanceof Error ? e.message : e);
    return { status: 'held', heldFor: 'unchecked' };
  }
}

// A held file opens only for the person who shared it and for staff. The app and the staff dashboard open
// files as plain links (a browser tab can't send the sign-in token), so the link they are given carries a
// short-lived signature instead: made only for those two, and useless for any other file or after an hour.
const LINK_KEY = createHmac('sha256', config.DATABASE_URL).update('knowzone:held-upload-links:v1').digest();
const HELD_LINK_MS = 60 * 60_000;
const sign = (token: string, expires: number) => createHmac('sha256', LINK_KEY).update(`${token}.${expires}`).digest('base64url');

/** The query string that opens a held file for the next hour. */
export function heldAccess(token: string, now = Date.now()) {
  const expires = now + HELD_LINK_MS;
  return `e=${expires}&k=${sign(token, expires)}`;
}

export function validHeldAccess(token: string, e: unknown, k: unknown, now = Date.now()) {
  const expires = Number(e);
  if (typeof k !== 'string' || !Number.isSafeInteger(expires) || expires < now || expires > now + HELD_LINK_MS) return false;
  const given = Buffer.from(k);
  const wanted = Buffer.from(sign(token, expires));
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Where an upload's file is: nowhere once removed; while held, a signed link, and only for `allowed`. */
export function uploadUrl(u: { token: string; status: string }, base: string, allowed: boolean) {
  if (u.status === 'removed') return null;
  const url = `${base}/schools/uploads/files/${u.token}`;
  if (u.status !== 'held') return url;
  return allowed ? `${url}?${heldAccess(u.token)}` : null;
}

type Row = Omit<SchoolUpload, 'data'> & { user: Pick<User, 'name' | 'role'> & { teacherVerified?: boolean } };

/** An upload as the app shows it. Who shared it is their short name, and whether they teach. */
export function toPublicUpload(u: Row, base: string, viewer?: { id: string; reported: Set<string> }) {
  const mine = viewer?.id === u.userId;
  return {
    id: u.id,
    title: u.title,
    kind: u.kind as UploadKind,
    fileName: u.fileName,
    mimeType: u.mimeType,
    size: u.size,
    // A removed file is gone; a held one opens only for the person who shared it.
    url: uploadUrl(u, base, mine),
    by: shortName(u.user.name),
    lecturer: u.user.role === 'teacher' && u.user.teacherVerified === true,
    createdAt: u.createdAt.getTime(),
    mine,
    reported: viewer?.reported.has(u.id) ?? false,
    status: u.status as 'live' | 'held' | 'removed',
    ...(mine && u.heldFor && { heldFor: u.heldFor }),
  };
}

/** Everything but the file itself. */
export const uploadSelect = {
  id: true,
  token: true,
  schoolId: true,
  courseCode: true,
  userId: true,
  title: true,
  kind: true,
  fileName: true,
  mimeType: true,
  size: true,
  sha256: true,
  rightsAt: true,
  status: true,
  heldFor: true,
  reports: true,
  removedBy: true,
  removedReason: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { name: true, role: true, teacherVerified: true } },
} as const;
