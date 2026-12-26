import { describe, expect, it } from 'vitest';
import { collectSitemapPaths, renderSitemapXml } from './sitemap';

describe('dynamic sitemap paths', () => {
  it('merges custom visible games and omits hidden static overrides', () => {
    const paths = collectSitemapPaths({
      webArcade: ['visible-web', 'hidden-web'],
      pcOfficial: ['seed-pc-game'],
      mobileOfficial: ['seed-mobile-game'],
      visibleManagedGames: [
        { catalog: 'web_arcade', slug: 'custom-game' },
        { catalog: 'pc_official', slug: 'managed-pc-game' },
        { catalog: 'mobile_official', slug: 'managed-mobile-game' },
      ],
      hiddenManagedGames: [
        { catalog: 'web_arcade', slug: 'hidden-web' },
      ],
    });

    expect(paths).toContain('/');
    expect(paths).toContain('/free-games');
    expect(paths).toContain('/mobile-games');
    expect(paths).not.toContain('/ai-radar');
    expect(paths).not.toContain('/ai-news');
    expect(paths).not.toContain('/ai-offers');
    expect(paths).not.toContain('/github-student-pack');
    expect(paths).toContain('/developer-games');
    expect(paths).toContain('/submit-game');
    expect(paths).not.toContain('/studio');
    expect(paths).not.toContain('/community');
    expect(paths).toContain('/daily-trivia');
    expect(paths).not.toContain('/weekly-jam');
    expect(paths).not.toContain('/daily-guess');
    expect(paths).not.toContain('/play/forge-prism');
    expect(paths).not.toContain('/play/hexa-forge');
    expect(paths).not.toContain('/play/neon-cipher');
    expect(paths).not.toContain('/play/orbit-stack');
    expect(paths).not.toContain('/play/circuit-pulse');
    expect(paths).toContain('/game/visible-web');
    expect(paths).toContain('/game/custom-game');
    expect(paths).toContain('/pc-game/seed-pc-game');
    expect(paths).toContain('/pc-games');
    expect(paths).toContain('/mobile-games/seed-mobile-game');
    expect(paths).toContain('/pc-game/managed-pc-game');
    expect(paths).toContain('/mobile-games/managed-mobile-game');
    expect(paths).not.toContain('/game/hidden-web');
  });

  it('escapes XML values and emits canonical absolute URLs', () => {
    const xml = renderSitemapXml(['/game/a&b'], 'https://www.playforgehub.me');
    expect(xml).toContain('<loc>https://www.playforgehub.me/game/a&amp;b</loc>');
  });
});
