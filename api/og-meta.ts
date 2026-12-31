interface OgMetaRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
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
  ogType?: 'website';
  robots?: string;
  structuredData?: RecordValue;
  bodyHtml?: string;
}

const ORIGIN = 'https://www.playforgehub.me';
const FALLBACK_IMAGE = `${ORIGIN}/og-playforge.png?v=2`;
const FALLBACK_IMAGE_ALT = 'PlayForge Hub — Indie Developer Games · Web Arcade';
const CRAWLER_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600';
const CHALLENGE_CACHE = 'public, s-maxage=30, stale-while-revalidate=60';
const SUPPORTED_STATIC_ROUTES = new Set([
  '/', '/daily-trivia', '/free-games', '/mobile-games', '/pc-games', '/web-arcade', '/explore', '/developer-games', '/submit-game',
]);
const DEFAULT_EN: PageMeta = {
  title: 'PlayForge Hub — Indie Developer Games, Web Arcade & Official Games',
  description: 'Discover indie developer games, play instant web arcade titles, browse free official games & mobile picks, or submit your own game on PlayForge Hub.',
  image: FALLBACK_IMAGE,
};
const DEFAULT_AR: PageMeta = {
  title: 'PlayForge Hub — ألعاب المطورين المستقلين وصالة المتصفح والألعاب الرسمية',
  description: 'اكتشف ألعاب المطورين المستقلين، والعب ألعاب المتصفح الفورية، وتابع المجانيات الرسمية وألعاب الهاتف، أو أضف لعبتك على PlayForge Hub.',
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
    const url = new URL(value, `${ORIGIN}/`);
    const imagePath = decodeURIComponent(url.pathname).toLowerCase();
    const isSvg = imagePath.split('/').some((segment) => segment.endsWith('.svg'))
      || url.searchParams.get('format')?.toLowerCase() === 'svg';
    if (url.protocol !== 'https:' || url.username || url.password || isSvg) return FALLBACK_IMAGE;
    return url.href;
  } catch {
    return FALLBACK_IMAGE;
  }
}

function imageContentType(image: string): string | null {
  const path = new URL(image).pathname.toLowerCase();
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.avif')) return 'image/avif';
  return null;
}

function safeSlug(value: string): string {
  return /^[a-z0-9][a-z0-9._-]{0,119}$/i.test(value) && value !== '.' && value !== '..' ? value : '';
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
    // Community game metadata falls back if Supabase is unavailable.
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
  let gameFound = false;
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
      gameFound = true;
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
        gameFound = true;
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
        gameFound = true;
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
  if (!gameFound) {
    try {
      const route = `/pc-game/${slug}`;
      const rows = await querySupabase('developer_published_game_cards', {
        published_route: `eq.${route}`,
        select: 'title,description,cover_image_url,platform,published_route,platform_meta',
        limit: '1',
      });
      const game = rows.find((row) => isRecord(row) && row.published_route === route && row.platform === 'pc');
      if (isRecord(game)) {
        const platformMeta = isRecord(game.platform_meta) ? game.platform_meta : {};
        title = valueFrom(platformMeta, lang === 'ar' ? 'title_ar' : 'title_en') || valueFrom(game, 'title') || title;
        description = valueFrom(platformMeta, lang === 'ar' ? 'summary_ar' : 'summary_en') || valueFrom(game, 'description') || description;
        image = safeImage(game.cover_image_url);
        gameFound = true;
      }
    } catch {
      // An unavailable or unpublished developer submission must remain a non-indexable fallback.
    }
  }
  return {
    title: `${title} — ${lang === 'ar' ? 'ألعاب PC الرسمية' : 'Official PC Games'} | PlayForge Hub`,
    description: `${description} · PlayForge Hub`,
    image: image || fallback.image,
    ...(!gameFound ? { robots: 'noindex, nofollow' } : {}),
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
        databaseEntryFound = true;
        title = valueFrom(entry, 'title') || title;
        description = valueFrom(entry, lang === 'ar' ? 'summary_ar' : 'summary_en', 'summary_en', 'summary_ar') || description;
        image = safeImage(entry.coverUrl);
      }
    }
  } catch {
    // Keep the bilingual fallback for missing or unavailable entries.
  }
  if (!databaseEntryFound) {
    try {
      const route = `/mobile-games/${slug}`;
      const rows = await querySupabase('developer_published_game_cards', {
        published_route: `eq.${route}`,
        select: 'title,description,cover_image_url,platform,published_route,platform_meta',
        limit: '1',
      });
      const game = rows.find((row) => isRecord(row) && row.published_route === route && row.platform === 'mobile');
      if (isRecord(game)) {
        const platformMeta = isRecord(game.platform_meta) ? game.platform_meta : {};
        title = valueFrom(platformMeta, lang === 'ar' ? 'title_ar' : 'title_en') || valueFrom(game, 'title') || title;
        description = valueFrom(platformMeta, lang === 'ar' ? 'summary_ar' : 'summary_en') || valueFrom(game, 'description') || description;
        image = safeImage(game.cover_image_url);
        databaseEntryFound = true;
      }
    } catch {
      // An unavailable or unpublished developer submission must remain a non-indexable fallback.
    }
  }
  const missingMetadata = !databaseEntryFound ? { robots: 'noindex, nofollow' as const } : {};
  return lang === 'ar'
    ? {
      title: title ? `${title} — ألعاب الهاتف | PlayForge Hub` : 'ألعاب الهاتف — PlayForge Hub',
      description,
      image,
      ...missingMetadata,
    }
    : {
      title: title ? `${title} — Mobile Games | PlayForge Hub` : 'Mobile Games — PlayForge Hub',
      description,
      image,
      ...missingMetadata,
    };
}

