import { createHash } from 'node:crypto';

import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

import type { SchoolUpload, User } from '../generated/prisma/client.js';
import { flagged } from './moderation.js';
import { shortName } from './users.js';

/**
 * Study material students and lecturers share for a course code: lecture notes, past questions,
 * handouts and assignments, as a PDF, a picture or a document. Files are kept in the database and served
 * by an unguessable link, like study pack files. Each one passes an automatic check before anyone else
 * sees it, anyone signed in can report one, and staff remove what shouldn't be there.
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
        const read = await within(parser.getText({ first: 5 }), 15_000);
        return (read?.text ?? '').slice(0, 20_000);
      } finally {
        await parser.destroy().catch(() => {});
      }
    }
    if (mimeType === OFFICE.docx) {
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

/**
 * The automatic check an upload passes before others see it. It reads the title and, where the file has
 * text, its opening pages:
 *  - anything the safety check flags (the free moderation endpoint, when a key is set) is held;
 *  - a file that opens with a publisher's copyright notice is held, since the uploader probably can't share it.
 * Held uploads wait in the staff queue. Pictures and scans have no text to read, so they pass on their
 * type and size alone, and rely on reports.
 */
export async function checkUpload(input: {
  title: string;
  file: Buffer;
  mimeType: string;
}): Promise<{ status: 'live' } | { status: 'held'; heldFor: 'safety' | 'copyright' }> {
  const text = await openingText(input.file, input.mimeType);
  const unsafe = await flagged(`${input.title}\n${text.slice(0, 6000)}`).catch(() => false);
  if (unsafe) return { status: 'held', heldFor: 'safety' };
  if (PUBLISHER_NOTICE.test(text)) return { status: 'held', heldFor: 'copyright' };
  return { status: 'live' };
}

type Row = Omit<SchoolUpload, 'data'> & { user: Pick<User, 'name' | 'role'> };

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
    url: u.status === 'removed' ? null : `${base}/schools/uploads/files/${u.token}`,
    by: shortName(u.user.name),
    lecturer: u.user.role === 'teacher',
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
  user: { select: { name: true, role: true } },
} as const;
