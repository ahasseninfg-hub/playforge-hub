import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import handler from './pc-game';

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
});