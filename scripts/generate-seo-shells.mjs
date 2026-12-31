import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';

export const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
export const DEFAULT_IMAGE = `${CANONICAL_ORIGIN}/og-playforge.png?v=2`;
export const STATIC_PUBLIC_ROUTES = [
  '/explore',
  '/web-arcade',
  '/pc-games',
  '/mobile-games',
  '/free-games',
  '/developer-games',
  '/submit-game',
  '/daily-trivia',
  '/privacy',
  '/promote',
  '/developer-rights',
];

const RESERVED_SEGMENTS = new Set(['api', 'assets', 'index', 'robots.txt', 'sitemap.xml', 'sitemap-base.xml']);
const CATALOGS = ['web_arcade', 'pc_official', 'mobile_official'];
const STATIC_PAGE_META = {
  '/explore': {
    title: 'Explore Games — PlayForge Hub',
    description: 'Explore browser, PC, mobile, and developer games on PlayForge Hub.',
    collection: 'all',
  },
  '/web-arcade': {
    title: 'Browser Arcade — Free Web Games | PlayForge Hub',
    description: 'Browse curated browser games with direct links to every PlayForge Hub game page.',
    collection: 'web_arcade',
  },
  '/pc-games': {
    title: 'Official PC Games — PlayForge Hub',
    description: 'Browse PC games with direct links to official storefronts and PlayForge Hub game pages.',
    collection: 'pc_official',
  },
  '/mobile-games': {
    title: 'Mobile Games — PlayForge Hub',
    description: 'Discover mobile games with direct links to official stores and PlayForge Hub detail pages.',
    collection: 'mobile_official',
  },
  '/free-games': {
    title: 'Free Games — PlayForge Hub',
    description: 'Browse current limited-time free game offers from official stores on PlayForge Hub.',
  },
  '/developer-games': {
    title: 'Developer Games — PlayForge Hub',
    description: 'Discover games submitted by developers, with direct links to their PlayForge Hub pages.',
    collection: 'developer',
  },
  '/submit-game': {
    title: 'Submit Your Game — PlayForge Hub',
    description: 'Submit your game for review and share it with the PlayForge Hub community.',
  },
  '/daily-trivia': {
    title: 'Daily Gaming Trivia — PlayForge Hub',
    description: 'Play five daily gaming questions, earn XP, and keep your daily trivia streak.',
  },
  '/privacy': {
    title: 'Privacy Policy — PlayForge Hub',
    description: 'Read the PlayForge Hub privacy policy, including data use, retention, and account deletion.',
  },
  '/promote': {
    title: 'Request a Homepage Spotlight — PlayForge Hub',
    description: 'Request a review for one of five PlayForge Hub homepage spotlight slots for your game.',
  },
  '/developer-rights': {
    title: 'Developer Rights — PlayForge Hub',
    description: 'Contact PlayForge Hub to request a developer ownership review or ask about a game listing.',
  },
};

const CATEGORY_LABELS = [
  { key: 'action_adventure', en: 'Action & Adventure', ar: 'أكشن ومغامرات', aliases: ['action', 'adventure', 'shooter', 'fps', 'survival', 'horror', 'platformer', 'fighting', 'stealth', 'battle royale'] },
  { key: 'arcade_casual', en: 'Arcade & Casual', ar: 'أركيد وسرعة', aliases: ['arcade', 'arcade_io', 'casual', 'rhythm', 'io', 'clicker', 'idle', 'party', 'music', 'pc game'] },
  { key: 'puzzle_brain', en: 'Puzzle & Brain', ar: 'ألغاز وذكاء', aliases: ['puzzle', 'memory', 'quiz', 'trivia', 'word', 'logic', 'board', 'card', 'education'] },
  { key: 'strategy_rpg', en: 'Strategy & RPG', ar: 'استراتيجية وتقمص أدوار', aliases: ['rpg', 'strategy', 'tower defense', 'moba', 'simulation', 'management', 'sandbox', 'mmorpg', 'visual novel', 'fantasy'] },
  { key: 'sports_racing', en: 'Sports & Racing', ar: 'رياضة وسباقات', aliases: ['sports', 'football', 'soccer', 'racing', 'driving', 'drift', 'bike', 'flight'] },
];

function categoryToken(value) {
  return String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s_&.-]+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').trim();
}

export function getCategoryLabel(value) {
  const token = categoryToken(value);
  const category = CATEGORY_LABELS.find((entry) => [entry.key, entry.en, entry.ar, ...entry.aliases].some((alias) => categoryToken(alias) === token));
  return category?.en ?? (typeof value === 'string' && value.trim() ? value.trim() : 'Arcade & Casual');
}

