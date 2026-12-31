import type { Language } from '../types';

export const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
export const DEFAULT_SEO_TITLE = 'PlayForge Hub — Indie Developer Games, Web Arcade & Official Games';
export const DEFAULT_SEO_DESCRIPTION =
  'Discover indie developer games, play instant web arcade titles, browse free official games & mobile picks, or submit your own game on PlayForge Hub.';
export const DEFAULT_SEO_TITLE_AR = 'PlayForge Hub — ألعاب المطورين المستقلين وصالة المتصفح والألعاب الرسمية';
export const DEFAULT_SEO_DESCRIPTION_AR =
  'اكتشف ألعاب المطورين المستقلين، والعب ألعاب المتصفح الفورية، وتابع المجانيات الرسمية وألعاب الهاتف، أو أضف لعبتك على PlayForge Hub.';
export const DEFAULT_SEO_IMAGE = `${CANONICAL_ORIGIN}/og-playforge.png?v=2`;
const DEFAULT_SEO_IMAGE_ALT = 'PlayForge Hub — Indie Developer Games · Web Arcade';
const FREE_GAMES_SEO = {
  en: { title: 'Free Games — PlayForge Hub', description: 'Browse current limited-time free game offers from official stores and explore free-to-play PC games.' },
  ar: { title: 'ألعاب مجانية — PlayForge Hub', description: 'اكتشف أحدث عروض الألعاب المجانية من المتاجر الرسمية وألعاب الكمبيوتر المجانية باستمرار.' },
} as const;

