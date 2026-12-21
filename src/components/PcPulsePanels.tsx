import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight, Newspaper, RotateCw, Search, Star } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { filterPcDeals, getPcPulseData, type PcPulseDeal, type SteamUpdate } from '../services/pcPulseService';

const DEAL_STORES = [
  { id: '', labelEn: 'All stores', labelAr: 'كل المتاجر' },
  { id: '1', labelEn: 'Steam', labelAr: 'Steam' },
  { id: '7', labelEn: 'GOG', labelAr: 'GOG' },
  { id: '25', labelEn: 'Epic Games', labelAr: 'Epic Games' },
  { id: '11', labelEn: 'Humble', labelAr: 'Humble' },
  { id: '15', labelEn: 'Fanatical', labelAr: 'Fanatical' },
];

function pulseDate(value: string | null, lang: 'ar' | 'en'): string {
  if (!value) return lang === 'ar' ? 'التاريخ غير متاح' : 'Date unavailable';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return lang === 'ar' ? 'التاريخ غير متاح' : 'Date unavailable';
  const delta = timestamp - Date.now();
  const minutes = Math.round(delta / 60000);
  const formatter = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : 'en', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
  return formatter.format(Math.round(hours / 24), 'day');
}

function price(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

const PulseSkeleton: React.FC = () => (
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => <div key={index} className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]">
      <div className="pf-skeleton aspect-video" />
      <div className="space-y-3 p-4"><div className="pf-skeleton h-4 w-1/3 rounded-full" /><div className="pf-skeleton h-5 w-3/4 rounded" /><div className="pf-skeleton h-9 rounded-lg" /></div>
    </div>)}
  </div>
);

const LoadError: React.FC<{ title: string; retry: string; onRetry: () => void }> = ({ title, retry, onRetry }) => (
  <div role="alert" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-6 py-10 text-center">
    <AlertCircle aria-hidden="true" className="mx-auto h-8 w-8 text-amber-500" />
    <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{title}</p>
    <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
      <RotateCw aria-hidden="true" className="h-4 w-4" />{retry}
    </button>
  </div>
);

