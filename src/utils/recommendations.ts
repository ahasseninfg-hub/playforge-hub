import type { CommunityGame, ExternalGame } from '../types';

export type RecommendedGameItem =
  | { kind: 'external'; score: number; game: ExternalGame }
  | { kind: 'community'; score: number; game: CommunityGame };

const GENRE_FAMILIES: Record<string, string> = {
  'Space Shooter': 'Sci-Fi',
  'Endless Runner': 'Arcade',
  'Retro Arcade': 'Arcade',
  'Top-Down Survival': 'Action',
};

function genresRelated(a: string, b: string): boolean {
  const normA = (GENRE_FAMILIES[a] ?? a).toLowerCase();
  const normB = (GENRE_FAMILIES[b] ?? b).toLowerCase();
  return a.toLowerCase() === b.toLowerCase() || normA === normB;
}

function normalizeTags(tags?: string[]): Set<string> {
  return new Set((tags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean));
}

function countOverlap(a: Set<string>, b: Set<string>): number {
  let hits = 0;
  for (const tag of a) {
    if (b.has(tag)) hits += 1;
  }
  return hits;
}

/**
 * Recommends 4-6 similar games for an ExternalGame detail page using:
 * - Same/related genre: +4 pts
 * - Each overlapping tag: +2 pts
 * - Same platform: +1 pt
 * - Same difficulty: +1 pt
 */
export function getSimilarGamesForExternal(
  current: ExternalGame,
  allExternal: ExternalGame[],
  allCommunity: CommunityGame[] = [],
  limit = 6
): RecommendedGameItem[] {
  const currentTags = normalizeTags(current.tags);
  const candidates: RecommendedGameItem[] = [];

  for (const ext of allExternal) {
    if (ext.id === current.id || ext.slug === current.slug) continue;
    let score = 0;
    if (genresRelated(current.genre, ext.genre)) score += 4;
    const curGenres = current.genres ?? [current.genre];
    const extGenres = ext.genres ?? [ext.genre];
    if (curGenres.some((g) => extGenres.includes(g))) score += 2;
    score += countOverlap(currentTags, normalizeTags(ext.tags)) * 2;
    if (ext.platform.toLowerCase() === current.platform.toLowerCase()) score += 1;
    if (ext.difficulty === current.difficulty) score += 1;
    candidates.push({ kind: 'external', score, game: ext });
  }

  for (const comm of allCommunity) {
    let score = 0;
    if (genresRelated(current.genre, comm.genre)) score += 4;
    score += countOverlap(currentTags, normalizeTags(comm.tags)) * 2;
    if (current.platform.toLowerCase() === 'web') score += 1;
    candidates.push({ kind: 'community', score, game: comm });
  }

  // Sort by highest score, preferring higher-engagement community or newer external items on ties
  return candidates
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aTime = a.game.created_at || '';
      const bTime = b.game.created_at || '';
      return bTime.localeCompare(aTime);
    })
    .slice(0, limit);
}

/**
 * Recommends 4-6 next-to-play games for a CommunityGame play page,
 * blending matching community creations and curated external picks.
 */
export function getSimilarGamesForCommunity(
  current: CommunityGame,
  allCommunity: CommunityGame[],
  allExternal: ExternalGame[] = [],
  limit = 6
): RecommendedGameItem[] {
  const currentTags = normalizeTags(current.tags);
  const candidates: RecommendedGameItem[] = [];

  for (const comm of allCommunity) {
    if (comm.id === current.id || comm.slug === current.slug) continue;
    let score = 0;
    if (genresRelated(current.genre, comm.genre)) score += 4;
    score += countOverlap(currentTags, normalizeTags(comm.tags)) * 2;
    score += 1; // Community games share the instant Web HTML5 Arcade platform
    candidates.push({ kind: 'community', score, game: comm });
  }

  for (const ext of allExternal) {
    let score = 0;
    if (genresRelated(current.genre, ext.genre)) score += 4;
    score += countOverlap(currentTags, normalizeTags(ext.tags)) * 2;
    if (ext.platform.toLowerCase() === 'web') score += 1;
    candidates.push({ kind: 'external', score, game: ext });
  }

  return candidates
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.kind === 'community' && b.kind === 'community') {
        return b.game.plays_count - a.game.plays_count;
      }
      return b.game.created_at.localeCompare(a.game.created_at);
    })
    .slice(0, limit);
}
