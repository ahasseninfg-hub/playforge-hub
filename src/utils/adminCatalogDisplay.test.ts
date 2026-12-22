import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import { getAdminCatalogCardDetails, getAdminCatalogCounts } from './adminCatalogDisplay';

const game = {
  catalog: 'web_arcade', slug: 'krunker-io', title_en: 'Krunker.io', title_ar: 'كرونكر', genre: 'Shooter',
  summary_en: 'Browser shooter', summary_ar: 'لعبة تصويب', tags: [], screenshots: [], rating: 4.5,
  play_url: 'https://krunker.io/', cover_url: '', featured_hero: false, hidden: false, allow_iframe: false, payload: {},
} satisfies ManagedGame;

describe('admin catalog card details', () => {
  it('keeps the bilingual name, genre, slug, and official host available to list cards', () => {
    expect(getAdminCatalogCardDetails(game)).toEqual({
      title: 'Krunker.io', secondaryTitle: 'كرونكر', titleDirection: 'ltr', genre: 'Shooter', slug: 'krunker-io', domain: 'krunker.io',
    });
  });

  it('falls back through Arabic title, slug, and id while ignoring unsafe URLs', () => {
    expect(getAdminCatalogCardDetails({ ...game, title_en: ' ', play_url: 'https://user:pass@bad.example' })).toMatchObject({
      title: 'كرونكر', secondaryTitle: '', titleDirection: 'rtl', domain: '',
    });
    expect(getAdminCatalogCardDetails({ ...game, title_en: '', title_ar: '', slug: 'fallback-slug' })).toMatchObject({ title: 'fallback-slug', slug: 'fallback-slug' });
    expect(getAdminCatalogCardDetails({ ...game, id: 'fallback-id', title_en: '', title_ar: '', slug: '' })).toMatchObject({ title: 'fallback-id', slug: 'fallback-id' });
  });

  it('keeps visible, hidden, and total counts internally consistent for one admin list', () => {
    const entries = Array.from({ length: 176 }, (_, index) => ({ game: { hidden: index < 3 } }));
    const counts = getAdminCatalogCounts(entries);
    expect(counts).toEqual({ visible: 173, hidden: 3, total: 176 });
    expect(counts.visible + counts.hidden).toBe(counts.total);
  });
});