import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, ExternalLink, HardDrive, Sparkles, X } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PcVaultGameCard } from '../components/GameCard';
import { GameCoverImage } from '../components/GameCoverImage';
import { HeroShowcase, type HeroSlide } from '../components/HeroShowcase';
import { PCVaultHeader, type VaultPresetFilter } from '../components/PCVaultHeader';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { SEED_PC_VAULT_GAMES } from '../data/seedPcVaultGames';
import { dataProvider } from '../services/dataProvider';
import type { PcVaultGame } from '../types';
import { useFavorites } from '../utils/favorites';
import { searchPcVaultGames } from '../utils/searchGames';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

const PAGE_SIZE = 24;

const VAULT_GENRES = [
  'Magic & Fantasy',
  '3D & RPG',
  'Action',
  'Open World',
  'RPG',
  'Racing',
  'Horror',
  'Indie',
  'Simulation',
] as const;

function vaultMatchesGenre(game: PcVaultGame, targetGenre: string): boolean {
  if (targetGenre === 'ALL') return true;
  return game.genre === targetGenre || Boolean(game.genres?.includes(targetGenre));
}

function getYearNumber(releaseYear: string): number {
  const m = releaseYear.match(/\d{4}/g);
  return m ? parseInt(m[m.length - 1], 10) : 2020;
}

