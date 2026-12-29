import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
type FreeGamesHandler = typeof import('../../api/free-games').default;
let handler: FreeGamesHandler;

const offer = () => ({
  startDate: new Date(Date.now() - 86400_000).toISOString(),
  endDate: new Date(Date.now() + 7 * 86400_000).toISOString(),
  discountSetting: { discountPercentage: 100 },
});

function epicGame(title: string, slug: string, upcoming = false) {
  return {
    id: slug,
    title,
    description: `${title} description`,
    productSlug: slug,
    keyImages: [
      { type: 'Thumbnail', url: `https://cdn.example/${slug}-thumb.jpg` },
      { type: 'OfferImageWide', url: `https://cdn.example/${slug}-wide.jpg` },
    ],
    price: { totalPrice: { discountPrice: 0, originalPrice: 1999, currencyCode: 'USD' } },
    promotions: upcoming
      ? { promotionalOffers: [], upcomingPromotionalOffers: [{ promotionalOffers: [{ ...offer(), startDate: new Date(Date.now() + 86400_000).toISOString() }] }] }
      : { promotionalOffers: [{ promotionalOffers: [offer()] }], upcomingPromotionalOffers: [] },
  };
}

function responseFor(url: string): Response {
  if (url.includes('gamerpower')) {
    return jsonResponse([
      {
        id: 1,
        title: 'Fortnite',
        worth: '$19.99',
        image: 'https://cdn.example/fortnite.jpg',
        platforms: 'Epic Games Store',
        published_date: new Date(Date.now() - 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/fortnite',
        description: 'Claim the Fortnite giveaway.',
      },
      {
        id: 2,
        title: 'Steam Example',
        platforms: 'Steam',
        published_date: new Date(Date.now() - 3 * 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/steam-example',
      },
      {
        id: 3,
        title: 'Steam High Value',
        worth: '$99.99',
        image: 'https://cdn.example/steam-full.jpg',
        thumbnail: 'https://cdn.example/steam-thumb.jpg',
        platforms: 'Steam',
        published_date: new Date(Date.now() - 2 * 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/steam-high-value',
      },
      {
        id: 4,
        title: 'Epic Example',
        worth: '$29.99',
        platforms: 'Epic Games Store',
        published_date: new Date(Date.now() - 4 * 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/epic-example',
      },
      {
        id: 5,
        title: 'GOG Example',
        worth: '$49.99',
        platforms: 'GOG',
        published_date: new Date(Date.now() - 5 * 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/gog-example',
      },
      {
        id: 6,
        title: 'itch Example',
        worth: '$199.99',
        platforms: 'itch.io',
        published_date: new Date(Date.now() - 6 * 86400_000).toISOString(),
        end_date: new Date(Date.now() + 7 * 86400_000).toISOString(),
        open_giveaway_url: 'https://www.gamerpower.com/open/itch-example',
      },
    ]);
  }
  if (url.includes('store-site-backend')) {
    return jsonResponse({
      data: { Catalog: { searchStore: { elements: [
        epicGame('Fortnite', 'fortnite'),
        epicGame('Mystery Game #7', 'mystery-7', true),
      ] } } },
    });
  }
  return jsonResponse([
    { id: 1, title: 'Pixel Strategy', genre: 'Strategy', publisher: 'Studio', release_date: '2020-01-01', thumbnail: 'https://cdn.example/game.jpg', game_url: 'https://www.freetogame.com/open/pixel-strategy', short_description: 'A pixel strategy game.' },
  ]);
}

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

function responseWriter() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown;
  const response = {
    setHeader(name: string, value: string) { headers[name] = value; return this; },
    status(code: number) { statusCode = code; return this; },
    json(payload: unknown) { body = payload; },
  };
  return { headers, response, getStatus: () => statusCode, getBody: () => body };
}

describe('/api/free-games', () => {
  beforeEach(async () => {
    vi.resetModules();
    handler = (await import('../../api/free-games')).default;
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => responseFor(String(input))));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('handles a missing request or response without throwing', async () => {
    const writer = responseWriter();
    await expect(handler(undefined, writer.response)).resolves.toBeUndefined();
    expect(writer.getStatus()).toBe(400);
    expect(writer.getBody()).toEqual({ error: 'Bad Request' });
    await expect(handler({ method: 'GET' }, undefined)).resolves.toBeUndefined();
    await expect(handler({ method: 'GET' }, {} as never)).resolves.toBeUndefined();
  });

  it('ignores unexpected query parameters and serves the normal JSON response', async () => {
    const writer = responseWriter();
    const request = { method: 'GET', query: { unexpected: ['value'] } };
    await handler(request, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect((writer.getBody() as { liveGiveaways: unknown[] }).liveGiveaways.length).toBeGreaterThan(0);
  });

  it('maps legal sources, removes duplicate Epic titles, and caches at the edge', async () => {
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as {
      liveGiveaways: Array<{ title: string; store: string | null; platforms: string[]; image: string; heroImage?: string }>;
      upcomingFreebies: Array<{ title: string; claimUrl: string; startDate: string | null; image: string; heroImage?: string }>;
      freeToPlayPc: Array<{ title: string; lowEndFriendly: boolean }>;
      sources: Record<string, { status: string }>;
    };

    expect(writer.getStatus()).toBe(200);
    expect(writer.headers['Cache-Control']).toBe('public, s-maxage=600, stale-while-revalidate=300');
    expect(body.liveGiveaways.map((game) => game.title)).toEqual([
      'Fortnite',
      'Steam High Value',
      'Steam Example',
      'Epic Example',
      'GOG Example',
      'itch Example',
    ]);
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain('sort-by=date');
    expect(vi.mocked(fetch).mock.calls.every(([, options]) => options?.signal instanceof AbortSignal)).toBe(true);
    const steamHighValue = body.liveGiveaways.find((game) => game.title === 'Steam High Value');
    expect(steamHighValue?.store).toBe('Steam');
    expect(steamHighValue?.platforms).toContain('PC');
    expect(steamHighValue).toMatchObject({
      image: 'https://cdn.example/steam-thumb.jpg',
      heroImage: 'https://cdn.example/steam-full.jpg',
    });
    expect(body.upcomingFreebies[0]).toMatchObject({
      title: 'Mystery Game',
      claimUrl: 'https://store.epicgames.com/free-games',
      startDate: expect.any(String),
      image: 'https://cdn.example/mystery-7-thumb.jpg',
      heroImage: 'https://cdn.example/mystery-7-wide.jpg',
    });
    expect(body.freeToPlayPc[0]).toMatchObject({ title: 'Pixel Strategy', lowEndFriendly: true });
    expect(body.sources).toEqual({
      gamerpower: { status: 'ok' },
      epic: { status: 'ok' },
      freetogame: { status: 'ok' },
    });
  });

  it('merges suffix-decorated GamerPower duplicates with direct Epic data instead of rendering two cards', async () => {
    const exactEpicEnd = '2027-01-02T18:11:00.000Z';
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('gamerpower')) {
        return jsonResponse([{
          id: 45,
          title: 'The Survivalists (Epic Games) Giveaway',
          worth: '$24.99',
          platforms: 'Epic Games Store, Mobile',
          end_date: '2027-01-02T00:00:00.000Z',
          open_giveaway_url: 'https://www.gamerpower.com/open/the-survivalists',
          description: 'Explore a rich survival adventure with friends.',
        }]);
      }
      if (url.includes('store-site-backend')) {
        const game = epicGame('The Survivalists', 'the-survivalists');
        game.description = 'The Survivalists';
        const promotions = game.promotions as { promotionalOffers: Array<{ promotionalOffers: Array<Record<string, unknown>> }> };
        promotions.promotionalOffers[0].promotionalOffers[0].endDate = exactEpicEnd;
        return jsonResponse({ data: { Catalog: { searchStore: { elements: [game] } } } });
      }
      return jsonResponse([]);
    }));

    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as { liveGiveaways: Array<Record<string, unknown>> };
    const survivalists = body.liveGiveaways.filter((game) => String(game.title).includes('Survivalists'));

    expect(survivalists).toHaveLength(1);
    expect(survivalists[0]).toMatchObject({
      title: 'The Survivalists',
      store: 'Epic Games',
      platforms: ['Mobile', 'PC'],
      claimUrl: 'https://store.epicgames.com/p/the-survivalists',
      endDate: exactEpicEnd,
      originalPrice: '$24.99',
      description: 'Explore a rich survival adventure with friends.',
    });
  });

  it('returns usable partial results when one upstream fails', async () => {
    const first = responseWriter();
    await handler({ method: 'GET' }, first.response);
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      return url.includes('gamerpower')
        ? new Response('unavailable', { status: 503 })
        : responseFor(url);
    }));
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as { sources: { gamerpower: { status: string } }; freeToPlayPc: unknown[]; liveGiveaways: Array<{ title: string }> };

    expect(writer.getStatus()).toBe(200);
    expect(body.sources.gamerpower.status).toBe('error');
    expect(body.freeToPlayPc).toHaveLength(1);
    expect(body.liveGiveaways.length).toBeGreaterThan(0);
  });

  it('rejects a non-JSON upstream response while allowing the other live sources through', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('gamerpower')) {
        return new Response('[]', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      return responseFor(url);
    }));

    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as { sources: { gamerpower: { status: string } }; freeToPlayPc: unknown[] };

    expect(writer.getStatus()).toBe(200);
    expect(body.sources.gamerpower.status).toBe('error');
    expect(body.freeToPlayPc).toHaveLength(1);
  });

  it('aborts slow source requests independently and returns a bounded unavailable response', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_input: string | URL | Request, options?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('Request timed out', 'AbortError')), { once: true });
    })));
    const writer = responseWriter();
    const request = handler({ method: 'GET' }, writer.response);

    await vi.advanceTimersByTimeAsync(8000);
    await request;

    expect(writer.getStatus()).toBe(503);
    expect((writer.getBody() as { error: string }).error).toContain('temporarily unavailable');
  });

  it('filters expired offers and sorts current offers by published date', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('gamerpower')) {
        return jsonResponse([
          { id: 20, title: 'Expired offer', platforms: 'Steam', end_date: new Date(Date.now() - 1000).toISOString(), open_giveaway_url: 'https://www.gamerpower.com/open/expired' },
          { id: 21, title: 'Older offer', platforms: 'Steam', published_date: new Date(Date.now() - 86400_000).toISOString(), end_date: new Date(Date.now() + 86400_000).toISOString(), open_giveaway_url: 'https://www.gamerpower.com/open/older' },
          { id: 22, title: 'Newest offer', platforms: 'Steam', published_date: new Date(Date.now() - 1000).toISOString(), end_date: new Date(Date.now() + 86400_000).toISOString(), open_giveaway_url: 'https://www.gamerpower.com/open/newest' },
        ]);
      }
      if (url.includes('epicgames')) {
        return jsonResponse({ data: { Catalog: { searchStore: { elements: [] } } } });
      }
      return jsonResponse([]);
    }));
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as { liveGiveaways: Array<{ title: string }> };

    expect(body.liveGiveaways.map(({ title }) => title).slice(0, 2)).toEqual(['Newest offer', 'Older offer']);
    expect(body.liveGiveaways.some(({ title }) => title === 'Expired offer')).toBe(false);
  });

  it('serves the last known list as stale data when all upstreams fail', async () => {
    const first = responseWriter();
    await handler({ method: 'GET' }, first.response);
    const original = first.getBody() as { liveGiveaways: unknown[]; updatedAt: string };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 })));
    const stale = responseWriter();

    await handler({ method: 'GET' }, stale.response);

    expect(stale.getStatus()).toBe(200);
    expect(stale.getBody()).toMatchObject({ liveGiveaways: original.liveGiveaways, updatedAt: original.updatedAt, stale: true });
  });

  it('rejects non-GET requests without contacting upstreams', async () => {
    const fetchMock = vi.mocked(fetch);
    const writer = responseWriter();
    await handler({ method: 'POST' }, writer.response);

    expect(writer.getStatus()).toBe(405);
    expect(writer.headers.Allow).toBe('GET');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});