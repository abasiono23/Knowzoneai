import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

// The open-textbook index (data/open-texts/, built by scripts/open-texts-build.ts) is read by the
// study-guide writer, so its shape is fixed; and because Knowzone has paid plans, only licences that
// allow commercial use and adaptation may ever appear in it.
const ROOT = resolve(import.meta.dirname, '../data/open-texts');
const CHUNKS = join(ROOT, 'chunks');
/** CC BY and CC BY-SA (any version), CC0 and public domain. Nothing with NC or ND can match. */
const ALLOWED = /^(CC BY( \d\.\d)?|CC BY-SA( \d\.\d)?|CC0( 1\.0)?|Public domain)$/;
const ALLOWED_URL = /^https:\/\/creativecommons\.org\/(licenses\/(by|by-sa)\/(\d\.\d\/)?|publicdomain\/(zero|mark)\/1\.0\/)/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Chapter = { id: string; title: string; url: string; keywords: string[] };
type Book = { id: string; title: string; url: string; publisher: string; licence: string; licenceUrl: string; subjects: string[]; chapters: Chapter[] };
type Chunk = { book: string; chapter: string; url: string; licence: string; sections: { title: string; text: string }[] };

// The folder is kept out of git (175 MB, rebuilt by the script), so a fresh checkout has nothing to check.
const PRESENT = existsSync(join(ROOT, 'index.json'));
const index = (PRESENT ? JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8')) : { updated: '', books: [] }) as {
  updated: string;
  books: Book[];
};
const keys = (o: object) => Object.keys(o).sort().join(',');

describe.skipIf(!PRESENT)('open textbook index', () => {
  it('has the agreed shape', () => {
    expect(keys(index)).toBe('books,updated');
    expect(index.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(index.books.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    for (const book of index.books) {
      expect(keys(book), book.id).toBe('chapters,id,licence,licenceUrl,publisher,subjects,title,url');
      expect(book.id).toMatch(ID);
      expect(ids.has(book.id), `two books called ${book.id}`).toBe(false);
      ids.add(book.id);
      expect(book.title.trim().length, book.id).toBeGreaterThan(1);
      expect(book.publisher.trim().length, book.id).toBeGreaterThan(1);
      expect(book.url, book.id).toMatch(/^https:\/\/\S+$/);
      expect(book.subjects.length, book.id).toBeGreaterThan(0);
      for (const subject of book.subjects) expect(subject, book.id).toMatch(ID);
      expect(book.chapters.length, book.id).toBeGreaterThan(0);
      const chapters = new Set<string>();
      for (const chapter of book.chapters) {
        expect(keys(chapter), `${book.id}/${chapter.id}`).toBe('id,keywords,title,url');
        expect(chapter.id, book.id).toMatch(ID);
        expect(chapters.has(chapter.id), `${book.id} has two chapters called ${chapter.id}`).toBe(false);
        chapters.add(chapter.id);
        expect(chapter.title.trim().length, `${book.id}/${chapter.id}`).toBeGreaterThan(0);
        expect(chapter.url, `${book.id}/${chapter.id}`).toMatch(/^https:\/\/\S+$/);
        expect(Array.isArray(chapter.keywords) && chapter.keywords.length > 0, `${book.id}/${chapter.id} has no keywords`).toBe(true);
        for (const word of chapter.keywords) expect(typeof word === 'string' && word === word.toLowerCase() && word.trim() === word && word.length >= 3, `${book.id}/${chapter.id}: "${word}"`).toBe(true);
      }
    }
  });

  it('only holds books under CC BY, CC BY-SA, CC0 or public domain', () => {
    for (const book of index.books) {
      expect(book.licence, book.id).toMatch(ALLOWED);
      expect(book.licence, book.id).not.toMatch(/NC|ND|non-?commercial|no ?deriv/i);
      expect(book.licenceUrl, book.id).toMatch(ALLOWED_URL);
      expect(book.licenceUrl, book.id).not.toMatch(/-nc|-nd/);
    }
  });

  it('has a well-formed chunk file for every chapter', () => {
    for (const book of index.books)
      for (const chapter of book.chapters) {
        const file = join(CHUNKS, book.id, `${chapter.id}.json`);
        expect(existsSync(file), `missing ${book.id}/${chapter.id}.json`).toBe(true);
        const chunk = JSON.parse(readFileSync(file, 'utf8')) as Chunk;
        const where = `${book.id}/${chapter.id}`;
        expect(keys(chunk), where).toBe('book,chapter,licence,sections,url');
        expect(chunk.book, where).toBe(book.id);
        expect(chunk.chapter, where).toBe(chapter.id);
        expect(chunk.url, where).toBe(chapter.url);
        expect(chunk.licence, where).toMatch(ALLOWED);
        expect(chunk.sections.length, where).toBeGreaterThan(0);
        for (const section of chunk.sections) {
          expect(keys(section), where).toBe('text,title');
          expect(section.title.trim().length, where).toBeGreaterThan(0);
          expect(section.text.trim().length, where).toBeGreaterThan(0);
          // "Under about 4,000 characters": the builder cuts at 4,000.
          expect(section.text.length, `${where}: ${section.title}`).toBeLessThanOrEqual(4000);
          expect(/<script\b|<style\b|<img\b[^>]*src=|<\/div>\s*<div/i.test(section.text) && !book.subjects.includes('computer-science'), `${where}: markup left in "${section.title}"`).toBe(false);
        }
      }
  });

  it('has no chunk file the index does not point to', () => {
    const books = new Map(index.books.map((b) => [b.id, new Set(b.chapters.map((c) => `${c.id}.json`))]));
    for (const dir of readdirSync(CHUNKS)) {
      expect(books.has(dir), `chunks/${dir} is not a book in the index`).toBe(true);
      for (const file of readdirSync(join(CHUNKS, dir))) expect(books.get(dir)?.has(file), `chunks/${dir}/${file} is not in the index`).toBe(true);
    }
  });
});
