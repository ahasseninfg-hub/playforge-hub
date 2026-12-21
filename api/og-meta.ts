interface OgMetaRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface OgMetaResponse {
  setHeader(name: string, value: string): void;
  status(code: number): OgMetaResponse;
  send(body: string): void;
  json(body: unknown): void;
}

type RecordValue = Record<string, unknown>;

interface RuntimeEnvironment {
  process?: { env?: Record<string, string | undefined> };
}

interface PageMeta {
  title: string;
  description: string;
  image: string;
}

const ORIGIN = 'https://www.playforgehub.me';
const FALLBACK_IMAGE = `${ORIGIN}/og-playforge.png`;
const CRAWLER_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600';
const CHALLENGE_CACHE = 'public, s-maxage=30, stale-while-revalidate=60';
const SUPPORTED_STATIC_ROUTES = new Set([
  '/', '/daily-guess', '/daily-trivia', '/free-games', '/mobile-games', '/pc-games', '/weekly-jam', '/ai-radar', '/studio',
  '/pc-deals', '/steam-updates',
  '/ai-news', '/ai-offers', '/github-student-pack', '/github-student-developer-pack',
]);
const DEFAULT_EN: PageMeta = {
  title: 'PlayForge Hub — Instant Web Arcade, Free Official Games & AI Studio',
  description: 'Bilingual Arabic and English gaming platform featuring instant browser games, legal official PC freebies and giveaways, daily challenges, and an AI-powered HTML5 game studio.',
  image: FALLBACK_IMAGE,
};
const DEFAULT_AR: PageMeta = {
  title: 'PlayForge Hub — ألعاب متصفح فورية وألعاب مجانية رسمية واستوديو ذكاء اصطناعي',
  description: 'منصة ألعاب عربية وإنجليزية تضم ألعاب متصفح فورية وعروض ألعاب PC رسمية وتحديات يومية واستوديو لصناعة ألعاب HTML5 بالذكاء الاصطناعي.',
  image: FALLBACK_IMAGE,
};

function environment(): Record<string, string | undefined> {
  return (globalThis as typeof globalThis & RuntimeEnvironment).process?.env ?? {};
}

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maximum: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, maximum).trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeImage(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) return FALLBACK_IMAGE;
  try {
    const url = new URL(value);
    const imagePath = decodeURIComponent(url.pathname).toLowerCase();
    const isSvg = imagePath.split('/').some((segment) => segment.endsWith('.svg'))
      || url.searchParams.get('format')?.toLowerCase() === 'svg';
    if (url.protocol !== 'https:' || url.username || url.password || isSvg) return FALLBACK_IMAGE;
    return url.href;
  } catch {
    return FALLBACK_IMAGE;
  }
}

function safeSlug(value: string): string {
  return /^[a-z0-9][a-z0-9-]{0,119}$/i.test(value) ? value : '';
}

function getSupabaseCredentials(): { baseUrl: string; key: string } | null {
  const env = environment();
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !key) return null;
  try {
    const url = new URL(baseUrl);
    return url.protocol === 'https:' ? { baseUrl: url.href.replace(/\/$/, ''), key } : null;
  } catch {
    return null;
  }
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Upstream unavailable');
    return await response.json() as unknown;
  } finally {
    clearTimeout(timeout);
  }
}

async function querySupabase(table: string, query: Record<string, string>): Promise<unknown[]> {
  const credentials = getSupabaseCredentials();
  if (!credentials) return [];
  const params = new URLSearchParams({ select: '*', ...query });
  const value = await fetchJson(`${credentials.baseUrl}/rest/v1/${table}?${params.toString()}`, {
    apikey: credentials.key,
    Authorization: `Bearer ${credentials.key}`,
  });
  return Array.isArray(value) ? value : [];
}

