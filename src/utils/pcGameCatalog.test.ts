import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import { getFreeToGameSlug, isSupportedManagedGameCatalog, mapManagedPcGame, validateOfficialStoreLinks } from './pcGameCatalog';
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