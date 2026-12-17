import OpenAI from 'openai';

import { config } from '../config.js';
import { prisma } from '../db.js';
import { AppError } from '../lib/errors.js';
import { appSettings } from './app-settings.js';

let client: OpenAI | null = null;
/** The OpenAI client, or a 503 the app can explain when no key is configured. */
/** `safety` is for the free moderation checks, which keep running while AI features are paused. */
export function openaiClient(use: 'features' | 'safety' = 'features') {
  if (!config.OPENAI_API_KEY)
    throw new AppError(503, 'AI features aren’t set up on this server yet', 'not-configured');
  if (use === 'features' && !appSettings().aiEnabled)
    throw new AppError(503, 'AI features are paused for now', 'not-configured');
  return (client ??= new OpenAI({ apiKey: config.OPENAI_API_KEY }));
}

/** True when an OpenAI error means the requested model is gone (deprecated/removed). */
function isModelNotFound(e: unknown): boolean {
  const err = e as { code?: string; error?: { code?: string } } | null;
  return err?.code === 'model_not_found' || err?.error?.code === 'model_not_found';
}

/** The configured model, then each fallback (OPENAI_MODEL_FALLBACKS), with duplicates dropped. */
export function modelChain(primary: string): string[] {
  const extras = config.OPENAI_MODEL_FALLBACKS.split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return [primary, ...extras].filter((m, i, all) => all.indexOf(m) === i);
}

/**
 * Runs an OpenAI call with `primary`; if that model has been retired (model_not_found), retries
 * with each fallback in turn until one works. OpenAI shuts models down over time, so this keeps a
 * single retirement from taking the tutor fully offline — it logs loudly when it falls back so the
 * current model can be re-pinned (config.ts / the Render env var). Any other error is thrown as-is.
 */
export async function withModel<T>(primary: string, run: (model: string) => Promise<T>): Promise<T> {
  const chain = modelChain(primary);
  let lastErr: unknown;
  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    try {
      const result = await run(model);
      if (i > 0)
        console.error(
          `[ai] Model "${primary}" is unavailable — fell back to "${model}". Update OPENAI_MODEL_* ` +
            `to a current model (https://platform.openai.com/docs/deprecations).`,
        );
      return result;
    } catch (e) {
      if (!isModelNotFound(e)) throw e;
      lastErr = e;
      console.error(`[ai] Model "${model}" not found (deprecated/removed); trying next fallback.`);
    }
  }
  throw lastErr;
}

/**
 * Translates a reasoning-effort value to what current OpenAI models accept. OpenAI renamed the
 * fastest tier from "minimal" (gpt-5) to "none" (gpt-5.4+); our models use the new name, so the
 * legacy "minimal" — still accepted from config/env for backwards-compatibility — is mapped to
 * "none". "low"/"medium"/"high" are valid across every model family, so they pass through.
 */
export function reasoningEffort(effort: string): 'none' | 'low' | 'medium' | 'high' | 'xhigh' {
  return effort === 'minimal' ? 'none' : (effort as 'none' | 'low' | 'medium' | 'high' | 'xhigh');
}

/**
 * Every AI call is logged with its tokens, for cost tracking and the tutor's daily allowance.
 * `model` is OpenAI's name for the model, or "vultr:<model>" for a Vultr call (services/vultr.ts,
 * which also holds Vultr's prices: vultrCost(model, tokens)).
 */
export async function logUsage(
  userId: string,
  feature: string,
  model: string,
  usage?: Pick<OpenAI.Responses.ResponseUsage, 'input_tokens' | 'output_tokens'>,
) {
  await prisma.usageEvent.create({
    data: {
      userId,
      feature,
      model,
      inputTokens: usage?.input_tokens ?? 0,
      outputTokens: usage?.output_tokens ?? 0,
    },
  });
}

/** Transcribes a photo of notes or a textbook page. */
export async function extractTextFromImage(userId: string, image: Buffer, mimeType: string) {
  const model = config.OPENAI_MODEL_GENERATE;
  const response = await withModel(model, (m) =>
    openaiClient().responses.create({
    model: m,
    input: [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: 'Transcribe all study content in this photo of notes or a textbook page. Preserve headings, lists and equations. Output only the transcription.',
          },
          { type: 'input_image', image_url: `data:${mimeType};base64,${image.toString('base64')}`, detail: 'high' },
        ],
      },
    ],
    }),
  );
  await logUsage(userId, 'snap_to_study', model, response.usage);
  return response.output_text;
}
