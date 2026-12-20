import type { Language } from '../types';

export const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
export const DEFAULT_SEO_TITLE = 'PlayForge Hub — Instant Web Arcade, Free Official Games & AI Studio';
export const DEFAULT_SEO_DESCRIPTION =
  'Bilingual Arabic (RTL) and English (LTR) gaming platform featuring instant browser Web Arcade games, legal official PC free games & giveaways, and an AI-powered HTML5 game studio.';
export const DEFAULT_SEO_TITLE_AR = 'PlayForge Hub — صالة ألعاب متصفح فورية، ألعاب PC مجانية رسمية واستوديو ذكاء اصطناعي';
export const DEFAULT_SEO_DESCRIPTION_AR =
  'منصة ألعاب ثنائية اللغة بالعربية (من اليمين إلى اليسار) والإنجليزية (من اليسار إلى اليمين)، تضم ألعاب متصفح فورية، وألعاب PC مجانية رسمية وهدايا، واستوديو ألعاب HTML5 مدعوماً بالذكاء الاصطناعي.';
export const DEFAULT_SEO_IMAGE = `${CANONICAL_ORIGIN}/logo.png?v=20261210`;

export function getDefaultSeoMetadata(lang: Language): { title: string; description: string } {
  return lang === 'ar'
    ? { title: DEFAULT_SEO_TITLE_AR, description: DEFAULT_SEO_DESCRIPTION_AR }
    : { title: DEFAULT_SEO_TITLE, description: DEFAULT_SEO_DESCRIPTION };
}

export function updatePageLocale(lang: Language): void {
  setMeta('property', 'og:locale', lang === 'ar' ? 'ar_AR' : 'en_US');
  setMeta('property', 'og:locale:alternate', lang === 'ar' ? 'en_US' : 'ar_AR');
}

export interface PageMetadata {
  path: string;
  lang: Language;
  title: string;
  description: string;
  image?: string;
}

export function getCanonicalUrl(path: string): string {
  const pathname = `/${path.split(/[?#]/, 1)[0].replace(/^\/+/, '')}`;
  return new URL(pathname, `${CANONICAL_ORIGIN}/`).href;
}

function setMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

export function updatePageMetadata({ path, lang, title, description, image }: PageMetadata): void {
  const canonicalUrl = getCanonicalUrl(path);
  const imageUrl = new URL(image || DEFAULT_SEO_IMAGE, `${CANONICAL_ORIGIN}/`).href;

  updatePageLocale(lang);
  document.title = title;

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.append(canonical);
  }
  canonical.href = canonicalUrl;

  setMeta('name', 'robots', 'index, follow');
  setMeta('name', 'description', description);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', imageUrl);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', imageUrl);
}
