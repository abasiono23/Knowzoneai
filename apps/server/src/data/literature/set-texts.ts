/**
 * Prescribed Literature-in-English set texts for the Nigerian exams (JAMB UTME, WAEC/WASSCE, NECO),
 * on the 2026–2030 harmonised cycle, plus a shelf of public-domain classics students also read.
 *
 * IMPORTANT — verify against the official syllabi before each exam cycle. The exam boards publish the
 * authoritative lists; the third-party sites they're copied from disagree on a few titles, and the
 * boards rotate texts. This file is a best-effort starting list; `exams` on each entry is a hint, not
 * a guarantee. What is NOT a guess is the copyright status (`publicDomain`), which is a legal fact and
 * drives what the app may do with each text.
 *
 * How the app uses each entry:
 *  - publicDomain: true  → the full text is free to host. The build (scripts/literature-build.ts)
 *    resolves it on Project Gutenberg (via the Gutendex API, by title + author) and turns it into a
 *    readable Literature course. No licence needed; `free: true` so no "buy" link is shown.
 *  - publicDomain: false → the work is still in copyright. We NEVER host the text. The course holds
 *    only Knowzone's own study guide (summary, themes, characters, sample questions) and a
 *    "where to buy" link built by services/buy-links.ts from `free: false` (Amazon + Jumia, with our
 *    affiliate tag). To SELL a copy we'd need a distribution licence from the publisher — buying a
 *    copy does not grant the right to redistribute it.
 */

export type Exam = 'JAMB' | 'WAEC' | 'NECO';
export type Genre = 'prose' | 'drama' | 'poetry';
export type Origin = 'african' | 'non-african';

export type SetText = {
  /** Stable course id, kebab-case. */
  id: string;
  title: string;
  authors: string[];
  genre: Genre;
  origin: Origin;
  /** Which exams list it (a hint — confirm against the official syllabus). */
  exams: Exam[];
  /** Legal fact: is the work in the public domain (safe to host in full)? */
  publicDomain: boolean;
  /** For public-domain works: a title/author query Gutendex can resolve to the Gutenberg text. */
  gutenbergQuery?: string;
  /** For in-copyright works: who to approach for a distribution licence, and an ISBN for buy links. */
  publisher?: string;
  isbn?: string;
  /** First publication / cycle note, shown in the course. */
  note?: string;
};

/**
 * The 2026–2030 set texts. Copyright status is set from the author's death year (life + 70 in most of
 * the world; a work is public domain once the author has been dead 70+ years, i.e. died before ~1956).
 */
export const SET_TEXTS: SetText[] = [
  // ─── Drama ──────────────────────────────────────────────────────────────────
  {
    id: 'antony-and-cleopatra',
    title: 'Antony and Cleopatra',
    authors: ['William Shakespeare'],
    genre: 'drama',
    origin: 'non-african',
    exams: ['JAMB', 'WAEC', 'NECO'],
    publicDomain: true,
    gutenbergQuery: 'Antony and Cleopatra Shakespeare',
    note: 'Non-African drama. Shakespeare (d. 1616) — public domain.',
  },
  {
    id: 'othello',
    title: 'Othello',
    authors: ['William Shakespeare'],
    genre: 'drama',
    origin: 'non-african',
    exams: ['JAMB', 'WAEC'],
    publicDomain: true,
    gutenbergQuery: 'Othello Shakespeare',
    note: 'Appears on some lists for the cycle. Public domain.',
  },
  {
    id: 'the-marriage-of-anansewa',
    title: 'The Marriage of Anansewa',
    authors: ['Efua T. Sutherland'],
    genre: 'drama',
    origin: 'african',
    exams: ['JAMB', 'WAEC', 'NECO'],
    publicDomain: false,
    publisher: 'Pearson Education / Longman',
    note: 'African drama. In copyright — study guide + buy link only.',
  },
  {
    id: 'harvest-of-corruption',
    title: 'Harvest of Corruption',
    authors: ['Frank Ogodo Ogbeche'],
    genre: 'drama',
    origin: 'african',
    exams: ['JAMB'],
    publicDomain: false,
    publisher: 'Longman',
    note: 'African drama (appears on some JAMB lists). In copyright.',
  },
  {
    id: 'an-inspector-calls',
    title: 'An Inspector Calls',
    authors: ['J. B. Priestley'],
    genre: 'drama',
    origin: 'non-african',
    exams: ['WAEC', 'NECO'],
    publicDomain: false,
    publisher: 'Penguin / Heinemann',
    note: 'Priestley d. 1984 — in copyright until ~2054.',
  },
  {
    id: 'a-man-for-all-seasons',
    title: 'A Man for All Seasons',
    authors: ['Robert Bolt'],
    genre: 'drama',
    origin: 'non-african',
    exams: ['WAEC', 'NECO'],
    publicDomain: false,
    publisher: 'Bloomsbury / Heinemann',
    note: 'Bolt d. 1995 — in copyright.',
  },

  // ─── Prose ───────────────────────────────────────────────────────────────────
  {
    id: 'so-the-path-does-not-die',
    title: 'So the Path Does Not Die',
    authors: ['Pede Hollist'],
    genre: 'prose',
    origin: 'african',
    exams: ['JAMB', 'WAEC', 'NECO'],
    publicDomain: false,
    publisher: 'Langaa RPCIG',
    note: 'African prose. In copyright.',
  },
  {
    id: 'the-life-changer',
    title: 'The Life Changer',
    authors: ['Khadija Abubakar Jega'],
    genre: 'prose',
    origin: 'african',
    exams: ['JAMB'],
    publicDomain: false,
    publisher: 'Nelson / Literamed',
    note: 'A recent JAMB compulsory novel on some cycles. In copyright.',
  },
  {
    id: 'to-kill-a-mockingbird',
    title: 'To Kill a Mockingbird',
    authors: ['Harper Lee'],
    genre: 'prose',
    origin: 'non-african',
    exams: ['WAEC', 'NECO'],
    publicDomain: false,
    publisher: 'Penguin / Random House',
    isbn: '9780099549482',
    note: 'Lee d. 2016 — in copyright.',
  },
  {
    id: 'native-son',
    title: 'Native Son',
    authors: ['Richard Wright'],
    genre: 'prose',
    origin: 'non-african',
    exams: ['NECO'],
    publicDomain: false,
    publisher: 'Vintage / Harper',
    note: 'Wright d. 1960 — in copyright.',
  },

  // ─── Poetry (non-African) ─────────────────────────────────────────────────────
  {
    id: 'she-walks-in-beauty',
    title: 'She Walks in Beauty',
    authors: ['George Gordon, Lord Byron'],
    genre: 'poetry',
    origin: 'non-african',
    exams: ['JAMB', 'WAEC'],
    publicDomain: true,
    gutenbergQuery: 'Hebrew Melodies Byron',
    note: 'Byron (d. 1824) — public domain.',
  },
  {
    id: 'the-nuns-priests-tale',
    title: "The Nun's Priest's Tale",
    authors: ['Geoffrey Chaucer'],
    genre: 'poetry',
    origin: 'non-african',
    exams: ['JAMB'],
    publicDomain: true,
    gutenbergQuery: 'Canterbury Tales Chaucer',
    note: 'Chaucer (d. 1400) — public domain.',
  },

  // ─── Poetry (African & modern — in copyright) ─────────────────────────────────
  {
    id: 'once-upon-a-time',
    title: 'Once Upon a Time',
    authors: ['Gabriel Okara'],
    genre: 'poetry',
    origin: 'african',
    exams: ['JAMB', 'WAEC'],
    publicDomain: false,
    note: 'Okara d. 2019 — in copyright. Study guide only.',
  },
  {
    id: 'not-my-business',
    title: 'Not My Business',
    authors: ['Niyi Osundare'],
    genre: 'poetry',
    origin: 'african',
    exams: ['JAMB', 'WAEC'],
    publicDomain: false,
    note: 'Osundare (living) — in copyright. Study guide only.',
  },
  {
    id: 'still-i-rise',
    title: 'Still I Rise',
    authors: ['Maya Angelou'],
    genre: 'poetry',
    origin: 'non-african',
    exams: ['WAEC', 'NECO'],
    publicDomain: false,
    note: 'Angelou d. 2014 — in copyright. Study guide only.',
  },
  {
    id: 'digging',
    title: 'Digging',
    authors: ['Seamus Heaney'],
    genre: 'poetry',
    origin: 'non-african',
    exams: ['WAEC', 'NECO'],
    publicDomain: false,
    note: 'Heaney d. 2013 — in copyright. Study guide only.',
  },
];

