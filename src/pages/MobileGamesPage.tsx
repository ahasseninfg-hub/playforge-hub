import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Apple,
  ExternalLink,
  Gamepad2,
  Globe2,
  RotateCw,
  Search,
  Smartphone,
  Star,
  Store,
  Users,
  WifiOff,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { getMobileGameCatalog } from '../services/mobileGameService';
import type { MobileGame } from '../types/mobileGame';
import { filterMobileGames, paginateMobileGames, type MobileGameModeFilter, type MobileGameSort, type MobilePlatformFilter } from '../utils/mobileGameFilters';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';
import { ResponsivePagination } from '../components/ResponsivePagination';
import { SavedGameButton } from '../components/SavedGameButton';
import { GameFavoriteButton } from '../components/GameFavoriteButton';
import { getMobileScrollBehavior } from '../utils/mobileLayout';
import { HeroShowcase } from '../components/HeroShowcase';
import { useGameHeroPlacements } from '../hooks/useGameHeroPlacements';
import { useSavedGames } from '../hooks/useSavedGames';
import { CATALOG_UPDATED_EVENT } from '../services/catalogInvalidation';
import { listLiveHeroCatalogGames } from '../services/heroCatalogService';
import { heroGamesToSlides, selectHeroGames, type HeroCatalogGame } from '../utils/gameHeroPlacements';
import { getUnifiedCategoryLabel, legacyCategoryParam, UNIFIED_CATEGORIES } from '../utils/unifiedCategories';
import { MobileGameMedia } from '../components/MobileGameMedia';
import { cleanMobileGameDescription, getDeduplicatedMobileDeveloper, getLocalizedMobileOrientation, getMobileGameOriginLabel } from '../utils/mobileGamePresentation';

const PAGE_SIZE = 24;
function ExternalActions({ game, isArabic }: { game: MobileGame; isArabic: boolean }) {
  const links: Array<{ url: string; label: string; icon: React.ReactNode }> = [];
  if (game.officialLinks.googlePlay) links.push({ url: game.officialLinks.googlePlay, label: 'Google Play', icon: <Store aria-hidden="true" className="h-3.5 w-3.5" /> });
  if (game.officialLinks.appStore) links.push({ url: game.officialLinks.appStore, label: 'App Store', icon: <Apple aria-hidden="true" className="h-3.5 w-3.5" /> });
  if (game.officialLinks.webPlay) links.push({ url: game.officialLinks.webPlay, label: isArabic ? 'العب الآن' : 'Play now', icon: <Globe2 aria-hidden="true" className="h-3.5 w-3.5" /> });
  if (game.officialLinks.officialSite) links.push({ url: game.officialLinks.officialSite, label: isArabic ? 'الموقع الرسمي' : 'Official site', icon: <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /> });

  return <div className="grid gap-2 sm:flex sm:flex-wrap">
    {links.map((link) => <a key={link.label} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] sm:text-[11px]">
      {link.icon}{link.label}<ExternalLink aria-hidden="true" className="h-3 w-3 opacity-75" />
    </a>)}
  </div>;
}

