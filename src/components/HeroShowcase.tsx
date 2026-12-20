import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Gift,
  Play,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GameCoverImage } from './GameCoverImage';
import { useLanguage } from '../contexts/LanguageContext';
import { getFreeGamesData } from '../services/freeGamesService';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';

export interface HeroSlide {
  id: string;
  title: string;
  imageSrc?: string | null;
  fallbackSrc?: string | null;
  genre?: string;
  tags?: string[];
  kicker: string;
  tagline?: string;
  metaSegments?: string[];
  primaryLabel: string;
  secondaryLabel?: string;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
}

export interface HeroShowcaseProps {
  slides: HeroSlide[];
  intervalMs?: number;
  prevLabel?: string;
  nextLabel?: string;
}

const DEFAULT_INTERVAL_MS = 4000;

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  slides,
  intervalMs = DEFAULT_INTERVAL_MS,
  prevLabel = 'Previous featured game',
  nextLabel = 'Next featured game',
}) => {
  const { lang } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const [liveGiveawayCount, setLiveGiveawayCount] = useState<number | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const count = slides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const current = slides[safeIndex];

  useEffect(() => {
    let active = true;
    getFreeGamesData()
      .then((data) => {
        if (active) setLiveGiveawayCount(data.liveGiveaways.length);
      })
      .catch(() => {
        if (active) setLiveGiveawayCount(null);
      });
    return () => { active = false; };
  }, []);

  // Reset if slide list shrinks cleanly
  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, count]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    touchStart.current = null;
    if (event.pointerType !== 'touch') return;
    if (
      event.target instanceof Element &&
      event.target.closest('button, a, input, [role="button"]')
    ) {
      return;
    }
    touchStart.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.pointerType !== 'touch') return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) <= 40 || Math.abs(dx) <= Math.abs(dy)) return;
    const isRtl = document.documentElement.dir === 'rtl';
    if ((dx < 0) !== isRtl) goNext();
    else goPrev();
  };

  useEffect(() => {
    const updateVisibility = () => setIsDocumentVisible(!document.hidden);
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  // Preload next slide image in memory so crossfade never flashes black/blank
  useEffect(() => {
    if (count <= 1 || typeof window === 'undefined') return;
    const nextSlide = slides[(safeIndex + 1) % count];
    const nextUrl = nextSlide?.imageSrc;
    if (nextUrl && !nextUrl.startsWith('data:')) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = nextUrl;
    }
  }, [safeIndex, count, slides]);

  // Reset the countdown after each slide change; pause on hover/focus or reduced motion.
  useEffect(() => {
    if (count <= 1 || isHovered || isFocused || !isDocumentVisible) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [activeIndex, count, isDocumentVisible, isFocused, isHovered, intervalMs]);

  if (!current) return null;

  return (
    <section
      aria-label={current.title}
      aria-roledescription="carousel"
      className="mb-6 md:mb-8"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="group relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-container)]">
        {/* 16:9 Key Art Crossfade Stack */}
        <div
          className="relative h-[clamp(320px,31vw,380px)] min-h-[320px] max-h-[380px] w-full touch-pan-y md:h-[clamp(340px,31vw,410px)] md:min-h-[340px] md:max-h-[410px]"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            touchStart.current = null;
          }}
        >
          {slides.map((slide, idx) => {
            const isActive = idx === safeIndex;
            if (!isActive) return null;
            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-all duration-300 ease-out ${
                  isActive
                    ? 'z-10 scale-100 opacity-100'
                    : 'pointer-events-none z-0 scale-[1.02] opacity-0'
                }`}
              >
                <GameCoverImage
                  src={slide.imageSrc}
                  fallbackSrc={slide.fallbackSrc}
                  alt={slide.title}
                  title={slide.title}
                  description={slide.tagline}
                  genre={slide.genre}
                  tags={slide.tags}
                  loading="eager"
                  fetchPriority="high"
                  imageWidth={1280}
                  showPlaceholder
                  className="h-full w-full object-cover"
                />
              </div>
            );
          })}

          {/* Measured Dark Scrim for >= 4.5:1 Contrast in Both Dark & Light Themes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#090B0E]/95 via-[#090B0E]/55 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#090B0E]/90 via-[#090B0E]/35 to-transparent rtl:bg-gradient-to-l"
          />
        </div>

        {/* Translucent Prev / Next Arrows */}
        {count > 1 && (
          <div className="pointer-events-none absolute inset-x-3 top-4 z-30 flex items-center justify-between rtl:flex-row-reverse md:inset-x-5 md:top-1/2 md:-translate-y-1/2">
            <button
              type="button"
              onClick={goPrev}
              aria-label={prevLabel}
              className="z-30 pointer-events-auto inline-flex h-10 min-h-10 w-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-[#090B0E]/65 text-[#F5F7FA] backdrop-blur-md transition-colors duration-150 hover:border-white/40 hover:bg-[#090B0E]/90"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={goNext}
              aria-label={nextLabel}
              className="z-30 pointer-events-auto inline-flex h-10 min-h-10 w-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-[#090B0E]/65 text-[#F5F7FA] backdrop-blur-md transition-colors duration-150 hover:border-white/40 hover:bg-[#090B0E]/90"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Active Slide Content & Dynamic CTAs */}
        <div
          key={current.id}
          className="pf-hero-fade-up pointer-events-none absolute inset-x-0 bottom-0 z-20 flex max-w-2xl flex-col items-start gap-2 px-12 py-4 pb-8 sm:px-16 md:px-16 md:py-7 md:pb-8"
        >
          <p className="text-xs font-medium tracking-wide text-[#CBD5E1]">{current.kicker}</p>

          <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[#F5F7FA] sm:text-3xl md:text-4xl md:leading-[1.15]">
            <bdi dir="ltr">{current.title}</bdi>
          </h1>

          {current.tagline && (
            <p className="max-w-prose text-xs leading-relaxed text-[#CBD5E1] line-clamp-2 sm:text-sm md:text-[15px]">
              {current.tagline}
            </p>
          )}

          {current.metaSegments && current.metaSegments.length > 0 && (
            <div className="font-mono-tabular flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#CBD5E1]">
              {current.metaSegments.map((seg, idx) => (
                <React.Fragment key={`${current.id}-${seg}`}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[#64748B]">
                      ·
                    </span>
                  )}
                  <span>{formatPlaytimeLabel(seg, lang)}</span>
                </React.Fragment>
              ))}
            </div>
          )}

          <div className="pointer-events-auto flex flex-wrap items-center gap-3 pt-1.5">
            <button
              type="button"
              onClick={current.onPrimaryAction}
              className="btn-tactile inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
            >
              <Play className="h-4 w-4 fill-current rtl:rotate-180" aria-hidden="true" />
              <span>{current.primaryLabel}</span>
            </button>

            {current.secondaryLabel && current.onSecondaryAction && (
              <button
                type="button"
                onClick={current.onSecondaryAction}
                className="btn-tactile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-[#0B0D10]/65 px-5 py-2.5 text-sm font-semibold text-[#F5F7FA] backdrop-blur-sm hover:border-white/40 hover:bg-[#0B0D10]/85"
              >
                <span>{current.secondaryLabel}</span>
                <ArrowUpRight className="h-4 w-4 text-[#94A3B8] rtl:-scale-x-100" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Sleek Bottom Indicator Strip */}
        {count > 1 && (
          <div className="absolute inset-x-5 bottom-4 z-30 flex items-center justify-between gap-4 md:inset-x-10">
            <div className="flex max-w-[72vw] flex-1 items-center gap-1.5 overflow-x-auto sm:max-w-xs" role="tablist" aria-label="Featured games">
              {slides.map((slide, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={slide.title}
                    title={slide.title}
                    onClick={() => setActiveIndex(idx)}
                    className={`relative h-1.5 min-w-1.5 shrink-0 overflow-hidden rounded-full transition-all duration-300 ${
                      isActive
                        ? 'flex-[2.4] bg-white/25'
                        : 'flex-1 bg-white/20 hover:bg-white/40'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={`prog-${slide.id}-${safeIndex}`}
                        style={{
                          animation: `pf-hero-progress ${intervalMs}ms linear forwards`,
                          animationPlayState: isHovered || isFocused ? 'paused' : 'running',
                          transformOrigin: 'left center',
                        }}
                        className="absolute inset-0 block bg-[var(--accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <span className="font-mono-tabular hidden text-[11px] font-medium text-[#CBD5E1] sm:inline">
              {String(safeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
          </div>
        )}
      </div>

      <Link
        to="/free-games"
        className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.04] px-4 py-3 transition hover:border-emerald-300/30 hover:bg-emerald-300/[0.07]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-300/20 bg-emerald-300/10 text-emerald-200">
            <Gift className="h-4 w-4" aria-hidden="true" />
            <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-[var(--text-primary)]">
              {lang === 'ar' ? 'أخبار المجانيات والهدايا' : 'Free games & giveaways'}
            </span>
            <span className="block truncate text-xs text-[var(--text-secondary)]">
              {liveGiveawayCount === null
                ? (lang === 'ar' ? 'اكتشف أحدث العروض القانونية' : 'Discover the latest legal offers')
                : lang === 'ar'
                  ? `${liveGiveawayCount} عرض مباشر الآن`
                  : `${liveGiveawayCount} live offers right now`}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-emerald-200">
          {lang === 'ar' ? 'اكتشف' : 'Explore'}
        </span>
      </Link>
    </section>
  );
};
