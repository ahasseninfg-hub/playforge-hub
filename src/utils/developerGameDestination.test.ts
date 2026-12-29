import { describe, expect, it } from 'vitest';
import type { DeveloperPublishedGame } from '../types';
import type { HeroCatalogGame } from './gameHeroPlacements';
import { isSafeDeveloperGameRoute, resolveDeveloperGameDestination } from './developerGameDestination';

function publishedGame(overrides: Partial<DeveloperPublishedGame> = {}): DeveloperPublishedGame {
  return {
    id: 'submission-1', developer_name: 'Studio', profile_username: 'studio', profile_display_name: 'Studio',
    platform: 'web', title: 'Deep Signal', description: 'A game.', genre: 'Puzzle', tags: [],
    game_url: 'https://games.example.com/deep-signal', cover_image_url: '', platform_meta: {},
    published_game_id: 'managed-1', published_route: '/game/deep-signal', created_at: '', updated_at: '',
    ...overrides,
  };
}

function liveGame(overrides: Partial<HeroCatalogGame> = {}): HeroCatalogGame {
  return {
    id: 'managed-1', catalog: 'web_arcade', slug: 'deep-signal', titleEn: 'Deep Signal', titleAr: 'إشارة من الأعماق',
    summaryEn: '', summaryAr: '', coverUrl: '', genre: 'Puzzle', tags: [], route: '/game/deep-signal',
    ...overrides,
  };
}

describe('developer game profile destinations', () => {
  it.each([
    ['web', '/game/deep-signal'],
    ['pc', '/pc-game/deep-signal'],
    ['mobile', '/mobile-games/deep-signal'],
  ] as const)('accepts a root-relative %s detail route', (platform, route) => {
    expect(isSafeDeveloperGameRoute(route, platform)).toBe(true);
    expect(resolveDeveloperGameDestination(publishedGame({ platform, published_route: route }), [])).toEqual({ kind: 'internal', href: route });
  });

  it('rejects relative, cross-platform, and protocol-like internal paths', () => {
    expect(isSafeDeveloperGameRoute('game/deep-signal', 'web')).toBe(false);
    expect(isSafeDeveloperGameRoute('//example.com/game/deep-signal', 'web')).toBe(false);
    expect(isSafeDeveloperGameRoute('javascript:alert(1)', 'web')).toBe(false);
    expect(isSafeDeveloperGameRoute('/pc-game/deep-signal', 'web')).toBe(false);
  });

  it('repairs missing or stale route data by matching the published ID and platform in the live catalog', () => {
    expect(resolveDeveloperGameDestination(publishedGame({ platform: 'mobile', published_route: null }), [
      liveGame({ catalog: 'web_arcade', route: '/game/deep-signal' }),
      liveGame({ id: 'managed-1', catalog: 'mobile_official', route: '/mobile-games/deep-signal' }),
    ])).toEqual({ kind: 'internal', href: '/mobile-games/deep-signal' });
  });

  it('matches a legacy slug against the correct live platform and rejects unsafe external URLs', () => {
    expect(resolveDeveloperGameDestination(publishedGame({ published_game_id: null, published_route: '/play/deep-signal' }), [
      liveGame({ id: 'different-id', route: '/game/deep-signal' }),
    ])).toEqual({ kind: 'internal', href: '/game/deep-signal' });
    expect(resolveDeveloperGameDestination(publishedGame({ published_route: null, game_url: 'javascript:alert(1)' }), [])).toBeNull();
  });

  it('uses only validated HTTP(S) external links when no matching internal page exists', () => {
    expect(resolveDeveloperGameDestination(publishedGame({ published_route: null, game_url: 'http://games.example.com/play' }), []))
      .toEqual({ kind: 'external', href: 'http://games.example.com/play' });
    expect(resolveDeveloperGameDestination(publishedGame({ published_route: null, game_url: 'https://user:pass@games.example.com/play' }), []))
      .toBeNull();
  });
});