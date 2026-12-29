import React from 'react';
import { Heart } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useFavorites } from '../utils/favorites';

export const GameFavoriteButton: React.FC<{ gameId: string; className?: string }> = ({ gameId, className = '' }) => {
  const { t } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(gameId);
  const label = favorited ? t.explore.removeFavorite : t.explore.addToFavorite;

  return (
    <button
      type="button"
      aria-pressed={favorited}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleFavorite(gameId);
      }}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${favorited
        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
      } ${className}`}
    >
      <Heart aria-hidden="true" className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
    </button>
  );
};