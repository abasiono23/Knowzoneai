import { api } from '../api';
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
 * No app store here (the web): payments go through Flutterwave. Metro loads store.android.ts on Android
 * and store.ios.ts on iOS instead of this file.
 */
export const STORE_PURCHASES = false;

export async function loadStorePrices(): Promise<StorePrices | null> {
  return null;
}

export async function buyPlan(_order: { plan: PaidPlan; period: BillingPeriod; userId: string }): Promise<BuyResult> {
  throw new StoreError('unavailable');
}

export async function finishPurchase(_purchase: StorePurchase): Promise<void> {}

export async function ownedPurchases(): Promise<StorePurchase[]> {
  return [];
}

export async function verifyPurchase(_purchase: StorePurchase): Promise<StoreVerifyResult> {
  throw new StoreError('unavailable');
}

/** On the web, plans belong to the Knowzone account: signing in restores them (no store to ask). */
export async function restoreOwned(): Promise<StoreRestoreResult> {
  const r = await api.restorePurchases();
  return { ...r, otherAccount: false };
}

export async function syncUnconfirmed(): Promise<{ user: StoreRestoreResult['user'] } | null> {
  return null;
}
