/**
 * Knowzone literature — Part B: AI-generated STUDY GUIDES for the literature courses.
 *
 * Reads the course files written by scripts/literature-build.ts
 * (prisma/seed/courses/generated-literature/<id>.json) and, for each one, generates a concise
 * teacher's-notes study guide with Vultr Serverless Inference (services/vultr.ts — the provider
 * Knowzone uses for bulk content written into the backend) and writes it back as reading lessons in
 * a "Study guide" module:
 *   (a) Overview & context
 *   (b) Plot and structure
 *   (c) Themes
 *   (d) Characters   (for a poem: Form and devices)
 *   (e) Sample exam questions (5) with model-answer outlines
 *
 * For in-copyright texts (catalogue publicDomain: false) the placeholder "Study guide — coming soon"
 * lesson is removed and the generated guide replaces it; for public-domain texts (which have no
 * placeholder) a new "Study guide" module is appended after the reading module.
 *
 * COPYRIGHT GUARDRAIL: for any in-copyright work the guide is ORIGINAL analysis in the model's own
 * words — no reproduction of the work's text, no long quotations, no full poem/passage. This is
 * stated explicitly in the system prompt and is what makes the guide legal to ship.
 *
 * IDEMPOTENT: a course that already has a real "Study guide" module is skipped, so reruns fill only
 * gaps and never double-charge. Spending is capped (--budget, default $5) and tracked across runs in
 * generated-literature/guides-spend.json; a call never starts without headroom, and the run stops
 * cleanly at the cap, leaving already-written guides in place. If VULTR_INFERENCE_API_KEY is missing
 * it stops and reports — it does not fake content.
 *
 *   npm run lit:guides                            # all courses, cap $5
 *   npm run lit:guides -- --only=to-kill-a-mockingbird,macbeth
 *   npm run lit:guides -- --budget=2
 */
import 'dotenv/config';

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { z } from 'zod';

import { ALL_TEXTS, type Genre, type SetText } from '../src/data/literature/set-texts.js';
import { vultrConfigured, vultrJson } from '../src/services/vultr.js';

// ─── Output shape (mirrors scripts/literature-build.ts) ─────────────────────────

type Block = { type: 'p' | 'h'; text: string };
type Section = { heading: string; blocks: Block[] };
type LessonContent = {
  objectives?: string[];
  reading?: Section[];
  keyPoints?: string[];
  resources?: { id: string; kind: string; title: string; meta: string; body?: string }[];
};
type Lesson = { slug: string; title: string; kind: string; minutes: number; summary: string; content: LessonContent };
type Module = { id: string; title: string; summary: string; lessons: Lesson[] };
type Course = { id: string; title: string; modules: Module[]; source?: { license?: string } };

// ─── Config ─────────────────────────────────────────────────────────────────────

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const only = arg('only')?.split(',').map((s) => s.trim()).filter(Boolean);
const BUDGET = Number(arg('budget') ?? 5);

const DIR = resolve(import.meta.dirname, '../prisma/seed/courses/generated-literature');
const WORDS_PER_MINUTE = 180;

// ─── AI spending ────────────────────────────────────────────────────────────────

/** Vultr Serverless Inference model: the same open model Kora lessons are written with (cheap, capable). */
const MODEL = process.env.VULTR_MODEL_GENERATE || 'deepseek-v4.1-flash-1017';
/** Most one study guide can cost, so a call never starts without room for it (vultrJson prices it exactly). */
const MAX_CALL_COST = 0.1;

const SPEND = resolve(DIR, 'guides-spend.json');
const readJson = <T,>(file: string, fallback: T): T => {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;
  } catch {
    return fallback;
  }
};
let spent = readJson(SPEND, { usd: 0 }).usd;
const startSpent = spent;
const addSpend = (usd: number) => {
  spent += usd;
  writeFileSync(SPEND, JSON.stringify({ usd: Math.round(spent * 10000) / 10000 }));
};

// ─── Study-guide generation ───────────────────────────────────────────────────

const BlockSchema = z.object({
  type: z.enum(['p', 'h']).describe("'h' for a short sub-heading, 'p' for a paragraph"),
  text: z.string(),
});
const SectionSchema = z.object({
  blocks: z.array(BlockSchema).describe('A few hundred words: 3-6 short paragraphs, optional sub-headings'),
});
const GuideSchema = z.object({
  overview: SectionSchema.describe('Overview & context: what the work is, author, period/setting, and why it matters'),
  plot: SectionSchema.describe('Plot and structure: the shape of the work (for a poem: a stanza-by-stanza walkthrough of its argument)'),
  themes: SectionSchema.describe('The central themes, each explained with how the work develops it'),
  charactersOrForm: SectionSchema.describe('For prose/drama: the main characters and their roles. For a poem: its form, structure and poetic devices'),
  examQuestions: z
    .array(z.object({ question: z.string(), outline: z.string().describe('A model-answer outline: the points a strong answer would make') }))
    .describe('Exactly 5 exam-style questions, each with a model-answer outline'),
});

