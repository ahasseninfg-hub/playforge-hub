export type DailyGuessShareComparison = {
  year: 'exact' | 'higher' | 'lower';
  genre: 'exact' | 'partial' | 'miss';
  platform: 'exact' | 'partial' | 'miss';
  studio: 'exact' | 'miss';
};

export interface DailyGuessShareAttempt {
  correct: boolean;
  comparison: DailyGuessShareComparison;
}

export interface DailyGuessShareInput {
  lang: 'ar' | 'en';
  puzzleNumber: number;
  attempts: DailyGuessShareAttempt[];
  won: boolean;
  streak: number;
  maxAttempts: number;
  url: string;
}

function emojiForAttempt(attempt: DailyGuessShareAttempt): string {
  if (attempt.correct) return '🟪';
  const comparison = attempt.comparison;
  return comparison.genre === 'partial' || comparison.platform === 'partial' || comparison.year === 'exact'
    ? '🟨'
    : '⬛';
}

export function buildDailyGuessShareText(input: DailyGuessShareInput): string {
  const attempts = input.attempts.slice(0, Math.max(1, input.maxAttempts));
  const grid = attempts.map(emojiForAttempt).join('');
  const score = `(${attempts.length}/${input.maxAttempts})`;
  if (input.lang === 'ar') {
    const streak = input.streak > 0 ? ` • 🔥 سلسلة ${input.streak} أيام` : '';
    return [
      `🎮 PlayForge Hub — خمّن اللعبة اليومية #${input.puzzleNumber}`,
      `${grid} ${score}${streak}`,
      input.won ? 'هل تستطيع تخمين لعبة اليوم أسرع مني؟' : 'هل تستطيع تخمين لعبة اليوم؟ لم أتمكن من حلها!',
      input.url,
    ].join('\n');
  }
  const streak = input.streak > 0 ? ` • 🔥 ${input.streak}-day streak` : '';
  return [
    `🎮 PlayForge Hub — Guess the Daily Game #${input.puzzleNumber}`,
    `${grid} ${score}${streak}`,
    input.won ? 'Can you guess today’s game faster than me?' : 'I missed today’s game — can you solve it?',
    input.url,
  ].join('\n');
}