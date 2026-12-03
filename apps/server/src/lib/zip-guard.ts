import { inflateRawSync } from 'node:zlib';

/**
 * A look inside a zip file (a .docx is one) before anything unpacks it. A few kilobytes of zip can unpack
 * to gigabytes ("zip bomb") and take the server down with it, so a file is refused when what it says it
 * unpacks to is over 50 MB, or over 100 times its packed size. What it says is then checked: every entry
 * is unpacked here with a hard limit, so a file that lies about its sizes is refused as well.
 */
export const MAX_UNZIPPED_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_RATIO = 100;
const MAX_ENTRIES = 5000;

const EOCD = 0x06054b50;
const EOCD64 = 0x06064b50;
const EOCD64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

type Entry = { method: number; compressed: number; uncompressed: number; offset: number };

const u64 = (b: Buffer, at: number) => Number(b.readBigUInt64LE(at));

/** The entries listed in the zip's central directory (its table of contents), or null if it can't be read. */
export function zipEntries(file: Buffer): Entry[] | null {
  try {
    // The end record is the last thing in the file, but for a comment of up to 64 KB.
    let end = -1;
    for (let i = file.length - 22; i >= Math.max(0, file.length - 22 - 0xffff); i--)
      if (file.readUInt32LE(i) === EOCD) {
        end = i;
        break;
      }
    if (end < 0) return null;
    let count = file.readUInt16LE(end + 10);
    let size = file.readUInt32LE(end + 12);
    let start = file.readUInt32LE(end + 16);
    // Zip64: the real numbers are in a second end record.
    if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) {
      const locator = end - 20;
      if (locator < 0 || file.readUInt32LE(locator) !== EOCD64_LOCATOR) return null;
      const end64 = u64(file, locator + 8);
      if (end64 + 56 > file.length || file.readUInt32LE(end64) !== EOCD64) return null;
      count = u64(file, end64 + 32);
      size = u64(file, end64 + 40);
      start = u64(file, end64 + 48);
    }
    if (count > MAX_ENTRIES || start + size > file.length) return null;

    const entries: Entry[] = [];
    let at = start;
    for (let n = 0; n < count; n++) {
      if (at + 46 > file.length || file.readUInt32LE(at) !== CENTRAL) return null;
      const method = file.readUInt16LE(at + 10);
      let compressed = file.readUInt32LE(at + 20);
      let uncompressed = file.readUInt32LE(at + 24);
      const nameLength = file.readUInt16LE(at + 28);
      const extraLength = file.readUInt16LE(at + 30);
      const commentLength = file.readUInt16LE(at + 32);
      let offset = file.readUInt32LE(at + 42);
      // Zip64 sizes live in an extra field, in this order, each only when its 32-bit slot is all ones.
      const extraEnd = at + 46 + nameLength + extraLength;
      if (extraEnd > file.length) return null;
      for (let x = at + 46 + nameLength; x + 4 <= extraEnd; ) {
        const id = file.readUInt16LE(x);
        const length = file.readUInt16LE(x + 2);
        if (id === 0x0001) {
          let v = x + 4;
          if (uncompressed === 0xffffffff) ((uncompressed = u64(file, v)), (v += 8));
          if (compressed === 0xffffffff) ((compressed = u64(file, v)), (v += 8));
          if (offset === 0xffffffff) offset = u64(file, v);
        }
        x += 4 + length;
      }
      entries.push({ method, compressed, uncompressed, offset });
      at = extraEnd + commentLength;
    }
    return entries;
  } catch {
    return null;
  }
}

export type ZipVerdict = 'ok' | 'too-big' | 'unreadable';

/**
 * Whether a zip is safe to hand to a library that unpacks it.
 *  - too-big: it unpacks to over 50 MB, or over 100 times its packed size (as it says, or as it really does);
 *  - unreadable: not a zip whose table of contents can be read, or one whose entries don't unpack.
 */
export function checkZip(file: Buffer): ZipVerdict {
  const entries = zipEntries(file);
  if (!entries) return 'unreadable';
  const declared = entries.reduce((sum, e) => sum + e.uncompressed, 0);
  if (declared > MAX_UNZIPPED_BYTES || declared > Math.max(1, file.length) * MAX_ZIP_RATIO) return 'too-big';

  // What the table of contents says isn't proof: unpack each entry, never past what it declared.
  let unpacked = 0;
  for (const e of entries) {
    if (e.method === 0) {
      if (e.compressed !== e.uncompressed) return 'unreadable';
      unpacked += e.uncompressed;
      continue;
    }
    // Only "deflate" is used by Word files; anything else isn't one we read.
    if (e.method !== 8) return 'unreadable';
    try {
      if (e.offset + 30 > file.length || file.readUInt32LE(e.offset) !== LOCAL) return 'unreadable';
      const data = e.offset + 30 + file.readUInt16LE(e.offset + 26) + file.readUInt16LE(e.offset + 28);
      if (data + e.compressed > file.length) return 'unreadable';
      const out = inflateRawSync(file.subarray(data, data + e.compressed), { maxOutputLength: e.uncompressed + 1 });
      if (out.length !== e.uncompressed) return 'too-big';
      unpacked += out.length;
    } catch (err) {
      // Past the limit: the entry is bigger than it said.
      return (err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' ? 'too-big' : 'unreadable';
    }
    if (unpacked > MAX_UNZIPPED_BYTES) return 'too-big';
  }
  return 'ok';
}

/** The most pages of a PDF that are read for a study pack or a shared file's check. */
export const MAX_PDF_PAGES = 300;
/** Textbooks are whole books: more pages, but still not without end. */
export const MAX_TEXTBOOK_PAGES = 2000;