export function getDefaultSeoMetadata(lang: Language, path = '/'): { title: string; description: string } {
  const pathname = path.split('?', 1)[0];
  if (pathname === '/privacy') {
    return lang === 'ar'
      ? { title: 'سياسة الخصوصية — PlayForge Hub', description: 'سياسة خصوصية PlayForge Hub، بما في ذلك تسجيل الدخول عبر Google واستخدام البيانات والاحتفاظ بها وحذف الحساب.' }
      : { title: 'Privacy Policy — PlayForge Hub', description: 'PlayForge Hub privacy policy covering Google Sign-In, user data use, retention, and account deletion.' };
  }
  if (pathname === '/web-arcade' || pathname === '/explore') {
    return lang === 'ar'
      ? { title: 'صالة المتصفح — ألعاب مجانية أونلاين | PlayForge Hub', description: 'تصفح ألعاب متصفح مجانية مختارة، مع تصنيفات وروابط مباشرة إلى صفحات ألعاب PlayForge Hub.' }
      : { title: 'Browser Arcade — Free Web Games | PlayForge Hub', description: 'Browse curated free browser games by category, with direct links to every PlayForge Hub game page.' };
  }
  const webGameMatch = /^\/game\/([A-Za-z0-9._-]+)$/.exec(pathname);
  if (webGameMatch) {
    const game = webGameMatch[1].replace(/-/g, ' ');
    return lang === 'ar'
      ? { title: `${game} — لعبة متصفح مجانية | PlayForge Hub`, description: `اكتشف ${game}، لعبة متصفح من PlayForge Hub.` }
      : { title: `${game} — Free Browser Game | PlayForge Hub`, description: `Discover ${game}, a browser game on PlayForge Hub.` };
  }
  const communityGameMatch = /^\/play\/([A-Za-z0-9._-]+)$/.exec(pathname);
  if (communityGameMatch) {
    const game = communityGameMatch[1].replace(/[-_.]/g, ' ');
    return lang === 'ar'
      ? { title: `${game} — لعبة مجتمعية | PlayForge Hub`, description: `العب ${game} في مساحة ألعاب المجتمع على PlayForge Hub.` }
      : { title: `${game} — Community Game | PlayForge Hub`, description: `Play ${game} in the PlayForge Hub community games area.` };
  }
  if (pathname === '/free-games' || pathname === '/pc-deals' || pathname === '/steam-updates') return FREE_GAMES_SEO[lang];
  if (pathname === '/mobile-games' || pathname.startsWith('/mobile-games/')) {
    const segments = pathname.split('/').filter(Boolean);
    const slug = segments[segments.length - 1];
    const game = slug && slug !== 'mobile-games' ? slug.replace(/-/g, ' ') : '';
    return lang === 'ar'
      ? { title: game ? `${game} — ألعاب الهاتف | PlayForge Hub` : 'ألعاب الهاتف — PlayForge Hub', description: 'اكتشف ألعاب الهاتف بروابط مباشرة من Google Play وApp Store وألعاب لمس تعمل في متصفح الهاتف.' }
      : { title: game ? `${game} — Mobile Games | PlayForge Hub` : 'Mobile Games — PlayForge Hub', description: 'Discover mobile games with direct Google Play and App Store links, plus touch games that run in your browser.' };
  }
  if (pathname === '/developer-games') {
    return lang === 'ar'
      ? { title: 'ألعاب المطورين — PlayForge Hub', description: 'اكتشف ألعاباً أرسلها مطوروها بروابط مباشرة إلى المواقع والمتاجر الرسمية.' }
      : { title: 'Developer Games — PlayForge Hub', description: 'Discover games submitted by developers with direct links to official websites and stores.' };
  }
  if (pathname === '/submit-game') {
    return lang === 'ar'
      ? { title: 'أضف لعبتك — PlayForge Hub', description: 'أرسل لعبتك الرسمية للمراجعة واعرضها على مجتمع PlayForge Hub.' }
      : { title: 'Submit Your Game — PlayForge Hub', description: 'Submit your game for review and showcase it to the PlayForge Hub community.' };
  }
  if (pathname === '/promote') {
    return lang === 'ar'
      ? { title: 'إبراز لعبتك في الرئيسية — PlayForge Hub', description: 'قدّم طلباً لمراجعة لعبتك لإحدى خانات الظهور الخمس في الصفحة الرئيسية على PlayForge Hub.' }
      : { title: 'Request a Homepage Spotlight — PlayForge Hub', description: 'Request a review for one of five PlayForge Hub homepage spotlight slots for your game.' };
  }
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
  ogType?: 'website' | 'video.game';
  robots?: string;
  structuredData?: Record<string, unknown>;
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

function removeMeta(attribute: 'name' | 'property', key: string): void {
  document.head.querySelector(`meta[${attribute}="${key}"]`)?.remove();
}

function getImageContentType(imageUrl: string): string | null {
  const path = new URL(imageUrl).pathname.toLowerCase();
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.avif')) return 'image/avif';
  return null;
}

export function updatePageMetadata({ path, lang, title, description, image, ogType, robots, structuredData }: PageMetadata): void {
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

  setMeta('name', 'robots', robots ?? 'index, follow');
  setMeta('name', 'description', description);
  setMeta('property', 'og:type', ogType ?? 'website');
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', imageUrl);
  const imageType = getImageContentType(imageUrl);
  if (imageType) setMeta('property', 'og:image:type', imageType);
  else removeMeta('property', 'og:image:type');
  if (imageUrl === DEFAULT_SEO_IMAGE) {
    setMeta('property', 'og:image:width', '1200');
    setMeta('property', 'og:image:height', '630');
  } else {
    removeMeta('property', 'og:image:width');
    removeMeta('property', 'og:image:height');
  }
  const imageAlt = imageUrl === DEFAULT_SEO_IMAGE ? DEFAULT_SEO_IMAGE_ALT : title;
  setMeta('property', 'og:image:alt', imageAlt);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', imageUrl);
  setMeta('name', 'twitter:image:alt', imageAlt);

  let structuredDataScript = document.head.querySelector<HTMLScriptElement>('script#page-structured-data');
  if (!structuredData) {
    structuredDataScript?.remove();
    return;
  }
  if (!structuredDataScript) {
    structuredDataScript = document.createElement('script');
    structuredDataScript.id = 'page-structured-data';
    structuredDataScript.type = 'application/ld+json';
    document.head.append(structuredDataScript);
  }
  structuredDataScript.textContent = JSON.stringify(structuredData).replace(/</g, '\\u003c');
}
