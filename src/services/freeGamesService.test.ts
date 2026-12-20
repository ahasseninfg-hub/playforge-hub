import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearFreeGamesCache, getFreeGamesData } from './freeGamesService';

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

describe('freeGamesService', () => {
  beforeEach(() => {
    clearFreeGamesCache();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent requests and caches data for ten minutes', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(sampleData), { status: 200 }))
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
      Promise.resolve(new Response(JSON.stringify(sampleData), { status: 200 }))
    );
    vi.stubGlobal('fetch', fetchMock);

    await getFreeGamesData();
    await getFreeGamesData(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ...sampleData,
      liveGiveaways: [
        { image: 'https://images.example/one.jpg' },
        { image: 'https://images.example/two.jpg' },
        { image: 'https://images.example/three.jpg' },
        { image: 'https://images.example/four.jpg' },
      ],
    }), { status: 200 })));

    await getFreeGamesData();

    expect(preloaded.map(({ src }) => src)).toEqual([
      'https://images.example/one.jpg',
      'https://images.example/two.jpg',
      'https://images.example/three.jpg',
    ]);
    expect(preloaded[0]).toMatchObject({ decoding: 'async', fetchPriority: 'low', referrerPolicy: 'no-referrer' });
  });
});