export function cleanText(value, maximum = 2000) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximum)
    .trim();
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeJsonLd(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => ({
    '<': '\\u003c',
    '>': '\\u003e',
    '&': '\\u0026',
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
  })[character]);
}

export function truncateDescription(value, maximum = 160) {
  const text = cleanText(value, 4000);
  if (text.length <= maximum) return text;
  const shortened = text.slice(0, maximum - 1).replace(/\s+\S*$/, '').trim();
  return `${shortened || text.slice(0, maximum - 1).trimEnd()}…`;
}

function safeSlug(value) {
  return typeof value === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(value)
    && value !== '.' && value !== '..'
    && !RESERVED_SEGMENTS.has(value.toLowerCase());
}

export function normalizeSeoRoute(value) {
  if (typeof value !== 'string' || value.length > 512 || !value.startsWith('/') || value.startsWith('//') || /[?#\\\u0000-\u001f]/.test(value)) return null;
  let pathname;
  try {
    pathname = new URL(value, `${CANONICAL_ORIGIN}/`).pathname;
  } catch {
    return null;
  }
  if (pathname !== value || pathname === '/' || pathname.endsWith('/')) return null;
  if (STATIC_PUBLIC_ROUTES.includes(pathname)) return pathname;
  const parts = pathname.slice(1).split('/');
  if (parts.length !== 2 || !['game', 'pc-game', 'mobile-games', 'u'].includes(parts[0])) return null;
  let segment;
  try {
    segment = decodeURIComponent(parts[1]);
  } catch {
    return null;
  }
  if (segment.includes('/') || !safeSlug(segment)) return null;
  if (parts[0] === 'u' && !/^[a-z0-9_]{3,128}$/.test(segment)) return null;
  return `/${parts[0]}/${encodeURIComponent(segment)}`;
}

function normalizeCatalog(catalog) {
  if (catalog === 'web_arcade' || catalog === 'web') return 'web_arcade';
  if (catalog === 'pc_official' || catalog === 'pc') return 'pc_official';
  if (catalog === 'mobile_official' || catalog === 'mobile') return 'mobile_official';
  return null;
}

function getCatalogRoute(catalog, slug) {
  const safeCatalog = normalizeCatalog(catalog);
  if (!safeCatalog || !safeSlug(slug)) return null;
  const prefix = safeCatalog === 'web_arcade' ? 'game' : safeCatalog === 'pc_official' ? 'pc-game' : 'mobile-games';
  return `/${prefix}/${encodeURIComponent(slug)}`;
}

function firstString(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() ?? '';
}

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isDeveloperManagedRecord(row) {
  const payload = record(row.payload);
  const mobileGame = record(payload.mobileGame);
  return typeof payload.developerSubmissionId === 'string'
    || (typeof mobileGame.id === 'string' && mobileGame.id.startsWith('submission-'));
}

function hasArchivedMarker(row) {
  const payload = record(row.payload);
  return row.hidden === true || row.archived === true || payload.archived === true
    || ['pending', 'rejected', 'archived', 'hidden'].includes(String(payload.status ?? '').toLowerCase());
}

function normalizeGame(catalog, row, previous = null) {
  const slug = typeof row.slug === 'string' ? row.slug.trim() : previous?.slug;
  if (!safeSlug(slug)) return null;
  const payload = record(row.payload);
  const mobileGame = record(payload.mobileGame);
  const old = previous ?? {};
  const titleEn = cleanText(firstString(row.title_en, row.titleEn, row.title, old.titleEn, slug.replace(/[-_.]+/g, ' ')), 180);
  const titleAr = cleanText(firstString(row.title_ar, row.titleAr, row.title, old.titleAr, titleEn), 180);
  const descriptionEn = cleanText(firstString(row.summary_en, row.summaryEn, row.description, old.descriptionEn), 4000);
  const descriptionAr = cleanText(firstString(row.summary_ar, row.summaryAr, record(row.platform_meta).summary_ar, old.descriptionAr, descriptionEn), 4000);
  const tags = Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === 'string').map((tag) => cleanText(tag, 60)) : old.tags ?? [];
  const image = firstString(row.cover_url, row.coverUrl, row.cover_image_url, row.cover_image, row.image, old.image);
  const pricing = firstString(row.pricing, row.platform_meta?.pricing, payload.pricing, old.pricing).toLowerCase();
  return {
    catalog,
    slug,
    route: getCatalogRoute(catalog, slug),
    titleEn,
    titleAr,
    descriptionEn,
    descriptionAr,
    genre: cleanText(firstString(row.genre, old.genre), 120),
    developer: cleanText(firstString(row.developer, row.publisher, payload.developer, payload.publisher, mobileGame.developer, old.developer), 160),
    image,
    tags,
    pricing,
    origin: 'curated',
  };
}

function normalizeDeveloperGame(row, hiddenKeys) {
  if (!row || typeof row !== 'object' || Array.isArray(row) || hasArchivedMarker(row)) return null;
  if (typeof row.status === 'string' && row.status !== 'approved') return null;
  const route = normalizeSeoRoute(row.published_route);
  if (!route || !/^\/(?:game|pc-game|mobile-games)\//.test(route)) return null;
  const platform = String(row.platform ?? '').toLowerCase();
  const routePlatform = route.startsWith('/game/') ? 'web' : route.startsWith('/pc-game/') ? 'pc' : 'mobile';
  if (platform !== routePlatform) return null;
  const catalog = routePlatform === 'web' ? 'web_arcade' : routePlatform === 'pc' ? 'pc_official' : 'mobile_official';
  const slug = decodeURIComponent(route.split('/')[2]);
  if (hiddenKeys?.has(`${catalog}:${slug}`)) return null;
  const platformMeta = record(row.platform_meta);
  const tags = Array.isArray(row.tags) ? row.tags.filter((tag) => typeof tag === 'string') : [];
  return {
    route,
    catalog,
    slug,
    titleEn: cleanText(firstString(row.title, slug.replace(/[-_.]+/g, ' ')), 180),
    titleAr: cleanText(firstString(platformMeta.title_ar, row.title), 180),
    descriptionEn: cleanText(firstString(row.description), 4000),
    descriptionAr: cleanText(firstString(platformMeta.summary_ar, row.description), 4000),
    genre: cleanText(firstString(row.genre), 120),
    developer: cleanText(firstString(row.developer_name), 160),
    profileUsername: typeof row.profile_username === 'string' && /^[a-z0-9_]{3,128}$/.test(row.profile_username) ? row.profile_username : '',
    profileDisplayName: cleanText(firstString(row.profile_display_name, row.developer_name), 160),
    image: firstString(row.cover_image_url),
    tags,
    pricing: String(platformMeta.pricing ?? '').toLowerCase(),
    origin: 'developer',
  };
}

function normalizeHiddenRows(value) {
  if (!Array.isArray(value)) return null;
  return new Set(value.flatMap((row) => {
    const catalog = normalizeCatalog(row?.catalog);
    const slug = typeof row?.slug === 'string' ? row.slug : '';
    return catalog && safeSlug(slug) ? [`${catalog}:${slug}`] : [];
  }));
}

function isFreeGame(game) {
  return game.pricing === 'free' || game.tags.some((tag) => ['free', 'free to play', 'free-to-play'].includes(tag.toLowerCase()));
}

function safeImage(value) {
  if (typeof value !== 'string' || value.length > 2048) return DEFAULT_IMAGE;
  try {
    const url = new URL(value, `${CANONICAL_ORIGIN}/`);
    const decodedPath = decodeURIComponent(url.pathname).toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password
      || decodedPath.split('/').some((part) => part.endsWith('.svg'))
      || url.searchParams.get('format')?.toLowerCase() === 'svg') return DEFAULT_IMAGE;
    return url.href;
  } catch {
    return DEFAULT_IMAGE;
  }
}

function imageContentType(image) {
  const pathname = new URL(image).pathname.toLowerCase();
  if (pathname.endsWith('.png')) return 'image/png';
  if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) return 'image/jpeg';
  if (pathname.endsWith('.webp')) return 'image/webp';
  if (pathname.endsWith('.avif')) return 'image/avif';
  return null;
}

