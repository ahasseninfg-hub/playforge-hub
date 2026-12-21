import { describe, expect, it } from 'vitest';
import { filterLocalTwoPlayerGames, isLocalTwoPlayerGame } from './localMultiplayer';

describe('isLocalTwoPlayerGame', () => {
  it('recognizes generated community games with local_2p mode', () => {
    expect(isLocalTwoPlayerGame({ player_mode: 'local_2p', tags: [] })).toBe(true);
  });

  it('recognizes curated arcade games through their explicit local multiplayer tags', () => {
    expect(isLocalTwoPlayerGame({ tags: ['sports', '2-player'] })).toBe(true);
    expect(isLocalTwoPlayerGame({ tags: ['split-screen'] })).toBe(true);
    expect(isLocalTwoPlayerGame({ tags: ['single-player'] })).toBe(false);
    expect(isLocalTwoPlayerGame({ tags: [] })).toBe(false);
  });

  it('filters both locally generated Community games and explicitly tagged Web Arcade games', () => {
    const communityGame = { id: 'community', player_mode: 'local_2p', tags: ['neon'] };
    const curatedWebGame = { id: 'web-arcade', tags: ['physics', '2-player'] };
    const soloGame = { id: 'solo', player_mode: 'single', tags: ['single-player'] };
    expect(filterLocalTwoPlayerGames([communityGame, curatedWebGame, soloGame])).toEqual([communityGame, curatedWebGame]);
  });
});