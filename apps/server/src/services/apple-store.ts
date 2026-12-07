import { X509Certificate } from 'node:crypto';

import { SignJWT, compactVerify, decodeJwt, decodeProtectedHeader, importPKCS8, importX509 } from 'jose';

import { config } from '../config.js';
import { AppError } from '../lib/errors.js';

/**
 * Apple In-App Purchase, server side (App Store Server API): reads a subscription's current status by a
 * transaction id, and verifies the signed payloads Apple sends. The server signs in with an In-App
 * Purchase key (a .p8 the owner creates in App Store Connect); its id, issuer and contents live in the
 * APPLE_IAP_* environment.
 *
 * Trust mirrors Google Play: the authoritative state always comes from a call to Apple over an
 * authenticated TLS connection (getSubscriptionStatus), keyed by a transaction id. A forged id simply
 * isn't found. Apple's signed JWS payloads are additionally verified against their certificate chain.
 * Docs: developer.apple.com/documentation/appstoreserverapi
 */

const PROD = 'https://api.storekit.itunes.apple.com';
const SANDBOX = 'https://api.storekit-sandbox.itunes.apple.com';
const AUDIENCE = 'appstoreconnect-v1';

export const appleIapConfigured = () =>
  !!(config.APPLE_IAP_ISSUER_ID && config.APPLE_IAP_KEY_ID && config.APPLE_IAP_PRIVATE_KEY);

const notConfigured = () => new AppError(503, 'Apple purchases aren’t set up on this server yet', 'not-configured');

/** The .p8 contents, with escaped newlines (\n) turned back into real ones if the host stored it that way. */
const privateKeyPem = () => config.APPLE_IAP_PRIVATE_KEY?.includes('\\n')
  ? config.APPLE_IAP_PRIVATE_KEY.replace(/\\n/g, '\n')
  : config.APPLE_IAP_PRIVATE_KEY;

let cachedToken: { token: string; expiresAt: number } | null = null;

/** A short-lived ES256 bearer token for the App Store Server API, signed with the In-App Purchase key. */
async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  if (!appleIapConfigured()) throw notConfigured();
  const key = await importPKCS8(privateKeyPem()!, 'ES256');
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ bid: config.APPLE_BUNDLE_ID })
    .setProtectedHeader({ alg: 'ES256', kid: config.APPLE_IAP_KEY_ID!, typ: 'JWT' })
    .setIssuer(config.APPLE_IAP_ISSUER_ID!)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + 15 * 60)
    .sign(key);
  // Re-used until a minute before it expires.
  cachedToken = { token, expiresAt: (now + 15 * 60) * 1000 };
  return token;
}

/** Apple's answer was a clear "no" (unknown/malformed transaction id), not an outage. */
export class AppleRejected extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type FetchResult<T> = { ok: true; body: T } | { ok: false; status: number; message: string };

async function getFrom<T>(base: string, path: string): Promise<FetchResult<T>> {
  const token = await accessToken();
  const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = (await res.json().catch(() => ({}))) as T & { errorMessage?: string; errorCode?: number };
  if (!res.ok) return { ok: false, status: res.status, message: `Apple ${res.status}: ${body.errorMessage ?? body.errorCode ?? 'request failed'}` };
  return { ok: true, body };
}

/** Where a subscription stands, the fields Knowzone uses (mirrors PlaySubscription). */
export type AppleSubscription = {
  /** 1 active, 2 expired, 3 billing retry (on hold), 4 billing grace period, 5 revoked. */
  status: number;
  productId: string;
  /** The latest transaction Apple charged for this subscription. */
  transactionId: string;
  /** The stable id for the whole subscription (survives renewals); what Knowzone keys a purchase on. */
  originalTransactionId: string;
  /** Effective end of paid time (grace-period aware). */
  expiresAt: number | null;
  autoRenew: boolean;
  bundleId: string;
  /** The Knowzone user id the app attached when buying (appAccountToken). */
  accountId: string | null;
  environment: string;
  revoked: boolean;
  /** The recurring price in minor units (cents) and its currency, when Apple gives one. */
  price: { amount: number; currency: string } | null;
};

type SubStatusResponse = {
  environment?: string;
  bundleId?: string;
  data?: {
    subscriptionGroupIdentifier?: string;
    lastTransactions?: {
      originalTransactionId?: string;
      status?: number;
      signedTransactionInfo?: string;
      signedRenewalInfo?: string;
    }[];
  }[];
};

type TxPayload = {
  transactionId?: string;
  originalTransactionId?: string;
  bundleId?: string;
  productId?: string;
  expiresDate?: number;
  type?: string;
  appAccountToken?: string;
  environment?: string;
  revocationDate?: number;
  price?: number;
  currency?: string;
};

type RenewalPayload = {
  autoRenewStatus?: number;
  gracePeriodExpiresDate?: number;
  renewalPrice?: number;
  currency?: string;
};

/**
 * Where a subscription purchase stands (Get All Subscription Statuses). Tries the configured environment
 * first, then the other (a sandbox transaction isn't in production and the reverse), so TestFlight and
 * live both work. Throws AppleRejected for a transaction id Apple doesn't know.
 */
