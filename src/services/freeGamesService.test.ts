import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearFreeGamesCache, getCachedFreeGamesData, getFreeGamesData, FREE_GAMES_CACHE_TTL_MS, FREE_GAMES_REQUEST_TIMEOUT_MS } from './freeGamesService';

const sampleData = {
  updatedAt: '2026-12-20T00:00:00.000Z',
  liveGiveaways: [],
  upcomingFreebies: [],
  freeToPlayPc: [],
  sources: {
    gamerpower: { status: 'ok' as const },
    epic: { status: 'ok' as const },
    freetogame: { status: 'ok' as const },
  },
};
const persistedStorage = new Map<string, string>();
const jsonResponse = (value: unknown) => new Response(JSON.stringify(value), {
  status: 200,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
});
const makeOffer = (id: string, image: string) => ({
  id,
  title: id,
  rawTitle: id,
  image,
  heroImage: image,
  store: 'Steam' as const,
  platforms: ['PC' as const],
  worth: null,
  originalPrice: null,
  endDate: null,
  claimUrl: 'https://store.example/game',
  description: 'A sample game offer.',
  source: 'gamerpower' as const,
});

describe('freeGamesService', () => {
  beforeEach(() => {
    persistedStorage.clear();
    clearFreeGamesCache();
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => persistedStorage.get(key) ?? null,
        setItem: (key: string, value: string) => persistedStorage.set(key, value),
        removeItem: (key: string) => persistedStorage.delete(key),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent requests and caches data for ten minutes', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(jsonResponse(sampleData))
    );
    vi.stubGlobal('fetch', fetchMock);

    const [first, concurrent] = await Promise.all([getFreeGamesData(), getFreeGamesData()]);
    expect(first).toEqual(sampleData);
    expect(concurrent).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await getFreeGamesData();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    await getFreeGamesData();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('can bypass the fresh cache for a retry', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(jsonResponse(sampleData))
    );
    vi.stubGlobal('fetch', fetchMock);

    await getFreeGamesData();
    await getFreeGamesData(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('persists a validated cache so a stale copy is available immediately on a new page visit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(sampleData)));
    await getFreeGamesData();
    clearFreeGamesCache();

    window.localStorage.setItem('playforge.free-games.cache.v3', JSON.stringify({ cachedAt: Date.now() - FREE_GAMES_CACHE_TTL_MS - 1, data: sampleData }));

    expect(getCachedFreeGamesData()).toMatchObject({ ...sampleData, stale: true });
  });

  it('returns the last valid cached data when a refresh fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(sampleData))
      .mockRejectedValueOnce(new Error('temporary network failure'));
    vi.stubGlobal('fetch', fetchMock);
    await getFreeGamesData();
    vi.advanceTimersByTime(FREE_GAMES_CACHE_TTL_MS + 1);

    await expect(getFreeGamesData()).resolves.toMatchObject({ ...sampleData, stale: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('discards a persisted cache containing a malformed upstream item and refetches', async () => {
    window.localStorage.setItem('playforge.free-games.cache.v3', JSON.stringify({
      cachedAt: Date.now(),
      data: { ...sampleData, liveGiveaways: [null] },
    }));
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sampleData));
    vi.stubGlobal('fetch', fetchMock);

    expect(getCachedFreeGamesData()).toBeNull();
    expect(window.localStorage.getItem('playforge.free-games.cache.v3')).toBeNull();
    await expect(getFreeGamesData()).resolves.toEqual(sampleData);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('discards pre-v3 persisted caches and does not expose their stale payloads', () => {
    window.localStorage.setItem('playforge.free-games.cache.v2', JSON.stringify({ cachedAt: Date.now(), data: sampleData }));

    expect(getCachedFreeGamesData()).toBeNull();
    expect(window.localStorage.getItem('playforge.free-games.cache.v2')).toBeNull();
  });

  it('aborts an API request after the timeout and exits cleanly', async () => {
    let requestSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, options?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      requestSignal = options?.signal as AbortSignal;
      requestSignal.addEventListener('abort', () => reject(new DOMException('Timed out', 'AbortError')), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);
    const request = getFreeGamesData().then(() => null, (error: unknown) => error);

    await vi.advanceTimersByTimeAsync(FREE_GAMES_REQUEST_TIMEOUT_MS);
    expect(await request).toMatchObject({ name: 'AbortError' });
    expect(requestSignal?.aborted).toBe(true);
  });

  it('preloads the first three live giveaway thumbnails with low priority', async () => {
    const preloaded: Array<{ src: string; decoding: string; fetchPriority: string; referrerPolicy: string }> = [];
    class MockImage {
      decoding = 'sync';
      fetchPriority = 'auto';
      referrerPolicy = '';

      set src(value: string) {
        preloaded.push({ src: value, decoding: this.decoding, fetchPriority: this.fetchPriority, referrerPolicy: this.referrerPolicy });
      }
    }
    vi.stubGlobal('Image', MockImage);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      ...sampleData,
      liveGiveaways: [
        makeOffer('One', 'https://images.example/one.jpg'),
        makeOffer('Two', 'https://images.example/two.jpg'),
        makeOffer('Three', 'https://images.example/three.jpg'),
        makeOffer('Four', 'https://images.example/four.jpg'),
      ],
    })));

    await getFreeGamesData();

    expect(preloaded.map(({ src }) => src)).toEqual([
      'https://images.example/one.jpg',
      'https://images.example/two.jpg',
      'https://images.example/three.jpg',
    ]);
    expect(preloaded[0]).toMatchObject({ decoding: 'async', fetchPriority: 'low', referrerPolicy: 'no-referrer' });
  });
});