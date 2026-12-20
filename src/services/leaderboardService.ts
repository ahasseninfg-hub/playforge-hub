import { supabase } from './supabaseClient';

export interface GameScoreEntry {
  id: string;
  game_slug: string;
  user_id: string;
  player_name: string;
  best_score: number;
  updated_at: string;
}

export interface GameLeaderboard {
  entries: GameScoreEntry[];
  playerScore: GameScoreEntry | null;
  playerRank: number | null;
}

export interface ScoreSubmission {
  bestScore: number;
  isNewBest: boolean;
  rank: number;
}

const EMPTY_LEADERBOARD: GameLeaderboard = {
  entries: [],
  playerScore: null,
  playerRank: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeScoreRow(value: unknown): GameScoreEntry | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.game_slug !== 'string' ||
      typeof value.user_id !== 'string' || typeof value.player_name !== 'string' ||
      typeof value.best_score !== 'number' || !Number.isSafeInteger(value.best_score) ||
      typeof value.updated_at !== 'string') return null;
  return {
    id: value.id,
    game_slug: value.game_slug,
    user_id: value.user_id,
    player_name: value.player_name,
    best_score: value.best_score,
    updated_at: value.updated_at,
  };
}

function normalizeSubmission(value: unknown): ScoreSubmission | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!isRecord(candidate)) return null;
  const bestScore = candidate.best_score;
  const isNewBest = candidate.is_new_best;
  const rank = candidate.rank;
  if (typeof bestScore !== 'number' || !Number.isSafeInteger(bestScore) || bestScore < 0 ||
      typeof isNewBest !== 'boolean' || typeof rank !== 'number' || !Number.isSafeInteger(rank) || rank < 1) {
    return null;
  }
  return { bestScore, isNewBest, rank };
}

function validateGameSlug(gameSlug: string): string {
  const cleanSlug = gameSlug.trim();
  if (cleanSlug.length < 1 || cleanSlug.length > 120) throw new Error('INVALID_GAME_SLUG');
  return cleanSlug;
}

function validateLimit(limit: number): number {
  if (!Number.isSafeInteger(limit) || limit < 1) return 10;
  return Math.min(limit, 100);
}

export async function fetchGameLeaderboard(gameSlug: string, limit = 10, userId?: string | null): Promise<GameLeaderboard> {
  const cleanSlug = validateGameSlug(gameSlug);
  if (!supabase) return { ...EMPTY_LEADERBOARD };

  const [topResult, playerResult] = await Promise.all([
    supabase
      .from('game_scores')
      .select('id, game_slug, user_id, player_name, best_score, updated_at')
      .eq('game_slug', cleanSlug)
      .order('best_score', { ascending: false })
      .order('updated_at', { ascending: true })
      .limit(validateLimit(limit)),
    userId
      ? supabase
          .from('game_scores')
          .select('id, game_slug, user_id, player_name, best_score, updated_at')
          .eq('game_slug', cleanSlug)
          .eq('user_id', userId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (topResult.error || playerResult.error) throw new Error('LEADERBOARD_UNAVAILABLE');
  const entries = Array.isArray(topResult.data)
    ? topResult.data.map(normalizeScoreRow).filter((entry): entry is GameScoreEntry => entry !== null)
    : [];
  const playerScore = normalizeScoreRow(playerResult.data);
  if (!playerScore) return { entries, playerScore: null, playerRank: null };

  const rankResult = await supabase
    .from('game_scores')
    .select('id', { count: 'exact', head: true })
    .eq('game_slug', cleanSlug)
    .gt('best_score', playerScore.best_score);
  if (rankResult.error) throw new Error('LEADERBOARD_UNAVAILABLE');

  return {
    entries,
    playerScore,
    playerRank: (rankResult.count ?? 0) + 1,
  };
}

export async function submitGameScore(
  gameSlug: string,
  score: number,
  playerName?: string | null
): Promise<ScoreSubmission> {
  const cleanSlug = validateGameSlug(gameSlug);
  if (!Number.isSafeInteger(score) || score < 0 || score > 1_000_000_000) {
    throw new Error('INVALID_GAME_SCORE');
  }
  if (!supabase) throw new Error('LEADERBOARD_UNAVAILABLE');

  const cleanName = typeof playerName === 'string'
    ? playerName.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 32).trim()
    : '';
  const { data, error } = await supabase.rpc('submit_game_score', {
    p_game_slug: cleanSlug,
    p_score: score,
    p_player_name: cleanName || null,
  });
  if (error) throw new Error('SCORE_SUBMISSION_FAILED');

  const submission = normalizeSubmission(data);
  if (!submission) throw new Error('SCORE_SUBMISSION_FAILED');
  return submission;
}
