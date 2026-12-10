import { describe, expect, it } from 'vitest';
import { getCanonicalUrl } from './seo';

describe('canonical URLs', () => {
  it('uses the canonical homepage URL', () => {
    expect(getCanonicalUrl('/')).toBe('https://www.playforgehub.me/');
  });

  it('uses a route-specific canonical URL without query or fragment', () => {
    expect(getCanonicalUrl('/game/krunker-io?source=share#details')).toBe(
      'https://www.playforgehub.me/game/krunker-io'
    );
  });
});
