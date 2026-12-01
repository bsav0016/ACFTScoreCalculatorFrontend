import { askForReviewIfDue, cameBack, shouldAskForReview, MIN_DAYS_BETWEEN, STORAGE_KEY, FIRST_FINISH_KEY } from '../components/Calculator/reviewPrompt';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 17, 15, 0, 0);

function fakes({ last, first, available = true, hasAction = true, failStore = false } = {}) {
  const data = {};
  if (last !== undefined) data[STORAGE_KEY] = String(last);
  if (first !== undefined) data[FIRST_FINISH_KEY] = String(first);
  const calls = [];
  return {
    data,
    calls,
    store: {
      get: async (key) => {
        if (failStore) throw new Error('storage down');
        return data[key] ?? null;
      },
      set: async (key, value) => {
        data[key] = value;
      },
    },
    review: {
      isAvailableAsync: async () => available,
      hasAction: () => hasAction,
      requestReview: async () => {
        calls.push('asked');
      },
    },
  };
}

test('asks the first time, then waits the minimum number of days', () => {
  expect(shouldAskForReview(null, NOW)).toBe(true);
  expect(shouldAskForReview(NOW - (MIN_DAYS_BETWEEN - 1) * DAY, NOW)).toBe(false);
  expect(shouldAskForReview(NOW - MIN_DAYS_BETWEEN * DAY, NOW)).toBe(true);
  expect(shouldAskForReview(NOW + DAY, NOW)).toBe(false);
});

test('the person has come back only on a later day than the first finished score', () => {
  expect(cameBack(null, NOW)).toBe(false);
  expect(cameBack(NaN, NOW)).toBe(false);
  expect(cameBack(NOW - 2 * 60 * 60 * 1000, NOW)).toBe(false); // earlier the same day
  expect(cameBack(Date.UTC(2026, 10, 16, 23, 59), Date.UTC(2026, 10, 17, 0, 1))).toBe(true); // minutes apart, across midnight (UTC)
  expect(cameBack(NOW - 3 * DAY, NOW)).toBe(true);
  expect(cameBack(NOW + DAY, NOW)).toBe(false); // a clock that went backwards
});

test('the first finished score never asks; it only remembers when it happened', async () => {
  const f = fakes();
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(false);
  expect(f.calls).toEqual([]);
  expect(f.data[FIRST_FINISH_KEY]).toBe(String(NOW));
  expect(f.data[STORAGE_KEY]).toBeUndefined();
});

test('a second score on the same day does not ask either, and keeps the first date', async () => {
  const f = fakes({ first: NOW - 60 * 60 * 1000 });
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(false);
  expect(f.calls).toEqual([]);
  expect(f.data[FIRST_FINISH_KEY]).toBe(String(NOW - 60 * 60 * 1000));
});

test('a score on a later day asks, and remembers when', async () => {
  const f = fakes({ first: NOW - 3 * DAY });
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(true);
  expect(f.calls).toEqual(['asked']);
  expect(f.data[STORAGE_KEY]).toBe(String(NOW));
});

test('a request soon after an ask does not ask again', async () => {
  const f = fakes({ first: NOW - 30 * DAY, last: NOW - 10 * DAY });
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(false);
  expect(f.calls).toEqual([]);
  const g = fakes({ first: NOW - 300 * DAY, last: NOW - MIN_DAYS_BETWEEN * DAY });
  expect(await askForReviewIfDue({ ...g, now: NOW })).toBe(true);
});

test('nothing is recorded when the store cannot show a prompt', async () => {
  const f = fakes({ first: NOW - 3 * DAY, available: false });
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(false);
  expect(f.data[STORAGE_KEY]).toBeUndefined();
  const g = fakes({ first: NOW - 3 * DAY, hasAction: false });
  expect(await askForReviewIfDue({ ...g, now: NOW })).toBe(false);
  expect(g.data[STORAGE_KEY]).toBeUndefined();
});

test('garbage in storage is treated as nothing stored', async () => {
  const f = fakes({ first: 'yesterday' });
  expect(await askForReviewIfDue({ ...f, now: NOW })).toBe(false);
  expect(f.data[FIRST_FINISH_KEY]).toBe(String(NOW));
});

test('a storage failure never throws and never asks', async () => {
  const f = fakes({ failStore: true });
  await expect(askForReviewIfDue({ ...f, now: NOW })).resolves.toBe(false);
  expect(f.calls).toEqual([]);
});
