import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, CalendarClock, ChevronDown, Clock, Gamepad2, Gift, RotateCw, Search, Send, Tv } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import {
  getCachedFreeGamesData,
  getFreeGamesData,
  type FreeGameGiveaway,
  type FreeGamesData,
  type FreeToPlayPcGame,
} from '../services/freeGamesService';
import type { ManagedGame } from '../types';
import { getFreeToGameSlug } from '../utils/pcGameCatalog';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';
import { getUnifiedCategoryLabel, legacyCategoryParam, legacyGenreMatchesCategory } from '../utils/unifiedCategories';
import { UnifiedCategorySelect } from '../components/UnifiedCategorySelect';
import { isDeveloperSubmittedManagedGame } from '../utils/catalogSeparation';
import { cleanFreeGameTitle, extractFreeGameStoreAndPlatforms } from '../utils/freeGameNormalization';
import { formatFreeGameCountdown, formatFreeGameDate, getFreeGameDescription } from '../utils/freeGamePresentation';

type FreeGamesTab = 'live' | 'upcoming' | 'library';
const INITIAL_VISIBLE_GAMES = 12;
const LOAD_MORE_COUNT = 12;
const EAGER_IMAGE_COUNT = 6;

function safeClaimUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function dateTimestamp(value: unknown): number | null {
  if (typeof value !== 'string' || !value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function isExpired(game: FreeGameGiveaway, now: number): boolean {
  const endDate = dateTimestamp(game.endDate);
  return endDate !== null && endDate <= now;
}

function sortGiveaways(games: FreeGameGiveaway[], sort: 'newest' | 'ending'): FreeGameGiveaway[] {
  return games
    .map((game, index) => ({ game, index }))
    .sort((a, b) => {
      const aDate = sort === 'ending'
        ? dateTimestamp(a.game.endDate) ?? Number.POSITIVE_INFINITY
        : dateTimestamp(a.game.publishedAt ?? a.game.startDate) ?? Number.NEGATIVE_INFINITY;
      const bDate = sort === 'ending'
        ? dateTimestamp(b.game.endDate) ?? Number.POSITIVE_INFINITY
        : dateTimestamp(b.game.publishedAt ?? b.game.startDate) ?? Number.NEGATIVE_INFINITY;
      return (sort === 'ending' ? aDate - bDate : bDate - aDate) || a.index - b.index;
    })
    .map(({ game }) => game);
}

function formatUpdatedAt(value: unknown, lang: 'ar' | 'en'): string | null {
  const timestamp = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(timestamp)) return null;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(timestamp);
}

const GameArtwork: React.FC<{ src: string; title: string; eager: boolean; overlay?: React.ReactNode }> = ({ src, title, eager, overlay }) => {
  const [loadedSrc, setLoadedSrc] = useState('');
  const [failedSrc, setFailedSrc] = useState('');

  useEffect(() => {
    setLoadedSrc('');
    setFailedSrc('');
  }, [src]);

  const imageLoaded = Boolean(src && loadedSrc === src);
  const imageFailed = Boolean(src && failedSrc === src);

  return (
    <div className="relative aspect-video overflow-hidden bg-[var(--surface-container-high)]">
      {src && !imageFailed && (
        <img
          src={src}
          alt={title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 z-10 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
        />
      )}
      {src && !imageLoaded && !imageFailed && (
        <div aria-hidden="true" className="pf-skeleton absolute inset-0 z-0" />
      )}
      {(!src || imageFailed) && (
        <div aria-hidden="true" className="absolute inset-0 z-0 flex items-center justify-center">
          <Gamepad2 className="h-10 w-10 text-[var(--accent)] opacity-50" />
        </div>
      )}
      {overlay}
    </div>
  );
};

const GiveawayCard: React.FC<{
  game: FreeGameGiveaway;
  lang: 'ar' | 'en';
  now: number;
  eager: boolean;
  upcoming?: boolean;
}> = ({ game, lang, now, eager, upcoming = false }) => {
  const text = lang === 'ar'
    ? { free: 'مجاني 100%', claim: 'احصل عليها مجاناً', view: 'عرض اللعبة', starts: 'يبدأ', ends: 'ينتهي', upcoming: 'قريباً', endingSoon: 'ينتهي قريباً', limitedTime: 'لفترة محدودة', unavailable: 'الرابط غير متاح' }
    : { free: 'FREE', claim: 'Claim Free', view: 'View Offer', starts: 'Starts', ends: 'Ends', upcoming: 'UPCOMING', endingSoon: 'Ending Soon', limitedTime: 'Limited time', unavailable: 'Link unavailable' };
  const displayTitle = cleanFreeGameTitle(game.title);
  const metadata = extractFreeGameStoreAndPlatforms({
    store: game.store,
    platforms: game.platforms,
    title: game.rawTitle || game.title,
    url: game.claimUrl,
  });
  const store = game.store ?? metadata.store;
  const platforms = metadata.platforms.length ? metadata.platforms : game.platforms;
  const description = getFreeGameDescription({ ...game, title: displayTitle, store }, lang);
  const date = upcoming ? game.startDate ?? null : game.endDate;
  const dateLabel = formatFreeGameDate(date, lang);
  const claimUrl = safeClaimUrl(game.claimUrl);
  const endTimestamp = dateTimestamp(game.endDate);
  const endingSoon = !upcoming && endTimestamp !== null && endTimestamp > now && endTimestamp - now <= 72 * 60 * 60 * 1000;
  const countdown = dateLabel ? formatFreeGameCountdown(date, lang, now) : '';

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-lg shadow-black/5 transition-colors hover:border-[var(--accent)]">
      <GameArtwork
        src={game.image}
        title={displayTitle}
        eager={eager}
        overlay={(
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2">
            <span className="shrink-0 rounded-full border border-white/15 bg-slate-950/90 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm">{text.free}</span>
            {endingSoon && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200/30 bg-slate-950/90 px-2.5 py-1 text-[10px] font-bold text-amber-100 shadow-sm"><Clock aria-hidden="true" className="h-3 w-3" />{text.endingSoon}</span>}
          </div>
        )}
      />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex min-h-[1.6rem] flex-nowrap items-center gap-1.5 overflow-hidden">
          {store && <span title={store} className="shrink-0 whitespace-nowrap rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{store}</span>}
          {platforms.length > 0 && <span dir="ltr" className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">{platforms.join(' · ')}</span>}
        </div>
        <div className="flex min-h-[2.9rem] items-start justify-between gap-3">
          <h2 dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`min-w-0 flex-1 break-words line-clamp-2 text-base font-bold leading-[1.45rem] text-[var(--text-primary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{displayTitle}</h2>
          {upcoming && <span className="shrink-0 rounded-md border border-[var(--border-strong)] bg-[var(--surface-container-high)] px-2 py-1 text-[10px] font-bold text-[var(--accent)]">{text.upcoming}</span>}
        </div>
        <p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`mt-2 line-clamp-2 min-h-[2.5rem] break-words text-xs leading-5 text-[var(--text-secondary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{description}</p>
        <div className="mt-auto flex flex-col gap-3 pt-4">
          <div className="grid min-h-[3.75rem] grid-rows-[1.25rem_2.25rem] gap-1 border-t border-[var(--border-hairline)] pt-2">
            <div className="flex min-w-0 items-center">
              {game.originalPrice
                ? <del dir="ltr" className="text-[11px] tabular-nums text-[var(--text-tertiary)]">{game.originalPrice}</del>
                : <span aria-hidden="true" className="invisible block h-4 w-12" />}
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <span className="min-w-0 truncate text-[10px] leading-4 text-[var(--text-tertiary)]">
                {dateLabel
                  ? <>{upcoming ? text.starts : text.ends} <bdi dir={lang === 'ar' ? 'rtl' : 'ltr'} className="inline-block tabular-nums" style={{ unicodeBidi: 'isolate' }}>{dateLabel}</bdi></>
                  : text.limitedTime}
              </span>
              {countdown
                ? <span className="shrink-0 text-end text-[10px] font-extrabold leading-4 text-[var(--accent)]" dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{ unicodeBidi: 'isolate' }}>
                    {countdown.split(/(\d+)/g).map((part, index) => /^\d+$/.test(part)
                      ? <bdi key={`${part}-${index}`} dir="ltr" className="tabular-nums">{part}</bdi>
                      : <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>)}
                  </span>
                : <span aria-hidden="true" className="invisible block h-4 w-16 shrink-0" />}
            </div>
          </div>
          {claimUrl ? (
            <a href={claimUrl} target="_blank" rel="noopener noreferrer" className="btn-tactile inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
              {upcoming ? text.view : text.claim}
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </a>
          ) : (
            <span aria-disabled="true" className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-tertiary)]">{text.unavailable}</span>
          )}
        </div>
      </div>
    </article>
  );
};

interface PcLibraryEntry {
  id: string;
  slug: string;
  title: string;
  genre: string;
  publisher: string;
  releaseDate: string;
  image: string;
  description: string;
  lowEndFriendly: boolean;
  official: boolean;
}

const PcLibraryCard: React.FC<{ game: PcLibraryEntry; lang: 'ar' | 'en'; eager: boolean }> = ({ game, lang, eager }) => (
  <Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition-colors hover:border-[var(--accent)]">
      <GameArtwork src={game.image} title={game.title} eager={eager} />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="line-clamp-2 min-h-12 text-sm font-bold leading-6 text-[var(--text-primary)]">{game.title}</h2>
          {game.lowEndFriendly && <span className="shrink-0 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--accent)]">{lang === 'ar' ? 'خفيفة' : 'Low-end'}</span>}
        </div>
        <div className="mt-2 flex min-h-10 max-h-10 flex-wrap gap-x-2 gap-y-1 overflow-hidden text-[11px] text-[var(--text-secondary)]">
          {game.official && <span className="font-semibold text-[var(--accent)]">{lang === 'ar' ? 'كتالوج رسمي' : 'Official catalog'}</span>}
          {game.genre && <span>{getUnifiedCategoryLabel(game.genre, lang)}</span>}
          {game.publisher && <span className="truncate">· {game.publisher}</span>}
          {game.releaseDate && <span>· {game.releaseDate.slice(0, 4)}</span>}
        </div>
        <p className="mt-3 line-clamp-2 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">{game.description}</p>
        <span className="mt-auto inline-flex shrink-0 items-center gap-1.5 pt-4 text-xs font-bold text-[var(--accent)] transition group-hover:text-[var(--accent-hover)]">
          {lang === 'ar' ? 'تفاصيل اللعبة' : 'Game details'}
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
        </span>
      </div>
    </article>
  </Link>
);

const FreeGamesSkeleton: React.FC = () => (
  <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Loading free games" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]">
        <div className="pf-skeleton aspect-[16/9]" />
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="pf-skeleton h-4 w-1/3 rounded-full" />
          <div className="pf-skeleton h-14 rounded" />
          <div className="pf-skeleton h-10 rounded" />
          <div className="mt-auto pf-skeleton h-11 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const FreeGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const isArabic = lang === 'ar';
  const [data, setData] = useState<FreeGamesData | null>(() => getCachedFreeGamesData());
  const [officialPcGames, setOfficialPcGames] = useState<ManagedGame[]>([]);
  const hasDataRef = useRef(Boolean(data));
  const [loading, setLoading] = useState(() => !data);
  const [refreshing, setRefreshing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [activeFreeTab, setActiveFreeTab] = useState<FreeGamesTab>('live');
  const [search, setSearch] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'ending'>('newest');
  const requestedGenre = legacyCategoryParam(searchParams.get('category') ?? searchParams.get('genre'));
  const [genre, setGenre] = useState(requestedGenre === 'all' ? '' : requestedGenre);
  const [lowEndOnly, setLowEndOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_GAMES);
  const [now, setNow] = useState(Date.now());
  const lastAutomaticRefreshAt = useRef(0);

  const copy = isArabic
    ? {
        eyebrow: 'عروض محدودة الوقت',
        title: 'ألعاب مجانية',
        subtitle: 'أحدث الألعاب المجانية 100% من المتاجر الرسمية — تُحدَّث تلقائياً',
        updated: 'آخر تحديث',
        tabs: { live: 'مجانية الآن', upcoming: 'قادمة قريباً', library: 'مكتبة PC المجانية' },
        limited: 'عروض محدودة الوقت',
        upcomingInfo: 'مواعيد الألعاب المجانية القادمة من Epic Games Store.',
        libraryInfo: 'ألعاب مجانية دائمة للكمبيوتر الشخصي.',
        search: 'ابحث باسم اللعبة أو المتجر...',
        allStores: 'الكل',
        sort: 'ترتيب العروض',
        newest: 'الأحدث',
        endingSoonest: 'الأقرب انتهاءً',
        activeOffers: (count: number) => `${count} عرض مجاني متاح الآن`,
        stale: 'تعذر تحديث بعض المصادر؛ نعرض أحدث بيانات متاحة.',
        reset: 'إعادة ضبط الفلاتر',
        allGenres: 'كل التصنيفات',
        lowEnd: 'أجهزة ضعيفة',
        retryTitle: 'تعذر تحميل الألعاب المجانية',
        retryDescription: 'تحقق من اتصالك وحاول مرة أخرى.',
        retry: 'إعادة المحاولة',
        empty: 'لا توجد نتائج تطابق هذه الفلاتر.',
        attribution: 'مصادر الألعاب المجانية: GamerPower وEpic Games Store وFreeToGame.',
        noLive: 'لا توجد هدايا مباشرة حالياً. تحقق مرة أخرى قريباً.',
        noUpcoming: 'لا توجد عروض قادمة معلنة حالياً.',
      }
    : {
        eyebrow: 'Limited-time giveaways',
        title: 'Free Games',
        subtitle: 'The latest 100% free games from official stores — refreshed automatically',
        updated: 'Updated',
        tabs: { live: 'Free Now', upcoming: 'Upcoming Drops', library: 'Free-to-Play PC' },
        limited: 'Limited-time offers',
        upcomingInfo: 'Scheduled free game drops from the Epic Games Store.',
        libraryInfo: 'Permanent, legal free-to-play PC games.',
        search: 'Search free games or stores...',
        allStores: 'All',
        sort: 'Sort free games',
        newest: 'Newest',
        endingSoonest: 'Ending Soonest',
        activeOffers: (count: number) => `${count} active free offers`,
        stale: 'Some sources could not be refreshed; showing the latest available data.',
        reset: 'Reset filters',
        allGenres: 'All categories',
        lowEnd: 'Low-End PC',
        retryTitle: 'Free games could not be loaded',
        retryDescription: 'Check your connection and try again.',
        retry: 'Retry',
        empty: 'No games match these filters.',
        attribution: 'Free game sources: GamerPower, Epic Games Store, and FreeToGame.',
        noLive: 'No live giveaways right now. Check back soon.',
        noUpcoming: 'No upcoming free drops have been announced yet.',
      };

  const loadData = useCallback(async (forceRefresh = false) => {
    if (!hasDataRef.current) setLoading(true);
    setRefreshing(true);
    try {
      const nextData = await getFreeGamesData(forceRefresh);
      hasDataRef.current = true;
      setData(nextData);
      setHasError(false);
    } catch {
      if (!hasDataRef.current) setHasError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    if (searchParams.has('tab')) {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('tab');
        return next;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAutomaticRefreshAt.current < 5 * 60 * 1000) return;
      lastAutomaticRefreshAt.current = Date.now();
      void loadData();
    };
    const interval = window.setInterval(refreshIfStale, 10 * 60 * 1000);
    window.addEventListener('focus', refreshIfStale);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshIfStale);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [loadData]);
  useEffect(() => {
    let active = true;
    dataProvider.listVisibleOfficialPcGames()
      .then((games) => { if (active) setOfficialPcGames(games.filter((game) => !isDeveloperSubmittedManagedGame(game))); })
      .catch(() => { if (active) setOfficialPcGames([]); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_GAMES);
  }, [activeFreeTab, search, genre, lowEndOnly, selectedPlatform, sortOrder]);
  useEffect(() => {
    setGenre(requestedGenre === 'all' ? '' : requestedGenre);
  }, [requestedGenre]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const pcLibrary = useMemo<PcLibraryEntry[]>(() => [
    ...(data?.freeToPlayPc ?? []).map((game: FreeToPlayPcGame) => ({
      id: game.id,
      slug: getFreeToGameSlug(game.id),
      title: game.title,
      genre: game.genre,
      publisher: game.publisher,
      releaseDate: game.releaseDate,
      image: game.image,
      description: game.description,
      lowEndFriendly: game.lowEndFriendly,
      official: false,
    })),
    ...officialPcGames.map((game) => ({
      id: game.id ?? game.slug,
      slug: game.slug,
      title: isArabic ? game.title_ar : game.title_en,
      genre: game.genre,
      publisher: typeof game.payload?.publisher === 'string' ? game.payload.publisher : '',
      releaseDate: typeof game.payload?.releaseDate === 'string' ? game.payload.releaseDate : '',
      image: game.cover_url,
      description: isArabic ? game.summary_ar : game.summary_en,
      lowEndFriendly: game.payload?.performanceWeight === 'light',
      official: true,
    })),
  ], [data, isArabic, officialPcGames]);

  const filteredGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return pcLibrary.filter((game) => {
      const matchesSearch = !query || `${game.title} ${game.publisher} ${game.genre} ${getUnifiedCategoryLabel(game.genre, 'ar')} ${getUnifiedCategoryLabel(game.genre, 'en')}`.toLocaleLowerCase().includes(query);
      return matchesSearch && (!genre || legacyGenreMatchesCategory(game.genre, genre)) && (!lowEndOnly || game.lowEndFriendly);
    });
  }, [pcLibrary, genre, lowEndOnly, search]);

  const tabs: Array<{ id: FreeGamesTab; label: string; count: number; icon: React.ReactNode }> = [
    { id: 'live', label: copy.tabs.live, count: data?.liveGiveaways.filter((game) => !isExpired(game, now)).length ?? 0, icon: <Gift className="h-4 w-4" /> },
    { id: 'upcoming', label: copy.tabs.upcoming, count: data?.upcomingFreebies.filter((game) => !isExpired(game, now)).length ?? 0, icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'library', label: copy.tabs.library, count: (data?.freeToPlayPc.length ?? 0) + officialPcGames.length, icon: <Tv className="h-4 w-4" /> },
  ];

  const allGiveaways = activeFreeTab === 'upcoming' ? data?.upcomingFreebies ?? [] : data?.liveGiveaways ?? [];
  const availablePlatforms = Array.from(new Set(
    allGiveaways
      .filter((game) => !isExpired(game, now))
      .flatMap((game) => [game.store, ...game.platforms])
      .filter((value): value is NonNullable<typeof value> => value !== null),
  )).sort((a, b) => a.localeCompare(b));
  const filteredGiveaways = sortGiveaways(allGiveaways.filter((game) => {
    if (isExpired(game, now)) return false;
    const startDate = dateTimestamp(game.startDate);
    if (activeFreeTab === 'upcoming' && startDate !== null && startDate <= now) return false;
    if (activeFreeTab === 'live' && startDate !== null && startDate > now) return false;
    if (selectedPlatform && game.store !== selectedPlatform && !game.platforms.some((platform) => platform === selectedPlatform)) return false;
    const query = search.trim().toLocaleLowerCase();
    return !query || `${game.title} ${game.rawTitle} ${game.description} ${game.store ?? ''} ${game.platforms.join(' ')}`.toLocaleLowerCase().includes(query);
  }), sortOrder);
  const activeGameCount = activeFreeTab === 'library' ? filteredGames.length : filteredGiveaways.length;
  const activeOfferCount = (data?.liveGiveaways ?? []).filter((game) => !isExpired(game, now)).length;
  const hasOfferFilters = Boolean(search.trim() || selectedPlatform || sortOrder !== 'newest');

  const selectGenre = (value: string) => {
    setGenre(value);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set('genre', value);
      else next.delete('genre');
      return next;
    }, { replace: true });
  };

  const resetOfferFilters = () => {
    setSearch('');
    setSelectedPlatform('');
    setSortOrder('newest');
  };

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="relative isolate mx-auto min-h-[70vh] w-full max-w-7xl overflow-hidden px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 start-1/4 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[110px]" />
        <div className="absolute end-0 top-64 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[100px]" />
      </div>

      <header className="relative isolate mb-7 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] px-5 py-6 shadow-xl shadow-black/20 sm:px-8 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
        <div className="relative flex min-w-0 flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-violet-200"><Gift aria-hidden="true" className="h-4 w-4 text-violet-300" />{copy.eyebrow}</p>
            <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl">{copy.title}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)] sm:text-base">{copy.subtitle}</p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
            <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/[0.08] px-3 py-2 text-xs font-semibold text-violet-100"><Gift aria-hidden="true" className="h-4 w-4 shrink-0 text-violet-300" />{copy.activeOffers(activeOfferCount)}</span>
            {formatUpdatedAt(data?.updatedAt, lang) && <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-[var(--text-tertiary)]"><Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-violet-300" />{copy.updated}: <bdi dir="ltr" className="tabular-nums">{formatUpdatedAt(data?.updatedAt, lang)}</bdi></span>}
            <button type="button" aria-label={isArabic ? 'تحديث العروض الآن' : 'Refresh offers now'} disabled={refreshing} onClick={() => void loadData(true)} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-[var(--text-secondary)] transition hover:border-violet-400/30 hover:text-violet-200 disabled:opacity-60"><RotateCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /></button>
            <a href="https://t.me/PlayForgeHub" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-violet-400/30 hover:text-violet-200"><Send aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'قناة تيليجرام الرسمية' : 'Official Telegram channel'}</a>
          </div>
        </div>
        {data?.stale && <p role="status" className="relative mt-4 text-xs text-amber-200/80">{copy.stale}</p>}
      </header>

      <div role="tablist" aria-label={isArabic ? 'أقسام الألعاب المجانية' : 'Free games sections'} className="scrollbar-none mb-5 flex snap-x gap-2 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" id={`free-games-tab-${tab.id}`} aria-selected={activeFreeTab === tab.id} aria-controls="free-games-panel" onClick={() => setActiveFreeTab(tab.id)}
            className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition sm:flex-1 sm:px-4 ${activeFreeTab === tab.id ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm shadow-violet-500/5' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}>
            <span className="inline-flex min-w-0 items-center gap-2">{tab.icon}<span className="truncate">{tab.label}</span></span>
            <span dir="ltr" className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] tabular-nums ${activeFreeTab === tab.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{tab.count}</span>
          </button>
        ))}
      </div>

      {activeFreeTab !== 'library' && (
        <div className="mb-6 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
            <input aria-label={copy.search} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="min-w-0 w-full bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none sm:text-sm" />
          </label>
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div role="group" aria-label={isArabic ? 'تصفية حسب المتجر أو المنصة' : 'Filter by store or platform'} className="scrollbar-none flex min-w-0 flex-wrap gap-2 overflow-x-auto">
              {[copy.allStores, ...availablePlatforms].map((platform, index) => {
                const value = index === 0 ? '' : platform;
                const selected = selectedPlatform === value;
                return <button key={platform} type="button" aria-pressed={selected} onClick={() => setSelectedPlatform(value)} className={`min-h-10 shrink-0 rounded-full border px-3 py-2 text-xs font-semibold transition ${selected ? 'border-violet-400/40 bg-violet-400/[0.12] text-violet-100' : 'border-white/10 bg-white/[0.025] text-[var(--text-secondary)] hover:border-white/20 hover:text-[var(--text-primary)]'}`}>{platform}</button>;
              })}
            </div>
            <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span>{copy.sort}</span>
              <span className="relative block min-w-0">
                <select aria-label={copy.sort} value={sortOrder} onChange={(event) => setSortOrder(event.target.value as 'newest' | 'ending')} className="min-h-11 min-w-40 appearance-none rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] py-2 ps-3 pe-9 text-base text-[var(--text-primary)] outline-none focus:border-[var(--accent)] sm:text-sm">
                  <option value="newest">{copy.newest}</option>
                  <option value="ending">{copy.endingSoonest}</option>
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              </span>
            </label>
          </div>
        </div>
      )}

      <section id="free-games-panel" role="tabpanel" aria-labelledby={`free-games-tab-${activeFreeTab}`}>
        {activeFreeTab === 'live' && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-tertiary)]">{copy.limited}</p>}
        {activeFreeTab === 'upcoming' && <p className="mb-4 text-sm text-[var(--text-secondary)]">{copy.upcomingInfo}</p>}
        {activeFreeTab === 'library' && (
          <>
            <p className="mb-4 text-sm text-[var(--text-secondary)]">{copy.libraryInfo}</p>
            <div className="mb-5">
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <input aria-label={copy.search} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="min-w-0 w-full bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none sm:text-sm" />
              </label>
              <ResponsiveFilters id="free-games-library-filters" isArabic={isArabic} activeCount={countActiveFilters([genre, lowEndOnly])} className="mt-2">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <UnifiedCategorySelect value={genre || 'all'} language={lang} includeAll allLabel={copy.allGenres} ariaLabel={copy.allGenres} onChange={(value) => selectGenre(value === 'all' ? '' : value)} className="min-w-0" />
                  <button type="button" role="switch" aria-checked={lowEndOnly} onClick={() => setLowEndOnly((value) => !value)} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${lowEndOnly ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`}>
                    <span className={`h-2 w-2 rounded-full ${lowEndOnly ? 'bg-[var(--accent)] shadow-[0_0_10px_var(--accent-soft)]' : 'bg-[var(--text-tertiary)]'}`} />{copy.lowEnd}
                  </button>
                </div>
              </ResponsiveFilters>
            </div>
          </>
        )}

        {loading ? (
          <FreeGamesSkeleton />
        ) : hasError ? (
          <div role="alert" className="rounded-2xl border border-rose-300/20 bg-rose-300/[0.06] px-6 py-10 text-center">
            <AlertCircle className="mx-auto h-9 w-9 text-rose-200" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{copy.retryTitle}</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{copy.retryDescription}</p>
            <button type="button" onClick={() => void loadData(true)} className="btn-tactile mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
              <RotateCw className="h-4 w-4" aria-hidden="true" />{copy.retry}
            </button>
          </div>
        ) : activeFreeTab === 'library' ? (
          filteredGames.length > 0 ? (
            <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredGames.slice(0, visibleCount).map((game, index) => <PcLibraryCard key={`${game.official ? 'managed' : 'ftg'}-${game.id}`} game={game} lang={lang} eager={index < EAGER_IMAGE_COUNT} />)}
            </div>
          ) : <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-10 text-center text-sm text-[var(--text-secondary)]">{copy.empty}</p>
        ) : filteredGiveaways.length > 0 ? (
          <div className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredGiveaways.slice(0, visibleCount).map((game, index) => <GiveawayCard key={game.id} game={game} lang={lang} now={now} upcoming={activeFreeTab === 'upcoming'} eager={index < EAGER_IMAGE_COUNT} />)}
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-9 text-center text-sm text-[var(--text-secondary)]">
            <p>{hasOfferFilters ? copy.empty : activeFreeTab === 'upcoming' ? copy.noUpcoming : copy.noLive}</p>
            {hasOfferFilters && <button type="button" onClick={resetOfferFilters} className="mt-4 inline-flex min-h-10 items-center rounded-full border border-violet-400/20 bg-violet-400/[0.08] px-4 py-2 text-xs font-semibold text-violet-100 transition hover:border-violet-400/40">{copy.reset}</button>}
          </div>
        )}
        {!loading && !hasError && activeGameCount > visibleCount && (
          <div className="mt-7 flex justify-center">
            <button type="button" onClick={() => setVisibleCount((count) => count + LOAD_MORE_COUNT)} className="min-h-11 rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-5 py-3 text-sm font-bold text-[var(--accent)] transition hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]">
              {isArabic ? 'عرض المزيد' : 'Load More'}
            </button>
          </div>
        )}
      </section>

      <footer className="mt-9 border-t border-[var(--border-hairline)] pt-4 text-[11px] leading-5 text-[var(--text-tertiary)]">
        <p>{copy.attribution}</p>
      </footer>
    </main>
  );
};