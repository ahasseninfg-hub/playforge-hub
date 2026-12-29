import type { DeveloperPublishedGame } from '../types';
import { normalizeUnifiedCategory, type UnifiedCategoryKey } from './unifiedCategories';

export interface RankedDeveloperGame {
  game: DeveloperPublishedGame;
  category: UnifiedCategoryKey;
  likesCount: number;
  rank: number;
}

export const SHOW_PUBLIC_RANK_BADGES = false;
export const PUBLIC_LIKE_COUNT_THRESHOLD = 10;

function safeLikeCount(counts: Readonly<Record<string, number>>, id: string): number {
  const count = counts[id];
  return Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
}

export function shouldShowPublicLikeCount(count: number): boolean {
  return Number.isFinite(count) && count >= PUBLIC_LIKE_COUNT_THRESHOLD;
}

export function formatPublicLikeCount(count: number, language: 'ar' | 'en'): string {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  if (language === 'en') return `${safeCount} ${safeCount === 1 ? 'like' : 'likes'}`;
  if (safeCount === 1) return 'إعجاب واحد';
  if (safeCount === 2) return 'إعجابان';
  return `${safeCount} ${safeCount <= 10 ? 'إعجابات' : 'إعجاباً'}`;
}

function gameSlug(game: DeveloperPublishedGame): string {
  const parts = game.published_route?.split('/').filter(Boolean) ?? [];
  const routeSlug = parts[parts.length - 1];
  return (routeSlug || game.published_game_id || game.id).toLocaleLowerCase();
}

function recencyValue(game: DeveloperPublishedGame): number {
  for (const value of [game.approved_at, game.created_at, game.updated_at]) {
    if (typeof value !== 'string') continue;
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  return 0;
}

function compareDisplayOrder(a: RankedDeveloperGame, b: RankedDeveloperGame): number {
  return recencyValue(b.game) - recencyValue(a.game)
    || b.likesCount - a.likesCount
    || gameSlug(a.game).localeCompare(gameSlug(b.game), 'en')
    || a.game.id.localeCompare(b.game.id, 'en');
}

export function sortNewestDeveloperGames(games: readonly DeveloperPublishedGame[]): DeveloperPublishedGame[] {
  return [...games].sort((a, b) =>
    recencyValue(b) - recencyValue(a)
    || gameSlug(a).localeCompare(gameSlug(b), 'en')
    || a.id.localeCompare(b.id, 'en')
  );
}

export function sortDeveloperGamesForDisplay(games: readonly RankedDeveloperGame[]): RankedDeveloperGame[] {
  return [...games].sort(compareDisplayOrder);
}

export function sortDeveloperGameCategoryRows<T extends { category: UnifiedCategoryKey; games: readonly RankedDeveloperGame[] }>(rows: readonly T[]): T[] {
  const latestTimestamp = (row: T) => row.games.reduce(
    (latest, entry) => Math.max(latest, recencyValue(entry.game)),
    0,
  );
  return [...rows].filter((row) => row.games.length > 0).sort((a, b) => {
    if (a.category === 'action_adventure' && b.category !== 'action_adventure') return -1;
    if (b.category === 'action_adventure' && a.category !== 'action_adventure') return 1;
    return latestTimestamp(b) - latestTimestamp(a)
      || b.games.length - a.games.length
      || a.category.localeCompare(b.category, 'en');
  });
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
    entries.sort(compareDisplayOrder);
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