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

    expect(english.title).toBe('PlayForge Hub — Web Arcade, Official Games & Developer Showcase');
    expect(english.description).toBe(
      'Bilingual Arabic (RTL) and English (LTR) gaming platform featuring instant browser games, official PC and mobile games, developer-submitted games, and creator resources.'
    );
    expect(arabic.title).toContain('ألعاب المطورين');
    expect(arabic.description).toContain('ألعاب PC وهاتف رسمية');
    expect(arabic.title).not.toMatch(/خزينة الحاسوب|vault/i);
    expect(arabic.description).not.toMatch(/خزينة الحاسوب|vault/i);
  });

  it('does not expose retired Radar metadata through the default SEO helper', () => {
    expect(getDefaultSeoMetadata('en', '/ai-radar').title).toBe('PlayForge Hub — Web Arcade, Official Games & Developer Showcase');
    expect(getDefaultSeoMetadata('en', '/github-student-pack').description).not.toMatch(/student pack|AI Radar/i);
  });

  it('uses deal and Steam update titles for the URL-synced Free Games tabs and aliases', () => {
    expect(getDefaultSeoMetadata('en', '/free-games?tab=deals').title).toContain('PC Game Deals');
    expect(getDefaultSeoMetadata('ar', '/free-games?tab=updates').title).toContain('تحديثات Steam الرسمية');
    expect(getDefaultSeoMetadata('en', '/pc-deals').title).toContain('PC Game Deals');
    expect(getDefaultSeoMetadata('en', '/steam-updates').title).toContain('Official Steam Updates');
  });

  it('uses localized Mobile Games metadata for the hub and game detail routes', () => {
    expect(getDefaultSeoMetadata('en', '/mobile-games').title).toContain('Mobile Games');
    expect(getDefaultSeoMetadata('ar', '/mobile-games').title).toContain('ألعاب الهاتف');
    expect(getDefaultSeoMetadata('en', '/mobile-games/rocket-league-sideswipe').title).toContain('rocket league sideswipe');
  });

  it('does not expose dedicated metadata for retired Daily Arcade routes', () => {
    expect(getDefaultSeoMetadata('en', '/play/retired-title').title).not.toContain('Daily Arcade');
    expect(getDefaultSeoMetadata('ar', '/play/legacy-title').title).toContain('PlayForge Hub');
  });

  it('provides metadata for Developer Games and Submit Game', () => {
    expect(getDefaultSeoMetadata('en', '/developer-games').title).toBe('Developer Games — PlayForge Hub');
    expect(getDefaultSeoMetadata('ar', '/developer-games').title).toContain('ألعاب المطورين');
    expect(getDefaultSeoMetadata('en', '/submit-game').title).toBe('Submit Your Game — PlayForge Hub');
  });
});
