import { Router, type Response } from 'express';
import { z } from 'zod';

import { notFound } from '../lib/errors.js';
import {
  allCountries,
  booksFor,
  country,
  courseBooksFor,
  readerBook,
  readerHosts,
  streamsFor,
  subjectsFor,
  visibleBooks,
  WORLD,
  type Country,
} from '../services/books.js';
import { buyLinks } from '../services/buy-links.js';

/**
 * "Check out your books" (secondary school): a country's classes and streams (for the questions),
 * the subjects for a class and stream with how many textbooks each has, and a subject's textbooks.
 * Public: the lists are the same for everyone.
 */
export const booksRouter = Router();

/**
 * `region`: the student's country (ISO code), which decides the shops prescribed books can be bought
 * from. Without it, the book list's own country.
 */
const Region = z.string().regex(/^[A-Za-z]{2}$/).optional().catch(undefined);
const Query = z.object({ level: z.string(), stream: z.string().optional(), region: Region });

function shelves(res: Response, c: Country, level: string, stream?: string) {
  if (!c.levels.some((l) => l.id === level)) throw notFound('Class not found');
  res.json({
    subjects: subjectsFor(c, level, stream).map((s) => {
      const list = booksFor(c, s.id, level);
      return {
        id: s.id,
        name: s.name,
        books: list.length,
        free: list.filter((b) => b.free).length,
      };
    }),
  });
}

function subject(res: Response, c: Country, id: string, level: string, region?: string) {
  const s = c.subjects.find((x) => x.id === id && x.levels.includes(level));
  if (!s) throw notFound('Subject not found');
  const books = booksFor(c, id, level).map(({ sources: _s, notes: _n, countryOnly: _c, placements, ...b }) => ({
    ...b,
    levels: placements.find((p) => p.subject === id)!.levels,
    // Where to buy a prescribed book (affiliate links); empty until the shops' tags are set.
    buy: buyLinks(b, region ?? (c.country === WORLD ? null : c.country)),
  }));
  // `classes`: what app versions before countries read.
  res.json({
    subject: id,
    name: s.name,
    books: books.map((b) => ({ ...b, classes: b.levels })),
  });
}

/** Which countries have their own books, and how many. */
booksRouter.get('/books/countries', (_req, res) => {
  res.json({
    countries: [...allCountries().values()].map((c) => {
      const books = visibleBooks(c.books);
      return { id: c.country, name: c.name, books: books.length, free: books.filter((b) => b.free).length };
    }),
  });
});

/** A country's classes, and the streams students choose from in each. */
booksRouter.get('/books/countries/:country', (req, res) => {
  const c = country(String(req.params.country));
  res.json({
    country: c.country,
    name: c.name,
    levels: c.levels.map((l) => ({
      ...l,
      streams: streamsFor(c, l.id).map(({ id, name }) => ({ id, name })),
    })),
  });
});

// The first app versions (Nigeria only) used ?class= and these paths.
const Legacy = z.object({ class: z.string(), stream: z.string().optional(), region: Region });
booksRouter.get('/books/secondary', (req, res) => {
  const q = Legacy.parse(req.query);
  shelves(res, country('ng'), q.class, q.stream);
});
booksRouter.get('/books/secondary/:subject', (req, res) => {
  const q = Legacy.parse(req.query);
  subject(res, country('ng'), String(req.params.subject), q.class, q.region);
});

booksRouter.get('/books/countries/:country/shelves', (req, res) => {
  const q = Query.parse(req.query);
  shelves(res, country(String(req.params.country)), q.level, q.stream);
});
booksRouter.get('/books/countries/:country/subjects/:subject', (req, res) => {
  const q = Query.parse(req.query);
  subject(res, country(String(req.params.country)), String(req.params.subject), q.level, q.region);
});

/**
 * A university, polytechnic or college course's textbooks (the same in every country), ordered for
 * the student's stage. Unknown courses (typed in by the student) simply have none yet.
 */
const CourseQuery = z.object({ stage: z.string().optional(), region: Region });
booksRouter.get('/books/courses/:course', (req, res) => {
  const course = String(req.params.course);
  const q = CourseQuery.parse(req.query);
  const books = courseBooksFor(course, q.stage).map(
    ({ book: { sources: _s, notes: _n, placements: _p, ...b }, levels }) => ({
      ...b,
      levels,
      buy: buyLinks(b, q.region),
    }),
  );
  res.json({ course, books, free: books.filter((b) => b.free).length });
});

/**
 * Where a free book is read, for the app's reader. The reader is given only a book's id and asks here for
 * its address: an address in a link is never opened, so a crafted link can't make the app show another
 * site as if it were a book. `hosts` are the only sites the reader may show.
 */
booksRouter.get('/books/reader/:id', (req, res) => {
  const book = readerBook(String(req.params.id).slice(0, 200));
  if (!book) throw notFound('This book can’t be read here');
  res.set('Cache-Control', 'public, max-age=300').json({ book, hosts: readerHosts() });
});
