import { describe, expect, it } from 'vitest';
import { buildProceduralCover, generateTitleCover } from './coverPresets';
import { isMissingGameCover } from './gameCover';

describe('isMissingGameCover', () => {
  it('detects absent and placeholder cover values', () => {
    const covers = [
      null,
      undefined,
      '',
      '  \t',
      '/images/placeholder-cover.webp',
      '/assets/no-image.svg',
    ];
    for (const cover of covers) {
      expect(isMissingGameCover(cover)).toBe(true);
    }
  });

  it('keeps real URLs and generated artwork covers', () => {
    expect(isMissingGameCover('https://cdn.example.com/games/cover.webp')).toBe(false);
    expect(isMissingGameCover('data:image/svg+xml;utf8,%3Csvg%3Eartwork%3C/svg%3E')).toBe(false);
    expect(
      isMissingGameCover(
        buildProceduralCover('Custom Artwork', 'GAME COVER', {
          bg1: '#000000',
          bg2: '#111111',
          accent1: '#222222',
          accent2: '#333333',
          motif: 'grid',
        })
      )
    ).toBe(false);
  });

  it('detects the generated fallback cover used for missing external artwork', () => {
    expect(isMissingGameCover(generateTitleCover('Game title', 'Arcade'))).toBe(true);
  });
});
