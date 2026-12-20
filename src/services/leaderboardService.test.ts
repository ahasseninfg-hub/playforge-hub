import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();
const supabaseClient = { rpc, from };

vi.mock('./supabaseClient', () => ({ supabase: supabaseClient }));

describe('leaderboardService', () => {
  afterEach(() => {
    rpc.mockReset();
    from.mockReset();
  });

  it('maps the guarded score RPC result', async () => {
    rpc.mockResolvedValue({ data: { best_score: 140, is_new_best: true, rank: 3 }, error: null });
    const { submitGameScore } = await import('./leaderboardService');

    await expect(submitGameScore('space-dash', 140, '  Player\nOne  ')).resolves.toEqual({
      bestScore: 140,
      isNewBest: true,
      rank: 3,
    });
    expect(rpc).toHaveBeenCalledWith('submit_game_score', {
      p_game_slug: 'space-dash',
      p_score: 140,
      p_player_name: 'PlayerOne',
    });
  });

  it('accepts a row-array RPC response and rejects malformed results', async () => {
    rpc.mockResolvedValueOnce({ data: [{ best_score: 12, is_new_best: false, rank: 8 }], error: null });
    rpc.mockResolvedValueOnce({ data: { best_score: '12', is_new_best: false, rank: 8 }, error: null });
    const { submitGameScore } = await import('./leaderboardService');

    await expect(submitGameScore('space-dash', 12)).resolves.toMatchObject({ bestScore: 12, rank: 8 });
    await expect(submitGameScore('space-dash', 12)).rejects.toThrow('SCORE_SUBMISSION_FAILED');
  });

  it('maps RPC errors to a clean error and rejects invalid scores before calling Supabase', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'database internals should not leak' } });
    const { submitGameScore } = await import('./leaderboardService');

    await expect(submitGameScore('space-dash', 1)).rejects.toThrow('SCORE_SUBMISSION_FAILED');
    await expect(submitGameScore('space-dash', 1_000_000_001)).rejects.toThrow('INVALID_GAME_SCORE');
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('loads the top rows and calculates the signed-in player rank', async () => {
    const topRows = [{
      id: 'score-1', game_slug: 'space-dash', user_id: 'player-1', player_name: 'Ace', best_score: 800, updated_at: '2026-12-20T00:00:00Z',
    }];
    const ownRow = {
      id: 'score-2', game_slug: 'space-dash', user_id: 'player-2', player_name: 'Player', best_score: 420, updated_at: '2026-12-19T00:00:00Z',
    };
    const topQuery = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: topRows, error: null }),
    };
    const playerQuery = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: ownRow, error: null }),
    };
    const rankQuery = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockResolvedValue({ count: 4, error: null }),
    };
    from.mockReturnValueOnce(topQuery).mockReturnValueOnce(playerQuery).mockReturnValueOnce(rankQuery);
    const { fetchGameLeaderboard } = await import('./leaderboardService');

    await expect(fetchGameLeaderboard('space-dash', 10, 'player-2')).resolves.toEqual({
      entries: topRows,
      playerScore: ownRow,
      playerRank: 5,
    });
    expect(from).toHaveBeenCalledTimes(3);
  });
});