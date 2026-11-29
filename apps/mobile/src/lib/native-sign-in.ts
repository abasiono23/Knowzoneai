import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, NATIVE_APPLE_SIGN_IN } from './config';

/**
 * The phone's own Apple and Google sign-in sheets. Each returns an ID token that Supabase turns
 * into a session (`signInWithIdToken`). The web build uses native-sign-in.web.ts instead.
 */

/** Thrown when the person closes the sheet without signing in. */
export class SignInCancelled extends Error {}

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

/** Sign in with Apple is built into iPhones and iPads (iOS 13+). */
export const canUseNativeApple = async () =>
  NATIVE_APPLE_SIGN_IN &&
  Platform.OS === 'ios' &&
  (await AppleAuthentication.isAvailableAsync().catch(() => false));

export type AppleSignIn = {
  token: string;
  /** The unhashed nonce; Supabase hashes it and compares it with the one inside the token. */
  nonce: string;
  /** Apple only shares the name the first time someone signs in to the app. */
  name: { full: string; given: string; family: string } | null;
};

export async function appleSignIn(): Promise<AppleSignIn> {
  const nonce = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  // Apple copies the nonce it is given into the token, so it gets the SHA-256 hash, never the original.
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
  } catch (e) {
    if (codeOf(e) === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple returned no identity token');
  const given = credential.fullName?.givenName?.trim() ?? '';
  const family = credential.fullName?.familyName?.trim() ?? '';
  const full = [given, family].filter(Boolean).join(' ');
  return { token: credential.identityToken, nonce, name: full ? { full, given, family } : null };
}

/**
 * Google's own sheet needs the web client ID (the ID token is issued for it, and Supabase checks
 * it) and, on iOS, the iOS client ID. Without them Google sign-in opens in a browser sheet instead.
 */
export const canUseNativeGoogle =
  !!GOOGLE_WEB_CLIENT_ID && (Platform.OS === 'android' || (Platform.OS === 'ios' && !!GOOGLE_IOS_CLIENT_ID));

/** Loaded on first use, so a build without the native module (Expo Go) still starts. */
const google = () => import('@react-native-google-signin/google-signin');
let configured = false;

export async function googleSignIn(): Promise<{ token: string }> {
  const { GoogleSignin, isSuccessResponse, statusCodes } = await google();
  if (!configured) {
    GoogleSignin.configure({
      webClientId: GOOGLE_WEB_CLIENT_ID,
      ...(Platform.OS === 'ios' && { iosClientId: GOOGLE_IOS_CLIENT_ID }),
    });
    configured = true;
  }
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) throw new SignInCancelled();
    if (!response.data.idToken) throw new Error('Google returned no ID token');
    return { token: response.data.idToken };
  } catch (e) {
    if (codeOf(e) === statusCodes.SIGN_IN_CANCELLED) throw new SignInCancelled();
    throw e;
  }
}

/** Forgets the Google account on this device, so the next sign-in offers the account list again. */
export async function googleSignOut() {
  if (!canUseNativeGoogle || !configured) return;
  const { GoogleSignin } = await google();
  await GoogleSignin.signOut();
}
