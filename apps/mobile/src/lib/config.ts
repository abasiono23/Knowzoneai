export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * The web app's address. The phone app reads the files the web app serves from here (the Lessons with
 * Kora in public/kora-lessons); the web app itself uses its own address.
 */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? 'https://app.knowzoneai.com').replace(/\/$/, '');

/** Supabase project (Auth). The publishable key is designed to ship inside apps. */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/**
 * Google OAuth client IDs for the phone's own Google sign-in sheet. Client IDs are public (they
 * ship inside every app); the client secret never does: it lives in the Supabase dashboard only.
 * The Android client has no ID here: Google recognises the app by its package name and signing key.
 * Setup: docs/social-sign-in-setup.md.
 */
export const GOOGLE_WEB_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '').trim();
export const GOOGLE_IOS_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '').trim();
/**
 * Native Sign in with Apple on iPhone. Off until the Apple developer account holder turns on the
 * "Sign in with Apple" capability for ai.knowzone.app; then set EXPO_PUBLIC_APPLE_SIGN_IN=on for the
 * build (app.config.js adds the entitlement). While off, Apple sign-in on iPhone uses the browser flow.
 */
export const NATIVE_APPLE_SIGN_IN = (process.env.EXPO_PUBLIC_APPLE_SIGN_IN ?? '').trim() === 'on';

/** Frontend-first mode: every auth/onboarding call is served by lib/mock-api.ts. */
export const USE_MOCKS = process.env.EXPO_PUBLIC_USE_MOCKS === 'true';

/** Verification code accepted by the mock API. Shown on screen in mock mode only. */
export const MOCK_CODE = '123456';

export const LEGAL_URLS = {
  terms: 'https://knowzoneai.com/terms',
  privacy: 'https://knowzoneai.com/privacy',
};

export const WELCOME_CREDITS = 5;
export const REFERRAL_CREDITS = 5;