export async function getSubscriptionStatus(transactionId: string): Promise<AppleSubscription> {
  const first = config.APPLE_ENVIRONMENT === 'sandbox' ? SANDBOX : PROD;
  const second = first === PROD ? SANDBOX : PROD;
  const path = `/inApps/v1/subscriptions/${encodeURIComponent(transactionId)}`;
  let res = await getFrom<SubStatusResponse>(first, path);
  // Not in this environment: the transaction may live in the other one.
  if (!res.ok && (res.status === 404 || res.status === 400)) {
    const other = await getFrom<SubStatusResponse>(second, path);
    if (other.ok || ![404, 400].includes(other.status)) res = other;
  }
  if (!res.ok) {
    // 400/404 unknown transaction; 401/403/5xx are ours or Apple's to fix (retry).
    if ([400, 404].includes(res.status)) throw new AppleRejected(res.status, res.message);
    throw new Error(res.message);
  }

  const group = res.body.data?.[0];
  const last = group?.lastTransactions?.[0];
  if (!last?.signedTransactionInfo) throw new AppleRejected(404, 'Apple returned no transaction for that id');
  const tx = await verifyAppleJws<TxPayload>(last.signedTransactionInfo);
  const renewal = last.signedRenewalInfo ? await verifyAppleJws<RenewalPayload>(last.signedRenewalInfo) : {};

  const status = last.status ?? 0;
  const grace = status === 4 && renewal.gracePeriodExpiresDate ? renewal.gracePeriodExpiresDate : null;
  const expiresAt = grace ?? tx.expiresDate ?? null;
  const priceMinor = tx.price ?? renewal.renewalPrice;
  const currency = tx.currency ?? renewal.currency;
  return {
    status,
    productId: tx.productId ?? '',
    transactionId: tx.transactionId ?? transactionId,
    originalTransactionId: tx.originalTransactionId ?? last.originalTransactionId ?? transactionId,
    expiresAt: typeof expiresAt === 'number' ? expiresAt : null,
    autoRenew: renewal.autoRenewStatus === 1,
    bundleId: tx.bundleId ?? res.body.bundleId ?? '',
    accountId: tx.appAccountToken ?? null,
    environment: tx.environment ?? res.body.environment ?? '',
    revoked: status === 5 || !!tx.revocationDate,
    // Apple gives the price in milliunits (1990 = 1.99); Knowzone stores minor units (cents).
    price: priceMinor != null && currency ? { amount: Math.round(priceMinor / 10), currency } : null,
  };
}

// ─── App Store Server Notifications V2 ──────────────────────────────────────────

export type AppleNotification = {
  notificationType: string;
  subtype?: string;
  /** The transaction the notice is about, used to re-read the authoritative state from Apple. */
  transactionId: string | null;
  bundleId: string | null;
  environment: string | null;
};

type NotificationPayload = {
  notificationType?: string;
  subtype?: string;
  data?: { bundleId?: string; environment?: string; signedTransactionInfo?: string };
};

/** Verifies and reads an App Store Server Notification (the `signedPayload`). Throws AppleRejected if it isn't genuine. */
export async function decodeNotification(signedPayload: string): Promise<AppleNotification> {
  const payload = await verifyAppleJws<NotificationPayload>(signedPayload);
  const data = payload.data;
  let transactionId: string | null = null;
  if (data?.signedTransactionInfo) {
    const tx = await verifyAppleJws<TxPayload>(data.signedTransactionInfo);
    transactionId = tx.transactionId ?? null;
  }
  return {
    notificationType: payload.notificationType ?? '',
    subtype: payload.subtype,
    transactionId,
    bundleId: data?.bundleId ?? null,
    environment: data?.environment ?? null,
  };
}

// ─── Apple JWS verification ─────────────────────────────────────────────────────

/**
 * Verifies one of Apple's signed JWS payloads and returns its contents. The certificate chain in the
 * header (x5c) must be internally valid — each certificate signed by the next, ending in a self-signed
 * Apple root — and must really sign the payload. This rejects forged or tampered payloads; the
 * authoritative state is always re-read from Apple over TLS besides, so a notice can never change a plan
 * on its own. Throws AppleRejected when the signature or chain doesn't hold.
 */
export async function verifyAppleJws<T>(jws: string): Promise<T> {
  let header: { x5c?: string[]; alg?: string };
  try {
    header = decodeProtectedHeader(jws) as { x5c?: string[]; alg?: string };
  } catch {
    throw new AppleRejected(400, 'Not a readable signed payload');
  }
  const chain = header.x5c;
  if (!Array.isArray(chain) || chain.length < 2) throw new AppleRejected(400, 'Signed payload has no certificate chain');

  let certs: X509Certificate[];
  try {
    certs = chain.map((der) => new X509Certificate(Buffer.from(der, 'base64')));
  } catch {
    throw new AppleRejected(400, 'Signed payload has an unreadable certificate');
  }

  const now = new Date();
  for (const cert of certs) {
    if (new Date(cert.validFrom) > now || new Date(cert.validTo) < now)
      throw new AppleRejected(400, 'A certificate in the chain is outside its validity dates');
  }
  // Each certificate must be issued (signed) by the next one up the chain.
  for (let i = 0; i < certs.length - 1; i++) {
    if (!certs[i].verify(certs[i + 1].publicKey)) throw new AppleRejected(400, 'Broken certificate chain');
  }
  const root = certs[certs.length - 1];
  // The chain must end in a self-signed Apple root.
  if (!root.verify(root.publicKey)) throw new AppleRejected(400, 'Chain does not end in a self-signed root');
  if (!/apple/i.test(root.subject)) throw new AppleRejected(400, 'Chain is not rooted at an Apple certificate');

  try {
    const key = await importX509(certs[0].toString(), header.alg ?? 'ES256');
    await compactVerify(jws, key);
  } catch {
    throw new AppleRejected(400, 'Signature does not match the certificate');
  }
  return decodeJwt(jws) as T;
}
