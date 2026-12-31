import { describe, expect, it } from 'vitest';
import type { ExternalGame } from '../types';
import { cleanSeoText, createWebGameSeoMetadata } from './webGameSeo';

const game: ExternalGame = {
  id: 'ext-krunker',
  slug: 'krunker-io',
  title_en: '  Krunker.io  ',
  title_ar: 'كرونكر (Krunker.io)',
  summary_en: '<b>Fast FPS</b> &amp; browser action game.',
  summary_ar: 'لعبة تصويب سريعة.',
  guide_en: '',
  guide_ar: '',
  tips_en: [],
  tips_ar: [],
  controls_json: [],
  external_url: 'https://krunker.io/',
  platform: 'Web',
  genre: 'Action',
  cover_url: 'https://images.example.test/krunker.jpg',
  screenshots: [],
  tags: ['fps', 'free'],
  created_at: '2026-01-01T00:00:00.000Z',
  rating: 4.9,
};

describe('curated Web Game SEO metadata', () => {
  it('cleans markup/entities and preserves exact localized game names', () => {
    expect(cleanSeoText('  <b>Krunker.io</b> &amp; Shell Shockers  ')).toBe('Krunker.io & Shell Shockers');
    const english = createWebGameSeoMetadata(game, 'en');
    const arabic = createWebGameSeoMetadata(game, 'ar');

    expect(english.title).toContain('Krunker.io');
    expect(english.description).toBe('Fast FPS & browser action game.');
    expect(arabic.title).toContain('كرونكر (Krunker.io)');
    expect(arabic.description).toBe('لعبة تصويب سريعة.');
  });

  it('adds safe VideoGame fields without fabricated ratings or offers', () => {
    const metadata = createWebGameSeoMetadata({ ...game, tags: ['fps'] }, 'en');
    expect(metadata.image).toBe('https://images.example.test/krunker.jpg');
    expect(metadata.ogType).toBe('website');
    expect(metadata.structuredData).toMatchObject({
      '@type': 'VideoGame',
      name: 'Krunker.io',
      applicationCategory: 'Game',
      gamePlatform: 'Web Browser',
      url: 'https://www.playforgehub.me/game/krunker-io',
    });
    expect(metadata.structuredData).not.toHaveProperty('aggregateRating');
    expect(metadata.structuredData).not.toHaveProperty('offers');
  });

  it('only emits a free offer when an explicit free marker exists and localizes the empty-description fallback', () => {
    const free = createWebGameSeoMetadata(game, 'en');
    expect(free.structuredData).toHaveProperty('offers.price', '0');
    const fallback = createWebGameSeoMetadata({ ...game, summary_en: '', summary_ar: '', tags: [] }, 'ar');
    expect(fallback.description).toContain('كرونكر');
    expect(fallback.description).toContain('PlayForge Hub');
    expect(fallback.description.length).toBeLessThanOrEqual(160);
  });

  it('rejects unsafe cover protocols and truncates long descriptions', () => {
    const metadata = createWebGameSeoMetadata({
      ...game,
      cover_url: 'javascript:alert(1)',
      summary_en: 'A'.repeat(250),
    }, 'en');
    expect(metadata.image).toBe('https://www.playforgehub.me/og-playforge.png?v=2');
    expect(metadata.description.length).toBeLessThanOrEqual(160);
  });
});