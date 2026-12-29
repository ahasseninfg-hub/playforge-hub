import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, Gamepad2, Monitor, Search, Star } from 'lucide-react';
import { GameCoverImage } from '../components/GameCoverImage';
import { SavedGameButton } from '../components/SavedGameButton';
import { GameFavoriteButton } from '../components/GameFavoriteButton';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import { getPcGameCatalog } from '../services/catalogService';
import type { PcGameDetail } from '../types/pcGame';
import { mergeVisiblePcGameCatalog } from '../utils/pcGameCatalog';
import { filterCatalogItems, paginateCatalogItems } from '../utils/catalogFiltering';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';
import { ResponsivePagination } from '../components/ResponsivePagination';
import { getMobileScrollBehavior } from '../utils/mobileLayout';
import { HeroShowcase } from '../components/HeroShowcase';
import { useGameHeroPlacements } from '../hooks/useGameHeroPlacements';
import { useSavedGames } from '../hooks/useSavedGames';
import { CATALOG_UPDATED_EVENT } from '../services/catalogInvalidation';
import { listLiveHeroCatalogGames } from '../services/heroCatalogService';
import { heroGamesToSlides, selectHeroGames, type HeroCatalogGame } from '../utils/gameHeroPlacements';
import { isDeveloperSubmittedManagedGame } from '../utils/catalogSeparation';
import { getUnifiedCategoryLabel, legacyCategoryParam, UNIFIED_CATEGORIES } from '../utils/unifiedCategories';

const PAGE_SIZE = 24;
type PriceFilter = 'all' | 'free' | 'paid';
type CatalogSort = 'featured' | 'rating' | 'newest' | 'title';

