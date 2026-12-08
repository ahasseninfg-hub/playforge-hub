import React from 'react';
import { Heart, Search, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export type VaultPresetFilter =
  | 'all'
  | 'ankergames'
  | 'fitgirl'
  | 'aaa'
  | 'lowend'
  | 'under20';

export interface PCVaultHeaderProps {
  totalGames: number;
  activePreset: VaultPresetFilter;
  onPresetChange: (preset: VaultPresetFilter) => void;
  genres: readonly string[];
  genreCounts: Record<string, number>;
  activeGenre: string;
  onGenreChange: (genre: string) => void;
  sortBy: 'featured' | 'rating' | 'newest' | 'title' | 'sizeAsc';
  onSortChange: (sort: 'featured' | 'rating' | 'newest' | 'title' | 'sizeAsc') => void;
  search: string;
  onSearchChange: (val: string) => void;
  favoritesOnly: boolean;
  onToggleFavorites: () => void;
  favoritesCount: number;
}

export const PCVaultHeader: React.FC<PCVaultHeaderProps> = ({
  totalGames,
  activePreset,
  onPresetChange,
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

  const presetFilters: Array<{ key: VaultPresetFilter; label: string }> = [
    { key: 'all', label: t.pcVault.sourceAll },
    { key: 'ankergames', label: t.pcVault.sourceAnker },
    { key: 'fitgirl', label: t.pcVault.sourceFitgirl },
    { key: 'aaa', label: t.pcVault.filterAaa },
    { key: 'lowend', label: t.pcVault.filterLowEnd },
    { key: 'under20', label: t.pcVault.filterUnder20 },
  ];

  return (
    <div className="mb-8 space-y-5">
      {/* Compact Vault Integrity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
          {lang === 'ar'
            ? `${totalGames} لعبة PC محققة · روابط AnkerGames وFitGirl`
            : `${totalGames} Verified PC Titles · AnkerGames & FitGirl Mirrors`}
        </span>
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {t.pcVault.integrityLabel}
        </span>
      </div>

      {/* Build & Storage Filters + Search + Sort */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {presetFilters.map((filter) => {
            const isActive = activePreset === filter.key;
            return (
              <button
                key={filter.key}
                type="button"
                aria-pressed={isActive}
                onClick={() => onPresetChange(filter.key)}
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.pcVault.searchPlaceholder}
              className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] pe-8 ps-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] transition-colors focus:border-[var(--accent)] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.pcVault.resetFilters}
                className="absolute top-1/2 end-2 -translate-y-1/2 rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              onSortChange(
                e.target.value as 'featured' | 'rating' | 'newest' | 'title' | 'sizeAsc'
              )
            }
            aria-label={t.explore.sortLabel}
            className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="featured">{t.pcVault.sortFeatured}</option>
            <option value="rating">{t.pcVault.sortRating}</option>
            <option value="newest">{t.pcVault.sortNewest}</option>
            <option value="title">{t.pcVault.sortTitle}</option>
            <option value="sizeAsc">{t.pcVault.sortSizeAsc}</option>
          </select>
        </div>
      </div>

      {/* Genre Pills + Favorites Toggle */}
      <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onGenreChange('ALL')}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            activeGenre === 'ALL'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
              : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span>{t.pcVault.allGenres}</span>
          <span className="font-mono-tabular opacity-75">{genreCounts.ALL ?? totalGames}</span>
        </button>

        {genres.map((g) => {
          const isActive = activeGenre === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => onGenreChange(g)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{t.pcVault.genres[g] ?? g}</span>
              <span className="font-mono-tabular opacity-75">{genreCounts[g] ?? 0}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleFavorites}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            favoritesOnly
              ? 'bg-[var(--accent)] text-[var(--on-accent)]'
              : 'border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart className={`h-3 w-3 ${favoritesOnly ? 'fill-current' : ''}`} />
          <span>{t.pcVault.favoritesFilter}</span>
          <span className="font-mono-tabular opacity-75">{favoritesCount}</span>
        </button>
      </div>
    </div>
  );
};
