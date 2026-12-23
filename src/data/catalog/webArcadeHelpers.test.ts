import { describe, expect, it } from 'vitest';
import { hydrateWebArcadeEntries, type CompactWebEntry } from './webArcadeHelpers';

describe('hydrateWebArcadeEntries optional details', () => {
  it('does not invent controls, difficulty, or playtime when catalog metadata is absent', () => {
    const entry: CompactWebEntry = {
      slug: 'plain-game',
      title_en: 'Plain Game',
      title_ar: 'لعبة عادية',
      summary_en: 'A browser game.',
      summary_ar: 'لعبة متصفح.',
      external_url: 'https://games.example.com/plain',
      genre: 'Arcade',
      tags: [],
      embeddable: false,
    };

    const [game] = hydrateWebArcadeEntries([entry]);

    expect(game.controls_json).toEqual([]);
    expect(game.difficulty).toBeUndefined();
    expect(game.playtime_label).toBeUndefined();
  });
});