interface WebCatalogGame {
  slug: string;
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  genre: string;
  cover: string;
  freeToPlay: boolean;
}

function categoryLabel(genre: string, lang: 'ar' | 'en'): string {
  const value = genre.trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (/action|adventure|shooter|fps|survival|horror|platformer|fighting|أكشن|مغامرات|تصويب/.test(value)) {
    return lang === 'ar' ? 'أكشن ومغامرات' : 'Action & Adventure';
  }
  if (/puzzle|memory|quiz|trivia|word|logic|board|card|ألغاز|ذكاء|ذاكرة/.test(value)) {
    return lang === 'ar' ? 'ألغاز وذكاء' : 'Puzzle & Brain';
  }
  if (/rpg|strategy|tower defense|moba|simulation|management|sandbox|استراتيجي|تقمص|محاكاة/.test(value)) {
    return lang === 'ar' ? 'استراتيجية وتقمص أدوار' : 'Strategy & RPG';
  }
  if (/sports|football|soccer|racing|driving|drift|bike|رياضة|سباق|قيادة/.test(value)) {
    return lang === 'ar' ? 'رياضة وسباقات' : 'Sports & Racing';
  }
  return lang === 'ar' ? 'أركيد وسرعة' : 'Arcade & Casual';
}

function isDeveloperManagedRecord(row: RecordValue): boolean {
  const payload = isRecord(row.payload) ? row.payload : {};
  const mobileGame = isRecord(payload.mobileGame) ? payload.mobileGame : {};
  return typeof payload.developerSubmissionId === 'string'
    || (typeof mobileGame.id === 'string' && mobileGame.id.startsWith('submission-'));
}

function mapWebCatalogGame(row: RecordValue): WebCatalogGame | null {
  const slug = typeof row.slug === 'string' ? safeSlug(row.slug) : '';
  if (!slug) return null;
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const payload = isRecord(row.payload) ? row.payload : {};
  const freeToPlay = row.is_free === true
    || row.pricing === 'free'
    || payload.pricing === 'free'
    || tags.some((tag) => typeof tag === 'string' && tag.toLowerCase() === 'free');
  return {
    slug,
    titleEn: valueFrom(row, 'title_en', 'title') || slug.replace(/[-_.]/g, ' '),
    titleAr: valueFrom(row, 'title_ar') || valueFrom(row, 'title_en', 'title') || slug.replace(/[-_.]/g, ' '),
    summaryEn: valueFrom(row, 'summary_en', 'description'),
    summaryAr: valueFrom(row, 'summary_ar', 'summary_en', 'description'),
    genre: valueFrom(row, 'genre', 'category'),
    cover: valueFrom(row, 'cover_url', 'coverUrl', 'cover_image_url'),
    freeToPlay,
  };
}

function cleanWebDescription(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value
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
  return cleanText(text, 2000);
}