export const PcGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const savedGames = useSavedGames();
  const isArabic = lang === 'ar';
  const [games, setGames] = useState<PcGameDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const requestedGenre = legacyCategoryParam(searchParams.get('category') ?? searchParams.get('genre'));
  const genre = requestedGenre === 'all' ? 'all' : requestedGenre;
  const [pricing, setPricing] = useState<PriceFilter>('all');
  const [sort, setSort] = useState<CatalogSort>('featured');
  const [platform, setPlatform] = useState<'all' | 'steam'>('all');
  const [page, setPage] = useState(1);
  const [heroCatalogGames, setHeroCatalogGames] = useState<HeroCatalogGame[]>([]);
  const { placements: heroPlacements } = useGameHeroPlacements();

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getPcGameCatalog(),
      dataProvider.listVisibleOfficialPcGames(),
      dataProvider.listHiddenManagedGameSlugs(),
    ])
      .then(([catalogResult, managedResult, hiddenResult]) => {
        if (!active) return;
        if (catalogResult.status === 'rejected') {
          setFailed(true);
          return;
        }
        const managedGames = managedResult.status === 'fulfilled'
          ? managedResult.value.filter((game) => !isDeveloperSubmittedManagedGame(game))
          : [];
        const hiddenSlugs = new Set(hiddenResult.status === 'fulfilled'
          ? hiddenResult.value.filter((entry) => entry.catalog === 'pc_official').map((entry) => entry.slug)
          : []);
        setGames(mergeVisiblePcGameCatalog(catalogResult.value, managedGames, hiddenSlugs));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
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
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim().toLocaleLowerCase()), 160);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const metadata = getDefaultSeoMetadata(lang, '/pc-games');
    updatePageMetadata({ path: '/pc-games', lang, title: isArabic ? 'ألعاب PC الرسمية — PlayForge Hub' : 'Official PC Games — PlayForge Hub', description: metadata.description });
  }, [isArabic, lang]);

  useEffect(() => { setPage(1); }, [debouncedQuery, genre, pricing, sort, platform]);

  const filtered = useMemo(() => filterCatalogItems(games, {
    query: debouncedQuery,
    genre,
    pricing,
    platform: platform === 'all' ? undefined : 'Steam',
    sort,
    locale: lang,
  }, (game) => ({
    title: game.titleEn,
    titleAr: game.titleAr,
    summary: game.summaryEn,
    summaryAr: game.summaryAr,
    developer: game.developer,
    publisher: game.publisher,
    genre: game.genre,
    tags: game.tags,
    platform: 'Steam',
    pricing: game.pricing,
    rating: game.rating,
    releaseDate: game.releaseDate,
  })), [debouncedQuery, genre, games, lang, platform, pricing, sort]);
  const pageData = useMemo(() => paginateCatalogItems(filtered, page, PAGE_SIZE), [filtered, page]);
  const { pageCount, page: currentPage, items: visible } = pageData;
  const pcHeroSelection = useMemo(() => selectHeroGames(heroCatalogGames, heroPlacements, 'section', 'pc_official'), [heroCatalogGames, heroPlacements]);
  const pcHeroSlides = useMemo(() => heroGamesToSlides(pcHeroSelection.games, lang, isArabic ? 'ألعاب PC' : 'PC Games', isArabic ? 'العب الآن' : 'Play now', isArabic ? 'التفاصيل' : 'Details'), [isArabic, lang, pcHeroSelection.games]);

  useEffect(() => {
    if (page > 1) window.scrollTo({ top: 0, behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches) });
  }, [page]);

  return <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
    {!failed && pcHeroSlides.length > 0 && <HeroShowcase slides={pcHeroSlides} prevLabel={isArabic ? 'الشريحة السابقة' : 'Previous slide'} nextLabel={isArabic ? 'الشريحة التالية' : 'Next slide'} appendFreeGameSlides={false} showFreeGamesTicker={false} />}
    <header className="relative isolate mb-7 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] p-5 shadow-xl shadow-black/20 sm:p-8 lg:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -end-12 -bottom-28 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
      <div className="relative flex min-w-0 flex-col justify-between gap-6 lg:flex-row lg:items-center lg:gap-8">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-bold text-violet-200"><Gamepad2 aria-hidden="true" className="h-4 w-4 text-violet-300" />{isArabic ? 'روابط مباشرة من Steam' : 'Direct Steam storefront links'}</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-[var(--text-primary)] sm:text-5xl">{isArabic ? 'ألعاب PC الرسمية' : 'Official PC Games'}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">{isArabic ? 'كتالوج ألعاب PC بروابط مباشرة إلى صفحات Steam الرسمية، دون مشغلات مضمّنة.' : 'Browse PC titles with direct links to official Steam listings—no embedded game players.'}</p>
        </div>
        <div role="group" aria-label={isArabic ? 'إحصاءات كتالوج ألعاب PC' : 'PC game catalog statistics'} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-4 transition duration-200 hover:border-violet-400/30 hover:bg-white/[0.05] lg:w-full lg:max-w-[18rem] lg:shrink-0">
          <span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-violet-400/15 bg-violet-400/10 text-violet-300"><Monitor aria-hidden="true" className="h-4 w-4" /></span>
          <p className="text-sm font-bold leading-6 tabular-nums text-[var(--text-primary)]">{loading ? '—' : isArabic ? `${games.length.toLocaleString('ar')} لعبة موثقة` : `${games.length.toLocaleString()} catalog entries`}</p>
        </div>
      </div>
    </header>
    <section className="mb-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3"><Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? 'ابحث عن لعبة أو مطور...' : 'Search games or developers...'} className="min-w-0 w-full bg-transparent text-base outline-none sm:text-sm" /></label>
      <ResponsiveFilters id="pc-games-filters" isArabic={isArabic} activeCount={countActiveFilters([genre, pricing, platform, sort !== 'featured'])} className="mt-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'التصنيف' : 'Category'}<select value={genre} onChange={(event) => setSearchParams((current) => { const next = new URLSearchParams(current); if (event.target.value === 'all') next.delete('genre'); else next.set('genre', event.target.value); return next; })} className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-sm text-[var(--text-primary)]"><option value="all">{isArabic ? 'كل التصنيفات' : 'All categories'}</option>{UNIFIED_CATEGORIES.map(({ key }) => <option key={key} value={key}>{getUnifiedCategoryLabel(key, lang)}</option>)}</select></label>
          <label className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'السعر' : 'Pricing'}<select value={pricing} onChange={(event) => setPricing(event.target.value as PriceFilter)} className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-sm text-[var(--text-primary)]"><option value="all">{isArabic ? 'الكل' : 'All'}</option><option value="free">{isArabic ? 'مجانية' : 'Free'}</option><option value="paid">{isArabic ? 'مدفوعة' : 'Paid'}</option></select></label>
          <label className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'المنصة' : 'Platform'}<select value={platform} onChange={(event) => setPlatform(event.target.value as 'all' | 'steam')} className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-sm text-[var(--text-primary)]"><option value="all">{isArabic ? 'الكل' : 'All'}</option><option value="steam">Steam</option></select></label>
          <label className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'الترتيب' : 'Sort'}<select value={sort} onChange={(event) => setSort(event.target.value as CatalogSort)} className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-sm text-[var(--text-primary)]"><option value="featured">{isArabic ? 'المميزة' : 'Featured'}</option><option value="rating">{isArabic ? 'الأعلى تقييماً' : 'Top rated'}</option><option value="newest">{isArabic ? 'الأحدث' : 'Newest'}</option><option value="title">{isArabic ? 'الأبجدية' : 'A–Z'}</option></select></label>
        </div>
      </ResponsiveFilters>
    </section>
    <div className="mb-4 flex items-center justify-between text-xs text-[var(--text-secondary)]"><span>{isArabic ? `${filtered.length.toLocaleString('ar')} نتيجة` : `${filtered.length.toLocaleString()} results`}</span><span>{isArabic ? `صفحة ${currentPage} من ${pageCount}` : `Page ${currentPage} of ${pageCount}`}</span></div>
    {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="pf-skeleton aspect-video rounded-2xl" />)}</div>
      : failed ? <p role="alert" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center text-sm">{isArabic ? 'تعذر تحميل كتالوج PC. حاول مجدداً عند الاتصال بالإنترنت.' : 'The PC catalog could not be loaded. Please retry when connected.'}</p>
        : visible.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.map((game) => <article key={game.slug} className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:-translate-y-0.5 hover:border-[var(--accent-soft)]">
          <Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="block"><div className="aspect-video overflow-hidden bg-[var(--surface-container-high)]"><GameCoverImage src={game.coverUrl} title={game.titleEn} alt={game.titleEn} loading="lazy" imageWidth={640} className="h-full w-full object-cover" /></div><div className="p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 dir="auto" className="line-clamp-2 break-words font-display text-base font-bold">{isArabic ? game.titleAr : game.titleEn}</h2><p dir="auto" className="mt-1 line-clamp-2 break-words text-xs text-[var(--text-secondary)]">{getUnifiedCategoryLabel(game.genre, lang)} · {game.developer || game.publisher || 'Steam'}</p></div>{typeof game.rating === 'number' && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-amber-500"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" /><bdi dir="ltr" className="tabular-nums">{game.rating.toFixed(1)}</bdi></span>}</div><p dir="auto" className="mt-2 line-clamp-2 min-h-10 break-words text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? game.summaryAr : game.summaryEn}</p></div></Link>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] p-3"><Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="inline-flex min-h-11 items-center justify-center text-xs font-bold text-[var(--accent)]">{isArabic ? 'التفاصيل' : 'Details'}</Link><div className="flex flex-wrap items-center gap-2">{game.storeLinks[0] && <a href={game.storeLinks[0].url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)]">Steam<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /></a>}<GameFavoriteButton gameId={`pc:${game.slug}`} /><SavedGameButton size="regular" saved={savedGames.isSaved('pc_official', game.slug)} pending={savedGames.isPending('pc_official', game.slug)} onClick={() => void savedGames.toggleSavedGame({ catalog: 'pc_official', slug: game.slug, title: isArabic ? game.titleAr : game.titleEn, coverUrl: game.coverUrl })} /></div></div>
        </article>)}</div> : <p className="rounded-2xl border border-[var(--border-hairline)] p-8 text-center text-sm text-[var(--text-secondary)]">{isArabic ? 'لا توجد ألعاب مطابقة.' : 'No games match these filters.'}</p>}
    {!loading && !failed && pageCount > 1 && <ResponsivePagination page={currentPage} pageCount={pageCount} isArabic={isArabic} label={isArabic ? 'صفحات ألعاب PC' : 'PC game pages'} onPageChange={setPage} />}
  </main>;
};