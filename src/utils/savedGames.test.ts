import { describe, expect, it } from 'vitest';
import {
  normalizeSavedGameSlug,
  resolveSavedGameRows,
  savedGameKey,
  savedGameRoute,
  type SavedGameRecord,
} from './savedGames';

const savedRecord = (catalog: SavedGameRecord['catalog'], game_slug: string): SavedGameRecord => ({
  id: `${catalog}:${game_slug}`,
  user_id: 'owner-1',
  catalog,
  game_slug,
  game_title: `Snapshot ${game_slug}`,
  game_cover_url: '/snapshot.webp',
  game_route: null,
  created_at: '2026-12-28T00:00:00.000Z',
});

describe('saved game identity and live resolution', () => {
  it('accepts dotted, underscored, and numeric provider slugs while rejecting path/control characters', () => {
    expect(normalizeSavedGameSlug(' Narrow.One ')).toBe('narrow.one');
    expect(normalizeSavedGameSlug('creator_game_2')).toBe('creator_game_2');
    expect(normalizeSavedGameSlug('12345678')).toBe('12345678');
    expect(() => normalizeSavedGameSlug('../private')).toThrow('INVALID_SAVED_GAME_SLUG');
    expect(() => normalizeSavedGameSlug('game name')).toThrow('INVALID_SAVED_GAME_SLUG');
    expect(savedGameKey('web_arcade', 'Narrow.One')).toBe('web_arcade:narrow.one');
  });

  it('builds detail routes for all supported catalogs without losing dotted slugs', () => {
    expect(savedGameRoute('web_arcade', 'narrow.one')).toBe('/game/narrow.one');
    expect(savedGameRoute('pc_official', 'counter-strike_2')).toBe('/pc-game/counter-strike_2');
    expect(savedGameRoute('mobile_official', 'game-123')).toBe('/mobile-games/game-123');
  });

  it('prefers live catalog titles and covers and keeps snapshots for hidden or removed games', () => {
    const records = [
      savedRecord('web_arcade', 'narrow.one'),
      savedRecord('pc_official', 'pc-game'),
      savedRecord('mobile_official', 'mobile-game'),
      savedRecord('web_arcade', 'retired-game'),
    ];
    const resolved = resolveSavedGameRows(records, [
      { catalog: 'web_arcade', slug: 'NARROW.ONE', title: 'Narrow One live', titleAr: 'نارو ون', titleEn: 'Narrow One live', coverUrl: '/live.webp', route: '/game/narrow.one' },
      { catalog: 'pc_official', slug: 'pc-game', title: 'PC live', coverUrl: '/pc.webp', route: '/pc-game/pc-game' },
      { catalog: 'mobile_official', slug: 'mobile-game', title: 'Mobile live', coverUrl: '/mobile.webp', route: '/mobile-games/mobile-game' },
    ]);

    expect(resolved.map((game) => game.available)).toEqual([true, true, true, false]);
    expect(resolved[0]).toMatchObject({ title: 'Narrow One live', titleAr: 'نارو ون', coverUrl: '/live.webp' });
    expect(resolved[3]).toMatchObject({ title: 'Snapshot retired-game', coverUrl: '/snapshot.webp', route: null });
  });
});