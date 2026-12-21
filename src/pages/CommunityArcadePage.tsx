import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Sparkles, Trophy, Users } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { CommunityGameCard } from '../components/GameCard';
import { SkeletonCard } from '../components/SkeletonCard';
import { useLanguage } from '../contexts/LanguageContext';
import { dataProvider } from '../services/dataProvider';
import type { CommunityGame } from '../types';
import { BLUEPRINT_GENRES } from '../utils/promptBuilder';
import { isLocalTwoPlayerGame } from '../utils/localMultiplayer';
import { ResponsiveFilters, countActiveFilters } from '../components/ResponsiveFilters';
import { ResponsivePagination } from '../components/ResponsivePagination';

export const CommunityArcadePage: React.FC = () => {
  const { t, lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [games, setGames] = useState<CommunityGame[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('ALL');
  const [gameLang, setGameLang] = useState<'ALL' | 'en' | 'ar'>('ALL');
  const [sortBy, setSortBy] = useState<'trending' | 'likes' | 'newest'>('trending');
  const [localTwoPlayerOnly, setLocalTwoPlayerOnly] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 24;

  useEffect(() => {
    let active = true;
    setLoading(true);
    dataProvider
      .listCommunityGames()
      .then((list) => {
        if (active) setGames(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games
      .filter((g) => {
        if (localTwoPlayerOnly && !isLocalTwoPlayerGame(g)) return false;
        if (genre !== 'ALL' && g.genre !== genre) return false;
        if (gameLang !== 'ALL' && g.game_language !== gameLang) return false;
        if (q) {
          const hay = `${g.title} ${g.description} ${g.genre} ${g.tags.join(' ')} ${g.creator?.username ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'trending') return b.plays_count - a.plays_count;
        if (sortBy === 'likes') return b.likes_count - a.likes_count;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [games, search, genre, gameLang, sortBy, localTwoPlayerOnly]);
  useEffect(() => { setPage(1); }, [search, genre, gameLang, sortBy, localTwoPlayerOnly]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visibleGames = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 pt-8 pb-16 md:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-[var(--accent)]">
            <Trophy className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wider">{t.nav.community}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {t.community.title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{t.community.subtitle}</p>
        </div>

        <Link
          to={localTwoPlayerOnly ? '/studio?playerMode=local_2p' : '/create'}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Sparkles className="h-4 w-4" />
          <span>{localTwoPlayerOnly ? t.community.createTwoPlayer : t.nav.create}</span>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.community.searchPlaceholder}
            className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2 pe-4 ps-10 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] transition-colors focus:border-[var(--accent)] focus:outline-none sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={localTwoPlayerOnly}
            onClick={() => setLocalTwoPlayerOnly((current) => !current)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${localTwoPlayerOnly ? 'border-violet-500 bg-[var(--accent-soft)] text-violet-800 dark:text-violet-200' : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-violet-500/50'}`}
          ><Users className="h-3.5 w-3.5" />{t.community.localTwoPlayer}</button>
          <ResponsiveFilters id="community-secondary-filters" isArabic={isArabic} activeCount={countActiveFilters([genre, gameLang, sortBy !== 'trending'])} className="w-full md:w-auto">
          <div className="flex flex-wrap items-center gap-2">
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="ALL">{t.community.allGenres}</option>
            {BLUEPRINT_GENRES.map((g) => (
              <option key={g} value={g}>
                {t.genres[g] ?? g}
              </option>
            ))}
          </select>

          <select
            value={gameLang}
            onChange={(e) => setGameLang(e.target.value as 'ALL' | 'en' | 'ar')}
            className="min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="ALL">{t.community.allLanguages}</option>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'trending' | 'likes' | 'newest')}
            className="min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="trending">{t.community.sortTrending}</option>
            <option value="likes">{t.community.sortLikes}</option>
            <option value="newest">{t.community.sortNewest}</option>
          </select>
          </div>
          </ResponsiveFilters>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t.community.emptyTitle}
          subtitle={t.community.emptySubtitle}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {localTwoPlayerOnly && <Link to="/studio?playerMode=local_2p" className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]">{t.community.createTwoPlayer}</Link>}
              <Link to="/create" className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]">{t.nav.create}</Link>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {visibleGames.map((game) => (
            <CommunityGameCard key={game.id} game={game} />
          ))}
        </div>
      )}
      {!loading && pageCount > 1 && <ResponsivePagination page={page} pageCount={pageCount} isArabic={isArabic} label={t.nav.community} onPageChange={setPage} />}
    </main>
  );
};
