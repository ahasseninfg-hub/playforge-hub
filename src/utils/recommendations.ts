import type { ExternalGame } from '../types';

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
  limit = 6
): ExternalGame[] {
  const currentTags = normalizeTags(current.tags);
  const candidates: Array<{ game: ExternalGame; score: number }> = [];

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
    candidates.push({ game: ext, score });
  }

  return candidates
    .sort((a, b) => b.score - a.score || b.game.created_at.localeCompare(a.game.created_at))
    .slice(0, limit)
    .map((item) => item.game);
}

export function getRelatedExternalGamesForLegacyPlay(
  current: { genre: string; tags: string[] },
  allExternal: ExternalGame[],
  limit = 6
): ExternalGame[] {
  const currentTags = normalizeTags(current.tags);
  const candidates: Array<{ game: ExternalGame; score: number }> = [];

  for (const ext of allExternal) {
    let score = 0;
    if (genresRelated(current.genre, ext.genre)) score += 4;
    score += countOverlap(currentTags, normalizeTags(ext.tags)) * 2;
    if (ext.platform.toLowerCase() === 'web') score += 1;
    candidates.push({ game: ext, score });
  }

  return candidates
    .sort((a, b) => b.score - a.score || b.game.created_at.localeCompare(a.game.created_at))
    .slice(0, limit)
    .map((item) => item.game);
}
