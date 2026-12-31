import { describe, expect, it } from 'vitest';
import { DEFAULT_SEO_IMAGE, DEFAULT_SEO_TITLE, getCanonicalUrl, getDefaultSeoMetadata } from './seo';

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

    expect(english.title).toBe('PlayForge Hub — Indie Developer Games, Web Arcade & Official Games');
    expect(english.description).toBe(
      'Discover indie developer games, play instant web arcade titles, browse free official games & mobile picks, or submit your own game on PlayForge Hub.'
    );
    expect(arabic.title).toContain('ألعاب المطورين');
    expect(arabic.description).toContain('المجانيات الرسمية وألعاب الهاتف');
    expect(arabic.title).not.toMatch(/خزينة الحاسوب|vault/i);
    expect(arabic.description).not.toMatch(/خزينة الحاسوب|vault/i);
  });

  it('uses the cache-busted social image as the shared default fallback', () => {
    expect(DEFAULT_SEO_IMAGE).toBe('https://www.playforgehub.me/og-playforge.png?v=2');
  });

  it('does not expose retired Radar metadata through the default SEO helper', () => {
    expect(getDefaultSeoMetadata('en', '/ai-radar').title).toBe(DEFAULT_SEO_TITLE);
    expect(getDefaultSeoMetadata('en', '/github-student-pack').description).not.toMatch(/student pack|AI Radar/i);
  });

  it('uses focused Free Games metadata for the canonical route, old tabs, and aliases', () => {
    const canonical = getDefaultSeoMetadata('en', '/free-games');
    expect(getDefaultSeoMetadata('en', '/free-games?tab=deals')).toEqual(canonical);
    expect(getDefaultSeoMetadata('en', '/free-games?tab=steam')).toEqual(canonical);
    expect(getDefaultSeoMetadata('en', '/free-games?tab=updates')).toEqual(canonical);
    expect(getDefaultSeoMetadata('en', '/pc-deals')).toEqual(canonical);
    expect(getDefaultSeoMetadata('en', '/steam-updates')).toEqual(canonical);
    expect(getDefaultSeoMetadata('ar', '/free-games?tab=updates').title).toBe('ألعاب مجانية — PlayForge Hub');
  });

  it('uses localized Mobile Games metadata for the hub and game detail routes', () => {
    expect(getDefaultSeoMetadata('en', '/mobile-games').title).toContain('Mobile Games');
    expect(getDefaultSeoMetadata('ar', '/mobile-games').title).toContain('ألعاب الهاتف');
    expect(getDefaultSeoMetadata('en', '/mobile-games/rocket-league-sideswipe').title).toContain('rocket league sideswipe');
  });

  it('uses a dedicated bilingual Browser Arcade listing and safe game-slug fallback', () => {
    expect(getDefaultSeoMetadata('en', '/web-arcade').title).toContain('Browser Arcade');
    expect(getDefaultSeoMetadata('ar', '/web-arcade').title).toContain('صالة المتصفح');
    expect(getDefaultSeoMetadata('en', '/game/krunker-io?source=share').title).toContain('krunker io');
  });

  it('does not expose dedicated metadata for retired Daily Arcade routes', () => {
    expect(getDefaultSeoMetadata('en', '/play/retired-title').title).not.toContain('Daily Arcade');
    expect(getDefaultSeoMetadata('ar', '/play/legacy-title').title).toContain('PlayForge Hub');
  });

  it('provides metadata for Developer Games and Submit Game', () => {
    expect(getDefaultSeoMetadata('en', '/developer-games').title).toBe('Developer Games — PlayForge Hub');
    expect(getDefaultSeoMetadata('ar', '/developer-games').title).toContain('ألعاب المطورين');
    expect(getDefaultSeoMetadata('en', '/submit-game').title).toBe('Submit Your Game — PlayForge Hub');
    expect(getDefaultSeoMetadata('en', '/promote').title).toBe('Request a Homepage Spotlight — PlayForge Hub');
    expect(getDefaultSeoMetadata('ar', '/promote').description).toContain('خانات الظهور الخمس');
    expect(getDefaultSeoMetadata('en', '/promote').description).not.toMatch(/AI Game Studio|Daily Challenges/i);
  });
});
