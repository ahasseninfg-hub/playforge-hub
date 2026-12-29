import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Code2, ExternalLink, Gamepad2, Globe2, Heart, Monitor, Search, Smartphone, UserRound } from 'lucide-react';
import type { DeveloperPublishedGame, GameSubmissionPlatform } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { listDeveloperPublishedGames } from '../services/gameSubmissionService';
import { parseSafeSubmissionUrl } from '../utils/gameSubmission';
import { GameCarouselShelf } from '../components/GameCarouselShelf';
import { getDeveloperGameLikeCounts, DEVELOPER_GAME_LIKES_UPDATED_EVENT } from '../services/developerGameEngagementService';
import { getUnifiedCategoryLabel, legacyCategoryParam, normalizeUnifiedCategory, UNIFIED_CATEGORIES } from '../utils/unifiedCategories';
import {
  formatPublicLikeCount,
  rankDeveloperGames,
  shouldShowPublicLikeCount,
  SHOW_PUBLIC_RANK_BADGES,
  sortDeveloperGameCategoryRows,
  sortDeveloperGamesForDisplay,
  sortNewestDeveloperGames,
} from '../utils/developerGameRanking';
import { UnifiedCategorySelect } from '../components/UnifiedCategorySelect';
import { MobileGameMedia } from '../components/MobileGameMedia';
import { cleanMobileGameDescription, getDeduplicatedMobileDeveloper, getMobileGameOriginLabel } from '../utils/mobileGamePresentation';

type PlatformFilter = 'all' | GameSubmissionPlatform;

function parsePlatform(value: string | null): PlatformFilter {
  return value === 'web' || value === 'mobile' || value === 'pc' ? value : 'all';
}

export function filterDeveloperGames(
  games: readonly DeveloperPublishedGame[],
  platform: PlatformFilter,
  query: string,
  genre: string,
): DeveloperPublishedGame[] {
  const normalized = query.trim().toLocaleLowerCase();
  return games.filter((game) => {
    if (platform !== 'all' && game.platform !== platform) return false;
    if (genre !== 'all' && normalizeUnifiedCategory(game.genre) !== normalizeUnifiedCategory(genre)) return false;
    if (!normalized) return true;
    return [game.title, game.platform_meta.title_ar, game.developer_name, game.genre,
      getUnifiedCategoryLabel(game.genre, 'ar'), getUnifiedCategoryLabel(game.genre, 'en'), game.description, ...game.tags]
      .filter((value): value is string => typeof value === 'string')
      .some((value) => value.toLocaleLowerCase().includes(normalized));
  });
}

const PLATFORM_LABELS: Record<PlatformFilter, [string, string]> = {
  all: ['الكل', 'All'], web: ['ألعاب الويب', 'Web Games'], mobile: ['ألعاب الهاتف', 'Mobile Games'], pc: ['ألعاب PC', 'PC Games'],
};

