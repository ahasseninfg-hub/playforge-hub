import { describe, expect, it } from 'vitest';
import { filterVisibleBaseWebGames } from './webCatalogVisibility';

describe('public Web Arcade base visibility', () => {
  it('never restores hidden built-in entries when database visibility lookup is unavailable', () => {
    const records = [
      { slug: 'public-a', hidden: false },
      { slug: 'hidden-b', hidden: true },
      { slug: 'public-c' },
    ];
    expect(filterVisibleBaseWebGames(records).map((game) => game.slug)).toEqual(['public-a', 'public-c']);
  });
});