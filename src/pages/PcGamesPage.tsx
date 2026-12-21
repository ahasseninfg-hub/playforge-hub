import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Gamepad2, Search, Star } from 'lucide-react';
import { GameCoverImage } from '../components/GameCoverImage';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import { getPcGameCatalog } from '../services/catalogService';
import type { PcGameDetail } from '../types/pcGame';
import { mapManagedPcGame, mapStaticPcGame } from '../utils/pcGameCatalog';
import { filterCatalogItems, paginateCatalogItems } from '../utils/catalogFiltering';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';
import { ResponsivePagination } from '../components/ResponsivePagination';
import { getMobileScrollBehavior } from '../utils/mobileLayout';

const PAGE_SIZE = 24;
type PriceFilter = 'all' | 'free' | 'paid';
type CatalogSort = 'featured' | 'rating' | 'newest' | 'title';

export const PcGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [games, setGames] = useState<PcGameDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState('all');
  const [pricing, setPricing] = useState<PriceFilter>('all');
  const [sort, setSort] = useState<CatalogSort>('featured');
  const [platform, setPlatform] = useState<'all' | 'steam'>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    Promise.allSettled([getPcGameCatalog(), dataProvider.listVisibleOfficialPcGames()])
      .then(([catalogResult, managedResult]) => {
        if (!active) return;
        if (catalogResult.status === 'rejected') {
          setFailed(true);
          return;
        }
        const catalogGames = catalogResult.value.map(mapStaticPcGame);
        const managedGames = managedResult.status === 'fulfilled' ? managedResult.value.map(mapManagedPcGame) : [];
        const managedBySlug = new Map(managedGames.map((game) => [game.slug, game]));
        const builtInSlugs = new Set(catalogGames.map((game) => game.slug));
        setGames([
          ...catalogGames.map((game) => managedBySlug.get(game.slug) ?? game),
          ...managedGames.filter((game) => !builtInSlugs.has(game.slug)),
        ]);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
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

  const genres = useMemo(() => [...new Set(games.map((game) => game.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [games]);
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

  useEffect(() => {
    if (page > 1) window.scrollTo({ top: 0, behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches) });
  }, [page]);

  return <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
    <header className="mb-7 rounded-3xl border border-[var(--accent-soft)] bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--surface-elevated)] p-6 sm:p-9">
      <p className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--accent)]"><Gamepad2 aria-hidden="true" className="h-4 w-4" />{isArabic ? 'روابط مباشرة من Steam' : 'Direct Steam storefront links'}</p>
      <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">{isArabic ? 'ألعاب PC الرسمية' : 'Official PC Games'}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--text-secondary)]">{isArabic ? 'كتالوج ألعاب PC بروابط مباشرة إلى صفحات Steam الرسمية، دون مشغلات مضمّنة.' : 'Browse PC titles with direct links to official Steam listings—no embedded game players.'}</p>
      <p className="mt-3 text-xs font-semibold text-[var(--accent)]">{loading ? '—' : isArabic ? `${games.length.toLocaleString('ar')} لعبة موثقة` : `${games.length.toLocaleString()} catalog entries`}</p>
    </header>
    <section className="mb-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3"><Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isArabic ? 'ابحث عن لعبة أو مطور...' : 'Search games or developers...'} className="min-w-0 w-full bg-transparent text-base outline-none sm:text-sm" /></label>
      <ResponsiveFilters id="pc-games-filters" isArabic={isArabic} activeCount={countActiveFilters([genre, pricing, platform, sort !== 'featured'])} className="mt-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-secondary)]">{isArabic ? 'النوع' : 'Genre'}<select value={genre} onChange={(event) => setGenre(event.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 text-sm text-[var(--text-primary)]"><option value="all">{isArabic ? 'كل الأنواع' : 'All genres'}</option>{genres.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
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
          <Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="block"><div className="aspect-video overflow-hidden bg-[var(--surface-container-high)]"><GameCoverImage src={game.coverUrl} title={game.titleEn} alt={game.titleEn} loading="lazy" imageWidth={640} className="h-full w-full object-cover" /></div><div className="p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 dir={isArabic ? 'auto' : 'ltr'} className="line-clamp-2 break-words font-display text-base font-bold">{isArabic ? game.titleAr : game.titleEn}</h2><p className="mt-1 line-clamp-2 break-words text-xs text-[var(--text-secondary)]">{game.genre} · {game.developer || game.publisher || 'Steam'}</p></div>{typeof game.rating === 'number' && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-amber-500"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" />{game.rating.toFixed(1)}</span>}</div><p className="mt-2 line-clamp-2 min-h-10 text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? game.summaryAr : game.summaryEn}</p></div></Link>
          <div className="grid gap-2 border-t border-[var(--border-hairline)] p-3 sm:flex sm:items-center sm:justify-between"><Link to={`/pc-game/${encodeURIComponent(game.slug)}`} className="inline-flex min-h-11 items-center justify-center text-xs font-bold text-[var(--accent)]">{isArabic ? 'التفاصيل' : 'Details'}</Link>{game.storeLinks[0] && <a href={game.storeLinks[0].url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)]">Steam<ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /></a>}</div>
        </article>)}</div> : <p className="rounded-2xl border border-[var(--border-hairline)] p-8 text-center text-sm text-[var(--text-secondary)]">{isArabic ? 'لا توجد ألعاب مطابقة.' : 'No games match these filters.'}</p>}
    {!loading && !failed && pageCount > 1 && <ResponsivePagination page={currentPage} pageCount={pageCount} isArabic={isArabic} label={isArabic ? 'صفحات ألعاب PC' : 'PC game pages'} onPageChange={setPage} />}
  </main>;
};