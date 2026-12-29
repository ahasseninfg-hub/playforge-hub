import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface MobileGameMediaProps {
  src?: string | null;
  title: string;
  alt?: string;
  frameClassName?: string;
  imageClassName?: string;
  loading?: 'lazy' | 'eager';
  framing?: 'cover' | 'icon';
  children?: React.ReactNode;
}

export const MobileGameMedia: React.FC<MobileGameMediaProps> = ({
  src,
  title,
  alt = '',
  frameClassName = 'relative aspect-[16/10] w-full overflow-hidden',
  imageClassName = '',
  loading = 'lazy',
  framing = 'cover',
  children,
}) => {
  const [failed, setFailed] = useState(false);
  const imageFrameClass = framing === 'icon'
    ? 'absolute start-1/2 top-1/2 aspect-square h-[calc(100%-0.75rem)] w-auto max-w-[calc(100%-0.75rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl object-contain'
    : 'absolute inset-0 h-full w-full object-cover object-center';

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-violet-950/80 via-slate-950 to-indigo-950 ${frameClassName}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          title={title}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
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