import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { MobileGame } from '../src/types/mobileGame';
import { clearMobileGameCatalogCache, getMobileGameCatalog, mergeMobileGameCatalog, parseMobileGameCatalog } from '../src/services/mobileGameService';
import { filterMobileGames, paginateMobileGames } from '../src/utils/mobileGameFilters';
import { managedMobileGameToMetadata, mobileFormToMetadata, mobileGameToManagedGame, validateMobileGameLinks } from '../src/utils/mobileGameAdmin';

const catalogUrl = new URL('../public/data/mobile-games.json', import.meta.url);
const rawCatalog: unknown = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const catalog = parseMobileGameCatalog(rawCatalog);

function makeStoreGame(overrides: Partial<MobileGame> = {}): MobileGame {
  return {
    id: 'test-game', slug: 'test-game', title: 'Test Game', developer: 'Test Studio', mode: 'store',
    platforms: ['android'], genre: 'puzzle', orientation: 'portrait', pricing: 'free',
    offlinePlayable: true, multiplayer: false, rating: 4.5, sizeLabel: '100 MB',
    summary_ar: 'لعبة اختبار للألغاز', summary_en: 'A puzzle test game',
    coverUrl: 'https://images.example.test/test.png',
    officialLinks: { googlePlay: 'https://play.google.com/store/apps/details?id=com.example.test' },
    ...overrides,
  };
}

