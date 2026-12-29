import type { DeveloperPublishedGame } from '../types';
import { normalizeUnifiedCategory, type UnifiedCategoryKey } from './unifiedCategories';

export interface RankedDeveloperGame {
  game: DeveloperPublishedGame;
  category: UnifiedCategoryKey;
  likesCount: number;
  rank: number;
}

function safeLikeCount(counts: Readonly<Record<string, number>>, id: string): number {
  const count = counts[id];
  return Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
}

function gameSlug(game: DeveloperPublishedGame): string {
  const parts = game.published_route?.split('/').filter(Boolean) ?? [];
  const routeSlug = parts[parts.length - 1];
  return (routeSlug || game.published_game_id || game.id).toLocaleLowerCase();
}

function createdAtValue(game: DeveloperPublishedGame): number {
  const timestamp = Date.parse(game.created_at);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function compareRank(a: RankedDeveloperGame, b: RankedDeveloperGame): number {
  return b.likesCount - a.likesCount
    || createdAtValue(b.game) - createdAtValue(a.game)
    || gameSlug(a.game).localeCompare(gameSlug(b.game), 'en')
    || a.game.id.localeCompare(b.game.id, 'en');
}

export function rankDeveloperGames(
  games: readonly DeveloperPublishedGame[],
  likesBySubmission: Readonly<Record<string, number>>,
): RankedDeveloperGame[] {
  const grouped = new Map<UnifiedCategoryKey, RankedDeveloperGame[]>();
  for (const game of games) {
    const category = normalizeUnifiedCategory(game.genre);
    const entries = grouped.get(category) ?? [];
    entries.push({ game, category, likesCount: safeLikeCount(likesBySubmission, game.id), rank: 0 });
    grouped.set(category, entries);
  }

  const ranked: RankedDeveloperGame[] = [];
  for (const entries of grouped.values()) {
    entries.sort(compareRank);
    entries.forEach((entry, index) => {
      entry.rank = index + 1;
      ranked.push(entry);
    });
  }
  return ranked;
}

export function rankForDeveloperGame(
  games: readonly DeveloperPublishedGame[],
  likesBySubmission: Readonly<Record<string, number>>,
  submissionId: string,
): RankedDeveloperGame | null {
  return rankDeveloperGames(games, likesBySubmission).find(({ game }) => game.id === submissionId) ?? null;
}