# Google and Apple sign-in: owner setup

The code is in place. "Continue with Google" and "Continue with Apple" stay switched off for real
users until the steps below are done, because they need accounts, keys and settings that live
outside the repo. Until then the app tells people the option "isn't switched on yet" and they use
email.

Who does what:

- **Owner**: Supabase, Google Cloud, Play Console, EAS. Parts A, B, D, E.
- **Lucien Fray**: everything in the Apple Developer account. Part C. The Apple team
  (Team ID `3A2CJNP46V`) is Lucien's **individual** account. An individual account has no other
  members who can open Certificates, Identifiers & Profiles, so nobody else can change
  capabilities, Services IDs or keys there.

Fixed values used throughout:

| What | Value |
| --- | --- |
| iOS bundle ID and Android package | `ai.knowzone.app` |
| App link scheme | `knowzone` |
| Web app | `https://app.knowzoneai.com` |
| Apple Team ID | `3A2CJNP46V` |
| Supabase callback URL | `https://<project-ref>.supabase.co/auth/v1/callback` |

`<project-ref>` is the first part of `EXPO_PUBLIC_SUPABASE_URL`. The exact callback URL is also
shown at the top of each provider's panel in the Supabase dashboard: copy it from there.

## How each platform signs in

| Platform | Google | Apple |
| --- | --- | --- |
| iPhone / iPad | Google's own sheet, then an ID token to Supabase. Needs the two `EXPO_PUBLIC_GOOGLE_*` variables (Part E). Without them it opens Google in a browser sheet. | Apple's own sheet (Face ID), then an ID token with a hashed nonce to Supabase. |
| Android | Google's own account sheet, then an ID token to Supabase. Needs `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. If the sheet can't run (key not registered, no Play services) it opens Google in a browser tab instead. | Not offered. |
| Web | Supabase redirect to Google and back to `/social`. | Supabase redirect to Apple and back to `/social`. |

New accounts go on to the terms screen, the invite code and the personalisation steps (teachers
choose "Teacher" on the first step). Returning accounts go straight into the app.

---

## Part A. Google Cloud (owner)

Console: <https://console.cloud.google.com>. Use one project for all three clients.

1. **Create or pick the project.**
2. **Consent screen** (Google Auth Platform, or "APIs & Services > OAuth consent screen").
   1. Branding: app name `Knowzone AI`, support email, logo, home page `https://knowzoneai.com`,
      privacy policy `https://knowzoneai.com/privacy`, terms `https://knowzoneai.com/terms`.
   2. Authorised domains: `knowzoneai.com` and `supabase.co`.
   3. Audience: **External**.
   4. Data access (scopes): `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
      These are non-sensitive, so no Google review of scopes is needed.
   5. **Publish the app** (status "In production"). While it is in "Testing", only the listed test
      users can sign in.
3. **Web client.** Clients > Create client > **Web application**, name `Knowzone web`.
   1. Authorised JavaScript origins: `https://app.knowzoneai.com`.
   2. Authorised redirect URIs: the Supabase callback URL (see the table above).
   3. Save. Note the **client ID** and the **client secret**. The secret goes into Supabase only
      (Part B). It never goes into the app, the repo or EAS.
4. **iOS client.** Create client > **iOS**, name `Knowzone iOS`.
   1. Bundle ID: `ai.knowzone.app`.
   2. Team ID: `3A2CJNP46V`. App Store ID: add it once the app is on the App Store.
   3. Save. Note the **client ID** (it ends in `.apps.googleusercontent.com`).
5. **Android clients.** Google recognises the Android app by package name plus the SHA-1 of the
   key that signed it. Play re-signs the app, so there are two keys and you need a client for each.
   1. Play Console > Knowzone AI > Test and release > App integrity > Play app signing > Settings.
      Copy the **SHA-1** under "App signing key certificate" and the **SHA-1** under "Upload key
      certificate".
      (The upload key is the EAS keystore; `npx eas-cli@latest credentials -p android` shows the
      same SHA-1.)
   2. Create client > **Android**, name `Knowzone Android (Play signing)`, package
      `ai.knowzone.app`, SHA-1 = the app signing key's.
   3. Create client > **Android**, name `Knowzone Android (upload key)`, package
      `ai.knowzone.app`, SHA-1 = the upload key's.
   4. These two client IDs are not used anywhere else. They only have to exist.

## Part B. Supabase dashboard (owner)

Dashboard: <https://supabase.com/dashboard>, the Knowzone project.

1. **Authentication > URL Configuration.**
   1. Site URL: `https://app.knowzoneai.com`.
   2. Redirect URLs, add each of these:
      - `https://app.knowzoneai.com/**`
      - `knowzone://**`
      - `http://localhost:8081/**` (only if you test real sign-in on your own machine)
2. **Authentication > Sign In / Providers > Google.**
   1. Enable it.
   2. Client IDs: the **web** client ID first, then the **iOS** client ID, separated by a comma
      and no spaces.
   3. Client Secret: the web client's secret from step A3.
   4. Turn on **Skip nonce checks**. Google's iOS sheet puts its own nonce in the token, and the
      app can't know it. Supabase recommends this setting for native iOS sign-in.
   5. Save.
3. **Authentication > Sign In / Providers > Apple.** Do this after Lucien finishes Part C.
   1. Enable it.
   2. Client IDs: the **Services ID** first (web), then `ai.knowzone.app` (the app), separated by
      a comma and no spaces. The Services ID must be first or Apple rejects web sign-in.
   3. Secret Key: the client secret generated from Lucien's `.p8` key (step C3.5).
   4. Save.
