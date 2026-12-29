import React from 'react';
import { Heart, Search, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { countActiveFilters, ResponsiveFilters } from './ResponsiveFilters';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';

export interface WebArcadeHeaderProps {
  totalGames: number;
  genres: readonly string[];
  genreCounts: Record<string, number>;
  activeGenre: string;
  onGenreChange: (genre: string) => void;
  sortBy: 'featured' | 'rating' | 'newest' | 'title' | 'difficulty';
  onSortChange: (sort: 'featured' | 'rating' | 'newest' | 'title' | 'difficulty') => void;
  search: string;
  onSearchChange: (val: string) => void;
  favoritesOnly: boolean;
  onToggleFavorites: () => void;
  favoritesCount: number;
}

export const WebArcadeHeader: React.FC<WebArcadeHeaderProps> = ({
  totalGames,
  genres,
  genreCounts,
  activeGenre,
  onGenreChange,
  sortBy,
  onSortChange,
  search,
  onSearchChange,
  favoritesOnly,
  onToggleFavorites,
  favoritesCount,
}) => {
  const { lang, t } = useLanguage();

  return (
    <div className="space-y-5">
      {/* Subtle Count Indicator Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
          {lang === 'ar'
            ? `${totalGames} لعبة متصفح مجانية · تشغيل فوري`
            : `${totalGames} Instant Browser Games · Play in 1 Click`}
        </span>
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {lang === 'ar' ? 'WebGL2 & HTML5 · بدون تحميل' : 'WebGL2 & HTML5 · Zero Installs'}
        </span>
      </div>

      {/* Genre Pills + Search + Sort Bar */}
      <div className="flex flex-col gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.explore.searchPlaceholder}
            className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] pe-9 ps-10 text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] transition-colors focus:border-[var(--accent)] focus:outline-none sm:text-sm"
          />
          {search && (
            <button type="button" onClick={() => onSearchChange('')} aria-label={t.explore.clearFilters} className="absolute top-1/2 end-2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <ResponsiveFilters
          id="web-arcade-secondary-filters"
          isArabic={lang === 'ar'}
          activeCount={countActiveFilters([activeGenre !== 'ALL', favoritesOnly, sortBy !== 'featured'])}
        >
        <div className="flex flex-col gap-4">
        <div className="scrollbar-none flex snap-x items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            aria-pressed={activeGenre === 'ALL'}
            onClick={() => onGenreChange('ALL')}
            className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
              activeGenre === 'ALL'
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t.explore.allGenres}</span>
            <span className="font-mono-tabular opacity-75">{genreCounts.ALL ?? totalGames}</span>
          </button>

          {genres.map((g) => {
            const isActive = activeGenre === g;
            return (
              <button
                key={g}
                type="button"
                aria-pressed={isActive}
                onClick={() => onGenreChange(g)}
                className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{getUnifiedCategoryLabel(g, lang)}</span>
                <span className="font-mono-tabular opacity-75">{genreCounts[g] ?? 0}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={onToggleFavorites}
            className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
              favoritesOnly
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
            <span>{t.explore.favoritesFilter}</span>
            <span className="font-mono-tabular opacity-75">{favoritesCount}</span>
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="shrink-0">
            <select
              value={sortBy}
              onChange={(e) =>
                onSortChange(
                  e.target.value as 'featured' | 'rating' | 'newest' | 'title' | 'difficulty'
                )
              }
              aria-label={t.explore.sortLabel}
              className="min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="featured">{t.explore.sortFeatured}</option>
              <option value="rating">{t.explore.sortRating}</option>
              <option value="newest">{t.explore.sortNewest}</option>
              <option value="title">{t.explore.sortTitle}</option>
              <option value="difficulty">{t.explore.sortDifficulty}</option>
            </select>
          </div>
        </div>
      </div>
      </ResponsiveFilters>
    </div>
    </div>
  );
};
