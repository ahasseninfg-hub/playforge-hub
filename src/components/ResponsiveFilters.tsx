import React, { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

export function countActiveFilters(values: readonly unknown[]): number {
  return values.reduce<number>((count, value) => {
    if (typeof value === 'boolean') return count + Number(value);
    if (typeof value === 'string') return count + Number(value !== '' && value !== 'all' && value !== 'ALL');
    return count + Number(value !== null && value !== undefined);
  }, 0);
}

export function toggleFilterExpansion(expanded: boolean): boolean {
  return !expanded;
}

export function getFilterDisclosureState(id: string, expanded: boolean): { expanded: boolean; controls: string } {
  return { expanded, controls: id };
}

interface ResponsiveFiltersProps {
  id: string;
  activeCount: number;
  isArabic: boolean;
  children: React.ReactNode;
  className?: string;
}

export const ResponsiveFilters: React.FC<ResponsiveFiltersProps> = ({
  id,
  activeCount,
  isArabic,
  children,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);
  const disclosure = getFilterDisclosureState(id, expanded);

  return (
    <section className={className}>
      <button
        type="button"
        aria-expanded={disclosure.expanded}
        aria-controls={disclosure.controls}
        onClick={() => setExpanded(toggleFilterExpansion)}
        className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)] md:hidden"
      >
        <SlidersHorizontal aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" />
        <span>{isArabic ? 'تصفية وفرز' : 'Filters & Sort'}</span>
        <span aria-label={isArabic ? `${activeCount} فلاتر مفعّلة` : `${activeCount} active filters`} className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--accent-soft)] px-1.5 text-xs font-bold text-[var(--accent)]">
          {activeCount}
        </span>
      </button>
      <div id={id} className={`${expanded ? 'block' : 'hidden'} md:block`}>
        {children}
      </div>
    </section>
  );
};