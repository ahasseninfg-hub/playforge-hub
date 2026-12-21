import { describe, expect, it } from 'vitest';
import { buildDailyGuessShareText } from './dailyGuessShare';

describe('daily guess share text', () => {
  it('builds a spoiler-free English result grid', () => {
    const text = buildDailyGuessShareText({
      lang: 'en', puzzleNumber: 12, attempts: [
        { correct: false, comparison: { year: 'lower', genre: 'miss', platform: 'miss', studio: 'miss' } },
        { correct: false, comparison: { year: 'exact', genre: 'partial', platform: 'miss', studio: 'miss' } },
        { correct: true, comparison: { year: 'exact', genre: 'exact', platform: 'exact', studio: 'exact' } },
      ], won: true, streak: 3, maxAttempts: 5, url: 'https://www.playforgehub.me/daily-guess',
    });
    expect(text).toContain('PlayForge Hub — Guess the Daily Game #12');
    expect(text).toContain('⬛🟨🟪 (3/5)');
    expect(text).not.toContain('Minecraft');
    expect(text).toContain('https://www.playforgehub.me/daily-guess');
  });

  it('builds a localized Arabic loss grid', () => {
    const text = buildDailyGuessShareText({
      lang: 'ar', puzzleNumber: 1, attempts: [
        { correct: false, comparison: { year: 'higher', genre: 'miss', platform: 'miss', studio: 'miss' } },
        { correct: false, comparison: { year: 'lower', genre: 'partial', platform: 'miss', studio: 'miss' } },
      ], won: false, streak: 0, maxAttempts: 5, url: 'https://www.playforgehub.me/daily-guess',
    });
    expect(text).toContain('خمّن اللعبة اليومية #1');
    expect(text).toContain('⬛🟨 (2/5)');
    expect(text).toContain('هل تستطيع تخمين لعبة اليوم؟');
  });
});