import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface GameCarouselShelfProps {
  title: string;
  subtitle?: string;
  count?: number;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  viewAllLabel?: string;
  onViewAll?: () => void;
  viewAllTo?: string;
  reserveArrowSpace?: boolean;
  children: React.ReactNode;
}

export const GameCarouselShelf: React.FC<GameCarouselShelfProps> = ({
  title,
  subtitle,
  count,
  icon,
  badge,
  viewAllLabel,
  onViewAll,
  viewAllTo,
  reserveArrowSpace = false,
  children,
}) => {
  const { lang, t } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollStart, setCanScrollStart] = useState(false);
  const [canScrollEnd, setCanScrollEnd] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setCanScrollStart(false);
      setCanScrollEnd(false);
      return;
    }

    const isRtl = lang === 'ar' || getComputedStyle(el).direction === 'rtl';
    if (!isRtl) {
      setCanScrollStart(el.scrollLeft > 4);
      setCanScrollEnd(el.scrollLeft < maxScroll - 4);
      return;
    }

    const scrolled = Math.abs(el.scrollLeft);
    setCanScrollStart(scrolled > 4);
    setCanScrollEnd(scrolled < maxScroll - 4);
  }, [lang]);

  useEffect(() => {
    const timer = window.setTimeout(updateScrollEdges, 60);
    window.addEventListener('resize', updateScrollEdges);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateScrollEdges);
    };
  }, [updateScrollEdges, children]);

  const scrollShelf = (edge: 'start' | 'end') => {
    const el = trackRef.current;
    if (!el) return;
    const isRtl = lang === 'ar' || getComputedStyle(el).direction === 'rtl';
    const step = Math.max(280, Math.round(el.clientWidth * 0.75));
    const delta =
      edge === 'end' ? (isRtl ? -step : step) : isRtl ? step : -step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section className="group/shelf space-y-4">
      {/* Shelf Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            {badge}
            {icon && <span className="shrink-0 text-[var(--accent)]">{icon}</span>}
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)] md:text-xl">
              {title}
            </h2>
            {typeof count === 'number' && (
              <span className="font-mono-tabular rounded-md border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                {count}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p>
          )}
        </div>

        {viewAllLabel && onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
          >
            <span>{viewAllLabel}</span>
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
          </button>
        )}

        {viewAllLabel && !onViewAll && viewAllTo && (
          <Link
            to={viewAllTo}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
          >
            <span>{viewAllLabel}</span>
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
          </Link>
        )}
      </div>

      {/* Horizontal Carousel Track */}
      <div className="relative">
        {canScrollStart && (
          <button
            type="button"
            onClick={() => scrollShelf('start')}
            aria-label={t.explore.scrollPrev}
            className="btn-tactile absolute top-[38%] start-2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-container)] text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)] group-hover/shelf:opacity-100 focus-visible:opacity-100 md:flex"
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>
        )}

        {canScrollEnd && (
          <button
            type="button"
            onClick={() => scrollShelf('end')}
            aria-label={t.explore.scrollNext}
            className="btn-tactile absolute top-[38%] end-2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-container)] text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)] group-hover/shelf:opacity-100 focus-visible:opacity-100 md:flex"
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        )}

        <div
          ref={trackRef}
          onScroll={updateScrollEdges}
          className={`pf-carousel-track scrollbar-none flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-2 pt-1 ${reserveArrowSpace ? 'md:px-12' : ''}`}
        >
          {children}
        </div>
      </div>
    </section>
  );
};
