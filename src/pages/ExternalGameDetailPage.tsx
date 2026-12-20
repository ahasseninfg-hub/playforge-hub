import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ExternalLink,
  Heart,
  Sparkles,
  Star,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExternalGameCard } from '../components/GameCard';
import { GameCoverImage } from '../components/GameCoverImage';
import { getPlatformLabel } from '../config/platforms';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { SEED_EXTERNAL_GAMES } from '../data/seedExternalGames';
import { dataProvider } from '../services/dataProvider';
import type { ExternalGame, StudioBridgePrefill } from '../types';
import { useFavorites } from '../utils/favorites';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';
import { getSimilarGamesForExternal } from '../utils/recommendations';
import { getSafeExternalGameUrl } from '../utils/externalGameUrl';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';

export const ExternalGameDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const { isFavorite, toggleFavorite } = useFavorites();
  const navigate = useNavigate();

  const initialExternal = SEED_EXTERNAL_GAMES.find((e) => e.slug === slug) ?? null;

  const [externalGame, setExternalGame] = useState<ExternalGame | null>(initialExternal);
  const [similarGames, setSimilarGames] = useState<ExternalGame[]>(() =>
    initialExternal
      ? getSimilarGamesForExternal(initialExternal, SEED_EXTERNAL_GAMES, [], 6)
          .flatMap((item) => item.kind === 'external' ? [item.game] : [])
      : []
  );
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [activeShot, setActiveShot] = useState(0);
  const [loading, setLoading] = useState(!initialExternal);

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
    const preExt = SEED_EXTERNAL_GAMES.find((e) => e.slug === slug) ?? null;
    if (!preExt) setLoading(true);

    dataProvider.listExternalGames()
      .catch(() => SEED_EXTERNAL_GAMES)
      .then((games) => {
        if (!active) return;
        const allExternal = games.length ? games : SEED_EXTERNAL_GAMES;
        const foundExt = allExternal.find((game) => game.slug === slug) ?? null;
        setExternalGame(foundExt);
        setActiveShot(0);

        if (foundExt) {
          setSimilarGames(
            getSimilarGamesForExternal(foundExt, allExternal, [], 6)
              .flatMap((item) => item.kind === 'external' ? [item.game] : [])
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
                <span>{formatPlaytimeLabel(externalGame.playtime_label, lang)}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                  <Star aria-hidden="true" className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />
                  {(externalGame.rating ?? 4.5).toFixed(1)}
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] md:text-[42px]">
                <bdi dir="ltr">{title}</bdi>
              </h1>

              <div className="flex flex-wrap gap-2">
                {externalGame.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {/* Action CTA Row */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {launchUrl && (
                  <a
                    href={launchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>{t.guide.playOfficial}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleBuildSimilar}
                  className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm font-bold text-[var(--accent)] transition-colors hover:border-[var(--accent-hover)] hover:bg-[var(--surface-container-high)]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{t.guide.buildSimilar}</span>
                </button>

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
              </div>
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
                    {formatPlaytimeLabel(externalGame.playtime_label, lang)}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>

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
                  bookmarked={bookmarkedIds.includes(game.id)}
                  onToggleBookmark={handleToggleRecommendedBookmark}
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
