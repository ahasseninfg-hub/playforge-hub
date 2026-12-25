import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Bot,
  Check,
  Clock,
  Cloud,
  Code2,
  Copy,
  ExternalLink,
  Gift,
  GraduationCap,
  Newspaper,
  Palette,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Send,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  getAiRadarData,
  type AiNewsCategory,
  type AiOfferCategory,
  type AiRadarData,
  type AiRadarTab,
  type StudentPerkCategory,
} from '../services/aiRadarService';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';

const CHECKLIST_KEY = 'playforge_ai_radar_student_checklist';
const NEWS_CATEGORIES: Array<AiNewsCategory | 'all'> = ['all', 'models', 'gamedev_ai', 'dev_tools', 'open_source'];
const OFFER_CATEGORIES: Array<AiOfferCategory | 'all'> = ['all', 'coding', 'models_api', 'art_audio', 'hosting'];
const STUDENT_CATEGORIES: Array<StudentPerkCategory | 'all'> = ['all', 'ai_coding', 'domains_cloud', 'gamedev_design'];

function safeExternalUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function readChecklist(): boolean[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(CHECKLIST_KEY) ?? '[]');
    return Array.from({ length: 4 }, (_, index) => Array.isArray(stored) && stored[index] === true);
  } catch {
    return [false, false, false, false];
  }
}

function relativeTime(value: string | null, lang: 'ar' | 'en'): string {
  if (!value) return lang === 'ar' ? 'مصادر رسمية مختارة' : 'Curated official sources';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return lang === 'ar' ? 'مصادر رسمية مختارة' : 'Curated official sources';
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365], ['month', 60 * 60 * 24 * 30], ['day', 60 * 60 * 24],
    ['hour', 60 * 60], ['minute', 60],
  ];
  const formatter = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : 'en', { numeric: 'auto' });
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return formatter.format(seconds, 'second');
}

function readDate(value: string, lang: 'ar' | 'en'): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const LoadingCards: React.FC = () => (
  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading AI Radar" aria-busy="true">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
        <div className="pf-skeleton h-4 w-1/3 rounded-full" />
        <div className="pf-skeleton h-5 w-4/5 rounded" />
        <div className="pf-skeleton h-12 rounded" />
        <div className="pf-skeleton h-4 w-1/2 rounded" />
      </div>
    ))}
  </div>
);

