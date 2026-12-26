import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Code2, ExternalLink, Gamepad2, Globe2, Monitor, Search, Smartphone, UserRound } from 'lucide-react';
import type { DeveloperPublishedGame, GameSubmissionPlatform } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { listDeveloperPublishedGames } from '../services/gameSubmissionService';
import { parseSafeSubmissionUrl } from '../utils/gameSubmission';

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
    if (genre !== 'all' && game.genre.toLowerCase() !== genre.toLowerCase()) return false;
    if (!normalized) return true;
    return [game.title, game.developer_name, game.genre, game.description, ...game.tags]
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
  const [query, setQuery] = useState('');
  const platform = parsePlatform(params.get('platform'));
  const genre = params.get('genre') ?? 'all';

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const refresh = () => {
      const version = ++requestVersion;
      void listDeveloperPublishedGames()
        .then((items) => {
          if (active && version === requestVersion) {
            setGames(items);
            setLoadError(false);
          }
        })
        .catch(() => { if (active && version === requestVersion) setLoadError(true); })
        .finally(() => { if (active && version === requestVersion) setLoading(false); });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  const filtered = useMemo(() => filterDeveloperGames(games, platform, query, genre), [games, platform, query, genre]);
  const counts = useMemo(() => ({
    all: games.length,
    web: games.filter((game) => game.platform === 'web').length,
    mobile: games.filter((game) => game.platform === 'mobile').length,
    pc: games.filter((game) => game.platform === 'pc').length,
  }), [games]);
  const genres = useMemo(() => [...new Set(games.map((game) => game.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b, lang)), [games, lang]);

  const setPlatform = (next: PlatformFilter) => {
    const updated = new URLSearchParams(params);
    if (next === 'all') updated.delete('platform'); else updated.set('platform', next);
    setParams(updated, { replace: true });
  };
  const setGenre = (next: string) => {
    const updated = new URLSearchParams(params);
    if (next === 'all') updated.delete('genre'); else updated.set('genre', next);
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
        <select value={genre} onChange={(event) => setGenre(event.target.value)} aria-label={text('تصفية التصنيف', 'Filter genre')} className="min-h-12 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-base sm:text-sm"><option value="all">{text('كل التصنيفات', 'All genres')}</option>{genres.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </div>
    </section>

    {loading ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]" />)}</div>
      : loadError ? <section role="status" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 text-center"><p className="font-semibold">{text('تعذر تحميل ألعاب المطورين حالياً.', 'Developer games could not be loaded right now.')}</p><p className="mt-2 text-sm text-[var(--text-secondary)]">{text('تحقق من تهيئة قاعدة البيانات ثم أعد المحاولة.', 'Check the database setup and try again.')}</p></section>
        : filtered.length === 0 ? <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center"><Gamepad2 className="mx-auto h-9 w-9 text-[var(--accent)]" /><h2 className="mt-3 font-display text-xl font-bold">{text(`كن أول مطوري ألعاب ${platform === 'all' ? '' : platform === 'web' ? 'الويب' : platform === 'mobile' ? 'الهاتف' : 'PC'}`, `Be the first ${platform === 'all' ? '' : `${platform} `}game developer here`)}</h2><p className="mt-2 text-sm text-[var(--text-secondary)]">{text('أرسل لعبتك الرسمية لتظهر بعد مراجعتها.', 'Submit your game for review and listing.')}</p><Link to={`/submit-game${platform === 'all' ? '' : `?platform=${platform}`}`} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-4 font-bold text-[var(--on-accent)]">{text('أضف لعبتك', 'Submit a game')}</Link></section>
          : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((game) => <DeveloperGameCard key={game.id} game={game} isArabic={arabic} text={text} />)}</div>}
  </main>;
};

function DeveloperGameCard({ game, isArabic, text }: { game: DeveloperPublishedGame; isArabic: boolean; text: (ar: string, en: string) => string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [titleAr, summaryAr] = [game.platform_meta.title_ar, game.platform_meta.summary_ar];
  const title = isArabic && typeof titleAr === 'string' ? titleAr : game.title;
  const description = isArabic && typeof summaryAr === 'string' ? summaryAr : game.description;
  const platformName = text(...PLATFORM_LABELS[game.platform]);
  const publishedRoute = game.published_route;
  const validGameUrl = parseSafeSubmissionUrl(game.game_url)?.href;
  const coverUrl = parseSafeSubmissionUrl(game.cover_image_url);
  if (coverUrl) {
    if (game.updated_at) coverUrl.searchParams.set('pfh', game.updated_at);
  }
  const validCover = coverUrl?.href;
  return <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:border-violet-500/40">
    <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">{validCover && !imageFailed ? <img src={validCover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-violet-300"><Gamepad2 className="h-10 w-10" /></div>}</div>
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]">{platformName}</span><span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{game.genre}</span>{typeof game.platform_meta.store === 'string' && <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{game.platform_meta.store}</span>}</div>
      <h2 dir="auto" className="font-display text-lg font-bold">{title}</h2>
      <p dir="auto" className="line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-[var(--text-secondary)]">{description}</p>
      <div className="flex min-w-0 items-center gap-2 text-xs"><UserRound className="h-4 w-4 shrink-0 text-[var(--accent)]" />{game.profile_username ? <Link to={`/u/${encodeURIComponent(game.profile_username)}`} className="truncate font-semibold text-[var(--accent)] hover:underline"><bdi dir="auto">{game.profile_display_name}</bdi></Link> : <bdi dir="auto" className="truncate font-semibold">{game.developer_name}</bdi>}</div>
      {publishedRoute ? <Link to={publishedRoute} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('تفاصيل اللعبة', 'Game details')}</Link> : validGameUrl && <a href={validGameUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('الموقع الرسمي', 'Official site')}<ExternalLink className="h-4 w-4" /></a>}
    </div>
  </article>;
}