import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Heart,
  Pencil,
  Star,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExternalGameCard } from '../components/GameCard';
import { GameCoverImage } from '../components/GameCoverImage';
import { GameDetailsCard } from '../components/GameDetailsCard';
import { SavedGameButton } from '../components/SavedGameButton';
import { getPlatformLabel } from '../config/platforms';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import { getDeveloperPublishedGameByRoute } from '../services/gameSubmissionService';
import { useSavedGames } from '../hooks/useSavedGames';
import type { DeveloperPublishedGame, ExternalGame } from '../types';
import { useFavorites } from '../utils/favorites';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';
import { getSimilarGamesForExternal } from '../utils/recommendations';
import { getSafeExternalGameUrl } from '../utils/externalGameUrl';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';
import { readOptionalGameDetails } from '../utils/gameDetails';
import {
  DeveloperGameAttribution,
  DeveloperGameCommentsSection,
  DeveloperGameLikeButton,
  useDeveloperPublishedGame,
} from '../components/DeveloperGameInteractions';
import { DeveloperRightsNotice } from '../components/DeveloperRightsNotice';
import { DeveloperGameRankNotice } from '../components/DeveloperGameRankNotice';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';
import { useAuth } from '../contexts/AuthContext';

function fromPublishedWebGame(game: DeveloperPublishedGame, slug: string, route: string): ExternalGame | null {
  if (game.platform !== 'web' || game.published_route !== route || !/^\/game\/[A-Za-z0-9_%.-]+$/.test(route)) {
    return null;
  }

  const metadata = game.platform_meta ?? {};
  const optionalDetails = readOptionalGameDetails(metadata);
  const metadataText = (key: string, fallback: string) => {
    const value = metadata[key];
    return typeof value === 'string' && value.trim() ? value : fallback;
  };

  return {
    id: game.published_game_id || game.id,
    slug,
    title_en: game.title,
    title_ar: metadataText('title_ar', game.title),
    summary_en: metadataText('summary_en', game.description),
    summary_ar: metadataText('summary_ar', game.description),
    guide_en: '',
    guide_ar: '',
    tips_en: [],
    tips_ar: [],
    controls_json: [],
    controls: optionalDetails.controls,
    external_url: game.game_url,
    platform: 'Web',
    genre: game.genre,
    genres: [game.genre],
    ...(optionalDetails.difficulty ? { difficulty: optionalDetails.difficulty } : {}),
    ...(optionalDetails.estimated_duration
      ? { estimated_duration: optionalDetails.estimated_duration, playtime_label: optionalDetails.estimated_duration }
      : {}),
    cover_url: game.cover_image_url,
    screenshots: [],
    tags: Array.isArray(game.tags) ? game.tags : [],
    created_at: game.created_at,
    playMode: 'external',
    category: 'browser',
    allow_iframe: false,
    embeddable: false,
    rating: typeof metadata.rating === 'number' ? metadata.rating : 4.5,
  };
}

