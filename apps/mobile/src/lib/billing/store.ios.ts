import type { ProductSubscriptionIOS, Purchase, PurchaseIOS } from 'expo-iap';

import { api } from '../api';
import { USE_MOCKS } from '../config';
import { APPLE_PRODUCT, APPLE_SKUS } from './apple-products';
import type { BillingPeriod, PaidPlan } from './plans';
import {
  StoreError,
  type BuyResult,
  type StorePrices,
  type StorePurchase,
  type StoreRestoreResult,
  type StoreVerifyResult,
} from './store-types';

export * from './store-types';

/**
 * Apple In-App Purchase through expo-iap (StoreKit 2). The app only starts the purchase and passes the
 * transaction id on: the server checks it with Apple's App Store Server API, unlocks the plan, and the
 * app finishes the StoreKit transaction. Needs a development or store build; in Expo Go (no native
 * module) every call says "unavailable".
 */
type Iap = typeof import('expo-iap');

/** Real purchases need the real server; demo mode keeps its pretend store (ServerPayment). */
export const STORE_PURCHASES = !USE_MOCKS;

let connection: Promise<Iap> | null = null;

const codeOf = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? '');
const NETWORK = ['network-error', 'service-timeout', 'service-disconnected', 'service-error', 'remote-error'];
const DROPPED = ['not-prepared', 'connection-closed', 'service-disconnected', 'init-connection'];

function storeError(e: unknown) {
  if (e instanceof StoreError) return e;
  const code = codeOf(e);
  const message = e instanceof Error ? e.message : undefined;
  if (NETWORK.includes(code)) return new StoreError('network', message);
  if (['billing-unavailable', 'iap-not-available', 'feature-not-supported', ...DROPPED].includes(code))
    return new StoreError('unavailable', message);
  if (['sku-not-found', 'item-unavailable', 'empty-sku-list', 'query-product'].includes(code))
    return new StoreError('product', message);
  return new StoreError('failed', message);
}

/** One connection to StoreKit for the life of the app, made the first time it's needed. */
function connect(): Promise<Iap> {
  if (!STORE_PURCHASES) return Promise.reject(new StoreError('unavailable'));
  connection ??= (async () => {
    const iap = await import('expo-iap');
    await iap.initConnection();
    return iap;
  })();
  return connection.catch((e) => {
    connection = null;
    // No native module (Expo Go), or StoreKit unavailable on this device.
    throw codeOf(e) ? storeError(e) : new StoreError('unavailable', e instanceof Error ? e.message : undefined);
  });
}

/** Runs a store call, reconnecting once if StoreKit dropped the connection in the background. */
async function withStore<T>(run: (iap: Iap) => Promise<T>, retry = true): Promise<T> {
  try {
    return await run(await connect());
  } catch (e) {
    if (!retry || !DROPPED.includes(codeOf(e))) throw storeError(e);
    connection = null;
    try {
      return await run(await connect());
    } catch (again) {
      throw storeError(again);
    }
  }
}

const key = (plan: PaidPlan, period: BillingPeriod) => `${plan}:${period}` as const;

async function loadProducts(iap: Iap) {
  const found = (await iap.fetchProducts({ skus: APPLE_SKUS, type: 'subs' })) ?? [];
  return found.filter((p): p is ProductSubscriptionIOS => p.platform === 'ios' && p.type === 'subs');
}

/** Apple's prices for this person (their country's currency, tax included). Null if StoreKit can't be reached. */
export async function loadStorePrices(): Promise<StorePrices | null> {
  try {
    const products = await withStore(loadProducts);
    const prices: StorePrices = {};
    for (const plan of Object.keys(APPLE_PRODUCT) as PaidPlan[])
      for (const period of Object.keys(APPLE_PRODUCT[plan]) as BillingPeriod[]) {
        const product = products.find((p) => p.id === APPLE_PRODUCT[plan][period]);
        if (!product) continue;
        prices[key(plan, period)] = {
          text: product.displayPrice,
          amount: product.price ?? 0,
          currency: product.currency,
        };
      }
    return Object.keys(prices).length ? prices : null;
  } catch {
    return null;
  }
}

const toStorePurchase = (p: Purchase): StorePurchase | null => {
  const ios = p as PurchaseIOS;
  return ios.transactionId
    ? { platform: 'ios', transactionId: ios.transactionId, productId: p.productId, acknowledged: false, raw: p }
    : null;
};

const isOurs = (p: Purchase) => APPLE_SKUS.includes(p.productId) || !!p.ids?.some((id) => APPLE_SKUS.includes(id));

async function owned(iap: Iap) {
  const purchases = await iap.getAvailablePurchases();
  return purchases.filter((p) => isOurs(p) && p.purchaseState === 'purchased');
}

