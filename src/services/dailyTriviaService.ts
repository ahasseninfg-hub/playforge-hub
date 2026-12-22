import { supabase } from './supabaseClient';

export interface RecordedDailyResult {
  alreadyRecorded: boolean;
  xpEarned: number;
  totalXp: number;
  currentStreak: number;
  bestStreak: number;
  gamesPlayed: number;
  gamesWon: number;
}

export interface DailyTriviaProfileSnapshot {
  totalXp: number;
  triviaCurrentStreak: number;
  triviaBestStreak: number;
  triviaWins: number;
  triviaPlayed: number;
  triviaLastDate: string | null;
  todayTriviaCompleted: boolean;
  todayTriviaWon: boolean;
}

export interface DailyTriviaQuestion {
  index: number;
  difficulty: 'easy' | 'medium' | 'hard';
  question_en: string;
  question_ar: string | null;
  options_en: [string, string, string, string];
  options_ar: [string, string, string, string] | null;
}

export interface DailyTriviaPuzzle {
  puzzleNumber: number;
  date: string;
  totalQuestions: 5;
  passThreshold: 3;
  source: 'opentdb' | 'curated';
  nextResetUtc: string;
  sessionToken: string;
  questions: DailyTriviaQuestion[];
}

export interface DailyTriviaAnswerResult {
  questionIndex: number;
  selectedIndex: number;
  correct: boolean;
  correctIndex: number;
  explanation_en: string;
  explanation_ar: string | null;
  updatedSessionToken: string;
  answeredCount: number;
  correctCount: number;
  finished: boolean;
  won?: boolean;
  completionToken?: string;
  results?: boolean[];
  recordingError?: string;
  recordedProfile?: RecordedDailyResult;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionTuple(value: unknown): value is [string, string, string, string] {
  return Array.isArray(value) && value.length === 4 && value.every((option) => typeof option === 'string');
}

function normalizeRecordedProfile(value: unknown): RecordedDailyResult | undefined {
  const record = Array.isArray(value) ? value[0] : value;
  if (!isRecord(record)) return undefined;
  const count = (key: string) => typeof record[key] === 'number' && Number.isFinite(record[key]) ? Math.max(0, Math.floor(record[key] as number)) : 0;
  return {
    alreadyRecorded: record.already_recorded === true,
    xpEarned: count('xp_earned'),
    totalXp: count('total_xp'),
    currentStreak: count('current_streak'),
    bestStreak: count('best_streak'),
    gamesPlayed: count('games_played'),
    gamesWon: count('games_won'),
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: 'application/json', ...init?.headers },
    cache: 'no-store',
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'DAILY_TRIVIA_UNAVAILABLE';
    throw new Error(error);
  }
  if (!isRecord(payload)) throw new Error('INVALID_DAILY_TRIVIA_RESPONSE');
  return payload as T;
}

export async function fetchDailyTriviaPuzzle(date?: string): Promise<DailyTriviaPuzzle> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  const result = await requestJson<DailyTriviaPuzzle>(`/api/daily-trivia${query}`);
  if (!Array.isArray(result.questions) || result.questions.length !== 5
    || !result.questions.every((question, index) => isRecord(question)
      && question.index === index
      && ['easy', 'medium', 'hard'].includes(String(question.difficulty))
      && typeof question.question_en === 'string'
      && (question.question_ar === null || typeof question.question_ar === 'string')
      && isOptionTuple(question.options_en)
      && (question.options_ar === null || isOptionTuple(question.options_ar)))
    || typeof result.sessionToken !== 'string'
    || (result.source !== 'opentdb' && result.source !== 'curated')) {
    throw new Error('INVALID_DAILY_TRIVIA_RESPONSE');
  }
  if (JSON.stringify(result.questions).match(/correct_index|correctIndex|explanation_(en|ar)/i)) {
    throw new Error('DAILY_TRIVIA_ANSWER_DATA_EXPOSED');
  }
  return result;
}

export async function submitDailyTriviaAnswer(input: {
  date: string;
  questionIndex: number;
  selectedIndex: number;
  sessionToken: string;
}, accessToken?: string): Promise<DailyTriviaAnswerResult> {
  const result = await requestJson<DailyTriviaAnswerResult & { recordedProfile?: unknown }>('/api/daily-trivia', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ action: 'answer', ...input }),
  });
  if (typeof result.correct !== 'boolean' || !Number.isInteger(result.correctIndex)
    || typeof result.updatedSessionToken !== 'string' || typeof result.finished !== 'boolean') {
    throw new Error('INVALID_DAILY_TRIVIA_RESPONSE');
  }
  const recordedProfile = result.recordedProfile === undefined ? undefined : normalizeRecordedProfile(result.recordedProfile);
  return { ...result, recordedProfile };
}

export async function claimDailyTriviaCompletion(completionToken: string, accessToken: string): Promise<RecordedDailyResult> {
  const result = await requestJson<{ recordedProfile?: unknown }>('/api/daily-trivia', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ action: 'claim', completionToken }),
  });
  const profile = normalizeRecordedProfile(result.recordedProfile);
  if (!profile) throw new Error('INVALID_DAILY_TRIVIA_RESPONSE');
  return profile;
}

export function getDailyTriviaAccessToken(expectedUserId: string): Promise<string | null> {
  return (async () => {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      const session = data.session;
      if (error || session?.user.id !== expectedUserId || !session.access_token) return null;
      if (session.expires_at && session.expires_at * 1000 > Date.now() + 60_000) return session.access_token;
      const refreshed = await supabase.auth.refreshSession();
      return !refreshed.error && refreshed.data.session?.user.id === expectedUserId
        ? refreshed.data.session.access_token ?? null
        : session.access_token;
    } catch {
      return null;
    }
  })();
}

function normalizeDailyTriviaProfile(value: unknown): DailyTriviaProfileSnapshot {
  const record = Array.isArray(value) ? value[0] : value;
  if (!isRecord(record)) {
    return {
      totalXp: 0,
      triviaCurrentStreak: 0,
      triviaBestStreak: 0,
      triviaWins: 0,
      triviaPlayed: 0,
      triviaLastDate: null,
      todayTriviaCompleted: false,
      todayTriviaWon: false,
    };
  }
  const todayRecord = Array.isArray(record.today_records)
    ? record.today_records.find((item) => isRecord(item) && item.challenge_type === 'daily_trivia')
    : null;
  const number = (key: string) => typeof record[key] === 'number' && Number.isFinite(record[key])
    ? Math.max(0, Math.floor(record[key] as number))
    : 0;
  return {
    totalXp: number('total_xp'),
    triviaCurrentStreak: number('trivia_current_streak'),
    triviaBestStreak: number('trivia_best_streak'),
    triviaWins: number('trivia_wins'),
    triviaPlayed: number('trivia_played'),
    triviaLastDate: typeof record.trivia_last_date === 'string' ? record.trivia_last_date : null,
    todayTriviaCompleted: Boolean(todayRecord),
    todayTriviaWon: isRecord(todayRecord) && todayRecord.won === true,
  };
}

export async function getMyDailyTriviaProfile(): Promise<DailyTriviaProfileSnapshot | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_daily_profile');
  if (error) throw new Error('DAILY_PROFILE_UNAVAILABLE');
  return normalizeDailyTriviaProfile(data);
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