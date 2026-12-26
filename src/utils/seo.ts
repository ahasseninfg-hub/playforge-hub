import type { Language } from '../types';

export const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
export const DEFAULT_SEO_TITLE = 'PlayForge Hub — Web Arcade, Official Games & Developer Showcase';
export const DEFAULT_SEO_DESCRIPTION =
  'Bilingual Arabic (RTL) and English (LTR) gaming platform featuring instant browser games, official PC and mobile games, developer-submitted games, and creator resources.';
export const DEFAULT_SEO_TITLE_AR = 'PlayForge Hub — ألعاب متصفح فورية وألعاب رسمية وألعاب المطورين';
export const DEFAULT_SEO_DESCRIPTION_AR =
  'منصة ألعاب ثنائية اللغة بالعربية (من اليمين إلى اليسار) والإنجليزية (من اليسار إلى اليمين)، تضم ألعاب متصفح فورية، وألعاب PC وهاتف رسمية، وألعاباً من المطورين، وموارد لصنّاع الألعاب.';
export const DEFAULT_SEO_IMAGE = `${CANONICAL_ORIGIN}/logo.png?v=20261210`;

export function getDefaultSeoMetadata(lang: Language, path = '/'): { title: string; description: string } {
  const [pathname, query = ''] = path.split('?', 2);
  const params = new URLSearchParams(query);
  const dailyArcadeGames: Record<string, [string, string, string, string]> = {
    'forge-prism': ['منشور النيون', 'Forge Prism', 'اكسر منشورات النيون في تحدي أركيد يومي من PlayForge Hub.', 'Break neon prisms in this original daily arcade game on PlayForge Hub.'],
    'hexa-forge': ['سداسية فورج', 'Hexa Forge', 'رتب القطع وامسح الصفوف والأعمدة في لغز يومي.', 'Place polyominoes and clear rows and columns in this daily puzzle.'],
    'neon-cipher': ['شفرة النيون', 'Neon Cipher', 'استنتج الشفرة السرية في لعبة المنطق اليومية.', 'Deduce the hidden code in this daily logic game.'],
    'orbit-stack': ['برج المدار', 'Orbit Stack', 'أسقط الألواح بدقة وابنِ برج المدار اليومي.', 'Drop slabs with precision in the daily Orbit Stack challenge.'],
    'circuit-pulse': ['نبض الدائرة', 'Circuit Pulse', 'أوصل النواة بجميع محطات دائرة فورج.', 'Route power from the Forge Core to every circuit terminal.'],
  };
  if (pathname.startsWith('/play/')) {
    const slug = pathname.slice('/play/'.length).split('/')[0];
    const game = dailyArcadeGames[slug];
    if (game) {
      return lang === 'ar'
        ? { title: `${game[0]} — ألعاب الأركيد اليومية | PlayForge Hub`, description: game[2] }
        : { title: `${game[1]} — Daily Arcade | PlayForge Hub`, description: game[3] };
    }
  }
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
