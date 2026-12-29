import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../../types';
import { AdminCatalogIdentity } from './AdminCatalogIdentity';

const game: ManagedGame = {
  id: 'krunker-id', catalog: 'web_arcade', slug: 'krunker-io', title_en: 'Krunker.io', title_ar: 'كرونكر',
  summary_en: 'Browser shooter', summary_ar: 'لعبة تصويب', play_url: 'https://krunker.io/',
  cover_url: '', genre: 'Shooter', tags: [], screenshots: [], rating: 4.5, featured_hero: false,
  hidden: false, payload: {}, allow_iframe: false, minimum_requirements: {},
};

describe('admin catalog identity row', () => {
  it('renders the cover in a fixed flex box and keeps title and metadata visible beside it', () => {
    const markup = renderToStaticMarkup(<AdminCatalogIdentity game={game} />);
    expect(markup).toContain('h-14 w-24 shrink-0 overflow-hidden');
    expect(markup).toContain('min-w-0 flex-1 flex-col justify-center');
    expect(markup).toContain('text-[var(--text-primary)]');
    for (const text of ['Krunker.io', 'كرونكر', 'krunker-io', 'Action &amp; Adventure', 'krunker.io']) expect(markup).toContain(text);
    expect(markup).not.toContain('Shooter');
  });

  it('localizes a legacy genre on admin cards', () => {
    const markup = renderToStaticMarkup(<AdminCatalogIdentity game={game} language="ar" />);
    expect(markup).toContain('أكشن ومغامرات');
    expect(markup).not.toContain('Shooter');
  });

  it('uses Arabic title, then slug, as visible fallbacks when English and Arabic names are missing', () => {
    const arabicMarkup = renderToStaticMarkup(<AdminCatalogIdentity game={{ ...game, title_en: '', title_ar: 'لعبة عربية' }} />);
    expect(arabicMarkup).toContain('dir="rtl"');
    expect(arabicMarkup).toContain('لعبة عربية');

    const slugMarkup = renderToStaticMarkup(<AdminCatalogIdentity game={{ ...game, title_en: '', title_ar: '', slug: 'fallback-game' }} />);
    expect(slugMarkup).toContain('fallback-game');
  });
});