/**
 * A shelf of public-domain literary classics students commonly read (and which have appeared on past
 * cycles). All are free to host in full — resolved on Project Gutenberg by the build.
 */
export const PUBLIC_DOMAIN_CLASSICS: SetText[] = [
  { id: 'wuthering-heights', title: 'Wuthering Heights', authors: ['Emily Brontë'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Wuthering Heights Bronte' },
  { id: 'jane-eyre', title: 'Jane Eyre', authors: ['Charlotte Brontë'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Jane Eyre Bronte' },
  { id: 'pride-and-prejudice', title: 'Pride and Prejudice', authors: ['Jane Austen'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Pride and Prejudice Austen' },
  { id: 'great-expectations', title: 'Great Expectations', authors: ['Charles Dickens'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Great Expectations Dickens' },
  { id: 'oliver-twist', title: 'Oliver Twist', authors: ['Charles Dickens'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Oliver Twist Dickens' },
  { id: 'the-adventures-of-huckleberry-finn', title: 'The Adventures of Huckleberry Finn', authors: ['Mark Twain'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Adventures of Huckleberry Finn Twain' },
  { id: 'the-great-gatsby', title: 'The Great Gatsby', authors: ['F. Scott Fitzgerald'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Great Gatsby Fitzgerald' },
  { id: 'frankenstein', title: 'Frankenstein', authors: ['Mary Shelley'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Frankenstein Shelley' },
  { id: 'heart-of-darkness', title: 'Heart of Darkness', authors: ['Joseph Conrad'], genre: 'prose', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Heart of Darkness Conrad' },
  { id: 'the-importance-of-being-earnest', title: 'The Importance of Being Earnest', authors: ['Oscar Wilde'], genre: 'drama', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Importance of Being Earnest Wilde' },
  { id: 'romeo-and-juliet', title: 'Romeo and Juliet', authors: ['William Shakespeare'], genre: 'drama', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Romeo and Juliet Shakespeare' },
  { id: 'macbeth', title: 'Macbeth', authors: ['William Shakespeare'], genre: 'drama', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Macbeth Shakespeare' },
  { id: 'hamlet', title: 'Hamlet', authors: ['William Shakespeare'], genre: 'drama', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Hamlet Shakespeare' },
  { id: 'julius-caesar', title: 'Julius Caesar', authors: ['William Shakespeare'], genre: 'drama', origin: 'non-african', exams: [], publicDomain: true, gutenbergQuery: 'Julius Caesar Shakespeare' },
];

/** Everything the build walks: prescribed set texts first, then the classics shelf. */
export const ALL_TEXTS: SetText[] = [...SET_TEXTS, ...PUBLIC_DOMAIN_CLASSICS];
