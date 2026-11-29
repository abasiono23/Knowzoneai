/**
 * Adds what app.json can't hold: settings that come from environment variables at build time.
 *
 * - Native Google sign-in on iOS needs the app to register the "reversed" iOS client ID as a URL
 *   scheme. The ID isn't kept in the repo, so it is read from EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID (see
 *   docs/social-sign-in-setup.md). Without it the build still works and Google sign-in on iOS opens
 *   in a browser sheet instead.
 * - Native Sign in with Apple needs the "Sign in with Apple" capability on the App ID, which only the
 *   Apple developer account holder can switch on. Until EXPO_PUBLIC_APPLE_SIGN_IN=on is set for the
 *   build, the entitlement is left out, so builds keep signing with the existing profile and Apple
 *   sign-in on iPhone uses the browser flow.
 */
const { withEntitlementsPlist } = require('expo/config-plugins');

const SUFFIX = '.apps.googleusercontent.com';

/**
 * Expo adds the Sign in with Apple entitlement on its own whenever expo-apple-authentication is
 * installed. While the capability isn't switched on for the App ID, that entitlement would make every
 * iOS build fail at signing, so it is taken out again.
 */
const withoutAppleSignIn = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['com.apple.developer.applesignin'];
    return c;
  });

module.exports = ({ config }) => {
  let next = config;

  if ((process.env.EXPO_PUBLIC_APPLE_SIGN_IN ?? '').trim() === 'on') {
    next = {
      ...next,
      ios: { ...next.ios, usesAppleSignIn: true },
      plugins: [...(next.plugins ?? []), 'expo-apple-authentication'],
    };
  } else {
    next = { ...next, plugins: [...(next.plugins ?? []), withoutAppleSignIn] };
  }

  const iosClientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '').trim();
  if (iosClientId) {
    if (!iosClientId.endsWith(SUFFIX))
      throw new Error(`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID must end with "${SUFFIX}"`);
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.slice(0, -SUFFIX.length)}`;
    next = {
      ...next,
      plugins: [...(next.plugins ?? []), ['@react-native-google-signin/google-signin', { iosUrlScheme }]],
    };
  }

  return next;
};
