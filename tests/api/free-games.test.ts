import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/free-games';

const offer = {
  startDate: '2026-12-20T00:00:00.000Z',
  endDate: '2026-12-27T00:00:00.000Z',
  discountSetting: { discountPercentage: 100 },
};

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
      ? { promotionalOffers: [], upcomingPromotionalOffers: [{ promotionalOffers: [offer] }] }
      : { promotionalOffers: [{ promotionalOffers: [offer] }], upcomingPromotionalOffers: [] },
  };
}

function responseFor(url: string): Response {
  if (url.includes('gamerpower')) {
    return new Response(JSON.stringify([
      {
        id: 1,
        title: 'Fortnite',
        worth: '$19.99',
        image: 'https://cdn.example/fortnite.jpg',
        platforms: 'Epic Games Store',
        end_date: '2026-12-27 00:00:00',
        open_giveaway_url: 'https://www.gamerpower.com/open/fortnite',
        description: 'Claim the Fortnite giveaway.',
      },
      {
        id: 2,
        title: 'Steam Example',
        platforms: 'Steam',
        open_giveaway_url: 'https://www.gamerpower.com/open/steam-example',
      },
      {
        id: 3,
        title: 'Steam High Value',
        worth: '$99.99',
        image: 'https://cdn.example/steam-full.jpg',
        thumbnail: 'https://cdn.example/steam-thumb.jpg',
        platforms: 'Steam',
        open_giveaway_url: 'https://www.gamerpower.com/open/steam-high-value',
      },
      {
        id: 4,
        title: 'Epic Example',
        worth: '$29.99',
        platforms: 'Epic Games Store',
        open_giveaway_url: 'https://www.gamerpower.com/open/epic-example',
      },
      {
        id: 5,
        title: 'GOG Example',
        worth: '$49.99',
        platforms: 'GOG',
        open_giveaway_url: 'https://www.gamerpower.com/open/gog-example',
      },
      {
        id: 6,
        title: 'itch Example',
        worth: '$199.99',
        platforms: 'itch.io',
        open_giveaway_url: 'https://www.gamerpower.com/open/itch-example',
      },
    ]), { status: 200 });
  }
  if (url.includes('store-site-backend')) {
    return new Response(JSON.stringify({
      data: { Catalog: { searchStore: { elements: [
        epicGame('Fortnite', 'fortnite'),
        epicGame('Mystery Game #7', 'mystery-7', true),
      ] } } },
    }), { status: 200 });
  }
  return new Response(JSON.stringify([
    { id: 1, title: 'Pixel Strategy', genre: 'Strategy', publisher: 'Studio', release_date: '2020-01-01', thumbnail: 'https://cdn.example/game.jpg', game_url: 'https://www.freetogame.com/open/pixel-strategy', short_description: 'A pixel strategy game.' },
  ]), { status: 200 });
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
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => responseFor(String(input))));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('maps legal sources, removes duplicate Epic titles, and caches at the edge', async () => {
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as {
      liveGiveaways: Array<{ title: string; platforms: string[]; image: string; heroImage?: string }>;
      upcomingFreebies: Array<{ title: string; claimUrl: string; startDate: string | null; image: string; heroImage?: string }>;
      freeToPlayPc: Array<{ title: string; lowEndFriendly: boolean }>;
      sources: Record<string, { status: string }>;
    };

    expect(writer.getStatus()).toBe(200);
    expect(writer.headers['Cache-Control']).toBe('public, s-maxage=1800, stale-while-revalidate=3600');
    expect(body.liveGiveaways.map((game) => game.title)).toEqual([
      'Steam High Value',
      'Steam Example',
      'Epic Example',
      'Fortnite',
      'GOG Example',
      'itch Example',
    ]);
    expect(body.liveGiveaways[0].platforms).toContain('Steam');
    expect(body.liveGiveaways[0]).toMatchObject({
      image: 'https://cdn.example/steam-thumb.jpg',
      heroImage: 'https://cdn.example/steam-full.jpg',
    });
    expect(body.upcomingFreebies[0]).toMatchObject({
      title: 'Mystery Game',
      claimUrl: 'https://store.epicgames.com/free-games',
      startDate: offer.startDate,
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

  it('returns usable partial results when one upstream fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      return url.includes('gamerpower')
        ? new Response('unavailable', { status: 503 })
        : responseFor(url);
    }));
    const writer = responseWriter();
    await handler({ method: 'GET' }, writer.response);
    const body = writer.getBody() as { sources: { gamerpower: { status: string } }; freeToPlayPc: unknown[] };

    expect(writer.getStatus()).toBe(200);
    expect(body.sources.gamerpower.status).toBe('error');
    expect(body.freeToPlayPc).toHaveLength(1);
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