import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Flame, Trophy } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { GameCarouselShelf } from '../components/GameCarouselShelf';
import {
  CommunityGameCard,
  ExternalGameCard,
  PcVaultGameCard,
} from '../components/GameCard';
import { HeroShowcase, type HeroSlide } from '../components/HeroShowcase';
import { SkeletonCard } from '../components/SkeletonCard';
import { WebArcadeHeader } from '../components/WebArcadeHeader';
import { GAME_PLATFORMS, getPlatformLabel } from '../config/platforms';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { useToast } from '../contexts/ToastContext';
import { SEED_COMMUNITY_GAMES, SEED_DEMO_PROFILES } from '../data/seedCommunityGames';
import { SEED_EXTERNAL_GAMES } from '../data/seedExternalGames';
import { SEED_PC_VAULT_GAMES } from '../data/seedPcVaultGames';
import { dataProvider } from '../services/dataProvider';
import type { CommunityGame, DifficultyLevel, ExternalGame, PcVaultGame } from '../types';
import { useFavorites } from '../utils/favorites';
import { searchAllGames } from '../utils/searchGames';

interface ExplorePageProps {
  showHero?: boolean;
}

const PAGE_SIZE = 24;
const GENRES = [
  'Magic & Fantasy',
  '3D & RPG',
  'Action',
  'Puzzle',
  'Strategy',
  'Arcade',
  'Platformer',
  'Sci-Fi',
] as const;
const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];

type HomeCategoryTab =
  | 'all'
  | 'Magic & Fantasy'
  | '3D & RPG'
  | 'Action'
  | 'Arcade'
  | 'Puzzle'
  | 'Strategy'
  | 'Sci-Fi'
  | 'lowend';

function gameMatchesGenre(g: ExternalGame, targetGenre: string): boolean {
  if (targetGenre === 'ALL') return true;
  return g.genre === targetGenre || Boolean(g.genres?.includes(targetGenre));
}

