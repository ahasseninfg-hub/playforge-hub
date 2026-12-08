import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Heart, Play } from 'lucide-react';
import { getPlatformLabel } from '../config/platforms';
import { useLanguage } from '../contexts/LanguageContext';
import type { CommunityGame, ExternalGame, PcVaultGame } from '../types';
import { useFavorites } from '../utils/favorites';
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
        <h3 className="font-display line-clamp-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)]">
          <bdi dir="ltr">{title}</bdi>
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
          {genreLabel} · {platformLabel}
          {typeof game.rating === 'number' ? ` · ★ ${game.rating.toFixed(1)}` : ''}
        </p>
      </div>
    </Link>
  );
};

interface PcVaultGameCardProps {
  game: PcVaultGame;
  onQuickInspect?: (game: PcVaultGame) => void;
}

export const PcVaultGameCard: React.FC<PcVaultGameCardProps> = ({ game }) => {
  const { t } = useLanguage();
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(game.id);
  const { frameRef, onPointerMove, onPointerLeave, frameStyle } = useCardTilt();

  const title = game.title_en;
  const genreLabel = t.pcVault.genres[game.genre] ?? game.genre;
  const buildLabel =
    game.primarySource === 'ankergames'
      ? t.pcVault.preinstalledBadge
      : t.pcVault.repackBadge;
  const sizeBadge = game.sizePreinstalled ?? game.sizeRepack ?? (game.sizeGb ? `${game.sizeGb} GB` : undefined);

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
        className="relative aspect-[3/4] w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] group-hover:border-[var(--accent)]"
      >
        <GameCoverImage
          src={game.posterUrl}
          fallbackSrc={game.fallbackPosterUrl}
          alt={title}
          title={game.title_en}
          description={game.summary_en}
          genre={game.genre}
          tags={game.tags}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        {/* PC Vault: Minimal Translucent Top-End File-Size Pill */}
        {sizeBadge && (
          <span className="font-mono-tabular pointer-events-none absolute top-2.5 end-2.5 z-20 rounded-md border border-white/10 bg-[#0B0B11]/80 px-2 py-0.5 text-[11px] font-medium text-[#F5F7FA] backdrop-blur-sm">
            {sizeBadge}
          </span>
        )}

        {/* Subtle Favorite Heart Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFavorite(game.id);
          }}
          aria-label={favorited ? t.explore.removeFavorite : t.explore.addToFavorite}
          className={`absolute top-2.5 start-2.5 z-30 inline-flex h-8 w-8 items-center justify-center rounded-md border backdrop-blur-sm transition-all duration-150 ${
            favorited
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] opacity-100'
              : 'border-white/15 bg-[#0B0B11]/75 text-[#F5F7FA] opacity-0 hover:border-white/40 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Clean Typography Below Vertical Poster */}
      <div className="pt-2.5">
        <h3 className="font-display line-clamp-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)]">
          <bdi dir="ltr">{title}</bdi>
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
          {buildLabel} · {genreLabel}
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
      </div>

      <div className="pt-2.5">
        <h3 className="font-display line-clamp-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)] transition-colors duration-150 group-hover:text-[var(--accent)]">
          {game.title}
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
          {genreLabel} · @{game.creator?.username ?? 'creator'} · {game.plays_count} {t.community.plays}
        </p>
      </div>
    </Link>
  );
};
