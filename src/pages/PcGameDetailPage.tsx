import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ExternalLink, Gamepad2, Pencil, Star, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { GameCoverImage } from '../components/GameCoverImage';
import { GameDetailsCard } from '../components/GameDetailsCard';
import { SavedGameButton } from '../components/SavedGameButton';
import { GameFavoriteButton } from '../components/GameFavoriteButton';
import { PcSpecChecker } from '../components/PcSpecChecker';
import { SteamUpdatesWidget } from '../components/PcPulsePanels';
import { useLanguage } from '../contexts/LanguageContext';
import { useSavedGames } from '../hooks/useSavedGames';
import { dataProvider } from '../services/dataProvider';
import { getFreeGamesData, type FreeToPlayPcGame } from '../services/freeGamesService';
import { getFreeToGamePcDetails } from '../services/pcGameService';
import { getPcGameCatalog } from '../services/catalogService';
import type { PcGameDetail } from '../types/pcGame';
import { mapFreeToGamePcDetails, mapManagedPcGame, mergeVisiblePcGameCatalog } from '../utils/pcGameCatalog';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';
import {
  DeveloperGameAttribution,
  DeveloperGameCommentsSection,
  DeveloperGameLikeButton,
  useDeveloperPublishedGame,
} from '../components/DeveloperGameInteractions';
import { DeveloperRightsNotice } from '../components/DeveloperRightsNotice';
import { DeveloperGameRankNotice } from '../components/DeveloperGameRankNotice';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';
import {
  createStorefrontLink,
  STOREFRONT_DEFINITIONS,
  sortStorefrontLinks,
  type ResolvedStorefrontLink,
} from '../utils/pcStorefronts';

function safeHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443')
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function steamAppIdFromLinks(links: readonly ResolvedStorefrontLink[]): string {
  const steamLink = links.find((link) => link.platform === 'steam');
  if (!steamLink) return '';
  try {
    return /^\/app\/(\d{1,12})(?:\/|$)/.exec(new URL(steamLink.url).pathname)?.[1] ?? '';
  } catch {
    return '';
  }
}

function StorefrontIcon({ platform }: { platform: ResolvedStorefrontLink['platform'] }) {
  const label = platform.toUpperCase();
  if (platform === 'official') return <ExternalLink aria-hidden="true" className="h-5 w-5" />;
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-7 w-7 shrink-0 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {platform === 'steam' ? <><circle cx="19" cy="10" r="6" /><circle cx="19" cy="10" r="2" /><circle cx="8" cy="23" r="4" /><path d="m11.5 20.5 4-5" /></> :
        platform === 'epic' ? <><path d="M6 3.5h20v25H6z" /><text x="16" y="18" textAnchor="middle" className="fill-current stroke-none" fontSize="8" fontWeight="800">EPIC</text></> :
          platform === 'battlenet' ? <><path d="M16 3 19 13 29 16 19 19 16 29 13 19 3 16 13 13z" /><circle cx="16" cy="16" r="3" /></> :
            platform === 'riot' ? <text x="16" y="23" textAnchor="middle" className="fill-current stroke-none" fontSize="22" fontWeight="900">R</text> :
              platform === 'ea' ? <text x="16" y="21" textAnchor="middle" className="fill-current stroke-none" fontSize="13" fontWeight="900">EA</text> :
                platform === 'ubisoft' ? <><circle cx="16" cy="16" r="11" /><path d="M10 19c4-8 9-9 13-7-2 2-3 5-2 8-3-2-6-2-11-1z" /></> :
                  platform === 'gog' ? <text x="16" y="21" textAnchor="middle" className="fill-current stroke-none" fontSize="12" fontWeight="900">GOG</text> :
                    platform === 'xbox' ? <><path d="M8 8c5 0 8 3 8 3s3-3 8-3" /><path d="m7 11 18 13M25 11 7 24" /></> :
                      <><path d="M7 6h18v20H7z" /><path d="M11 11h10M11 16h6M11 21h10" /></>}
      <title>{label}</title>
    </svg>
  );
}

