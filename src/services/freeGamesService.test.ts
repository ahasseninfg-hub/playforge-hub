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
});