4. **Apple secret renewal.** Apple accepts that secret for at most 6 months. Put a repeating
   reminder in the calendar for every 5 months: generate a new secret from the same `.p8` file and
   paste it into step B3.3. When it lapses, Apple sign-in on the **web** stops working. The iPhone
   app is not affected.

## Part C. Apple Developer (Lucien only)

Portal: <https://developer.apple.com/account>, signed in as Lucien (Team `3A2CJNP46V`).

**C1. Sign in with Apple on the App ID. Lucien, or EAS with Lucien signed in.**

**Native Apple sign-in is behind a switch.** Until `EXPO_PUBLIC_APPLE_SIGN_IN=on` is set for the
build, `app.config.js` leaves the Sign in with Apple entitlement out, so iOS builds keep signing with
the current provisioning profile (and `--non-interactive` builds keep working without Lucien). Apple
sign-in on iPhone then uses the browser flow. Turn the switch on only together with C1:

```
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_APPLE_SIGN_IN --value on --visibility plaintext
```

Pick one of the two:

- **By EAS (simplest).** With the switch on, the app config has `ios.usesAppleSignIn: true`, which
  adds the `com.apple.developer.applesignin` entitlement. On the next iOS build, EAS compares the
  entitlements with the App ID and switches the capability on, then makes a new provisioning
  profile that includes it. It can only do that when the build is started from a terminal and
  **Lucien signs in with his Apple ID** when EAS asks "Do you want to log in to your Apple
  account?":

  ```
  cd apps/mobile
  npx eas-cli@latest build --platform ios --profile production
  ```

  Lucien enters his Apple ID, password and the 2FA code himself. If the build is started without
  an Apple sign-in (answering "no", or `--non-interactive`), nothing is synced and the old
  provisioning profile lacks the capability: the build fails at signing. `EXPO_NO_CAPABILITY_SYNC=1`
  also switches the sync off: don't set it.
- **By hand.** Certificates, Identifiers & Profiles > Identifiers > `ai.knowzone.app` > tick
  **Sign in with Apple** > "Enable as a primary App ID" > Save. The existing provisioning profile
  becomes invalid; the next `eas build` with Lucien signed in creates a new one.

That is all the iPhone app needs. C2 and C3 are for the web app.

**C2. Services ID (web). Lucien.**

1. Identifiers > "+" > **Services IDs** > Continue.
2. Description `Knowzone AI web`. Identifier: a new one such as `ai.knowzone.app.web` (it must
   differ from the bundle ID). Register.
3. Open it, tick **Sign in with Apple**, Configure:
   1. Primary App ID: `ai.knowzone.app`.
   2. Domains and Subdomains: `<project-ref>.supabase.co` (no `https://`).
   3. Return URLs: the Supabase callback URL (see the table at the top).
   4. Done > Continue > Save.
4. Send the owner the Services ID.

**C3. Key (web). Lucien.**

1. Keys > "+". Name `Knowzone Sign in with Apple`.
2. Tick **Sign in with Apple** > Configure > Primary App ID `ai.knowzone.app` > Save > Continue >
   Register.
3. Download the `.p8` file. Apple lets you download it **once**. Note the **Key ID**.
4. Keep the `.p8` somewhere safe (a password manager). Never email it in the clear and never put
   it in the repo: anyone holding it can issue sign-in secrets for the app.
5. Generate the client secret with the tool on Supabase's Apple page
   (<https://supabase.com/docs/guides/auth/social-login/auth-apple>, "Generate a client secret";
   it runs in the browser and doesn't work in Safari). It asks for the Team ID `3A2CJNP46V`, the
   Key ID, the Services ID and the `.p8` file. Either Lucien generates it and sends the result to
   the owner, or does step B3 himself.

## Part D. Check it

1. Web: open `https://app.knowzoneai.com/get-started`, use both buttons with an account that has
   never signed in. Expect: terms, invite code, personalisation (13 steps, no age question), then
   the app. Sign out and sign in again: straight into the app.
2. Android: install from the Play internal track (that build is signed with the Play signing key)
   and tap "Continue with Google". Expect the account list to slide up inside the app.
   If a browser tab opens instead, one of the SHA-1s in step A5 is wrong or missing.
3. iPhone: install from TestFlight. "Continue with Apple" shows the Face ID sheet;
   "Continue with Google" shows Google's sheet.
4. If a button says the provider "isn't switched on yet", the provider is not enabled in Supabase
   (Part B).

## Part E. EAS variables for the production builds (owner)

Both are public client IDs, not secrets, so `plaintext` is the right visibility. They are read
when the app is built: `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` also registers Google's URL scheme in
the iOS app (`apps/mobile/app.config.js`), so a **new build** is needed after setting them. An
over-the-air update is not enough.

Run from `apps/mobile`:

```
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "<web client ID from A3>" --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID --value "<iOS client ID from A4>" --visibility plaintext
```

(Newer EAS CLI versions call this `eas env:set` with the same flags and mark `env:create` as
deprecated. Either works. `npx eas-cli@latest env:list --environment production` shows what is
set.)

Also add the same two lines to `apps/mobile/.env` for local development builds (see
`.env.example`). The web app on Vercel does not need them.

Then build and submit as usual:

```
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production      # Lucien signs in to Apple, see C1
```

Nothing changes on the server: it already accepts Google and Apple accounts from Supabase, and no
database migration is needed.

## What is deliberately not in the repo

- The Google client secret and the Apple `.p8` key and client secret: Supabase dashboard only.
- The Google client IDs: EAS environment variables (and your local `.env`).
