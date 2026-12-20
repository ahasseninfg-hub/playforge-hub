import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({ supabase: null }));

describe('leaderboardService without Supabase configuration', () => {
  it('returns an empty leaderboard and a clean submit error', async () => {
    const { fetchGameLeaderboard, submitGameScore } = await import('./leaderboardService');

    await expect(fetchGameLeaderboard('community-game')).resolves.toEqual({
      entries: [],
      playerScore: null,
      playerRank: null,
    });
    await expect(submitGameScore('community-game', 10)).rejects.toThrow('LEADERBOARD_UNAVAILABLE');
  });
});