import React from 'react';
import { Bookmark } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface SavedGameButtonProps {
  saved: boolean;
  pending?: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  size?: 'compact' | 'regular';
}

export const SavedGameButton: React.FC<SavedGameButtonProps> = ({
  saved,
  pending = false,
  onClick,
  className = '',
  size = 'compact',
}) => {
  const { t } = useLanguage();
  const label = saved ? t.profile.removeSavedGame : t.profile.saveGame;

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border transition-colors disabled:cursor-wait disabled:opacity-60 ${size === 'regular' ? 'h-11 w-11' : 'h-8 w-8'} ${saved
        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
      } ${className}`}
    >
      <Bookmark aria-hidden="true" className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
    </button>
  );
};