function valueFrom(row: RecordValue, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

async function gameMeta(slug: string, lang: 'ar' | 'en', isChallenge: boolean, beat: number | null, challenger: string): Promise<PageMeta> {
  const fallback = lang === 'ar' ? DEFAULT_AR : DEFAULT_EN;
  let title = slug.replace(/-/g, ' ');
  let description = lang === 'ar' ? 'اكتشف اللعبة والعبها مباشرة على PlayForge Hub.' : 'Discover and play this community game on PlayForge Hub.';
  let image = FALLBACK_IMAGE;

  try {
    const rows = await querySupabase('community_games', {
      slug: `eq.${slug}`,
      status: 'eq.published',
      select: 'title,description,genre,player_mode,cover_image',
      limit: '1',
    });
    const game = rows.find(isRecord);
    if (game) {
      title = valueFrom(game, 'title') || title;
      description = valueFrom(game, 'description') || description;
      image = safeImage(game.cover_image);
    }
  } catch {
    // The branded route metadata remains available if Supabase is temporarily unavailable.
  }

  if (isChallenge && beat !== null) {
    const safeChallenger = challenger ? `${challenger}: ` : '';
    return {
      title: lang === 'ar'
        ? `🔥 تحدّي ${safeChallenger}هل تتجاوز ${beat} نقطة في ${title}؟ | PlayForge Hub`
        : `🔥 ${safeChallenger}Can you beat ${beat} points in ${title}? | PlayForge Hub`,
      description: lang === 'ar'
        ? `تحدّ صديقك وحاول تجاوز ${beat} نقطة في ${title}. العب الآن وشارك رقمك القياسي على PlayForge Hub.`
        : `Challenge a friend and beat ${beat} points in ${title}. Play now and share your high score on PlayForge Hub.`,
      image,
    };
  }
  return {
    title: lang === 'ar' ? `${title} — ألعاب المجتمع | PlayForge Hub` : `${title} — Community Game | PlayForge Hub`,
    description: `${description} · PlayForge Hub`,
    image: image || fallback.image,
  };
}

async function pcGameMeta(slug: string, lang: 'ar' | 'en'): Promise<PageMeta> {
  const fallback = lang === 'ar' ? DEFAULT_AR : DEFAULT_EN;
  let title = slug.replace(/-/g, ' ');
  let description = lang === 'ar' ? 'تفاصيل اللعبة ومتطلباتها وروابط المتاجر الرسمية.' : 'Game details, system requirements, and verified official storefront links.';
  let image = FALLBACK_IMAGE;
  try {
    const rows = await querySupabase('managed_games', {
      catalog: 'eq.pc_official',
      slug: `eq.${slug}`,
      hidden: 'eq.false',
      select: 'title_ar,title_en,summary_ar,summary_en,genre,cover_url,payload',
      limit: '1',
    });
    const game = rows.find(isRecord);
    if (game) {
      title = valueFrom(game, lang === 'ar' ? 'title_ar' : 'title_en', 'title_en', 'title_ar') || title;
      description = valueFrom(game, lang === 'ar' ? 'summary_ar' : 'summary_en', 'summary_en', 'summary_ar') || description;
      image = safeImage(game.cover_url);
    }
  } catch {
    // Continue with the public FreeToGame catalog fallback if the managed catalog is unavailable.
  }

  if (image === FALLBACK_IMAGE) {
    try {
      const entries = await fetchJson(`${ORIGIN}/data/pc-games.json`);
      const entry = Array.isArray(entries) ? entries.find((item) => isRecord(item) && item.slug === slug) : null;
      if (isRecord(entry)) {
        title = valueFrom(entry, lang === 'ar' ? 'title_ar' : 'title_en', 'title_en', 'title_ar') || title;
        description = valueFrom(entry, lang === 'ar' ? 'summary_ar' : 'summary_en', 'summary_en', 'summary_ar') || description;
        image = safeImage(entry.coverUrl);
      }
    } catch {
      // Use branded metadata if the static catalog cannot be reached.
    }
  }

  const ftgId = /^ftg-(\d{1,10})$/i.exec(slug)?.[1];
  if (ftgId && image === FALLBACK_IMAGE) {
    try {
      const game = await fetchJson(`https://www.freetogame.com/api/game?id=${ftgId}`);
      if (isRecord(game)) {
        title = valueFrom(game, 'title') || title;
        description = valueFrom(game, 'short_description', 'description') || description;
        const thumbnail = typeof game.thumbnail === 'string'
          ? game.thumbnail
          : isRecord(game.thumbnail) && typeof game.thumbnail.url === 'string'
            ? game.thumbnail.url
            : '';
        const screenshots = Array.isArray(game.screenshots) ? game.screenshots : [];
        const firstScreenshot = screenshots.find((shot) => isRecord(shot) && typeof shot.url === 'string');
        image = safeImage(thumbnail || (isRecord(firstScreenshot) ? firstScreenshot.url : ''));
      }
    } catch {
      // Use the branded image below.
    }
  }
  return {
    title: `${title} — ${lang === 'ar' ? 'ألعاب PC الرسمية' : 'Official PC Games'} | PlayForge Hub`,
    description: `${description} · PlayForge Hub`,
    image: image || fallback.image,
  };
}

async function mobileGameMeta(slug: string, lang: 'ar' | 'en'): Promise<PageMeta> {
  let title = slug.replace(/-/g, ' ');
  let description = lang === 'ar'
    ? 'اكتشف تفاصيل اللعبة وروابطها الرسمية المباشرة على Google Play أو App Store أو موقع اللعب للهاتف.'
    : 'Explore mobile game details and verified direct links to Google Play, the App Store, or the official mobile-browser game.';
  let image = FALLBACK_IMAGE;
  let databaseEntryFound = false;
  try {
    const rows = await querySupabase('managed_games', {
      catalog: 'eq.mobile_official',
      slug: `eq.${slug}`,
      hidden: 'eq.false',
      select: 'title_en,summary_en,summary_ar,cover_url,payload',
      limit: '1',
    });
    const row = rows.find(isRecord);
    if (row) {
      databaseEntryFound = true;
      title = valueFrom(row, 'title_en') || title;
      description = valueFrom(row, lang === 'ar' ? 'summary_ar' : 'summary_en', 'summary_en', 'summary_ar') || description;
      image = safeImage(row.cover_url);
    }
  } catch {
    // Continue with the static catalog when Supabase is unavailable.
  }
  try {
    if (!databaseEntryFound) {
      const entries = await fetchJson(`${ORIGIN}/data/mobile-games.json`);
      const entry = Array.isArray(entries) ? entries.find((item) => isRecord(item) && item.slug === slug) : null;
      if (isRecord(entry)) {
        title = valueFrom(entry, 'title') || title;
        description = valueFrom(entry, lang === 'ar' ? 'summary_ar' : 'summary_en', 'summary_en', 'summary_ar') || description;
        image = safeImage(entry.coverUrl);
      }
    }
  } catch {
    // Keep the bilingual fallback for missing or unavailable entries.
  }
  return lang === 'ar'
    ? {
      title: title ? `${title} — ألعاب الهاتف | PlayForge Hub` : 'ألعاب الهاتف — PlayForge Hub',
      description,
      image,
    }
    : {
      title: title ? `${title} — Mobile Games | PlayForge Hub` : 'Mobile Games — PlayForge Hub',
      description,
      image,
    };
}

async function weeklyJamMeta(lang: 'ar' | 'en'): Promise<PageMeta> {
  try {
    const rows = await querySupabase('weekly_jams', {
      status: 'eq.active',
      select: 'title_ar,title_en,theme_ar,theme_en,starts_at,ends_at',
      order: 'starts_at.desc',
      limit: '1',
    });
    const jam = rows.find(isRecord);
    if (jam) {
      const title = valueFrom(jam, lang === 'ar' ? 'title_ar' : 'title_en', 'title_en', 'title_ar');
      const theme = valueFrom(jam, lang === 'ar' ? 'theme_ar' : 'theme_en', 'theme_en', 'theme_ar');
      return {
        title: `${title} — ${lang === 'ar' ? 'تحدي الألعاب الأسبوعي' : 'Weekly Game Jam'} | PlayForge Hub`,
        description: `${theme} · ${lang === 'ar' ? 'شارك بلعبتك ونافس على جوائز الأسبوع.' : 'Join with your game and compete for this week’s prizes.'}`,
        image: FALLBACK_IMAGE,
      };
    }
  } catch {
    // Return the branded fallback.
  }
  return {
    title: lang === 'ar' ? 'تحدي الألعاب الأسبوعي — PlayForge Hub' : 'Weekly Game Jam — PlayForge Hub',
    description: lang === 'ar' ? 'اصنع لعبة، شارك في التحدي الأسبوعي، واكتشف ألعاب المجتمع.' : 'Create a game, join the weekly challenge, and discover community entries.',
    image: FALLBACK_IMAGE,
  };
}

function staticMeta(route: string, lang: 'ar' | 'en'): PageMeta {
  const arabic = lang === 'ar';
  const pages: Record<string, PageMeta> = {
    '/daily-guess': {
      title: arabic ? 'خمّن اللعبة اليومية — PlayForge Hub' : 'Guess the Daily Game — PlayForge Hub',
      description: arabic ? 'خمّن لعبة اليوم عبر خمسة أدلة متدرجة، اكشف الغلاف، واجمع XP وحافظ على سلسلتك اليومية.' : 'Identify today’s mystery game with five progressive clues, reveal its cover, earn XP, and keep your daily streak.',
      image: FALLBACK_IMAGE,
    },
    '/daily-trivia': {
      title: arabic ? 'اختبار الألعاب اليومي — PlayForge Hub' : 'Daily Gaming Trivia — PlayForge Hub',
      description: arabic ? 'خمسة أسئلة ألعاب يومية، نتائج فورية، XP، وسلسلة مشتركة مع تحدي خمّن اللعبة.' : 'Five daily gaming questions, instant results, XP, and streaks shared with Guess the Daily Game.',
      image: FALLBACK_IMAGE,
    },
    '/pc-games': {
      title: arabic ? 'ألعاب PC الرسمية — PlayForge Hub' : 'Official PC Games — PlayForge Hub',
      description: arabic ? 'تصفح ألعاب الكمبيوتر مع روابط مباشرة وآمنة إلى المتاجر الرسمية.' : 'Browse PC games with direct, safe links to official storefronts.',
      image: FALLBACK_IMAGE,
    },
    '/free-games': {
      title: arabic ? 'ألعاب مجانية وعروض رسمية — PlayForge Hub' : 'Free Games & Official Giveaways — PlayForge Hub',
      description: arabic ? 'تابع الألعاب المجانية لفترة محدودة والعروض القادمة ومكتبة ألعاب PC المجانية القانونية.' : 'Track limited-time giveaways, upcoming drops, and a library of legal free-to-play PC games.',
      image: FALLBACK_IMAGE,
    },
    '/mobile-games': {
      title: arabic ? 'ألعاب الهاتف — PlayForge Hub' : 'Mobile Games — PlayForge Hub',
      description: arabic ? 'اكتشف ألعاب الهاتف بروابط مباشرة من Google Play وApp Store وألعاب لمس تعمل في متصفح الهاتف.' : 'Discover mobile games with direct Google Play and App Store links, plus touch games that run in your browser.',
      image: FALLBACK_IMAGE,
    },
    '/studio': {
      title: arabic ? 'استوديو ألعاب الذكاء الاصطناعي — PlayForge Hub' : 'AI Game Studio — PlayForge Hub',
      description: arabic ? 'صمّم لعبة HTML5 قابلة للعب في المتصفح، ثم حسّنها وشاركها مع مجتمع PlayForge.' : 'Create a playable HTML5 game in your browser, polish it, and share it with the PlayForge community.',
      image: FALLBACK_IMAGE,
    },
  };
  return pages[route] ?? (arabic ? DEFAULT_AR : DEFAULT_EN);
}

type FreeGamesView = 'free' | 'deals' | 'updates';

function freeGamesView(route: string, requestedTab: string): FreeGamesView | null {
  if (route === '/pc-deals') return 'deals';
  if (route === '/steam-updates') return 'updates';
  if (route !== '/free-games') return null;
  return requestedTab === 'deals' || requestedTab === 'updates' ? requestedTab : 'free';
}

function freeGamesMeta(view: FreeGamesView, lang: 'ar' | 'en'): PageMeta {
  const pages: Record<FreeGamesView, PageMeta> = lang === 'ar' ? {
    free: { title: 'ألعاب مجانية وعروض رسمية — PlayForge Hub', description: 'تابع الألعاب المجانية لفترة محدودة والعروض القادمة ومكتبة ألعاب PC المجانية القانونية.', image: FALLBACK_IMAGE },
    deals: { title: 'أقوى تخفيضات PC — PlayForge Hub', description: 'تصفح صفقات ألعاب الكمبيوتر من متاجر الألعاب وتحقق من السعر الرسمي قبل الشراء.', image: FALLBACK_IMAGE },
    updates: { title: 'تحديثات Steam الرسمية — PlayForge Hub', description: 'تابع آخر إعلانات وتحديثات ألعاب الكمبيوتر من صفحات Steam الرسمية.', image: FALLBACK_IMAGE },
  } : {
    free: { title: 'Free Games & Official Giveaways — PlayForge Hub', description: 'Track limited-time giveaways, upcoming drops, and a library of legal free-to-play PC games.', image: FALLBACK_IMAGE },
    deals: { title: 'PC Game Deals — PlayForge Hub', description: 'Browse PC game offers from major stores and verify the current price before checkout.', image: FALLBACK_IMAGE },
    updates: { title: 'Official Steam Updates — PlayForge Hub', description: 'Follow recent announcements and updates from official Steam game feeds.', image: FALLBACK_IMAGE },
  };
  return pages[view];
}

type AiRadarTab = 'news' | 'offers' | 'student-pack';

function aiRadarTab(route: string, requestedTab: string): AiRadarTab | null {
  if (route === '/ai-news') return 'news';
  if (route === '/ai-offers') return 'offers';
  if (route === '/github-student-pack' || route === '/github-student-developer-pack') return 'student-pack';
  if (route !== '/ai-radar') return null;
  return requestedTab === 'offers' || requestedTab === 'student-pack' ? requestedTab : 'news';
}

function aiRadarMeta(tab: AiRadarTab, lang: 'ar' | 'en'): PageMeta {
  const pages: Record<AiRadarTab, PageMeta> = lang === 'ar' ? {
    news: { title: 'أخبار الذكاء الاصطناعي — رادار AI & Dev | PlayForge Hub', description: 'تابع أخبار الذكاء الاصطناعي الرسمية وأدوات المطورين وصنّاع الألعاب، ثم جرّب بناء لعبتك في استوديو PlayForge.', image: FALLBACK_IMAGE },
    offers: { title: 'عروض وأدوات AI المجانية — رادار المطورين | PlayForge Hub', description: 'اكتشف الخطط المجانية وأدوات الذكاء الاصطناعي للمبرمجين وصنّاع الألعاب مع روابط رسمية مباشرة.', image: FALLBACK_IMAGE },
    'student-pack': { title: 'باقة GitHub Student Developer Pack — PlayForge Hub', description: 'دليل عربي لمزايا GitHub Student Pack وأدوات البرمجة والسحابة وتطوير الألعاب للطلاب.', image: FALLBACK_IMAGE },
  } : {
    news: { title: 'Live AI News — AI & Dev Radar | PlayForge Hub', description: 'Follow official AI research, developer tools, and game-creator updates, then build your idea in PlayForge Studio.', image: FALLBACK_IMAGE },
    offers: { title: 'Free AI Offers & Creator Tools — PlayForge Hub', description: 'Explore free AI plans and creator tools for developers and game makers with direct official links.', image: FALLBACK_IMAGE },
    'student-pack': { title: 'GitHub Student Developer Pack — PlayForge Hub', description: 'A practical guide to GitHub Student Pack perks for coding, cloud, game development, and design.', image: FALLBACK_IMAGE },
  };
  return pages[tab];
}

function renderHtml(meta: PageMeta, canonical: string, lang: 'ar' | 'en'): string {
  const title = escapeHtml(cleanText(meta.title, 180));
  const description = escapeHtml(cleanText(meta.description, 400));
  const url = escapeHtml(canonical);
  const image = escapeHtml(safeImage(meta.image));
  const locale = lang === 'ar' ? 'ar_AR' : 'en_US';
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="PlayForge Hub">
<meta property="og:locale" content="${locale}"><meta property="og:title" content="${title}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}">
</head><body><main><h1>${title}</h1><p>${description}</p><a href="${url}">PlayForge Hub</a></main></body></html>`;
}

export default async function handler(request: OgMetaRequest, response: OgMetaResponse): Promise<void> {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Vary', 'User-Agent');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.status(405).send('Method Not Allowed');
    return;
  }

  const query = request.query ?? {};
  const rawRoute = first(query.route);
  const route = rawRoute.startsWith('/') && !rawRoute.startsWith('//') && rawRoute.length <= 512 && !/[?#\\]/.test(rawRoute)
    ? rawRoute.replace(/\/$/, '') || '/'
    : '/';
  const lang = first(query.lang) === 'en' ? 'en' : 'ar';
  const beatRaw = first(query.beat);
  const beat = /^\d{1,10}$/.test(beatRaw) ? Number(beatRaw) : null;
  const validBeat = beat !== null && Number.isSafeInteger(beat) && beat > 0 && beat <= 1_000_000_000 ? beat : null;
  const from = cleanText(first(query.from).replace(/[<>]/g, ''), 24).replace(/[^\p{L}\p{N}\s._-]/gu, '').trim();
  const radarTab = aiRadarTab(route, first(query.tab));
  const freeView = freeGamesView(route, first(query.tab));
  let meta: PageMeta;

  const playMatch = /^\/play\/([^/]+)$/.exec(route);
  const pcMatch = /^\/pc-game\/([^/]+)$/.exec(route);
  const mobileGameMatch = /^\/mobile-games\/([^/]+)$/.exec(route);
  const supportedRoute = SUPPORTED_STATIC_ROUTES.has(route)
    || Boolean(playMatch && safeSlug(playMatch[1]))
    || Boolean(pcMatch && safeSlug(pcMatch[1]))
    || Boolean(mobileGameMatch && safeSlug(mobileGameMatch[1]));
  if (!supportedRoute) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(404).send('Not Found');
    return;
  }
  if (playMatch && safeSlug(playMatch[1])) {
    try {
      meta = await gameMeta(safeSlug(playMatch[1]), lang, validBeat !== null, validBeat, from);
    } catch {
      meta = lang === 'ar' ? DEFAULT_AR : DEFAULT_EN;
    }
  } else if (pcMatch && safeSlug(pcMatch[1])) {
    try {
      meta = await pcGameMeta(safeSlug(pcMatch[1]), lang);
    } catch {
      meta = lang === 'ar' ? DEFAULT_AR : DEFAULT_EN;
    }
  } else if (mobileGameMatch && safeSlug(mobileGameMatch[1])) {
    meta = await mobileGameMeta(safeSlug(mobileGameMatch[1]), lang);
  } else if (route === '/weekly-jam') {
    try {
      meta = await weeklyJamMeta(lang);
    } catch {
      meta = staticMeta(route, lang);
    }
  } else if (radarTab) {
    meta = aiRadarMeta(radarTab, lang);
  } else if (freeView) {
    meta = freeGamesMeta(freeView, lang);
  } else {
    meta = staticMeta(route, lang);
  }

  const canonicalRoute = radarTab ? '/ai-radar' : freeView ? '/free-games' : route;
  const url = new URL(canonicalRoute, ORIGIN);
  if (radarTab) url.searchParams.set('tab', radarTab);
  if (freeView === 'deals' || freeView === 'updates') url.searchParams.set('tab', freeView);
  if (validBeat !== null && playMatch) url.searchParams.set('beat', String(validBeat));
  if (from && validBeat !== null && playMatch) url.searchParams.set('from', from);
  response.setHeader('Cache-Control', validBeat !== null ? CHALLENGE_CACHE : CRAWLER_CACHE);
  response.status(200).send(renderHtml(meta, url.href, lang));
}