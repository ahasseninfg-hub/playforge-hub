import { describe, expect, it } from 'vitest';
import { DAILY_GUESS_STATE_KEY, DAILY_GUESS_STATS_KEY, loadDailyGuessState, loadGuestDailyStats, recordGuestDailyResult, saveDailyGuessState, saveGuestDailyStats } from './dailyGuessStorage';

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    values,
  };
}

describe('daily guess local persistence', () => {
  it('safely saves and restores a valid guest result and play state', () => {
    const store = storage();
    saveGuestDailyStats({ totalXp: 115, currentStreak: 3, bestStreak: 3, wins: 1, played: 1, lastDate: '2026-12-21' }, store);
    saveDailyGuessState({ date: '2026-12-21', guesses: [], attemptToken: 'signed-token', completionToken: 'signed-completion-token', finished: true, statsRecorded: false, answer: { title: 'Game', titleAr: 'لعبة', year: 2020, studio: 'Studio', genres_en: [], genres_ar: [], funFact_en: '', funFact_ar: '', blurLevel: 0 } }, store);
    expect(loadGuestDailyStats(store)).toMatchObject({ totalXp: 115, currentStreak: 3, played: 1 });
    expect(loadDailyGuessState('2026-12-21', store)).toMatchObject({ date: '2026-12-21', finished: true, completionToken: 'signed-completion-token', statsRecorded: false });
    expect(store.values.has(DAILY_GUESS_STATS_KEY)).toBe(true);
    expect(store.values.has(DAILY_GUESS_STATE_KEY)).toBe(true);
  });

  it('rejects corrupt, out-of-range, and wrong-date browser state without throwing', () => {
    const store = storage({
      [DAILY_GUESS_STATS_KEY]: '{broken',
      [DAILY_GUESS_STATE_KEY]: JSON.stringify({ date: '2026-12-20', guesses: Array(6).fill('x'), finished: false }),
    });
    expect(loadGuestDailyStats(store)).toMatchObject({ totalXp: 0, currentStreak: 0, played: 0 });
    expect(loadDailyGuessState('2026-12-21', store)).toBeNull();
    const malicious = storage({ [DAILY_GUESS_STATS_KEY]: JSON.stringify({ totalXp: 999999, currentStreak: -3, bestStreak: 1, wins: 1, played: 0, lastDate: '<script>' }) });
    expect(loadGuestDailyStats(malicious)).toMatchObject({ totalXp: 0, currentStreak: 0, bestStreak: 0, played: 0, lastDate: null });
    const invalidToken = storage({
      [DAILY_GUESS_STATE_KEY]: JSON.stringify({ date: '2026-12-21', guesses: [], attemptToken: 'signed', completionToken: 'x'.repeat(8193), finished: false }),
    });
    expect(loadDailyGuessState('2026-12-21', invalidToken)).toBeNull();
  });

  it('calculates guest XP, streak bonuses, participation, and once-per-day protection', () => {
    const first = recordGuestDailyResult({ totalXp: 0, currentStreak: 0, bestStreak: 0, wins: 0, played: 0, lastDate: null }, '2026-12-21', true, 1, 5);
    expect(first).toMatchObject({ xpEarned: 100, stats: { currentStreak: 1, totalXp: 100, wins: 1 } });
    expect(recordGuestDailyResult(first.stats, '2026-12-21', true, 1, 5)).toMatchObject({ xpEarned: 0, stats: first.stats });
    const second = recordGuestDailyResult(first.stats, '2026-12-22', true, 3, 5);
    const third = recordGuestDailyResult(second.stats, '2026-12-23', true, 5, 5);
    expect(second).toMatchObject({ xpEarned: 70, stats: { currentStreak: 2 } });
    expect(third).toMatchObject({ xpEarned: 50, stats: { currentStreak: 3, bestStreak: 3 } });
    expect(recordGuestDailyResult(third.stats, '2026-12-24', false, 5, 5)).toMatchObject({ xpEarned: 15, stats: { currentStreak: 0, played: 4 } });
  });
});