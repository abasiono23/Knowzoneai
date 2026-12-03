import { deflateRawSync } from 'node:zlib';

import mammoth from 'mammoth';
import { describe, expect, it, vi } from 'vitest';

import { DOCX, opensInBrowser, studyFileType } from '../src/lib/file-type.js';
import { checkZip, MAX_PDF_PAGES, MAX_UNZIPPED_BYTES, zipEntries } from '../src/lib/zip-guard.js';
import { readSource, StudyError } from '../src/services/study-ai.js';
import { readTextbook } from '../src/services/textbooks.js';

// ─── Making files ─────────────────────────────────────────────────────────────

type Entry = { name: string; data: Buffer; /** What the zip claims this entry unpacks to, when it lies. */ claim?: number; store?: boolean };

/** A zip file, written by hand so a test can make one that lies about its sizes. */
function makeZip(entries: Entry[]) {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name);
    const packed = e.store ? e.data : deflateRawSync(e.data);
    const size = e.claim ?? e.data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(e.store ? 0 : 8, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(e.store ? 0 : 8, 10);
    head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(size, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    central.push(head, name);
    offset += 30 + name.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const paragraph = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
/** The smallest Word file mammoth reads. */
function makeDocx(text: string, extra: Entry[] = []) {
  return makeZip([
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
    },
    {
      name: 'word/document.xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(text)}</w:body></w:document>`,
      ),
    },
    ...extra,
  ]);
}

/** A PDF with one line of text on each page. */
function makePdf(pages: string[]) {
  const objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids: string[] = [];
  for (const text of pages) {
    const content = `BT /F1 12 Tf 72 740 Td (${text}) Tj ET`;
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

const NOTES = 'Cells are the basic unit of life and mitochondria release energy from glucose. '.repeat(4);

// ─── Zip bombs ────────────────────────────────────────────────────────────────

describe('zip files are looked into before anything unpacks them', () => {
  it('passes an ordinary Word file, and mammoth reads it', async () => {
    const docx = makeDocx(NOTES);
    expect(zipEntries(docx)).toHaveLength(3);
    expect(checkZip(docx)).toBe('ok');
    expect((await mammoth.extractRawText({ buffer: docx })).value).toContain('mitochondria');
  });

  it('refuses one that unpacks to more than 50 MB', () => {
    // 60 MB of zeros packs to about 60 KB.
    const bomb = makeDocx(NOTES, [{ name: 'word/media/big.bin', data: Buffer.alloc(MAX_UNZIPPED_BYTES + 10 * 1024 * 1024) }]);
    expect(bomb.length).toBeLessThan(200 * 1024);
    expect(checkZip(bomb)).toBe('too-big');
  });

  it('refuses one that unpacks to more than 100 times its size, even under 50 MB', () => {
    const bomb = makeDocx(NOTES, [{ name: 'word/media/big.bin', data: Buffer.alloc(20 * 1024 * 1024) }]);
    expect(checkZip(bomb)).toBe('too-big');
  });

  it('refuses one that lies about its sizes: every entry is unpacked with a limit', () => {
    // The table of contents says 2,000 bytes; the entry really holds 4 MB.
    const liar = makeDocx(NOTES, [{ name: 'word/media/liar.bin', data: Buffer.alloc(4 * 1024 * 1024), claim: 2000 }]);
    const declared = zipEntries(liar)!.reduce((n, e) => n + e.uncompressed, 0);
    expect(declared).toBeLessThan(10_000);
    expect(checkZip(liar)).toBe('too-big');
  });

  it('refuses what isn’t a readable zip', () => {
    expect(checkZip(Buffer.from('PK\x03\x04 not really a zip'))).toBe('unreadable');
    expect(checkZip(Buffer.alloc(0))).toBe('unreadable');
    const cut = makeDocx(NOTES);
    expect(checkZip(cut.subarray(0, cut.length - 40))).toBe('unreadable');
  });

  it('never hands a bomb to mammoth when a study pack is made from a Word file', async () => {
    const spy = vi.spyOn(mammoth, 'extractRawText');
    const bomb = makeDocx(NOTES, [{ name: 'word/media/big.bin', data: Buffer.alloc(MAX_UNZIPPED_BYTES + 1024) }]);
    await expect(readSource('user', { type: 'doc', file: { data: bomb, mimeType: DOCX, name: 'notes.docx' } })).rejects.toMatchObject({
      code: 'unreadable-file',
    } satisfies Partial<StudyError>);
    expect(spy).not.toHaveBeenCalled();
    // A normal one still reads.
    const read = await readSource('user', { type: 'doc', file: { data: makeDocx(NOTES), mimeType: DOCX, name: 'notes.docx' } });
    expect(read.text).toContain('mitochondria');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

// ─── PDFs ─────────────────────────────────────────────────────────────────────

describe('PDF pages are capped', () => {
  it('reads the first 300 pages of a PDF for a study pack, and no further', async () => {
    const pdf = makePdf(Array.from({ length: MAX_PDF_PAGES + 5 }, (_, i) => `Page marker number ${i + 1} about cells and energy`));
    const read = await readSource('user', { type: 'pdf', file: { data: pdf, mimeType: 'application/pdf', name: 'long.pdf' } });
    expect(read.text).toContain('Page marker number 1 about');
    expect(read.text).toContain(`Page marker number ${MAX_PDF_PAGES} about`);
    expect(read.text).not.toContain(`Page marker number ${MAX_PDF_PAGES + 1} about`);
    expect(read.text).not.toContain(`Page marker number ${MAX_PDF_PAGES + 5} about`);
  }, 60_000);

  it('still reads every page of an ordinary textbook', async () => {
    const book = await readTextbook(makePdf(Array.from({ length: 12 }, (_, i) => `Chapter ${i + 1}: this page has more than forty characters of text on it.`)));
    expect(book.pages).toHaveLength(12);
    expect(book.pages[11]).toContain('Chapter 12');
  });
});

// ─── File types from bytes ────────────────────────────────────────────────────

describe('what a file is comes from its bytes', () => {
  it('names PDFs, photos, Word files and text, and nothing else', () => {
    expect(studyFileType(makePdf(['Hello']))).toBe('application/pdf');
    expect(studyFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('image/jpeg');
    expect(studyFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe('image/png');
    expect(studyFileType(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]))).toBe('image/webp');
    expect(studyFileType(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(8)]))).toBe('image/heic');
    expect(studyFileType(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmif1'), Buffer.alloc(8)]))).toBe('image/heif');
    expect(studyFileType(makeDocx(NOTES))).toBe(DOCX);
    expect(studyFileType(Buffer.from('Plain notes about cells.\nSecond line.'))).toBe('text/plain');
    // An old .doc, a program, a zip that isn't a Word file, a video, an empty file.
    expect(studyFileType(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]))).toBeNull();
    expect(studyFileType(Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00]))).toBeNull();
    expect(studyFileType(makeZip([{ name: 'evil.html', data: Buffer.from('<script>alert(1)</script>') }]))).toBeNull();
    expect(studyFileType(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(8)]))).toBeNull();
    expect(studyFileType(Buffer.alloc(0))).toBeNull();
  });

  it('opens only pictures and PDFs in the browser', () => {
    expect(opensInBrowser('application/pdf')).toBe(true);
    expect(opensInBrowser('image/png')).toBe(true);
    for (const type of ['text/plain', 'text/html', DOCX, 'image/svg+xml', 'application/octet-stream']) expect(opensInBrowser(type)).toBe(false);
  });
});
