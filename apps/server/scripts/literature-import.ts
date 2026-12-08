/**
 * Loads the generated "Literature in English" courses (prisma/seed/courses/generated-literature/*.json,
 * written by scripts/literature-build.ts) into the database. Mirrors the upsert used by
 * scripts/import-courses.ts: each course is replaced in one transaction so learners never see half a
 * course. Safe to run again.
 *
 *   npm run lit:import                       # all generated literature courses
 *   npm run lit:import -- --only=macbeth
 *
 * Requires DATABASE_URL (unlike lit:build, which only writes repo files). Run lit:build first.
 */
import 'dotenv/config';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { prisma } from '../src/db.js';
import { Prisma } from '../src/generated/prisma/client.js';

type Lesson = {
  slug: string;
  title: string;
  kind: string;
  minutes: number;
  summary: string;
  content: Record<string, unknown>;
};
type Module = { id: string; title: string; summary: string; lessons: Lesson[] };
type Course = {
  id: string;
  title: string;
  subtitle: string;
  subjectId: string;
  level: string;
  emoji: string;
  colors: string[];
  description: string;
  outcomes: string[];
  requirements: string[];
  exams: string[];
  tags: string[];
  featured: boolean;
  position: number;
  published: boolean;
  source: Record<string, unknown>;
  modules: Module[];
};

const DIR = resolve(import.meta.dirname, '../prisma/seed/courses/generated-literature');
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const only = arg('only')?.split(',').map((s) => s.trim()).filter(Boolean);

/** Replaces one course and all its modules/lessons in a single transaction. */
async function saveCourse(c: Course) {
  await prisma.$transaction(
    async (tx) => {
      const data = {
        title: c.title,
        subtitle: c.subtitle,
        subjectId: c.subjectId,
        level: c.level,
        emoji: c.emoji,
        colors: c.colors,
        description: c.description,
        outcomes: c.outcomes,
        requirements: c.requirements,
        exams: c.exams,
        tags: c.tags,
        featured: !!c.featured,
        position: c.position,
        published: c.published ?? true,
        source: c.source as Prisma.InputJsonValue,
      };
      await tx.course.upsert({ where: { id: c.id }, create: { id: c.id, ...data }, update: data });
      await tx.courseLesson.deleteMany({ where: { courseId: c.id } });
      await tx.courseModule.deleteMany({ where: { courseId: c.id } });
      await tx.courseModule.createMany({
        data: c.modules.map((m, i) => ({ id: m.id, courseId: c.id, position: i, title: m.title, summary: m.summary })),
      });
      let pos = 0;
      for (const m of c.modules)
        await tx.courseLesson.createMany({
          data: m.lessons.map((l) => ({
            id: `${c.id}/${l.slug}`,
            courseId: c.id,
            moduleId: m.id,
            position: pos++,
            title: l.title,
            kind: l.kind,
            minutes: l.minutes,
            summary: l.summary,
            content: l.content as Prisma.InputJsonValue,
          })),
        });
    },
    { maxWait: 60_000, timeout: 600_000 },
  );
}

async function main() {
  if (!existsSync(DIR)) {
    console.error(`No generated literature courses at ${DIR}. Run "npm run lit:build" first.`);
    process.exitCode = 1;
    return;
  }
  const files = readdirSync(DIR)
    .filter((f) => f.endsWith('.json') && f !== 'guides-spend.json')
    .sort();
  let saved = 0;
  for (const file of files) {
    const course = JSON.parse(readFileSync(resolve(DIR, file), 'utf8')) as Course;
    if (only && !only.includes(course.id)) continue;
    const total = course.modules.reduce((n, m) => n + m.lessons.length, 0);
    await saveCourse(course);
    saved++;
    console.log(`✓ ${course.id}: ${course.modules.length} modules, ${total} lessons (position ${course.position})`);
  }
  console.log(`\nImported ${saved} literature course(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
