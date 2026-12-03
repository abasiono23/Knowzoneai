/**
 * What an uploaded study file really is, read from its bytes: never from its name or from the type the
 * app (or anyone posting to the API) says it is. The answer is what gets stored and what the file is
 * served as, so a web page named notes.docx can't come back from this server as a web page.
 */
export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type StudyFileType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'
  | 'image/heif'
  | typeof DOCX
  | 'text/plain';

const starts = (file: Buffer, ...bytes: number[]) => bytes.every((b, i) => file[i] === b);
const ascii = (file: Buffer, from: number, to: number) => file.subarray(from, to).toString('latin1');

/** iPhone photos: an ISO media file whose brand says HEIC or HEIF. */
function heic(file: Buffer): 'image/heic' | 'image/heif' | null {
  if (file.length < 12 || ascii(file, 4, 8) !== 'ftyp') return null;
  const brand = ascii(file, 8, 12);
  if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'].includes(brand)) return 'image/heic';
  if (['mif1', 'msf1', 'heif'].includes(brand)) return 'image/heif';
  return null;
}

/**
 * Plain text: no control bytes (which every binary format has early on). Whatever the text says, it is
 * stored as text/plain and only ever downloaded, never opened as a page.
 */
function plainText(file: Buffer) {
  if (!file.length) return false;
  for (const b of file.subarray(0, 64 * 1024)) if (b < 9 || (b > 13 && b < 32)) return false;
  return true;
}

/** Null for anything that isn't a PDF, a photo, a Word (.docx) file or plain text. */
export function studyFileType(file: Buffer): StudyFileType | null {
  if (file.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  if (starts(file, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(file, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (ascii(file, 0, 4) === 'RIFF' && ascii(file, 8, 12) === 'WEBP') return 'image/webp';
  const photo = heic(file);
  if (photo) return photo;
  // A Word file is a zip with a word/ folder inside.
  if (starts(file, 0x50, 0x4b, 0x03, 0x04)) return file.includes('word/') ? DOCX : null;
  return plainText(file) ? 'text/plain' : null;
}

/** PDFs and pictures open in the browser; anything else is only ever downloaded. */
export const opensInBrowser = (mimeType: string) =>
  mimeType === 'application/pdf' || ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(mimeType);
