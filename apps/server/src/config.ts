import 'dotenv/config';
import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),

  // Supabase Auth issues the access tokens the app sends; we verify them with the project's public keys.
  SUPABASE_URL: z.url('SUPABASE_URL must be your project URL, e.g. https://abc.supabase.co'),
  /** Optional server-only key. Needed to delete Supabase sign-in records when an account is purged. */
  SUPABASE_SECRET_KEY: z.string().optional(),
  /**
   * The web origins allowed to call the API from a browser: "*" (any; development), or a comma-separated
   * list, e.g. "https://app.knowzoneai.com,https://www.knowzoneai.com". The phone apps aren't browsers and
   * are never affected.
   */
  CORS_ORIGIN: z.string().default('*'),
  /** Comma-separated emails allowed into the staff dashboard (knowzoneai.com/admin). Empty: nobody. */
  ADMIN_EMAILS: z.string().default(''),
  /**
   * Schools whose official course material may be read inside the app (comma-separated school ids, e.g.
   * "noun-ng"). Only for schools that have agreed to it in writing. Empty: every school's material opens
   * on the school's own site, in the browser.
   */
  COURSEWARE_IN_APP: z.string().default(''),
  /**
   * "Where to buy" links on prescribed textbooks (services/buy-links.ts). Amazon Associates tracking tags by
   * store: "com:knowzone-20,co.uk:knowzone-21,in:knowzone0b-21,ca:knowzone0c-20" (or the same as JSON). A store
   * without a tag gets no link. Empty: no Amazon links.
   */
  AMAZON_ASSOCIATE_TAGS: z.string().default(''),
  /**
   * The Jumia affiliate (KOL) link, copied from the Jumia KOL dashboard, with {url} where the encoded Jumia page
   * goes (or {query} for the encoded search words; {domain} is the country's Jumia site). Empty: no Jumia links.
   */
  JUMIA_LINK_TEMPLATE: z.string().default(''),
  /** Public web address, used in invite links and emails. */
  APP_URL: z.string().default('https://knowzoneai.com'),

  // AI. Without a key the server still runs; AI endpoints answer 503 "not configured".
  OPENAI_API_KEY: z.string().optional(),
  // Cheap, fast model for bulk generation; stronger model for tutoring.
  // NOTE: OpenAI retires model names over time (gpt-5-mini was shut down 11 Dec 2026). When a model
  // is retired its calls fail with `model_not_found`. The code falls back automatically (see
  // OPENAI_MODEL_FALLBACKS + withModel in services/ai.ts), but pin the current model here or via the
  // Render env var once confirmed in the OpenAI dashboard: https://platform.openai.com/docs/deprecations
  OPENAI_MODEL_GENERATE: z.string().default('gpt-5.4-mini'),
  OPENAI_MODEL_TUTOR: z.string().default('gpt-5.4-mini'),
  // Comma-separated models tried in order when the configured model returns `model_not_found`, so a
  // single retirement can't take the tutor fully offline. The first one that exists in this account
  // is used (and logged loudly). Keep it to text models that speak the Responses API.
  OPENAI_MODEL_FALLBACKS: z.string().default('gpt-6.1-terra,gpt-5.6-terra,gpt-5.4,gpt-5-mini,gpt-5'),
  /**
   * How hard the tutor model thinks before answering (reasoning effort). Lower is faster: tutor
   * answers are explanations, not hard reasoning. "low" is a good balance; set "none" on Render to
   * make Kora answer sooner if replies feel slow, or "medium" for more careful working.
   * "minimal" is the old (gpt-5) name for "none"; it is accepted and mapped to "none" (gpt-5.4+ renamed
   * the fastest tier), so an existing OPENAI_TUTOR_REASONING=minimal keeps working. See reasoningEffort().
   */
  OPENAI_TUTOR_REASONING: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).default('low'),
  // Study-pack diagrams and video scene pictures (images.generate). Each one costs the learner 1 AI credit.
  // NOTE: gpt-image-1-mini was shut down 1 Dec 2026; gpt-image-2 is the drop-in replacement but costs more,
  // so keep quality "low"/"medium" to economise. Confirm the exact ID in the OpenAI dashboard.
  OPENAI_MODEL_IMAGE: z.string().default('gpt-image-2'),
  // Finds and rechecks course videos (YouTube Data API v3). Without it, courses have no video lessons.
  YOUTUBE_API_KEY: z.string().optional(),
  // Narration for videos (voices and accents are set per narrator).
  // NOTE: gpt-4o-mini-tts is deprecated and shuts down 6 Jan 2027. Its replacement (gpt-realtime-2.1-mini)
  // is NOT a drop-in for /v1/audio/speech — migrating narration needs a separate change before then.
  OPENAI_MODEL_TTS: z.string().default('gpt-4o-mini-tts'),
  // The moving clip that opens a textbook video summary on a paid plan (about $0.80 for 8 seconds).
  // Set to "off" to stop making clips without a new release (clipsOn() in video-ai.ts honours this).
  // NOTE: OpenAI's Sora 2 / Videos API was shut down 24 Sep 2026 with no replacement, so this is "off"
  // by default; clips stay disabled until there's a working video model to point it at.
  OPENAI_MODEL_VIDEO: z.string().default('off'),
  // Vultr Serverless Inference (open models, OpenAI-compatible), used for content written in bulk and stored
  // in the backend, such as course summaries. Without a key the server runs; Vultr features answer 503 "not configured".
  VULTR_INFERENCE_API_KEY: z.string().optional(),

  // Payments (Flutterwave). Without a secret key the server runs, and checkout answers 503 "not configured".
  /** FLWSECK_TEST-… for testing, FLWSECK-… for real payments. */
  FLW_SECRET_KEY: z.string().optional(),
  /** The webhook "secret hash" set in the Flutterwave dashboard; webhooks without it are ignored. */
  FLW_SECRET_HASH: z.string().optional(),
  FLW_BASE_URL: z.string().default('https://api.flutterwave.com'),

  // Google Play Billing (the Android app). Without the service account the server runs, and Play purchases
  // answer 503 "not configured". Setup steps: docs/play-billing-setup.md.
  /** The service account's JSON key: the whole file pasted as one line, or base64 of it. */
  GOOGLE_PLAY_SERVICE_ACCOUNT: z.string().optional(),
  /** The Android app's package name (apps/mobile/app.json → android.package). */
  GOOGLE_PLAY_PACKAGE: z.string().default('ai.knowzone.app'),
  /** A long random string. Google's notifications must carry it (…/webhooks/google-play?token=…) or they're ignored. */
  GOOGLE_PLAY_WEBHOOK_SECRET: z.string().optional(),

  // Apple In-App Purchase (the iOS app), through the App Store Server API. Without the key the server runs,
  // and Apple purchases answer 503 "not configured". Setup steps: docs/apple-iap-setup.md.
  /** The In-App Purchase key's Issuer ID (App Store Connect → Users and Access → Integrations → In-App Purchase). */
  APPLE_IAP_ISSUER_ID: z.string().optional(),
  /** The In-App Purchase key's Key ID (shown next to the key you create). */
  APPLE_IAP_KEY_ID: z.string().optional(),
  /** The .p8 private key's contents (the whole "-----BEGIN PRIVATE KEY----- …" block, newlines kept or as \n). Never commit it. */
  APPLE_IAP_PRIVATE_KEY: z.string().optional(),
  /** The iOS app's bundle id (apps/mobile/app.json → ios.bundleIdentifier). */
  APPLE_BUNDLE_ID: z.string().default('ai.knowzone.app'),
  /**
   * Which App Store environment to check first: "production" (the live App Store) or "sandbox" (TestFlight and
   * sandbox testers). The server falls back to the other if Apple says the transaction is in it, so either works
   * for reviews; set "production" once live.
   */
  APPLE_ENVIRONMENT: z.enum(['production', 'sandbox']).default('production'),

  // Emails the API sends itself (data exports, deletion notices). Sign-up and reset codes are sent by Supabase.
  // Sent through Resend (needs your own domain) or SMTP, e.g. Gmail with an app password. Without either,
  // emails are printed to the server log (development only).
  RESEND_API_KEY: z.string().optional(),
  /** SMTP server. smtp.gmail.com with SMTP_USER = your Gmail address and SMTP_PASS = a Gmail app password. */
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  /** With Gmail this must be your Gmail address, e.g. "Knowzone <you@gmail.com>". */
  EMAIL_FROM: z.string().default('Knowzone <info@knowzoneai.com>'),
  /** Where new help requests, reports and copyright notices are emailed for the team. Optional. */
  SUPPORT_EMAIL: z.union([z.literal(''), z.email()]).optional(),
});

export const config = Env.parse(process.env);

/** CORS_ORIGIN as a list of origins ("https://app.example.com"), or null for "any". */
export function corsOrigins(value = config.CORS_ORIGIN): string[] | null {
  const list = value
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.includes('*') || !list.length ? null : list;
}

if (config.NODE_ENV === 'production' && !config.RESEND_API_KEY && !(config.SMTP_USER && config.SMTP_PASS))
  throw new Error('Set RESEND_API_KEY or SMTP_USER and SMTP_PASS in production so data exports and notices can be emailed');
