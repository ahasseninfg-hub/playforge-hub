import { supabase } from './supabaseClient';
import type { DailyGuessComparison, DailyGuessSavedAttempt } from '../utils/dailyGuessStorage';

export interface DailyGuessCandidate {
  id: string;
  title: string;
  titleAr: string;
  aliases: string[];
}

export interface DailyGuessPuzzle {
  puzzleNumber: number;
  date: string;
  maxAttempts: number;
  candidates: DailyGuessCandidate[];
  initialClue: {
    genres_ar: string[];
    genres_en: string[];
    platforms: string[];
    blurLevel: number;
  };
  hasCoverImage: boolean;
  nextResetUtc: string;
  attemptToken: string;
}

export interface DailyGuessAnswer {
  title: string;
  titleAr: string;
  year: number;
  studio: string;
  genres_ar: string[];
  genres_en: string[];
  funFact_ar: string;
  funFact_en: string;
  blurLevel: 0;
  pcCatalogSlug?: string;
}

export interface DailyGuessAttemptResult {
  correct: boolean;
  guessMeta: DailyGuessSavedAttempt['guess'];
  comparison: DailyGuessComparison;
  unlockedClues: Record<string, unknown>;
  finished: boolean;
  attemptNumber: number;
  attemptsRemaining: number;
  attemptToken: string;
  completionToken?: string;
  recordingError?: string;
  recordedProfile?: RecordedDailyResult;
  answer?: DailyGuessAnswer;
}

export interface DailyProfileSnapshot {
  totalXp: number;
  guessCurrentStreak: number;
  guessBestStreak: number;
  guessWins: number;
  guessPlayed: number;
  guessLastDate: string | null;
  triviaCurrentStreak: number;
  triviaBestStreak: number;
  triviaWins: number;
  triviaPlayed: number;
  triviaLastDate: string | null;
  todayCompleted: boolean;
  todayWon: boolean;
  todayTriviaCompleted: boolean;
  todayTriviaWon: boolean;
}

export interface RecordedDailyResult {
  alreadyRecorded: boolean;
  xpEarned: number;
  totalXp: number;
  currentStreak: number;
  bestStreak: number;
  gamesPlayed: number;
  gamesWon: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { Accept: 'application/json', ...init?.headers }, cache: 'no-store' });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorCode = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'DAILY_CHALLENGE_UNAVAILABLE';
    throw new Error(errorCode);
  }
  if (!isRecord(payload)) throw new Error('INVALID_DAILY_CHALLENGE_RESPONSE');
  return payload as T;
}

export async function fetchDailyGuessPuzzle(date?: string): Promise<DailyGuessPuzzle> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  const result = await requestJson<DailyGuessPuzzle>(`/api/daily-guess${query}`);
  if (!Array.isArray(result.candidates) || !result.initialClue || typeof result.attemptToken !== 'string') {
    throw new Error('INVALID_DAILY_CHALLENGE_RESPONSE');
  }
  return result;
}

export async function submitDailyGuess(input: {
  date: string;
  guessId: string;
  previousGuesses: string[];
  attemptToken: string;
}, accessToken?: string): Promise<DailyGuessAttemptResult> {
  const result = await requestJson<DailyGuessAttemptResult & { recordedProfile?: unknown }>('/api/daily-guess', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(input),
  });
  const recordedProfile = result.recordedProfile === undefined ? undefined : normalizeRecordedResult(result.recordedProfile) ?? undefined;
  return { ...result, recordedProfile };
}

export async function claimDailyGuessCompletion(completionToken: string, accessToken: string): Promise<RecordedDailyResult> {
  const result = await requestJson<{ recordedProfile?: unknown }>('/api/daily-guess', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ action: 'claim', completionToken }),
  });
  const profile = normalizeRecordedResult(result.recordedProfile);
  if (!profile) throw new Error('INVALID_DAILY_RESULT_RESPONSE');
  return profile;
}

export async function getDailyGuessAccessToken(expectedUserId: string): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== expectedUserId || !data.session.access_token) return null;
    return data.session.access_token;
  } catch {
    return null;
  }
}

function normalizeDailyProfile(value: unknown): DailyProfileSnapshot {
  if (!isRecord(value)) {
    return {
      totalXp: 0,
      guessCurrentStreak: 0,
      guessBestStreak: 0,
      guessWins: 0,
      guessPlayed: 0,
      guessLastDate: null,
      triviaCurrentStreak: 0,
      triviaBestStreak: 0,
      triviaWins: 0,
      triviaPlayed: 0,
      triviaLastDate: null,
      todayCompleted: false,
      todayWon: false,
      todayTriviaCompleted: false,
      todayTriviaWon: false,
    };
  }
  const records = Array.isArray(value.today_records) ? value.today_records : [];
  const todayGuess = records.find((record) => isRecord(record) && record.challenge_type === 'guess_game');
  const todayTrivia = records.find((record) => isRecord(record) && record.challenge_type === 'daily_trivia');
  return {
    totalXp: numberValue(value.total_xp),
    guessCurrentStreak: numberValue(value.guess_current_streak),
    guessBestStreak: numberValue(value.guess_best_streak),
    guessWins: numberValue(value.guess_wins),
    guessPlayed: numberValue(value.guess_played),
    guessLastDate: typeof value.guess_last_date === 'string' ? value.guess_last_date : null,
    triviaCurrentStreak: numberValue(value.trivia_current_streak),
    triviaBestStreak: numberValue(value.trivia_best_streak),
    triviaWins: numberValue(value.trivia_wins),
    triviaPlayed: numberValue(value.trivia_played),
    triviaLastDate: typeof value.trivia_last_date === 'string' ? value.trivia_last_date : null,
    todayCompleted: Boolean(todayGuess),
    todayWon: isRecord(todayGuess) && todayGuess.won === true,
    todayTriviaCompleted: Boolean(todayTrivia),
    todayTriviaWon: isRecord(todayTrivia) && todayTrivia.won === true,
  };
}

export async function getMyDailyProfile(): Promise<DailyProfileSnapshot | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_daily_profile');
  if (error) throw new Error('DAILY_PROFILE_UNAVAILABLE');
  return normalizeDailyProfile(data);
}

function normalizeRecordedResult(value: unknown): RecordedDailyResult | null {
  const result = Array.isArray(value) ? value[0] : value;
  if (!isRecord(result)) return null;
  return {
    alreadyRecorded: result.already_recorded === true,
    xpEarned: numberValue(result.xp_earned),
    totalXp: numberValue(result.total_xp),
    currentStreak: numberValue(result.current_streak),
    bestStreak: numberValue(result.best_streak),
    gamesPlayed: numberValue(result.games_played),
    gamesWon: numberValue(result.games_won),
  };
}

export function getUtcDateString(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function formatUtcResetCountdown(target: string, now = Date.now()): { hours: number; minutes: number; seconds: number } {
  const remaining = Math.max(0, Date.parse(target) - now);
  const totalSeconds = Math.floor(remaining / 1000);
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function getPuzzleNumberLabel(value: number, lang: 'ar' | 'en'): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', { useGrouping: false }).format(value);
}