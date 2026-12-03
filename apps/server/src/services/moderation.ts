import { openaiClient } from './ai.js';

/**
 * What OpenAI's moderation endpoint says about text people post for others to read (reel comments,
 * study room chat). It is free and catches harassment, hate, sexual content, self-harm and violence;
 * anything it flags isn't posted. `selfHarm` is set when the text was flagged because the writer may
 * be hurting themselves: they are shown where to get help instead of a telling-off.
 */
export async function moderate(text: string) {
  const check = await openaiClient('safety').moderations.create({ model: 'omni-moderation-latest', input: text });
  return {
    flagged: check.results.some((r) => r.flagged),
    selfHarm: check.results.some((r) => {
      const c = (r.categories ?? {}) as unknown as Record<string, boolean | undefined>;
      return !!(c['self-harm'] || c['self-harm/intent']);
    }),
  };
}

/** Whether text should be blocked. Throws when the moderation service can't be reached. */
export async function flagged(text: string) {
  return (await moderate(text)).flagged;
}

/**
 * Whether any of several pieces of text should be blocked (one request for all of them). Throws when the
 * moderation service can't be reached: the caller decides what an unchecked text means.
 */
export async function flaggedAny(texts: string[]) {
  const input = texts.map((t) => t.trim()).filter(Boolean);
  if (!input.length) return false;
  const check = await openaiClient('safety').moderations.create({ model: 'omni-moderation-latest', input });
  return check.results.some((r) => r.flagged);
}

/**
 * Whether a picture, with the words that go with it, should be blocked. The same free endpoint reads
 * pictures (JPEG, PNG, WebP) sent as a data URL. Throws when the moderation service can't be reached.
 */
export async function flaggedImage(image: Buffer, mimeType: string, text = '') {
  const check = await openaiClient('safety').moderations.create({
    model: 'omni-moderation-latest',
    input: [
      ...(text.trim() ? [{ type: 'text' as const, text: text.trim() }] : []),
      { type: 'image_url' as const, image_url: { url: `data:${mimeType};base64,${image.toString('base64')}` } },
    ],
  });
  return check.results.some((r) => r.flagged);
}