export const DeveloperGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const [params, setParams] = useSearchParams();
  const arabic = lang === 'ar';
  const text = (ar: string, en: string) => arabic ? ar : en;
  const [games, setGames] = useState<DeveloperPublishedGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const hasLoadedGames = useRef(false);
  const [query, setQuery] = useState('');
  const platform = parsePlatform(params.get('platform'));
  const requestedGenre = legacyCategoryParam(params.get('category') ?? params.get('genre'));
  const genre = requestedGenre === 'all' ? 'all' : requestedGenre;
  const [likesBySubmission, setLikesBySubmission] = useState<Record<string, number>>({});
  const [likesLoading, setLikesLoading] = useState(true);
  const [likesFailed, setLikesFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const refresh = () => {
      const version = ++requestVersion;
      void listDeveloperPublishedGames()
        .then((items) => {
          if (active && version === requestVersion) {
            setGames(items);
            hasLoadedGames.current = true;
            setLoadError(false);
            void getDeveloperGameLikeCounts(items.map((game) => game.id))
              .then((counts) => { if (active && version === requestVersion) { setLikesBySubmission(counts); setLikesFailed(false); } })
              .catch(() => { if (active && version === requestVersion) { setLikesFailed(true); setLikesBySubmission({}); } })
              .finally(() => { if (active && version === requestVersion) setLikesLoading(false); });
          }
        })
        .catch(() => {
          if (active && version === requestVersion) {
            if (!hasLoadedGames.current) {
              setLoadError(true);
              setLikesLoading(false);
            }
          }
        })
        .finally(() => { if (active && version === requestVersion) setLoading(false); });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const refreshInterval = window.setInterval(refreshWhenVisible, 60_000);
    const onLikesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ submissionId?: string; likesCount?: number }>).detail;
      if (!detail || typeof detail.submissionId !== 'string' || !Number.isFinite(detail.likesCount)) return;
      setLikesBySubmission((current) => ({ ...current, [detail.submissionId!]: Math.max(0, Math.floor(detail.likesCount!)) }));
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(DEVELOPER_GAME_LIKES_UPDATED_EVENT, onLikesUpdated);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(DEVELOPER_GAME_LIKES_UPDATED_EVENT, onLikesUpdated);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  const ranked = useMemo(() => rankDeveloperGames(games, likesBySubmission), [games, likesBySubmission]);
  const filtered = useMemo(() => ranked.filter(({ game }) => filterDeveloperGames([game], platform, query, genre).length > 0), [ranked, platform, query, genre]);
  const newestGames = useMemo(() => {
    if (genre !== 'all' || query.trim()) return [];
    const rankedById = new Map(filtered.map((entry) => [entry.game.id, entry]));
    return sortNewestDeveloperGames(filtered.map((entry) => entry.game))
      .slice(0, 5)
      .flatMap((game) => {
        const entry = rankedById.get(game.id);
        return entry ? [entry] : [];
      });
  }, [filtered, genre, query]);
  const counts = useMemo(() => ({
    all: games.length,
    web: games.filter((game) => game.platform === 'web').length,
    mobile: games.filter((game) => game.platform === 'mobile').length,
    pc: games.filter((game) => game.platform === 'pc').length,
  }), [games]);
  const categoryRows = useMemo(() => sortDeveloperGameCategoryRows(UNIFIED_CATEGORIES.map(({ key }) => ({
    category: key,
    games: sortDeveloperGamesForDisplay(filtered.filter((entry) => entry.category === key)),
  }))), [filtered]);

  const setPlatform = (next: PlatformFilter) => {
    const updated = new URLSearchParams(params);
    if (next === 'all') updated.delete('platform'); else updated.set('platform', next);
    setParams(updated, { replace: true });
  };
  const setGenre = (next: string) => {
    const updated = new URLSearchParams(params);
    if (next === 'all') updated.delete('genre'); else updated.set('genre', normalizeUnifiedCategory(next));
    setParams(updated, { replace: true });
  };

  return <main className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
    <header className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] p-5 shadow-xl shadow-black/20 sm:p-8 lg:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-24 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -end-12 -bottom-28 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
      <div className="relative flex min-w-0 flex-col justify-between gap-6 lg:flex-row lg:items-center lg:gap-8">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-violet-200"><Code2 aria-hidden="true" className="h-4 w-4 text-violet-300" />{text('مساحة المطورين', 'Developer Showcase')}</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">{text('ألعاب المطورين', 'Developer Games')}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">{text('اكتشف ألعاباً وروابط رسمية أرسلها مطوروها واعتمدها فريق PlayForge.', 'Discover developer-submitted games and direct official links reviewed by PlayForge.')}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:w-full lg:max-w-[24rem] lg:shrink-0">
          <div role="group" aria-label={text('إحصاءات ألعاب المطورين', 'Developer games statistics')} className="grid grid-cols-3 gap-2">
            {(['web', 'mobile', 'pc'] as const).map((key) => {
              const Icon = key === 'web' ? Globe2 : key === 'mobile' ? Smartphone : Monitor;
              return <div key={key} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition duration-200 hover:border-violet-400/30 hover:bg-white/[0.05] sm:p-3">
                <span className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/15 bg-violet-400/10 text-violet-300"><Icon aria-hidden="true" className="h-3.5 w-3.5" /></span>
                <p className="font-display text-lg font-extrabold leading-5 tabular-nums text-[var(--text-primary)]">{counts[key]}</p>
                <p className="mt-1 truncate text-[10px] font-medium text-[var(--text-secondary)]">{text(...PLATFORM_LABELS[key])}</p>
              </div>;
            })}
          </div>
          <Link to="/submit-game" className="group inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 font-bold text-white shadow-lg shadow-violet-950/30 transition duration-200 hover:-translate-y-0.5 hover:shadow-violet-500/20 lg:self-end"><span>{text('أضف لعبتك الآن', 'Submit Your Game')}</span><ArrowUpRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" /></Link>
        </div>
      </div>
    </header>

    <section className="space-y-4">
      <div className="scrollbar-none flex min-w-0 snap-x gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[var(--surface-container)] p-2" role="tablist" aria-label={text('تصفية المنصة', 'Platform filters')}>
        {(['all', 'web', 'mobile', 'pc'] as const).map((key) => <button key={key} type="button" role="tab" aria-selected={platform === key} onClick={() => setPlatform(key)} className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center gap-2 rounded-xl border px-4 text-sm font-bold transition duration-200 ${platform === key ? 'border-violet-300/30 bg-gradient-to-r from-violet-500/20 to-indigo-500/15 text-violet-100 shadow-sm shadow-violet-500/10' : 'border-transparent text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'}`}><span>{text(...PLATFORM_LABELS[key])}</span><span className={`rounded-full px-2 py-0.5 font-mono text-xs tabular-nums ${platform === key ? 'bg-violet-400/15 text-violet-100' : 'bg-white/[0.04] text-[var(--text-tertiary)]'}`}>{counts[key]}</span></button>)}
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <label className="relative block"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text('ابحث باسم اللعبة أو المطور أو التصنيف', 'Search game, developer, or genre')} className="min-h-12 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] ps-10 pe-3 text-base sm:text-sm" /></label>
        <UnifiedCategorySelect value={genre} language={lang} includeAll ariaLabel={text('تصفية التصنيف', 'Filter category')} onChange={setGenre} className="min-h-12 rounded-xl" />
      </div>
    </section>

    {loading || likesLoading ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]" />)}</div>
      : loadError ? <section role="status" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 text-center"><p className="font-semibold">{text('تعذر تحميل ألعاب المطورين حالياً.', 'Developer games could not be loaded right now.')}</p><p className="mt-2 text-sm text-[var(--text-secondary)]">{text('تحقق من تهيئة قاعدة البيانات ثم أعد المحاولة.', 'Check the database setup and try again.')}</p></section>
        : filtered.length === 0 ? <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center"><Gamepad2 className="mx-auto h-9 w-9 text-[var(--accent)]" /><h2 className="mt-3 font-display text-xl font-bold">{text(`كن أول مطوري ألعاب ${platform === 'all' ? '' : platform === 'web' ? 'الويب' : platform === 'mobile' ? 'الهاتف' : 'PC'}`, `Be the first ${platform === 'all' ? '' : `${platform} `}game developer here`)}</h2><p className="mt-2 text-sm text-[var(--text-secondary)]">{text('أرسل لعبتك الرسمية لتظهر بعد مراجعتها.', 'Submit your game for review and listing.')}</p><Link to={`/submit-game${platform === 'all' ? '' : `?platform=${platform}`}`} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-4 font-bold text-[var(--on-accent)]">{text('أضف لعبتك', 'Submit a game')}</Link></section>
          : <div className="space-y-8">{likesFailed && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">{text('تعذر تحديث أعداد الإعجابات؛ تُعرض الألعاب مؤقتاً بترتيب تاريخ الإضافة.', 'Like counts could not refresh; games are temporarily shown by approval date.')}</p>}{newestGames.length > 0 && <GameCarouselShelf snappyScroll headerScrollControls title={text('أحدث ألعاب المطورين', 'Newest Developer Games')} subtitle={text('تُضاف فور اعتمادها — حتى مع 0 إعجابات', 'Freshly approved additions')} count={newestGames.length}>{newestGames.map(({ game, likesCount, rank }) => <DeveloperGameCard key={`newest-${game.id}`} game={game} isArabic={arabic} text={text} likesCount={likesFailed ? null : likesCount} rank={rank} isNewest />)}</GameCarouselShelf>}{categoryRows.map((row) => <GameCarouselShelf snappyScroll headerScrollControls key={row.category} title={getUnifiedCategoryLabel(row.category, lang)} count={row.games.length} subtitle={text('الأحدث أولاً، والإعجابات لكسر التعادل', 'Newest first, with likes as a silent tie-breaker')} viewAllLabel={text('عرض التصنيف', 'View category')} onViewAll={() => setGenre(row.category)}>{row.games.map(({ game, likesCount, rank }) => <DeveloperGameCard key={game.id} game={game} isArabic={arabic} text={text} likesCount={likesFailed ? null : likesCount} rank={rank} />)}</GameCarouselShelf>)}</div>}
  </main>;
};

function DeveloperGameCard({ game, isArabic, text, likesCount, rank, isNewest = false }: { game: DeveloperPublishedGame; isArabic: boolean; text: (ar: string, en: string) => string; likesCount: number | null; rank: number; isNewest?: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [titleAr, summaryAr] = [game.platform_meta.title_ar, game.platform_meta.summary_ar];
  const title = isArabic && typeof titleAr === 'string' ? titleAr : game.title;
  const rawDescription = isArabic && typeof summaryAr === 'string' ? summaryAr : game.description;
  const description = game.platform === 'mobile'
    ? cleanMobileGameDescription(rawDescription, Object.values(game.platform_meta.officialLinks ?? {}).filter((value): value is string => typeof value === 'string'))
    : rawDescription;
  const developer = game.platform === 'mobile'
    ? getDeduplicatedMobileDeveloper({ developer: game.developer_name, profile_display_name: game.profile_display_name, profile_username: game.profile_username }, isArabic ? 'ar' : 'en')
    : null;
  const platformName = text(...PLATFORM_LABELS[game.platform]);
  const publishedRoute = game.published_route;
  const validGameUrl = parseSafeSubmissionUrl(game.game_url)?.href;
  const coverUrl = parseSafeSubmissionUrl(game.cover_image_url);
  if (coverUrl) {
    if (game.updated_at) coverUrl.searchParams.set('pfh', game.updated_at);
  }
  const validCover = coverUrl?.href;
  return <article className="flex h-[34.5rem] w-[min(82vw,18rem)] min-w-0 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition-colors hover:border-violet-500/40">
    {game.platform === 'mobile'
      ? <MobileGameMedia src={validCover} title={title} alt="" frameClassName="relative aspect-video w-full shrink-0 overflow-hidden bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950" />
      : <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">{validCover && !imageFailed ? <img src={validCover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-violet-300"><Gamepad2 className="h-10 w-10" /></div>}</div>}
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex h-7 min-h-7 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap">
        <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]">{platformName}</span>
        <span className="max-w-[8rem] shrink truncate rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{getUnifiedCategoryLabel(game.genre, isArabic ? 'ar' : 'en')}</span>
        {SHOW_PUBLIC_RANK_BADGES && <span dir="ltr" className="shrink-0 rounded-full border border-violet-400/20 bg-violet-400/5 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-violet-200">#{rank}</span>}
        {isNewest && <span className="shrink-0 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">{text('جديد', 'New')}</span>}
        {game.platform === 'mobile' ? <span className="max-w-24 shrink truncate rounded-full border border-violet-400/20 bg-violet-400/5 px-2.5 py-1 text-[11px] font-semibold text-violet-200">{getMobileGameOriginLabel({ isDeveloperGame: true }, isArabic ? 'ar' : 'en')}</span> : typeof game.platform_meta.store === 'string' && <span className="max-w-24 shrink truncate rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{game.platform_meta.store}</span>}
      </div>
      <h2 dir={isArabic ? 'rtl' : 'ltr'} className={`line-clamp-2 min-h-[3.5rem] font-display text-lg font-bold leading-7 ${isArabic ? 'text-right' : 'text-left'}`}>{title}</h2>
      <p dir={isArabic ? 'rtl' : 'ltr'} className={`line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-[var(--text-secondary)] ${isArabic ? 'text-right' : 'text-left'}`}>{description}</p>
      {likesCount !== null && shouldShowPublicLikeCount(likesCount) ? <div dir={isArabic ? 'auto' : 'ltr'} className="flex min-h-6 items-center gap-1.5 text-xs text-rose-300"><Heart aria-hidden="true" className="h-3.5 w-3.5 fill-current" /><span className="tabular-nums">{formatPublicLikeCount(likesCount, isArabic ? 'ar' : 'en')}</span></div> : <div aria-hidden="true" className="min-h-6" />}
      <div className="mt-auto flex min-h-0 flex-col gap-3 pt-2">
        <div className="flex h-7 min-h-7 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap">{game.tags.slice(0, 3).map((tag) => <span key={tag} className="shrink-0 rounded-full border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-[var(--text-tertiary)]"><bdi dir="ltr">#{tag}</bdi></span>)}</div>
        <div className="flex h-5 min-h-5 min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-xs"><UserRound className="h-4 w-4 shrink-0 text-[var(--accent)]" />{game.platform === 'mobile' && developer ? <span dir={isArabic ? 'rtl' : 'ltr'} className="flex min-w-0 items-center gap-1"><span className="shrink-0">{developer.prefix}</span>{game.profile_username ? <Link to={`/u/${encodeURIComponent(game.profile_username)}`} className="truncate font-semibold text-[var(--accent)] hover:underline"><bdi dir="auto">{developer.name || game.profile_display_name}</bdi></Link> : <bdi dir="auto" className="truncate font-semibold">{developer.name}</bdi>}{developer.handle && <bdi dir="ltr" className="shrink-0 text-[var(--text-tertiary)]">@{developer.handle}</bdi>}</span> : game.profile_username ? <Link to={`/u/${encodeURIComponent(game.profile_username)}`} className="truncate font-semibold text-[var(--accent)] hover:underline"><bdi dir="auto">{game.profile_display_name}</bdi></Link> : <bdi dir="auto" className="truncate font-semibold">{game.developer_name}</bdi>}</div>
        <div className="min-h-11">{publishedRoute ? <Link to={publishedRoute} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('تفاصيل اللعبة', 'Game details')}</Link> : validGameUrl && <a href={validGameUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('الموقع الرسمي', 'Official site')}<ExternalLink className="h-4 w-4" /></a>}</div>
      </div>
    </div>
  </article>;
}