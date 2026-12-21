import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPcPulseDataCache, filterPcDeals, getPcPulseData, type PcPulseDeal } from './pcPulseService';

const deals: PcPulseDeal[] = [
  { dealId: 'one', title: 'Elden Ring', storeId: '1', storeName: 'Steam', salePrice: 8, normalPrice: 40, savingsPercent: 80, dealRating: 9, steamRatingPercent: 95, steamAppId: '1245620', thumb: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg', dealUrl: 'https://www.cheapshark.com/redirect?dealID=one' },
  { dealId: 'two', title: 'Indie Quest', storeId: '7', storeName: 'GOG', salePrice: 3, normalPrice: 10, savingsPercent: 70, dealRating: 8, steamRatingPercent: null, steamAppId: null, thumb: 'https://cdn.cheapshark.com/thumb.jpg', dealUrl: 'https://www.cheapshark.com/redirect?dealID=two' },
  { dealId: 'three', title: 'Price Unknown', storeId: '1', storeName: 'Steam', salePrice: null, normalPrice: null, savingsPercent: null, dealRating: null, steamRatingPercent: null, steamAppId: null, thumb: 'https://cdn.cheapshark.com/unknown.jpg', dealUrl: 'https://www.cheapshark.com/redirect?dealID=three' },
];

describe('PC Pulse service', () => {
  afterEach(() => {
    clearPcPulseDataCache();
    vi.unstubAllGlobals();
  });

  it('filters stores, titles, and strict maximum prices and sorts by requested metric', () => {
    expect(filterPcDeals(deals, { storeId: '1', maxPrice: 10 }).map((deal) => deal.dealId)).toEqual(['one']);
    expect(filterPcDeals(deals, { query: 'indie', sort: 'price' }).map((deal) => deal.dealId)).toEqual(['two']);
    expect(filterPcDeals(deals, { sort: 'savings' }).map((deal) => deal.dealId)).toEqual(['one', 'two', 'three']);
  });

  it('validates API URLs and caches a successful typed response', async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request) => new Response(JSON.stringify({
      updatedAt: '2026-12-21T00:00:00.000Z',
      deals: { sourceMode: 'live', items: [{ ...deals[0], dealUrl: 'https://evil.example/redirect', thumb: 'https://evil.example/thumb.png' }] },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const first = await getPcPulseData({ mode: 'deals' });
    const second = await getPcPulseData({ mode: 'deals' });

    expect(first.deals?.items).toEqual([]);
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requests per-game Steam updates with a URL-encoded title', async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request) => new Response(JSON.stringify({
      updatedAt: '2026-12-21T00:00:00.000Z',
      news: { appId: '730', sourceMode: 'live', items: [{
        id: 'notice-1', appId: '730', gameTitle: 'Counter-Strike 2', title: 'Update', excerpt: 'Notes',
        publishedAt: null, feedType: 1, url: 'https://steamcommunity.com/games/730/announcements/detail/1',
        image: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/730/header.jpg',
      }] },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await getPcPulseData({ mode: 'news', appId: '730', gameTitle: 'Counter-Strike 2' });

    expect(result.news?.items[0].title).toBe('Update');
    expect(String(fetchMock.mock.calls[0][0])).toContain('gameTitle=Counter-S');
  });
});