export const ExternalGameDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { lang, t } = useLanguage();
  const { user } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const savedGames = useSavedGames();
  const developerGame = useDeveloperPublishedGame(slug ? `/game/${encodeURIComponent(slug)}` : '');

  const [externalGame, setExternalGame] = useState<ExternalGame | null>(null);
  const [similarGames, setSimilarGames] = useState<ExternalGame[]>([]);
  const [activeShot, setActiveShot] = useState(0);
  const [loading, setLoading] = useState(true);
  const [canEditWebGames, setCanEditWebGames] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user || !developerGame) { setCanEditWebGames(false); return; }
    void dataProvider.getAdminAccess().then((access) => {
      if (active) setCanEditWebGames(access.isOwner || (access.scopes.manage_web_games && access.permissions.can_edit_games));
    }).catch(() => { if (active) setCanEditWebGames(false); });
    return () => { active = false; };
  }, [developerGame?.id, user?.id]);

  useEffect(() => {
    const path = `/game/${encodeURIComponent(slug ?? '')}`;
    const defaultMetadata = getDefaultSeoMetadata(lang);
    const title = externalGame
      ? `${lang === 'ar' ? externalGame.title_ar : externalGame.title_en} — PlayForge Hub`
      : `${slug || (lang === 'ar' ? 'لعبة' : 'Game')} — PlayForge Hub`;
    const description = externalGame
      ? lang === 'ar' ? externalGame.summary_ar : externalGame.summary_en
      : defaultMetadata.description;
    updatePageMetadata({
      path,
      lang,
      title,
      description,
      image: externalGame?.cover_url,
    });
  }, [slug, externalGame, lang]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);

    dataProvider.listExternalGames()
      .catch(() => [])
      .then(async (games) => {
        if (!active) return;
        let foundExt = games.find((game) => game.slug === slug) ?? null;
        if (!foundExt) {
          try {
            const route = `/game/${encodeURIComponent(slug)}`;
            const publishedGame = await getDeveloperPublishedGameByRoute(route);
            if (active && publishedGame) foundExt = fromPublishedWebGame(publishedGame, slug, route);
          } catch {
            // A missing public developer-game record should preserve the regular not-found state.
          }
        }
        if (!active) return;
        setExternalGame(foundExt);
        setActiveShot(0);

        if (foundExt) {
          setSimilarGames(
            getSimilarGamesForExternal(foundExt, games, 6)
          );
        } else {
          setSimilarGames([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);



  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="pf-skeleton h-80 rounded-[var(--radius-lg)]" />
      </div>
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
     WEB ARCADE DETAIL VIEW (16:9 Key Art + Direct Launch + Controls & Guide)
     ============================================================================ */
  const title = lang === 'ar' ? externalGame.title_ar : externalGame.title_en;
  const summary = lang === 'ar' ? externalGame.summary_ar : externalGame.summary_en;
  const guideText = lang === 'ar' ? externalGame.guide_ar : externalGame.guide_en;
  const tips = lang === 'ar' ? externalGame.tips_ar : externalGame.tips_en;
  const launchUrl = getSafeExternalGameUrl(externalGame.external_url);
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
            className="absolute top-4 z-20 inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#0B0D10]/75 px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] backdrop-blur-md transition-colors hover:border-white/35"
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
                <span>{getUnifiedCategoryLabel(externalGame.genre, lang)}</span>
                {externalGame.playtime_label && <><span>·</span><span>{formatPlaytimeLabel(externalGame.playtime_label, lang)}</span></>}
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                  <Star aria-hidden="true" className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />
                  {(externalGame.rating ?? 4.5).toFixed(1)}
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] md:text-[42px]">
                <bdi dir="auto" style={{ unicodeBidi: 'isolate' }}>{title}</bdi>
              </h1>

              {developerGame && <DeveloperGameAttribution game={developerGame} />}
              {developerGame && canEditWebGames && <Link to={`/forge-admin?tab=developer-games&edit=${encodeURIComponent(developerGame.id)}`} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--accent)]"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />{lang === 'ar' ? 'تعديل في الإدارة' : 'Edit in Admin'}</Link>}

              <div className="flex flex-wrap gap-2">
                {externalGame.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    <bdi dir="ltr">#{tag}</bdi>
                  </span>
                ))}
              </div>

              {/* Action CTA Row */}
              <div className="grid gap-2 pt-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                {launchUrl && (
                  <a
                    href={launchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{t.guide.playOfficial}</span>
                  </a>
                )}


                {developerGame ? <DeveloperGameLikeButton game={developerGame} /> : <button
                    type="button"
                    onClick={() => toggleFavorite(externalGame.id)}
                    aria-pressed={favorited}
                    aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
                    className={`inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      favorited
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                  </button>}

                <SavedGameButton
                  size="regular"
                  saved={savedGames.isSaved('web_arcade', externalGame.slug)}
                  pending={savedGames.isPending('web_arcade', externalGame.slug)}
                  onClick={() => void savedGames.toggleSavedGame({
                    catalog: 'web_arcade',
                    slug: externalGame.slug,
                    title,
                    coverUrl: externalGame.cover_url,
                  })}
                />
              </div>
              {developerGame && <DeveloperGameRankNotice submissionId={developerGame.id} />}
              {launchUrl && (
                <p className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <ExternalLink aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <span>{t.guide.externalPortalNote}</span>
                </p>
              )}
            </div>
          </div>
        </section>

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
                    <bdi dir="ltr">#{tag}</bdi>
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

          {(externalGame.controls?.length || externalGame.controls_json.length || externalGame.difficulty || externalGame.estimated_duration || externalGame.playtime_label) ? <aside className="lg:col-span-1">
            <GameDetailsCard
              controls={externalGame.controls}
              legacyControls={externalGame.controls_json}
              difficulty={externalGame.difficulty}
              estimatedDuration={externalGame.estimated_duration ?? externalGame.playtime_label}
              isArabic={lang === 'ar'}
            />
          </aside> : null}
        </div>

        <DeveloperRightsNotice title={title} submissionId={developerGame?.id} />
        {developerGame && <DeveloperGameCommentsSection game={developerGame} />}

        {similarGames.length > 0 && (
          <section className="mt-14 space-y-5 border-t border-[var(--border-hairline)] pt-10">
            <header>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                {t.guide.similarYouMightLike}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {t.guide.similarYouMightLikeSub}
              </p>
            </header>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similarGames.map((game, index) => (
                <ExternalGameCard
                  key={game.slug}
                  game={game}
                  saved={savedGames.isSaved('web_arcade', game.slug)}
                  savePending={savedGames.isPending('web_arcade', game.slug)}
                  onToggleSave={(item) => void savedGames.toggleSavedGame({
                    catalog: 'web_arcade',
                    slug: item.slug,
                    title: lang === 'ar' ? item.title_ar : item.title_en,
                    coverUrl: item.cover_url,
                  })}
                  priority={index < 3}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
};