function getGameDescription(game) {
  const provided = cleanText(game.descriptionEn, 4000);
  const platform = game.catalog === 'web_arcade' ? 'browser' : game.catalog === 'pc_official' ? 'PC' : 'mobile';
  const fallback = game.catalog === 'web_arcade'
    ? `${game.titleEn} is a browser game in ${getCategoryLabel(game.genre)} on PlayForge Hub.`
    : `${game.titleEn} is a ${platform} game on PlayForge Hub.`;
  return truncateDescription(provided || fallback);
}

function getGameSchema(game, description, image) {
  const platform = game.catalog === 'web_arcade' ? 'Web Browser' : game.catalog === 'pc_official' ? 'PC' : 'Android, iOS, and mobile web';
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.titleEn,
    description,
    image,
    url: `${CANONICAL_ORIGIN}${game.route}`,
    applicationCategory: 'Game',
    gamePlatform: platform,
    genre: getCategoryLabel(game.genre),
    ...(isFreeGame(game) ? { offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } } : {}),
  };
}

function routePlatformLabel(catalog) {
  return catalog === 'web_arcade' ? 'Browser game' : catalog === 'pc_official' ? 'PC game' : 'Mobile game';
}

function buildGamePage(game, relatedGames = []) {
  const title = game.titleEn;
  const description = getGameDescription(game);
  const image = safeImage(game.image);
  const category = getCategoryLabel(game.genre);
  const platform = routePlatformLabel(game.catalog);
  const navRoute = game.origin === 'developer' ? '/developer-games' : game.catalog === 'web_arcade' ? '/web-arcade' : game.catalog === 'pc_official' ? '/pc-games' : '/mobile-games';
  const navTitle = game.origin === 'developer' ? 'Developer Games' : game.catalog === 'web_arcade' ? 'Browser Arcade' : game.catalog === 'pc_official' ? 'PC Games' : 'Mobile Games';
  const related = relatedGames.filter((item) => item.route !== game.route && item.genre === game.genre).slice(0, 5);
  const relatedHtml = related.length ? `<section class="seo-related"><h2>More ${escapeHtml(category)} games</h2><ul>${related.map((item) => `<li><a href="${escapeHtml(item.route)}">${escapeHtml(item.titleEn)}</a></li>`).join('')}</ul></section>` : '';
  const developerLine = game.developer ? `<p><strong>Developer:</strong> ${escapeHtml(game.developer)}</p>` : '';
  const profileLink = game.profileUsername
    ? `<a href="/u/${encodeURIComponent(game.profileUsername)}">View developer profile: ${escapeHtml(game.profileDisplayName || game.profileUsername)}</a>`
    : '';
  return {
    route: game.route,
    category: game.origin === 'developer' ? 'developerGames' : game.catalog === 'web_arcade' ? 'web' : game.catalog === 'pc_official' ? 'pc' : 'mobile',
    title: `${title} | PlayForge Hub`,
    description,
    image,
    structuredData: getGameSchema(game, description, image),
    bodyHtml: `<main class="seo-shell"><nav aria-label="Breadcrumb"><a href="${navRoute}">Browse ${navTitle}</a> <span aria-hidden="true">›</span> <a href="/">PlayForge Hub</a></nav><article class="seo-game"><h1>${escapeHtml(title)}</h1>${image !== DEFAULT_IMAGE ? `<img class="seo-cover" src="${escapeHtml(image)}" alt="${escapeHtml(title)} cover" loading="eager" decoding="async">` : ''}<p>${escapeHtml(description)}</p><p><strong>Platform:</strong> ${escapeHtml(platform)} · <strong>Category:</strong> ${escapeHtml(category)}</p>${developerLine}<p><a href="${escapeHtml(game.route)}">Open ${escapeHtml(title)} on PlayForge Hub</a></p>${profileLink ? `<p>${profileLink}</p>` : ''}${relatedHtml}</article></main>`,
  };
}

