import { describe, expect, it } from 'vitest';
import { getCanonicalUrl, getDefaultSeoMetadata } from './seo';

describe('canonical URLs', () => {
  it('uses the canonical homepage URL', () => {
    expect(getCanonicalUrl('/')).toBe('https://www.playforgehub.me/');
  });

  it('uses a route-specific canonical URL without query or fragment', () => {
    expect(getCanonicalUrl('/game/krunker-io?source=share#details')).toBe(
      'https://www.playforgehub.me/game/krunker-io'
    );
  });

  it('provides default title and description in the active language', () => {
    const english = getDefaultSeoMetadata('en');
    const arabic = getDefaultSeoMetadata('ar');

    expect(english.title).toContain('Free Browser Games');
    expect(english.description).toContain('Play free browser games');
    expect(arabic.title).toContain('ألعاب متصفح مجانية');
    expect(arabic.description).toContain('العب ألعاب المتصفح المجانية');
  });
});