const genreLabel = (g: Genre) => (g === 'prose' ? 'prose' : g === 'drama' ? 'drama' : 'poetry');
const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const minutesFor = (words: number) => Math.max(2, Math.round(words / WORDS_PER_MINUTE));
const sectionWords = (blocks: Block[]) => wordCount(blocks.map((b) => b.text).join(' '));

function systemPrompt(text: SetText): string {
  const copyright = text.publicDomain
    ? 'This work is in the public domain, so brief quotation is acceptable, but keep the guide concise and make the analysis your own rather than quoting at length.'
    : [
        'CRITICAL COPYRIGHT RULE: this work is still in copyright. The guide MUST be entirely ORIGINAL analysis in your own words, like a teacher\'s own study notes.',
        'Do NOT reproduce the work\'s text. No long quotations (at most a brief phrase of a few words if truly unavoidable). Never reproduce a poem in full, a stanza, or any passage of the prose or dialogue.',
        'Describe and analyse the plot, themes, characters and language in your own paraphrase only. This rule is what makes the guide legal to ship.',
      ].join(' ');
  return [
    `You are an experienced Literature-in-English teacher writing a concise study guide for ${text.title} by ${text.authors.join(' and ')}, a work of ${genreLabel(text.genre)} studied by learners from secondary school through university.`,
    'Write clear, exam-focused teacher\'s notes. Keep each section to a few hundred words. Be accurate and specific; do not invent facts about the text.',
    copyright,
  ].join('\n');
}

/** The exact JSON shape wanted back. Open models aren't given the zod schema, so the prompt spells it out. */
const JSON_SHAPE = `Return ONLY a JSON object, no other text, in exactly this shape:
{
  "overview": { "blocks": [ { "type": "p", "text": "..." } ] },
  "plot": { "blocks": [ ... ] },
  "themes": { "blocks": [ ... ] },
  "charactersOrForm": { "blocks": [ ... ] },
  "examQuestions": [ { "question": "...", "outline": "..." } ]
}
Rules: each "blocks" array is a few hundred words as 3-6 short paragraphs; "type" is "p" for a paragraph or "h" for a short sub-heading; "examQuestions" must have EXACTLY 5 items, each an exam-style question with a model-answer outline (the points a strong answer would make).`;

function brief(text: SetText): string {
  const parts = [
    `Title: ${text.title}`,
    `Author(s): ${text.authors.join(', ')}`,
    `Genre: ${genreLabel(text.genre)} (${text.origin})`,
    text.exams.length ? `Exam lists: ${text.exams.join(', ')}` : '',
    text.note ? `Catalogue note: ${text.note}` : '',
    `For "charactersOrForm": ${
      text.genre === 'poetry' ? 'cover the poem\'s FORM, structure and poetic devices.' : 'cover the main CHARACTERS and their roles.'
    }`,
    '',
    JSON_SHAPE,
  ].filter((p) => p !== undefined);
  return parts.join('\n');
}

type Guide = z.infer<typeof GuideSchema>;

async function generateGuide(text: SetText): Promise<Guide | null> {
  const res = await vultrJson({
    model: MODEL,
    system: systemPrompt(text),
    input: brief(text),
    schema: GuideSchema,
    maxTokens: 6000,
    temperature: 0.4,
    check: (g) => (g.examQuestions.length >= 3 ? null : 'examQuestions must have 5 items'),
  });
  addSpend(res.costUsd);
  return res.data;
}

// ─── Assembling the guide into lessons ──────────────────────────────────────────

function sectionLesson(slug: string, title: string, blocks: Block[]): Lesson {
  const clean = blocks.filter((b) => b.text.trim());
  const first = clean.find((b) => b.type === 'p')?.text ?? clean[0]?.text ?? title;
  return {
    slug,
    title,
    kind: 'reading',
    minutes: minutesFor(sectionWords(clean)),
    summary: first.slice(0, 150),
    content: { reading: [{ heading: title, blocks: clean }] },
  };
}

function examLesson(questions: Guide['examQuestions']): Lesson {
  const blocks: Block[] = [];
  questions.slice(0, 5).forEach((q, i) => {
    blocks.push({ type: 'h', text: `Question ${i + 1}` });
    blocks.push({ type: 'p', text: q.question });
    blocks.push({ type: 'p', text: `Model answer outline: ${q.outline}` });
  });
  return {
    slug: 'guide-exam',
    title: 'Sample exam questions',
    kind: 'reading',
    minutes: minutesFor(sectionWords(blocks)),
    summary: 'Five exam-style questions with model-answer outlines.',
    content: { reading: [{ heading: 'Sample exam questions', blocks }] },
  };
}

