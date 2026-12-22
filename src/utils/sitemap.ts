export type ManagedGameCatalog = 'web_arcade' | 'pc_official' | 'mobile_official';

export interface ManagedGameSitemapEntry {
  catalog: ManagedGameCatalog;
  slug: string;
}

export interface SitemapCatalogSlugs {
  webArcade: readonly string[];
  community: readonly string[];
  pcOfficial?: readonly string[];
  mobileOfficial?: readonly string[];
  visibleManagedGames?: readonly ManagedGameSitemapEntry[];
  hiddenManagedGames?: readonly ManagedGameSitemapEntry[];
}

const STATIC_PATHS = ['/', '/explore', '/web-arcade', '/pc-games', '/free-games', '/mobile-games', '/ai-radar', '/studio', '/daily-trivia', '/community'];
const DAILY_ARCADE_SLUGS = ['forge-prism', 'hexa-forge', 'neon-cipher', 'orbit-stack', 'circuit-pulse'];

function gamePath(slug: string): string {
  return `/game/${encodeURIComponent(slug)}`;
}

function catalogGamePath(catalog: ManagedGameCatalog, slug: string): string {
  if (catalog === 'pc_official') return `/pc-game/${encodeURIComponent(slug)}`;
  if (catalog === 'mobile_official') return `/mobile-games/${encodeURIComponent(slug)}`;
  return gamePath(slug);
}

export function collectSitemapPaths({
  webArcade,
  community,
  pcOfficial = [],
  mobileOfficial = [],
  visibleManagedGames = [],
  hiddenManagedGames = [],
}: SitemapCatalogSlugs): string[] {
  const paths = new Set([...STATIC_PATHS, ...DAILY_ARCADE_SLUGS.map((slug) => `/play/${slug}`)]);
  const staticCatalogsBySlug = new Map<string, Set<ManagedGameCatalog>>();

  const addStaticCatalogGames = (slugs: readonly string[], catalog: ManagedGameCatalog) => {
    for (const slug of slugs) {
      paths.add(catalogGamePath(catalog, slug));
      const catalogs = staticCatalogsBySlug.get(slug) ?? new Set<ManagedGameCatalog>();
      catalogs.add(catalog);
      staticCatalogsBySlug.set(slug, catalogs);
    }
  };

  addStaticCatalogGames(webArcade, 'web_arcade');
  addStaticCatalogGames(pcOfficial, 'pc_official');
  addStaticCatalogGames(mobileOfficial, 'mobile_official');
  for (const slug of [...community, ...DAILY_ARCADE_SLUGS]) paths.add(`/play/${encodeURIComponent(slug)}`);

  const hiddenCatalogsBySlug = new Map<string, Set<ManagedGameCatalog>>();
  for (const game of hiddenManagedGames) {
    const catalogs = hiddenCatalogsBySlug.get(game.slug) ?? new Set<ManagedGameCatalog>();
    catalogs.add(game.catalog);
    hiddenCatalogsBySlug.set(game.slug, catalogs);
  }

  for (const [slug, catalogs] of staticCatalogsBySlug) {
    const hiddenCatalogs = hiddenCatalogsBySlug.get(slug);
    if (hiddenCatalogs && [...catalogs].every((catalog) => hiddenCatalogs.has(catalog))) {
      for (const catalog of catalogs) paths.delete(catalogGamePath(catalog, slug));
    }
  }

  for (const game of visibleManagedGames) paths.add(catalogGamePath(game.catalog, game.slug));
  return [...paths].sort();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderSitemapXml(paths: readonly string[], origin: string): string {
  const urls = paths
    .map((pathname) => `  <url><loc>${escapeXml(new URL(pathname, `${origin}/`).href)}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
