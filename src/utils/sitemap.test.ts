import { describe, expect, it } from 'vitest';
import { collectSitemapPaths, renderSitemapXml } from './sitemap';

describe('dynamic sitemap paths', () => {
  it('merges custom visible games and omits hidden static overrides', () => {
    const paths = collectSitemapPaths({
      webArcade: ['visible-web', 'hidden-web'],
      community: ['community-seed'],
      visibleManagedGames: [{ catalog: 'web_arcade', slug: 'custom-game' }],
      hiddenManagedGames: [
        { catalog: 'web_arcade', slug: 'hidden-web' },
      ],
    });

    expect(paths).toContain('/');
    expect(paths).toContain('/free-games');
    expect(paths).toContain('/game/visible-web');
    expect(paths).toContain('/game/custom-game');
    expect(paths).toContain('/play/community-seed');
    expect(paths).not.toContain('/game/hidden-web');
  });

  it('escapes XML values and emits canonical absolute URLs', () => {
    const xml = renderSitemapXml(['/game/a&b'], 'https://www.playforgehub.me');
    expect(xml).toContain('<loc>https://www.playforgehub.me/game/a&amp;b</loc>');
  });
});
