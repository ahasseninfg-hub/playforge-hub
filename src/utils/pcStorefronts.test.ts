import { describe, expect, it } from 'vitest';
import {
  createStorefrontLink,
  detectAdminStorePlatform,
  detectStorePlatform,
  findExactSteamStoreLink,
  getCuratedStorefrontLinks,
  normalizeGameTitle,
  normalizeStorefrontLinks,
  sortStorefrontLinks,
} from './pcStorefronts';

describe('PC storefront resolution helpers', () => {
  it('auto-detects supported storefronts only from HTTPS hostnames', () => {
    expect(detectStorePlatform('https://store.steampowered.com/app/123')).toBe('steam');
    expect(detectStorePlatform('https://store.epicgames.com/en-US/p/game')).toBe('epic');
    expect(detectStorePlatform('https://shop.battle.net/product/game')).toBe('battlenet');
    expect(detectStorePlatform('https://playvalorant.com/')).toBe('riot');
    expect(detectStorePlatform('https://www.ea.com/games/game')).toBe('ea');
    expect(detectStorePlatform('https://store.ubisoft.com/us/game')).toBe('ubisoft');
    expect(detectStorePlatform('https://www.gog.com/game/title')).toBe('gog');
    expect(detectStorePlatform('https://www.microsoft.com/store/productId/123')).toBe('xbox');
    expect(detectStorePlatform('https://name.itch.io/game')).toBe('itch');
    expect(detectStorePlatform('http://store.steampowered.com/app/123')).toBeNull();
    expect(detectStorePlatform('https://steampowered.com.evil.example/app/123')).toBeNull();
    expect(detectAdminStorePlatform('https://store.epicgames.com/en-US/p/game')).toBe('Epic Games');
    expect(detectAdminStorePlatform('https://publisher.example/game')).toBe('Official Site');
  });

  it('deduplicates by platform, strips tracking, filters FreeToGame and applies priority', () => {
    const links = normalizeStorefrontLinks([
      { platform: 'Official Site', url: 'https://publisher.example/game?utm_source=feed&id=42' },
      { platform: 'GOG', url: 'https://www.gog.com/game/sample?ref=partner' },
      { platform: 'Steam', url: 'https://store.steampowered.com/app/12/?utm_campaign=promo' },
      { platform: 'Steam', url: 'https://store.steampowered.com/app/12/' },
      { platform: 'Official Site', url: 'https://www.freetogame.com/open/sample' },
    ]);

    expect(links.map(({ platform }) => platform)).toEqual(['steam', 'gog', 'official']);
    expect(links[0].url).toBe('https://store.steampowered.com/app/12/');
    expect(links[2].url).toBe('https://publisher.example/game?id=42');
    expect(links.some(({ domain }) => domain.includes('freetogame.com'))).toBe(false);
    expect(normalizeStorefrontLinks([{ platform: 'Official Site', url: 'https://www.freetogame.com/open/sample' }])).toEqual([]);
  });

  it('normalizes punctuation and accepts only exact Steam title matches', () => {
    expect(normalizeGameTitle('Counter-Strike®: 2')).toBe(normalizeGameTitle('Counter Strike 2'));
    expect(findExactSteamStoreLink('Overwatch® 2', [
      { id: 8, name: 'Overwatch 2: Starter Pack' },
      { id: 2357570, name: 'Overwatch 2' },
    ])?.url).toBe('https://store.steampowered.com/app/2357570/');
    expect(findExactSteamStoreLink('Apex Legends', [{ id: 1, name: 'Apex Legends: Season Bundle' }])).toBeNull();
  });

  it('merges curated Overwatch 2 links in the requested platform priority', () => {
    const links = getCuratedStorefrontLinks('Overwatch® 2');
    expect(links.map(({ platform }) => platform)).toEqual(['battlenet', 'official']);
    expect(links[0].domain).toBe('us.shop.battle.net');
    expect(links[1].domain).toBe('overwatch.blizzard.com');
  });

  it('sorts individually verified links using the global order', () => {
    const links = [
      createStorefrontLink('official', 'https://publisher.example/game')!,
      createStorefrontLink('epic', 'https://store.epicgames.com/p/game')!,
      createStorefrontLink('steam', 'https://store.steampowered.com/app/22/')!,
    ];
    expect(sortStorefrontLinks(links).map(({ platform }) => platform)).toEqual(['steam', 'epic', 'official']);
  });
});