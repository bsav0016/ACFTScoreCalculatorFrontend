// When to ask for a store rating. The old rule asked on 1 in 10 opens of the calculator, which lands in the middle of
// typing numbers. This asks right after something went well (a score saved, a score shared), but only once the person has
// come back: the first finished score only starts the clock, and the ask can come on a later day. People who come back to
// score again are the happiest, and the first score is often a one-time look. It asks at most once every MIN_DAYS_BETWEEN
// days. The stores apply their own limits on top of this, so a request may still show nothing.
// Kept free of React Native imports so it can be unit tested.
export const MIN_DAYS_BETWEEN = 120;
export const STORAGE_KEY = 'review-asked-at';
export const FIRST_FINISH_KEY = 'review-first-finish-at';

const DAY_MS = 24 * 60 * 60 * 1000;

/** `lastAskedAt` is a millisecond timestamp, or null/garbage if we never asked. */
export function shouldAskForReview(lastAskedAt, now) {
  if (!Number.isFinite(lastAskedAt)) return true;
  if (lastAskedAt > now) return false; // a clock that went backwards: wait rather than ask twice in a row
  return now - lastAskedAt >= MIN_DAYS_BETWEEN * DAY_MS;
}

/** True when `now` is on a later (UTC) day than the first finished score: the person came back. */
export function cameBack(firstFinishAt, now) {
  if (!Number.isFinite(firstFinishAt)) return false;
  return Math.floor(now / DAY_MS) > Math.floor(firstFinishAt / DAY_MS);
}

const asTime = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Call after a score was saved or shared. The first time only remembers when it happened; on a later day it asks for a
 * rating if it is time. `store` is { get(key), set(key, value) } (AsyncStorage) and `review` is expo-store-review.
 * Never throws: asking for a rating must not break saving or sharing.
 */
export async function askForReviewIfDue({ store, review, now = Date.now() }) {
  try {
    const first = asTime(await store.get(FIRST_FINISH_KEY));
    if (first === null) {
      await store.set(FIRST_FINISH_KEY, String(now));
      return false;
    }
    if (!cameBack(first, now)) return false;
    if (!shouldAskForReview(asTime(await store.get(STORAGE_KEY)), now)) return false;
    if (!(await review.isAvailableAsync()) || !review.hasAction()) return false;
    await store.set(STORAGE_KEY, String(now));
    await review.requestReview();
    return true;
  } catch {
    return false;
  }
}
