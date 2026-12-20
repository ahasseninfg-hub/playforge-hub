import { describe, expect, it } from 'vitest';
import { serializeRemixAttribution } from './remixAttribution';

describe('serializeRemixAttribution', () => {
  const source = { slug: 'original-game', title: 'Original Game', author: 'Creator' };

  it('serializes the original slug, title, and author for a new remix', () => {
    expect(serializeRemixAttribution(source, 'new-remix')).toEqual({
      remixed_from_slug: 'original-game',
      remixed_from_title: 'Original Game',
      remixed_from_author: 'Creator',
    });
  });

  it('omits attribution for missing, invalid, or self-referencing sources', () => {
    expect(serializeRemixAttribution(null, 'new-remix')).toBeNull();
    expect(serializeRemixAttribution(source, 'ORIGINAL-GAME')).toBeNull();
    expect(serializeRemixAttribution({ ...source, slug: '../other' }, 'new-remix')).toBeNull();
  });
});