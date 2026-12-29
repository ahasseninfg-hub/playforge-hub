import type { ManagedGameCatalog } from '../types';
import type { HeroSlide } from '../components/HeroShowcase';

export type HeroPlacementTarget = 'homepage' | 'section';

export interface GameHeroPlacement {
  catalog: ManagedGameCatalog;
  slug: string;
  placement: HeroPlacementTarget;
  display_order: number;
}

export interface HeroCatalogGame {
  id?: string;
  catalog: ManagedGameCatalog;
  slug: string;
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  coverUrl: string;
  genre: string;
  tags: string[];
  rating?: number;
  duration?: string;
  playUrl?: string;
  route: string;
  hidden?: boolean;
  developerSubmitted?: boolean;
}

export interface HeroGameSelection {
  games: HeroCatalogGame[];
  fallback: boolean;
}

function safePlayUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function heroGamesToSlides(
  games: readonly HeroCatalogGame[],
  language: 'ar' | 'en',
  kicker: string,
  primaryLabel: string,
  secondaryLabel: string,
): HeroSlide[] {
  return games.map((game) => {
    const playUrl = safePlayUrl(game.playUrl);
    return {
      id: `hero-${game.catalog}-${game.slug}`,
      title: language === 'ar' ? game.titleAr : game.titleEn,
      imageSrc: game.coverUrl,
      genre: game.genre,
      tags: game.tags,
      kicker: `${kicker} · ${game.genre}`,
      tagline: language === 'ar' ? game.summaryAr : game.summaryEn,
      metaSegments: [
        ...game.tags.slice(0, 2),
        ...(game.duration ? [game.duration] : []),
        ...(typeof game.rating === 'number' ? [`★ ${game.rating.toFixed(1)}`] : []),
      ],
      primaryLabel,
      primaryHref: playUrl ?? game.route,
      ...(playUrl ? { secondaryLabel, secondaryHref: game.route } : {}),
    };
  });
}

export function getGameHeroPlacement(
  placements: readonly GameHeroPlacement[],
  catalog: ManagedGameCatalog,
  slug: string,
  placement: HeroPlacementTarget,
): GameHeroPlacement | undefined {
  return placements.find((item) => item.catalog === catalog && item.slug === slug && item.placement === placement);
}

export function selectHeroGames(
  games: readonly HeroCatalogGame[],
  placements: readonly GameHeroPlacement[],
  placement: HeroPlacementTarget,
  catalog?: ManagedGameCatalog,
  fallbackLimit = 5,
): HeroGameSelection {
  const eligible = games.filter((game) => !game.hidden && (!catalog || game.catalog === catalog));
  const explicit = eligible
    .map((game) => ({ game, placement: getGameHeroPlacement(placements, game.catalog, game.slug, placement) }))
    .filter((entry): entry is { game: HeroCatalogGame; placement: GameHeroPlacement } => Boolean(entry.placement))
    .sort((a, b) => a.placement.display_order - b.placement.display_order || a.game.slug.localeCompare(b.game.slug));

  if (explicit.length > 0) return { games: explicit.map(({ game }) => game), fallback: false };

  const limit = Math.max(0, Math.min(5, Math.floor(fallbackLimit)));
  const fallbackGames = eligible.filter((game) => !game.developerSubmitted).sort((a, b) =>
    Number(Boolean(b.coverUrl)) - Number(Boolean(a.coverUrl))
    || (b.rating ?? 0) - (a.rating ?? 0)
    || a.slug.localeCompare(b.slug)
  );
  return { games: fallbackGames.slice(0, limit), fallback: true };
}

export function reorderHeroPlacements(
  placements: readonly GameHeroPlacement[],
  catalog: ManagedGameCatalog | undefined,
  placement: HeroPlacementTarget,
  fromIndex: number,
  toIndex: number,
): GameHeroPlacement[] {
  const selected = placements
    .filter((item) => (!catalog || item.catalog === catalog) && item.placement === placement)
    .sort((a, b) => a.display_order - b.display_order || a.slug.localeCompare(b.slug));
  if (fromIndex < 0 || fromIndex >= selected.length || toIndex < 0 || toIndex >= selected.length) return [...selected];
  const [moved] = selected.splice(fromIndex, 1);
  selected.splice(toIndex, 0, moved);
  return selected.map((item, index) => ({ ...item, display_order: (index + 1) * 10 }));
}