function guideLessons(guide: Guide, genre: Genre): Lesson[] {
  const fourth =
    genre === 'poetry'
      ? sectionLesson('guide-form', 'Form and devices', guide.charactersOrForm.blocks)
      : sectionLesson('guide-characters', 'Characters', guide.charactersOrForm.blocks);
  return [
    sectionLesson('guide-overview', 'Overview & context', guide.overview.blocks),
    sectionLesson('guide-plot', 'Plot and structure', guide.plot.blocks),
    sectionLesson('guide-themes', 'Themes', guide.themes.blocks),
    fourth,
    examLesson(guide.examQuestions),
  ];
}

/** Remove the "Study guide — coming soon" placeholder lesson (and any module left empty by it). */
function stripPlaceholder(course: Course): void {
  for (const m of course.modules) {
    m.lessons = m.lessons.filter((l) => l.slug !== 'study-guide' && l.title !== 'Study guide — coming soon');
  }
  course.modules = course.modules.filter((m) => m.lessons.length > 0);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function catalogById(): Map<string, SetText> {
  return new Map(ALL_TEXTS.map((t) => [t.id, t]));
}

async function main() {
  if (!vultrConfigured()) {
    console.error('VULTR_INFERENCE_API_KEY is not set. Stopping — no content will be generated. Set it in apps/server/.env and rerun.');
    process.exitCode = 1;
    return;
  }

  console.log(`Vultr: on, cap $${BUDGET.toFixed(2)} (vultr:${MODEL}). Already spent across runs: $${spent.toFixed(4)}.`);

  const catalog = catalogById();
  const files = readdirSync(DIR)
    .filter((f) => f.endsWith('.json') && f !== 'guides-spend.json')
    .map((f) => f.replace(/\.json$/, ''))
    .sort();

  const generated: string[] = [];
  const skipped: string[] = [];
  const remaining: string[] = [];
  const failed: { id: string; reason: string }[] = [];

  for (const id of files) {
    if (only && !only.includes(id)) continue;
    const file = resolve(DIR, `${id}.json`);
    const course = JSON.parse(readFileSync(file, 'utf8')) as Course;

    // Idempotent: a real "Study guide" module already exists → never regenerate.
    if (course.modules.some((m) => m.title === 'Study guide')) {
      skipped.push(id);
      console.log(`• ${id}: already has a Study guide — skipping.`);
      continue;
    }

    // Budget headroom guard: stop cleanly, leaving already-written guides in place.
    if (spent + MAX_CALL_COST > BUDGET) {
      remaining.push(id);
      continue;
    }

    const text = catalog.get(id);
    if (!text) {
      failed.push({ id, reason: 'not found in set-texts catalogue' });
      console.warn(`✗ ${id}: not in catalogue, skipping.`);
      continue;
    }

    try {
      const guide = await generateGuide(text);
      if (!guide) {
        failed.push({ id, reason: 'model returned no parsed output' });
        console.warn(`✗ ${id}: no output from model.`);
        continue;
      }
      const lessons = guideLessons(guide, text.genre);

      stripPlaceholder(course);
      course.modules.push({
        id: `${id}/guide`,
        title: 'Study guide',
        summary: 'Overview, plot, themes, characters and exam-style questions — Knowzone\'s own study notes.',
        lessons,
      });

      writeFileSync(file, JSON.stringify(course, null, 2));
      generated.push(id);
      const legal = text.publicDomain ? 'public-domain' : 'in-copyright (original analysis only)';
      console.log(`✓ ${id}: Study guide written (${lessons.map((l) => l.title).join(', ')}) [${legal}]  (spent so far $${spent.toFixed(4)})`);
    } catch (e) {
      failed.push({ id, reason: (e as Error).message });
      console.error(`✗ ${id}:`, (e as Error).message);
    }
  }

  console.log('\n─── Summary ───');
  console.log(`Generated (${generated.length}): ${generated.join(', ') || 'none'}`);
  console.log(`Skipped, already had a guide (${skipped.length}): ${skipped.join(', ') || 'none'}`);
  console.log(`Left for a rerun, cap reached (${remaining.length}): ${remaining.join(', ') || 'none'}`);
  console.log(`Failed (${failed.length}): ${failed.map((f) => `${f.id} — ${f.reason}`).join('; ') || 'none'}`);
  console.log(`\nSpent this run: $${(spent - startSpent).toFixed(4)}. Cumulative across runs: $${spent.toFixed(4)} of cap $${BUDGET.toFixed(2)}.`);
  if (remaining.length) console.log('Rerun the same command to generate the remaining guides (already-written ones are skipped, so you only pay for the rest).');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
