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

export function getDefaultSeoMetadata(lang: Language, path = '/'): { title: string; description: string } {
  const [pathname, query = ''] = path.split('?', 2);
  const params = new URLSearchParams(query);
  if (pathname === '/privacy') {
    return lang === 'ar'
      ? { title: 'سياسة الخصوصية — PlayForge Hub', description: 'سياسة خصوصية PlayForge Hub، بما في ذلك تسجيل الدخول عبر Google واستخدام البيانات والاحتفاظ بها وحذف الحساب.' }
      : { title: 'Privacy Policy — PlayForge Hub', description: 'PlayForge Hub privacy policy covering Google Sign-In, user data use, retention, and account deletion.' };
  }
  const freeHubTab: 'deals' | 'updates' | null = pathname === '/pc-deals' ? 'deals'
    : pathname === '/steam-updates' ? 'updates'
      : pathname === '/free-games' && params.get('tab') === 'deals' ? 'deals'
        : pathname === '/free-games' && params.get('tab') === 'updates' ? 'updates'
          : null;
  if (freeHubTab) {
    const metadata = lang === 'ar' ? {
      deals: { title: 'أقوى تخفيضات PC — PlayForge Hub', description: 'تصفح صفقات ألعاب الكمبيوتر من متاجر الألعاب وتحقق من السعر الرسمي قبل الشراء.' },
      updates: { title: 'تحديثات Steam الرسمية — PlayForge Hub', description: 'تابع آخر إعلانات وتحديثات ألعاب الكمبيوتر من صفحات Steam الرسمية.' },
    } : {
      deals: { title: 'PC Game Deals — PlayForge Hub', description: 'Browse PC game offers from major stores and verify the current price before checkout.' },
      updates: { title: 'Official Steam Updates — PlayForge Hub', description: 'Follow recent announcements and updates from official Steam game feeds.' },
    };
    return metadata[freeHubTab];
  }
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
}
