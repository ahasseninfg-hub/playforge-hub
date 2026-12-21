import { describe, expect, it } from 'vitest';
import {
  filterPublicManagedAiNews,
  filterPublicManagedAiOffers,
  isSafeAiContentUrl,
  isAiContentMigrationError,
  mapManagedAiNews,
  mapManagedAiOffer,
  mapManagedStudentPerk,
  type ManagedAiNews,
  type ManagedAiOffer,
} from './aiContentService';
import { mergeManualAiRadarContent, type AiRadarData } from './aiRadarService';

const offer = (overrides: Partial<ManagedAiOffer> = {}): ManagedAiOffer => ({
  id: 'offer-1', slug: 'creator-credits', target_section: 'offers', provider: 'Example AI',
  title_ar: 'رصيد للمبدعين', title_en: 'Creator credits', summary_ar: 'ملخص عربي', summary_en: 'English summary',
  category: 'credits', badge_ar: 'لفترة محدودة', badge_en: 'Limited time', promo_code: 'PLAY10',
  official_url: 'https://example.test/offer', expires_at: '2026-12-30T00:00:00.000Z', is_featured: false,
  is_hidden: false, created_by: null, updated_by: null, created_at: '', updated_at: '', ...overrides,
});

const news = (overrides: Partial<ManagedAiNews> = {}): ManagedAiNews => ({
  id: 'news-1', slug: 'model-update', source_name: 'PlayForge Editorial', title_ar: 'إطلاق نموذج جديد', title_en: 'A new model launches',
  summary_ar: 'ملخص عربي', summary_en: 'English summary', body_ar: null, body_en: null, tag: 'model_release',
  official_url: 'https://example.test/news', cover_url: 'https://cdn.example.test/cover.webp',
  published_at: '2026-12-20T12:00:00.000Z', is_pinned: true, is_hidden: false, created_by: null, updated_by: null,
  created_at: '', updated_at: '', ...overrides,
});

const radar: AiRadarData = {
  fetchedAt: '2026-12-21T12:00:00.000Z', sourceMode: 'live', news: [], offers: [],
  studentPack: { url: 'https://education.github.com/pack', perks: [], activationGuide: [] }, sources: {},
};

describe('manual AI content mapping and public merge', () => {
  it('accepts only HTTPS URLs without embedded resource paths or credentials', () => {
    expect(isSafeAiContentUrl('https://openai.com/news')).toBe(true);
    expect(isSafeAiContentUrl('http://openai.com/news')).toBe(false);
    expect(isSafeAiContentUrl('https://user:pass@openai.com/news')).toBe(false);
    expect(isSafeAiContentUrl('https://openai.com/embed/article')).toBe(false);
  });
  it('filters hidden, expired, and unsafe links while retaining live offers and visible articles', () => {
    const offers = [
      offer(),
      offer({ id: 'hidden', is_hidden: true }),
      offer({ id: 'expired', expires_at: '2026-12-20T00:00:00.000Z' }),
      offer({ id: 'unsafe', official_url: 'javascript:alert(1)' }),
    ];
    expect(filterPublicManagedAiOffers(offers, Date.parse('2026-12-21T00:00:00.000Z')).map(({ id }) => id)).toEqual(['offer-1']);
    expect(filterPublicManagedAiNews([news(), news({ id: 'hidden', is_hidden: true }), news({ id: 'unsafe', official_url: 'http://example.test' })]).map(({ id }) => id)).toEqual(['news-1']);
  });

  it('maps offer promo code/expiration and manual-news pin/cover metadata', () => {
    const mappedOffer = mapManagedAiOffer(offer());
    expect(mappedOffer).toMatchObject({ promo_code: 'PLAY10', expires_at: '2026-12-30T00:00:00.000Z', source: 'managed' });
    const mappedNews = mapManagedAiNews(news());
    expect(mappedNews).toMatchObject({ title_ar: 'إطلاق نموذج جديد', isPinned: true, isEditorial: true, coverUrl: 'https://cdn.example.test/cover.webp' });
    expect(mapManagedStudentPerk(offer({ target_section: 'student_pack' }))).toMatchObject({ promo_code: 'PLAY10', expires_at: '2026-12-30T00:00:00.000Z' });
  });

  it('puts pinned editorial news first and deduplicates equivalent RSS URLs and titles', () => {
    const pinned = mapManagedAiNews(news({ official_url: 'https://example.test/news?ref=editor', is_pinned: true, published_at: '2026-12-01T00:00:00Z' }));
    const rssDuplicate = { ...pinned, id: 'rss', isPinned: false, isEditorial: false, title: 'RSS duplicate', title_ar: undefined, url: 'https://example.test/news' };
    const ordinary = { ...pinned, id: 'manual-2', isPinned: false, title: 'Later news', title_ar: 'خبر لاحق', url: 'https://example.test/later', publishedAt: '2026-12-20T12:00:00Z' };
    const merged = mergeManualAiRadarContent({ ...radar, news: [rssDuplicate] }, { news: [pinned, ordinary], offers: [mapManagedAiOffer(offer()), mapManagedAiOffer(offer({ id: 'featured', is_featured: true }))], studentPerks: [] });
    expect(merged.news.map(({ id }) => id)).toEqual(['manual:news-1', 'manual-2']);
    expect(merged.news[0].isPinned).toBe(true);
    expect(merged.offers[0].id).toBe('manual:featured');
  });

  it('recognizes missing migration errors for graceful public/admin fallback', () => {
    expect(isAiContentMigrationError({ code: 'PGRST205', message: 'table missing' })).toBe(true);
    expect(isAiContentMigrationError({ code: '42501', message: 'permission denied' })).toBe(false);
  });
});