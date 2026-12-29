import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearFreeGamesCache } from './freeGamesService';
import { getFreeToGamePcDetails } from './pcGameService';

const catalogResponse = {
  updatedAt: '2026-12-20T00:00:00.000Z',
  liveGiveaways: [],
  upcomingFreebies: [],
  freeToPlayPc: [{
    id: '540',
    title: 'Overwatch 2',
    genre: 'Shooter',
    publisher: 'Blizzard Entertainment',
    releaseDate: '2022-10-04',
    image: 'https://cdn.example/overwatch.jpg',
    gameUrl: 'https://www.freetogame.com/open/overwatch-2',
    description: 'A team-based shooter.',
    lowEndFriendly: false,
  }],
  sources: {
    gamerpower: { status: 'ok' },
    epic: { status: 'ok' },
    freetogame: { status: 'ok' },
  },
};

describe('pcGameService', () => {
  afterEach(() => {
    clearFreeGamesCache();
    vi.unstubAllGlobals();
  });

  it.each([
    ['non-OK API response', async () => new Response(JSON.stringify({ error: 'PC_GAME_UNAVAILABLE' }), { status: 502 })],
    ['network failure', async () => { throw new Error('API unavailable'); }],
  ])('falls back to the FreeToGame catalog after an API %s', async (_label, apiResponse) => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith('/api/pc-game')) return apiResponse();
      return new Response(JSON.stringify(catalogResponse), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    }));

    const game = await getFreeToGamePcDetails('540');

    expect(game).toMatchObject({
      id: '540',
      title: 'Overwatch 2',
      description: 'A team-based shooter.',
      image: 'https://cdn.example/overwatch.jpg',
      minimumRequirements: {},
    });
    expect(game.storeLinks.map(({ platform }) => platform)).toEqual(['battlenet', 'official']);
  });
});