import {
  getDailyGuessAccessToken,
  getMyDailyProfile,
  type DailyProfileSnapshot,
  type RecordedDailyResult,
} from './dailyGuessService';

export type DailyTriviaProfileSnapshot = DailyProfileSnapshot;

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
  return getDailyGuessAccessToken(expectedUserId);
}

export function getMyDailyTriviaProfile(): Promise<DailyTriviaProfileSnapshot | null> {
  return getMyDailyProfile();
}