import { createLocalJWKSet, createRemoteJWKSet, jwtVerify, type JSONWebKeySet, type JWTVerifyGetKey } from 'jose';

import { config } from '../config.js';

const AUTH_URL = `${config.SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;

/** What we read from a Supabase access token. */
export type SupabaseClaims = {
  /** auth.users.id */
  sub: string;
  email: string;
  session_id: string;
  app_metadata?: { provider?: string; providers?: string[] };
  user_metadata?: {
    name?: string;
    full_name?: string;
    email_verified?: boolean;
    /** Sent at sign-up so consent is recorded the moment the account exists. */
    consent?: { terms?: boolean; privacy?: boolean; age?: boolean; marketing?: boolean };
    /** The country chosen on the sign-up form (ISO code), so the study region is stored with the new account. */
    region?: string;
  };
};

let keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(`${AUTH_URL}/.well-known/jwks.json`));

/** Tests sign their own tokens; this swaps in their public keys. Never used outside tests. */
export function useTestKeys(jwks: JSONWebKeySet) {
  if (config.NODE_ENV !== 'test') throw new Error('useTestKeys is for tests only');
  keys = createLocalJWKSet(jwks);
}

/**
 * Checks a Supabase access token: signature (the project's published ES256 keys), issuer,
 * audience and expiry. Returns null for anything that isn't a valid, signed-in user token.
 */
export async function verifyAccessToken(token: string): Promise<SupabaseClaims | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: AUTH_URL, audience: 'authenticated' });
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string' || typeof payload.session_id !== 'string')
      return null;
    return payload as unknown as SupabaseClaims;
  } catch {
    return null;
  }
}

/** What Supabase Auth itself holds about a user (read with the server-only key). */
type AuthUser = { email?: string | null; email_confirmed_at?: string | null };
export type AuthUserLookup = (userId: string) => Promise<AuthUser | null | undefined>;

/**
 * The user's record at Supabase Auth, or undefined when it can't be asked (no SUPABASE_SECRET_KEY, or in
 * tests, which never call Supabase). Throws when Supabase can't be reached.
 */
const authUser: AuthUserLookup = async (userId) => {
  if (!config.SUPABASE_SECRET_KEY || config.NODE_ENV === 'test') return undefined;
  const res = await fetch(`${AUTH_URL}/admin/users/${encodeURIComponent(userId)}`, {
    headers: { apikey: config.SUPABASE_SECRET_KEY, Authorization: `Bearer ${config.SUPABASE_SECRET_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Supabase user lookup failed: ${res.status}`);
  return (await res.json()) as AuthUser;
};

const CONFIRMED_FOR_MS = 5 * 60_000;
const confirmed = new Map<string, number>();

/**
 * Whether the person has proved the token's email address is theirs. Staff access depends on it: the
 * staff list is a list of email addresses, so an address nobody confirmed must not open the dashboard.
 *
 * Supabase's own record decides (`email_confirmed_at`, for this very address), asked with the server-only
 * key and remembered for a few minutes. Only without that key does the token's `email_verified` claim
 * decide: it sits in user metadata, which the account holder can edit, so it is the weaker proof.
 * Anything unclear (Supabase unreachable, no record, a different address) is a no.
 */
export async function emailConfirmed(claims: SupabaseClaims | undefined, lookup: AuthUserLookup = authUser) {
  if (!claims) return false;
  const email = claims.email.toLowerCase();
  const key = `${claims.sub} ${email}`;
  if ((confirmed.get(key) ?? 0) > Date.now()) return true;
  let ok: boolean;
  try {
    const user = await lookup(claims.sub);
    ok = user === undefined ? claims.user_metadata?.email_verified === true : !!user?.email_confirmed_at && user.email?.toLowerCase() === email;
  } catch (e) {
    console.warn('Email confirmation check failed:', e instanceof Error ? e.message : e);
    ok = false;
  }
  if (ok) confirmed.set(key, Date.now() + CONFIRMED_FOR_MS);
  return ok;
}

/** Removes the sign-in record from Supabase Auth (needs SUPABASE_SECRET_KEY). Returns false when not configured. */
export async function deleteAuthUser(userId: string) {
  if (!config.SUPABASE_SECRET_KEY) return false;
  const res = await fetch(`${AUTH_URL}/admin/users/${userId}`, {
    method: 'DELETE',
    headers: { apikey: config.SUPABASE_SECRET_KEY, Authorization: `Bearer ${config.SUPABASE_SECRET_KEY}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`Supabase user delete failed: ${res.status}`);
  return true;
}
