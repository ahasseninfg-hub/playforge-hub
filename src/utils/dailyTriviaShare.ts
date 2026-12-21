export interface DailyTriviaShareInput {
  lang: 'ar' | 'en';
  puzzleNumber: number;
  results: readonly boolean[];
  correctCount: number;
  streak: number;
  url?: string;
}

export function buildDailyTriviaShareText(input: DailyTriviaShareInput): string {
  const grid = input.results.slice(0, 5).map((correct) => correct ? '🟪' : '⬛').join('');
  const score = `(${Math.max(0, Math.min(5, input.correctCount))}/5)`;
  const url = input.url ?? 'https://www.playforgehub.me/daily-trivia';
  if (input.lang === 'ar') {
    const streak = input.streak > 0 ? ` • 🔥 سلسلة ${input.streak} أيام` : '';
    return [
      `🎮 PlayForge Hub — اختبار الألعاب اليومي #${input.puzzleNumber}`,
      `${grid} ${score}${streak}`,
      'هل تستطيع تحقيق نتيجة أفضل في اختبار اليوم؟',
      url,
    ].join('\n');
  }
  const streak = input.streak > 0 ? ` • 🔥 ${input.streak}-day streak` : '';
  return [
    `🎮 PlayForge Hub — Daily Gaming Trivia #${input.puzzleNumber}`,
    `${grid} ${score}${streak}`,
    'Can you get a higher score in today’s quiz?',
    url,
  ].join('\n');
}