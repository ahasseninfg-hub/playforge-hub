export function formatCompactCounter(current: number, total: number): string {
  const safeCurrent = Math.max(0, Math.floor(current));
  const safeTotal = Math.max(0, Math.floor(total));
  return `${safeCurrent} / ${safeTotal}`;
}

export function getMobileScrollBehavior(prefersReducedMotion: boolean): ScrollBehavior {
  return prefersReducedMotion ? 'instant' : 'smooth';
}

export const dailyChallengeCardHeaderClass = 'flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between';
export const dailyChallengeTitleClass = 'line-clamp-2 break-words text-sm font-bold text-[var(--text-primary)]';