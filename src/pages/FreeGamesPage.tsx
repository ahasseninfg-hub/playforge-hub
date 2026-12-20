import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowUpRight, CalendarClock, Gamepad2, Gift, RotateCw, Search, Sparkles, Tv } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getFreeGamesData,
  type FreeGameGiveaway,
  type FreeGamesData,
  type FreeToPlayPcGame,
} from '../services/freeGamesService';

type FreeGamesTab = 'live' | 'upcoming' | 'library';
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
    <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-cyan-950 via-slate-900 to-violet-950">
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
      {imageFailed && (
        <div aria-hidden="true" className="absolute inset-0 z-0 flex items-center justify-center">
          <Gamepad2 className="h-10 w-10 text-cyan-100/35" />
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
    <article className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]/90 shadow-[0_12px_42px_rgba(0,0,0,0.18)] transition hover:-translate-y-1 hover:border-cyan-300/30 hover:shadow-[0_16px_46px_rgba(8,145,178,0.12)]">
      <GameArtwork src={game.image} title={game.title} eager={eager} />
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {game.platforms.map((platform) => (
              <span key={platform} className="rounded-full border border-cyan-300/20 bg-cyan-300/[0.07] px-2.5 py-1 text-[10px] font-semibold text-cyan-100">
                {platform}
              </span>
            ))}
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${upcoming ? 'bg-violet-400/10 text-violet-200' : 'bg-rose-400/10 text-rose-200'}`}>
            {upcoming ? <CalendarClock className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
            {formatCountdown(date, lang, now)}
          </span>
        </div>
        <div className="flex min-h-[56px] items-start justify-between gap-3">
          <h2 className="line-clamp-2 text-base font-bold leading-6 text-white">{game.title}</h2>
          {upcoming ? (
            <span className="shrink-0 rounded-md border border-violet-300/20 bg-violet-300/10 px-2 py-1 text-[10px] font-bold text-violet-100">{text.upcoming}</span>
          ) : (
            <div className="shrink-0 text-end">
              {game.originalPrice && <div className="text-[11px] text-slate-400 line-through">{game.originalPrice}</div>}
              <div className="text-sm font-extrabold text-emerald-300">{text.free}</div>
            </div>
          )}
        </div>
        <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-slate-400">{game.description}</p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
          <span className="min-w-0 truncate text-[11px] text-slate-500">
            {dateLabel ? `${upcoming ? text.starts : text.ends} ${dateLabel}` : game.source === 'epic' ? 'Epic Games Store' : 'GamerPower'}
          </span>
          <a
            href={game.claimUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
          >
            {text.claim}
            <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </a>
        </div>
      </div>
    </article>
  );
};

const FreeToPlayCard: React.FC<{ game: FreeToPlayPcGame; lang: 'ar' | 'en'; eager: boolean }> = ({ game, lang, eager }) => (
  <article className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]/90 transition hover:-translate-y-1 hover:border-violet-300/30">
    <GameArtwork src={game.image} title={game.title} eager={eager} />
    <div className="p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="line-clamp-2 min-h-12 text-sm font-bold leading-6 text-white">{game.title}</h2>
        {game.lowEndFriendly && <span className="shrink-0 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-1 text-[10px] font-semibold text-emerald-200">{lang === 'ar' ? 'خفيفة' : 'Low-end'}</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-slate-400">
        {game.genre && <span>{game.genre}</span>}
        {game.publisher && <span className="truncate">· {game.publisher}</span>}
        {game.releaseDate && <span>· {game.releaseDate.slice(0, 4)}</span>}
      </div>
      <p className="mt-3 line-clamp-2 min-h-10 text-xs leading-5 text-slate-400">{game.description}</p>
      <a
        href={game.gameUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-cyan-200 transition hover:text-cyan-100"
      >
        {lang === 'ar' ? 'عرض اللعبة' : 'View game'}
        <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
      </a>
    </div>
  </article>
);

const FreeGamesSkeleton: React.FC = () => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading free games" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]/90">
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
  const isArabic = lang === 'ar';
  const [data, setData] = useState<FreeGamesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [activeTab, setActiveTab] = useState<FreeGamesTab>('live');
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('');
  const [lowEndOnly, setLowEndOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_GAMES);
  const [now, setNow] = useState(Date.now());

  const copy = isArabic
    ? {
        eyebrow: 'مجانيات قانونية من المتاجر الرسمية',
        title: 'ألعاب مجانية، هدايا وإصدارات قادمة',
        subtitle: 'تابع العروض المحدودة، اكتشف الألعاب المجانية القادمة، وابنِ مكتبتك من ألعاب الحاسوب المجانية.',
        updated: 'آخر تحديث',
        tabs: { live: 'مجانية الآن', upcoming: 'قادمة قريباً', library: 'مكتبة PC المجانية' },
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
        noLive: 'لا توجد هدايا مباشرة حالياً. تحقق مرة أخرى قريباً.',
        noUpcoming: 'لا توجد عروض قادمة معلنة حالياً.',
      }
    : {
        eyebrow: 'Legal freebies from official stores',
        title: 'Free Games, Giveaways & Upcoming Drops',
        subtitle: 'Track limited-time offers, discover upcoming free games, and build your library of permanent free-to-play PC games.',
        updated: 'Updated',
        tabs: { live: 'Free Now', upcoming: 'Upcoming Drops', library: 'Free-to-Play PC' },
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
    setVisibleCount(INITIAL_VISIBLE_GAMES);
  }, [activeTab, search, genre, lowEndOnly]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const genres = useMemo(
    () => [...new Set((data?.freeToPlayPc ?? []).map((game) => game.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [data]
  );
  const filteredGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (data?.freeToPlayPc ?? []).filter((game) => {
      const matchesSearch = !query || `${game.title} ${game.publisher} ${game.genre}`.toLocaleLowerCase().includes(query);
      return matchesSearch && (!genre || game.genre === genre) && (!lowEndOnly || game.lowEndFriendly);
    });
  }, [data, genre, lowEndOnly, search]);

  const tabs: Array<{ id: FreeGamesTab; label: string; count: number; icon: React.ReactNode }> = [
    { id: 'live', label: copy.tabs.live, count: data?.liveGiveaways.length ?? 0, icon: <Gift className="h-4 w-4" /> },
    { id: 'upcoming', label: copy.tabs.upcoming, count: data?.upcomingFreebies.length ?? 0, icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'library', label: copy.tabs.library, count: data?.freeToPlayPc.length ?? 0, icon: <Tv className="h-4 w-4" /> },
  ];

  const giveaways = activeTab === 'upcoming' ? data?.upcomingFreebies ?? [] : data?.liveGiveaways ?? [];
  const activeGameCount = activeTab === 'library' ? filteredGames.length : giveaways.length;

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="relative isolate mx-auto min-h-[70vh] w-full max-w-7xl overflow-hidden px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 start-1/4 h-72 w-72 rounded-full bg-cyan-500/[0.09] blur-[110px]" />
        <div className="absolute end-0 top-64 h-72 w-72 rounded-full bg-violet-500/[0.08] blur-[100px]" />
      </div>

      <header className="relative mb-8 overflow-hidden rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-[#101a2d] via-[#0b1220] to-[#15102b] px-6 py-8 shadow-[0_20px_70px_rgba(0,0,0,0.2)] sm:px-9 sm:py-10">
        <div aria-hidden="true" className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/70 to-transparent" />
        <div className="relative max-w-3xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[0.08] px-3 py-1.5 text-xs font-semibold text-cyan-100">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.8)]" />
            {copy.eyebrow}
          </p>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">{copy.title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">{copy.subtitle}</p>
          {data?.updatedAt && <p className="mt-5 text-[11px] font-medium text-slate-500">{copy.updated}: {formatDate(data.updatedAt, lang)}</p>}
        </div>
        <div role="group" aria-label={isArabic ? 'إحصاءات الألعاب المجانية' : 'Free games statistics'} className="absolute end-7 bottom-6 hidden items-center gap-2 rounded-2xl border border-cyan-300/10 bg-[#07101d]/70 p-2 shadow-[0_0_48px_rgba(34,211,238,0.1)] backdrop-blur-md lg:flex">
          {[
            { label: isArabic ? 'متاحة الآن' : 'Live now', count: data?.liveGiveaways.length ?? '—' },
            { label: isArabic ? 'قادمة' : 'Upcoming', count: data?.upcomingFreebies.length ?? '—' },
            { label: isArabic ? 'ألعاب مجانية' : 'Free games', count: data?.freeToPlayPc.length ?? '—' },
          ].map((stat) => (
            <div key={stat.label} className="min-w-[86px] rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2 text-center">
              <div className="font-mono-tabular text-lg font-extrabold leading-6 text-cyan-100">{stat.count}</div>
              <div className="mt-0.5 whitespace-nowrap text-[10px] font-medium text-slate-400">{stat.label}</div>
            </div>
          ))}
        </div>
      </header>

      <div role="tablist" aria-label={isArabic ? 'أقسام الألعاب المجانية' : 'Free games sections'} className="mb-7 grid grid-cols-1 gap-2 rounded-2xl border border-white/[0.08] bg-[#090f1b]/80 p-2 sm:grid-cols-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`free-games-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls="free-games-panel"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition sm:px-4 ${activeTab === tab.id ? 'border border-cyan-200/20 bg-cyan-300/10 text-cyan-100 shadow-[0_0_24px_rgba(34,211,238,0.07)]' : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'}`}
          >
            <span className="inline-flex min-w-0 items-center gap-2">{tab.icon}<span className="truncate">{tab.label}</span></span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${activeTab === tab.id ? 'bg-cyan-200/15 text-cyan-100' : 'bg-white/[0.06] text-slate-400'}`}>{tab.count}</span>
          </button>
        ))}
      </div>

      <section id="free-games-panel" role="tabpanel" aria-labelledby={`free-games-tab-${activeTab}`}>
        {activeTab === 'live' && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{copy.limited}</p>}
        {activeTab === 'upcoming' && <p className="mb-4 text-sm text-slate-400">{copy.upcomingInfo}</p>}
        {activeTab === 'library' && (
          <>
            <p className="mb-4 text-sm text-slate-400">{copy.libraryInfo}</p>
            <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
              <label className="flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-[#0b1220]/90 px-3 text-slate-400 focus-within:border-cyan-300/40">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none" />
              </label>
              <select aria-label={copy.allGenres} value={genre} onChange={(event) => setGenre(event.target.value)} className="h-11 rounded-xl border border-white/10 bg-[#0b1220] px-3 text-sm text-slate-200 focus:border-cyan-300/40 focus:outline-none">
                <option value="">{copy.allGenres}</option>
                {genres.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button
                type="button"
                role="switch"
                aria-checked={lowEndOnly}
                onClick={() => setLowEndOnly((value) => !value)}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${lowEndOnly ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100' : 'border-white/10 bg-[#0b1220]/90 text-slate-300 hover:border-white/20'}`}
              >
                <span className={`h-2 w-2 rounded-full ${lowEndOnly ? 'bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.7)]' : 'bg-slate-600'}`} />
                {copy.lowEnd}
              </button>
            </div>
          </>
        )}

        {loading ? (
          <FreeGamesSkeleton />
        ) : hasError ? (
          <div role="alert" className="rounded-2xl border border-rose-300/20 bg-rose-300/[0.06] px-6 py-12 text-center">
            <AlertCircle className="mx-auto h-9 w-9 text-rose-200" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-white">{copy.retryTitle}</h2>
            <p className="mt-2 text-sm text-slate-400">{copy.retryDescription}</p>
            <button type="button" onClick={() => void loadData(true)} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-cyan-300 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-200">
              <RotateCw className="h-4 w-4" aria-hidden="true" />{copy.retry}
            </button>
          </div>
        ) : activeTab === 'library' ? (
          filteredGames.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredGames.slice(0, visibleCount).map((game, index) => <FreeToPlayCard key={game.id} game={game} lang={lang} eager={index < EAGER_IMAGE_COUNT} />)}
            </div>
          ) : <p className="rounded-2xl border border-white/10 bg-[#0b1220]/75 px-5 py-12 text-center text-sm text-slate-400">{copy.empty}</p>
        ) : giveaways.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {giveaways.slice(0, visibleCount).map((game, index) => <GiveawayCard key={game.id} game={game} lang={lang} now={now} upcoming={activeTab === 'upcoming'} eager={index < EAGER_IMAGE_COUNT} />)}
          </div>
        ) : (
          <p className="rounded-2xl border border-white/10 bg-[#0b1220]/75 px-5 py-12 text-center text-sm text-slate-400">{activeTab === 'upcoming' ? copy.noUpcoming : copy.noLive}</p>
        )}
        {!loading && !hasError && activeGameCount > visibleCount && (
          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + LOAD_MORE_COUNT)}
              className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.08] px-5 py-3 text-sm font-bold text-cyan-100 transition hover:border-cyan-200/40 hover:bg-cyan-300/[0.14] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
            >
              {isArabic ? 'عرض المزيد' : 'Load More'}
            </button>
          </div>
        )}
      </section>

      <footer className="mt-10 flex flex-col gap-3 border-t border-white/[0.08] pt-5 text-[11px] leading-5 text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>{copy.attribution}</p>
        <p className="shrink-0">{data ? `${data.liveGiveaways.length} ${isArabic ? 'عرض مباشر' : 'live offers'}` : <span aria-hidden="true">&nbsp;</span>}</p>
      </footer>
    </main>
  );
};