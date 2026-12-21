import { describe, expect, it } from 'vitest';
import {
  DAILY_TRIVIA_STATE_KEY,
  DAILY_TRIVIA_STATS_KEY,
  loadDailyTriviaState,
  loadGuestDailyTriviaStats,
  recordGuestDailyTriviaResult,
  saveDailyTriviaState,
  saveGuestDailyTriviaStats,
  type StorageLike,
} from './dailyTriviaStorage';

function makeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const storage: StorageLike = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
  };
  return { storage, values };
}

const sampleAnswer = {
  questionIndex: 0,
  selectedIndex: 2,
  correct: true,
  correctIndex: 2,
  explanation_en: 'A short fact.',
  explanation_ar: 'معلومة مختصرة.',
};

describe('Daily Trivia local persistence and preview stats', () => {
  it('saves and restores dated run state and guest stats safely', () => {
    const { storage, values } = makeStorage();
    saveDailyTriviaState({ date: '2026-12-21', answers: [sampleAnswer], sessionToken: 'signed-session', finished: false }, storage);
    saveGuestDailyTriviaStats({ totalXp: 115, currentStreak: 3, bestStreak: 3, wins: 3, played: 4, lastDate: '2026-12-21' }, storage);

    expect(loadDailyTriviaState('2026-12-21', storage)).toMatchObject({ date: '2026-12-21', answers: [sampleAnswer], sessionToken: 'signed-session' });
    expect(loadDailyTriviaState('2026-12-22', storage)).toBeNull();
    expect(loadGuestDailyTriviaStats(storage)).toMatchObject({ totalXp: 115, currentStreak: 3, played: 4 });
    expect(values.has(DAILY_TRIVIA_STATE_KEY)).toBe(true);
    expect(values.has(DAILY_TRIVIA_STATS_KEY)).toBe(true);
  });

  it('persists completion claims and rejects malformed tokens, answers, and stats', () => {
    const { storage } = makeStorage({
      [DAILY_TRIVIA_STATE_KEY]: JSON.stringify({
        date: '2026-12-21',
        answers: Array.from({ length: 5 }, (_, index) => ({ ...sampleAnswer, questionIndex: index })),
        sessionToken: 'signed-session',
        completionToken: 'signed-completion-token',
        finished: true,
        won: true,
        correctCount: 5,
        synced: false,
      }),
      [DAILY_TRIVIA_STATS_KEY]: JSON.stringify({ totalXp: -5, currentStreak: 0, bestStreak: 0, wins: 0, played: 0, lastDate: null }),
    });
    expect(loadDailyTriviaState('2026-12-21', storage)).toMatchObject({ completionToken: 'signed-completion-token', synced: false });
    expect(loadGuestDailyTriviaStats(storage)).toMatchObject({ totalXp: 0, currentStreak: 0 });

    const invalid = makeStorage({
      [DAILY_TRIVIA_STATE_KEY]: JSON.stringify({
        date: '2026-12-21', answers: [], sessionToken: 'x'.repeat(8193), finished: false,
      }),
    });
    expect(loadDailyTriviaState('2026-12-21', invalid.storage)).toBeNull();
  });

  it('calculates the guest XP preview and streak award once per date', () => {
    const previous = { totalXp: 100, currentStreak: 2, bestStreak: 2, wins: 2, played: 2, lastDate: '2026-12-20' };
    const perfect = recordGuestDailyTriviaResult(previous, '2026-12-21', 5);
    expect(perfect).toMatchObject({ xpEarned: 115, currentStreak: 3, won: true });
    expect(perfect.stats).toMatchObject({ totalXp: 215, bestStreak: 3, wins: 3, played: 3, lastDate: '2026-12-21' });

    const duplicate = recordGuestDailyTriviaResult(perfect.stats, '2026-12-21', 5);
    expect(duplicate.xpEarned).toBe(0);
    expect(duplicate.stats).toEqual(perfect.stats);

    const loss = recordGuestDailyTriviaResult(previous, '2026-12-21', 2);
    expect(loss).toMatchObject({ xpEarned: 45, currentStreak: 0, won: false });
    expect(loss.stats.currentStreak).toBe(0);
  });
});