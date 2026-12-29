import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface MobileGameMediaProps {
  src?: string | null;
  title: string;
  alt?: string;
  frameClassName?: string;
  imageClassName?: string;
  loading?: 'lazy' | 'eager';
  children?: React.ReactNode;
}

export const MobileGameMedia: React.FC<MobileGameMediaProps> = ({
  src,
  title,
  alt = '',
  frameClassName = 'relative aspect-[16/10] w-full overflow-hidden',
  imageClassName = '',
  loading = 'lazy',
  children,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div className={`relative block overflow-hidden bg-[#150f29] ${frameClassName}`}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          title={title}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`absolute inset-0 block h-full w-full max-w-none object-cover object-center ${imageClassName}`}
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