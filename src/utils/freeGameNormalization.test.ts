import { describe, expect, it } from 'vitest';
import {
  canonicalFreeGameDedupKey,
  cleanFreeGameTitle,
  deduplicateFreeGameOffers,
  extractFreeGameStoreAndPlatforms,
  type FreeGameOffer,
} from './freeGameNormalization';

const offer = (overrides: Partial<FreeGameOffer>): FreeGameOffer => ({
  id: 'offer',
  title: 'The Survivalists',
  rawTitle: 'The Survivalists',
  image: 'https://cdn.example/cover.jpg',
  heroImage: 'https://cdn.example/cover-wide.jpg',
  store: 'Epic Games',
  platforms: ['PC'],
  worth: null,
  originalPrice: null,
  endDate: null,
  claimUrl: 'https://store.epicgames.com/p/the-survivalists',
  description: 'A survival adventure.',
  source: 'epic',
  ...overrides,
});

describe('free game normalization', () => {
  it.each([
    ['The Survivalists (Epic Games) Giveaway', 'The Survivalists'],
    ['A Game (Epic Games Store) Giveaway', 'A Game'],
    ['A Game (Steam) Giveaway', 'A Game'],
    ['A Game (GOG) Giveaway', 'A Game'],
    ['NIGHTBELL (itchio) Giveaway', 'NIGHTBELL'],
    ['Dire Echo (Itch.io) Giveaway', 'Dire Echo'],
    ['Exit Limbo: Opening (IndieGala) Giveaway', 'Exit Limbo: Opening'],
    ['A Game (Ubisoft) Giveaway', 'A Game'],
    ['Calico (Mobile) Giveaway', 'Calico'],
    ['A Game (Android) Free Game', 'A Game'],
    ['A Game (iOS) (Free)', 'A Game'],
    ['A Game (PC) Giveaway', 'A Game'],
    ['A Game Giveaway', 'A Game'],
    ['A Game Free Game', 'A Game'],
  ])('cleans the display title %s without dropping its meaningful title', (rawTitle, expected) => {
    expect(cleanFreeGameTitle(rawTitle)).toBe(expected);
  });

  it('extracts store and platform from structured fields, title suffixes, and URL patterns', () => {
    expect(extractFreeGameStoreAndPlatforms({
      store: 'IndieGala',
      platforms: 'Windows / PC',
      title: 'Exit Limbo: Opening (IndieGala) Giveaway',
      url: 'https://www.gamerpower.com/open/exit-limbo',
    })).toEqual({ store: 'IndieGala', platforms: ['PC'] });

    expect(extractFreeGameStoreAndPlatforms({
      platforms: 'Epic Games Store',
      title: 'Calico (Mobile) Giveaway',
      url: 'https://www.gamerpower.com/open/calico',
    })).toEqual({ store: 'Epic Games', platforms: ['Mobile'] });

    expect(extractFreeGameStoreAndPlatforms({
      platforms: 'itchio',
      title: 'NIGHTBELL (itch.io) Giveaway',
      url: 'https://nightbell.itch.io/nightbell',
    })).toEqual({ store: 'itch.io', platforms: ['PC'] });
  });

  it('uses the same canonical title/store key for suffix-decorated and clean feed titles', () => {
    const direct = offer({ title: 'The Survivalists', rawTitle: 'The Survivalists' });
    const aggregator = offer({ title: 'The Survivalists (Epic Games) Giveaway', rawTitle: 'The Survivalists (Epic Games) Giveaway', source: 'gamerpower' });

    expect(canonicalFreeGameDedupKey(direct)).toBe(canonicalFreeGameDedupKey(aggregator));
    expect(deduplicateFreeGameOffers([aggregator, direct])).toHaveLength(1);
  });

  it('merges duplicate feeds using the official URL, precise date, richer description, price, platforms, and cover', () => {
    const exactEnd = '2027-01-02T18:11:00.000Z';
    const merged = deduplicateFreeGameOffers([
      offer({
        id: 'gamerpower-1',
        title: 'The Survivalists (Epic Games) Giveaway',
        rawTitle: 'The Survivalists (Epic Games) Giveaway',
        store: 'Epic Games',
        platforms: ['Mobile'],
        worth: '$24.99',
        originalPrice: '$24.99',
        endDate: '2027-01-02T00:00:00.000Z',
        claimUrl: 'https://www.gamerpower.com/open/the-survivalists',
        description: 'Explore a rich survival adventure with friends.',
        source: 'gamerpower',
      }),
      offer({
        id: 'epic-1',
        title: 'The Survivalists',
        rawTitle: 'The Survivalists',
        image: 'https://cdn.example/epic-thumb.jpg',
        heroImage: 'https://cdn.example/epic-wide.jpg',
        platforms: ['PC'],
        endDate: exactEnd,
        claimUrl: 'https://store.epicgames.com/p/the-survivalists',
        description: 'The Survivalists',
        source: 'epic',
      }),
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      title: 'The Survivalists',
      claimUrl: 'https://store.epicgames.com/p/the-survivalists',
      endDate: exactEnd,
      originalPrice: '$24.99',
      platforms: ['Mobile', 'PC'],
      image: 'https://cdn.example/epic-wide.jpg',
      description: 'Explore a rich survival adventure with friends.',
    });
  });

  it('keeps same-title offers separate when both are explicitly from different stores', () => {
    const offers = deduplicateFreeGameOffers([
      offer({ store: 'Epic Games' }),
      offer({ store: 'Steam', claimUrl: 'https://store.steampowered.com/app/123' }),
    ]);
    expect(offers).toHaveLength(2);
  });
});