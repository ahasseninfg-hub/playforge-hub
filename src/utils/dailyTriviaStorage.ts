export const DAILY_TRIVIA_STATE_KEY = 'playforge_daily_trivia_state_v1';
export const DAILY_TRIVIA_STATS_KEY = 'playforge_daily_trivia_stats_v1';

export interface DailyTriviaSavedAnswer {
  questionIndex: number;
  selectedIndex: number;
  correct: boolean;
  correctIndex: number;
  explanation_en: string;
  explanation_ar: string | null;
}

export interface DailyTriviaSavedState {
  date: string;
  answers: DailyTriviaSavedAnswer[];
  sessionToken: string;
  completionToken?: string;
  finished: boolean;
  won?: boolean;
  correctCount?: number;
  xpEarned?: number;
  streakAfter?: number;
  totalXpAfter?: number;
  synced?: boolean;
}

export interface GuestDailyTriviaStats {
  totalXp: number;
  currentStreak: number;
  bestStreak: number;
  wins: number;
  played: number;
  lastDate: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const EMPTY_STATS: GuestDailyTriviaStats = {
  totalXp: 0,
  currentStreak: 0,
  bestStreak: 0,
  wins: 0,
  played: 0,
  lastDate: null,
};

function browserStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function safeCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000 ? value : null;
}

function isSavedAnswer(value: unknown, index: number): value is DailyTriviaSavedAnswer {
  return isRecord(value)
    && value.questionIndex === index
    && Number.isInteger(value.selectedIndex) && (value.selectedIndex as number) >= 0 && (value.selectedIndex as number) <= 3
    && typeof value.correct === 'boolean'
    && Number.isInteger(value.correctIndex) && (value.correctIndex as number) >= 0 && (value.correctIndex as number) <= 3
    && typeof value.explanation_en === 'string' && value.explanation_en.length <= 1000
    && (value.explanation_ar === null || (typeof value.explanation_ar === 'string' && value.explanation_ar.length <= 1000));
}

export function loadGuestDailyTriviaStats(storage = browserStorage()): GuestDailyTriviaStats {
  if (!storage) return { ...EMPTY_STATS };
  try {
    const raw = storage.getItem(DAILY_TRIVIA_STATS_KEY);
    if (!raw) return { ...EMPTY_STATS };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...EMPTY_STATS };
    const totalXp = safeCount(parsed.totalXp);
    const currentStreak = safeCount(parsed.currentStreak);
    const bestStreak = safeCount(parsed.bestStreak);
    const wins = safeCount(parsed.wins);
    const played = safeCount(parsed.played);
    const lastDate = parsed.lastDate === null || isValidDate(parsed.lastDate) ? parsed.lastDate : undefined;
    if ([totalXp, currentStreak, bestStreak, wins, played].some((value) => value === null)
      || lastDate === undefined || (wins as number) > (played as number) || (currentStreak as number) > (bestStreak as number)) {
      return { ...EMPTY_STATS };
    }
    return { totalXp: totalXp!, currentStreak: currentStreak!, bestStreak: bestStreak!, wins: wins!, played: played!, lastDate };
  } catch {
    return { ...EMPTY_STATS };
  }
}

export function saveGuestDailyTriviaStats(stats: GuestDailyTriviaStats, storage = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(DAILY_TRIVIA_STATS_KEY, JSON.stringify(stats));
  } catch {
    // The local preview is optional; the daily quiz remains playable if storage is unavailable.
  }
}

export function loadDailyTriviaState(date: string, storage = browserStorage()): DailyTriviaSavedState | null {
  if (!storage || !isValidDate(date)) return null;
  try {
    const raw = storage.getItem(DAILY_TRIVIA_STATE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.date !== date
      || !Array.isArray(parsed.answers) || parsed.answers.length > 5
      || !parsed.answers.every((answer, index) => isSavedAnswer(answer, index))
      || typeof parsed.sessionToken !== 'string' || parsed.sessionToken.length === 0 || parsed.sessionToken.length > 8192
      || (parsed.completionToken !== undefined && (typeof parsed.completionToken !== 'string' || parsed.completionToken.length > 8192))
      || typeof parsed.finished !== 'boolean' || parsed.finished !== (parsed.answers.length === 5)
      || (parsed.won !== undefined && typeof parsed.won !== 'boolean')
      || (parsed.synced !== undefined && typeof parsed.synced !== 'boolean')) return null;
    for (const key of ['correctCount', 'xpEarned', 'streakAfter', 'totalXpAfter'] as const) {
      if (parsed[key] !== undefined && safeCount(parsed[key]) === null) return null;
    }
    if (parsed.finished && (typeof parsed.completionToken !== 'string' || !parsed.completionToken
      || parsed.correctCount !== parsed.answers.filter((answer) => isRecord(answer) && answer.correct === true).length)) return null;
    return parsed as unknown as DailyTriviaSavedState;
  } catch {
    return null;
  }
}

export function saveDailyTriviaState(state: DailyTriviaSavedState, storage = browserStorage()): void {
  if (!storage || !isValidDate(state.date)) return;
  try {
    storage.setItem(DAILY_TRIVIA_STATE_KEY, JSON.stringify(state));
  } catch {
    // The current run stays active in memory even if browser storage is disabled or full.
  }
}

export function recordGuestDailyTriviaResult(
  previous: GuestDailyTriviaStats,
  date: string,
  correctCount: number,
): { stats: GuestDailyTriviaStats; xpEarned: number; currentStreak: number; won: boolean } {
  if (!isValidDate(date) || !Number.isInteger(correctCount) || correctCount < 0 || correctCount > 5 || previous.lastDate === date) {
    return { stats: previous, xpEarned: 0, currentStreak: previous.currentStreak, won: correctCount >= 3 };
  }
  const won = correctCount >= 3;
  const previousDate = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const currentStreak = won ? (previous.lastDate === previousDate ? previous.currentStreak + 1 : 1) : 0;
  const xpEarned = 15 + (correctCount * 15) + (correctCount === 5 ? 15 : 0) + (won && currentStreak >= 3 ? 10 : 0);
  return {
    stats: {
      totalXp: previous.totalXp + xpEarned,
      currentStreak,
      bestStreak: Math.max(previous.bestStreak, currentStreak),
      wins: previous.wins + Number(won),
      played: previous.played + 1,
      lastDate: date,
    },
    xpEarned,
    currentStreak,
    won,
  };
}