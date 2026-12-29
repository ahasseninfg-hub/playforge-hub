import { describe, expect, it } from 'vitest';
import type { DeveloperPublishedGame } from '../types';
import {
  formatPublicLikeCount,
  rankDeveloperGames,
  rankForDeveloperGame,
  shouldShowPublicLikeCount,
  sortDeveloperGameCategoryRows,
  sortDeveloperGamesForDisplay,
  sortNewestDeveloperGames,
  type RankedDeveloperGame,
} from './developerGameRanking';

function game(id: string, genre: string, createdAt: string, routeSlug: string): DeveloperPublishedGame {
  return {
    id, developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web',
    title: id, description: 'Game', genre, tags: [], game_url: `https://games.example/${routeSlug}`,
    cover_image_url: '', platform_meta: {}, published_game_id: `managed-${id}`,
    published_route: `/game/${routeSlug}`, created_at: createdAt, updated_at: createdAt,
  };
}

describe('developer games like ranking', () => {
  it('uses the visible date-first order for ranks, then likes, slug and ID', () => {
    const games = [
      game('old-liked', 'Action', '2026-01-01T00:00:00Z', 'old-liked'),
      game('new-zero', 'Adventure', '2026-12-01T00:00:00Z', 'new-zero'),
      game('more-liked', 'FPS', '2026-02-01T00:00:00Z', 'more-liked'),
      game('slug-b', 'Action', '2026-03-01T00:00:00Z', 'b'),
      game('slug-a', 'Action', '2026-03-01T00:00:00Z', 'a'),
      game('other-category', 'Puzzle', '2026-12-01T00:00:00Z', 'other'),
    ];
    const ranked = rankDeveloperGames(games, { 'old-liked': 4, 'more-liked': 8 });
    expect(ranked.filter((item) => item.category === 'action_adventure').map(({ game: entry, rank }) => [entry.id, rank])).toEqual([
      ['new-zero', 1], ['slug-a', 2], ['slug-b', 3], ['more-liked', 4], ['old-liked', 5],
    ]);
    expect(rankForDeveloperGame(games, {}, 'other-category')?.rank).toBe(1);
  });

  it('recomputes the displayed rank when an optimistic like count changes', () => {
    const games = [
      game('first', 'RPG', '2026-02-01T00:00:00Z', 'first'),
      game('second', 'Strategy', '2026-02-01T00:00:00Z', 'second'),
    ];
    expect(rankForDeveloperGame(games, { first: 3, second: 2 }, 'second')?.rank).toBe(2);
    expect(rankForDeveloperGame(games, { first: 3, second: 4 }, 'second')?.rank).toBe(1);
  });

  it('uses approval time before created time for likes ties and sorts newest independently of likes', () => {
    const games = [
      { ...game('older-approved', 'Action', '2026-12-20T00:00:00Z', 'older'), approved_at: '2026-12-21T00:00:00Z' },
      { ...game('newer-approved', 'Adventure', '2026-12-01T00:00:00Z', 'newer'), approved_at: '2026-12-28T00:00:00Z' },
      { ...game('created-fallback', 'Action', '2026-12-27T00:00:00Z', 'fallback'), approved_at: null },
    ];
    const ranked = rankDeveloperGames(games, { 'older-approved': 1, 'newer-approved': 1, 'created-fallback': 1 });
    expect(ranked.filter((entry) => entry.category === 'action_adventure').map((entry) => entry.game.id)).toEqual([
      'newer-approved', 'created-fallback', 'older-approved',
    ]);
    expect(sortNewestDeveloperGames(games).map((entry) => entry.id)).toEqual([
      'newer-approved', 'created-fallback', 'older-approved',
    ]);
  });

  it('orders displayed cards newest-first, then uses likes and slug only as silent tie-breakers', () => {
    const sameDate = '2026-12-28T00:00:00Z';
    const entries: RankedDeveloperGame[] = [
      { game: game('old-popular', 'Action', '2026-12-01T00:00:00Z', 'old'), category: 'action_adventure', likesCount: 9, rank: 1 },
      { game: game('new-zero', 'Action', sameDate, 'new'), category: 'action_adventure', likesCount: 0, rank: 3 },
      { game: game('tie-b', 'Action', sameDate, 'b'), category: 'action_adventure', likesCount: 4, rank: 2 },
      { game: game('tie-a', 'Action', sameDate, 'a'), category: 'action_adventure', likesCount: 4, rank: 4 },
    ];

    expect(sortDeveloperGamesForDisplay(entries).map(({ game: entry }) => entry.id)).toEqual([
      'tie-a', 'tie-b', 'new-zero', 'old-popular',
    ]);
  });

  it('pins action and adventure first, then orders remaining categories by recency, size, and key', () => {
    const makeEntry = (id: string, category: RankedDeveloperGame['category'], approvedAt: string): RankedDeveloperGame => ({
      game: { ...game(id, category, '2026-01-01T00:00:00Z', id), approved_at: approvedAt },
      category,
      likesCount: 0,
      rank: 1,
    });
    const rows = [
      { category: 'action_adventure' as const, games: [makeEntry('action', 'action_adventure', '2026-12-27T00:00:00Z')] },
      { category: 'sports_racing' as const, games: [makeEntry('sports', 'sports_racing', '2026-12-30T00:00:00Z')] },
      { category: 'puzzle_brain' as const, games: [makeEntry('puzzle-a', 'puzzle_brain', '2026-12-30T00:00:00Z'), makeEntry('puzzle-b', 'puzzle_brain', '2026-12-29T00:00:00Z')] },
      { category: 'arcade_casual' as const, games: [] },
    ];

    expect(sortDeveloperGameCategoryRows(rows).map(({ category }) => category)).toEqual([
      'action_adventure', 'puzzle_brain', 'sports_racing',
    ]);
    expect(sortDeveloperGameCategoryRows(rows.map((row) => row.category === 'sports_racing'
      ? { ...row, games: [makeEntry('sports-a', 'sports_racing', '2027-01-01T00:00:00Z'), ...row.games] }
      : row)).map(({ category }) => category)).toEqual([
      'action_adventure', 'sports_racing', 'puzzle_brain',
    ]);
    expect(sortDeveloperGameCategoryRows(rows.map((row) => row.category === 'action_adventure'
      ? { ...row, games: [] }
      : row)).map(({ category }) => category)).toEqual(['puzzle_brain', 'sports_racing']);
  });

  it('gates counts below ten and formats visible English and Arabic plurals', () => {
    for (const count of [0, 1, 2, 3, 9]) expect(shouldShowPublicLikeCount(count)).toBe(false);
    expect(shouldShowPublicLikeCount(10)).toBe(true);
    expect(shouldShowPublicLikeCount(12)).toBe(true);
    expect(formatPublicLikeCount(1, 'ar')).toBe('إعجاب واحد');
    expect(formatPublicLikeCount(2, 'ar')).toBe('إعجابان');
    expect(formatPublicLikeCount(10, 'ar')).toBe('10 إعجابات');
    expect(formatPublicLikeCount(12, 'ar')).toBe('12 إعجاباً');
    expect(formatPublicLikeCount(1, 'en')).toBe('1 like');
    expect(formatPublicLikeCount(10, 'en')).toBe('10 likes');
  });
});