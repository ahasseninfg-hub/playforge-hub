import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Heart,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { GameCarouselShelf } from '../components/GameCarouselShelf';
import {
  CommunityGameCard,
  ExternalGameCard,
  PcVaultGameCard,
} from '../components/GameCard';
import { GameCoverImage } from '../components/GameCoverImage';
import { getPlatformLabel } from '../config/platforms';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { useToast } from '../contexts/ToastContext';
import { SEED_COMMUNITY_GAMES, SEED_DEMO_PROFILES } from '../data/seedCommunityGames';
import { SEED_EXTERNAL_GAMES } from '../data/seedExternalGames';
import { SEED_PC_VAULT_GAMES } from '../data/seedPcVaultGames';
import { dataProvider } from '../services/dataProvider';
import type { CommunityGame, ExternalGame, PcVaultGame, StudioBridgePrefill } from '../types';
import { useFavorites } from '../utils/favorites';
import { getSimilarGamesForExternal, type RecommendedGameItem } from '../utils/recommendations';
import { DEFAULT_SEO_DESCRIPTION, updatePageMetadata } from '../utils/seo';

export const ExternalGameDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { lang, t } = useLanguage();
  const { pcVaultEnabled, settingsLoaded } = useSiteSettings();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const { isFavorite, toggleFavorite } = useFavorites();
  const navigate = useNavigate();

  const initialExternal = SEED_EXTERNAL_GAMES.find((e) => e.slug === slug) ?? null;
  const initialVault = SEED_PC_VAULT_GAMES.find((v) => v.slug === slug) ?? null;

  const [externalGame, setExternalGame] = useState<ExternalGame | null>(initialExternal);
  const [vaultGame, setVaultGame] = useState<PcVaultGame | null>(initialVault);
  const [relatedCommunity, setRelatedCommunity] = useState<CommunityGame[]>([]);
  const [similarItems, setSimilarItems] = useState<RecommendedGameItem[]>(() =>
    initialExternal
      ? getSimilarGamesForExternal(initialExternal, SEED_EXTERNAL_GAMES, SEED_COMMUNITY_GAMES, 6)
      : []
  );
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [activeShot, setActiveShot] = useState(0);
  const [inlinePlayerOpen, setInlinePlayerOpen] = useState(false);
  const [loading, setLoading] = useState(!initialExternal && !initialVault);

  useEffect(() => {
    const game = externalGame ?? vaultGame;
    const path = `/game/${encodeURIComponent(slug ?? '')}`;
    const title = game
      ? `${game.title_en} | ${game.title_ar} — PlayForge Hub`
      : `${slug || 'Game'} — PlayForge Hub`;
    const description = game
      ? [game.summary_en, game.summary_ar].filter(Boolean).join(' — ')
      : DEFAULT_SEO_DESCRIPTION;
    updatePageMetadata({
      path,
      title,
      description,
      image: externalGame?.cover_url ?? vaultGame?.posterUrl,
    });
  }, [slug, externalGame, vaultGame]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const preExt = SEED_EXTERNAL_GAMES.find((e) => e.slug === slug) ?? null;
    const preVault = SEED_PC_VAULT_GAMES.find((v) => v.slug === slug) ?? null;
    if (!preExt && !preVault) setLoading(true);

    const hydratedSeedComm = SEED_COMMUNITY_GAMES.map((g) => ({
      ...g,
      creator: g.creator ?? SEED_DEMO_PROFILES.find((p) => p.id === g.creator_id),
    }));

    Promise.allSettled([
      dataProvider.getExternalGameBySlug(slug),
      dataProvider.listExternalGames(),
      dataProvider.listCommunityGames(),
      dataProvider.listPcVaultGames(),
    ])
      .then(([foundExtRes, allExtRes, commRes, vaultRes]) => {
        if (!active) return;
        const allExt =
          allExtRes.status === 'fulfilled' && allExtRes.value.length
            ? allExtRes.value
            : SEED_EXTERNAL_GAMES;
        const comm =
          commRes.status === 'fulfilled' && commRes.value.length
            ? commRes.value
            : hydratedSeedComm;
        const allVault =
          vaultRes.status === 'fulfilled' && vaultRes.value.length
            ? vaultRes.value
            : SEED_PC_VAULT_GAMES;

        const foundExt =
          (foundExtRes.status === 'fulfilled' ? foundExtRes.value : null) ??
          allExt.find((e) => e.slug === slug) ??
          null;
        const foundVault = allVault.find((v) => v.slug === slug) ?? null;

        setExternalGame(foundExt);
        setVaultGame(foundVault);
        setActiveShot(0);
        setInlinePlayerOpen(false);

        if (foundExt) {
          const matching = comm.filter(
            (c) =>
              c.genre.toLowerCase().includes(foundExt.genre.toLowerCase()) ||
              c.tags.some((tg) => foundExt.tags.includes(tg))
          );
          setRelatedCommunity(matching.length ? matching.slice(0, 3) : comm.slice(0, 3));
          setSimilarItems(getSimilarGamesForExternal(foundExt, allExt, comm, 6));
        } else {
          setRelatedCommunity([]);
          setSimilarItems([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!user || !externalGame) {
      setBookmarked(false);
      setBookmarkedIds([]);
      return;
    }
    dataProvider
      .getBookmarkedExternalIds(user.id)
      .then((ids) => {
        setBookmarkedIds(ids);
        setBookmarked(ids.includes(externalGame.id));
      })
      .catch(() => {
        setBookmarkedIds([]);
        setBookmarked(false);
      });
  }, [user, externalGame]);

  const similarVaultGames = useMemo(() => {
    if (!vaultGame) return [];
    return SEED_PC_VAULT_GAMES.filter(
      (v) => v.id !== vaultGame.id && v.genre === vaultGame.genre
    ).slice(0, 4);
  }, [vaultGame]);

  const handleBookmark = async () => {
    if (!externalGame) return;
    if (!user) {
      openAuthModal('bookmark');
      return;
    }
    const added = await dataProvider.toggleBookmark(user.id, externalGame.id);
    setBookmarked(added);
    setBookmarkedIds((prev) =>
      added ? [...prev, externalGame.id] : prev.filter((id) => id !== externalGame.id)
    );
    showToast(added ? t.explore.bookmarkAdded : t.explore.bookmarkRemoved, 'success');
  };

  const handleToggleRecommendedBookmark = async (e: React.MouseEvent, externalGameId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('bookmark');
      return;
    }
    const added = await dataProvider.toggleBookmark(user.id, externalGameId);
    setBookmarkedIds((prev) =>
      added ? [...prev, externalGameId] : prev.filter((id) => id !== externalGameId)
    );
    if (externalGame?.id === externalGameId) setBookmarked(added);
    showToast(added ? t.explore.bookmarkAdded : t.explore.bookmarkRemoved, 'success');
  };

  const handleBuildSimilar = () => {
    if (!externalGame) return;
    const genreMap: Record<string, string> = {
      'Magic & Fantasy': 'Top-Down Survival',
      '3D & RPG': 'Top-Down Survival',
      Platformer: 'Platformer',
      Action: 'Top-Down Survival',
      Puzzle: 'Puzzle',
      'Sci-Fi': 'Space Shooter',
      Strategy: 'Puzzle',
      Arcade: 'Endless Runner',
    };
    const gTitle = externalGame.title_en;
    const gSummary = lang === 'ar' ? externalGame.summary_ar : externalGame.summary_en;
    const prefill: StudioBridgePrefill = {
      blueprint: {
        genre: genreMap[externalGame.genre] || 'Retro Arcade',
        visualStyle:
          externalGame.genre === 'Magic & Fantasy'
            ? 'Dark Fantasy'
            : externalGame.genre === 'Sci-Fi'
            ? 'Neon Cyberpunk'
            : 'Retro Pixel Art',
        difficulty:
          externalGame.difficulty === 'Hard'
            ? 'Hardcore Challenge'
            : externalGame.difficulty === 'Easy'
            ? 'Casual & Relaxed'
            : 'Balanced Arcade',
        inGameLanguage: lang,
        customConcept:
          lang === 'ar' ? `مستوحاة من ${gTitle}: ${gSummary}` : `Inspired by ${gTitle}: ${gSummary}`,
      },
      suggestedTitle: lang === 'ar' ? `${gTitle} - ريمكس` : `${externalGame.title_en} Remix`,
      suggestedTags: externalGame.tags.slice(0, 4),
    };
    navigate('/create', { state: { prefill } });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="pf-skeleton h-80 rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (vaultGame && !settingsLoaded) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="pf-skeleton h-80 rounded-[var(--radius-lg)]" />
      </div>
    );
  }

  if (vaultGame && !pcVaultEnabled) return <Navigate to="/web-arcade" replace />;

  /* ============================================================================
     PC VAULT DETAIL VIEW (3:4 Poster + AnkerGames / FitGirl Mirrors + Safety Info)
     ============================================================================ */
  if (!externalGame && vaultGame) {
    const title = vaultGame.title_en;
    const summary = lang === 'ar' ? vaultGame.summary_ar : vaultGame.summary_en;
    const genreLabel = t.pcVault.genres[vaultGame.genre] ?? vaultGame.genre;
    const favorited = isFavorite(vaultGame.id);

    return (
      <article className="pb-16">
        {/* Full-Bleed Atmospheric Cover Backdrop */}
        <div className="relative w-full">
          <div className="relative h-64 w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--surface-container)] md:h-96">
            <GameCoverImage
              src={vaultGame.heroUrl || vaultGame.posterUrl}
              fallbackSrc={vaultGame.fallbackPosterUrl}
              alt={title}
              title={vaultGame.title_en}
              description={vaultGame.summary_en}
              genre={vaultGame.genre}
              tags={vaultGame.tags}
              loading="eager"
              className="h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/55 to-transparent"
            />
          </div>

          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <Link
              to="/pc-vault"
              className="absolute top-4 z-20 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B0B11]/80 px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] backdrop-blur-md transition-colors hover:border-white/35"
            >
              {lang === 'ar' ? (
                <ArrowRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowLeft className="h-3.5 w-3.5" />
              )}
              <span>{t.nav.pcVault}</span>
            </Link>
          </div>
        </div>

        {/* Main Content Container */}
        <div className="relative z-10 mx-auto max-w-7xl px-4 md:px-8">
          <section aria-label={title} className="-mt-20 mb-12 md:-mt-28">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:gap-8">
              <div className="aspect-[3/4] w-36 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-xl md:w-48">
                <GameCoverImage
                  src={vaultGame.posterUrl}
                  fallbackSrc={vaultGame.fallbackPosterUrl}
                  alt={title}
                  title={vaultGame.title_en}
                  description={vaultGame.summary_en}
                  genre={vaultGame.genre}
                  tags={vaultGame.tags}
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col gap-3 pb-1">
                <div className="font-mono-tabular flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--accent)]">{t.nav.pcVault}</span>
                  <span>·</span>
                  <span>{genreLabel}</span>
                  <span>·</span>
                  <span>{vaultGame.releaseYear}</span>
                  {vaultGame.sizePreinstalled && (
                    <>
                      <span>·</span>
                      <span className="text-[var(--text-primary)]">{vaultGame.sizePreinstalled}</span>
                    </>
                  )}
                </div>

                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] md:text-[42px]">
                  <bdi dir="ltr">{title}</bdi>
                </h1>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {vaultGame.primary_url && (
                    <a
                      href={vaultGame.primary_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>{t.pcVault.primaryLink}</span>
                    </a>
                  )}
                  {vaultGame.secondary_url && (
                    <a
                      href={vaultGame.secondary_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                    >
                      <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                      <span>{t.pcVault.secondaryLink}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleFavorite(vaultGame.id)}
                    aria-pressed={favorited}
                    aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      favorited
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-3">
            <div className="space-y-8 lg:col-span-2">
              <section>
                <h2 className="font-display mb-3 text-xl font-semibold text-[var(--text-primary)]">
                  {t.guide.tabs.overview}
                </h2>
                <p className="max-w-prose text-[15px] leading-relaxed text-[var(--text-secondary)]">
                  {summary}
                </p>

                {Object.values(vaultGame.minimum_requirements ?? {}).some(Boolean) && (
                  <section className="mt-6 max-w-prose rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
                    <h2 className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]">
                      {t.pcVault.minimumRequirements}
                    </h2>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {([
                        ['os', t.pcVault.requirementOs],
                        ['cpu', t.pcVault.requirementCpu],
                        ['ram', t.pcVault.requirementRam],
                        ['gpu', t.pcVault.requirementGpu],
                        ['storage', t.pcVault.requirementStorage],
                      ] as const)
                        .filter(([key]) => vaultGame.minimum_requirements?.[key])
                        .map(([key, label]) => (
                          <div key={key}>
                            <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
                            <dd className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                              {vaultGame.minimum_requirements[key]}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </section>
                )}

                <div className="mt-5 flex flex-wrap gap-2">
                  {vaultGame.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </section>
            </div>

            <aside className="lg:col-span-1">
              <div className="theme-surface rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6">
                <h2 className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]">
                  {t.pcVault.badge}
                </h2>
                <dl className="divide-y divide-[var(--border-hairline)] text-sm">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-xs text-[var(--text-secondary)]">
                      {t.pcVault.preinstalledSizeLabel}
                    </dt>
                    <dd className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {vaultGame.sizePreinstalled || 'Pre-Installed'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-xs text-[var(--text-secondary)]">
                      {t.pcVault.repackSizeLabel}
                    </dt>
                    <dd className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {vaultGame.sizeRepack || 'Compressed Repack'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-xs text-[var(--text-secondary)]">{t.pcVault.releaseLabel}</dt>
                    <dd className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {vaultGame.releaseYear}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-[var(--verified)]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{t.pcVault.integrityLabel}</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          {similarVaultGames.length > 0 && (
            <section className="mt-14 space-y-5 border-t border-[var(--border-hairline)] pt-10">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                {t.guide.similarYouMightLike}
              </h2>
              <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
                {similarVaultGames.map((vg) => (
                  <PcVaultGameCard key={vg.id} game={vg} />
                ))}
              </div>
            </section>
          )}
        </div>
      </article>
    );
  }

  /* ============================================================================
     NOT FOUND
     ============================================================================ */
  if (!externalGame) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <EmptyState
          title={t.explore.emptyTitle}
          subtitle={t.explore.emptySubtitle}
          action={
            <Link
              to="/web-arcade"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
            >
              {t.guide.backToExplore}
            </Link>
          }
        />
      </div>
    );
  }

  /* ============================================================================
     WEB ARCADE DETAIL VIEW (16:9 Key Art + Inline/Portal Play + Controls & Guide)
     ============================================================================ */
  const title = externalGame.title_en;
  const summary = lang === 'ar' ? externalGame.summary_ar : externalGame.summary_en;
  const guideText = lang === 'ar' ? externalGame.guide_ar : externalGame.guide_en;
  const tips = lang === 'ar' ? externalGame.tips_ar : externalGame.tips_en;
  const allowIframe = Boolean(
    externalGame.external_url?.trim() &&
      (externalGame.allow_iframe ?? externalGame.embeddable ?? false)
  );
  const galleryImages = [externalGame.cover_url, ...(externalGame.screenshots || [])].filter(Boolean);
  const favorited = isFavorite(externalGame.id);

  return (
    <article className="pb-16">
      {/* Full-Bleed Cinematic Game Cover Backdrop */}
      <div className="relative w-full">
        <div className="relative h-64 w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--surface-container)] md:h-96">
          <GameCoverImage
            src={galleryImages[activeShot] || externalGame.cover_url}
            title={externalGame.title_en}
            genre={externalGame.genre}
            description={externalGame.summary_en}
            tags={externalGame.tags}
            alt={title}
            loading="eager"
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/55 to-transparent"
          />
        </div>

        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <Link
            to="/web-arcade"
            className="absolute top-4 z-20 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B0D10]/75 px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] backdrop-blur-md transition-colors hover:border-white/35"
          >
            {lang === 'ar' ? (
              <ArrowRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowLeft className="h-3.5 w-3.5" />
            )}
            <span>{t.nav.explore}</span>
          </Link>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 md:px-8">
        {/* Artwork Card + Title + CTAs */}
        <section aria-label={title} className="-mt-20 mb-12 md:-mt-28">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:gap-8">
            <div className="aspect-[16/9] w-64 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-xl md:w-80">
              <GameCoverImage
                src={galleryImages[activeShot] || externalGame.cover_url}
                title={externalGame.title_en}
                genre={externalGame.genre}
                description={externalGame.summary_en}
                tags={externalGame.tags}
                alt={title}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-1 flex-col gap-3 pb-1">
              <div className="font-mono-tabular flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--accent)]">
                  {getPlatformLabel(externalGame.platform, lang)}
                </span>
                <span>·</span>
                <span>{t.genres[externalGame.genre] ?? externalGame.genre}</span>
                <span>·</span>
                <span>{externalGame.playtime_label}</span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] md:text-[42px]">
                <bdi dir="ltr">{title}</bdi>
              </h1>

              {/* Action CTA Row */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {allowIframe ? (
                  <button
                    type="button"
                    onClick={() => setInlinePlayerOpen((prev) => !prev)}
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <Play className="h-4 w-4 fill-current rtl:rotate-180" />
                    <span>
                      {inlinePlayerOpen ? t.guide.closeInlineFrame : t.guide.playInlineFrame}
                    </span>
                  </button>
                ) : (
                  <a
                    href={externalGame.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{t.guide.playOfficial}</span>
                  </a>
                )}

                {allowIframe && (
                  <a
                    href={externalGame.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                  >
                    <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>{t.guide.playOfficial}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => toggleFavorite(externalGame.id)}
                  aria-pressed={favorited}
                  aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    favorited
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleBookmark}
                  aria-pressed={bookmarked}
                  aria-label={bookmarked ? t.guide.bookmarkSaved : t.guide.bookmarkSave}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                    bookmarked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleBuildSimilar}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{t.guide.buildSimilar}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Inline Embeddable Player */}
        {inlinePlayerOpen && allowIframe && (
          <section className="mb-12 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-container)] p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{title}</span>
              </span>
              <button
                type="button"
                onClick={() => setInlinePlayerOpen(false)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t.guide.closeInlineFrame}</span>
              </button>
            </div>
            <div className="aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-md)] bg-[#090B0E]">
              <iframe
                src={externalGame.external_url}
                title={title}
                sandbox="allow-scripts allow-pointer-lock allow-forms"
                allow="fullscreen; autoplay; gamepad; pointer-lock"
                referrerPolicy="no-referrer"
                className="h-full w-full border-0"
              />
            </div>
            <a
              href={externalGame.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex text-xs font-semibold text-[var(--accent)] underline underline-offset-2"
            >
              {t.guide.inlineFrameFallback}
            </a>
          </section>
        )}

        {/* Architectural 2-Column Body: Overview, Walkthrough & Controls Sidebar */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-3">
          <div className="space-y-10 lg:col-span-2">
            <section>
              <h2 className="font-display mb-3 text-xl font-semibold text-[var(--text-primary)]">
                {t.guide.tabs.overview}
              </h2>
              <p className="max-w-prose text-[15px] leading-relaxed text-[var(--text-secondary)]">
                {summary}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {externalGame.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </section>

            <section>
              <h2 className="font-display mb-3 text-xl font-semibold text-[var(--text-primary)]">
                {t.guide.walkthroughHeading}
              </h2>
              <p className="max-w-prose text-[15px] leading-relaxed text-[var(--text-secondary)]">
                {guideText}
              </p>

              {tips.length > 0 && (
                <ol className="mt-5 space-y-2.5">
                  {tips.map((tip, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3.5 text-sm text-[var(--text-secondary)]"
                    >
                      <span className="font-mono-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{tip}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {galleryImages.length > 1 && (
              <section>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {galleryImages.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveShot(idx)}
                      className={`h-16 w-28 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity ${
                        activeShot === idx
                          ? 'border-[var(--accent)] opacity-100'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <GameCoverImage
                        src={img}
                        title={externalGame.title_en}
                        genre={externalGame.genre}
                        description={externalGame.summary_en}
                        tags={externalGame.tags}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Controls & Metadata Sidebar */}
          <aside className="lg:col-span-1">
            <div className="theme-surface rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6">
              <h2 className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]">
                {t.guide.tabs.controls}
              </h2>
              <div className="space-y-3">
                {externalGame.controls_json.map((ctrl, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ctrl.keys.map((k) => (
                        <kbd
                          key={k}
                          className="font-mono-tabular rounded border border-[var(--border-strong)] bg-[var(--surface-container)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {lang === 'ar' ? ctrl.actionAr : ctrl.actionEn}
                    </span>
                  </div>
                ))}
              </div>

              <dl className="mt-5 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2 text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[var(--text-secondary)]">{t.guide.difficulty}</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {t.explore.difficulty[externalGame.difficulty]}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[var(--text-secondary)]">{t.guide.playtime}</dt>
                  <dd className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {externalGame.playtime_label}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>

        {/* Similar Games Shelf */}
        {similarItems.length > 0 && (
          <div className="mt-14 border-t border-[var(--border-hairline)] pt-10">
            <GameCarouselShelf
              title={t.guide.similarYouMightLike}
              subtitle={t.guide.similarYouMightLikeSub}
              count={similarItems.length}
              viewAllLabel={t.explore.viewAll}
              viewAllTo={`/web-arcade?genre=${encodeURIComponent(externalGame.genre)}`}
            >
              {similarItems.map((item) => (
                <div
                  key={`${item.kind}-${item.game.id}`}
                  className="w-[280px] shrink-0 snap-start sm:w-[305px]"
                >
                  {item.kind === 'external' ? (
                    <ExternalGameCard
                      game={item.game}
                      bookmarked={bookmarkedIds.includes(item.game.id)}
                      onToggleBookmark={handleToggleRecommendedBookmark}
                    />
                  ) : (
                    <CommunityGameCard game={item.game} />
                  )}
                </div>
              ))}
            </GameCarouselShelf>
          </div>
        )}

        {relatedCommunity.length > 0 && (
          <section className="mt-12 space-y-5 border-t border-[var(--border-hairline)] pt-10">
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {t.guide.relatedCommunity}
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedCommunity.map((cg) => (
                <CommunityGameCard key={cg.id} game={cg} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
};
