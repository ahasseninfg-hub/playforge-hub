export interface DailyArcadeProgress {
  completed: boolean;
  won: boolean;
  score: number;
  completedAt: string;
}

export interface DailyArcadeStats {
  bestScore: number;
  currentStreak: number;
  lastDate: string | null;
  dailyResults: Record<string, DailyArcadeProgress>;
}

const STORAGE_KEY = 'playforge_daily_arcade_v1';
const EMPTY_STATS: DailyArcadeStats = { bestScore: 0, currentStreak: 0, lastDate: null, dailyResults: {} };

export function getActiveDailyArcadeStreak(streak: number, lastDate: string | null, today: string): number {
  if (!lastDate || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return 0;
  const yesterday = new Date(`${today}T00:00:00.000Z`);
  if (!Number.isFinite(yesterday.getTime()) || yesterday.toISOString().slice(0, 10) !== today || !Number.isFinite(streak)) return 0;
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayLabel = yesterday.toISOString().slice(0, 10);
  return lastDate === today || lastDate === yesterdayLabel ? Math.max(0, Math.floor(streak)) : 0;
}

export function loadDailyArcadeStats(slug: string): DailyArcadeStats {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${slug}`) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return { ...EMPTY_STATS, dailyResults: {} };
    const record = parsed as Record<string, unknown>;
    const dailyResults = record.dailyResults && typeof record.dailyResults === 'object'
      ? record.dailyResults as Record<string, DailyArcadeProgress>
      : {};
    const lastDate = typeof record.lastDate === 'string' ? record.lastDate : null;
    return {
      bestScore: typeof record.bestScore === 'number' && Number.isFinite(record.bestScore) ? Math.max(0, Math.floor(record.bestScore)) : 0,
      currentStreak: getActiveDailyArcadeStreak(typeof record.currentStreak === 'number' && Number.isFinite(record.currentStreak) ? record.currentStreak : 0, lastDate, new Date().toISOString().slice(0, 10)),
      lastDate,
      dailyResults,
    };
  } catch {
    return { ...EMPTY_STATS, dailyResults: {} };
  }
}

export function hasCompletedDailyArcade(slug: string, date: string): boolean {
  return loadDailyArcadeStats(slug).dailyResults[date]?.completed === true;
}

export function hasWonDailyArcade(slug: string, date: string): boolean {
  return loadDailyArcadeStats(slug).dailyResults[date]?.won === true;
}

export function recordDailyArcadeResult(slug: string, date: string, score: number, won: boolean): DailyArcadeStats {
  const previous = loadDailyArcadeStats(slug);
  const priorResult = previous.dailyResults[date];
  if (priorResult?.won || (priorResult?.completed && !won)) return previous;
  const yesterday = new Date(`${date}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const previousDate = yesterday.toISOString().slice(0, 10);
  const next: DailyArcadeStats = {
    bestScore: Math.max(previous.bestScore, Math.max(0, Math.floor(score))),
    currentStreak: won ? (previous.lastDate === previousDate ? previous.currentStreak + 1 : 1) : 0,
    lastDate: date,
    dailyResults: {
      ...previous.dailyResults,
      [date]: { completed: true, won, score: Math.max(0, Math.floor(score)), completedAt: new Date().toISOString() },
    },
  };
  try { localStorage.setItem(`${STORAGE_KEY}:${slug}`, JSON.stringify(next)); } catch { /* Local progress is best-effort. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('playforge:daily-arcade-update'));
  return next;
}

export function recordEndlessArcadeScore(slug: string, score: number): DailyArcadeStats {
  const previous = loadDailyArcadeStats(slug);
  const next = { ...previous, bestScore: Math.max(previous.bestScore, Math.max(0, Math.floor(score))) };
  try { localStorage.setItem(`${STORAGE_KEY}:${slug}`, JSON.stringify(next)); } catch { /* Local progress is best-effort. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('playforge:daily-arcade-update'));
  return next;
}

export function getDailyArcadeShareText(slug: string, score: number, won: boolean, lang: 'ar' | 'en', date: string, mode: 'daily' | 'endless' = 'daily', sharePattern = ''): string {
  const scoreLabel = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US').format(score);
  const marks = sharePattern.trim() || (won ? '🟪🟪🟪' : '🟪⬛⬛');
  const gameUrl = `https://www.playforgehub.me/play/${encodeURIComponent(slug)}`;
  if (mode === 'endless') {
    return lang === 'ar'
      ? `🎮 أركيد بلا نهاية · ${date}\n${marks} · النتيجة ${scoreLabel}\nهل تستطيع تحطيم رقمي؟\n${gameUrl}`
      : `🎮 Endless Arcade · ${date}\n${marks} · Score ${scoreLabel}\nCan you beat my score?\n${gameUrl}`;
  }
  return lang === 'ar'
    ? `🎮 تحدي الأركيد اليومي · ${date}\n${marks} · النتيجة ${scoreLabel}\nهل تستطيع تحطيم رقمي؟\n${gameUrl}`
    : `🎮 Daily Arcade Challenge · ${date}\n${marks} · Score ${scoreLabel}\nCan you beat my score?\n${gameUrl}`;
}