describe('mobile game catalog validation', () => {
  it('loads the checked catalog with unique IDs, official links, valid categories, and bilingual summaries', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(100);
    expect(catalog.filter((game) => game.platforms.some((platform) => platform === 'android' || platform === 'ios')).length).toBeGreaterThanOrEqual(70);
    expect(catalog.filter((game) => game.mode === 'mobile_web').length).toBeGreaterThanOrEqual(30);
    expect(new Set(catalog.map((game) => game.id)).size).toBe(catalog.length);
    expect(new Set(catalog.map((game) => game.slug)).size).toBe(catalog.length);
    for (const game of catalog) {
      expect(game.summary_ar.trim()).not.toBe('');
      expect(game.summary_en.trim()).not.toBe('');
      expect(game.coverUrl).toMatch(/^https:\/\//);
      expect(JSON.stringify(game.officialLinks)).not.toMatch(/<\/?iframe|javascript:|data:/i);
      for (const link of Object.values(game.officialLinks)) expect(link).toMatch(/^https:\/\//);
      if (game.officialLinks.googlePlay) expect(new URL(game.officialLinks.googlePlay).hostname).toBe('play.google.com');
      if (game.officialLinks.appStore) {
        expect(new URL(game.officialLinks.appStore).hostname).toBe('apps.apple.com');
        expect(new URL(game.officialLinks.appStore).pathname).toMatch(/\/id\d+\/?$/);
      }
    }
  });

  it('rejects unsafe store URLs, unapproved mobile web domains, and embedded-frame references', () => {
    expect(() => parseMobileGameCatalog([makeStoreGame({ officialLinks: { googlePlay: 'javascript:alert(1)' } })])).toThrow();
    expect(() => parseMobileGameCatalog([makeStoreGame({
      mode: 'mobile_web', platforms: ['mobile_web'],
      officialLinks: { webPlay: 'https://unofficial-mirror.example.test/game' },
    })])).toThrow();
    expect(() => parseMobileGameCatalog([makeStoreGame({ coverUrl: 'https://example.test/<iframe>' })])).toThrow();
    expect(() => parseMobileGameCatalog([makeStoreGame({ officialLinks: { googlePlay: 'https://play.google.com/store/apps/details?id=app&embed=iframe' } })])).toThrow();
  });
});

describe('mobile game filters and pagination', () => {
  it('filters by mode, platform, genre, title/developer, and bilingual summaries together', () => {
    const webPuzzle = filterMobileGames(catalog, { mode: 'web', platform: 'mobile_web', genre: 'puzzle' });
    expect(webPuzzle.length).toBeGreaterThan(0);
    expect(webPuzzle.every((game) => game.mode === 'mobile_web' && game.genre === 'puzzle')).toBe(true);
    expect(filterMobileGames(catalog, { query: 'supercell', mode: 'store' }).map((game) => game.slug)).toEqual(expect.arrayContaining(['brawl-stars', 'clash-royale']));
    expect(filterMobileGames(catalog, { query: 'الشطرنج', platform: 'mobile_web' }).some((game) => game.slug === 'lichess')).toBe(true);
    expect(filterMobileGames(catalog, { mode: 'store', platform: 'android' }).every((game) => game.platforms.includes('android'))).toBe(true);
  });

  it('applies free, offline, multiplayer, and sort controls without mutating the source catalog', () => {
    const originalOrder = catalog.map((game) => game.id);
    expect(filterMobileGames(catalog, { freeOnly: true }).every((game) => game.pricing === 'free')).toBe(true);
    expect(filterMobileGames(catalog, { offlineOnly: true }).every((game) => game.offlinePlayable)).toBe(true);
    expect(filterMobileGames(catalog, { multiplayerOnly: true }).every((game) => game.multiplayer)).toBe(true);
    const topRated = filterMobileGames(catalog, { sort: 'rating' });
    expect(topRated[0].rating).toBeGreaterThanOrEqual(topRated.at(-1)?.rating ?? 0);
    const alphabetical = filterMobileGames(catalog, { sort: 'alphabetical' });
    expect(alphabetical.map((game) => game.title)).toEqual([...alphabetical.map((game) => game.title)].sort((a, b) => a.localeCompare(b)));
    expect(catalog.map((game) => game.id)).toEqual(originalOrder);
  });

  it('paginates 24 games per page and safely clamps requested page numbers', () => {
    const first = paginateMobileGames(catalog, 1, 24);
    const second = paginateMobileGames(catalog, 2, 24);
    const last = paginateMobileGames(catalog, 99, 24);
    expect(first.items).toHaveLength(24);
    expect(second.items).toHaveLength(24);
    expect(first.items[0].id).not.toBe(second.items[0].id);
    expect(last.page).toBe(last.pageCount);
    expect(last.items.length).toBeLessThanOrEqual(24);
    expect(paginateMobileGames([], 3, 24)).toMatchObject({ items: [], page: 1, pageCount: 0, total: 0 });
  });

  it('merges database overrides/additions and excludes hidden mobile slugs only', () => {
    const builtin = makeStoreGame({ slug: 'built-in', title: 'Built-in' });
    const hiddenBuiltin = makeStoreGame({ id: 'hidden', slug: 'hidden-built-in', title: 'Hidden' });
    const override = makeStoreGame({ id: 'db-override', slug: 'built-in', title: 'Updated Built-in', featured: true });
    const addition = makeStoreGame({ id: 'db-addition', slug: 'db-addition', title: 'Database Addition' });
    const merged = mergeMobileGameCatalog([builtin, hiddenBuiltin], [override, addition], ['hidden-built-in']);
    expect(merged.map((game) => game.title)).toEqual(['Updated Built-in', 'Database Addition']);
    expect(merged[0].id).toBe(builtin.id);
    expect(merged[0].featured).toBe(true);
  });

  it('validates platform-specific HTTPS links and rejects embed/portal destinations', () => {
    expect(validateMobileGameLinks({ googlePlay: 'http://play.google.com/store/apps/details?id=x' }, ['android'], 'store')).toBe('googlePlay:invalid_https');
    expect(validateMobileGameLinks({ appStore: 'https://apps.apple.com/us/app/example/id123' }, ['ios'], 'store')).toBeNull();
    expect(validateMobileGameLinks({ webPlay: 'https://poki.com/game/example' }, ['mobile_web'], 'mobile_web')).toBe('webPlay:unverified_domain');
    expect(validateMobileGameLinks({ webPlay: 'https://example.com/embed/game' }, ['mobile_web'], 'mobile_web')).toBe('webPlay:invalid_https');
    expect(validateMobileGameLinks({}, ['android'], 'store')).toBe('link:required');
  });

  it('persists uploaded or URL-based cover values in the managed mobile payload and supports the branded no-cover fallback', () => {
    const form = {
      developer: 'Test Studio', mode: 'store' as const, platforms: ['android'] as const,
      genre: 'puzzle' as const, orientation: 'portrait' as const, pricing: 'free' as const,
      offlinePlayable: false, multiplayer: false, sizeLabel: '100 MB',
      googlePlay: 'https://play.google.com/store/apps/details?id=com.example.test',
      appStore: '', webPlay: '', officialSite: '',
    };
    const coverUrl = 'https://project.supabase.co/storage/v1/object/public/game-assets/mobile.webp';
    const metadata = mobileFormToMetadata(form, {
      id: 'mobile-admin-test-game', slug: 'test-game', title: 'Test Game', rating: 4.5,
      summary_ar: 'لعبة اختبار', summary_en: 'A test game', coverUrl,
    });
    expect(metadata?.coverUrl).toBe(coverUrl);
    const managed = mobileGameToManagedGame(metadata!);
    expect(managed.cover_url).toBe(coverUrl);
    expect(managedMobileGameToMetadata(managed)?.coverUrl).toBe(coverUrl);

    const withoutCover = mobileGameToManagedGame({ ...metadata!, coverUrl: '' });
    expect(withoutCover.cover_url).toBe('');
    expect(managedMobileGameToMetadata(withoutCover)?.coverUrl).toBe('');
  });

  it('accepts a managed mobile coverless record so the UI can render its branded fallback', () => {
    const game = makeStoreGame({ coverUrl: '' });
    expect(parseMobileGameCatalog([game])).toHaveLength(1);
  });
});

describe('lazy mobile catalog service', () => {
  it('fetches the static JSON only once and returns the cached typed catalog', async () => {
    clearMobileGameCatalogCache();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(rawCatalog), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const [first, second] = await Promise.all([getMobileGameCatalog(), getMobileGameCatalog()]);
      expect(first).toHaveLength(catalog.length);
      expect(second).toBe(first);
      expect(fetchMock.mock.calls.filter(([url]) => url === '/data/mobile-games.json')).toHaveLength(1);
    } finally {
      clearMobileGameCatalogCache();
      vi.unstubAllGlobals();
    }
  });
});