function buildCollectionPage(route, meta, games) {
  const list = games ?? [];
  const links = list.map((game) => `<li><a href="${escapeHtml(game.route)}">${escapeHtml(game.titleEn)}</a></li>`).join('');
  const moreLink = route === '/developer-games'
    ? '<p><a href="/submit-game">Submit a game</a> to the PlayForge Hub developer catalog.</p>'
    : '';
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: meta.title,
    description: meta.description,
    url: `${CANONICAL_ORIGIN}${route}`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: list.length,
      itemListElement: list.map((game, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: game.titleEn,
        url: `${CANONICAL_ORIGIN}${game.route}`,
      })),
    },
  };
  return {
    route,
    category: 'staticPages',
    ...meta,
    structuredData,
    bodyHtml: `<main class="seo-shell"><nav aria-label="Breadcrumb"><a href="/">PlayForge Hub</a></nav><h1>${escapeHtml(meta.title)}</h1><p>${escapeHtml(meta.description)}</p>${moreLink}${links ? `<ul class="seo-link-list">${links}</ul>` : '<p>Browse the PlayForge Hub catalog while the live game list loads.</p>'}</main>`,
  };
}

function buildStaticPage(route, meta) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: meta.title,
    description: meta.description,
    url: `${CANONICAL_ORIGIN}${route}`,
  };
  return {
    route,
    category: 'staticPages',
    ...meta,
    structuredData: schema,
    bodyHtml: `<main class="seo-shell"><nav aria-label="Breadcrumb"><a href="/">PlayForge Hub</a></nav><h1>${escapeHtml(meta.title)}</h1><p>${escapeHtml(meta.description)}</p><p><a href="/developer-games">Explore Developer Games</a> · <a href="/web-arcade">Browse Browser Arcade</a></p></main>`,
  };
}

