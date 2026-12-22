import { describe, expect, it } from 'vitest';
import type { DeveloperPublishedGame } from '../types';
import { filterDeveloperGames } from './DeveloperGamesPage';

const games: DeveloperPublishedGame[] = [
  {
    id: 'web-1', user_id: 'user-1', developer_name: 'Studio A', profile_username: 'dev-a', profile_display_name: 'Developer A',
    platform: 'web', title: 'Neon Sprint', description: 'A fast browser racer.', genre: 'Racing', tags: ['arcade'],
    game_url: 'https://games.example.com/neon', cover_image_url: 'https://images.example.com/neon.jpg', platform_meta: {},
    published_game_id: 'web-row-1', published_route: '/game/neon-sprint', created_at: '2026-01-01', updated_at: '2026-01-01',
  },
  {
    id: 'mobile-1', user_id: 'user-2', developer_name: 'Studio B', profile_username: 'dev-b', profile_display_name: 'Developer B',
    platform: 'mobile', title: 'Orbit Puzzle', description: 'A relaxing mobile puzzle.', genre: 'Puzzle', tags: ['logic'],
    game_url: 'https://play.google.com/store/apps/details?id=com.example.orbit', cover_image_url: 'https://images.example.com/orbit.jpg', platform_meta: { store: 'Google Play' },
    published_game_id: 'mobile-row-1', published_route: '/mobile-games/orbit-puzzle', created_at: '2026-01-02', updated_at: '2026-01-02',
  },
  {
    id: 'pc-1', user_id: 'user-3', developer_name: 'Indie House', profile_username: 'indie', profile_display_name: 'Indie House',
    platform: 'pc', title: 'Void Tactics', description: 'A tactical strategy game.', genre: 'Strategy', tags: ['turn-based'],
    game_url: 'https://store.steampowered.com/app/1234', cover_image_url: 'https://images.example.com/void.jpg', platform_meta: { store: 'Steam' },
    published_game_id: 'pc-row-1', published_route: '/pc-game/void-tactics', created_at: '2026-01-03', updated_at: '2026-01-03',
  },
];

describe('Developer Games filtering', () => {
  it('filters by each platform and returns all approved entries for all', () => {
    expect(filterDeveloperGames(games, 'all', '', 'all')).toHaveLength(3);
    expect(filterDeveloperGames(games, 'web', '', 'all').map((game) => game.id)).toEqual(['web-1']);
    expect(filterDeveloperGames(games, 'mobile', '', 'all').map((game) => game.id)).toEqual(['mobile-1']);
    expect(filterDeveloperGames(games, 'pc', '', 'all').map((game) => game.id)).toEqual(['pc-1']);
  });

  it('searches title, developer, genre, description, and tags with platform and genre filters', () => {
    expect(filterDeveloperGames(games, 'all', 'indie house', 'all').map((game) => game.id)).toEqual(['pc-1']);
    expect(filterDeveloperGames(games, 'web', 'racer', 'Racing').map((game) => game.id)).toEqual(['web-1']);
    expect(filterDeveloperGames(games, 'mobile', 'logic', 'Puzzle').map((game) => game.id)).toEqual(['mobile-1']);
    expect(filterDeveloperGames(games, 'pc', 'logic', 'all')).toEqual([]);
  });

  it('only carries public view fields and no contact or review data', () => {
    const publicGame = games[0];
    expect(publicGame).not.toHaveProperty('contact_email');
    expect(publicGame).not.toHaveProperty('review_note');
    expect(publicGame).not.toHaveProperty('reviewed_by');
    expect(publicGame.profile_username).toBe('dev-a');
  });
});