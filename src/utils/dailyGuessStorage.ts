export const DAILY_GUESS_STATS_KEY = 'playforge_daily_guess_stats_v1';
export const DAILY_GUESS_STATE_KEY = 'playforge_daily_guess_state_v1';

export interface GuestDailyGuessStats {
  totalXp: number;
  currentStreak: number;
  bestStreak: number;
  wins: number;
  played: number;
  lastDate: string | null;
}

export interface DailyGuessComparison {
  year: 'exact' | 'higher' | 'lower';
  genre: 'exact' | 'partial' | 'miss';
  platform: 'exact' | 'partial' | 'miss';
  studio: 'exact' | 'miss';
}

export interface DailyGuessSavedAttempt {
  guess: {
    id: string;
    title: string;
    titleAr: string;
    year: number;
    genres_en: string[];
    genres_ar: string[];
    platforms: string[];
    studio: string;
  };
  comparison: DailyGuessComparison;
  correct: boolean;
}

export interface DailyGuessSavedState {
  date: string;
  guesses: DailyGuessSavedAttempt[];
  attemptToken: string;
  completionToken?: string;
  finished: boolean;
  won?: boolean;
  answer?: {
    title: string;
    titleAr: string;
    year: number;
    studio: string;
    genres_en: string[];
    genres_ar: string[];
    funFact_en: string;
    funFact_ar: string;
    blurLevel: 0;
    pcCatalogSlug?: string;
  };
  unlockedClues?: Record<string, unknown>;
  xpEarned?: number;
  streakAfter?: number;
  totalXpAfter?: number;
  statsRecorded?: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const EMPTY_GUEST_STATS: GuestDailyGuessStats = {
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

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function safeCount(value: unknown, maximum = 1_000_000_000): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maximum ? value : null;
}

export function loadGuestDailyStats(storage = browserStorage()): GuestDailyGuessStats {
  if (!storage) return { ...EMPTY_GUEST_STATS };
  try {
    const raw = storage.getItem(DAILY_GUESS_STATS_KEY);
    if (!raw) return { ...EMPTY_GUEST_STATS };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...EMPTY_GUEST_STATS };
    const totalXp = safeCount(parsed.totalXp);
    const currentStreak = safeCount(parsed.currentStreak);
    const bestStreak = safeCount(parsed.bestStreak);
    const wins = safeCount(parsed.wins);
    const played = safeCount(parsed.played);
    const lastDate = parsed.lastDate === null || isValidDate(parsed.lastDate) ? parsed.lastDate : undefined;
    if ([totalXp, currentStreak, bestStreak, wins, played].some((value) => value === null) || lastDate === undefined || (wins as number) > (played as number) || (currentStreak as number) > (bestStreak as number)) {
      return { ...EMPTY_GUEST_STATS };
    }
    return { totalXp: totalXp!, currentStreak: currentStreak!, bestStreak: bestStreak!, wins: wins!, played: played!, lastDate };
  } catch {
    return { ...EMPTY_GUEST_STATS };
  }
}

export function saveGuestDailyStats(stats: GuestDailyGuessStats, storage = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(DAILY_GUESS_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Storage may be disabled or full; the current challenge remains playable.
  }
}

function isComparison(value: unknown): value is DailyGuessComparison {
  if (!isRecord(value)) return false;
  return ['exact', 'higher', 'lower'].includes(String(value.year))
    && ['exact', 'partial', 'miss'].includes(String(value.genre))
    && ['exact', 'partial', 'miss'].includes(String(value.platform))
    && ['exact', 'miss'].includes(String(value.studio));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSavedAttempt(value: unknown): value is DailyGuessSavedAttempt {
  if (!isRecord(value) || !isRecord(value.guess) || typeof value.correct !== 'boolean' || !isComparison(value.comparison)) return false;
  const guess = value.guess;
  return typeof guess.id === 'string'
    && typeof guess.title === 'string'
    && typeof guess.titleAr === 'string'
    && typeof guess.year === 'number'
    && Number.isInteger(guess.year)
    && typeof guess.studio === 'string'
    && Array.isArray(guess.genres_en) && guess.genres_en.every((part) => typeof part === 'string')
    && Array.isArray(guess.genres_ar) && guess.genres_ar.every((part) => typeof part === 'string')
    && Array.isArray(guess.platforms) && guess.platforms.every((part) => typeof part === 'string');
}

export function loadDailyGuessState(date: string, storage = browserStorage()): DailyGuessSavedState | null {
  if (!storage || !isValidDate(date)) return null;
  try {
    const raw = storage.getItem(DAILY_GUESS_STATE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)
      || parsed.date !== date
      || typeof parsed.attemptToken !== 'string'
      || !parsed.attemptToken
      || (parsed.completionToken !== undefined && (typeof parsed.completionToken !== 'string' || parsed.completionToken.length > 8192))
      || (parsed.statsRecorded !== undefined && typeof parsed.statsRecorded !== 'boolean')
      || typeof parsed.finished !== 'boolean'
      || !Array.isArray(parsed.guesses)
      || parsed.guesses.length > 5
      || !parsed.guesses.every(isSavedAttempt)) return null;
    if (new Set(parsed.guesses.map((attempt) => (attempt as DailyGuessSavedAttempt).guess.id)).size !== parsed.guesses.length) return null;
    if (parsed.finished && (!isRecord(parsed.answer) || typeof parsed.answer.title !== 'string' || typeof parsed.answer.titleAr !== 'string')) return null;
    return parsed as unknown as DailyGuessSavedState;
  } catch {
    return null;
  }
}

export function saveDailyGuessState(state: DailyGuessSavedState, storage = browserStorage()): void {
  if (!storage || !isValidDate(state.date)) return;
  try {
    storage.setItem(DAILY_GUESS_STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be disabled or full; the current challenge remains playable.
  }
}

export function recordGuestDailyResult(
  previous: GuestDailyGuessStats,
  date: string,
  won: boolean,
  attemptsUsed: number,
  maxAttempts: number
): { stats: GuestDailyGuessStats; xpEarned: number } {
  if (!isValidDate(date) || !Number.isInteger(attemptsUsed) || !Number.isInteger(maxAttempts) || attemptsUsed < 1 || attemptsUsed > maxAttempts || maxAttempts < 1 || maxAttempts > 10) {
    return { stats: previous, xpEarned: 0 };
  }
  if (previous.lastDate === date) return { stats: previous, xpEarned: 0 };
  const expectedPreviousDate = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const streak = won ? (previous.lastDate === expectedPreviousDate ? previous.currentStreak + 1 : 1) : 0;
  const xpEarned = won ? 40 + ((maxAttempts - attemptsUsed) * 15) + (streak >= 3 ? 10 : 0) : 15;
  return {
    xpEarned,
    stats: {
      totalXp: previous.totalXp + xpEarned,
      currentStreak: streak,
      bestStreak: Math.max(previous.bestStreak, streak),
      wins: previous.wins + Number(won),
      played: previous.played + 1,
      lastDate: date,
    },
  };
}