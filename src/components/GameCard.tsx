import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Play, Users } from 'lucide-react';
import { getPlatformLabel } from '../config/platforms';
import { useLanguage } from '../contexts/LanguageContext';
import type { ExternalGame } from '../types';
import { useFavorites } from '../utils/favorites';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';
import { isLocalTwoPlayerGame } from '../utils/localMultiplayer';
import { GameCoverImage } from './GameCoverImage';
import { SavedGameButton } from './SavedGameButton';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';

/**
 * Shared 3D pointer micro-tilt respecting `prefers-reduced-motion`.
 */
function useCardTilt() {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, active: false });

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -ny * 5.0,
      ry: nx * 5.0,
      active: true,
    });
  };

  const onPointerLeave = () => setTilt({ rx: 0, ry: 0, active: false });

  const frameStyle: React.CSSProperties = {
    transform: tilt.active
      ? `perspective(850px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-2px)`
      : 'perspective(850px) rotateX(0deg) rotateY(0deg) translateY(0px)',
    transition: tilt.active
      ? 'transform 120ms ease-out, border-color 160ms ease'
      : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease',
  };

  return { frameRef, onPointerMove, onPointerLeave, frameStyle };
}

interface ExternalGameCardProps {
  game: ExternalGame;
  saved: boolean;
  savePending?: boolean;
  onToggleSave: (game: ExternalGame) => void;
  priority?: boolean;
}

export const ExternalGameCard: React.FC<ExternalGameCardProps> = ({
  game,
  saved,
  savePending = false,
  onToggleSave,
  priority = false,
}) => {
  const { lang, t } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(game.id);
  const { frameRef, onPointerMove, onPointerLeave, frameStyle } = useCardTilt();

  const title = game.title_en;
  const genreLabel = getUnifiedCategoryLabel(game.genre, lang);
  const platformLabel = getPlatformLabel(game.platform, lang);

  return (
    <Link
      to={`/game/${game.slug}`}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`group flex h-full w-full flex-col focus-visible:outline-none ${lang === 'ar' ? 'text-right' : 'text-left'}`}
    >
      <div
        ref={frameRef}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        style={frameStyle}
        className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] group-hover:border-[var(--accent)]"
      >
        <GameCoverImage
          src={game.cover_url}
          alt={title}
          title={game.title_en}
          description={game.summary_en}
          genre={game.genre}
          tags={game.tags}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        {isLocalTwoPlayerGame(game) && (
          <span className="pointer-events-none absolute bottom-2.5 end-2.5 z-20 inline-flex items-center gap-1 rounded-full border border-violet-300/25 bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-violet-100 backdrop-blur-sm">
            <Users className="h-3 w-3" />
            {t.playPage.localTwoPlayer}
          </span>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#090B0E]/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ms-0.5 h-5 w-5 fill-current rtl:rotate-180" />
          </span>
        </div>

        <div
          className="absolute top-2.5 end-2.5 z-30 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(game.id);
            }}
            aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
            aria-pressed={favorited}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border backdrop-blur-sm transition-colors ${
              favorited
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-white/15 bg-[#090B0E]/75 text-[#F5F7FA] hover:border-white/40'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
          </button>

          <SavedGameButton
            size="regular"
            saved={saved}
            pending={savePending}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleSave(game);
            }}
            className="rounded-lg border-white/15 bg-[#090B0E]/75 text-[#F5F7FA] backdrop-blur-sm hover:border-white/40"
          />
        </div>
      </div>

      <div className="pt-2.5">
        <h3 dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`font-display line-clamp-1 text-sm font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>
          {title}
        </h3>
        <p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>
          {genreLabel} · {platformLabel}{game.playtime_label ? ` · ${formatPlaytimeLabel(game.playtime_label, lang)}` : ''}
          {typeof game.rating === 'number' ? ` · ★ ${game.rating.toFixed(1)}` : ''}
        </p>
      </div>
    </Link>
  );
};