export const ExplorePage: React.FC<ExplorePageProps> = ({ showHero = true }) => {
  const { lang, t } = useLanguage();
  const { settings: siteSettings, pcVaultEnabled } = useSiteSettings();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const { favoriteIds } = useFavorites();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [externalGames, setExternalGames] = useState<ExternalGame[]>(SEED_EXTERNAL_GAMES);
  const [pcVaultGames, setPcVaultGames] = useState<PcVaultGame[]>(SEED_PC_VAULT_GAMES);
  const [communityGames, setCommunityGames] = useState<CommunityGame[]>(() =>
    SEED_COMMUNITY_GAMES.map((g) => ({
      ...g,
      creator: g.creator ?? SEED_DEMO_PROFILES.find((p) => p.id === g.creator_id),
    }))
  );
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const urlQuery = searchParams.get('q') ?? '';
  const urlGenre = searchParams.get('genre') ?? 'ALL';

  const [search, setSearch] = useState(urlQuery);
  const [genre, setGenre] = useState(urlGenre || 'ALL');
  const [platform, setPlatform] = useState('ALL');
  const [difficulty, setDifficulty] = useState('ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'rating' | 'newest' | 'title' | 'difficulty'>('featured');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [homeCategory, setHomeCategory] = useState<HomeCategoryTab>('all');

  useEffect(() => {
    if (!pcVaultEnabled && homeCategory === 'lowend') {
      setHomeCategory('all');
    }
  }, [homeCategory, pcVaultEnabled]);

  const heroRotationSeed = useMemo(() => {
    try {
      const previous = Number(localStorage.getItem('playforge_hero_rotation_seed') || 0);
      const next = previous + 1 + Math.floor(Math.random() * 997);
      localStorage.setItem('playforge_hero_rotation_seed', String(next));
      return String(next);
    } catch {
      return String(Date.now());
    }
  }, []);

  useEffect(() => {
    setSearch(urlQuery);
    setGenre(urlGenre || 'ALL');
    if (urlQuery) {
      setPlatform('ALL');
      setDifficulty('ALL');
    }
  }, [urlQuery, urlGenre]);

  useEffect(() => {
    let active = true;
    const hydratedSeedComm = SEED_COMMUNITY_GAMES.map((g) => ({
      ...g,
      creator: g.creator ?? SEED_DEMO_PROFILES.find((p) => p.id === g.creator_id),
    }));

    Promise.allSettled([
      dataProvider.listExternalGames(),
      dataProvider.listCommunityGames(),
      dataProvider.listPcVaultGames(),
    ])
      .then(([extRes, commRes, vaultRes]) => {
        if (!active) return;
        setExternalGames(
          extRes.status === 'fulfilled' && extRes.value.length ? extRes.value : SEED_EXTERNAL_GAMES
        );
        setCommunityGames(
          commRes.status === 'fulfilled' && commRes.value.length
            ? commRes.value
            : hydratedSeedComm
        );
        if (vaultRes.status === 'fulfilled' && vaultRes.value.length) {
          setPcVaultGames(vaultRes.value);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setBookmarkedIds([]);
      return;
    }
    dataProvider.getBookmarkedExternalIds(user.id).then(setBookmarkedIds).catch(() => setBookmarkedIds([]));
  }, [user]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [search, genre, platform, difficulty, favoritesOnly, sortBy]);

  const updateUrlFilters = (nextQuery: string, nextGenre: string) => {
    const params = new URLSearchParams(searchParams);
    if (nextQuery.trim()) {
      params.set('q', nextQuery);
    } else {
      params.delete('q');
    }
    if (nextGenre && nextGenre !== 'ALL') {
      params.set('genre', nextGenre);
    } else {
      params.delete('genre');
    }
    setSearchParams(params, { replace: true });
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    updateUrlFilters(value, genre);
  };

  const handleGenreSelect = (nextGenre: string) => {
    setGenre(nextGenre);
    updateUrlFilters(search, nextGenre);
  };

  const clearFilters = () => {
    setSearch('');
    setGenre('ALL');
    setPlatform('ALL');
    setDifficulty('ALL');
    setFavoritesOnly(false);
    setVisibleLimit(PAGE_SIZE);
    updateUrlFilters('', 'ALL');
  };

  const handleToggleBookmark = async (e: React.MouseEvent, externalGameId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('bookmark');
      return;
    }
    try {
      const added = await dataProvider.toggleBookmark(user.id, externalGameId);
      setBookmarkedIds((prev) =>
        added ? [...prev, externalGameId] : prev.filter((id) => id !== externalGameId)
      );
      showToast(added ? t.explore.bookmarkAdded : t.explore.bookmarkRemoved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bookmark failed', 'error');
    }
  };

  const trendingCommunity = useMemo(
    () => [...communityGames].sort((a, b) => b.plays_count - a.plays_count).slice(0, 8),
    [communityGames]
  );

  const genreCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: externalGames.length };
    for (const g of GENRES) {
      counts[g] = externalGames.filter((item) => gameMatchesGenre(item, g)).length;
    }
    return counts;
  }, [externalGames]);

  const externalFavoriteCount = useMemo(
    () => externalGames.filter((g) => favoriteIds.includes(g.id)).length,
    [externalGames, favoriteIds]
  );

  const searchMatches = useMemo(
    () => searchAllGames(search, externalGames, communityGames),
    [search, externalGames, communityGames]
  );

  const sortedExternalCatalog = useMemo(() => {
    return [...externalGames].sort((a, b) => {
      if (sortBy === 'featured') {
        const fDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (fDiff !== 0) return fDiff;
        const rDiff = (b.rating ?? 0) - (a.rating ?? 0);
        if (rDiff !== 0) return rDiff;
      }
      if (sortBy === 'rating') {
        const rDiff = (b.rating ?? 0) - (a.rating ?? 0);
        if (rDiff !== 0) return rDiff;
      }
      if (sortBy === 'title') {
        const tA = a.title_en;
        const tB = b.title_en;
        return tA.localeCompare(tB, lang);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [externalGames, sortBy, lang]);

  const filteredExternal = useMemo(() => {
    const diffRank: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
    const baseList = search.trim() ? searchMatches.external : externalGames;

    const result = baseList.filter((g) => {
      if (!gameMatchesGenre(g, genre)) return false;
      if (platform !== 'ALL' && g.platform !== platform) return false;
      if (difficulty !== 'ALL' && g.difficulty !== difficulty) return false;
      if (favoritesOnly && !favoriteIds.includes(g.id)) return false;
      return true;
    });

    if (search.trim() && (sortBy === 'featured' || sortBy === 'newest')) {
      return result;
    }

    return [...result].sort((a, b) => {
      if (sortBy === 'featured') {
        const fDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (fDiff !== 0) return fDiff;
        return (b.rating ?? 0) - (a.rating ?? 0);
      }
      if (sortBy === 'rating') {
        return (b.rating ?? 0) - (a.rating ?? 0);
      }
      if (sortBy === 'title') {
        const tA = a.title_en;
        const tB = b.title_en;
        return tA.localeCompare(tB, lang);
      }
      if (sortBy === 'difficulty') {
        return (diffRank[a.difficulty] ?? 0) - (diffRank[b.difficulty] ?? 0);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [
    search,
    searchMatches.external,
    externalGames,
    genre,
    platform,
    difficulty,
    favoritesOnly,
    favoriteIds,
    sortBy,
    lang,
  ]);

  const filteredCommunity = useMemo(() => {
    if (!search.trim() && !favoritesOnly) return [];
    const base = search.trim() ? searchMatches.community : communityGames;
    return base.filter((g) => {
      if (genre !== 'ALL' && g.genre !== genre) return false;
      if (platform !== 'ALL' && platform !== 'Web') return false;
      if (favoritesOnly && !favoriteIds.includes(g.id)) return false;
      return true;
    });
  }, [search, searchMatches.community, communityGames, genre, platform, favoritesOnly, favoriteIds]);

  const categorizedShelves = useMemo(() => {
    const byGenre = (targetGenres: string[]) =>
      externalGames.filter((g) => targetGenres.some((tg) => gameMatchesGenre(g, tg)));

    return [
      {
        id: 'magic-fantasy',
        title: t.explore.shelves.magicFantasy,
        subtitle: t.explore.shelves.magicFantasySub,
        games: byGenre(['Magic & Fantasy']).slice(0, 12),
        targetGenre: 'Magic & Fantasy',
      },
      {
        id: '3d-rpg',
        title: t.explore.shelves.rpg3d,
        subtitle: t.explore.shelves.rpg3dSub,
        games: byGenre(['3D & RPG']).slice(0, 12),
        targetGenre: '3D & RPG',
      },
      {
        id: 'action',
        title: t.explore.shelves.action,
        subtitle: t.explore.shelves.actionSub,
        games: byGenre(['Action']).slice(0, 12),
        targetGenre: 'Action',
      },
      {
        id: 'arcade',
        title: t.explore.shelves.arcade,
        subtitle: t.explore.shelves.arcadeSub,
        games: byGenre(['Arcade', 'Platformer']).slice(0, 12),
        targetGenre: 'Arcade',
      },
      {
        id: 'puzzle',
        title: t.explore.shelves.puzzle,
        subtitle: t.explore.shelves.puzzleSub,
        games: byGenre(['Puzzle']).slice(0, 12),
        targetGenre: 'Puzzle',
      },
      {
        id: 'strategy',
        title: t.explore.shelves.strategy,
        subtitle: t.explore.shelves.strategySub,
        games: byGenre(['Strategy']).slice(0, 12),
        targetGenre: 'Strategy',
      },
      {
        id: 'scifi',
        title: t.explore.shelves.scifi,
        subtitle: t.explore.shelves.scifiSub,
        games: byGenre(['Sci-Fi']).slice(0, 12),
        targetGenre: 'Sci-Fi',
      },
    ].filter((shelf) => shelf.games.length > 0);
  }, [externalGames, t]);

  const hasActiveFilter = Boolean(
    search.trim() || genre !== 'ALL' || platform !== 'ALL' || difficulty !== 'ALL' || favoritesOnly
  );
  const totalFilteredCount = filteredExternal.length + filteredCommunity.length;
  const globalMatchCount = pcVaultEnabled
    ? searchMatches.all.length
    : searchMatches.all.filter((item) => item.kind !== 'pc-vault').length;

  // Session-specific ranking keeps admin-featured picks first and varies the remaining pool.
  const homeHeroSlides = useMemo<HeroSlide[]>(() => {
    const rank = (value: string) => {
      let hash = Number(heroRotationSeed) >>> 0;
      for (let i = 0; i < value.length; i += 1) {
        hash = Math.imul(hash ^ value.charCodeAt(i), 16777619) >>> 0;
      }
      return hash;
    };
    const topArcade = [...externalGames]
      .filter((game) => game.cover_url?.length > 0)
      .sort(
        (a, b) =>
          Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
          (b.rating ?? 0) - (a.rating ?? 0) ||
          rank(a.id) - rank(b.id)
      )
      .slice(0, 10);
    const topVault = (pcVaultEnabled ? [...pcVaultGames] : [])
      .sort(
        (a, b) =>
          Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
          (b.rating ?? 0) - (a.rating ?? 0) ||
          rank(a.id) - rank(b.id)
      )
      .slice(0, 10);
    const slides: HeroSlide[] = [];

    const maxLen = Math.max(topArcade.length, topVault.length);
    for (let i = 0; i < maxLen; i++) {
      const a = topArcade[i];
      if (a) {
        slides.push({
          id: `hero-web-${a.id}`,
          title: a.title_en,
          imageSrc: a.cover_url,
          genre: a.genre,
          tags: a.tags,
          kicker: `${t.nav.explore} · ${t.genres[a.genre] ?? a.genre}`,
          tagline: lang === 'ar' ? a.summary_ar : a.summary_en,
          metaSegments: [
            getPlatformLabel(a.platform, lang),
            a.playtime_label,
            typeof a.rating === 'number' ? `★ ${a.rating.toFixed(1)}` : '60 FPS',
          ],
          primaryLabel: t.home.playInstantly,
          secondaryLabel: t.home.heroViewDetails,
          isVault: false,
          onPrimaryAction: () => navigate(`/game/${a.slug}`),
          onSecondaryAction: () => navigate('/web-arcade'),
        });
      }
      const v = topVault[i];
      if (v) {
        slides.push({
          id: `hero-pc-${v.id}`,
          title: v.title_en,
          imageSrc: v.heroUrl || v.posterUrl,
          fallbackSrc: v.fallbackPosterUrl,
          genre: v.genre,
          tags: v.tags,
          kicker: `${t.nav.pcVault} · ${t.pcVault.genres[v.genre] ?? v.genre}`,
          tagline: lang === 'ar' ? v.summary_ar : v.summary_en,
          metaSegments: [
            v.releaseYear,
            v.sizePreinstalled ?? v.sizeRepack ?? 'Verified Build',
            'AnkerGames · FitGirl',
          ],
          primaryLabel: t.home.heroDownloadNow,
          secondaryLabel: t.home.ctaPcVault,
          isVault: true,
          onPrimaryAction: () => navigate(`/game/${v.slug}`),
          onSecondaryAction: () => navigate('/pc-vault'),
        });
      }
    }
    return slides;
  }, [externalGames, pcVaultGames, heroRotationSeed, lang, navigate, t, pcVaultEnabled]);

  // Dynamic Web Arcade spotlight pool
  const arcadeHeroSlides = useMemo<HeroSlide[]>(() => {
    return [...sortedExternalCatalog]
      .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
      .slice(0, 20)
      .map((g) => ({
        id: `arcade-hero-${g.id}`,
        title: g.title_en,
        imageSrc: g.cover_url,
        genre: g.genre,
        tags: g.tags,
        kicker: `${t.nav.explore} · ${getPlatformLabel(g.platform, lang)}`,
        tagline: lang === 'ar' ? g.summary_ar : g.summary_en,
        metaSegments: [
          t.genres[g.genre] ?? g.genre,
          g.playtime_label,
          typeof g.rating === 'number' ? `★ ${g.rating.toFixed(1)}` : 'HTML5 / WebGL2',
        ],
        primaryLabel: t.home.playInstantly,
        secondaryLabel: t.home.heroViewDetails,
        onPrimaryAction: () => navigate(`/game/${g.slug}`),
        onSecondaryAction: () => navigate(`/game/${g.slug}`),
      }));
  }, [sortedExternalCatalog, lang, navigate, t]);

  const editorsPicksHome = useMemo(() => sortedExternalCatalog.slice(0, 12), [sortedExternalCatalog]);

  const featuredVaultHome = useMemo(() => {
    const featured = pcVaultGames.filter((g) => g.featured);
    return (featured.length >= 8 ? featured : pcVaultGames).slice(0, 12);
  }, [pcVaultGames]);

  const lowEndVaultHome = useMemo(
    () => pcVaultGames.filter((g) => (g.sizeGb ?? 99) <= 15).slice(0, 12),
    [pcVaultGames]
  );

  const homeCategoryTabs: Array<{ id: HomeCategoryTab; label: string }> = [
    { id: 'all', label: t.home.categoryAll },
    { id: 'Magic & Fantasy', label: t.genres['Magic & Fantasy'] },
    { id: '3D & RPG', label: t.genres['3D & RPG'] },
    { id: 'Action', label: t.genres.Action },
    { id: 'Arcade', label: t.home.categoryRacing },
    { id: 'Puzzle', label: t.genres.Puzzle },
    { id: 'Strategy', label: t.genres.Strategy },
    { id: 'Sci-Fi', label: t.genres['Sci-Fi'] },
    ...(pcVaultEnabled ? [{ id: 'lowend' as const, label: t.home.categoryLowEnd }] : []),
  ];

  const matchingVaultForHomeCategory = useMemo(() => {
    if (homeCategory === 'all') return featuredVaultHome;
    if (homeCategory === 'lowend') return lowEndVaultHome;
    const genreMatch = pcVaultGames.filter(
      (g) => g.genre === homeCategory || g.genres?.includes(homeCategory)
    );
    return (genreMatch.length ? genreMatch : featuredVaultHome).slice(0, 12);
  }, [homeCategory, featuredVaultHome, lowEndVaultHome, pcVaultGames]);

  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 lg:px-8">
      {siteSettings.maintenance_banner && (
        <div role="status" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-200">
          {siteSettings.maintenance_banner}
        </div>
      )}
      {siteSettings.hero_announcement && (
        <div aria-live="polite" className="mb-4 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-4 py-3 text-sm font-semibold text-[var(--accent)]">
          {siteSettings.hero_announcement}
        </div>
      )}
      {/* HOME EDITORIAL LANDING WITH ROTATING HERO + CATEGORY RECOMMENDATIONS */}
      {showHero && !hasActiveFilter ? (
        <div className="space-y-8">
          {homeHeroSlides.length > 0 && (
            <HeroShowcase
              slides={homeHeroSlides}
              intervalMs={Number(siteSettings.hero_autoplay_ms) || 4000}
              prevLabel={t.home.heroPrevSlide}
              nextLabel={t.home.heroNextSlide}
            />
          )}

          {/* Interactive Home Category / Recommendation Filter Strip */}
          <nav
            aria-label={t.explore.allGenres}
            className="scrollbar-none flex items-center gap-2 overflow-x-auto border-b border-[var(--border-hairline)] pb-3"
          >
            {homeCategoryTabs.map((tab) => {
              const isActive = homeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setHomeCategory(tab.id)}
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* 1. Editor's Picks / Recommended For You (Visible on "All") */}
          {homeCategory === 'all' && (
            <GameCarouselShelf
              title={t.home.editorsPicksTitle}
              subtitle={pcVaultEnabled ? t.home.editorsPicksSub : t.home.arcadeSectionSub}
              count={externalGames.length}
              viewAllLabel={t.home.viewAll}
              viewAllTo="/web-arcade"
            >
              {editorsPicksHome.map((game, index) => (
                <div key={game.id} className="w-[275px] shrink-0 snap-start sm:w-[305px]">
                  <ExternalGameCard
                    game={game}
                    bookmarked={bookmarkedIds.includes(game.id)}
                    onToggleBookmark={handleToggleBookmark}
                    priority={index < 3}
                  />
                </div>
              ))}
            </GameCarouselShelf>
          )}

          {/* 2. Featured PC Vault Releases OR Filtered Vault Shelf (3:4 Vertical Posters) */}
          {pcVaultEnabled &&
            (homeCategory === 'all' || homeCategory === 'lowend' || matchingVaultForHomeCategory.length > 0) && (
              <section aria-labelledby="home-vault-heading">
                <div className="mb-6 flex items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <h2
                      id="home-vault-heading"
                      className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] md:text-xl"
                    >
                      {homeCategory === 'lowend' ? t.home.lowEndPcTitle : t.home.repacksTitle}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {homeCategory === 'lowend' ? t.home.lowEndPcSub : t.home.repacksSub}
                    </p>
                  </div>
                  <Link
                    to={
                      homeCategory === 'lowend'
                        ? '/pc-vault?preset=lowend'
                        : homeCategory !== 'all'
                          ? `/pc-vault?genre=${encodeURIComponent(homeCategory)}`
                          : '/pc-vault'
                    }
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
                  >
                    <span>{t.home.viewAll}</span>
                    <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
                  {matchingVaultForHomeCategory.slice(0, homeCategory === 'all' ? 4 : 8).map((game) => (
                    <PcVaultGameCard key={game.id} game={game} />
                  ))}
                </div>
              </section>
            )}

          {/* 3. Category-Based Web Arcade Shelves (Filtered by homeCategory or showing all) */}
          {homeCategory !== 'lowend' &&
            categorizedShelves
              .filter((shelf) => homeCategory === 'all' || shelf.targetGenre === homeCategory)
              .map((shelf) => (
                <GameCarouselShelf
                  key={shelf.id}
                  title={shelf.title}
                  subtitle={shelf.subtitle}
                  count={shelf.games.length}
                  viewAllLabel={t.explore.viewAll}
                  viewAllTo={`/web-arcade?genre=${encodeURIComponent(shelf.targetGenre)}`}
                >
                  {shelf.games.map((game, index) => (
                    <div key={game.id} className="w-[275px] shrink-0 snap-start sm:w-[305px]">
                      <ExternalGameCard
                        game={game}
                        bookmarked={bookmarkedIds.includes(game.id)}
                        onToggleBookmark={handleToggleBookmark}
                        priority={index < 3}
                      />
                    </div>
                  ))}
                </GameCarouselShelf>
              ))}

          {/* 4. Low-End PC Gems Horizontal Shelf (Visible on "All") */}
          {pcVaultEnabled && homeCategory === 'all' && lowEndVaultHome.length > 0 && (
            <GameCarouselShelf
              title={t.home.lowEndPcTitle}
              subtitle={t.home.lowEndPcSub}
              count={lowEndVaultHome.length}
              viewAllLabel={t.home.viewAll}
              viewAllTo="/pc-vault?preset=lowend"
            >
              {lowEndVaultHome.map((game) => (
                <div
                  key={game.id}
                  className="pf-carousel-keep-width w-[175px] shrink-0 snap-start sm:w-[210px]"
                >
                  <PcVaultGameCard game={game} />
                </div>
              ))}
            </GameCarouselShelf>
          )}

          {/* 5. Trending Community AI Creations Shelf */}
          {homeCategory === 'all' && trendingCommunity.length > 0 && (
            <GameCarouselShelf
              title={t.explore.shelves.trendingCommunity}
              subtitle={t.explore.shelves.trendingCommunitySub}
              count={communityGames.length}
              badge={<Flame className="h-4 w-4 text-[var(--accent)]" />}
              viewAllLabel={t.home.viewAllArcade}
              viewAllTo="/community"
            >
              {trendingCommunity.map((game, index) => (
                <div key={game.id} className="w-[275px] shrink-0 snap-start sm:w-[305px]">
                  <CommunityGameCard
                    game={game}
                    rank={index + 1}
                    trendingLabel={t.home.trendingBadge}
                  />
                </div>
              ))}
            </GameCarouselShelf>
          )}

          {/* 6. Editorial Platform Architecture Strip */}
          {homeCategory === 'all' && (
            <section aria-labelledby="home-arch-heading" className="border-t border-[var(--border-hairline)] pt-10">
              <h2
                id="home-arch-heading"
                className="font-display mb-6 text-xl font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {t.home.highlightsTitle}
              </h2>
              <div className={`grid grid-cols-1 gap-6 ${pcVaultEnabled ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                {t.home.highlights
                  .filter((_, index) => pcVaultEnabled || index !== 1)
                  .map((item, index) => (
                    <div
                      key={item.title}
                      className="theme-surface rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6"
                    >
                      <span className="font-mono-tabular text-xs font-semibold text-[var(--accent)]">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <h3 className="font-display mt-2 text-base font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.desc}
                      </p>
                    </div>
                  ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* WEB ARCADE CATALOG & FILTERED DISCOVERY VIEW (/web-arcade, /explore, or Search) */
        <div className="space-y-10">
          {!hasActiveFilter && arcadeHeroSlides.length > 0 && (
            <HeroShowcase
              slides={arcadeHeroSlides}
              intervalMs={Number(siteSettings.hero_autoplay_ms) || 4000}
              prevLabel={t.home.heroPrevSlide}
              nextLabel={t.home.heroNextSlide}
            />
          )}

          <div className="space-y-4">
            <WebArcadeHeader
              totalGames={externalGames.length}
              genres={GENRES}
              genreCounts={genreCounts}
              activeGenre={genre}
              onGenreChange={handleGenreSelect}
              sortBy={sortBy}
              onSortChange={setSortBy}
              search={search}
              onSearchChange={handleSearchChange}
              favoritesOnly={favoritesOnly}
              onToggleFavorites={() => setFavoritesOnly((prev) => !prev)}
              favoritesCount={externalFavoriteCount}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="ALL">{t.explore.allPlatforms}</option>
                  {GAME_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getPlatformLabel(p.id, lang)}
                    </option>
                  ))}
                </select>

                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="ALL">{t.explore.allDifficulties}</option>
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {t.explore.difficulty[d]}
                    </option>
                  ))}
                </select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{t.explore.backToCategories}</span>
                  </button>
                )}
              </div>

              <span className="font-mono-tabular text-xs font-medium text-[var(--text-secondary)]">
                {t.explore.showingCounter
                  .replace(
                    '{shown}',
                    String(
                      Math.min(
                        visibleLimit,
                        hasActiveFilter ? filteredExternal.length : sortedExternalCatalog.length
                      )
                    )
                  )
                  .replace(
                    '{total}',
                    String(hasActiveFilter ? filteredExternal.length : sortedExternalCatalog.length)
                  )}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} aspect="arcade" />
              ))}
            </div>
          ) : hasActiveFilter && totalFilteredCount === 0 ? (
            <div className="space-y-8">
              <EmptyState
                title={t.explore.emptyTitle}
                subtitle={t.explore.emptySubtitle}
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {search.trim() && globalMatchCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setGenre('ALL');
                          setPlatform('ALL');
                          setDifficulty('ALL');
                          updateUrlFilters(search, 'ALL');
                        }}
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-container-high)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        {t.explore.allGenres} ({globalMatchCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                    >
                      {t.explore.resetSearchAndFilters}
                    </button>
                  </div>
                }
              />

              <div className="space-y-4">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t.explore.popularSuggestions}
                </h3>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {externalGames.slice(0, 3).map((game, index) => (
                    <ExternalGameCard
                      key={game.id}
                      game={game}
                      bookmarked={bookmarkedIds.includes(game.id)}
                      onToggleBookmark={handleToggleBookmark}
                      priority={index < 3}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-12">
              {hasActiveFilter && filteredCommunity.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-[var(--accent)]" />
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {t.nav.community} ({filteredCommunity.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                    {filteredCommunity.map((game) => (
                      <CommunityGameCard key={game.id} game={game} />
                    ))}
                  </div>
                </section>
              )}

              <section aria-label={t.nav.explore} className="space-y-6">
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {(hasActiveFilter ? filteredExternal : sortedExternalCatalog)
                    .slice(0, visibleLimit)
                    .map((game, index) => (
                      <ExternalGameCard
                        key={game.id}
                        game={game}
                        bookmarked={bookmarkedIds.includes(game.id)}
                        onToggleBookmark={handleToggleBookmark}
                        priority={index < 3}
                      />
                    ))}
                </div>

                {visibleLimit <
                  (hasActiveFilter ? filteredExternal.length : sortedExternalCatalog.length) && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                      className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-container)] px-6 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      <span>{t.explore.loadMore}</span>
                      <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                        {(hasActiveFilter
                          ? filteredExternal.length
                          : sortedExternalCatalog.length) - visibleLimit}
                      </span>
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </main>
  );
};
