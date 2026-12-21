import { describe, expect, it } from 'vitest';
import { buildDailyTriviaShareText } from './dailyTriviaShare';

describe('Daily Trivia spoiler-free share card', () => {
  it('builds the English result grid with score, streak, and challenge URL', () => {
    const text = buildDailyTriviaShareText({
      lang: 'en',
      puzzleNumber: 12,
      results: [true, false, true, false, true],
      correctCount: 3,
      streak: 4,
    });
    expect(text).toContain('Daily Gaming Trivia #12');
    expect(text).toContain('🟪⬛🟪⬛🟪 (3/5) • 🔥 4-day streak');
    expect(text).toContain('https://www.playforgehub.me/daily-trivia');
    expect(text).not.toContain('correct answer');
  });

  it('builds an Arabic result grid without revealing question content', () => {
    const text = buildDailyTriviaShareText({
      lang: 'ar',
      puzzleNumber: 3,
      results: [false, true, true, false, false],
      correctCount: 2,
      streak: 0,
    });
    expect(text).toContain('اختبار الألعاب اليومي #3');
    expect(text).toContain('⬛🟪🟪⬛⬛ (2/5)');
    expect(text).toContain('playforgehub.me/daily-trivia');
    expect(text).not.toContain('سؤال');
  });
});