function fromFreeToGameListing(game: FreeToPlayPcGame): PcGameDetail {
  return mapFreeToGamePcDetails({
    id: game.id,
    title: game.title,
    description: game.description,
    genre: game.genre,
    publisher: game.publisher,
    developer: '',
    releaseDate: game.releaseDate,
    image: game.image,
    gameUrl: game.gameUrl,
    storeLinks: [],
    minimumRequirements: {},
    screenshots: [],
  });
}

function RequirementsPanel({
  minimum,
  recommended,
  lang,
}: {
  minimum: PcGameDetail['minimumRequirements'];
  recommended: PcGameDetail['recommendedRequirements'];
  lang: 'ar' | 'en';
}) {
  const isArabic = lang === 'ar';
  const fields: Array<[keyof PcGameDetail['minimumRequirements'], string, string]> = [
    ['os', 'نظام التشغيل', 'Operating system'],
    ['cpu', 'المعالج', 'CPU'],
    ['ram', 'الذاكرة', 'RAM'],
    ['gpu', 'بطاقة الرسومات', 'GPU'],
    ['storage', 'المساحة التخزينية', 'Storage'],
  ];
  const content = (requirements: PcGameDetail['minimumRequirements'], field: keyof PcGameDetail['minimumRequirements']) =>
    requirements[field] || (isArabic ? 'غير متوفر' : 'Not provided');

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold">{isArabic ? 'متطلبات النظام' : 'System Requirements'}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { title: isArabic ? 'الحد الأدنى' : 'Minimum', requirements: minimum },
          { title: isArabic ? 'الموصى به' : 'Recommended', requirements: recommended },
        ].map((set) => (
          <div key={set.title} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <h3 className="mb-3 text-sm font-bold text-[var(--accent)]">{set.title}</h3>
            <dl className="space-y-2.5">
              {fields.map(([field, arLabel, enLabel]) => (
                <div key={field} className="grid grid-cols-[minmax(90px,.35fr)_minmax(0,1fr)] gap-3 text-xs">
                  <dt className="font-semibold text-[var(--text-secondary)]">{isArabic ? arLabel : enLabel}</dt>
                  <dd className="break-words text-[var(--text-primary)]">{content(set.requirements, field)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}

const RelatedPcCard: React.FC<{ game: PcGameDetail; lang: 'ar' | 'en' }> = ({ game, lang }) => (
  <Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="group overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:-translate-y-1 hover:border-[var(--accent)]">
    <div className="aspect-video overflow-hidden bg-[var(--surface-container-high)]">
      <GameCoverImage src={game.coverUrl} title={game.titleEn} alt={lang === 'ar' ? game.titleAr : game.titleEn} loading="lazy" imageWidth={480} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
    </div>
    <div className="p-3">
      <h3 className="line-clamp-1 text-sm font-bold text-[var(--text-primary)]">{lang === 'ar' ? game.titleAr : game.titleEn}</h3>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">{game.genre || (lang === 'ar' ? 'ألعاب PC' : 'PC Games')}</p>
    </div>
  </Link>
);

export const PcGameDetailPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const { lang } = useLanguage();
  const savedGames = useSavedGames();
  const { user } = useAuth();
  const developerGame = useDeveloperPublishedGame(slug ? `/pc-game/${encodeURIComponent(slug)}` : '');
  const isArabic = lang === 'ar';
  const [game, setGame] = useState<PcGameDetail | null>(null);
  const [relatedGames, setRelatedGames] = useState<PcGameDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [activeShot, setActiveShot] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [canEditPcGames, setCanEditPcGames] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) { setCanEditPcGames(false); return; }
    void dataProvider.getAdminAccess().then((access) => {
      if (active) setCanEditPcGames(access.isOwner || (access.scopes.manage_pc_games && access.permissions.can_edit_games));
    }).catch(() => { if (active) setCanEditPcGames(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const metadata = getDefaultSeoMetadata(lang);
    updatePageMetadata({
      path: `/pc-game/${encodeURIComponent(slug)}`,
      lang,
      title: game ? `${isArabic ? game.titleAr : game.titleEn} — PlayForge Hub` : metadata.title,
      description: game ? (isArabic ? game.summaryAr : game.summaryEn) || metadata.description : metadata.description,
      image: game?.coverUrl,
      robots: loading ? 'index, follow' : game ? 'index, follow' : 'noindex, nofollow',
    });
  }, [game, isArabic, lang, loading, slug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setGame(null);
    setRelatedGames([]);
    setActiveShot(0);
    setLightboxOpen(false);

    const numericMatch = slug.match(/^ftg-(\d{1,10})$/i);
    const updateRelated = (current: PcGameDetail, candidates: PcGameDetail[]) => {
      const targetGenre = current.genre.trim().toLocaleLowerCase();
      const targetTags = new Set(current.tags.map((tag) => tag.toLocaleLowerCase()));
      const similar = candidates
        .filter((candidate) => candidate.slug !== current.slug)
        .map((candidate) => ({
          candidate,
          score:
            (candidate.genre.trim().toLocaleLowerCase() === targetGenre && targetGenre ? 3 : 0) +
            candidate.tags.reduce((sum, tag) => sum + (targetTags.has(tag.toLocaleLowerCase()) ? 1 : 0), 0),
        }))
        .sort((a, b) => b.score - a.score || a.candidate.titleEn.localeCompare(b.candidate.titleEn))
        .slice(0, 6)
        .map(({ candidate }) => candidate);
      setRelatedGames(similar);
    };

    void (async () => {
      const [catalogResult, managedResult, hiddenResult, detailsResult] = await Promise.allSettled([
        getPcGameCatalog(),
        dataProvider.listVisibleOfficialPcGames(),
        dataProvider.listHiddenManagedGameSlugs(),
        numericMatch ? getFreeToGamePcDetails(numericMatch[1]) : Promise.resolve(null),
      ]);
      if (!active) return;
      const catalogGames = catalogResult.status === 'fulfilled' ? catalogResult.value : [];
      const managedRows = managedResult.status === 'fulfilled' ? managedResult.value : [];
      const managedGames = managedRows.map((entry) => mapManagedPcGame(entry));
      const hiddenSlugs = new Set(hiddenResult.status === 'fulfilled'
        ? hiddenResult.value.filter((entry) => entry.catalog === 'pc_official').map((entry) => entry.slug)
        : []);
      const mergedCatalog = mergeVisiblePcGameCatalog(catalogGames, managedRows, hiddenSlugs);
      const foundManaged = managedGames.find((entry) => entry.slug === slug);
      const foundStatic = mergedCatalog.find((entry) => entry.slug === slug);
      const foundFreeToGame = detailsResult.status === 'fulfilled' && detailsResult.value
        ? mapFreeToGamePcDetails(detailsResult.value)
        : null;
      const found = foundManaged ?? foundStatic ?? foundFreeToGame;
      setGame(found ?? null);
      setFailed(!found);
      setLoading(false);

      if (found) {
        updateRelated(found, mergedCatalog);
        void getFreeGamesData().then((library) => {
          if (active) updateRelated(found, [
            ...mergedCatalog,
            ...library.freeToPlayPc.map(fromFreeToGameListing),
          ]);
        }).catch(() => undefined);
      }
    })().catch(() => {
      if (active) {
        setFailed(true);
        setLoading(false);
      }
    });

    return () => { active = false; };
  }, [slug]);

  const images = useMemo(() => game ? [...new Set([game.coverUrl, ...game.screenshots].filter(Boolean))] : [], [game]);
  const selectedImage = images[activeShot] || game?.coverUrl || '';
  const safeStoreLinks = useMemo(() => sortStorefrontLinks((game?.storeLinks ?? []).flatMap((link) => {
    const url = safeHttpsUrl(link.url);
    const safeLink = url ? createStorefrontLink(link.platform, url) : null;
    return safeLink ? [safeLink] : [];
  })), [game]);

  if (loading) {
    return <div className="mx-auto min-h-[65vh] max-w-7xl px-4 py-10 sm:px-6" aria-busy="true">
      <div className="pf-skeleton aspect-video rounded-3xl" />
      <div className="mt-6 space-y-3"><div className="pf-skeleton h-7 w-1/3 rounded" /><div className="pf-skeleton h-4 w-2/3 rounded" /></div>
    </div>;
  }

  if (!game || failed) {
    return <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]"><Gamepad2 className="h-7 w-7" /></span>
      <h1 className="mt-5 font-display text-2xl font-bold">{isArabic ? 'تعذر العثور على لعبة PC' : 'PC game not found'}</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">{isArabic ? 'قد تكون اللعبة مخفية أو أن مصدر البيانات غير متاح حالياً.' : 'The game may be hidden or its source is temporarily unavailable.'}</p>
      <Link to="/free-games" className="mt-5 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">{isArabic ? 'العودة إلى الألعاب المجانية' : 'Back to Free Games'}</Link>
    </main>;
  }

  const title = isArabic ? game.titleAr : game.titleEn;
  const summary = isArabic ? game.summaryAr : game.summaryEn;
  const sourceLabel = game.source === 'freetogame'
    ? 'FreeToGame'
    : isArabic ? 'كتالوج PlayForge الرسمي' : 'PlayForge Official Catalog';
  const weight = game.performanceWeight ?? 'medium';
  const primaryStore = safeStoreLinks[0];
  const steamAppId = steamAppIdFromLinks(safeStoreLinks);
  const primaryStoreLabel = primaryStore
    ? (isArabic
      ? STOREFRONT_DEFINITIONS.find(({ id }) => id === primaryStore.platform)?.labelAr
      : primaryStore.label)
    : '';

  const scrollToStorefronts = () => document.getElementById('official-storefronts')?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <article className="pb-16" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="relative w-full">
        <div className="relative h-64 w-full overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--surface-container)] md:h-96">
          <GameCoverImage src={selectedImage} title={game.titleEn} genre={game.genre} description={game.summaryEn} tags={game.tags} alt={title} loading="eager" fetchPriority="high" imageWidth={1600} className="h-full w-full object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/55 to-transparent" />
        </div>
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <Link to="/free-games" className="absolute top-4 z-20 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B0D10]/75 px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] backdrop-blur-md transition-colors hover:border-white/35">
            {isArabic ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{isArabic ? 'الألعاب المجانية' : 'Free Games'}</span>
          </Link>
        </div>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 md:px-8">
        <section aria-label={title} className="-mt-20 mb-10 md:-mt-28">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:gap-8">
            <button type="button" onClick={() => setLightboxOpen(true)} aria-label={isArabic ? 'تكبير صورة اللعبة' : 'Open game artwork'} className="aspect-[16/9] w-64 shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] text-start shadow-xl md:w-80">
              <GameCoverImage src={selectedImage} title={game.titleEn} genre={game.genre} description={game.summaryEn} tags={game.tags} alt={title} loading="eager" fetchPriority="high" imageWidth={800} className="h-full w-full object-cover" />
            </button>
            <div className="flex flex-1 flex-col gap-3 pb-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--accent)]">{sourceLabel}</span><span>·</span><span>{getUnifiedCategoryLabel(game.genre, lang)}</span>
                {game.rating !== undefined && <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />{game.rating.toFixed(1)}</span>}
                {game.releaseDate && <span>· {game.releaseDate}</span>}
              </div>
              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--text-primary)] md:text-[42px]"><bdi dir="auto">{title}</bdi></h1>
              {developerGame && <DeveloperGameAttribution game={developerGame} />}
              {canEditPcGames && <Link to={developerGame ? `/forge-admin?tab=developer-games&edit=${encodeURIComponent(developerGame.id)}` : '/forge-admin?tab=pc-games'} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--accent)]"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'تعديل في الإدارة' : 'Edit in Admin'}</Link>}
              <div className="flex flex-wrap gap-2">
                {game.tags.map((tag) => <span key={tag} className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"><bdi dir="ltr">#{tag}</bdi></span>)}
              </div>
              {(game.publisher || game.developer) && (
                <p className="break-words text-xs text-[var(--text-secondary)]">
                  {game.publisher && <span>{isArabic ? 'الناشر' : 'Publisher'}: <bdi dir="auto">{game.publisher}</bdi></span>}
                  {game.publisher && game.developer && <span> · </span>}
                  {game.developer && <span>{isArabic ? 'المطور' : 'Developer'}: <bdi dir="auto">{game.developer}</bdi></span>}
                </p>
              )}
              {primaryStore && (
                <div className="grid gap-2 pt-1 sm:flex sm:flex-wrap">
                  <a href={primaryStore.url} target="_blank" rel="noopener noreferrer" className="btn-tactile inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] sm:w-auto">
                    <StorefrontIcon platform={primaryStore.platform} />
                    <bdi dir={isArabic ? 'rtl' : 'ltr'} className="max-w-full break-words">{isArabic ? `احصل عليها عبر ${primaryStoreLabel}` : `Get on ${primaryStoreLabel}`}</bdi>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  {safeStoreLinks.length > 1 && (
                    <button type="button" onClick={scrollToStorefronts} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-sm font-semibold text-[var(--accent)] transition hover:border-[var(--accent)] sm:w-auto">
                      +{safeStoreLinks.length - 1} {isArabic ? 'منصات أخرى' : 'more stores'}
                    </button>
                  )}
                </div>
              )}
              <p className="break-words text-xs leading-relaxed text-[var(--text-secondary)]">
                {isArabic ? 'روابط المتاجر الرسمية فقط — تفتح في نافذة جديدة.' : 'Official storefront links only — each opens in a new tab.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {developerGame ? <DeveloperGameLikeButton game={developerGame} /> : <GameFavoriteButton gameId={`pc:${game.slug}`} />}
                {game.source !== 'freetogame' && <SavedGameButton
                  size="regular"
                  saved={savedGames.isSaved('pc_official', game.slug)}
                  pending={savedGames.isPending('pc_official', game.slug)}
                  onClick={() => void savedGames.toggleSavedGame({ catalog: 'pc_official', slug: game.slug, title, coverUrl: game.coverUrl })}
                />}
              </div>
              {developerGame && <DeveloperGameRankNotice submissionId={developerGame.id} />}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
            <section>
              <h2 className="mb-3 font-display text-xl font-bold">{isArabic ? 'نبذة عن اللعبة' : 'About this game'}</h2>
              <p dir="auto" className="max-w-prose break-words whitespace-pre-line text-[15px] leading-relaxed text-[var(--text-secondary)]">{summary || (isArabic ? 'لا يوجد وصف متاح حالياً.' : 'No description is available yet.')}</p>
            </section>
            <GameDetailsCard controls={game.controls} difficulty={game.difficulty} estimatedDuration={game.estimated_duration} isArabic={isArabic} />
            {safeStoreLinks.length > 0 && (
              <section id="official-storefronts" className="scroll-mt-24 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
                <div className="mb-4">
                  <h2 className="font-display text-xl font-bold">{isArabic ? 'روابط المتاجر الرسمية' : 'Official Storefronts'}</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{isArabic ? 'روابط مباشرة موثقة، مرتبة حسب المنصة.' : 'Verified direct links, ordered by platform.'}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {safeStoreLinks.map((link) => (
                    <a key={link.platform} href={link.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-[72px] min-w-0 items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-3 transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-primary)]"><StorefrontIcon platform={link.platform} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-[var(--text-primary)]">{isArabic ? STOREFRONT_DEFINITIONS.find(({ id }) => id === link.platform)?.labelAr : link.label}</span>
                        <bdi dir="ltr" className="mt-0.5 block truncate text-start text-xs text-[var(--text-secondary)]">{link.domain}</bdi>
                      </span>
                      <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition group-hover:text-[var(--accent)]" />
                    </a>
                  ))}
                </div>
              </section>
            )}
            <RequirementsPanel minimum={game.minimumRequirements} recommended={game.recommendedRequirements} lang={lang} />
            <PcSpecChecker requirements={{
              minimum: game.minimumRequirements,
              recommended: game.recommendedRequirements,
              performanceWeight: weight,
            }} />
            {images.length > 1 && (
              <section>
                <h2 className="mb-3 font-display text-xl font-bold">{isArabic ? 'لقطات الشاشة' : 'Screenshots'}</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {images.map((image, index) => (
                    <button key={`${image}-${index}`} type="button" onClick={() => { setActiveShot(index); setLightboxOpen(true); }} className="aspect-video overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]">
                      <GameCoverImage src={image} title={game.titleEn} alt={`${title} screenshot ${index + 1}`} loading={index < 3 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'auto'} imageWidth={720} className="h-full w-full object-cover transition duration-300 hover:scale-105" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
              <h2 className="mb-3 font-display text-lg font-bold">{isArabic ? 'تفاصيل اللعبة' : 'Game details'}</h2>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-xs text-[var(--text-tertiary)]">{isArabic ? 'التصنيف' : 'Category'}</dt><dd className="mt-1 font-semibold">{getUnifiedCategoryLabel(game.genre, lang)}</dd></div>
                {game.releaseDate && <div><dt className="text-xs text-[var(--text-tertiary)]">{isArabic ? 'تاريخ الإصدار' : 'Release date'}</dt><dd className="mt-1 font-semibold">{game.releaseDate}</dd></div>}
                <div><dt className="text-xs text-[var(--text-tertiary)]">{isArabic ? 'المصدر' : 'Source'}</dt><dd className="mt-1 font-semibold">{sourceLabel}</dd></div>
              </dl>
            </section>
            {steamAppId && <SteamUpdatesWidget appId={steamAppId} gameTitle={game.titleEn} />}
          </aside>
        </div>

        <DeveloperRightsNotice title={title} submissionId={developerGame?.id} />
        {developerGame && <DeveloperGameCommentsSection game={developerGame} />}

        {relatedGames.length > 0 && (
          <section className="mt-12">
            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{isArabic ? 'ألعاب PC مشابهة مقترحة' : 'Similar PC Games'}</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{isArabic ? 'ألعاب من النوع نفسه أو قريبة من اهتماماتك.' : 'Games in the same genre or with related tags.'}</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {relatedGames.map((item) => <RelatedPcCard key={`${item.source}-${item.slug}`} game={item} lang={lang} />)}
            </div>
          </section>
        )}
      </div>

      {lightboxOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label={isArabic ? 'معرض صور اللعبة' : 'Game image gallery'} onClick={() => setLightboxOpen(false)}>
          <button type="button" onClick={() => setLightboxOpen(false)} aria-label={isArabic ? 'إغلاق' : 'Close'} className="absolute end-4 top-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white"><X className="h-5 w-5" /></button>
          <div className="relative max-h-[90dvh] w-full max-w-6xl overflow-y-auto overscroll-contain" onClick={(event) => event.stopPropagation()}>
            <GameCoverImage src={selectedImage} title={game.titleEn} alt={title} loading="eager" imageWidth={1800} className={`w-full rounded-xl object-contain ${images.length > 1 ? 'max-h-[64dvh]' : 'max-h-[72dvh]'}`} />
            {images.length > 1 && (
              <div className="mt-3 flex justify-center gap-2">
                {images.map((image, index) => <button key={`${image}-lightbox`} type="button" aria-label={`${index + 1}`} aria-pressed={activeShot === index} onClick={() => setActiveShot(index)} className={`h-12 w-20 overflow-hidden rounded-md border-2 ${activeShot === index ? 'border-[var(--accent)]' : 'border-transparent opacity-60'}`}><GameCoverImage src={image} title={game.titleEn} alt="" className="h-full w-full object-cover" /></button>)}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
};

export default PcGameDetailPage;