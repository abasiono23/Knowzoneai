# Apple In-App Purchase setup (the iOS app)

Paid plans in the iOS app must go through Apple In-App Purchase (StoreKit) — Apple rejects any other
payment method for digital subscriptions. The web keeps Flutterwave and Android keeps Google Play; all
three unlock the same plan on the server.

The app starts the purchase with StoreKit and sends the transaction id to the server. The server confirms
it with Apple's **App Store Server API**, unlocks the plan and credits, and the app finishes the StoreKit
transaction. Apple's **App Store Server Notifications V2** keep renewals, cancellations, refunds and
expiries in step.

## 1. Create the subscription products (App Store Connect)

In App Store Connect → your app → **Subscriptions**, create one **subscription group** called `knowzone`,
then add six **auto-renewable subscriptions** in it. The product ids must match exactly (they can't be
renamed later), and are mapped on the server in `apps/server/src/data/plans.ts` and in the app in
`apps/mobile/src/lib/billing/apple-products.ts`:

| Product id             | Plan | Duration  |
| ---------------------- | ---- | --------- |
| `knowzone_plus_month`  | Plus | 1 month   |
| `knowzone_plus_term`   | Plus | 2 months* |
| `knowzone_plus_year`   | Plus | 1 year    |
| `knowzone_pro_month`   | Pro  | 1 month   |
| `knowzone_pro_term`    | Pro  | 2 months* |
| `knowzone_pro_year`    | Pro  | 1 year    |

\* Apple's auto-renewable durations are 1 week / 1 / 2 / 3 / 6 months / 1 year. A "term" (3 school months)
has no exact Apple duration — pick **2 months** (closest renewing option) or **3 months** if offered in
your region, and set the price to match. Durations and **prices are set per region in App Store Connect**;
the server never charges an amount for an App Store purchase (it reads Apple's price from the receipt).

Give every product a localized display name and description, and add the required review screenshot.

## 2. Create the In-App Purchase key (credentials)

App Store Connect → **Users and Access → Integrations → In-App Purchase** → **(+)** to generate a key:

- Copy the **Issuer ID** (shown above the keys list) → `APPLE_IAP_ISSUER_ID`
- Copy the new key's **Key ID** → `APPLE_IAP_KEY_ID`
- **Download the `.p8`** (you can only download it once) → its contents go in `APPLE_IAP_PRIVATE_KEY`

Set these on Render (never commit them):

```
APPLE_IAP_ISSUER_ID=<issuer id>
APPLE_IAP_KEY_ID=<key id>
APPLE_IAP_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----
APPLE_BUNDLE_ID=ai.knowzone.app
APPLE_ENVIRONMENT=production
```

`APPLE_IAP_PRIVATE_KEY` may keep real newlines or use `\n`; both are accepted. If any of the three
credentials is missing, Apple verification returns a clean "not configured" (503) — it never crashes.

## 3. Point Apple's notifications at the server

App Store Connect → your app → **App Information → App Store Server Notifications** (and the Sandbox field):

- **Production** and **Sandbox** URL: `https://<your API host>/webhooks/apple`
- Version: **Version 2**

There is no shared secret to set: the notification is signed by Apple, and the server re-reads the
authoritative state from Apple before changing anything, so a forged or replayed notice can't unlock or
end a plan.

## 4. Testing

- **Sandbox testers**: App Store Connect → Users and Access → **Sandbox → Testers**. On an iOS device,
  sign the test Apple ID into Settings → App Store → Sandbox Account. Set `APPLE_ENVIRONMENT=sandbox` (or
  leave `production`; the server falls back to sandbox automatically).
- Build with a development or TestFlight build (expo-iap needs native code; it isn't in Expo Go).
- Buy a plan, confirm the plan unlocks and a receipt appears, then test Restore Purchases, cancel (in
  Settings → Apple ID → Subscriptions), and a refund request through App Store Connect.
