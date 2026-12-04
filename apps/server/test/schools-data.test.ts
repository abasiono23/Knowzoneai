import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { School, SchoolIndex, SchoolNote } from '../scripts/schools-schema.js';
import { SCHOOLS } from '../scripts/schools-list.js';

const DATA = resolve(import.meta.dirname, '../data/schools');
const NOTES = resolve(import.meta.dirname, '../data/school-notes');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as unknown;

const index = SchoolIndex.parse(json(join(DATA, 'index.json')));
const schools = index.map((entry) => ({ entry, school: School.parse(json(join(DATA, `${entry.id}.json`))) }));

describe('the open-university directory (data/schools)', () => {
  it('lists every school once, with the id the contract asks for', () => {
    expect(index.length).toBeGreaterThanOrEqual(30);
    expect(new Set(index.map((s) => s.id)).size).toBe(index.length);
    for (const s of index) expect(s.id.endsWith(`-${s.countryCode.toLowerCase()}`), s.id).toBe(true);
    expect(index.map((s) => s.id)).toEqual(SCHOOLS.map((s) => s.id));
    // Nothing in the folder but the index and one file per listed school.
    expect(readdirSync(DATA).sort()).toEqual(['index.json', ...index.map((s) => `${s.id}.json`)].sort());
  });

  it('has a file per school that fits the contract and agrees with the index', () => {
    for (const { entry, school } of schools) {
      expect({ id: school.id, name: school.name, short: school.short, country: school.country, countryCode: school.countryCode, website: school.website }, entry.id).toEqual({
        id: entry.id,
        name: entry.name,
        short: entry.short,
        country: entry.country,
        countryCode: entry.countryCode,
        website: entry.website,
      });
      expect(school.programmes.length, entry.id).toBe(entry.programmes);
      expect(school.courses.length, entry.id).toBe(entry.courses);
    }
  });

  it('never repeats a course code or a programme id, and programmes only name courses that are listed', () => {
    for (const { school } of schools) {
      const codes = school.courses.map((c) => c.code);
      expect(new Set(codes).size, `${school.id} codes`).toBe(codes.length);
      const ids = school.programmes.map((p) => p.id);
      expect(new Set(ids).size, `${school.id} programmes`).toBe(ids.length);
      const known = new Set(codes);
      for (const p of school.programmes) {
        expect(new Set(p.courses).size, `${school.id} ${p.id}`).toBe(p.courses.length);
        for (const c of p.courses) expect(known.has(c), `${school.id} ${p.id} ${c}`).toBe(true);
      }
    }
  });

  it('writes codes without spaces, in capitals, and keeps outlines to short topic phrases', () => {
    for (const { school } of schools)
      for (const c of school.courses) {
        expect(c.code, school.id).toBe(c.code.replace(/\s+/g, '').toUpperCase());
        expect(c.title.trim(), `${school.id} ${c.code}`).toBe(c.title);
        // An official description is sentences; ours are phrases.
        for (const phrase of c.outline ?? []) expect(phrase.split(/\s+/).length, `${school.id} ${c.code}: ${phrase}`).toBeLessThanOrEqual(14);
      }
  });

  it('has NOUN, the home market, with programmes, courses, levels and credits', () => {
    const noun = schools.find((s) => s.entry.id === 'noun-ng')!.school;
    expect(noun.courses.length).toBeGreaterThan(2500);
    expect(noun.programmes.filter((p) => p.courses.length > 0).length).toBeGreaterThan(40);
    for (const code of ['GST101', 'GST102', 'CIT104', 'MTH101', 'BIO101']) expect(noun.courses.some((c) => c.code === code), code).toBe(true);
    for (const c of noun.courses) expect(c.code, c.code).toMatch(/^[A-Z]{3}\d{3}$/);
    expect(noun.courses.filter((c) => c.credits && c.level).length).toBeGreaterThan(2000);
  });
});

describe('Knowzone notes per course code (data/school-notes)', () => {
  const folders = existsSync(NOTES) ? readdirSync(NOTES).filter((f) => !f.includes('.')) : [];
  // Thousands of files: each is read and parsed once, for both tests, and the tests get time to do it.
  const TIMEOUT = 240_000;
  type Note = ReturnType<typeof SchoolNote.parse>;
  const read = new Map<string, Note>();
  const noteIn = (id: string, file: string) => {
    const key = `${id}/${file}`;
    let note = read.get(key);
    if (!note) read.set(key, (note = SchoolNote.parse(json(join(NOTES, id, file)))));
    return note;
  };

  it('keeps notes only for listed schools and listed course codes', { timeout: TIMEOUT }, () => {
    for (const id of folders) {
      const school = schools.find((s) => s.entry.id === id)?.school;
      expect(school, id).toBeDefined();
      const codes = new Set(school!.courses.map((c) => c.code));
      for (const file of readdirSync(join(NOTES, id))) {
        const note = noteIn(id, file);
        expect(note.school, file).toBe(id);
        expect(codes.has(note.code), `${id}/${file}`).toBe(true);
        expect(file).toBe(`${note.code.replace(/[^A-Z0-9.&-]/g, '_')}.json`);
      }
    }
  });

  it('marks one right answer per practice question, and never points at an option by its letter', { timeout: TIMEOUT }, () => {
    for (const id of folders)
      for (const file of readdirSync(join(NOTES, id))) {
        const note = noteIn(id, file);
        for (const q of note.practice) {
          expect(q.answer, `${id}/${file}`).toBeLessThan(q.options.length);
          expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size, `${id}/${file}: ${q.q}`).toBe(q.options.length);
          expect(`${q.q} ${q.why}`, `${id}/${file}`).not.toMatch(/\b(option|choice)\s+\(?[A-D]\)?\b|\b(all|none) of the above\b/i);
        }
        if ('keyTopics' in note) for (const topic of note.keyTopics) expect(topic.notes.split(/\s+/).length, `${id}/${file}: ${topic.title}`).toBeGreaterThanOrEqual(60);
      }
  });

  it('writes study guides from sources it may use, names each with its licence, and says what each was written from', { timeout: TIMEOUT }, () => {
    for (const id of folders)
      for (const file of readdirSync(join(NOTES, id))) {
        const note = noteIn(id, file);
        if (!('format' in note)) continue;
        const at = `${id}/${file}`;
        for (const topic of note.topics) expect(topic.explanation.split(/\s+/).length, `${at}: ${topic.title}`).toBeGreaterThanOrEqual(190);
        // Only licences that allow paid use: CC BY, CC BY-SA, CC0, public domain. Never NC or ND,
        // and never the school's own course material.
        for (const s of note.sources) {
          expect(s.licence, at).toMatch(/^(CC BY( |-SA |$)|CC0|Public domain)/i);
          expect(s.licence, at).not.toMatch(/\b(NC|ND)\b/i);
          expect(s.url, at).not.toMatch(/nou\.edu\.ng/);
        }
        // "open" in the basis means an open source is named; a share-alike source passes its licence on.
        expect(note.basis.includes('open'), at).toBe(note.sources.length > 0);
        if (note.sources.some((s) => /BY-SA/i.test(s.licence))) expect(note.licence, at).toMatch(/BY-SA/i);
        expect(new Set(note.readings.map((r) => r.url)).size, at).toBe(note.readings.length);
      }
  });
});
