import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Heart, Play, Repeat2, Users } from 'lucide-react';
import { getPlatformLabel } from '../config/platforms';
import { useLanguage } from '../contexts/LanguageContext';
import type { CommunityGame, ExternalGame } from '../types';
import { useFavorites } from '../utils/favorites';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';
import { isLocalTwoPlayerGame } from '../utils/localMultiplayer';
import { GameCoverImage } from './GameCoverImage';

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
  bookmarked: boolean;
  onToggleBookmark: (e: React.MouseEvent, gameId: string) => void;
  priority?: boolean;
}

export const ExternalGameCard: React.FC<ExternalGameCardProps> = ({
  game,
  bookmarked,
  onToggleBookmark,
  priority = false,
}) => {
  const { lang, t } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(game.id);
  const { frameRef, onPointerMove, onPointerLeave, frameStyle } = useCardTilt();

  const title = game.title_en;
  const genreLabel = t.genres[game.genre] ?? game.genre;
  const platformLabel = getPlatformLabel(game.platform, lang);

  return (
    <Link
      to={`/game/${game.slug}`}
      className="group flex h-full w-full flex-col text-start focus-visible:outline-none"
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
            {t.community.localTwoPlayer}
          </span>
        )}

        {/* Minimal Centered Play Icon on Hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#090B0E]/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ms-0.5 h-5 w-5 fill-current rtl:rotate-180" />
          </span>
        </div>

        {/* Subtle Top-End Quick Actions (Visible on Hover or Active) */}
        <div
          className={`absolute top-2.5 end-2.5 z-30 flex items-center gap-1.5 transition-opacity duration-150 ${
            favorited || bookmarked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(game.id);
            }}
            aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border backdrop-blur-sm transition-colors ${
              favorited
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-white/15 bg-[#090B0E]/75 text-[#F5F7FA] hover:border-white/40'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={(e) => onToggleBookmark(e, game.id)}
            aria-label={t.guide.bookmarkSave}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border backdrop-blur-sm transition-colors ${
              bookmarked
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-white/15 bg-[#090B0E]/75 text-[#F5F7FA] hover:border-white/40'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Clean Artwork-First 2-Line Typography */}
      <div className="pt-2.5">
        <h3 className="font-display line-clamp-1 text-sm font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)]">
          <bdi dir="ltr">{title}</bdi>
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
          {genreLabel} · {platformLabel} · {formatPlaytimeLabel(game.playtime_label, lang)}
          {typeof game.rating === 'number' ? ` · ★ ${game.rating.toFixed(1)}` : ''}
        </p>
      </div>
    </Link>
  );
};

interface CommunityGameCardProps {
  game: CommunityGame;
  rank?: number;
  trendingLabel?: string;
}

export const CommunityGameCard: React.FC<CommunityGameCardProps> = ({
  game,
  rank,
}) => {
  const { t } = useLanguage();
  const { frameRef, onPointerMove, onPointerLeave, frameStyle } = useCardTilt();
  const genreLabel = t.genres[game.genre] ?? game.genre;

  return (
    <Link
      to={`/play/${game.slug}`}
      className="group flex h-full w-full flex-col text-start focus-visible:outline-none"
    >
      <div
        ref={frameRef}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        style={frameStyle}
        className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] group-hover:border-[var(--accent)]"
      >
        <GameCoverImage
          src={game.cover_image}
          alt={game.title}
          title={game.title}
          description={game.description}
          genre={game.genre}
          tags={game.tags}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        {/* Minimal Centered Play Icon on Hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#090B0E]/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ms-0.5 h-5 w-5 fill-current rtl:rotate-180" />
          </span>
        </div>

        {rank ? (
          <span className="font-mono-tabular pointer-events-none absolute top-2.5 end-2.5 z-20 rounded-md border border-white/10 bg-[#090B0E]/80 px-2 py-0.5 text-[11px] font-medium text-[#F5F7FA] backdrop-blur-sm">
            #{rank}
          </span>
        ) : null}
        {game.player_mode === 'local_2p' && (
          <span className="pointer-events-none absolute top-2.5 start-2.5 z-20 inline-flex items-center gap-1 rounded-full border border-violet-300/25 bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-violet-100 backdrop-blur-sm">
            <Users className="h-3 w-3" />
            {t.community.localTwoPlayer}
          </span>
        )}
        {(game.remix_count ?? 0) > 0 && (
          <span className="pointer-events-none absolute bottom-2.5 start-2.5 z-20 inline-flex items-center gap-1 rounded-full border border-violet-300/25 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-violet-100 backdrop-blur-sm">
            <Repeat2 className="h-3 w-3" />
            <span>{game.remix_count} {t.community.remixes}</span>
          </span>
        )}
      </div>

      <div className="pt-2.5">
        <h3 className="font-display line-clamp-1 text-sm font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)]">
          {game.title}
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
          {genreLabel} · @{game.creator?.username ?? 'creator'} · {game.plays_count} {t.community.plays}
        </p>
      </div>
    </Link>
  );
};
