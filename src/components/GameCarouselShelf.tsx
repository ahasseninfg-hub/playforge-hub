import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { easeOutCubic, getCarouselScrollStep, getLogicalScrollOffset, getPhysicalScrollLeft } from '../utils/carouselScroll';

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
  snappyScroll?: boolean;
  headerScrollControls?: boolean;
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
  snappyScroll = false,
  headerScrollControls = false,
  children,
}) => {
  const { lang, t } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ start: false, end: false });
  const scrollEdgesRef = useRef(scrollEdges);
  const { start: canScrollStart, end: canScrollEnd } = scrollEdges;
  const animationFrameRef = useRef<number | null>(null);
  const edgeFrameRef = useRef<number | null>(null);

  const updateScrollEdges = useCallback(() => {
    if (edgeFrameRef.current !== null) return;
    edgeFrameRef.current = window.requestAnimationFrame(() => {
      edgeFrameRef.current = null;
      const el = trackRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const isRtl = getComputedStyle(el).direction === 'rtl';
      const offset = getLogicalScrollOffset(el.scrollLeft, maxScroll, isRtl);
      const nextCanScrollStart = maxScroll > 4 && offset > 4;
      const nextCanScrollEnd = maxScroll > 4 && offset < maxScroll - 4;
      if (scrollEdgesRef.current.start !== nextCanScrollStart || scrollEdgesRef.current.end !== nextCanScrollEnd) {
        const nextEdges = { start: nextCanScrollStart, end: nextCanScrollEnd };
        scrollEdgesRef.current = nextEdges;
        setScrollEdges(nextEdges);
      }
    });
  }, []);

  const cancelScrollAnimation = useCallback((restoreSnap = true) => {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const el = trackRef.current;
    if (el?.dataset.scrollAnimating === 'true') {
      el.dataset.scrollAnimating = 'false';
      if (restoreSnap) el.style.scrollSnapType = '';
      updateScrollEdges();
    }
  }, [updateScrollEdges]);

  const scrollShelf = useCallback((edge: 'start' | 'end') => {
    const el = trackRef.current;
    if (!el) return;
    const maxOffset = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxOffset <= 0) return;

    cancelScrollAnimation(false);
    const rtl = getComputedStyle(el).direction === 'rtl';
    const currentOffset = getLogicalScrollOffset(el.scrollLeft, maxOffset, rtl);
    const step = snappyScroll
      ? getCarouselScrollStep(el.clientWidth)
      : Math.max(280, Math.round(el.clientWidth * 0.75));
    const delta = step * (edge === 'end' ? 1 : -1);
    const targetOffset = Math.max(0, Math.min(maxOffset, currentOffset + delta));
    const targetScrollLeft = getPhysicalScrollLeft(targetOffset, maxOffset, rtl);
    if (!snappyScroll) {
      el.style.scrollSnapType = '';
      el.scrollTo({ left: targetScrollLeft, behavior: 'smooth' });
      updateScrollEdges();
      return;
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    if (reduceMotion || Math.abs(targetOffset - currentOffset) < 1) {
      el.scrollLeft = targetScrollLeft;
      el.style.scrollSnapType = '';
      updateScrollEdges();
      return;
    }

    const startOffset = currentOffset;
    let startedAt: number | null = null;
    const duration = 235;
    el.dataset.scrollAnimating = 'true';
    el.style.scrollSnapType = 'none';

    const animate = (timestamp: number) => {
      if (!trackRef.current || trackRef.current !== el) return;
      if (startedAt === null) startedAt = timestamp;
      const progress = Math.min(1, (timestamp - startedAt) / duration);
      const nextOffset = startOffset + ((targetOffset - startOffset) * easeOutCubic(progress));
      el.scrollLeft = getPhysicalScrollLeft(nextOffset, maxOffset, rtl);
      updateScrollEdges();
      if (progress < 1) {
        animationFrameRef.current = window.requestAnimationFrame(animate);
      } else {
        animationFrameRef.current = null;
        el.dataset.scrollAnimating = 'false';
        el.style.scrollSnapType = '';
        updateScrollEdges();
      }
    };

    animationFrameRef.current = window.requestAnimationFrame(animate);
  }, [cancelScrollAnimation, snappyScroll, updateScrollEdges]);

  useEffect(() => {
    const el = trackRef.current;
    const onUserInteraction = () => cancelScrollAnimation();
    const onWheel = (event: WheelEvent) => {
      if (!snappyScroll) {
        cancelScrollAnimation();
        return;
      }
      cancelScrollAnimation();
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || event.deltaY === 0 || !el) return;
      const maxOffset = Math.max(0, el.scrollWidth - el.clientWidth);
      const rtl = getComputedStyle(el).direction === 'rtl';
      const currentOffset = getLogicalScrollOffset(el.scrollLeft, maxOffset, rtl);
      const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientWidth : 1;
      const targetOffset = Math.max(0, Math.min(maxOffset, currentOffset + event.deltaY * multiplier));
      if (targetOffset === currentOffset) return;
      event.preventDefault();
      el.scrollLeft = getPhysicalScrollLeft(targetOffset, maxOffset, rtl);
      updateScrollEdges();
    };

    if (el) {
      el.addEventListener('scroll', updateScrollEdges, { passive: true });
      el.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('touchstart', onUserInteraction, { passive: true });
      el.addEventListener('pointerdown', onUserInteraction, { passive: true });
      el.addEventListener('keydown', onUserInteraction);
    }
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges, { passive: true });
    const resizeObserver = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollEdges) : null;
    if (el && resizeObserver) resizeObserver.observe(el);
    return () => {
      cancelScrollAnimation();
      if (edgeFrameRef.current !== null) window.cancelAnimationFrame(edgeFrameRef.current);
      window.removeEventListener('resize', updateScrollEdges);
      resizeObserver?.disconnect();
      if (el) {
        el.removeEventListener('scroll', updateScrollEdges);
        el.removeEventListener('wheel', onWheel);
        el.removeEventListener('touchstart', onUserInteraction);
        el.removeEventListener('pointerdown', onUserInteraction);
        el.removeEventListener('keydown', onUserInteraction);
      }
    };
  }, [cancelScrollAnimation, snappyScroll, updateScrollEdges]);

  useEffect(() => {
    updateScrollEdges();
  }, [children, updateScrollEdges]);

  const scrollButton = (edge: 'start' | 'end', className: string) => {
    const Chevron = edge === 'start' ? ChevronLeft : ChevronRight;
    return <button
      key={edge}
      type="button"
      onClick={() => scrollShelf(edge)}
      aria-label={edge === 'start' ? t.explore.scrollPrev : t.explore.scrollNext}
      className={className}
    >
      <Chevron className="h-4 w-4 rtl:rotate-180" />
    </button>;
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

        {(Boolean(viewAllLabel && (onViewAll || viewAllTo)) || headerScrollControls) && (
          <div className="flex shrink-0 items-center gap-2">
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

            {headerScrollControls && canScrollStart && scrollButton('start', 'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-container)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}
            {headerScrollControls && canScrollEnd && scrollButton('end', 'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-container)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]')}
          </div>
        )}
      </div>

      {/* Horizontal Carousel Track */}
      <div className="relative">
        {!headerScrollControls && canScrollStart && (
          <button
            type="button"
            onClick={() => scrollShelf('start')}
            aria-label={t.explore.scrollPrev}
            className="btn-tactile absolute top-[38%] start-2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-container)] text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity duration-200 hover:border-[var(--accent)] hover:text-[var(--accent)] group-hover/shelf:opacity-100 focus-visible:opacity-100 md:flex"
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>
        )}

        {!headerScrollControls && canScrollEnd && (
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
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className={`pf-carousel-track scrollbar-none flex items-stretch gap-5 overflow-x-auto pb-2 pt-1 ${snappyScroll ? 'snap-x snap-proximity scroll-auto touch-pan-x overscroll-x-contain [-webkit-overflow-scrolling:touch]' : 'snap-x snap-mandatory scroll-smooth'} ${reserveArrowSpace ? 'md:px-12' : ''}`}
        >
          {children}
        </div>
      </div>
    </section>
  );
};
