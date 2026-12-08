import React from 'react';

interface SkeletonCardProps {
  aspect?: 'arcade' | 'vault';
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({ aspect = 'arcade' }) => (
  <div className="space-y-2.5">
    <div
      className={`pf-skeleton rounded-[var(--radius-md)] border border-[var(--border-hairline)] ${
        aspect === 'vault' ? 'aspect-[3/4]' : 'aspect-[16/9]'
      }`}
    />
    <div className="space-y-1.5 pt-0.5">
      <div className="pf-skeleton h-4 w-3/4 rounded" />
      <div className="pf-skeleton h-3 w-1/2 rounded" />
    </div>
  </div>
);
