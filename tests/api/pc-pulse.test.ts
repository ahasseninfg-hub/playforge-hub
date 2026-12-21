import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler, { cleanSteamExcerpt, clearPcPulseCache, getPcPulseCacheSize, normalizeCheapSharkDeal } from '../../api/pc-pulse';

function makeResponse() {
  const result: { statusCode: number; headers: Record<string, string>; body: unknown } = {
    statusCode: 0,
    headers: {},
    body: null,
  };
  const response = {
    setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; },
  };
  return { result, response };
}

async function invoke(query: Record<string, string> = {}, method = 'GET') {
  const { result, response } = makeResponse();
  await handler({ method, query }, response);
  return result;
}

function steamNews(appId: string) {
  return {
    appnews: {
      appid: Number(appId),
      newsitems: [
        { gid: `${appId}-feed1`, title: '[h1]Major Update[/h1]', contents: '[b]Patch notes[/b] &amp; <p>new maps</p> [img]https://bad.example/x.jpg[/img]', date: 1797854400, feed_type: 1, url: `https://steamcommunity.com/games/${appId}/announcements/detail/1` },
        { gid: `${appId}-feed3`, title: 'Community Post', contents: 'Community details', date: 1797854300, feed_type: 3, url: `https://steamcommunity.com/games/${appId}/announcements/detail/2` },
        { gid: `${appId}-unsafe`, title: 'Unsafe', contents: 'Ignore me', date: 1797854200, feed_type: 1, url: 'https://news.example.test/post' },
      ],
    },
  };
}