function buildProfilePage(profile, games) {
  const displayName = profile.displayName || profile.username;
  const title = `${displayName} (@${profile.username}) — Developer Profile | PlayForge Hub`;
  const count = games.length;
  const description = `${displayName} has ${count} published ${count === 1 ? 'game' : 'games'} on PlayForge Hub.`;
  const links = games.map((game) => `<li><a href="${escapeHtml(game.route)}">${escapeHtml(game.titleEn)}</a> <span>— ${escapeHtml(routePlatformLabel(game.catalog))}</span></li>`).join('');
  const url = `${CANONICAL_ORIGIN}/u/${encodeURIComponent(profile.username)}`;
  return {
    route: `/u/${encodeURIComponent(profile.username)}`,
    category: 'profiles',
    title,
    description,
    image: DEFAULT_IMAGE,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      name: title,
      description,
      url,
      mainEntity: {
        '@type': 'Person',
        name: displayName,
        alternateName: `@${profile.username}`,
        url,
      },
    },
    bodyHtml: `<main class="seo-shell"><nav aria-label="Breadcrumb"><a href="/developer-games">Developer Games</a> <span aria-hidden="true">›</span> <a href="/">PlayForge Hub</a></nav><article><h1>${escapeHtml(displayName)} <span dir="ltr">(@${escapeHtml(profile.username)})</span></h1><p>${escapeHtml(description)}</p><h2>Published games</h2>${links ? `<ul class="seo-link-list">${links}</ul>` : '<p>No currently published games are listed on this profile.</p>'}</article></main>`,
  };
}

