import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import { getAdminCatalogCardDetails } from './adminCatalogDisplay';

const game = {
  catalog: 'web_arcade', slug: 'krunker-io', title_en: 'Krunker.io', title_ar: 'كرونكر', genre: 'Shooter',
  summary_en: 'Browser shooter', summary_ar: 'لعبة تصويب', tags: [], screenshots: [], rating: 4.5,
  play_url: 'https://krunker.io/', cover_url: '', featured_hero: false, hidden: false, allow_iframe: false, payload: {},
} satisfies ManagedGame;

describe('admin catalog card details', () => {
  it('keeps the bilingual name, genre, slug, and official host available to list cards', () => {
    expect(getAdminCatalogCardDetails(game)).toEqual({
      title: 'Krunker.io', secondaryTitle: 'كرونكر', genre: 'Shooter', slug: 'krunker-io', domain: 'krunker.io',
    });
  });

  it('falls back to the Arabic title and ignores malformed or credential-bearing URLs', () => {
    expect(getAdminCatalogCardDetails({ ...game, title_en: ' ', play_url: 'https://user:pass@bad.example' })).toMatchObject({
      title: 'كرونكر', domain: '',
    });
  });
});