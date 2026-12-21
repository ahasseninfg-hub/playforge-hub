import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimDailyGuessCompletion, submitDailyGuess } from './dailyGuessService';

describe('daily guess server recording client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends authenticated guesses to the server and consumes the server-recorded profile', async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => ({
      ok: true,
      json: async () => ({
        finished: true,
        correct: true,
        attemptToken: 'attempt',
        completionToken: 'completion',
        recordedProfile: {
          already_recorded: false,
          xp_earned: 100,
          total_xp: 500,
          current_streak: 4,
          best_streak: 4,
          games_played: 8,
          games_won: 5,
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await submitDailyGuess({
      date: '2026-12-21',
      guessId: 'minecraft',
      previousGuesses: [],
      attemptToken: 'attempt',
    }, 'verified-session-token');

    const [, options] = fetchMock.mock.calls[0] as [unknown, RequestInit | undefined];
    expect((options?.headers as Record<string, string>).Authorization).toBe('Bearer verified-session-token');
    expect(result.completionToken).toBe('completion');
    expect(result.recordedProfile).toEqual({
      alreadyRecorded: false,
      xpEarned: 100,
      totalXp: 500,
      currentStreak: 4,
      bestStreak: 4,
      gamesPlayed: 8,
      gamesWon: 5,
    });
  });

  it('claims a persisted guest completion with the signed-in access token', async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => ({
      ok: true,
      json: async () => ({ recordedProfile: { already_recorded: true, xp_earned: 15, total_xp: 515, current_streak: 0, best_streak: 4, games_played: 9, games_won: 5 } }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await claimDailyGuessCompletion('saved-completion-token', 'signed-in-access-token');
    const [url, options] = fetchMock.mock.calls[0] as [unknown, RequestInit | undefined];
    expect(url).toBe('/api/daily-guess');
    expect((options?.headers as Record<string, string>).Authorization).toBe('Bearer signed-in-access-token');
    expect(JSON.parse(String(options?.body))).toEqual({ action: 'claim', completionToken: 'saved-completion-token' });
    expect(result).toMatchObject({ alreadyRecorded: true, totalXp: 515, gamesPlayed: 9 });
  });
});