async function hiddenManagedWebSlugs(): Promise<Set<string> | null> {
  const credentials = getSupabaseCredentials();
  if (!credentials) return new Set();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${credentials.baseUrl}/rest/v1/rpc/list_hidden_managed_game_slugs`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        apikey: credentials.key,
        Authorization: `Bearer ${credentials.key}`,
      },
      body: '{}',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return null;
    return new Set(rows.flatMap((row) => isRecord(row) && row.catalog === 'web_arcade' && typeof row.slug === 'string'
      ? [safeSlug(row.slug)]
      : []).filter(Boolean));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function curatedWebCatalog(): Promise<WebCatalogGame[]> {
  const [staticResult, managedResult, hidden] = await Promise.all([
    fetchJson(`${ORIGIN}/data/web-games.json`).catch(() => []),
    querySupabase('managed_games', {
      catalog: 'eq.web_arcade',
      hidden: 'eq.false',
      select: 'catalog,slug,title_en,title_ar,summary_en,summary_ar,genre,cover_url,payload,tags',
    }).catch(() => []),
    hiddenManagedWebSlugs(),
  ]);
  const bySlug = new Map<string, WebCatalogGame>();
  if (Array.isArray(staticResult) && hidden !== null) {
    for (const row of staticResult) {
      if (!isRecord(row) || row.hidden === true) continue;
      const game = mapWebCatalogGame(row);
      if (game) bySlug.set(game.slug, game);
    }
  }
  if (Array.isArray(managedResult)) {
    for (const row of managedResult) {
      if (!isRecord(row) || row.catalog !== 'web_arcade' || isDeveloperManagedRecord(row)) continue;
      const game = mapWebCatalogGame(row);
      if (game) bySlug.set(game.slug, game);
    }
  }
  for (const slug of hidden ?? []) bySlug.delete(slug);
  return [...bySlug.values()].sort((left, right) => left.slug.localeCompare(right.slug));
}

function truncateDescription(value: string, maximum = 160): string {
  const clean = cleanWebDescription(value);
  if (clean.length <= maximum) return clean;
  const clipped = clean.slice(0, maximum - 1).replace(/\s+\S*$/, '').trim();
  return `${clipped || clean.slice(0, maximum - 1).trimEnd()}…`;
}

function webGameMetadata(game: WebCatalogGame, lang: 'ar' | 'en', relatedGames: WebCatalogGame[]): PageMeta {
  const title = cleanText(cleanWebDescription(lang === 'ar' ? game.titleAr : game.titleEn), 180)
    || cleanText(cleanWebDescription(game.titleEn), 180)
    || 'Web Game';
  const category = categoryLabel(cleanWebDescription(game.genre), lang);
  const supplied = cleanWebDescription(lang === 'ar' ? game.summaryAr : game.summaryEn);
  const fallback = lang === 'ar'
    ? `${title} لعبة متصفح مجانية من تصنيف ${category} على PlayForge Hub.`
    : `${title} is a free browser game in ${category} on PlayForge Hub.`;
  const description = truncateDescription(supplied || fallback);
  const image = safeImage(game.cover);
  const canonical = `${ORIGIN}/game/${encodeURIComponent(game.slug)}`;
  const related = relatedGames
    .filter((candidate) => candidate.slug !== game.slug && candidate.genre === game.genre)
    .slice(0, 6);
  const relatedHtml = related.length
    ? `<section><h2>${lang === 'ar' ? 'ألعاب متصفح ذات صلة' : 'Related browser games'}</h2><ul>${related.map((candidate) => {
      const relatedTitle = cleanText(cleanWebDescription(lang === 'ar' ? candidate.titleAr : candidate.titleEn), 160)
        || cleanText(cleanWebDescription(candidate.titleEn), 160);
      return `<li><a href="${ORIGIN}/game/${encodeURIComponent(candidate.slug)}">${escapeHtml(relatedTitle)}</a></li>`;
    }).join('')}</ul></section>`
    : '';
  const structuredData: RecordValue = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: title,
    description,
    image,
    url: canonical,
    applicationCategory: 'Game',
    gamePlatform: 'Web Browser',
    operatingSystem: 'Any (Web Browser)',
    ...(game.genre ? { genre: cleanText(cleanWebDescription(game.genre), 80) } : {}),
    inLanguage: lang,
    ...(game.freeToPlay ? { offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } } : {}),
  };
  return {
    title: lang === 'ar' ? `${title} — لعبة متصفح مجانية | PlayForge Hub` : `${title} — Free Browser Game | PlayForge Hub`,
    description,
    image,
    ogType: 'website',
    structuredData,
    bodyHtml: `<article><nav><a href="${ORIGIN}/web-arcade">${lang === 'ar' ? 'صالة المتصفح' : 'Browser Arcade'}</a></nav><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p><p>${escapeHtml(category)} · ${lang === 'ar' ? 'لعبة متصفح' : 'Web Browser Game'}</p>${relatedHtml}</article>`,
  };
}

async function webGameMeta(slug: string, lang: 'ar' | 'en'): Promise<PageMeta | null> {
  const games = await curatedWebCatalog();
  const curated = games.find((game) => game.slug === slug);
  if (curated) {
    return webGameMetadata(curated, lang, games.filter((game) => game.genre === curated.genre));
  }

  try {
    const route = `/game/${slug}`;
    const rows = await querySupabase('developer_published_game_cards', {
      published_route: `eq.${route}`,
      select: 'title,description,genre,cover_image_url,platform,published_route,platform_meta',
      limit: '1',
    });
    const row = rows.find((candidate) => isRecord(candidate) && candidate.published_route === route && candidate.platform === 'web');
    if (isRecord(row)) {
      const platformMeta = isRecord(row.platform_meta) ? row.platform_meta : {};
      const developerGame = mapWebCatalogGame({
        slug,
        title_en: row.title,
        title_ar: platformMeta.title_ar,
        summary_en: row.description,
        summary_ar: platformMeta.summary_ar,
        genre: row.genre,
        cover_image_url: row.cover_image_url,
      });
      if (developerGame) return webGameMetadata(developerGame, lang, []);
    }
  } catch {
    // Keep unavailable developer projections from breaking public crawler metadata.
  }
  return null;
}

async function webArcadeListingMeta(lang: 'ar' | 'en'): Promise<PageMeta> {
  const games = await curatedWebCatalog();
  const title = lang === 'ar' ? 'صالة المتصفح — ألعاب مجانية أونلاين | PlayForge Hub' : 'Browser Arcade — Free Web Games | PlayForge Hub';
  const description = lang === 'ar'
    ? 'تصفح ألعاب متصفح مجانية مختارة، مع تصنيفات وروابط مباشرة إلى صفحات ألعاب PlayForge Hub.'
    : 'Browse curated free browser games by category, with direct links to every PlayForge Hub game page.';
  const links = games.map((game) => {
    const gameTitle = cleanText(cleanWebDescription(lang === 'ar' ? game.titleAr : game.titleEn), 160)
      || cleanText(cleanWebDescription(game.titleEn), 160);
    return `<li><a href="${ORIGIN}/game/${encodeURIComponent(game.slug)}">${escapeHtml(gameTitle)}</a></li>`;
  }).join('');
  return {
    title,
    description,
    image: FALLBACK_IMAGE,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: `${ORIGIN}/web-arcade`,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: games.length,
        itemListElement: games.map((game, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: cleanText(cleanWebDescription(lang === 'ar' ? game.titleAr : game.titleEn), 160) || game.titleEn,
          url: `${ORIGIN}/game/${encodeURIComponent(game.slug)}`,
        })),
      },
    },
    bodyHtml: `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p><ul>${links}</ul>`,
  };
}

function staticMeta(route: string, lang: 'ar' | 'en'): PageMeta {
  const arabic = lang === 'ar';
  const pages: Record<string, PageMeta> = {
    '/daily-trivia': {
      title: arabic ? 'الأسئلة اليومية — PlayForge Hub' : 'Daily Gaming Trivia — PlayForge Hub',
      description: arabic ? 'اختبار يومي من خمسة أسئلة عن الألعاب، مع نتائج فورية ونقاط XP وسلسلة يومية.' : 'Five daily gaming questions with instant results, XP, and a daily streak.',
      image: FALLBACK_IMAGE,
    },
    '/pc-games': {
      title: arabic ? 'ألعاب PC الرسمية — PlayForge Hub' : 'Official PC Games — PlayForge Hub',
      description: arabic ? 'تصفح ألعاب الكمبيوتر مع روابط مباشرة وآمنة إلى المتاجر الرسمية.' : 'Browse PC games with direct, safe links to official storefronts.',
      image: FALLBACK_IMAGE,
    },
    '/web-arcade': {
      title: arabic ? 'صالة المتصفح — ألعاب مجانية أونلاين | PlayForge Hub' : 'Browser Arcade — Free Web Games | PlayForge Hub',
      description: arabic ? 'تصفح ألعاب متصفح مجانية مختارة، مع تصنيفات وروابط مباشرة إلى صفحات ألعاب PlayForge Hub.' : 'Browse curated free browser games by category, with direct links to every PlayForge Hub game page.',
      image: FALLBACK_IMAGE,
    },
    '/free-games': {
      title: arabic ? 'ألعاب مجانية — PlayForge Hub' : 'Free Games — PlayForge Hub',
      description: arabic ? 'اكتشف أحدث عروض الألعاب المجانية من المتاجر الرسمية وألعاب الكمبيوتر المجانية باستمرار.' : 'Browse current limited-time free game offers from official stores and explore free-to-play PC games.',
      image: FALLBACK_IMAGE,
    },
    '/mobile-games': {
      title: arabic ? 'ألعاب الهاتف — PlayForge Hub' : 'Mobile Games — PlayForge Hub',
      description: arabic ? 'اكتشف ألعاب الهاتف بروابط مباشرة من Google Play وApp Store وألعاب لمس تعمل في متصفح الهاتف.' : 'Discover mobile games with direct Google Play and App Store links, plus touch games that run in your browser.',
      image: FALLBACK_IMAGE,
    },
    '/developer-games': {
      title: arabic ? 'ألعاب المطورين — PlayForge Hub' : 'Developer Games — PlayForge Hub',
      description: arabic ? 'اكتشف ألعاباً أرسلها مطوروها بروابط مباشرة إلى المواقع والمتاجر الرسمية.' : 'Discover developer-submitted games with direct links to official websites and stores.',
      image: FALLBACK_IMAGE,
    },
    '/submit-game': {
      title: arabic ? 'أضف لعبتك — PlayForge Hub' : 'Submit Your Game — PlayForge Hub',
      description: arabic ? 'أرسل لعبتك الرسمية للمراجعة واعرضها على PlayForge Hub.' : 'Submit your game for review and showcase it on PlayForge Hub.',
      image: FALLBACK_IMAGE,
    },
  };
  return pages[route] ?? (arabic ? DEFAULT_AR : DEFAULT_EN);
}

function renderHtml(meta: PageMeta, canonical: string, lang: 'ar' | 'en'): string {
  const title = escapeHtml(cleanText(meta.title, 180));
  const description = escapeHtml(cleanText(meta.description, 400));
  const url = escapeHtml(canonical);
  const safeImageUrl = safeImage(meta.image);
  const image = escapeHtml(safeImageUrl);
  const imageType = imageContentType(safeImageUrl);
  const isFallbackImage = safeImageUrl === FALLBACK_IMAGE;
  const imageAlt = escapeHtml(isFallbackImage ? FALLBACK_IMAGE_ALT : title);
  const imageDimensions = isFallbackImage
    ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
    : '';
  const imageTypeMeta = imageType ? `<meta property="og:image:type" content="${imageType}">` : '';
  const robots = escapeHtml(meta.robots ?? 'index, follow');
  const locale = lang === 'ar' ? 'ar_AR' : 'en_US';
  const structuredData = meta.structuredData
    ? `<script type="application/ld+json">${JSON.stringify(meta.structuredData).replace(/</g, '\\u003c')}</script>`
    : '';
  const body = meta.bodyHtml ?? `<h1>${title}</h1><p>${description}</p><a href="${url}">PlayForge Hub</a>`;
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}"><meta name="robots" content="${robots}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${meta.ogType ?? 'website'}"><meta property="og:site_name" content="PlayForge Hub">
<meta property="og:locale" content="${locale}"><meta property="og:title" content="${title}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">${imageTypeMeta}${imageDimensions}<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="${imageAlt}">
${structuredData}
</head><body><main>${body}</main></body></html>`;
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
  const requestedRoute = rawRoute.startsWith('/') && !rawRoute.startsWith('//') && rawRoute.length <= 512 && !/[?#\\]/.test(rawRoute)
    ? rawRoute.replace(/\/$/, '') || '/'
    : '/';
  const route = requestedRoute === '/pc-deals' || requestedRoute === '/steam-updates' ? '/free-games' : requestedRoute;
  const acceptLanguage = first(request.headers?.['accept-language']).toLowerCase();
  const requestedLanguage = first(query.lang).toLowerCase();
  const lang = requestedLanguage === 'en' || (!requestedLanguage && /^en(?:-|,|$)/.test(acceptLanguage)) ? 'en' : 'ar';
  const beatRaw = first(query.beat);
  const beat = /^\d{1,10}$/.test(beatRaw) ? Number(beatRaw) : null;
  const validBeat = beat !== null && Number.isSafeInteger(beat) && beat > 0 && beat <= 1_000_000_000 ? beat : null;
  const from = cleanText(first(query.from).replace(/[<>]/g, ''), 24).replace(/[^\p{L}\p{N}\s._-]/gu, '').trim();
  let meta: PageMeta;

  const playMatch = /^\/play\/([^/]+)$/.exec(route);
  const webGameMatch = /^\/game\/([^/]+)$/.exec(route);
  const pcMatch = /^\/pc-game\/([^/]+)$/.exec(route);
  const mobileGameMatch = /^\/mobile-games\/([^/]+)$/.exec(route);
  const supportedRoute = SUPPORTED_STATIC_ROUTES.has(route)
    || Boolean(playMatch && safeSlug(playMatch[1]))
    || Boolean(webGameMatch && safeSlug(webGameMatch[1]))
    || Boolean(pcMatch && safeSlug(pcMatch[1]))
    || Boolean(mobileGameMatch && safeSlug(mobileGameMatch[1]));
  if (!supportedRoute) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    response.status(404).send('Not Found');
    return;
  }
  let responseStatus = 200;
  if (playMatch && safeSlug(playMatch[1])) {
    try {
      meta = await gameMeta(safeSlug(playMatch[1]), lang, validBeat !== null, validBeat, from);
      if (validBeat === null) meta.robots = 'noindex, follow';
    } catch {
      meta = lang === 'ar' ? DEFAULT_AR : DEFAULT_EN;
      meta.robots = 'noindex, nofollow';
    }
  } else if (webGameMatch && safeSlug(webGameMatch[1])) {
    try {
      const webMeta = await webGameMeta(safeSlug(webGameMatch[1]), lang);
      if (webMeta) meta = webMeta;
      else {
        meta = { ...staticMeta('/web-arcade', lang), robots: 'noindex, nofollow' };
        responseStatus = 404;
      }
    } catch {
      meta = { ...(lang === 'ar' ? DEFAULT_AR : DEFAULT_EN), robots: 'noindex, nofollow' };
      responseStatus = 503;
    }
  } else if (pcMatch && safeSlug(pcMatch[1])) {
    try {
      meta = await pcGameMeta(safeSlug(pcMatch[1]), lang);
      if (meta.robots) responseStatus = 404;
    } catch {
      meta = { ...(lang === 'ar' ? DEFAULT_AR : DEFAULT_EN), robots: 'noindex, nofollow' };
      responseStatus = 503;
    }
  } else if (mobileGameMatch && safeSlug(mobileGameMatch[1])) {
    try {
      meta = await mobileGameMeta(safeSlug(mobileGameMatch[1]), lang);
      if (meta.robots) responseStatus = 404;
    } catch {
      meta = { ...(lang === 'ar' ? DEFAULT_AR : DEFAULT_EN), robots: 'noindex, nofollow' };
      responseStatus = 503;
    }
  } else if (route === '/web-arcade') {
    try {
      meta = await webArcadeListingMeta(lang);
    } catch {
      meta = { ...staticMeta(route, lang), robots: 'noindex, nofollow' };
    }
  } else {
    meta = staticMeta(route, lang);
  }

  const url = new URL(route, ORIGIN);
  if (validBeat !== null && playMatch) url.searchParams.set('beat', String(validBeat));
  if (from && validBeat !== null && playMatch) url.searchParams.set('from', from);
  response.setHeader('Cache-Control', validBeat !== null ? CHALLENGE_CACHE : CRAWLER_CACHE);
  if (meta.robots) response.setHeader('X-Robots-Tag', meta.robots);
  response.status(responseStatus).send(renderHtml(meta, url.href, lang));
}