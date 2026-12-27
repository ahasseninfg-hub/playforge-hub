import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { FreeGamesData } from '../services/freeGamesService';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';

type HeroSlideKind = 'free-now' | 'upcoming-free';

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
  kind?: HeroSlideKind;
  originalPrice?: string | null;
  platform?: string;
  offerDate?: string | null;
  primaryHref?: string;
  secondaryHref?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  onPrimaryAction?: () => void;
  onSecondaryAction?: () => void;
}

export interface HeroShowcaseProps {
  slides: HeroSlide[];
  intervalMs?: number;
  prevLabel?: string;
  nextLabel?: string;
  freeGamesData?: FreeGamesData | null;
  freeGamesLoading?: boolean;
  appendFreeGameSlides?: boolean;
  showFreeGamesTicker?: boolean;
}

const DEFAULT_INTERVAL_MS = 4000;

function safeExternalHref(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

export function formatHeroSlideCounter(current: number, total: number): string {
  return `${String(current).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}

function formatOfferDate(value: string | null | undefined, lang: 'ar' | 'en'): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function getOfferDateLabel(slide: HeroSlide, lang: 'ar' | 'en'): string {
  const date = formatOfferDate(slide.offerDate, lang);
  if (slide.kind === 'upcoming-free') {
    return date
      ? lang === 'ar' ? `تُفتح في ${date}` : `Unlocks ${date}`
      : lang === 'ar' ? 'قريباً' : 'Coming soon';
  }
  return date
    ? lang === 'ar' ? `ينتهي في ${date}` : `Ends ${date}`
    : lang === 'ar' ? 'لفترة محدودة' : 'Limited time';
}

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  slides,
  intervalMs = DEFAULT_INTERVAL_MS,
  prevLabel = 'Previous featured game',
  nextLabel = 'Next featured game',
  freeGamesData = null,
  freeGamesLoading = false,
  appendFreeGameSlides = true,
  showFreeGamesTicker = true,
}) => {
  const { lang } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const remainingTime = useRef(intervalMs);
  const timerStartedAt = useRef<number | null>(null);

  const freeSlides = useMemo<HeroSlide[]>(() => {
    if (!appendFreeGameSlides || !freeGamesData) return [];
    const liveSlides = freeGamesData.liveGiveaways.slice(0, 3).map((game) => ({
      id: `hero-free-now-${game.id}`,
      title: game.title,
      imageSrc: game.heroImage || game.image || null,
      kicker: lang === 'ar' ? 'متاح مجاناً الآن' : 'FREE NOW',
      tagline: game.description,
      kind: 'free-now' as const,
      originalPrice: game.originalPrice || game.worth,
      platform: game.platforms.join(' · '),
      offerDate: game.endDate,
      primaryLabel: lang === 'ar' ? 'احصل عليها الآن' : 'Claim Now',
      primaryHref: game.claimUrl,
      secondaryLabel: lang === 'ar' ? 'كل العروض المجانية' : 'All Free Games',
      secondaryHref: '/free-games',
    }));
    const upcomingSlides = freeGamesData.upcomingFreebies.slice(0, 2).map((game) => ({
      id: `hero-upcoming-free-${game.id}`,
      title: game.title,
      imageSrc: game.heroImage || game.image || null,
      kicker: lang === 'ar' ? 'ألعاب مجانية قادمة' : 'UPCOMING FREE GAME',
      tagline: game.description,
      kind: 'upcoming-free' as const,
      platform: game.platforms.join(' · '),
      offerDate: game.startDate,
      primaryLabel: lang === 'ar' ? 'تابع موعد الإتاحة' : 'View Unlock Date',
      primaryHref: '/free-games',
    }));
    return [...liveSlides, ...upcomingSlides];
  }, [appendFreeGameSlides, freeGamesData, lang]);

  const allSlides = useMemo(() => [...slides, ...freeSlides], [slides, freeSlides]);

  const count = allSlides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const current = allSlides[safeIndex];
  const externalPrimaryHref = current?.kind === 'free-now' ? null : safeExternalHref(current?.primaryHref ?? undefined);
  const newsItems = useMemo(() => {
    if (!freeGamesData) return [];
    return [
      ...freeGamesData.liveGiveaways.map((game) => ({
        id: `live-${game.id}`,
        title: game.title,
        kind: 'free-now' as const,
        date: game.endDate,
      })),
      ...freeGamesData.upcomingFreebies.map((game) => ({
        id: `upcoming-${game.id}`,
        title: game.title,
        kind: 'upcoming-free' as const,
        date: game.startDate,
      })),
    ]
      .sort((a, b) => {
        const dateA = a.date ? Date.parse(a.date) : Number.POSITIVE_INFINITY;
        const dateB = b.date ? Date.parse(b.date) : Number.POSITIVE_INFINITY;
        return (Number.isFinite(dateA) ? dateA : Number.POSITIVE_INFINITY) -
          (Number.isFinite(dateB) ? dateB : Number.POSITIVE_INFINITY);
      })
      .slice(0, 3);
  }, [freeGamesData]);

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
    const isRtl = document.documentElement.dir === 'rtl';
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      isRtl ? goNext() : goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      isRtl ? goPrev() : goNext();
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

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotionPreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updateMotionPreference();
    mediaQuery.addEventListener('change', updateMotionPreference);
    return () => mediaQuery.removeEventListener('change', updateMotionPreference);
  }, []);

  // Preload next slide image in memory so crossfade never flashes black/blank
  useEffect(() => {
    if (count <= 1 || typeof window === 'undefined') return;
    const nextSlide = allSlides[(safeIndex + 1) % count];
    const nextUrl = nextSlide?.imageSrc;
    if (nextUrl && !nextUrl.startsWith('data:')) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = nextUrl;
    }
  }, [safeIndex, count, allSlides]);

  const isPaused = isHovered || isFocused || !isDocumentVisible || prefersReducedMotion;

  useEffect(() => {
    remainingTime.current = intervalMs;
    timerStartedAt.current = null;
  }, [activeIndex, intervalMs]);

  // Preserve the remaining time when the carousel is hovered, focused, or hidden.
  useEffect(() => {
    if (count <= 1 || isPaused) return;
    timerStartedAt.current = Date.now();
    const timer = window.setTimeout(() => {
      timerStartedAt.current = null;
      remainingTime.current = intervalMs;
      setActiveIndex((prev) => (prev + 1) % count);
    }, remainingTime.current);

    return () => {
      window.clearTimeout(timer);
      if (timerStartedAt.current !== null) {
        remainingTime.current = Math.max(0, remainingTime.current - (Date.now() - timerStartedAt.current));
        timerStartedAt.current = null;
      }
    };
  }, [activeIndex, count, intervalMs, isPaused]);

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
          {allSlides.map((slide, idx) => {
            const isActive = idx === safeIndex;
            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-all duration-700 ease-out motion-reduce:transition-none ${
                  isActive
                    ? 'z-10 scale-100 opacity-100'
                    : 'pointer-events-none z-0 scale-[1.03] opacity-0'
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
                  loading={isActive ? 'eager' : 'lazy'}
                  fetchPriority={isActive ? 'high' : 'auto'}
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
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#090B0E]/[0.98] via-[#090B0E]/75 to-[#090B0E]/5"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#090B0E]/90 via-[#090B0E]/45 to-transparent rtl:bg-gradient-to-l"
          />
        </div>

        {/* Active Slide Content & Dynamic CTAs */}
        <div
          key={current.id}
          className="pf-hero-fade-up pointer-events-none absolute inset-x-0 bottom-0 z-20 flex max-w-2xl flex-col items-start gap-2 px-4 py-4 pb-16 sm:px-12 md:px-16 md:py-7 md:pb-16"
        >
          <p className="max-w-full break-words text-xs font-medium tracking-wide text-[#E2E8F0]">{current.kicker}</p>

          <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[#F5F7FA] sm:text-3xl md:text-4xl md:leading-[1.15]">
            <bdi dir="auto" className="break-words">{current.title}</bdi>
          </h1>

          {current.tagline && (
            <p className="max-w-prose text-xs leading-relaxed text-[#E2E8F0] line-clamp-2 sm:text-sm md:text-[15px]">
              {current.tagline}
            </p>
          )}

          {current.kind && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white">
              {current.kind === 'free-now' && current.originalPrice && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-glass)] px-2.5 py-1 text-[var(--text-secondary)]">
                  <del>{current.originalPrice}</del>
                </span>
              )}
              {current.kind === 'free-now' && (
                <span className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent-hover)]">
                  {lang === 'ar' ? 'مجاناً' : 'FREE'}
                </span>
              )}
              {current.platform && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-glass)] px-2.5 py-1 text-[var(--text-primary)]">
                  {current.platform}
                </span>
              )}
              <span className={`rounded-full border px-2.5 py-1 ${current.kind === 'upcoming-free' ? 'border-[var(--border-strong)] bg-[var(--surface-glass)] text-[var(--accent)]' : 'border-[var(--accent-soft)] bg-[var(--accent-soft)] text-[var(--accent-hover)]'}`}>
                {getOfferDateLabel(current, lang)}
              </span>
            </div>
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

          <div className="pointer-events-auto flex w-full flex-wrap items-center gap-2 pt-1.5 sm:w-auto sm:gap-3">
            {current.primaryHref ? (
              current.kind === 'free-now' ? (
                <a
                  href={current.primaryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] sm:px-5 sm:text-sm"
                >
                  <Gift className="h-4 w-4" aria-hidden="true" />
                  <span>{current.primaryLabel}</span>
                </a>
              ) : externalPrimaryHref ? (
                <a
                  href={externalPrimaryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] sm:px-5 sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current rtl:rotate-180" aria-hidden="true" />
                  <span>{current.primaryLabel}</span>
                </a>
              ) : (
                <Link
                  to={current.primaryHref}
                  className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] sm:px-5 sm:text-sm"
                >
                  <Gift className="h-4 w-4" aria-hidden="true" />
                  <span>{current.primaryLabel}</span>
                </Link>
              )
            ) : (
              <button
                type="button"
                onClick={current.onPrimaryAction}
                className="btn-tactile inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] sm:px-5 sm:text-sm"
              >
                <Play className="h-4 w-4 fill-current rtl:rotate-180" aria-hidden="true" />
                <span>{current.primaryLabel}</span>
              </button>
            )}

            {current.secondaryLabel && current.onSecondaryAction && (
              <button
                type="button"
                onClick={current.onSecondaryAction}
                className={`btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold backdrop-blur-sm sm:px-5 sm:text-sm ${current.kind ? 'border-[var(--border-hairline)] bg-[var(--surface-glass)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--surface-container-high)]' : 'border-white/20 bg-[#0B0D10]/65 text-[#F5F7FA] hover:border-white/40 hover:bg-[#0B0D10]/85'}`}
              >
                <span>{current.secondaryLabel}</span>
                <ArrowUpRight className={`h-4 w-4 rtl:-scale-x-100 ${current.kind ? 'text-[var(--accent)]' : 'text-[#94A3B8]'}`} aria-hidden="true" />
              </button>
            )}
            {current.secondaryLabel && current.secondaryHref && (
              <Link
                to={current.secondaryHref}
                className={`btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold backdrop-blur-sm sm:px-5 sm:text-sm ${current.kind ? 'border-[var(--border-hairline)] bg-[var(--surface-glass)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--surface-container-high)]' : 'border-white/20 bg-[#0B0D10]/65 text-[#F5F7FA] hover:border-white/40 hover:bg-[#0B0D10]/85'}`}
              >
                <span>{current.secondaryLabel}</span>
                <ArrowUpRight className={`h-4 w-4 rtl:-scale-x-100 ${current.kind ? 'text-[var(--accent)]' : 'text-[#94A3B8]'}`} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {/* Sleek Bottom Indicator Strip */}
        {count > 1 && (
          <div className="absolute inset-x-3 bottom-3 z-30 flex items-center justify-between gap-2 sm:inset-x-5 sm:gap-4 md:inset-x-10">
            <button type="button" onClick={goPrev} aria-label={prevLabel} className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#090B0E]/75 text-white backdrop-blur-md transition hover:border-white/40 hover:bg-[#090B0E]/95">
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
            <div className="hidden min-w-0 max-w-[72vw] flex-1 items-center justify-center gap-1.5 overflow-x-auto scrollbar-none sm:flex" role="tablist" aria-label={lang === 'ar' ? 'الألعاب المميزة' : 'Featured games'}>
              {allSlides.map((slide, idx) => {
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
                    className={`relative h-2 min-w-2 shrink-0 overflow-hidden rounded-full transition-all duration-300 ${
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
                          animationPlayState: isPaused ? 'paused' : 'running',
                          transformOrigin: lang === 'ar' ? 'right center' : 'left center',
                        }}
                        className="pf-hero-progress absolute inset-0 block bg-[var(--accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <span dir="ltr" className="font-mono-tabular hidden text-[11px] font-medium tabular-nums text-[#CBD5E1] sm:inline">
              {formatHeroSlideCounter(safeIndex + 1, count)}
            </span>
            <span dir="ltr" className="font-mono-tabular rounded-full border border-white/15 bg-[#090B0E]/75 px-3 py-2 text-[11px] font-bold tabular-nums text-white sm:hidden" aria-live="polite">
              {formatHeroSlideCounter(safeIndex + 1, count)}
            </span>
            <button type="button" onClick={goNext} aria-label={nextLabel} className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#090B0E]/75 text-white backdrop-blur-md transition hover:border-white/40 hover:bg-[#090B0E]/95">
              <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {showFreeGamesTicker && <div
        aria-label={lang === 'ar' ? 'آخر أخبار الألعاب المجانية' : 'Free games news'}
        className="mt-3 flex h-[76px] min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 sm:gap-3 sm:px-4"
      >
        <Link to="/free-games" className="flex shrink-0 items-center gap-2.5">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-soft)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Gift className="h-4 w-4" aria-hidden="true" />
            <span aria-hidden="true" className="absolute -end-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-[var(--accent)] motion-reduce:animate-none" />
          </span>
          <span className="max-w-[120px] text-xs font-bold leading-tight text-[var(--text-primary)] sm:max-w-none sm:text-sm">
            {lang === 'ar' ? 'أخبار المجانيات' : 'Freebies News'}
          </span>
        </Link>

        {freeGamesLoading ? (
          <div aria-label={lang === 'ar' ? 'جارٍ تحميل الأخبار' : 'Loading free games news'} className="flex min-w-0 flex-1 gap-2 overflow-hidden">
            {[0, 1, 2].map((item) => (
              <span key={item} className="pf-skeleton h-9 min-w-[120px] flex-1 rounded-lg" />
            ))}
          </div>
        ) : newsItems.length > 0 ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto scrollbar-none">
            {newsItems.map((item) => {
              const date = formatOfferDate(item.date, lang);
              return (
                <Link
                  key={item.id}
                  to="/free-games"
                  className="flex min-w-0 max-w-[220px] shrink-0 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 py-2 text-xs transition hover:border-[var(--accent)]"
                >
                  <span className={`shrink-0 font-bold ${item.kind === 'free-now' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}>
                    {item.kind === 'free-now' ? (lang === 'ar' ? 'مجاناً' : 'FREE') : (lang === 'ar' ? 'قريباً' : 'SOON')}
                  </span>
                  <span className="min-w-0 truncate text-[var(--text-primary)]">{item.title}</span>
                  {date && <span className="shrink-0 rounded-full bg-[var(--surface-container-high)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">{date}</span>}
                </Link>
              );
            })}
          </div>
        ) : (
          <Link to="/free-games" className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
            {lang === 'ar' ? 'اكتشف أحدث الألعاب المجانية والعروض القادمة' : 'Explore current giveaways and upcoming free games'}
          </Link>
        )}
      </div>}
    </section>
  );
};
