import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export function getPaginationPages(currentPage: number, pageCount: number): Array<number | 'ellipsis'> {
  const total = Math.max(1, Math.floor(pageCount));
  const current = Math.min(Math.max(1, Math.floor(currentPage)), total);
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis', total];
  if (current >= total - 2) return [1, 'ellipsis', total - 3, total - 2, total - 1, total];
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

interface ResponsivePaginationProps {
  page: number;
  pageCount: number;
  isArabic: boolean;
  label: string;
  onPageChange: (page: number) => void;
}

export const ResponsivePagination: React.FC<ResponsivePaginationProps> = ({ page, pageCount, isArabic, label, onPageChange }) => {
  const pages = getPaginationPages(page, pageCount);
  const previous = isArabic ? 'السابق' : 'Previous';
  const next = isArabic ? 'التالي' : 'Next';

  return (
    <nav aria-label={label} className="mt-7 flex min-w-0 items-center justify-center gap-2 sm:gap-3">
      <button type="button" aria-label={previous} disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:px-3">
        <ArrowLeft aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" /><span className="hidden sm:inline">{previous}</span>
      </button>
      <span className="font-mono-tabular text-xs text-[var(--text-secondary)] sm:hidden">{isArabic ? `صفحة ${page} / ${pageCount}` : `Page ${page} / ${pageCount}`}</span>
      <div className="hidden items-center gap-1 sm:flex" aria-label={isArabic ? `صفحة ${page} من ${pageCount}` : `Page ${page} of ${pageCount}`}>
        {pages.map((item, index) => item === 'ellipsis' ? (
          <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1 text-[var(--text-tertiary)]">…</span>
        ) : (
          <button key={item} type="button" aria-label={isArabic ? `الصفحة ${item}` : `Page ${item}`} aria-current={page === item ? 'page' : undefined} onClick={() => onPageChange(item)} className={`min-h-11 min-w-11 rounded-lg border text-xs font-semibold ${page === item ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>
            {item}
          </button>
        ))}
      </div>
      <button type="button" aria-label={next} disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:px-3">
        <span className="hidden sm:inline">{next}</span><ArrowRight aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
      </button>
    </nav>
  );
};