import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface MobileGameMediaProps {
  src?: string | null;
  title: string;
  alt?: string;
  frameClassName?: string;
  imageClassName?: string;
  loading?: 'lazy' | 'eager';
  framing?: 'auto' | 'icon';
  children?: React.ReactNode;
}

export const MobileGameMedia: React.FC<MobileGameMediaProps> = ({
  src,
  title,
  alt = '',
  frameClassName = 'relative aspect-[16/10] w-full overflow-hidden',
  imageClassName = '',
  loading = 'lazy',
  framing = 'auto',
  children,
}) => {
  const [failed, setFailed] = useState(false);
  const [isBanner, setIsBanner] = useState(false);
  const imageFrameClass = isBanner && framing === 'auto'
    ? 'absolute inset-0 h-full w-full object-cover'
    : 'absolute start-1/2 top-1/2 aspect-square h-[calc(100%-0.75rem)] w-auto max-w-[calc(100%-0.75rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl object-contain';

  useEffect(() => {
    setFailed(false);
    setIsBanner(false);
  }, [src]);

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-violet-950/80 via-slate-950 to-indigo-950 ${frameClassName}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.16),transparent_68%)]" />
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          title={title}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            if (framing === 'auto') setIsBanner(event.currentTarget.naturalWidth / Math.max(1, event.currentTarget.naturalHeight) > 1.2);
          }}
          onError={() => setFailed(true)}
          className={`${imageFrameClass} ${imageClassName}`}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-violet-200/75">
          <Smartphone aria-hidden="true" className="h-8 w-8" />
        </div>
      )}
      {children}
    </div>
  );
};