export const PcDealsPanel: React.FC = () => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [deals, setDeals] = useState<PcPulseDeal[]>([]);
  const [sourceMode, setSourceMode] = useState<'live' | 'fallback' | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [storeId, setStoreId] = useState('');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sort, setSort] = useState<'rating' | 'savings' | 'price'>('rating');

  const load = async (refresh = false) => {
    setLoading(true);
    setFailed(false);
    try {
      const data = await getPcPulseData({ mode: 'deals' }, refresh);
      setDeals(data.deals?.items ?? []);
      setSourceMode(data.deals?.sourceMode === 'fallback' ? 'fallback' : 'live');
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => {
    return filterPcDeals(deals, { query, storeId, maxPrice, sort });
  }, [deals, maxPrice, query, sort, storeId]);

  const text = isArabic
    ? { title: 'أقوى تخفيضات PC', subtitle: 'عروض ألعاب الحاسوب من CheapShark مع روابط مباشرة وآمنة.', search: 'ابحث عن لعبة...', all: 'كل الأسعار', under5: 'أقل من $5', under10: 'أقل من $10', under20: 'أقل من $20', best: 'أفضل صفقة', discount: 'أعلى خصم', cheapest: 'الأرخص', getDeal: 'احصل على العرض', openStore: 'تحقق من السعر في Steam', oldPrice: 'السعر السابق', empty: 'لا توجد عروض تطابق هذه الفلاتر.', fallback: 'تعذر تحديث الأسعار المباشرة. هذه صفحات متاجر رسمية؛ تحقق من السعر الحالي قبل الشراء.', error: 'تعذر تحميل عروض PC.', retry: 'إعادة المحاولة' }
    : { title: 'PC Game Deals', subtitle: 'CheapShark PC offers with secure outbound links to check each deal.', search: 'Search games...', all: 'Any price', under5: 'Under $5', under10: 'Under $10', under20: 'Under $20', best: 'Best Deal', discount: 'Biggest Discount', cheapest: 'Lowest Price', getDeal: 'Get Deal', openStore: 'Check current Steam price', oldPrice: 'Was', empty: 'No deals match these filters.', fallback: 'Live prices could not be refreshed. These are official store pages; check the current price before buying.', error: 'PC deals could not be loaded.', retry: 'Retry' };

  return <section aria-label={text.title}>
    <div className="mb-5 flex flex-col gap-1">
      <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{text.title}</h2>
      <p className="text-sm text-[var(--text-secondary)]">{text.subtitle}</p>
    </div>
    <div className="mb-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
      <label className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none" />
      </label>
      <select aria-label={text.all} value={maxPrice ?? ''} onChange={(event) => setMaxPrice(event.target.value ? Number(event.target.value) : null)} className="h-11 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)]">
        <option value="">{text.all}</option><option value="5">{text.under5}</option><option value="10">{text.under10}</option><option value="20">{text.under20}</option>
      </select>
      <select aria-label={text.best} value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="h-11 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)]">
        <option value="rating">{text.best}</option><option value="savings">{text.discount}</option><option value="price">{text.cheapest}</option>
      </select>
    </div>
    <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={isArabic ? 'تصفية المتجر' : 'Filter by store'}>
      {DEAL_STORES.map((store) => <button key={store.id || 'all'} type="button" aria-pressed={storeId === store.id} onClick={() => setStoreId(store.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${storeId === store.id ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>
        {isArabic ? store.labelAr : store.labelEn}
      </button>)}
    </div>
    {sourceMode === 'fallback' && <p className="mb-4 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-xs leading-5 text-amber-700 dark:text-amber-300">{text.fallback}</p>}
    {loading ? <PulseSkeleton /> : failed ? <LoadError title={text.error} retry={text.retry} onRetry={() => void load(true)} /> : filtered.length ? (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((deal, index) => <article key={deal.dealId} className="group overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-lg shadow-black/5 transition hover:-translate-y-1 hover:border-[var(--accent)]">
          <div className="relative aspect-video overflow-hidden bg-[var(--surface-container-high)]">
            <img src={deal.thumb} alt={deal.title} loading={index < 6 ? 'eager' : 'lazy'} decoding="async" fetchPriority={index < 6 ? 'high' : 'auto'} referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            {deal.savingsPercent !== null && deal.savingsPercent > 0 && <span className="absolute start-3 top-3 rounded-lg border border-[var(--accent)]/25 bg-[var(--surface-container)]/95 px-2.5 py-1 text-sm font-extrabold text-[var(--accent)] shadow">-{deal.savingsPercent}%</span>}
          </div>
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><span className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{deal.storeName}</span>
              {deal.dealRating !== null && <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{deal.dealRating.toFixed(1)}</span>}
            </div>
            <h3 className="line-clamp-2 min-h-12 text-base font-bold text-[var(--text-primary)]"><bdi dir="auto">{deal.title}</bdi></h3>
            <div className="mt-3 flex min-h-8 items-center gap-2">
              {deal.isFallback ? <span className="text-xs font-semibold text-[var(--text-secondary)]">{text.openStore}</span> : <>
                {deal.normalPrice !== null && <del className="text-xs text-[var(--text-tertiary)]">{price(deal.normalPrice)}</del>}
                <strong className="text-base font-extrabold text-[var(--accent)]">{price(deal.salePrice) ?? '—'}</strong>
              </>}
            </div>
            <a href={deal.dealUrl} target="_blank" rel="noopener noreferrer" className="btn-tactile mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
              {deal.isFallback ? text.openStore : text.getDeal}<ArrowUpRight aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
            </a>
          </div>
        </article>)}
      </div>
    ) : <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-12 text-center text-sm text-[var(--text-secondary)]">{text.empty}</p>}
  </section>;
};

const SteamUpdateCard: React.FC<{ update: SteamUpdate; lang: 'ar' | 'en'; eager?: boolean }> = ({ update, lang, eager = false }) => (
  <article className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:border-[var(--accent)]">
    <div className="aspect-[16/7] overflow-hidden bg-[var(--surface-container-high)]"><img src={update.image} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" /></div>
    <div className="p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-tertiary)]"><bdi dir="ltr" className="font-semibold text-[var(--accent)]">{update.gameTitle}</bdi><time dateTime={update.publishedAt ?? undefined}>{pulseDate(update.publishedAt, lang)}</time></div>
      <h3 className="line-clamp-2 min-h-12 text-sm font-bold leading-6 text-[var(--text-primary)]"><bdi dir="ltr">{update.title}</bdi></h3>
      {update.excerpt && <p className="mt-2 line-clamp-3 min-h-[60px] text-xs leading-5 text-[var(--text-secondary)]"><bdi dir="ltr">{update.excerpt}</bdi></p>}
      <a href={update.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:text-[var(--accent-hover)]">
        {lang === 'ar' ? 'اقرأ التحديث على Steam' : 'Read update on Steam'}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
      </a>
    </div>
  </article>
);

export const SteamUpdatesPanel: React.FC = () => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [updates, setUpdates] = useState<SteamUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [appId, setAppId] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void getPcPulseData({ mode: 'news' }, refresh > 0).then((data) => {
      if (active) setUpdates(data.news?.items ?? []);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh]);

  const games = useMemo(() => [...new Map(updates.map((update) => [update.appId, { id: update.appId, title: update.gameTitle }])).values()], [updates]);
  const filtered = useMemo(() => updates.filter((update) => {
    if (appId && update.appId !== appId) return false;
    const needle = query.trim().toLocaleLowerCase('en-US');
    return !needle || `${update.title} ${update.excerpt} ${update.gameTitle}`.toLocaleLowerCase('en-US').includes(needle);
  }), [appId, query, updates]);
  const text = isArabic
    ? { title: 'تحديثات Steam الرسمية', subtitle: 'إعلانات وتحديثات حديثة من صفحات الألعاب الرسمية على Steam.', search: 'ابحث في التحديثات...', all: 'كل الألعاب', error: 'تعذر تحميل تحديثات Steam.', retry: 'إعادة المحاولة', empty: 'لا توجد تحديثات رسمية متاحة حالياً.' }
    : { title: 'Official Steam Updates', subtitle: 'Recent announcements and updates from official Steam game feeds.', search: 'Search updates...', all: 'All games', error: 'Steam updates could not be loaded.', retry: 'Retry', empty: 'No official updates are available right now.' };

  return <section aria-label={text.title}>
    <div className="mb-5 flex flex-col gap-1"><h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{text.title}</h2><p className="text-sm text-[var(--text-secondary)]">{text.subtitle}</p></div>
    <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
      <label className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-[var(--text-secondary)] focus-within:border-[var(--accent)]"><Search aria-hidden="true" className="h-4 w-4" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} className="w-full bg-transparent text-sm text-[var(--text-primary)] focus:outline-none" /></label>
      <select aria-label={text.all} value={appId} onChange={(event) => setAppId(event.target.value)} className="h-11 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm text-[var(--text-primary)]"><option value="">{text.all}</option>{games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}</select>
    </div>
    {loading ? <PulseSkeleton /> : failed ? <LoadError title={text.error} retry={text.retry} onRetry={() => setRefresh((value) => value + 1)} /> : filtered.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((update, index) => <SteamUpdateCard key={update.id} update={update} lang={lang} eager={index < 3} />)}</div> : <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 py-12 text-center text-sm text-[var(--text-secondary)]">{text.empty}</p>}
  </section>;
};

export const SteamUpdatesWidget: React.FC<{ appId: string; gameTitle: string }> = ({ appId, gameTitle }) => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [updates, setUpdates] = useState<SteamUpdate[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '240px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !/^\d{1,12}$/.test(appId)) return;
    let active = true;
    setLoaded(false);
    setUpdates([]);
    void getPcPulseData({ mode: 'news', appId, gameTitle }).then((data) => {
      if (active) setUpdates(data.news?.items ?? []);
    }).catch(() => undefined).finally(() => {
      if (active) setLoaded(true);
    });
    return () => { active = false; };
  }, [appId, gameTitle, visible]);

  if (!/^\d{1,12}$/.test(appId) || (loaded && updates.length === 0)) return null;
  return <section ref={sectionRef} aria-label={isArabic ? 'أحدث تحديثات Steam الرسمية' : 'Latest official Steam updates'} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
    <div className="mb-4 flex items-center gap-2"><Newspaper aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" /><h2 className="font-display text-lg font-bold">{isArabic ? 'أحدث تحديثات Steam الرسمية' : 'Latest Official Steam Updates'}</h2></div>
    {!visible || !loaded ? <div className="pf-skeleton h-24 rounded-xl" aria-hidden="true" /> : <div className="space-y-3">{updates.slice(0, 3).map((update) => <div key={update.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
      <h3 className="line-clamp-2 text-sm font-semibold"><bdi dir="ltr">{update.title}</bdi></h3>
      <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">{pulseDate(update.publishedAt, lang)}</p>
      <a href={update.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--accent)]">{isArabic ? 'اقرأ على Steam' : 'Read on Steam'}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" /></a>
    </div>)}</div>}
  </section>;
};