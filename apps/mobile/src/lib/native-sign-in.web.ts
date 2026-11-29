/**
 * The web has no native sign-in sheets: Google and Apple go through the Supabase OAuth redirect.
 * Same exports as native-sign-in.ts, so lib/auth.ts reads the same on every platform.
 */
export class SignInCancelled extends Error {}

export type AppleSignIn = {
  token: string;
  nonce: string;
  name: { full: string; given: string; family: string } | null;
};

export const canUseNativeApple = async () => false;
export const canUseNativeGoogle = false;

export async function appleSignIn(): Promise<AppleSignIn> {
  throw new Error('Native Apple sign-in is not available on the web');
}

export async function googleSignIn(): Promise<{ token: string }> {
  throw new Error('Native Google sign-in is not available on the web');
}

export async function googleSignOut() {}