function MobileGameCard({ game, isArabic, saved, savePending, onToggleSave }: { game: MobileGame; isArabic: boolean; saved: boolean; savePending: boolean; onToggleSave: () => void }) {
  const title = game.title;
  const locale = isArabic ? 'ar' : 'en';
  const summary = cleanMobileGameDescription(isArabic ? game.summary_ar : game.summary_en, Object.values(game.officialLinks));
  const developer = getDeduplicatedMobileDeveloper({ developer: game.developer }, locale);
  const isWeb = game.mode === 'mobile_web';
  const originLabel = game.developerSubmitted
    ? getMobileGameOriginLabel(game, locale)
    : isWeb ? (isArabic ? 'متصفح فوري' : 'Instant browser') : getMobileGameOriginLabel(game, locale);
  return <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-sm transition-colors hover:border-[var(--accent-soft)]">
    <Link to={`/mobile-games/${game.slug}`} aria-label={`${isArabic ? 'تفاصيل' : 'Details'}: ${title}`} className="relative block shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
      <MobileGameMedia src={game.coverUrl} title={title} alt={title} frameClassName="relative aspect-[16/10] w-full overflow-hidden" imageClassName="transition-transform duration-300 group-hover:scale-[1.03]">
        <span className="absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-white">
          {isWeb ? <Globe2 aria-hidden="true" className="h-3 w-3" /> : <Store aria-hidden="true" className="h-3 w-3" />}
          {originLabel}
        </span>
        <span className="absolute end-3 top-3 rounded-full border border-white/15 bg-slate-950/85 px-2.5 py-1 text-[10px] font-semibold text-slate-100">
          {getLocalizedMobileOrientation(game.orientation, locale)}
        </span>
      </MobileGameMedia>
    </Link>
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className={`text-[10px] font-semibold text-[var(--accent)] ${isArabic ? 'text-right' : 'text-left'}`}>{getUnifiedCategoryLabel(game.genre, locale)}</p><Link to={`/mobile-games/${game.slug}`} className="mt-1 block min-h-11"><h2 dir={isArabic ? 'rtl' : 'ltr'} className={`line-clamp-2 break-words font-display text-base font-bold text-[var(--text-primary)] ${isArabic ? 'text-right' : 'text-left'}`}>{title}</h2></Link><p dir={isArabic ? 'rtl' : 'ltr'} className={`mt-0.5 line-clamp-1 break-words text-[11px] text-[var(--text-tertiary)] ${isArabic ? 'text-right' : 'text-left'}`}><span>{developer.prefix} </span><bdi dir={isArabic ? 'rtl' : 'ltr'}>{developer.name}</bdi>{developer.handle && <bdi dir="ltr" className="ms-1">@{developer.handle}</bdi>}</p></div>
        <div className="flex shrink-0 items-center gap-2">{typeof game.rating === 'number' && <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" /><bdi dir="ltr" className="tabular-nums">{game.rating.toFixed(1)}</bdi></span>}<GameFavoriteButton gameId={`mobile:${game.slug}`} /><SavedGameButton size="regular" saved={saved} pending={savePending} onClick={onToggleSave} /></div>
      </div>
      <p dir={isArabic ? 'rtl' : 'ltr'} className={`line-clamp-2 min-h-10 break-words text-xs leading-5 text-[var(--text-secondary)] ${isArabic ? 'text-right' : 'text-left'}`}>{summary}</p>
      <div className="flex flex-wrap gap-1.5 text-[10px] text-[var(--text-tertiary)]">
        {game.platforms.map((platform) => <span key={platform} className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1">{platform === 'android' ? 'Android' : platform === 'ios' ? 'iOS' : (isArabic ? 'متصفح الهاتف' : 'Mobile web')}</span>)}
        {game.offlinePlayable && <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1"><WifiOff aria-hidden="true" className="h-3 w-3" />{isArabic ? 'دون اتصال' : 'Offline'}</span>}
        {game.multiplayer && <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1"><Users aria-hidden="true" className="h-3 w-3" />{isArabic ? 'جماعية' : 'Multiplayer'}</span>}
      </div>
      <div className="mt-auto pt-1"><ExternalActions game={game} isArabic={isArabic} /></div>
    </div>
  </article>;
}

const MobileGamesSkeleton: React.FC = () => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">{Array.from({ length: 6 }, (_, index) => <div key={index} className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]"><div className="pf-skeleton aspect-[16/10]" /><div className="space-y-3 p-4"><div className="pf-skeleton h-4 w-2/5 rounded-full" /><div className="pf-skeleton h-5 w-3/4 rounded" /><div className="pf-skeleton h-10 rounded" /></div></div>)}</div>;

export const MobileGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const savedGames = useSavedGames();
  const isArabic = lang === 'ar';
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMode = searchParams.get('mode');
  const mode: MobileGameModeFilter = requestedMode === 'store' || requestedMode === 'web' ? requestedMode : 'all';
  const requestedGenre = legacyCategoryParam(searchParams.get('category') ?? searchParams.get('genre'));
  const genre = requestedGenre === 'all' ? '' : requestedGenre;
  const [games, setGames] = useState<MobileGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState<MobilePlatformFilter>('all');
  const [freeOnly, setFreeOnly] = useState(false);
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [multiplayerOnly, setMultiplayerOnly] = useState(false);
  const [sort, setSort] = useState<MobileGameSort>('featured');
  const [page, setPage] = useState(1);
  const [heroCatalogGames, setHeroCatalogGames] = useState<HeroCatalogGame[]>([]);
  const { placements: heroPlacements } = useGameHeroPlacements();

  const loadCatalog = async (refresh = false) => {
    setLoading(true);
    setLoadError(false);
    try { setGames((await getMobileGameCatalog(refresh)).filter((game) => !game.developerSubmitted)); }
    catch { setLoadError(true); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void loadCatalog();
    const refresh = () => { void loadCatalog(true); };
    window.addEventListener(CATALOG_UPDATED_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener(CATALOG_UPDATED_EVENT, refresh); window.removeEventListener('focus', refresh); };
  }, []);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void listLiveHeroCatalogGames(true).then((catalog) => { if (active) setHeroCatalogGames(catalog); }).catch(() => { if (active) setHeroCatalogGames([]); });
    };
    refresh();
    window.addEventListener(CATALOG_UPDATED_EVENT, refresh);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener(CATALOG_UPDATED_EVENT, refresh); window.removeEventListener('focus', refresh); };
  }, []);
  useEffect(() => {
    if (requestedMode && !['all', 'store', 'web'].includes(requestedMode)) {
      setSearchParams((current) => { const next = new URLSearchParams(current); next.delete('mode'); return next; }, { replace: true });
    }
  }, [requestedMode, setSearchParams]);
  useEffect(() => { setPage(1); }, [mode, query, platform, genre, freeOnly, offlineOnly, multiplayerOnly, sort]);
  useEffect(() => { if (page > 1) window.scrollTo({ top: 0, behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches) }); }, [page]);

  const filteredGames = useMemo(() => filterMobileGames(games, { mode, query, platform, genre, freeOnly, offlineOnly, multiplayerOnly, sort }), [games, mode, query, platform, genre, freeOnly, offlineOnly, multiplayerOnly, sort]);
  const mobileHeroSelection = useMemo(() => selectHeroGames(heroCatalogGames, heroPlacements, 'section', 'mobile_official'), [heroCatalogGames, heroPlacements]);
  const mobileHeroSlides = useMemo(() => heroGamesToSlides(mobileHeroSelection.games, lang, isArabic ? 'ألعاب الهاتف' : 'Mobile Games', isArabic ? 'العب الآن' : 'Play now', isArabic ? 'التفاصيل' : 'Details'), [isArabic, lang, mobileHeroSelection.games]);
  const pageData = useMemo(() => paginateMobileGames(filteredGames, page, PAGE_SIZE), [filteredGames, page]);
  const storeCount = games.filter((game) => game.platforms.some((value) => value === 'android' || value === 'ios')).length;
  const webCount = games.filter((game) => game.platforms.includes('mobile_web')).length;
  const modeTabs: Array<{ id: MobileGameModeFilter; label: string; count: number }> = [
    { id: 'all', label: isArabic ? 'الكل' : 'All', count: games.length },
    { id: 'store', label: isArabic ? 'ألعاب المتاجر (Android & iOS)' : 'Store Games', count: storeCount },
    { id: 'web', label: isArabic ? 'ألعاب متصفح الهاتف (لعب فوري)' : 'Mobile Browser', count: webCount },
  ];
  const platforms: Array<{ id: MobilePlatformFilter; label: string }> = [
    { id: 'all', label: isArabic ? 'كل المنصات' : 'All platforms' },
    { id: 'android', label: 'Android' }, { id: 'ios', label: 'iOS' },
    { id: 'mobile_web', label: isArabic ? 'متصفح الهاتف' : 'Mobile web' },
  ];
  const selectMode = (nextMode: MobileGameModeFilter) => setSearchParams((current) => { const next = new URLSearchParams(current); if (nextMode === 'all') next.delete('mode'); else next.set('mode', nextMode); return next; });
  const selectGenre = (nextGenre: string) => setSearchParams((current) => { const next = new URLSearchParams(current); if (!nextGenre) next.delete('genre'); else next.set('genre', nextGenre); return next; });
  const chipClass = (active: boolean) => `inline-flex min-h-11 items-center justify-center rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`;

  return <main dir={isArabic ? 'rtl' : 'ltr'} className="relative isolate mx-auto min-h-[70vh] w-full max-w-7xl overflow-hidden px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"><div className="absolute -top-20 start-1/4 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[110px]" /><div className="absolute end-0 top-64 h-72 w-72 rounded-full bg-[var(--accent-soft)] blur-[100px]" /></div>
    {!loadError && mobileHeroSlides.length > 0 && <HeroShowcase slides={mobileHeroSlides} prevLabel={isArabic ? 'الشريحة السابقة' : 'Previous slide'} nextLabel={isArabic ? 'الشريحة التالية' : 'Next slide'} appendFreeGameSlides={false} showFreeGamesTicker={false} />}
    <header className="relative isolate mb-7 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] px-5 py-7 shadow-xl shadow-black/20 sm:px-8 sm:py-9">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-20 h-60 w-60 rounded-full bg-violet-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -end-12 -bottom-24 h-60 w-60 rounded-full bg-indigo-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
      <div className="relative flex min-w-0 flex-col justify-between gap-6 lg:flex-row lg:items-center lg:gap-8">
        <div className="min-w-0 flex-1">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-violet-200"><Smartphone aria-hidden="true" className="h-4 w-4 text-violet-300" />{isArabic ? 'مركز ألعاب الهاتف' : 'Mobile Games Hub'}</p>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-5xl">{isArabic ? 'ألعاب الهاتف' : 'Mobile Games'}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">{isArabic ? 'اكتشف ألعاباً موثقة من المتاجر الرسمية وألعاب لمس تعمل مباشرة في متصفح الهاتف.' : 'Discover verified games from official stores and touch-friendly games that run directly in your mobile browser.'}</p>
          <p className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-violet-200"><ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-violet-300" /><span>{isArabic ? 'روابط رسمية مباشرة 100% — بدون إطارات مزعجة' : '100% official direct links — no external game frames'}</span></p>
        </div>
        <div role="group" aria-label={isArabic ? 'إحصاءات ألعاب الهاتف' : 'Mobile games statistics'} className="relative grid w-full grid-cols-2 gap-2 sm:max-w-sm lg:w-[17rem] lg:shrink-0">
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 transition duration-200 hover:border-violet-400/30 hover:bg-white/[0.05]">
            <span className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/15 bg-violet-400/10 text-violet-300"><Store aria-hidden="true" className="h-3.5 w-3.5" /></span>
            <b className="block font-mono-tabular text-lg leading-5 tabular-nums text-[var(--text-primary)]">{loading ? '—' : storeCount}</b>
            <span className="mt-1 block text-[10px] text-[var(--text-secondary)]">{isArabic ? 'ألعاب المتاجر' : 'Store games'}</span>
          </div>
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 transition duration-200 hover:border-violet-400/30 hover:bg-white/[0.05]">
            <span className="mb-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/15 bg-violet-400/10 text-violet-300"><Globe2 aria-hidden="true" className="h-3.5 w-3.5" /></span>
            <b className="block font-mono-tabular text-lg leading-5 tabular-nums text-[var(--text-primary)]">{loading ? '—' : webCount}</b>
            <span className="mt-1 block text-[10px] text-[var(--text-secondary)]">{isArabic ? 'ألعاب المتصفح' : 'Browser games'}</span>
          </div>
        </div>
      </div>
    </header>

    <div role="tablist" aria-label={isArabic ? 'نوع ألعاب الهاتف' : 'Mobile game mode'} className="scrollbar-none mb-5 flex snap-x gap-2 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2">
      {modeTabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={mode === tab.id} onClick={() => selectMode(tab.id)} className={`flex min-h-11 min-w-max shrink-0 snap-start items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition ${mode === tab.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)]'}`}><span>{tab.label}</span><span className="rounded-full bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px]">{tab.count}</span></button>)}
    </div>

    <section aria-label={isArabic ? 'تصفية الألعاب' : 'Filter games'} className="mb-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]"><Search aria-hidden="true" className="h-4 w-4 shrink-0" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? 'ابحث عن اسم اللعبة أو المطور أو الوصف...' : 'Search title, developer, or description...'} className="min-w-0 w-full bg-transparent text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none sm:text-sm" /></label>
      <ResponsiveFilters id="mobile-games-filters" isArabic={isArabic} activeCount={countActiveFilters([platform, genre, freeOnly, offlineOnly, multiplayerOnly, sort !== 'featured'])} className="mt-3">
      <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={isArabic ? 'المنصة' : 'Platform'}>{platforms.map((item) => <button key={item.id} type="button" aria-pressed={platform === item.id} onClick={() => setPlatform(item.id)} className={chipClass(platform === item.id)}>{item.label}</button>)}</div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={isArabic ? 'التصنيف' : 'Category'}><button type="button" aria-pressed={!genre} onClick={() => selectGenre('')} className={chipClass(!genre)}>{isArabic ? 'كل التصنيفات' : 'All categories'}</button>{UNIFIED_CATEGORIES.map(({ key }) => <button key={key} type="button" aria-pressed={genre === key} onClick={() => selectGenre(genre === key ? '' : key)} className={chipClass(genre === key)}>{getUnifiedCategoryLabel(key, isArabic ? 'ar' : 'en')}</button>)}</div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label={isArabic ? 'خيارات سريعة' : 'Quick filters'}>
          {[[freeOnly, setFreeOnly, isArabic ? 'مجانية 100%' : 'Free'], [offlineOnly, setOfflineOnly, isArabic ? 'بدون إنترنت' : 'Offline'], [multiplayerOnly, setMultiplayerOnly, isArabic ? 'جماعية' : 'Multiplayer']].map(([active, setter, label]) => <button key={String(label)} type="button" aria-pressed={Boolean(active)} onClick={() => (setter as React.Dispatch<React.SetStateAction<boolean>>)(!active)} className={chipClass(Boolean(active))}>{String(label)}</button>)}
        </div>
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'الترتيب' : 'Sort'}<select value={sort} onChange={(event) => setSort(event.target.value as MobileGameSort)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] sm:flex-none"><option value="featured">{isArabic ? 'الأشهر' : 'Featured'}</option><option value="rating">{isArabic ? 'الأعلى تقييماً' : 'Top rated'}</option><option value="alphabetical">{isArabic ? 'الأبجدية' : 'A–Z'}</option></select></label>
      </div>
      </div>
      </ResponsiveFilters>
    </section>

    <div className="mb-4 flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)]"><span>{isArabic ? `${filteredGames.length} لعبة` : `${filteredGames.length} games`}</span><span>{isArabic ? `صفحة ${pageData.page} من ${Math.max(pageData.pageCount, 1)}` : `Page ${pageData.page} of ${Math.max(pageData.pageCount, 1)}`}</span></div>
    {loading ? <MobileGamesSkeleton /> : loadError ? <div role="alert" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-6 py-10 text-center"><Gamepad2 aria-hidden="true" className="mx-auto h-8 w-8 text-amber-500" /><p className="mt-3 text-sm font-semibold">{isArabic ? 'تعذر تحميل كتالوج ألعاب الهاتف' : 'Mobile games catalog could not be loaded'}</p><button type="button" onClick={() => void loadCatalog(true)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"><RotateCw aria-hidden="true" className="h-4 w-4" />{isArabic ? 'إعادة المحاولة' : 'Retry'}</button></div> : pageData.items.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{pageData.items.map((game) => <MobileGameCard key={game.id} game={game} isArabic={isArabic} saved={savedGames.isSaved('mobile_official', game.slug)} savePending={savedGames.isPending('mobile_official', game.slug)} onToggleSave={() => void savedGames.toggleSavedGame({ catalog: 'mobile_official', slug: game.slug, title: game.title, coverUrl: game.coverUrl })} />)}</div> : <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-6 py-12 text-center text-sm text-[var(--text-secondary)]">{isArabic ? 'لا توجد ألعاب تطابق هذه الفلاتر.' : 'No games match these filters.'}</div>}

    {!loading && !loadError && pageData.pageCount > 1 && <ResponsivePagination page={pageData.page} pageCount={pageData.pageCount} isArabic={isArabic} label={isArabic ? 'صفحات الألعاب' : 'Mobile games pages'} onPageChange={(nextPage) => setPage(Math.max(1, Math.min(pageData.pageCount, nextPage)))} />}
  </main>;
};