/** Knowzone subscriptions the phone's Apple ID holds (for "Restore purchases" and finishing a purchase). */
export async function ownedPurchases(): Promise<StorePurchase[]> {
  const purchases = await withStore(owned);
  return purchases.map(toStorePurchase).filter((p): p is StorePurchase => !!p);
}

/**
 * Opens the App Store's payment sheet for a plan and waits for the result. The Knowzone user id travels
 * with the purchase (StoreKit's appAccountToken), so the server can tell whose it is. A plan the Apple ID
 * already holds in the Knowzone group is switched by StoreKit itself (upgrade, downgrade or crossgrade).
 */
export function buyPlan(order: { plan: PaidPlan; period: BillingPeriod; userId: string }): Promise<BuyResult> {
  return withStore(async (iap) => {
    const sku = APPLE_PRODUCT[order.plan][order.period];
    const products = await loadProducts(iap);
    if (!products.some((p) => p.id === sku)) throw new StoreError('product');

    // Already holds exactly this product: restore it instead of charging again.
    const current = (await owned(iap).catch(() => []))[0];
    if (current && (current.productId === sku || current.ids?.includes(sku))) return { kind: 'owned' } as const;

    return new Promise<BuyResult>((resolve, reject) => {
      let settled = false;
      const finish = (act: () => void) => {
        if (settled) return;
        settled = true;
        bought.remove();
        failed.remove();
        act();
      };
      const fail = (e: unknown) => {
        const code = codeOf(e);
        if (code === 'user-cancelled') finish(() => resolve({ kind: 'cancelled' }));
        else if (code === 'already-owned') finish(() => resolve({ kind: 'owned' }));
        // Ask to Buy / Screen Time: the payment is deferred until a parent approves it.
        else if (code === 'deferred-payment' || code === 'pending') finish(() => resolve({ kind: 'pending' }));
        else finish(() => reject(storeError(e)));
      };
      const bought = iap.purchaseUpdatedListener((p) => {
        if (p.productId !== sku && !p.ids?.includes(sku)) return;
        if (p.purchaseState === 'pending') return finish(() => resolve({ kind: 'pending' }));
        const purchase = toStorePurchase(p);
        if (purchase) finish(() => resolve({ kind: 'purchased', purchase }));
        else fail(new StoreError('failed'));
      });
      const failed = iap.purchaseErrorListener(fail);
      iap
        .requestPurchase({
          type: 'subs',
          request: { apple: { sku, appAccountToken: order.userId } },
        })
        .catch(fail);
    });
    // Never retried by itself: a second try could open a second payment sheet.
  }, false);
}

/**
 * Tells StoreKit the transaction is finished, once the server has unlocked the plan. An unfinished
 * transaction is re-delivered by StoreKit until it's finished.
 */
export async function finishPurchase(purchase: StorePurchase): Promise<void> {
  try {
    const iap = await connect();
    await iap.finishTransaction({ purchase: purchase.raw as Purchase, isConsumable: false });
  } catch {
    // StoreKit unreachable, or already finished: it re-delivers the transaction until it's finished.
  }
}

/** Sends an App Store purchase to the server to check with Apple and unlock the plan. */
export async function verifyPurchase(purchase: StorePurchase): Promise<StoreVerifyResult> {
  if (purchase.platform !== 'ios') throw new StoreError('failed');
  const { status, acknowledged, payment, user } = await api.verifyApplePurchase({ transactionId: purchase.transactionId });
  return { status, acknowledged, payment, user };
}

/** "Restore purchases": checks the transactions the Apple ID holds against the server. */
export async function restoreOwned(): Promise<StoreRestoreResult> {
  const purchases = await ownedPurchases();
  const r = await api.restoreApplePurchases(
    purchases.flatMap((p) => (p.platform === 'ios' ? [{ transactionId: p.transactionId }] : [])),
  );
  // StoreKit keeps re-delivering a transaction until it's finished; once the server has it, finish it.
  await Promise.all(purchases.map(finishPurchase));
  return r;
}

/**
 * Picks up any purchase the app paid for but never got to confirm (closed or offline right after), asks
 * the server to unlock it, and finishes it. Returns the refreshed user, or null if there was nothing to do.
 */
export async function syncUnconfirmed(): Promise<{ user: StoreRestoreResult['user'] } | null> {
  const purchases = await ownedPurchases();
  if (!purchases.length) return null;
  const r = await api.restoreApplePurchases(
    purchases.flatMap((p) => (p.platform === 'ios' ? [{ transactionId: p.transactionId }] : [])),
  );
  await Promise.all(purchases.map(finishPurchase));
  return { user: r.user };
}
