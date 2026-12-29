import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

/**
 * Asks for an App Store / Play rating at a genuine high point (a strong quiz score, a finished course),
 * never on a schedule or at launch. The OS throttles how often its own dialog actually shows (iOS allows
 * about three a year), so this only decides *when to try*: after a couple of wins, and at most once every
 * ~60 days from our side. Rating is always best-effort and must never disrupt the screen that called it.
 */
const WINS_KEY = 'kz-review-wins';
const LAST_KEY = 'kz-review-asked-at';
const WINS_BEFORE_ASK = 2;
const MIN_DAYS_BETWEEN = 60;
const DAY = 24 * 60 * 60 * 1000;

/** Call at a positive moment. Safe to call often; it rate-limits itself. */
export async function maybeAskForReview(): Promise<void> {
  try {
    if (!(await StoreReview.isAvailableAsync())) return;
    const last = Number((await AsyncStorage.getItem(LAST_KEY)) ?? 0);
    if (last && Date.now() - last < MIN_DAYS_BETWEEN * DAY) return;
    const wins = Number((await AsyncStorage.getItem(WINS_KEY)) ?? 0) + 1;
    if (wins < WINS_BEFORE_ASK) {
      await AsyncStorage.setItem(WINS_KEY, String(wins));
      return;
    }
    await AsyncStorage.multiSet([
      [WINS_KEY, '0'],
      [LAST_KEY, String(Date.now())],
    ]);
    await StoreReview.requestReview();
  } catch {
    // Best-effort: a rating prompt failing must never affect the screen.
  }
}