export const PcVaultPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { settings, pcVaultEnabled, settingsLoaded } = useSiteSettings();
  const { favoriteIds } = useFavorites();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [games, setGames] = useState<PcVaultGame[]>(SEED_PC_VAULT_GAMES);
  const [heroInterval, setHeroInterval] = useState(4000);
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [presetFilter, setPresetFilter] = useState<VaultPresetFilter>(
    () => (searchParams.get('preset') as VaultPresetFilter) || 'all'
  );
  const [genreFilter, setGenreFilter] = useState<string>(() => searchParams.get('genre') ?? 'ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'rating' | 'newest' | 'title' | 'sizeAsc'>('featured');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [selectedGame, setSelectedGame] = useState<PcVaultGame | null>(null);
  const detailDialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(Boolean(selectedGame), detailDialogRef, closeDetailModal);

  useEffect(() => {
    setSearch(searchParams.get('q') ?? '');
    const urlPreset = searchParams.get('preset') as VaultPresetFilter | null;
    if (urlPreset) setPresetFilter(urlPreset);
    const urlGenre = searchParams.get('genre');
    if (urlGenre) setGenreFilter(urlGenre);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    dataProvider
      .listPcVaultGames()
      .then((gamesResult) => {
        if (!active) return;
        if (gamesResult.length) setGames(gamesResult);
      })
      .catch((error: unknown) => console.error('Could not load PC Vault games.', error));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const interval = Number(settings.hero_autoplay_ms);
    if (Number.isFinite(interval) && interval >= 1000 && interval <= 15000) {
      setHeroInterval(interval);
    }
  }, [settings.hero_autoplay_ms]);

  useEffect(() => {
    const slug = searchParams.get('game');
    if (!slug) {
      setSelectedGame(null);
      return;
    }
    const match = games.find((g) => g.slug === slug);
    if (match) setSelectedGame(match);
  }, [searchParams, games]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [search, presetFilter, genreFilter, favoritesOnly, sortBy]);

  useEffect(() => {
    if (!selectedGame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetailModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGame]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value);
    else next.delete('q');
    next.delete('game');
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSearch('');
    setPresetFilter('all');
    setGenreFilter('ALL');
    setFavoritesOnly(false);
    setVisibleLimit(PAGE_SIZE);
    setSearchParams({}, { replace: true });
  };

  function closeDetailModal() {
    setSelectedGame(null);
    if (searchParams.has('game')) {
      const next = new URLSearchParams(searchParams);
      next.delete('game');
      setSearchParams(next, { replace: true });
    }
  }

  const genreCounts = useMemo(() => {
    const map: Record<string, number> = { ALL: games.length };
    for (const g of VAULT_GENRES) {
      map[g] = games.filter((item) => vaultMatchesGenre(item, g)).length;
    }
    return map;
  }, [games]);

  const vaultFavoriteCount = useMemo(
    () => games.filter((g) => favoriteIds.includes(g.id)).length,
    [games, favoriteIds]
  );

  const filtered = useMemo(() => {
    const searched = search.trim() ? searchPcVaultGames(search, games) : games;
    const base = searched.filter((g) => {
      if (presetFilter === 'ankergames' && g.primarySource !== 'ankergames') return false;
      if (presetFilter === 'fitgirl' && g.primarySource !== 'fitgirl') return false;
      if (presetFilter === 'aaa' && getYearNumber(g.releaseYear) < 2023) return false;
      if (presetFilter === 'lowend' && (g.sizeGb ?? 99) > 15) return false;
      if (presetFilter === 'under20' && (g.sizeGb ?? 99) > 20) return false;
      if (!vaultMatchesGenre(g, genreFilter)) return false;
      if (favoritesOnly && !favoriteIds.includes(g.id)) return false;
      return true;
    });

    if (search.trim() && sortBy === 'featured') {
      return base;
    }

    return [...base].sort((a, b) => {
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
      if (sortBy === 'sizeAsc') {
        return (a.sizeGb ?? 999) - (b.sizeGb ?? 999);
      }
      return getYearNumber(b.releaseYear) - getYearNumber(a.releaseYear);
    });
  }, [search, games, presetFilter, genreFilter, favoritesOnly, favoriteIds, sortBy, lang]);

  const heroVaultSlides = useMemo<HeroSlide[]>(() => {
    const featuredSteam = games.filter((g) => g.featured && g.steamAppId);
    const pool = featuredSteam.length >= 6 ? featuredSteam : games.filter((g) => g.steamAppId);
    return pool.slice(0, 6).map((g) => ({
      id: g.id,
      title: g.title_en,
      imageSrc: g.heroUrl || g.posterUrl,
      fallbackSrc: g.fallbackPosterUrl,
      genre: g.genre,
      tags: g.tags,
      kicker: `${t.pcVault.badge} · ${t.pcVault.genres[g.genre] ?? g.genre}`,
      tagline: lang === 'ar' ? g.summary_ar : g.summary_en,
      metaSegments: [
        g.releaseYear,
        g.sizePreinstalled ?? g.sizeRepack ?? 'Verified Build',
        'AnkerGames · FitGirl',
      ],
      primaryLabel: t.pcVault.ctaDownload,
      secondaryLabel: t.pcVault.ctaSpecs,
      isVault: true,
      onPrimaryAction: () => navigate(`/game/${g.slug}`),
      onSecondaryAction: () => navigate(`/game/${g.slug}`),
    }));
  }, [games, lang, navigate, t]);

  const hasFilters = Boolean(
    search.trim() || presetFilter !== 'all' || genreFilter !== 'ALL' || favoritesOnly
  );

  if (!settingsLoaded) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="pf-skeleton h-80 rounded-[var(--radius-lg)]" />
      </div>
    );
  }
  if (!pcVaultEnabled) return <Navigate to="/web-arcade" replace />;

  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 lg:px-8">
      {/* PC Vault Rotating Featured Carousel */}
      {!hasFilters && heroVaultSlides.length > 0 && (
        <HeroShowcase
          slides={heroVaultSlides}
          intervalMs={heroInterval}
          prevLabel={t.home.heroPrevSlide}
          nextLabel={t.home.heroNextSlide}
        />
      )}

      <PCVaultHeader
        totalGames={games.length}
        activePreset={presetFilter}
        onPresetChange={setPresetFilter}
        genres={VAULT_GENRES}
        genreCounts={genreCounts}
        activeGenre={genreFilter}
        onGenreChange={setGenreFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        search={search}
        onSearchChange={handleSearchChange}
        favoritesOnly={favoritesOnly}
        onToggleFavorites={() => setFavoritesOnly((prev) => !prev)}
        favoritesCount={vaultFavoriteCount}
      />

      {/* Showing Counter + Quick Reset */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono-tabular text-xs font-medium text-[var(--text-secondary)]">
          {t.pcVault.showingCounter
            .replace('{shown}', String(Math.min(visibleLimit, filtered.length)))
            .replace('{total}', String(filtered.length))}
        </span>

        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
          >
            {t.pcVault.resetFilters}
          </button>
        )}
      </div>

      {/* 3:4 Portrait PC Box Art Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          title={t.pcVault.emptyTitle}
          subtitle={t.pcVault.emptySubtitle}
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
            >
              {t.pcVault.resetFilters}
            </button>
          }
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {filtered.slice(0, visibleLimit).map((game) => (
              <PcVaultGameCard key={game.id} game={game} />
            ))}
          </div>

          {visibleLimit < filtered.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-container)] px-6 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <span>{t.pcVault.loadMore}</span>
                <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                  {filtered.length - visibleLimit}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Deep-Link Quick Detail Modal (`?game=slug` backward compatibility) */}
      {selectedGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/80 p-4 backdrop-blur-sm"
          onClick={closeDetailModal}
        >
          <div
            ref={detailDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={selectedGame.title_en}
            tabIndex={-1}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] bg-[var(--surface-container-high)]">
              <GameCoverImage
                src={selectedGame.heroUrl || selectedGame.posterUrl}
                fallbackSrc={selectedGame.fallbackPosterUrl}
                alt={selectedGame.title_en}
                title={selectedGame.title_en}
                genre={selectedGame.genre}
                tags={selectedGame.tags}
                loading="eager"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={closeDetailModal}
                aria-label={t.common.close}
                className="absolute top-3 end-3 rounded-lg border border-white/15 bg-[#090B0E]/75 p-2 text-white backdrop-blur-md hover:bg-[#090B0E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--accent)]">
                  {t.pcVault.genres[selectedGame.genre] ?? selectedGame.genre}
                </span>
                <span>·</span>
                <span>{selectedGame.releaseYear}</span>
              </div>

              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                <bdi dir="ltr">{selectedGame.title_en}</bdi>
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {lang === 'ar' ? selectedGame.summary_ar : selectedGame.summary_en}
              </p>

              {Object.values(selectedGame.minimum_requirements ?? {}).some(Boolean) && (
                <section className="space-y-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3">
                  <h3 className="text-sm font-bold">{t.pcVault.minimumRequirements}</h3>
                  <dl className="grid gap-2 text-xs sm:grid-cols-2">
                    {([
                      ['os', t.pcVault.requirementOs],
                      ['cpu', t.pcVault.requirementCpu],
                      ['ram', t.pcVault.requirementRam],
                      ['gpu', t.pcVault.requirementGpu],
                      ['storage', t.pcVault.requirementStorage],
                    ] as const)
                      .filter(([key]) => selectedGame.minimum_requirements?.[key])
                      .map(([key, label]) => (
                        <div key={key}>
                          <dt className="text-[var(--text-secondary)]">{label}</dt>
                          <dd className="font-medium text-[var(--text-primary)]">
                            {selectedGame.minimum_requirements[key]}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </section>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    <HardDrive className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{t.pcVault.preinstalledSizeLabel}</span>
                  </p>
                  <p className="font-mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {selectedGame.sizePreinstalled || 'Pre-Installed'}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>{t.pcVault.repackSizeLabel}</span>
                  </p>
                  <p className="font-mono-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    {selectedGame.sizeRepack || 'FitGirl Search'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {selectedGame.primary_url && (
                  <a
                    href={selectedGame.primary_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.pcVault.primaryLink}</span>
                  </a>
                )}
                {selectedGame.secondary_url && (
                  <a
                    href={selectedGame.secondary_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{t.pcVault.secondaryLink}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
