import React, { useEffect, useMemo, useRef, useState } from 'react';
import { generateSmartGameCover } from '../utils/smartGameCoverGenerator';

interface GameCoverImageProps {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  title?: string;
  description?: string;
  genre?: string;
  tags?: string[];
  className?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}

/**
 * 3-tier resilient artwork renderer with smooth shimmer skeleton:
 * 1. Primary verified URL (Steam CDN / official OG artwork / custom upload)
 * 2. Optional secondary fallback URL
 * 3. Zero-failure smart themed procedural artwork poster (never broken/blank)
 */
export const GameCoverImage: React.FC<GameCoverImageProps> = ({
  src,
  fallbackSrc,
  alt,
  title,
  description,
  genre,
  tags,
  className = 'h-full w-full object-cover',
  loading = 'lazy',
  fetchPriority = 'auto',
}) => {
  const smartFallback = useMemo(
    () =>
      generateSmartGameCover({
        title: title || alt,
        description,
        genre,
        tags,
      }),
    [title, alt, description, genre, tags]
  );

  const [tier, setTier] = useState<0 | 1 | 2>(() => {
    if (src && src.trim().length > 0) return 0;
    if (fallbackSrc && fallbackSrc.trim().length > 0) return 1;
    return 2;
  });
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [inViewport, setInViewport] = useState(loading === 'eager');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTimedOut(false);
    if (src && src.trim().length > 0) setTier(0);
    else if (fallbackSrc && fallbackSrc.trim().length > 0) setTier(1);
    else setTier(2);
    setInViewport(loading === 'eager');
  }, [src, fallbackSrc, loading]);

  const currentSrc =
    tier === 0 && src
      ? src
      : tier <= 1 && fallbackSrc
      ? fallbackSrc
      : smartFallback;
  const loaded = loadedSource === currentSrc;

  const handleError = () => {
    if (tier === 0 && fallbackSrc && fallbackSrc !== src) {
      setTier(1);
    } else if (tier < 2) {
      setTier(2);
    }
  };

  const fetchPriorityAttributes =
    fetchPriority === 'auto'
      ? {}
      : ({ fetchpriority: fetchPriority } as Record<string, string>);

  useEffect(() => {
    if (loading === 'eager') {
      setInViewport(true);
      return;
    }

    setInViewport(false);
    const container = containerRef.current;
    if (!container) return;
    if (!('IntersectionObserver' in window)) {
      setInViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px' }
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [loading, src, fallbackSrc]);

  useEffect(() => {
    if (loaded || !inViewport) return;
    if (currentSrc.startsWith('data:')) {
      setLoadedSource(currentSrc);
      return;
    }
    const timeout = window.setTimeout(() => setTimedOut(true), 3500);
    return () => window.clearTimeout(timeout);
  }, [currentSrc, inViewport, loaded]);

  const timeoutFallback =
    tier === 0 && fallbackSrc && fallbackSrc !== src ? fallbackSrc : smartFallback;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[var(--surface-container-high)]"
    >
      {!loaded && !timedOut && !currentSrc.startsWith('data:') && (
        <div aria-hidden="true" className="pf-skeleton absolute inset-0 z-0" />
      )}
      {!loaded && timedOut && !currentSrc.startsWith('data:') && (
        <img
          src={timeoutFallback}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <img
        src={currentSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={loading}
        {...fetchPriorityAttributes}
        decoding="async"
        onLoad={() => {
          setLoadedSource(currentSrc);
          setTimedOut(false);
        }}
        onError={handleError}
        className={`relative z-10 ${className} ${
          currentSrc.startsWith('data:') || loaded ? 'opacity-100' : 'opacity-0'
        } transition-opacity duration-200`}
      />
    </div>
  );
};
