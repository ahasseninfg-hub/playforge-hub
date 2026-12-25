import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, BadgePercent, CalendarClock, Clock, Gamepad2, Gift, Newspaper, RotateCw, Search, Send, Sparkles, Tv } from 'lucide-react';
import { PcDealsPanel, SteamUpdatesPanel } from '../components/PcPulsePanels';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import {
  getFreeGamesData,
  type FreeGameGiveaway,
  type FreeGamesData,
  type FreeToPlayPcGame,
} from '../services/freeGamesService';
import type { ManagedGame } from '../types';
import { getFreeToGameSlug } from '../utils/pcGameCatalog';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';

type FreeGamesTab = 'live' | 'upcoming' | 'library';
type FreeGamesHubTab = 'free' | 'deals' | 'updates';
const INITIAL_VISIBLE_GAMES = 12;
const LOAD_MORE_COUNT = 12;
const EAGER_IMAGE_COUNT = 6;

function formatCountdown(value: string | null, lang: 'ar' | 'en', now: number): string {
  if (!value) return lang === 'ar' ? 'لفترة محدودة' : 'Limited time';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return lang === 'ar' ? 'موعد محدد' : 'Scheduled';
  const minutes = Math.max(0, Math.floor((timestamp - now) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (lang === 'ar') return days > 0 ? `متبقي ${days} يوم و${hours} س` : `متبقي ${hours} س و${minutes % 60} د`;
  return days > 0 ? `${days}d ${hours}h left` : `${hours}h ${minutes % 60}m left`;
}

function formatDate(value: string | null | undefined, lang: 'ar' | 'en'): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

const GameArtwork: React.FC<{ src: string; title: string; eager: boolean }> = ({ src, title, eager }) => {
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
          fetchPriority={eager ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 z-10 h-full w-full object-cover transition duration-500 group-hover:scale-105"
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
    ? { free: 'مجاناً', claim: 'احصل عليها', starts: 'يبدأ', ends: 'ينتهي', upcoming: 'قريباً' }
    : { free: 'FREE', claim: 'Claim Now', starts: 'Starts', ends: 'Ends', upcoming: 'UPCOMING' };
  const date = upcoming ? game.startDate ?? null : game.endDate;
  const dateLabel = formatDate(date, lang);

  return (
    <article className="group overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-lg shadow-black/5 transition hover:-translate-y-1 hover:border-[var(--accent)]">
      <GameArtwork src={game.image} title={game.title} eager={eager} />
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {game.platforms.map((platform) => (
              <span key={platform} className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent)]">
                {platform}
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">
            {upcoming ? <CalendarClock className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
            {formatCountdown(date, lang, now)}
          </span>
        </div>
        <div className="flex min-h-[56px] items-start justify-between gap-3">
          <h2 className="min-w-0 flex-1 break-words line-clamp-2 text-base font-bold leading-6 text-[var(--text-primary)]">{game.title}</h2>
          {upcoming ? (
            <span className="shrink-0 rounded-md border border-[var(--border-strong)] bg-[var(--surface-container-high)] px-2 py-1 text-[10px] font-bold text-[var(--accent)]">{text.upcoming}</span>
          ) : (
            <div className="shrink-0 text-end">
              {game.originalPrice && <div className="text-[11px] text-[var(--text-tertiary)] line-through">{game.originalPrice}</div>}
              <div className="text-sm font-extrabold text-[var(--accent)]">{text.free}</div>
            </div>
          )}
        </div>
        <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">{game.description}</p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
          <span className="min-w-0 truncate text-[11px] text-[var(--text-tertiary)]">
            {dateLabel ? `${upcoming ? text.starts : text.ends} ${dateLabel}` : game.source === 'epic' ? 'Epic Games Store' : 'GamerPower'}
          </span>
          <a
            href={game.claimUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]"
          >
            {text.claim}
            <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </a>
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
    <article className="group h-full overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:-translate-y-1 hover:border-[var(--accent)]">
      <GameArtwork src={game.image} title={game.title} eager={eager} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="line-clamp-2 min-h-12 text-sm font-bold leading-6 text-[var(--text-primary)]">{game.title}</h2>
          {game.lowEndFriendly && <span className="shrink-0 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--accent)]">{lang === 'ar' ? 'خفيفة' : 'Low-end'}</span>}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          {game.official && <span className="font-semibold text-[var(--accent)]">{lang === 'ar' ? 'كتالوج رسمي' : 'Official catalog'}</span>}
          {game.genre && <span>{game.genre}</span>}
          {game.publisher && <span className="truncate">· {game.publisher}</span>}
          {game.releaseDate && <span>· {game.releaseDate.slice(0, 4)}</span>}
        </div>
        <p className="mt-3 line-clamp-2 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">{game.description}</p>
        <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent)] transition group-hover:text-[var(--accent-hover)]">
          {lang === 'ar' ? 'تفاصيل اللعبة' : 'Game details'}
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
        </span>
      </div>
    </article>
  </Link>
);

const FreeGamesSkeleton: React.FC = () => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading free games" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]">
        <div className="pf-skeleton aspect-[16/9]" />
        <div className="space-y-3 p-5">
          <div className="pf-skeleton h-4 w-1/3 rounded-full" />
          <div className="pf-skeleton h-5 w-3/4 rounded" />
          <div className="pf-skeleton h-10 rounded" />
          <div className="pf-skeleton h-9 w-28 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const FreeGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const isArabic = lang === 'ar';
  const [data, setData] = useState<FreeGamesData | null>(null);
  const [officialPcGames, setOfficialPcGames] = useState<ManagedGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [activeFreeTab, setActiveFreeTab] = useState<FreeGamesTab>('live');
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('');
  const [lowEndOnly, setLowEndOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_GAMES);
  const [now, setNow] = useState(Date.now());
  const requestedHubTab = searchParams.get('tab');
  const activeHubTab: FreeGamesHubTab = requestedHubTab === 'deals' || requestedHubTab === 'updates' ? requestedHubTab : 'free';

  const copy = isArabic
    ? {
        eyebrow: 'مجانيات قانونية من المتاجر الرسمية',
        title: 'ألعاب مجانية، هدايا وإصدارات قادمة',
        subtitle: 'تابع العروض المحدودة، اكتشف الألعاب المجانية القادمة، وابنِ مكتبتك من ألعاب الحاسوب المجانية.',
        updated: 'آخر تحديث',
        tabs: { live: 'مجانية الآن', upcoming: 'قادمة قريباً', library: 'مكتبة PC المجانية' },
        hubTabs: { free: 'ألعاب مجانية', deals: 'تخفيضات PC', updates: 'تحديثات Steam' },
        limited: 'عروض محدودة الوقت',
        upcomingInfo: 'مواعيد الألعاب المجانية القادمة من Epic Games Store.',
        libraryInfo: 'ألعاب مجانية دائمة للكمبيوتر الشخصي.',
        search: 'ابحث عن لعبة أو ناشر...',
        allGenres: 'كل الأنواع',
        lowEnd: 'أجهزة ضعيفة',
        retryTitle: 'تعذر تحميل الألعاب المجانية',
        retryDescription: 'تحقق من اتصالك وحاول مرة أخرى.',
        retry: 'إعادة المحاولة',
        empty: 'لا توجد نتائج تطابق هذه الفلاتر.',
        attribution: 'بيانات العروض من GamerPower وEpic Games Store، وألعاب اللعب المجاني من FreeToGame.',
        dealsAttribution: 'بيانات تخفيضات PC مقدمة من CheapShark. تحقق من شروط العرض والسعر في المتجر قبل الشراء.',
        updatesAttribution: 'التحديثات والإعلانات من واجهة Steam Web API الرسمية.',
        noLive: 'لا توجد هدايا مباشرة حالياً. تحقق مرة أخرى قريباً.',
        noUpcoming: 'لا توجد عروض قادمة معلنة حالياً.',
      }
    : {
        eyebrow: 'Legal freebies from official stores',
        title: 'Free Games, Giveaways & Upcoming Drops',
        subtitle: 'Track limited-time offers, discover upcoming free games, and build your library of permanent free-to-play PC games.',
        updated: 'Updated',
        tabs: { live: 'Free Now', upcoming: 'Upcoming Drops', library: 'Free-to-Play PC' },
        hubTabs: { free: 'Free Giveaways', deals: 'PC Deals', updates: 'Steam Updates' },
        limited: 'Limited-time offers',
        upcomingInfo: 'Scheduled free game drops from the Epic Games Store.',
        libraryInfo: 'Permanent, legal free-to-play PC games.',
        search: 'Search games or publishers...',
        allGenres: 'All genres',
        lowEnd: 'Low-End PC',
        retryTitle: 'Free games could not be loaded',
        retryDescription: 'Check your connection and try again.',
        retry: 'Retry',
        empty: 'No games match these filters.',
        attribution: 'Offer data from GamerPower and the Epic Games Store; free-to-play games from FreeToGame.',
        dealsAttribution: 'PC deal data provided by CheapShark. Confirm the price and offer terms at the store before purchase.',
        updatesAttribution: 'Announcements and updates are provided by the official Steam Web API.',
        noLive: 'No live giveaways right now. Check back soon.',
        noUpcoming: 'No upcoming free drops have been announced yet.',
      };

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setHasError(false);
    try {
      setData(await getFreeGamesData(forceRefresh));
    } catch {
      setHasError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    if (requestedHubTab && !['free', 'deals', 'updates'].includes(requestedHubTab)) {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('tab');
        return next;
      }, { replace: true });
    }
  }, [requestedHubTab, setSearchParams]);
  useEffect(() => {
    let active = true;
    dataProvider.listVisibleOfficialPcGames()
      .then((games) => { if (active) setOfficialPcGames(games); })
      .catch(() => { if (active) setOfficialPcGames([]); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_GAMES);
  }, [activeFreeTab, search, genre, lowEndOnly]);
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

  const genres = useMemo(
    () => [...new Set(pcLibrary.map((game) => game.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [pcLibrary]
  );
  const filteredGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return pcLibrary.filter((game) => {
      const matchesSearch = !query || `${game.title} ${game.publisher} ${game.genre}`.toLocaleLowerCase().includes(query);
      return matchesSearch && (!genre || game.genre === genre) && (!lowEndOnly || game.lowEndFriendly);
    });
  }, [pcLibrary, genre, lowEndOnly, search]);

  const tabs: Array<{ id: FreeGamesTab; label: string; count: number; icon: React.ReactNode }> = [
    { id: 'live', label: copy.tabs.live, count: data?.liveGiveaways.length ?? 0, icon: <Gift className="h-4 w-4" /> },
    { id: 'upcoming', label: copy.tabs.upcoming, count: data?.upcomingFreebies.length ?? 0, icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'library', label: copy.tabs.library, count: (data?.freeToPlayPc.length ?? 0) + officialPcGames.length, icon: <Tv className="h-4 w-4" /> },
  ];

  const giveaways = activeFreeTab === 'upcoming' ? data?.upcomingFreebies ?? [] : data?.liveGiveaways ?? [];
  const activeGameCount = activeFreeTab === 'library' ? filteredGames.length : giveaways.length;

  const hubTabs: Array<{ id: FreeGamesHubTab; label: string; icon: React.ReactNode }> = [
    { id: 'free', label: copy.hubTabs.free, icon: <Gift className="h-4 w-4" /> },
    { id: 'deals', label: copy.hubTabs.deals, icon: <BadgePercent className="h-4 w-4" /> },
    { id: 'updates', label: copy.hubTabs.updates, icon: <Newspaper className="h-4 w-4" /> },
  ];

  const selectHubTab = (tab: FreeGamesHubTab) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', tab);
      return next;
    });
  };

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="relative isolate mx-auto min-h-[70vh] w-full max-w-7xl overflow-hidden px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 start-1/4 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[110px]" />
        <div className="absolute end-0 top-64 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[100px]" />
      </div>

      <header className="relative isolate mb-8 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] px-5 py-7 shadow-xl shadow-black/20 sm:px-8 sm:py-9 lg:px-9 lg:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -end-12 -bottom-28 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
        <div className="relative flex min-w-0 flex-col justify-between gap-6 lg:flex-row lg:items-center lg:gap-8">
          <div className="min-w-0 flex-1">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-violet-200"><Gift aria-hidden="true" className="h-4 w-4 text-violet-300" />{copy.eyebrow}</p>
            <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-5xl">{copy.title}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--text-secondary)] sm:text-base">{copy.subtitle}</p>
            {data?.updatedAt && <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium tabular-nums text-[var(--text-tertiary)]"><Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-violet-300" /><span>{copy.updated}: {formatDate(data.updatedAt, lang)}</span></p>}
          </div>
          <div role="group" aria-label={isArabic ? 'إحصاءات الألعاب المجانية' : 'Free games statistics'} className="relative grid w-full grid-cols-3 gap-2 lg:w-auto lg:max-w-[27rem]">
            {[
              { label: isArabic ? 'متاحة الآن' : 'Live now', count: data?.liveGiveaways.length ?? '—', icon: <Gift aria-hidden="true" className="h-3.5 w-3.5" /> },
              { label: isArabic ? 'قادمة' : 'Upcoming', count: data?.upcomingFreebies.length ?? '—', icon: <CalendarClock aria-hidden="true" className="h-3.5 w-3.5" /> },
              { label: isArabic ? 'ألعاب مجانية' : 'Free games', count: (data?.freeToPlayPc.length ?? 0) + officialPcGames.length || '—', icon: <Gamepad2 aria-hidden="true" className="h-3.5 w-3.5" /> },
            ].map((stat) => (
              <div key={stat.label} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition duration-200 hover:border-violet-400/30 hover:bg-white/[0.05] sm:p-3">
                <span className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/15 bg-violet-400/10 text-violet-300">{stat.icon}</span>
                <div className="font-mono-tabular text-lg font-extrabold leading-5 tabular-nums text-[var(--text-primary)]">{stat.count}</div>
                <div className="mt-1 truncate text-[10px] font-medium text-[var(--text-secondary)]">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div role="tablist" aria-label={isArabic ? 'أقسام PlayForge للألعاب' : 'PlayForge game sections'} className="scrollbar-none mb-7 flex snap-x gap-2 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2">
        {hubTabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" id={`games-hub-tab-${tab.id}`} aria-selected={activeHubTab === tab.id} aria-controls="games-hub-panel" onClick={() => selectHubTab(tab.id)}
            className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition sm:flex-1 ${activeHubTab === tab.id ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm shadow-violet-500/5' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}>
            {tab.icon}<span>{tab.label}</span>
          </button>
        ))}
      </div>

      {activeHubTab === 'deals' && <section id="games-hub-panel" role="tabpanel" aria-labelledby="games-hub-tab-deals"><PcDealsPanel /></section>}
      {activeHubTab === 'updates' && <section id="games-hub-panel" role="tabpanel" aria-labelledby="games-hub-tab-updates"><SteamUpdatesPanel /></section>}
      {activeHubTab === 'free' && <section id="games-hub-panel" role="tabpanel" aria-labelledby="games-hub-tab-free">
      <div role="tablist" aria-label={isArabic ? 'أقسام الألعاب المجانية' : 'Free games sections'} className="scrollbar-none mb-7 flex snap-x gap-2 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`free-games-subtab-${tab.id}`}
            aria-selected={activeFreeTab === tab.id}
            aria-controls="free-games-panel"
            onClick={() => setActiveFreeTab(tab.id)}
            className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition sm:flex-1 sm:px-4 ${activeFreeTab === tab.id ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm shadow-violet-500/5' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}
          >
            <span className="inline-flex min-w-0 items-center gap-2">{tab.icon}<span className="truncate">{tab.label}</span></span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${activeFreeTab === tab.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{tab.count}</span>
          </button>
        ))}
      </div>

      <section id="free-games-panel" role="tabpanel" aria-labelledby={`free-games-subtab-${activeFreeTab}`}>
        {activeFreeTab === 'live' && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-tertiary)]">{copy.limited}</p>}
        {activeFreeTab === 'upcoming' && <p className="mb-4 text-sm text-[var(--text-secondary)]">{copy.upcomingInfo}</p>}
        {activeFreeTab === 'library' && (
          <>
            <p className="mb-4 text-sm text-[var(--text-secondary)]">{copy.libraryInfo}</p>
            <div className="mb-5">
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="min-w-0 w-full bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none sm:text-sm" />
              </label>
              <ResponsiveFilters id="free-games-library-filters" isArabic={isArabic} activeCount={countActiveFilters([genre, lowEndOnly])} className="mt-2">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <select aria-label={copy.allGenres} value={genre} onChange={(event) => setGenre(event.target.value)} className="min-h-11 min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none">
                    <option value="">{copy.allGenres}</option>
                    {genres.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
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
          <div role="alert" className="rounded-2xl border border-rose-300/20 bg-rose-300/[0.06] px-6 py-12 text-center">
            <AlertCircle className="mx-auto h-9 w-9 text-rose-200" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{copy.retryTitle}</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{copy.retryDescription}</p>
            <button type="button" onClick={() => void loadData(true)} className="btn-tactile mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
              <RotateCw className="h-4 w-4" aria-hidden="true" />{copy.retry}
            </button>
          </div>
        ) : activeFreeTab === 'library' ? (
          filteredGames.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredGames.slice(0, visibleCount).map((game, index) => <PcLibraryCard key={`${game.official ? 'managed' : 'ftg'}-${game.id}`} game={game} lang={lang} eager={index < EAGER_IMAGE_COUNT} />)}
            </div>
          ) : <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-12 text-center text-sm text-[var(--text-secondary)]">{copy.empty}</p>
        ) : giveaways.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {giveaways.slice(0, visibleCount).map((game, index) => <GiveawayCard key={game.id} game={game} lang={lang} now={now} upcoming={activeFreeTab === 'upcoming'} eager={index < EAGER_IMAGE_COUNT} />)}
          </div>
        ) : (
          <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-12 text-center text-sm text-[var(--text-secondary)]">{activeFreeTab === 'upcoming' ? copy.noUpcoming : copy.noLive}</p>
        )}
        {!loading && !hasError && activeGameCount > visibleCount && (
          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + LOAD_MORE_COUNT)}
              className="min-h-11 rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-5 py-3 text-sm font-bold text-[var(--accent)] transition hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {isArabic ? 'عرض المزيد' : 'Load More'}
            </button>
          </div>
        )}
      </section>
      </section>}

      <section className="mt-8 flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Sparkles className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">{isArabic ? 'اكتشف رادار الذكاء الاصطناعي والمطوّرين' : 'Explore the AI & Dev Radar'}</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? 'أخبار رسمية وأدوات مجانية وباقة GitHub للطلاب في مكان واحد.' : 'Official news, free creator tools, and the GitHub Student Pack in one hub.'}</p>
          </div>
        </div>
        <Link to="/ai-radar" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-bold text-[var(--accent)] transition hover:border-[var(--accent)]">
          {isArabic ? 'افتح الرادار' : 'Open Radar'}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
        </Link>
      </section>

      <footer className="mt-10 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-5 text-[11px] leading-5 text-[var(--text-tertiary)] sm:flex-row sm:items-center sm:justify-between">
        <p>{activeHubTab === 'deals' ? copy.dealsAttribution : activeHubTab === 'updates' ? copy.updatesAttribution : copy.attribution}</p>
        <div className="flex flex-wrap items-center gap-4"><a href="https://t.me/PlayForgeHub" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--accent)]"><Send className="h-4 w-4" aria-hidden="true" />{isArabic ? 'قناة تيليجرام الرسمية' : 'Official Telegram channel'}</a>{activeHubTab === 'free' && <p className="shrink-0">{data ? `${data.liveGiveaways.length} ${isArabic ? 'عرض مباشر' : 'live offers'}` : <span aria-hidden="true">&nbsp;</span>}</p>}</div>
      </footer>
    </main>
  );
};