function installFetch(options: { dealsStatus?: number; failDeals?: boolean; failStores?: boolean } = {}) {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/api/1.0/stores')) {
      if (options.failStores) return new Response('unavailable', { status: 503 });
      return new Response(JSON.stringify([
        { storeID: '1', storeName: 'Steam', isActive: 1 },
        { storeID: '25', storeName: 'Epic Games Store', isActive: 1 },
      ]), { status: 200 });
    }
    if (url.includes('/api/1.0/deals')) {
      if (options.failDeals) throw new Error('CheapShark timeout');
      if (options.dealsStatus && options.dealsStatus !== 200) return new Response('unavailable', { status: options.dealsStatus });
      return new Response(JSON.stringify([
        { dealID: 'deal-123', title: 'Example Game', storeID: '25', salePrice: '4.99', normalPrice: '19.99', savings: '75.02', dealRating: '9.1', steamRatingPercent: '92', steamAppID: '730', thumb: 'http://unsafe.example/thumb.jpg' },
        { dealID: 'deal-unsafe', title: 'Unsafe Image', storeID: '1', salePrice: '2', normalPrice: '4', savings: '50', thumb: 'javascript:alert(1)' },
      ]), { status: 200 });
    }
    if (url.includes('ISteamNews/GetNewsForApp')) {
      const appId = new URL(url).searchParams.get('appid') ?? '730';
      return new Response(JSON.stringify(steamNews(appId)), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

describe('/api/pc-pulse', () => {
  beforeEach(() => clearPcPulseCache());
  afterEach(() => vi.unstubAllGlobals());

  it('normalizes CheapShark deal fields, maps stores, and prefers the Steam header image', () => {
    const deal = normalizeCheapSharkDeal({
      dealID: 'abc-123', title: 'Sample', storeID: '25', salePrice: '5.50', normalPrice: '20.00',
      savings: '72.5', dealRating: '8.7', steamRatingPercent: '91.4', steamAppID: '730', thumb: 'http://invalid.test/image.jpg',
    }, new Map([['25', 'Epic Games Store']]));

    expect(deal).toMatchObject({
      dealId: 'abc-123', title: 'Sample', storeId: '25', storeName: 'Epic Games Store',
      salePrice: 5.5, normalPrice: 20, savingsPercent: 73, dealRating: 8.7, steamRatingPercent: 91,
      steamAppId: '730', thumb: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/730/header.jpg',
      dealUrl: 'https://www.cheapshark.com/redirect?dealID=abc-123',
    });
    expect(normalizeCheapSharkDeal({ dealID: 'bad', title: 'Bad', storeID: '1', thumb: 'javascript:alert(1)' })?.thumb).toBe('');
    expect(normalizeCheapSharkDeal({ dealID: 'bad id', title: 'Bad', storeID: '1' })).toBeNull();
  });

  it('returns live deals and official Steam updates with the requested cache headers', async () => {
    const { calls } = installFetch();
    const response = await invoke({ mode: 'both' });
    const payload = response.body as {
      deals: { sourceMode: string; items: Array<Record<string, unknown>> };
      news: { sourceMode: string; items: Array<Record<string, unknown>> };
    };

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, s-maxage=900, stale-while-revalidate=3600');
    expect(payload.deals.sourceMode).toBe('live');
    expect(payload.deals.items[0]).toMatchObject({ storeName: 'Epic Games Store', salePrice: 4.99, savingsPercent: 75 });
    expect(payload.deals.items[0].dealUrl).toBe('https://www.cheapshark.com/redirect?dealID=deal-123');
    expect(payload.news.sourceMode).toBe('live');
    expect(payload.news.items).toHaveLength(24);
    expect(payload.news.items[0]).toMatchObject({
      appId: '730', gameTitle: 'Counter-Strike 2', title: 'Major Update', excerpt: 'Patch notes & new maps',
      url: 'https://steamcommunity.com/games/730/announcements/detail/1',
    });
    expect(payload.news.items.some((item) => String(item.url).includes('news.example'))).toBe(false);
    expect(calls.filter((url) => url.includes('ISteamNews/GetNewsForApp'))).toHaveLength(12);
  });

  it('fetches up to five updates for one validated Steam App ID and uses the supplied game title', async () => {
    const { calls } = installFetch();
    const response = await invoke({ mode: 'news', appid: '730', gameTitle: 'Counter-Strike 2' });
    const payload = response.body as { news: { appId: string; sourceMode: string; items: Array<{ gameTitle: string }> } };

    expect(response.statusCode).toBe(200);
    expect(payload.news).toMatchObject({ appId: '730', sourceMode: 'live' });
    expect(payload.news.items).toHaveLength(2);
    expect(payload.news.items[0].gameTitle).toBe('Counter-Strike 2');
    expect(calls.filter((url) => url.includes('ISteamNews/GetNewsForApp'))).toHaveLength(1);
    expect(calls.some((url) => url.includes('appid=730') && url.includes('count=5'))).toBe(true);
  });

  it('strips Steam BBCode and HTML and decodes entities to plain text', () => {
    expect(cleanSteamExcerpt('[h1]Patch[/h1] [url=https://example.com][b]Notes[/b][/url] &lt;p&gt;new map&lt;/p&gt; [img]x[/img]'))
      .toBe('Patch Notes new map');
  });

  it('returns price-transparent curated official picks when CheapShark fails', async () => {
    installFetch({ failDeals: true, failStores: true });
    const response = await invoke({ mode: 'deals' });
    const deals = (response.body as { deals: { sourceMode: string; items: Array<Record<string, unknown>> } }).deals;

    expect(response.statusCode).toBe(200);
    expect(deals.sourceMode).toBe('fallback');
    expect(deals.items.length).toBeGreaterThan(0);
    expect(deals.items[0]).toMatchObject({ isFallback: true, salePrice: null, normalPrice: null, storeName: 'Steam' });
    expect(deals.items[0].dealUrl).toMatch(/^https:\/\/store\.steampowered\.com\/app\//);
  });

  it('validates modes, store IDs, prices, and app IDs without fetching upstreams', async () => {
    const { fetchMock } = installFetch();
    expect((await invoke({ mode: 'invalid' })).statusCode).toBe(400);
    expect((await invoke({ mode: 'deals', storeID: 'javascript' })).statusCode).toBe(400);
    expect((await invoke({ mode: 'deals', upperPrice: '-1' })).statusCode).toBe(400);
    expect((await invoke({ mode: 'news', appid: '1e3' })).statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bounds the in-memory response cache to forty entries', async () => {
    installFetch();
    for (let index = 0; index < 41; index += 1) {
      await invoke({ mode: 'deals', title: `cache-key-${index}` });
    }
    expect(getPcPulseCacheSize()).toBe(40);
  });

  it('rejects non-GET requests', async () => {
    const { fetchMock } = installFetch();
    const response = await invoke({}, 'POST');
    expect(response.statusCode).toBe(405);
    expect(response.headers.allow).toBe('GET');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});