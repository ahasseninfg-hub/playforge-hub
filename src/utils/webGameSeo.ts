import type { ExternalGame, Language } from '../types';
import { getUnifiedCategoryLabel } from './unifiedCategories';
import { CANONICAL_ORIGIN, DEFAULT_SEO_IMAGE } from './seo';

export interface WebGameSeoMetadata {
  title: string;
  description: string;
  image: string;
  ogType: 'website';
  structuredData: Record<string, unknown>;
}

export function cleanSeoText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteCoverUrl(value: string): string {
  try {
    const url = new URL(value, `${CANONICAL_ORIGIN}/`);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : DEFAULT_SEO_IMAGE;
  } catch {
    return DEFAULT_SEO_IMAGE;
  }
}

function truncateDescription(value: string, maximum = 160): string {
  const clean = cleanSeoText(value);
  if (clean.length <= maximum) return clean;
  const shortened = clean.slice(0, maximum - 1).replace(/\s+\S*$/, '').trim();
  return `${shortened || clean.slice(0, maximum - 1).trimEnd()}…`;
}

export function createWebGameSeoMetadata(game: ExternalGame, lang: Language): WebGameSeoMetadata {
  const title = cleanSeoText(lang === 'ar' ? game.title_ar : game.title_en)
    || cleanSeoText(game.title_en)
    || 'Web Game';
  const category = getUnifiedCategoryLabel(game.genre, lang);
  const providedDescription = cleanSeoText(lang === 'ar' ? game.summary_ar : game.summary_en);
  const fallbackDescription = lang === 'ar'
    ? `${title} لعبة متصفح مجانية من تصنيف ${category} على PlayForge Hub.`
    : `${title} is a free browser game in ${category} on PlayForge Hub.`;
  const description = truncateDescription(providedDescription || fallbackDescription);
  const image = absoluteCoverUrl(game.cover_url);
  const url = new URL(`/game/${encodeURIComponent(game.slug)}`, `${CANONICAL_ORIGIN}/`).href;
  const isExplicitlyFree = game.tags.some((tag) => ['free', 'free-to-play', 'free to play'].includes(tag.trim().toLowerCase()));

  return {
    title: lang === 'ar'
      ? `${title} — لعبة متصفح مجانية | PlayForge Hub`
      : `${title} — Free Browser Game | PlayForge Hub`,
    description,
    image,
    ogType: 'website',
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: title,
      description,
      image,
      url,
      applicationCategory: 'Game',
      gamePlatform: 'Web Browser',
      genre: category,
      inLanguage: lang,
      ...(isExplicitlyFree ? { offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } } : {}),
    },
  };
}