export const AiRadarPage: React.FC = () => {
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab: AiRadarTab = requestedTab === 'offers' || requestedTab === 'student-pack' ? requestedTab : 'news';
  const [data, setData] = useState<AiRadarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [newsCategory, setNewsCategory] = useState<AiNewsCategory | 'all'>('all');
  const [offerCategory, setOfferCategory] = useState<AiOfferCategory | 'all'>('all');
  const [studentCategory, setStudentCategory] = useState<StudentPerkCategory | 'all'>('all');
  const [checklist, setChecklist] = useState<boolean[]>(readChecklist);

  const txt = (ar: string, en: string) => isArabic ? ar : en;

  useEffect(() => {
    if (requestedTab && !['news', 'offers', 'student-pack'].includes(requestedTab)) {
      setSearchParams({ tab: 'news' }, { replace: true });
    }
  }, [requestedTab, setSearchParams]);

  const load = async (refresh = false) => {
    setLoading(true);
    setFailed(false);
    try {
      setData(await getAiRadarData(refresh));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    try { localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist)); } catch { /* Storage may be disabled. */ }
  }, [checklist]);

  const filteredNews = useMemo(() => (data?.news ?? []).filter((item) => {
    const matchesCategory = newsCategory === 'all' || item.category === newsCategory;
    const normalizedQuery = query.trim().toLowerCase();
    const matchesQuery = !normalizedQuery || `${item.title} ${item.summary} ${item.source}`.toLowerCase().includes(normalizedQuery);
    return matchesCategory && matchesQuery;
  }), [data, newsCategory, query]);

  const filteredOffers = useMemo(() => (data?.offers ?? []).filter((item) => offerCategory === 'all' || item.category === offerCategory), [data, offerCategory]);
  const filteredPerks = useMemo(() => (data?.studentPack.perks ?? []).filter((item) => studentCategory === 'all' || item.category === studentCategory), [data, studentCategory]);

  const setTab = (tab: AiRadarTab) => {
    setSearchParams({ tab }, { replace: false });
    setQuery('');
  };

  const categoryLabel = (category: string) => {
    const labels: Record<string, [string, string]> = {
      all: ['الكل', 'All'],
      models: ['النماذج والأبحاث', 'Models & Research'],
      gamedev_ai: ['الذكاء الاصطناعي للألعاب', 'AI for Game Dev'],
      dev_tools: ['أدوات المطورين', 'Developer Tools'],
      open_source: ['مفتوح المصدر', 'Open Source'],
      coding: ['البرمجة', 'Coding'],
      models_api: ['نماذج API', 'Model APIs'],
      art_audio: ['أصول وصوتيات', 'Art & Audio'],
      hosting: ['استضافة', 'Hosting'],
      ai_coding: ['برمجة وذكاء اصطناعي', 'AI & Coding'],
      domains_cloud: ['نطاقات وسحابة', 'Domains & Cloud'],
      gamedev_design: ['تطوير ألعاب وتصميم', 'Game Dev & Design'],
    };
    const label = labels[category] ?? [category, category];
    return isArabic ? label[0] : label[1];
  };

  const shareNews = async (item: AiRadarData['news'][number]) => {
    const url = safeExternalUrl(item.url);
    if (!url) return;
    const shareText = `${item.title} — ${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: item.summary, url });
      } else {
        await navigator.clipboard.writeText(shareText);
        showToast(txt('تم نسخ رابط الخبر.', 'News link copied.'), 'success');
      }
    } catch {
      showToast(txt('تعذرت مشاركة الرابط.', 'Could not share this link.'), 'error');
    }
  };

  const tabConfig: Array<{ id: AiRadarTab; label: string; icon: React.ReactNode; count: number }> = [
    { id: 'news', label: txt('أخبار الذكاء الاصطناعي', 'Live AI News'), icon: <Newspaper className="h-4 w-4" />, count: data?.news.length ?? 0 },
    { id: 'offers', label: txt('عروض وأدوات مجانية', 'Free AI Offers'), icon: <Gift className="h-4 w-4" />, count: data?.offers.length ?? 0 },
    { id: 'student-pack', label: txt('باقة GitHub للطلاب', 'GitHub Student Pack'), icon: <GraduationCap className="h-4 w-4" />, count: data?.studentPack.perks.length ?? 0 },
  ];

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="relative isolate mx-auto min-h-[70vh] w-full max-w-7xl overflow-hidden px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-32 start-1/4 h-72 w-72 rounded-full bg-[var(--accent)] opacity-[0.08] blur-[110px]" />
        <div className="absolute end-0 top-56 h-64 w-64 rounded-full bg-indigo-500 opacity-[0.06] blur-[100px]" />
      </div>

      <header className="relative isolate mb-7 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)] via-[var(--surface-container)] to-[var(--bg-canvas)] p-5 shadow-xl shadow-black/20 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:radial-gradient(circle_at_1px_1px,rgba(196,181,253,0.8)_1px,transparent_0)] [background-size:18px_18px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-20 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -end-12 -bottom-28 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-violet-300/40 to-transparent" />
        <div className="relative flex min-w-0 flex-col justify-between gap-7 lg:flex-row lg:items-center lg:gap-8">
          <div className="min-w-0 max-w-3xl flex-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-violet-200">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-violet-300" />
              {txt('رادار الذكاء الاصطناعي والمطوّرين', 'AI & Dev Radar')}
            </span>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              {txt('أدوات وأفكار جديدة لصنّاع الألعاب', 'Fresh tools and ideas for game creators')}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">
              {txt('تابع أخبار الذكاء الاصطناعي، واكتشف موارد مجانية، وطوّر مهاراتك كمطوّر ألعاب.', 'Follow AI news, find free creator resources, and level up your game development skills.')}
            </p>
            <div className="mt-5 flex min-w-0 flex-wrap items-center gap-3">
              <Link to="/developer-games" className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-950/30 transition duration-200 hover:-translate-y-0.5 hover:shadow-violet-500/20">
                <Sparkles aria-hidden="true" className="h-4 w-4" /><span>{txt('اكتشف ألعاب المطورين', 'Explore Developer Games')}</span>
                <ArrowUpRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
              </Link>
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs tabular-nums text-[var(--text-tertiary)]">
                <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                <span>{data ? txt(`آخر تحديث ${readDate(data.fetchedAt, lang)}`, `Updated ${readDate(data.fetchedAt, lang)}`) : txt('مصادر رسمية دون مفاتيح API', 'Official feeds · no API keys')}</span>
              </span>
            </div>
          </div>
          <div aria-hidden="true" className="relative flex h-36 w-36 shrink-0 self-center items-center justify-center lg:h-40 lg:w-40 lg:self-auto">
            <div className="absolute inset-0 rounded-full bg-violet-500/20 blur-2xl animate-[pulse_7s_ease-in-out_infinite] motion-reduce:animate-none" />
            <span className="absolute inset-0 rounded-full border border-violet-300/15" />
            <span className="absolute inset-3 rounded-full border border-violet-300/10" />
            <span className="absolute inset-7 rounded-full border border-dashed border-violet-200/10" />
            <Sparkles className="absolute end-5 top-4 h-4 w-4 text-violet-200/60" />
            <Sparkles className="absolute bottom-5 start-4 h-3 w-3 text-indigo-200/50" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-violet-300/20 bg-gradient-to-br from-violet-400/20 to-indigo-500/10 text-violet-100 shadow-[0_0_40px_rgba(139,92,246,0.16)] backdrop-blur-md lg:h-24 lg:w-24">
              <Bot className="h-11 w-11" strokeWidth={1.4} />
            </div>
          </div>
        </div>
      </header>

      <div role="tablist" aria-label={txt('أقسام الرادار', 'Radar sections')} className="scrollbar-none mb-6 flex snap-x gap-2 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2">
        {tabConfig.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setTab(tab.id)}
            className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition sm:flex-1 ${activeTab === tab.id ? 'border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}>
            {tab.icon}<span>{tab.label}</span><span className="rounded-full bg-[var(--surface-container-high)] px-2 py-0.5 text-[10px] tabular-nums">{tab.count}</span>
          </button>
        ))}
      </div>

      {failed && !data ? (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-6 py-12 text-center">
          <Bot className="mx-auto h-9 w-9 text-[var(--accent)]" />
          <h2 className="mt-3 font-display text-lg font-bold">{txt('تعذر تحميل الرادار', 'Radar could not be loaded')}</h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{txt('تحقق من اتصالك وحاول مجدداً.', 'Check your connection and try again.')}</p>
          <button type="button" onClick={() => void load(true)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]"><RefreshCw className="h-4 w-4" />{txt('إعادة المحاولة', 'Retry')}</button>
        </section>
      ) : loading && !data ? <LoadingCards /> : (
        <>
          {activeTab === 'news' && (
            <section role="tabpanel" aria-label={txt('أخبار الذكاء الاصطناعي', 'Live AI News')}>
              <div className="mb-5 flex flex-col gap-3">
                <label className="relative block max-w-xl">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={txt('ابحث في الأخبار والمصادر...', 'Search news and sources...')} className="min-h-11 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] py-3 ps-10 pe-4 text-base text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] sm:text-sm" />
                </label>
                <ResponsiveFilters id="ai-radar-news-filters" isArabic={isArabic} activeCount={countActiveFilters([newsCategory !== 'all'])}>
                <div className="scrollbar-none flex snap-x gap-2 overflow-x-auto pb-1" aria-label={txt('تصفية الأخبار حسب التصنيف', 'Filter news by category')}>
                  {NEWS_CATEGORIES.map((category) => <button key={category} type="button" onClick={() => setNewsCategory(category)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full border px-3 py-1.5 text-xs font-semibold transition ${newsCategory === category ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>{categoryLabel(category)}</button>)}
                </div>
                </ResponsiveFilters>
              </div>
              {data?.sourceMode === 'fallback' && <p className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-5 text-[var(--text-secondary)]">{txt('تعذّر الوصول إلى الخلاصات مؤقتاً؛ تعرض هذه القائمة روابط غرف الأخبار الرسمية.', 'Live feeds are temporarily unavailable; showing official newsroom links instead.')}</p>}
              {filteredNews.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredNews.map((item) => {
                  const href = safeExternalUrl(item.url);
                  const title = isArabic ? item.title_ar || item.title : item.title;
                  const summary = isArabic ? item.summary_ar || item.summary : item.summary;
                  return <article key={item.id} className="flex min-h-[220px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:-translate-y-0.5 hover:border-[var(--accent)]">
                    {item.coverUrl && <img src={item.coverUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="aspect-video w-full object-cover" />}
                    <div className="flex min-h-0 flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5"><span className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{categoryLabel(item.category)}</span>{item.isEditorial && <span className="rounded-full border border-[var(--border-hairline)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">{txt('خبر محرّر', 'Editorial')}{item.isPinned ? ` · ${txt('مثبّت', 'Pinned')}` : ''}</span>}</div>
                      <span className="text-[11px] text-[var(--text-tertiary)]">{relativeTime(item.publishedAt, lang)}</span>
                    </div>
                    <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">{item.source}</p>
                    <h2 dir={isArabic && !item.isEditorial ? 'ltr' : undefined} className="mt-1 break-words text-start font-display text-base font-bold leading-6 text-[var(--text-primary)]">{title}</h2>
                    <p dir={isArabic && !item.isEditorial ? 'ltr' : undefined} className="mt-2 line-clamp-3 break-words text-start text-xs leading-5 text-[var(--text-secondary)]">{summary || title}</p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:text-[var(--accent-hover)]">{txt('اقرأ المصدر', 'Read Source')}<ExternalLink className="h-3.5 w-3.5" /></a> : <span />}
                      <button type="button" onClick={() => void shareNews(item)} aria-label={txt('مشاركة الخبر', 'Share news')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"><Share2 className="h-4 w-4" /></button>
                    </div>
                    </div>
                  </article>;
                })}
              </div> : <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center text-sm text-[var(--text-secondary)]">{txt('لا توجد أخبار تطابق البحث أو التصنيف.', 'No news matches this search or category.')}</p>}
            </section>
          )}

          {activeTab === 'offers' && (
            <section role="tabpanel" aria-label={txt('عروض الذكاء الاصطناعي', 'AI offers')}>
              <ResponsiveFilters id="ai-radar-offer-filters" isArabic={isArabic} activeCount={countActiveFilters([offerCategory !== 'all'])} className="mb-5">
                <div className="scrollbar-none flex snap-x gap-2 overflow-x-auto pb-1">
                  {OFFER_CATEGORIES.map((category) => <button key={category} type="button" onClick={() => setOfferCategory(category)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full border px-3 py-1.5 text-xs font-semibold transition ${offerCategory === category ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>{categoryLabel(category)}</button>)}
                </div>
              </ResponsiveFilters>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredOffers.map((offer) => {
                  const href = safeExternalUrl(offer.url);
                  const Icon = offer.category === 'coding' ? Code2 : offer.category === 'models_api' ? Bot : offer.category === 'art_audio' ? Palette : Cloud;
                  return <article key={offer.id} className="flex min-h-[230px] flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent)]">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Icon className="h-5 w-5" /></span>
                      <span className="rounded-full border border-amber-500/20 bg-amber-500/5 px-2.5 py-1 text-[10px] font-bold text-amber-600 dark:text-amber-300">{isArabic ? offer.perk_badge_ar : offer.perk_badge_en}</span>
                    </div>
                    <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">{offer.provider} · {categoryLabel(offer.category)}</p>
                    <h2 className="mt-1 font-display text-base font-bold text-[var(--text-primary)]">{isArabic ? offer.title_ar : offer.title_en}</h2>
                    <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? offer.summary_ar : offer.summary_en}</p>
                    <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                      <span className="text-[10px] font-semibold text-[var(--text-tertiary)]">{offer.free_forever ? txt('خطة مجانية · قد تُطبق حدود', 'Free tier · limits may apply') : txt('عرض محدود', 'Limited offer')}</span>
                      {href && <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--accent)]">{txt('الموقع الرسمي', 'Official site')}<ExternalLink className="h-3.5 w-3.5" /></a>}
                    </div>
                    {(offer.promo_code || offer.expires_at) && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3">{offer.promo_code && <button type="button" onClick={() => { void navigator.clipboard.writeText(offer.promo_code ?? '').then(() => showToast(txt('تم نسخ الرمز الترويجي.', 'Promo code copied.'), 'success')).catch(() => showToast(txt('تعذر نسخ الرمز.', 'Could not copy the code.'), 'error')); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent)]"><Copy className="h-3.5 w-3.5" />{txt('نسخ الرمز', 'Copy code')} · {offer.promo_code}</button>}{offer.expires_at && <span className="text-[10px] text-[var(--text-tertiary)]">{txt('ينتهي', 'Expires')} {new Date(offer.expires_at).toLocaleDateString(isArabic ? 'ar' : 'en')}</span>}</div>}
                  </article>;
                })}
              </div>
              <p className="mt-5 text-xs leading-5 text-[var(--text-tertiary)]">{txt('تتغير الخطط والحصص وشروط الأهلية؛ تحقق دائماً من التفاصيل على الموقع الرسمي قبل الاعتماد عليها.', 'Plans, quotas, and eligibility can change; confirm current terms on each official site before relying on an offer.')}</p>
            </section>
          )}

          {activeTab === 'student-pack' && data && (
            <section role="tabpanel" aria-label={txt('باقة GitHub للطلاب', 'GitHub Student Pack')} className="space-y-7">
              <div className="rounded-2xl border border-[var(--accent-soft)] bg-[var(--surface-container)] p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent)]">{txt('ابدأ من المصدر الرسمي', 'Start with the official program')}</p>
                    <h2 className="mt-2 font-display text-xl font-bold">{txt('دليل تفعيل باقة GitHub Student Developer Pack', 'GitHub Student Developer Pack activation guide')}</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">{txt('تحقق من أهليتك ومزايا كل شريك مباشرةً؛ تختلف العروض حسب البلد والمرحلة الدراسية وقد تتغير.', 'Verify eligibility and each partner’s current benefits directly; offers vary by country and study level and may change.')}</p>
                  </div>
                  {safeExternalUrl(data.studentPack.url) && <a href={safeExternalUrl(data.studentPack.url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"><GraduationCap className="h-4 w-4" />{txt('افتح GitHub Education', 'Open GitHub Education')}<ExternalLink className="h-4 w-4" /></a>}
                </div>
                <ol className="mt-6 grid gap-3 sm:grid-cols-2">
                  {data.studentPack.activationGuide.map((step, index) => (
                    <li key={step.title_en} className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-4">
                      <button type="button" onClick={() => setChecklist((current) => current.map((checked, stepIndex) => stepIndex === index ? !checked : checked))} aria-pressed={checklist[index]} aria-label={txt(`تحديد الخطوة ${index + 1}`, `Mark step ${index + 1}`)} className={`flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition ${checklist[index] ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]' : 'border-[var(--border-strong)] text-[var(--text-tertiary)]'}`}>{checklist[index] ? <Check className="h-3.5 w-3.5" /> : index + 1}</button>
                      <div><h3 className={`text-sm font-bold ${checklist[index] ? 'text-[var(--text-tertiary)] line-through' : 'text-[var(--text-primary)]'}`}>{isArabic ? step.title_ar : step.title_en}</h3><p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? step.description_ar : step.description_en}</p></div>
                    </li>
                  ))}
                </ol>
              </div>

              <ResponsiveFilters id="ai-radar-student-filters" isArabic={isArabic} activeCount={countActiveFilters([studentCategory !== 'all'])}>
                <div className="scrollbar-none flex snap-x gap-2 overflow-x-auto pb-1" aria-label={txt('تصفية مزايا الطلاب', 'Filter student perks')}>
                  {STUDENT_CATEGORIES.map((category) => <button key={category} type="button" onClick={() => setStudentCategory(category)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full border px-3 py-1.5 text-xs font-semibold transition ${studentCategory === category ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>{categoryLabel(category)}</button>)}
                </div>
              </ResponsiveFilters>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredPerks.map((perk) => {
                  const href = safeExternalUrl(perk.url);
                  const Icon = perk.category === 'ai_coding' ? Wrench : perk.category === 'domains_cloud' ? Cloud : Palette;
                  return <article key={perk.id} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 transition hover:border-[var(--accent)]">
                    <div className="flex items-center justify-between gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Icon className="h-4 w-4" /></span><span className="text-[10px] font-semibold text-[var(--text-tertiary)]">{categoryLabel(perk.category)}</span></div>
                    <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">{perk.provider}</p>
                    <h3 className="mt-1 font-display text-base font-bold">{isArabic ? perk.title_ar : perk.title_en}</h3>
                    <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">{isArabic ? perk.summary_ar : perk.summary_en}</p>
                    {(perk.promo_code || perk.expires_at) && <div className="mt-3 flex flex-wrap items-center gap-2">{perk.promo_code && <button type="button" onClick={() => { void navigator.clipboard.writeText(perk.promo_code ?? '').then(() => showToast(txt('تم نسخ الرمز الترويجي.', 'Promo code copied.'), 'success')).catch(() => showToast(txt('تعذر نسخ الرمز.', 'Could not copy the code.'), 'error')); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent)]"><Copy className="h-3.5 w-3.5" />{txt('نسخ الرمز', 'Copy code')} · {perk.promo_code}</button>}{perk.expires_at && <span className="text-[10px] text-[var(--text-tertiary)]">{txt('ينتهي', 'Expires')} {new Date(perk.expires_at).toLocaleDateString(isArabic ? 'ar' : 'en')}</span>}</div>}
                    {href && <a href={href} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--accent)]">{txt('تفاصيل الشريك', 'Partner details')}<ExternalLink className="h-3.5 w-3.5" /></a>}
                  </article>;
                })}
              </div>
            </section>
          )}
        </>
      )}

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--text-tertiary)]">
        <span>{txt('مصادر الأخبار: OpenAI وHugging Face وGitHub وGoogle AI / DeepMind.', 'News feeds: OpenAI, Hugging Face, GitHub, and Google AI / DeepMind.')}</span>
        <div className="flex flex-wrap items-center gap-2"><a href="https://t.me/PlayForgeHub" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 font-semibold text-[var(--accent)]"><Send className="h-4 w-4" />{txt('قناة تيليجرام الرسمية', 'Official Telegram channel')}</a><button type="button" onClick={() => void load(true)} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 font-semibold transition hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />{txt('تحديث الرادار', 'Refresh radar')}</button></div>
      </footer>
    </main>
  );
};

export default AiRadarPage;