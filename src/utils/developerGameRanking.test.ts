import { describe, expect, it } from 'vitest';
import type { DeveloperPublishedGame } from '../types';
import { rankDeveloperGames, rankForDeveloperGame, sortNewestDeveloperGames } from './developerGameRanking';

function game(id: string, genre: string, createdAt: string, routeSlug: string): DeveloperPublishedGame {
  return {
    id, developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio', platform: 'web',
    title: id, description: 'Game', genre, tags: [], game_url: `https://games.example/${routeSlug}`,
    cover_image_url: '', platform_meta: {}, published_game_id: `managed-${id}`,
    published_route: `/game/${routeSlug}`, created_at: createdAt, updated_at: createdAt,
  };
}

describe('developer games like ranking', () => {
  it('orders each unified category by likes, then newest timestamp, then slug and ID', () => {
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
      ['more-liked', 1], ['old-liked', 2], ['new-zero', 3], ['slug-a', 4], ['slug-b', 5],
    ]);
    expect(rankForDeveloperGame(games, {}, 'other-category')?.rank).toBe(1);
  });

  it('recomputes the displayed rank when an optimistic like count changes', () => {
    const games = [
      game('first', 'RPG', '2026-01-01T00:00:00Z', 'first'),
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
});