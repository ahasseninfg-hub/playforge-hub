import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, Gamepad2, Search, Send, UserRound } from 'lucide-react';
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
    listDeveloperPublishedGames()
      .then((items) => { if (active) setGames(items); })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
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
    <header className="relative overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 sm:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute -end-10 -top-20 h-60 w-60 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">{text('مساحة المطورين', 'Developer Showcase')}</p><h1 className="mt-2 font-display text-3xl font-extrabold">{text('ألعاب المطورين', 'Developer Games')}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">{text('اكتشف ألعاباً وروابط رسمية أرسلها مطوروها واعتمدها فريق PlayForge.', 'Discover developer-submitted games and direct official links reviewed by PlayForge.')}</p></div>
        <Link to="/submit-game" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]"><Send className="h-4 w-4" />{text('أضف لعبتك الآن', 'Submit Your Game')}</Link>
      </div>
      <div className="relative mt-6 grid grid-cols-3 gap-2 sm:max-w-xl sm:gap-3">{(['web', 'mobile', 'pc'] as const).map((key) => <div key={key} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3"><p className="text-xs text-[var(--text-secondary)]">{text(...PLATFORM_LABELS[key])}</p><p className="mt-1 font-display text-xl font-extrabold text-[var(--accent)]">{counts[key]}</p></div>)}</div>
    </header>

    <section className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={text('تصفية المنصة', 'Platform filters')}>
        {(['all', 'web', 'mobile', 'pc'] as const).map((key) => <button key={key} type="button" role="tab" aria-selected={platform === key} onClick={() => setPlatform(key)} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-bold ${platform === key ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}><span>{text(...PLATFORM_LABELS[key])}</span><span className="font-mono text-xs">{counts[key]}</span></button>)}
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
  const validCover = parseSafeSubmissionUrl(game.cover_image_url)?.href;
  return <article className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:border-violet-500/40">
    <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">{validCover && !imageFailed ? <img src={validCover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-violet-300"><Gamepad2 className="h-10 w-10" /></div>}</div>
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]">{platformName}</span><span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{game.genre}</span>{typeof game.platform_meta.store === 'string' && <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">{game.platform_meta.store}</span>}</div>
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <p className="line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-[var(--text-secondary)]">{description}</p>
      <div className="flex min-w-0 items-center gap-2 text-xs"><UserRound className="h-4 w-4 shrink-0 text-[var(--accent)]" />{game.profile_username ? <Link to={`/u/${encodeURIComponent(game.profile_username)}`} className="truncate font-semibold text-[var(--accent)] hover:underline">{game.profile_display_name}</Link> : <span className="truncate font-semibold">{game.developer_name}</span>}</div>
      {publishedRoute ? <Link to={publishedRoute} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('تفاصيل اللعبة', 'Game details')}</Link> : validGameUrl && <a href={validGameUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]">{text('الموقع الرسمي', 'Official site')}<ExternalLink className="h-4 w-4" /></a>}
    </div>
  </article>;
}