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
  imageWidth?: number;
  showPlaceholder?: boolean;
}

function isSaveDataEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return (
    connection?.saveData === true ||
    connection?.effectiveType === '2g' ||
    connection?.effectiveType === 'slow-2g'
  );
}

function getOptimizedImageUrl(source: string, width: number): string {
  if (source.startsWith('data:')) return source;
  try {
    const url = new URL(source);
    const host = url.hostname.toLowerCase();
    if (host === 'imgs.crazygames.com') {
      const sourceWidth = Number(url.searchParams.get('width'));
      const sourceHeight = Number(url.searchParams.get('height'));
      url.searchParams.set('width', String(width));
      if (sourceWidth > 0 && sourceHeight > 0) {
        url.searchParams.set('height', String(Math.max(1, Math.round(width * sourceHeight / sourceWidth))));
      }
      url.searchParams.set('quality', '78');
      url.searchParams.set('format', 'auto');
    } else if (host === 'img.poki-cdn.com') {
      const match = url.pathname.match(/^(.*\/cdn-cgi\/image\/)([^/]+)(\/.*)$/);
      if (match) {
        const options = new Map(
          match[2].split(',').map((item) => {
            const [key, value] = item.split('=');
            return [key, value ?? ''];
          })
        );
        const sourceWidth = Number(options.get('width'));
        const sourceHeight = Number(options.get('height'));
        options.set('q', '76');
        options.set('width', String(width));
        if (sourceWidth > 0 && sourceHeight > 0) {
          options.set('height', String(Math.max(1, Math.round(width * sourceHeight / sourceWidth))));
        }
        options.set('f', 'auto');
        url.pathname = `${match[1]}${Array.from(options, ([key, value]) => `${key}=${value}`).join(',')}${match[3]}`;
      }
    } else if (
      host.endsWith('.supabase.co') &&
      url.pathname.includes('/storage/v1/object/public/')
    ) {
      url.pathname = url.pathname.replace(
        '/storage/v1/object/public/',
        '/storage/v1/render/image/public/'
      );
      url.searchParams.set('width', String(width));
      url.searchParams.set('quality', '78');
    }
    return url.toString();
  } catch {
    return source;
  }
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
  imageWidth = 640,
  showPlaceholder = false,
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
  const deliveredSrc = useMemo(
    () => getOptimizedImageUrl(currentSrc, imageWidth),
    [currentSrc, imageWidth]
  );
  const loaded = loadedSource === deliveredSrc;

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
    if (deliveredSrc.startsWith('data:')) {
      setLoadedSource(deliveredSrc);
      return;
    }
    const timeout = window.setTimeout(() => setTimedOut(true), 3500);
    return () => window.clearTimeout(timeout);
  }, [deliveredSrc, inViewport, loaded]);

  const timeoutFallback =
    tier === 0 && fallbackSrc && fallbackSrc !== src ? fallbackSrc : smartFallback;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[var(--surface-container-high)]"
    >
      {!loaded && !timedOut && !deliveredSrc.startsWith('data:') && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 z-0 ${
            isSaveDataEnabled() ? 'bg-[var(--surface-container-high)]' : 'pf-skeleton'
          }`}
        />
      )}
      {showPlaceholder && !loaded && (
        <img
          src={smartFallback}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {!loaded && timedOut && !deliveredSrc.startsWith('data:') && (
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
        src={deliveredSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={loading}
        {...fetchPriorityAttributes}
        decoding="async"
        onLoad={() => {
          setLoadedSource(deliveredSrc);
          setTimedOut(false);
        }}
        onError={handleError}
        className={`relative z-10 ${className} ${
          deliveredSrc.startsWith('data:') || loaded ? 'opacity-100' : 'opacity-0'
        } transition-opacity duration-200`}
        sizes={imageWidth >= 1000 ? '100vw' : '(max-width: 768px) 100vw, 33vw'}
      />
    </div>
  );
};
