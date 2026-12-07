import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

import type { Billing, Payment, User } from '../api';
import { PLAY_PRODUCT } from './play-products';
import type { BillingPeriod, PaidPlan } from './plans';

/**
 * In-app purchases through the phone's app store. Android uses Google Play Billing (store.android.ts),
 * iOS uses Apple In-App Purchase / StoreKit (store.ios.ts), both through expo-iap; the web pays with
 * Flutterwave and never loads any of this (store.ts answers "no store"). Metro picks the file by
 * platform, so the three keep the same shape: the screens (store-purchase, restore, use-store-sync)
 * never branch on the store.
 */

/** A plan's price as the store shows it to this person: their currency, tax included. */
export type StorePrice = { text: string; amount: number; currency: string };
export type StorePrices = Partial<Record<`${PaidPlan}:${BillingPeriod}`, StorePrice>>;

type StorePurchaseBase = {
  productId: string;
  /** Whether the store has been told the purchase was delivered (Android acknowledges; iOS finishes). */
  acknowledged: boolean;
  /** The library's own purchase object, needed to finish the purchase. */
  raw: unknown;
};
/** A Google Play purchase: the server checks it with Google by its purchase token. */
export type AndroidStorePurchase = StorePurchaseBase & {
  platform: 'android';
  purchaseToken: string;
  packageName?: string;
};
/** An Apple purchase: the server checks it with the App Store by its transaction id. */
export type AppleStorePurchase = StorePurchaseBase & {
  platform: 'ios';
  transactionId: string;
};
/** A purchase the store holds for the phone's store account. */
export type StorePurchase = AndroidStorePurchase | AppleStorePurchase;

/** What the server says after checking a purchase (same shape whichever store it was). */
export type StoreVerifyResult = {
  status: 'active' | 'pending' | 'inactive';
  /** False when the app must finish/acknowledge the purchase itself (always so on iOS). */
  acknowledged: boolean;
  payment: Payment | null;
  user: User;
};

/** What the server says after a "Restore purchases". */
export type StoreRestoreResult = {
  restored: boolean;
  /** The store account has a Knowzone subscription, but it belongs to a different Knowzone account. */
  otherAccount: boolean;
  billing: Billing;
  user: User;
};

export type BuyResult =
  /** Paid. Not unlocked yet: the server confirms it with the store first. */
  | { kind: 'purchased'; purchase: StorePurchase }
  /** The store is waiting for the money (cash or a slow bank method). The server unlocks it when it clears. */
  | { kind: 'pending' }
  /** The person closed the store's payment sheet. */
  | { kind: 'cancelled' }
  /** The phone's store account already has this plan: restore it instead. */
  | { kind: 'owned' };

export type StoreErrorCode = 'unavailable' | 'network' | 'product' | 'failed';

/** Why a store call failed, in terms the screens can explain. */
export class StoreError extends Error {
  constructor(
    public code: StoreErrorCode,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** A plan the app store manages: it is cancelled, resumed and changed there, never in Knowzone. */
export const storeManaged = (sub: { provider?: string; method: { type: string } }) =>
  sub.provider === 'google_play' || sub.method.type === 'store';

/** iOS and Android show the app store's flow and prices; the web keeps the Flutterwave screens. */
export const STORE_UI = Platform.OS === 'android' || Platform.OS === 'ios';
export const STORE_NAME = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

const ANDROID_PACKAGE = Constants.expoConfig?.android?.package ?? 'ai.knowzone.app';

/**
 * Opens the store's own page for managing a subscription (cancel, change card, re-subscribe).
 * With a plan, Google Play opens straight on that subscription.
 */
export function openStoreSubscriptions(plan?: PaidPlan | null) {
  const url =
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : plan
        ? `https://play.google.com/store/account/subscriptions?sku=${PLAY_PRODUCT[plan]}&package=${ANDROID_PACKAGE}`
        : 'https://play.google.com/store/account/subscriptions';
  return Linking.openURL(url).catch(() => {});
}

/** Where Google Play codes (gift cards and offer codes) are redeemed. */
export const openStoreRedeem = () => Linking.openURL('https://play.google.com/redeem').catch(() => {});
