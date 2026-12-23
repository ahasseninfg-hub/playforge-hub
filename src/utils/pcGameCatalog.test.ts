import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import type { PcCatalogEntry } from '../types/catalogs';
import {
  getFreeToGameSlug,
  getPcGameCatalogKey,
  isSupportedManagedGameCatalog,
  mapManagedPcGame,
  mapStaticPcGameToManagedGame,
  mergeOfficialPcGamesForAdmin,
  mergeVisiblePcGameCatalog,
  validateOfficialStoreLinks,
} from './pcGameCatalog';
import { prepareManagedGameSave } from './managedGameSave';

const managedPcGame: ManagedGame = {
  catalog: 'pc_official',
  slug: 'sample-official-game',
  title_en: 'Sample Game',
  title_ar: 'لعبة تجريبية',
  summary_en: 'English summary',
  summary_ar: 'وصف عربي',
  genre: 'RPG',
  tags: ['Action'],
  screenshots: [],
  rating: 4.7,
  play_url: '',
  cover_url: 'https://cdn.example/cover.webp',
  featured_hero: false,
  hidden: false,
  allow_iframe: false,
  minimum_requirements: { cpu: 'Core i5', ram: '8 GB' },
  payload: {
    officialStoreLinks: [{ platform: 'Steam', url: 'https://store.steampowered.com/app/1' }],
    recommendedRequirements: { cpu: 'Core i7', ram: '16 GB' },
    performanceWeight: 'heavy',
  },
};

const staticPcGame: PcCatalogEntry = {
  id: 'pc-steam-632470',
  slug: 'disco-elysium-the-final-cut',
  title_en: 'Disco Elysium - The Final Cut',
  title_ar: 'Disco Elysium - The Final Cut',
  summary_en: 'Static English summary',
  summary_ar: 'Static Arabic summary',
  genre: 'RPG',
  tags: ['PC'],
  pricing: 'paid',
  publisher: 'Static publisher',
  developer: 'Static developer',
  releaseYear: '2019',
  steamAppId: '632470',
  officialUrl: 'https://store.steampowered.com/app/632470/',
  coverUrl: 'https://cdn.example/disco.webp',
  source: 'steam',
};

describe('Official PC game catalog handling', () => {
  it('accepts supported storefronts only with HTTPS URLs', () => {
    expect(validateOfficialStoreLinks([{ platform: 'Steam', url: 'https://store.steampowered.com/app/1' }])).toHaveLength(1);
    expect(() => validateOfficialStoreLinks([{ platform: 'Steam', url: 'javascript:alert(1)' }])).toThrow(/HTTPS/);
    expect(() => validateOfficialStoreLinks([{ platform: 'Epic Games', url: 'https://store.steampowered.com/app/1' }])).toThrow(/host/);
    expect(() => validateOfficialStoreLinks([{ platform: 'Official Site', url: 'https://www.freetogame.com/open/sample' }])).toThrow(/FreeToGame/);
    expect(() => validateOfficialStoreLinks([{ platform: 'Unknown', url: 'https://example.com' }])).toThrow(/platform/);
  });

  it('maps requirements and official storefront data from managed-game columns', () => {
    expect(mapManagedPcGame(managedPcGame)).toMatchObject({
      slug: 'sample-official-game',
      source: 'managed',
      minimumRequirements: { cpu: 'Core i5', ram: '8 GB' },
      recommendedRequirements: { cpu: 'Core i7', ram: '16 GB' },
      storeLinks: [{ platform: 'steam', label: 'Steam', url: 'https://store.steampowered.com/app/1', domain: 'store.steampowered.com' }],
      performanceWeight: 'heavy',
    });
  });

  it('maps static catalog entries into editable PC managed-game records without database IDs', () => {
    const mapped = mapStaticPcGameToManagedGame(staticPcGame);

    expect(mapped).toMatchObject({
      catalog: 'pc_official',
      slug: staticPcGame.slug,
      title_en: staticPcGame.title_en,
      cover_url: staticPcGame.coverUrl,
      featured_hero: false,
      hidden: false,
      payload: {
        officialStoreLinks: [{ platform: 'Steam', url: staticPcGame.officialUrl }],
        pricing: 'paid',
        publisher: 'Static publisher',
        developer: 'Static developer',
        releaseDate: '2019',
      },
    });
    expect(mapped).not.toHaveProperty('id');
  });

  it('uses the public slug key and lets hidden database overrides replace static fields in Admin', () => {
    const override: ManagedGame = {
      ...mapStaticPcGameToManagedGame(staticPcGame),
      ...managedPcGame,
      id: 'managed-pc-override',
      slug: staticPcGame.slug,
      title_en: 'Admin title',
      hidden: true,
      featured_hero: true,
    };
    const adminEntries = mergeOfficialPcGamesForAdmin([staticPcGame], [override]);

    expect(getPcGameCatalogKey(override)).toBe(getPcGameCatalogKey(staticPcGame));
    expect(adminEntries).toHaveLength(1);
    expect(adminEntries[0]).toMatchObject({ game: override, source: 'db', isBuiltin: true });
    expect(mergeVisiblePcGameCatalog([staticPcGame], [], new Set([staticPcGame.slug]))).toEqual([]);
  });

  it('merges visible PC overrides and custom DB rows without duplicate static slugs', () => {
    const override = { ...managedPcGame, slug: staticPcGame.slug };
    const custom = { ...managedPcGame, slug: 'custom-pc-game', title_en: 'Custom PC game' };
    const merged = mergeVisiblePcGameCatalog([staticPcGame], [override, custom]);

    expect(merged).toHaveLength(2);
    expect(merged.filter((game) => game.slug === staticPcGame.slug)).toHaveLength(1);
    expect(merged.find((game) => game.slug === staticPcGame.slug)?.titleEn).toBe(override.title_en);
    expect(merged.find((game) => game.slug === custom.slug)?.titleEn).toBe(custom.title_en);
  });

  it('uses the ftg numeric slug namespace and does not permit the retired catalog', () => {
    expect(getFreeToGameSlug('123')).toBe('ftg-123');
    expect(isSupportedManagedGameCatalog('web_arcade')).toBe(true);
    expect(isSupportedManagedGameCatalog('pc_official')).toBe(true);
    expect(isSupportedManagedGameCatalog('pc_vault')).toBe(false);
  });

  it('prepares PC saves with HTTPS storefronts and existing JSON requirement fields', () => {
    const prepared = prepareManagedGameSave(managedPcGame);
    expect(prepared.slug).toBe('sample-official-game');
    expect(prepared.minimum_requirements).toEqual({ cpu: 'Core i5', ram: '8 GB' });
    expect(prepared.payload).toMatchObject({
      officialStoreLinks: [{ platform: 'Steam', url: 'https://store.steampowered.com/app/1' }],
      recommendedRequirements: { cpu: 'Core i7', ram: '16 GB' },
      performanceWeight: 'heavy',
      allow_iframe: false,
    });
  });

  it('rejects unsupported catalogs and insecure PC asset URLs before save', () => {
    expect(() => prepareManagedGameSave({ ...managedPcGame, catalog: 'pc_vault' } as unknown as ManagedGame)).toThrow(/Unsupported managed game catalog/);
    expect(() => prepareManagedGameSave({ ...managedPcGame, cover_url: 'http://cdn.example/cover.png' })).toThrow(/HTTPS/);
    expect(() => prepareManagedGameSave({ ...managedPcGame, screenshots: ['http://cdn.example/shot.png'] })).toThrow(/HTTPS/);
  });
});