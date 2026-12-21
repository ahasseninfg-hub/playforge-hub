import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/pc-game';

function responseWriter() {
  const headers: Record<string, string> = {};
  let status = 200;
  let body: unknown;
  const response = {
    setHeader(name: string, value: string) { headers[name] = value; return this; },
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; },
  };
  return { response, headers, getStatus: () => status, getBody: () => body };
}

describe('/api/pc-game', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 123,
      title: 'Sample PC Game',
      description: 'Description',
      genre: 'Strategy',
      publisher: 'Publisher',
      developer: 'Developer',
      release_date: '2021-01-01',
      thumbnail: 'https://cdn.example/cover.jpg',
      game_url: 'https://www.freetogame.com/open/sample',
      minimum_system_requirements: { os: 'Windows 10', processor: 'Core i5', memory: '8 GB RAM', graphics: 'GTX 1050', storage: '10 GB' },
      screenshots: [{ image: 'https://cdn.example/shot.jpg' }],
    }), { status: 200 })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('maps detail fields and sets shared CDN caching', async () => {
    const writer = responseWriter();
    await handler({ method: 'GET', query: { id: '123' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.headers['Cache-Control']).toBe('public, s-maxage=21600, stale-while-revalidate=86400');
    expect(writer.getBody()).toMatchObject({
      id: '123',
      title: 'Sample PC Game',
      minimumRequirements: { os: 'Windows 10', cpu: 'Core i5', ram: '8 GB RAM', gpu: 'GTX 1050' },
      screenshots: ['https://cdn.example/shot.jpg'],
    });
  });

  it('rejects non-numeric and repeated ids without contacting the source', async () => {
    const fetchMock = vi.mocked(fetch);
    for (const id of ['ftg-123', '1e3', ['123', '456']]) {
      const writer = responseWriter();
      await handler({ method: 'GET', query: { id } }, writer.response);
      expect(writer.getStatus()).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a clean error for invalid upstream JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>bad</html>', { status: 200 })));
    const writer = responseWriter();
    await handler({ method: 'GET', query: { id: '123' } }, writer.response);
    expect(writer.getStatus()).toBe(502);
    expect(writer.getBody()).toEqual({ error: 'PC_GAME_UNAVAILABLE' });
  });

  it('resolves exact Steam results, verified redirects, and curated links in priority order', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/game?id=')) {
        return new Response(JSON.stringify({
          id: 123,
          title: 'Overwatch® 2',
          description: 'Description',
          genre: 'Shooter',
          publisher: 'Blizzard',
          developer: 'Blizzard',
          release_date: '2022-10-04',
          thumbnail: 'https://cdn.example/cover.jpg',
          game_url: 'https://www.freetogame.com/open/overwatch-2',
          minimum_system_requirements: {},
          screenshots: [],
        }), { status: 200 });
      }
      if (url.includes('/api/storesearch/')) {
        return new Response(JSON.stringify({ items: [{ id: 2357570, name: 'Overwatch 2' }] }), { status: 200 });
      }
      if (url.includes('/open/overwatch-2')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://store.steampowered.com/app/2357570/?utm_source=FreeToGame' },
        });
      }
      if (url.includes('/app/2357570/')) return new Response('Steam game page', { status: 200 });
      throw new Error('Unexpected upstream URL');
    }));

    const writer = responseWriter();
    await handler({ method: 'GET', query: { id: '123' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({
      store_links: [
        { platform: 'steam', url: 'https://store.steampowered.com/app/2357570/' },
        { platform: 'battlenet', domain: 'us.shop.battle.net' },
        { platform: 'official', domain: 'overwatch.blizzard.com' },
      ],
    });
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url)).some((url) => url.includes('/app/2357570/'))).toBe(true);
  });

  it('keeps game data and curated storefronts when independent link lookups fail', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/game?id=')) {
        return new Response(JSON.stringify({
          id: 123,
          title: 'Overwatch 2',
          description: 'Description',
          genre: 'Shooter',
          publisher: 'Blizzard',
          developer: 'Blizzard',
          release_date: '2022-10-04',
          thumbnail: 'https://cdn.example/cover.jpg',
          game_url: 'https://www.freetogame.com/open/overwatch-2',
          minimum_system_requirements: {},
          screenshots: [],
        }), { status: 200 });
      }
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new Error('upstream unavailable');
    });
    vi.stubGlobal('fetch', fetchMock);

    const writer = responseWriter();
    await handler({ method: 'GET', query: { id: '123' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({
      title: 'Overwatch 2',
      store_links: [
        { platform: 'battlenet', domain: 'us.shop.battle.net' },
        { platform: 'official', domain: 'overwatch.blizzard.com' },
      ],
    });
  });

  it('does not follow unsafe FreeToGame redirects', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/game?id=')) {
        return new Response(JSON.stringify({
          id: 123,
          title: 'Unlisted Sample',
          description: '',
          genre: '',
          publisher: '',
          developer: '',
          release_date: '',
          thumbnail: '',
          game_url: 'https://www.freetogame.com/open/sample',
          minimum_system_requirements: {},
          screenshots: [],
        }), { status: 200 });
      }
      if (url.includes('/api/storesearch/')) return new Response(JSON.stringify({ items: [] }), { status: 200 });
      return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const writer = responseWriter();
    await handler({ method: 'GET', query: { id: '123' } }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(fetchMock.mock.calls.map(([url]) => String(url)).some((url) => url.includes('127.0.0.1'))).toBe(false);
    expect(writer.getBody()).toMatchObject({ store_links: [] });
  });
});