import { afterEach, describe, expect, it, vi } from 'vitest';

const dailyGuessMocks = vi.hoisted(() => ({
  getDailyGuessAccessToken: vi.fn(),
  getMyDailyProfile: vi.fn(),
}));

vi.mock('./dailyGuessService', () => dailyGuessMocks);

import {
  claimDailyTriviaCompletion,
  fetchDailyTriviaPuzzle,
  getDailyTriviaAccessToken,
  getMyDailyTriviaProfile,
  submitDailyTriviaAnswer,
} from './dailyTriviaService';

describe('Daily Trivia service client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('fetches a typed public puzzle and rejects answer-key leakage', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      puzzleNumber: 1,
      date: '2026-12-21',
      totalQuestions: 5,
      passThreshold: 3,
      source: 'curated',
      nextResetUtc: '2026-12-22T00:00:00.000Z',
      sessionToken: 'signed-session',
      questions: Array.from({ length: 5 }, (_, index) => ({
        index,
        difficulty: 'easy',
        question_en: `Question ${index + 1}`,
        question_ar: `السؤال ${index + 1}`,
        options_en: ['A', 'B', 'C', 'D'],
        options_ar: ['أ', 'ب', 'ج', 'د'],
      })),
    }))));
    const puzzle = await fetchDailyTriviaPuzzle();
    expect(puzzle.questions).toHaveLength(5);
    expect(puzzle.sessionToken).toBe('signed-session');

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      ...puzzle,
      questions: [{ ...puzzle.questions[0], correct_index: 2 }],
    }))));
    await expect(fetchDailyTriviaPuzzle()).rejects.toThrow('INVALID_DAILY_TRIVIA_RESPONSE');
  });

  it('sends an authenticated answer request and normalizes its recorded profile', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      questionIndex: 4,
      selectedIndex: 1,
      correct: true,
      correctIndex: 1,
      explanation_en: 'Fact.',
      explanation_ar: 'حقيقة.',
      updatedSessionToken: 'next-session',
      answeredCount: 5,
      correctCount: 4,
      finished: true,
      won: true,
      completionToken: 'completion-token',
      results: [true, true, false, true, true],
      recordedProfile: {
        already_recorded: false,
        xp_earned: 90,
        total_xp: 300,
        current_streak: 2,
        best_streak: 4,
        games_played: 5,
        games_won: 3,
      },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const result = await submitDailyTriviaAnswer({ date: '2026-12-21', questionIndex: 4, selectedIndex: 1, sessionToken: 'previous-token' }, 'access-token');

    const [, options] = fetchMock.mock.calls[0] as [unknown, RequestInit | undefined];
    expect((options?.headers as Record<string, string>).Authorization).toBe('Bearer access-token');
    expect(JSON.parse(String(options?.body))).toMatchObject({ action: 'answer', questionIndex: 4, selectedIndex: 1 });
    expect(result.recordedProfile).toEqual({
      alreadyRecorded: false,
      xpEarned: 90,
      totalXp: 300,
      currentStreak: 2,
      bestStreak: 4,
      gamesPlayed: 5,
      gamesWon: 3,
    });
  });

  it('claims a saved completion and delegates profile/token reads without table writes', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({
      recordedProfile: { already_recorded: true, xp_earned: 45, total_xp: 120, current_streak: 1, best_streak: 2, games_played: 2, games_won: 1 },
    })));
    vi.stubGlobal('fetch', fetchMock);
    const result = await claimDailyTriviaCompletion('signed-completion', 'access-token');
    const [, options] = fetchMock.mock.calls[0] as [unknown, RequestInit | undefined];
    expect((options?.headers as Record<string, string>).Authorization).toBe('Bearer access-token');
    expect(JSON.parse(String(options?.body))).toEqual({ action: 'claim', completionToken: 'signed-completion' });
    expect(result.totalXp).toBe(120);

    dailyGuessMocks.getDailyGuessAccessToken.mockResolvedValue('session-token');
    dailyGuessMocks.getMyDailyProfile.mockResolvedValue({ totalXp: 120, triviaCurrentStreak: 1 });
    await expect(getDailyTriviaAccessToken('user-1')).resolves.toBe('session-token');
    await expect(getMyDailyTriviaProfile()).resolves.toMatchObject({ totalXp: 120, triviaCurrentStreak: 1 });
    expect(dailyGuessMocks.getDailyGuessAccessToken).toHaveBeenCalledWith('user-1');
    expect(dailyGuessMocks.getMyDailyProfile).toHaveBeenCalledOnce();
  });
});