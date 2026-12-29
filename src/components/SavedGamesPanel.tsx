import React, { useMemo, useState } from 'react';
import { Bookmark, Gamepad2, RotateCw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import type { SavedGameCatalog, SavedGameDisplay } from '../utils/savedGames';
import { GameCoverImage } from './GameCoverImage';
import { MobileGameMedia } from './MobileGameMedia';

type SavedGameFilter = 'all' | SavedGameCatalog;

interface SavedGamesPanelProps {
  games: SavedGameDisplay[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onRemove: (game: SavedGameDisplay) => void;
}

export const SavedGamesPanel: React.FC<SavedGamesPanelProps> = ({ games, loading, error, onRetry, onRemove }) => {
  const { lang, t } = useLanguage();
  const [filter, setFilter] = useState<SavedGameFilter>('all');
  const catalogs = useMemo(() => new Set(games.map((game) => game.catalog)), [games]);
  const visibleGames = filter === 'all' ? games : games.filter((game) => game.catalog === filter);
  const filters: Array<{ id: SavedGameFilter; label: string }> = [
    { id: 'all', label: t.profile.savedGameFilters.all },
    { id: 'web_arcade', label: t.profile.savedGameFilters.web },
    { id: 'pc_official', label: t.profile.savedGameFilters.pc },
    { id: 'mobile_official', label: t.profile.savedGameFilters.mobile },
  ];

  return (
    <section className="space-y-4" aria-labelledby="saved-games-heading">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <h2 id="saved-games-heading" className="inline-flex items-center gap-2 font-display text-lg font-bold">
          <Bookmark aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" />
          {t.profile.savedGamesHeading}
          <bdi dir="ltr" className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2 py-0.5 text-xs tabular-nums">{games.length}</bdi>
        </h2>
      </header>

      {!loading && !error && catalogs.size > 1 && (
        <div role="group" aria-label={t.profile.savedGamesHeading} className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition ${filter === item.id ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="pf-skeleton aspect-[16/10] rounded-2xl" />)}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 text-center">
          <p className="text-sm text-[var(--text-secondary)]">{t.profile.savedLoadFailed}</p>
          <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
            <RotateCw aria-hidden="true" className="h-4 w-4" />{t.profile.retrySavedGames}
          </button>
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center">
          <Bookmark aria-hidden="true" className="mx-auto h-8 w-8 text-[var(--accent)]" />
          <h3 className="mt-3 font-semibold">{t.profile.savedGamesEmpty}</h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.profile.savedGamesEmptyHint}</p>
          <Link to="/explore" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)]">
            <Gamepad2 aria-hidden="true" className="h-4 w-4" />{t.nav.explore}
          </Link>
        </div>
      ) : visibleGames.length === 0 ? (
        <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{t.profile.savedGamesEmpty}</p>
      ) : (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleGames.map((game) => {
            const title = lang === 'ar' ? game.titleAr || game.title : game.titleEn || game.title;
            const catalogLabel = game.catalog === 'web_arcade'
              ? t.profile.savedGameCatalogs.web
              : game.catalog === 'pc_official' ? t.profile.savedGameCatalogs.pc : t.profile.savedGameCatalogs.mobile;
            const cardContent = (
              <>
                {game.catalog === 'mobile_official'
                  ? <MobileGameMedia src={game.coverUrl} title={title} alt={title} frameClassName="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-container-high)]" imageClassName="transition-transform duration-300 group-hover:scale-[1.03]" />
                  : <div className="aspect-[16/10] overflow-hidden bg-[var(--surface-container-high)]"><GameCoverImage src={game.coverUrl} title={title} alt={title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" /></div>}
                <div className="min-w-0 p-4">
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <h3 dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`min-w-0 flex-1 truncate font-display text-sm font-bold ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{title}</h3>
                    <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{catalogLabel}</span>
                  </div>
                  {!game.available && <p className="mt-2 text-xs leading-5 text-amber-300">{t.profile.unavailableSavedGame}</p>}
                </div>
              </>
            );

            return (
              <article key={`${game.catalog}:${game.game_slug}`} className="group min-w-0 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:border-[var(--accent-soft)]">
                {game.available && game.route
                  ? <Link to={game.route} aria-label={`${lang === 'ar' ? 'فتح اللعبة' : 'Open game'}: ${title}`} className="block min-w-0">{cardContent}</Link>
                  : <div className="min-w-0">{cardContent}</div>}
                <div className="flex justify-end border-t border-[var(--border-hairline)] p-3">
                  <button
                    type="button"
                    onClick={() => onRemove(game)}
                    aria-label={`${t.profile.removeSavedGame}: ${title}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-rose-400/20 px-3 text-xs font-semibold text-rose-300 transition hover:border-rose-400/50 hover:bg-rose-400/10"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />{lang === 'ar' ? 'إزالة' : 'Remove'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};