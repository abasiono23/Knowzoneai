/**
 * The shape of the open-university directory (data/schools/) and of the Knowzone notes written per
 * course code (data/school-notes/). scripts/schools-build.ts writes these files and
 * test/schools-data.test.ts checks every one of them against these schemas.
 */
import { z } from 'zod';

export const AWARDS = ['certificate', 'diploma', 'foundation', 'bachelor', 'postgraduate-diploma', 'master', 'doctorate'] as const;

const url = z.string().regex(/^https?:\/\/\S+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** As the university writes it, without spaces and in capitals ("CIT 101" is CIT101). */
const code = z.string().regex(/^[A-Z0-9][A-Z0-9.&-]{1,23}$/);

export const SchoolIndexEntry = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*-[a-z]{2}$/),
  name: z.string().min(3),
  short: z.string().min(2),
  country: z.string().min(2),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  website: url,
  open: z.literal(true),
  programmes: z.number().int().min(0),
  courses: z.number().int().min(0),
  updated: day,
});
export const SchoolIndex = z.array(SchoolIndexEntry);

export const Programme = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(2),
  award: z.enum(AWARDS),
  faculty: z.string().min(2).optional(),
  url: url.optional(),
  courses: z.array(code),
});

export const Course = z.strictObject({
  code,
  title: z.string().min(2).max(200),
  credits: z.number().positive().max(240).optional(),
  level: z.number().int().min(0).max(9000).optional(),
  semester: z.number().int().min(1).max(4).optional(),
  url: url.optional(),
  outline: z.array(z.string().min(2).max(120)).min(1).max(14).optional(),
  /** The university's own published course material: a link only, never a copy. */
  materialUrl: url.optional(),
  /** Who publishes it, and its licence where that matters ("NOUN e-Courseware"). */
  materialSource: z.string().min(3).optional(),
});

export const School = z.strictObject({
  id: SchoolIndexEntry.shape.id,
  name: z.string().min(3),
  short: z.string().min(2),
  country: z.string().min(2),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  website: url,
  catalogueUrl: url,
  updated: day,
  source: z.string().min(10),
  programmes: z.array(Programme),
  courses: z.array(Course),
});

export const Practice = z.strictObject({
  q: z.string().min(8),
  options: z.array(z.string().min(1)).min(3).max(5),
  answer: z.number().int().min(0),
  why: z.string().min(8),
});

export const SchoolNote = z.strictObject({
  code,
  school: SchoolIndexEntry.shape.id,
  title: z.string().min(2),
  summary: z.string().min(40),
  keyTopics: z.array(z.strictObject({ title: z.string().min(2), notes: z.string().min(300) })).min(3).max(8),
  practice: z.array(Practice).min(3).max(10),
  generated: day,
  model: z.string().min(2),
  checked: z.literal(true),
  /** What the note was written from: the course's published outline, or its title, level and programmes only. */
  basis: z.enum(['outline', 'title']).optional(),
});

export type SchoolIndexEntry = z.infer<typeof SchoolIndexEntry>;
export type Programme = z.infer<typeof Programme>;
export type Course = z.infer<typeof Course>;
export type School = z.infer<typeof School>;
export type SchoolNote = z.infer<typeof SchoolNote>;