function serializeHtmlShell(baseHtml, page) {
  const canonical = `${CANONICAL_ORIGIN}${page.route}`;
  const title = escapeHtml(cleanText(page.title, 220));
  const description = escapeHtml(truncateDescription(page.description, 160));
  const image = escapeHtml(safeImage(page.image));
  const imageAlt = escapeHtml(image === DEFAULT_IMAGE ? 'PlayForge Hub — Indie Developer Games · Web Arcade' : cleanText(page.title, 180));
  const imageType = imageContentType(image);
  let html = baseHtml;
  html = html.replace(/<html\b([^>]*)>/i, (_match, rawAttributes) => {
    const attributes = rawAttributes.replace(/\s(?:lang|dir)=(?:"[^"]*"|'[^']*')/gi, '');
    return `<html${attributes} lang="en" dir="ltr">`;
  });
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${title}</title>`);

  const meta = (attribute, key, value) => {
    const tag = `<meta ${attribute}="${escapeHtml(key)}" content="${escapeHtml(value)}" />`;
    const pattern = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}=["']${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'])[^>]*>`, 'i');
    if (pattern.test(html)) html = html.replace(pattern, tag);
    else html = html.replace(/<\/head>/i, `${tag}\n</head>`);
  };
  const link = (rel, href) => {
    const tag = `<link rel="${escapeHtml(rel)}" href="${escapeHtml(href)}" />`;
    const pattern = new RegExp(`<link\\b(?=[^>]*\\brel=["']${rel}["'])[^>]*>`, 'i');
    if (pattern.test(html)) html = html.replace(pattern, tag);
    else html = html.replace(/<\/head>/i, `${tag}\n</head>`);
  };

  meta('name', 'robots', 'index, follow');
  meta('name', 'description', description);
  meta('property', 'og:type', page.ogType ?? 'website');
  meta('property', 'og:site_name', 'PlayForge Hub');
  meta('property', 'og:title', title);
  meta('property', 'og:description', description);
  meta('property', 'og:url', canonical);
  meta('property', 'og:image', image);
  meta('property', 'og:image:alt', imageAlt);
  meta('property', 'og:locale', 'en_US');
  meta('property', 'og:locale:alternate', 'ar_AR');
  if (image === escapeHtml(DEFAULT_IMAGE)) {
    meta('property', 'og:image:width', '1200');
    meta('property', 'og:image:height', '630');
  } else {
    html = html.replace(/<meta\b(?=[^>]*\bproperty=["']og:image:(?:width|height)["'])[^>]*>\s*/gi, '');
  }
  if (imageType) meta('property', 'og:image:type', imageType);
  else html = html.replace(/<meta\b(?=[^>]*\bproperty=["']og:image:type["'])[^>]*>\s*/i, '');
  meta('name', 'twitter:card', 'summary_large_image');
  meta('name', 'twitter:title', title);
  meta('name', 'twitter:description', description);
  meta('name', 'twitter:image', image);
  meta('name', 'twitter:image:alt', imageAlt);
  link('canonical', canonical);

  html = html.replace(/<script\b(?=[^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>\s*/gi, '');
  const ldJson = `<script type="application/ld+json">${serializeJsonLd(page.structuredData)}</script>`;
  html = html.replace(/<\/head>/i, `${ldJson}\n</head>`);
  const inlineStyle = `<style id="seo-shell-style">html,body{min-height:100%;margin:0;background:#09090b;color:#f4f4f5}.seo-shell{box-sizing:border-box;max-width:70rem;margin:0 auto;padding:clamp(1.25rem,4vw,3rem);line-height:1.65}.seo-shell a{color:#c4b5fd;text-decoration:underline;text-underline-offset:.2em}.seo-shell nav{margin-bottom:1.5rem;color:#a1a1aa}.seo-shell h1{font-size:clamp(1.75rem,4vw,2.5rem);line-height:1.15;margin:0 0 1rem}.seo-shell h2{font-size:1.2rem;margin:1.5rem 0 .5rem}.seo-shell p{max-width:68ch;color:#d4d4d8}.seo-cover{display:block;width:min(100%,48rem);max-height:24rem;object-fit:cover;border-radius:1rem;margin:1.5rem 0;border:1px solid #6d28d9}.seo-link-list{columns:2;column-gap:2rem;padding-inline-start:1.25rem}.seo-link-list li{break-inside:avoid;margin:.2rem 0}.seo-related{margin-top:1.5rem}@media(max-width:600px){.seo-link-list{columns:1}}</style>`;
  html = html.replace(/<\/head>/i, `${inlineStyle}\n</head>`);
  const rootPattern = /<div\s+id=["']root["']\s*>\s*<\/div>/i;
  if (!rootPattern.test(html)) throw new Error('Fresh Vite index must have an empty #root mount point.');
  html = html.replace(rootPattern, `<div id="root">${page.bodyHtml}</div>`);
  html = html.replace(/<body\b([^>]*)>/i, '<body$1 style="margin:0;background:#09090b;color:#f4f4f5">');
  return html;
}

function routesFromData({ staticGames, managedRows, hiddenRows, developerRows }) {
  const hiddenKeys = normalizeHiddenRows(hiddenRows);
  const gamesByKey = new Map();
  for (const [catalog, rows] of Object.entries(staticGames)) {
    for (const row of rows) {
      if (!row || typeof row !== 'object' || hasArchivedMarker(row)) continue;
      const game = normalizeGame(catalog, row);
      if (game) gamesByKey.set(`${catalog}:${game.slug}`, game);
    }
  }
  if (hiddenKeys) {
    for (const key of hiddenKeys) gamesByKey.delete(key);
    for (const row of Array.isArray(managedRows) ? managedRows : []) {
      const catalog = normalizeCatalog(row?.catalog);
      const slug = typeof row?.slug === 'string' ? row.slug.trim() : '';
      if (!catalog || !safeSlug(slug) || hasArchivedMarker(row) || isDeveloperManagedRecord(row)) continue;
      const key = `${catalog}:${slug}`;
      if (hiddenKeys.has(key)) {
        gamesByKey.delete(key);
        continue;
      }
      const game = normalizeGame(catalog, row, gamesByKey.get(key));
      if (game) gamesByKey.set(key, game);
    }
  }
  const curatedGames = [...gamesByKey.values()].filter((game) => game.route).sort((a, b) => a.route.localeCompare(b.route));
  const hidden = hiddenKeys ?? new Set();
  const developerGames = (Array.isArray(developerRows) ? developerRows : [])
    .map((row) => normalizeDeveloperGame(row, hidden))
    .filter(Boolean)
    .filter((game) => !gamesByKey.has(`${game.catalog}:${game.slug}`))
    .sort((a, b) => a.route.localeCompare(b.route));
  return { curatedGames, developerGames, hiddenKeys: hidden };
}

function buildProfileGroups(developerRows, developerGames, hiddenKeys) {
  const profiles = new Map();
  for (const row of Array.isArray(developerRows) ? developerRows : []) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || hasArchivedMarker(row)) continue;
    if (typeof row.status === 'string' && row.status !== 'approved') continue;
    const username = typeof row.profile_username === 'string' ? row.profile_username : '';
    const route = normalizeSeoRoute(row.published_route);
    if (!/^[a-z0-9_]{3,128}$/.test(username) || !route || !/^\/(?:game|pc-game|mobile-games)\//.test(route)) continue;
    const platform = route.startsWith('/game/') ? 'web' : route.startsWith('/pc-game/') ? 'pc' : 'mobile';
    const catalog = platform === 'web' ? 'web_arcade' : platform === 'pc' ? 'pc_official' : 'mobile_official';
    const slug = decodeURIComponent(route.split('/')[2]);
    if (hiddenKeys?.has(`${catalog}:${slug}`)) continue;
    if (!profiles.has(username)) {
      profiles.set(username, {
        username,
        displayName: cleanText(firstString(row.profile_display_name, row.developer_name, username), 160),
        games: [],
      });
    }
  }
  for (const game of developerGames) {
    if (!game.profileUsername) continue;
    const profile = profiles.get(game.profileUsername) ?? { username: game.profileUsername, displayName: game.profileDisplayName, games: [] };
    if (!profile.displayName && game.profileDisplayName) profile.displayName = game.profileDisplayName;
    profile.games.push(game);
    profiles.set(game.profileUsername, profile);
  }
  return [...profiles.values()].map((profile) => ({
    ...profile,
    games: profile.games.sort((a, b) => a.titleEn.localeCompare(b.titleEn)),
  })).sort((a, b) => a.username.localeCompare(b.username));
}

function buildPagePlan({ curatedGames, developerGames, profiles }) {
  const allGames = [...curatedGames, ...developerGames];
  const pages = new Map();
  for (const route of STATIC_PUBLIC_ROUTES) {
    const meta = STATIC_PAGE_META[route];
    const items = meta.collection === 'developer' ? developerGames
      : meta.collection === 'all' ? allGames
        : meta.collection ? curatedGames.filter((game) => game.catalog === meta.collection)
          : null;
    pages.set(route, meta.collection ? buildCollectionPage(route, meta, items) : buildStaticPage(route, meta));
  }
  for (const game of allGames) {
    if (pages.has(game.route)) continue;
    const related = allGames.filter((candidate) => candidate.catalog === game.catalog && candidate.genre === game.genre);
    pages.set(game.route, buildGamePage(game, related));
  }
  for (const profile of profiles) {
    const page = buildProfilePage(profile, profile.games);
    if (!pages.has(page.route)) pages.set(page.route, page);
  }
  return pages;
}

function routeOutputPath(distDir, route) {
  const normalized = normalizeSeoRoute(route);
  if (!normalized) throw new Error(`Refusing to generate unsafe SEO route: ${String(route)}`);
  const segments = normalized.slice(1).split('/');
  if (segments.length === 0 || RESERVED_SEGMENTS.has(segments[0].toLowerCase())) throw new Error(`SEO route collides with a reserved output path: ${normalized}`);
  const decodedSegments = segments.map((segment) => decodeURIComponent(segment));
  return path.join(distDir, ...decodedSegments.slice(0, -1), `${decodedSegments.at(-1)}.html`);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'));
}

async function fetchJson(fetchImpl, url, headers, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error(`Supabase request returned HTTP ${response.status}.`);
    const contentType = response.headers?.get?.('content-type') ?? '';
    if (contentType && !contentType.toLowerCase().includes('json')) throw new Error('Supabase returned a non-JSON response.');
    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error('Supabase returned an invalid row list.');
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSupabaseRows(fetchImpl, baseUrl, key, table, query, options = {}) {
  const all = [];
  const pageSize = 1000;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
    ...options.headers,
  };
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL(`${baseUrl}/rest/v1/${table}`);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    const rows = await fetchJson(fetchImpl, url.href, { ...headers, Range: `${offset}-${offset + pageSize - 1}` }, 6000);
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

async function fetchHiddenRows(fetchImpl, baseUrl, key) {
  const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/list_hidden_managed_game_slugs`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: '{}',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`Hidden slug lookup returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (!Array.isArray(payload)) throw new Error('Hidden slug lookup returned an invalid payload.');
  return payload;
}

async function loadLiveBuildRows({ env, fetchImpl }) {
  const rawUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!rawUrl || !key) return { managedRows: [], hiddenRows: null, developerRows: [], databaseAvailable: false };
  let baseUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') throw new Error('Supabase URL must use HTTPS.');
    baseUrl = parsed.href.replace(/\/$/, '');
  } catch {
    return { managedRows: [], hiddenRows: null, developerRows: [], databaseAvailable: false };
  }
  const [managedResult, hiddenResult, developerResult] = await Promise.allSettled([
    fetchSupabaseRows(fetchImpl, baseUrl, key, 'managed_games', {
      select: 'catalog,slug,title_en,title_ar,summary_en,summary_ar,genre,cover_url,payload,tags,hidden',
      catalog: 'in.(web_arcade,pc_official,mobile_official)',
      hidden: 'eq.false',
    }),
    fetchHiddenRows(fetchImpl, baseUrl, key),
    fetchSupabaseRows(fetchImpl, baseUrl, key, 'developer_published_game_cards', {
      select: 'developer_name,profile_username,profile_display_name,platform,title,description,genre,tags,cover_image_url,published_route,platform_meta,updated_at,approved_at',
    }),
  ]);
  const hiddenRows = hiddenResult.status === 'fulfilled' ? hiddenResult.value : null;
  const developerRows = hiddenRows && developerResult.status === 'fulfilled' ? developerResult.value : [];
  const managedRows = managedResult.status === 'fulfilled' ? managedResult.value : [];
  const databaseAvailable = managedResult.status === 'fulfilled' || (hiddenResult.status === 'fulfilled' && developerResult.status === 'fulfilled');
  if (!databaseAvailable) console.warn('Static SEO shells are using local catalogs because the public Supabase build-time reads were unavailable.');
  else if (hiddenRows === null) console.warn('Hidden-game data was unavailable; developer submissions were omitted from static SEO shells for visibility safety.');
  return { managedRows, hiddenRows, developerRows, databaseAvailable };
}

export async function generateSeoShells({ rootDir, env = {}, fetchImpl = globalThis.fetch } = {}) {
  if (!rootDir) throw new Error('rootDir is required to generate SEO shells.');
  const started = performance.now();
  const distDir = path.join(rootDir, 'dist');
  const baseHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
  if (!/<div\s+id=["']root["']\s*>\s*<\/div>/i.test(baseHtml)) {
    throw new Error('dist/index.html must remain the empty-root SPA fallback before SEO shell generation.');
  }
  const staticGames = {
    web_arcade: await readJson(path.join(rootDir, 'public', 'data', 'web-games.json')),
    pc_official: await readJson(path.join(rootDir, 'public', 'data', 'pc-games.json')),
    mobile_official: await readJson(path.join(rootDir, 'public', 'data', 'mobile-games.json')),
  };
  for (const catalog of CATALOGS) {
    if (!Array.isArray(staticGames[catalog])) throw new Error(`The local ${catalog} catalog is not an array.`);
  }
  const liveRows = await loadLiveBuildRows({ env, fetchImpl });
  const { curatedGames, developerGames } = routesFromData({ staticGames, ...liveRows });
  const profiles = buildProfileGroups(liveRows.developerRows, developerGames, liveRows.hiddenRows ? normalizeHiddenRows(liveRows.hiddenRows) : null);
  const pagePlan = buildPagePlan({ curatedGames, developerGames, profiles });
  const counts = { web: 0, pc: 0, mobile: 0, developerGames: 0, profiles: 0, staticPages: 0, total: pagePlan.size };
  for (const page of pagePlan.values()) counts[page.category] += 1;

  for (const [route, page] of pagePlan) {
    const outputPath = routeOutputPath(distDir, route);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, serializeHtmlShell(baseHtml, page), 'utf8');
  }
  return { counts, elapsedMs: Math.round(performance.now() - started), databaseAvailable: liveRows.databaseAvailable };
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(scriptDir, '..');
  const env = { ...loadEnv('production', rootDir, ''), ...process.env };
  const result = await generateSeoShells({ rootDir, env });
  const { counts } = result;
  console.log(`Generated SEO shells: Web ${counts.web}, PC ${counts.pc}, Mobile ${counts.mobile}, Developer Games ${counts.developerGames}, Profiles ${counts.profiles}, Static pages ${counts.staticPages}; total ${counts.total} (${result.elapsedMs} ms).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error('Failed to generate static SEO shells:', error);
    process.exitCode = 1;
  });
}