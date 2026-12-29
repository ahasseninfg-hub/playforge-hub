import React from 'react';
import { ChevronDown } from 'lucide-react';
import {
  getUnifiedCategoryLabel,
  normalizeUnifiedCategory,
  UNIFIED_CATEGORIES,
  type UnifiedCategoryKey,
  type UnifiedCategoryLanguage,
} from '../utils/unifiedCategories';

export const UnifiedCategorySelect: React.FC<{
  value: string;
  language: UnifiedCategoryLanguage;
  onChange: (value: UnifiedCategoryKey | 'all') => void;
  ariaLabel: string;
  includeAll?: boolean;
  allLabel?: string;
  className?: string;
}> = ({ value, language, onChange, ariaLabel, includeAll = false, allLabel, className = '' }) => {
  const selectedValue = includeAll && value === 'all' ? 'all' : normalizeUnifiedCategory(value);

  return <div className={`relative min-w-0 ${className}`}>
    <select
      aria-label={ariaLabel}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      value={selectedValue}
      onChange={(event) => onChange(event.target.value as UnifiedCategoryKey | 'all')}
      className="min-h-11 w-full appearance-none rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2 ps-3 pe-10 text-base text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none sm:text-sm"
    >
      {includeAll && <option value="all">{allLabel ?? (language === 'ar' ? 'كل التصنيفات' : 'All categories')}</option>}
      {UNIFIED_CATEGORIES.map(({ key }) => <option key={key} value={key}>{getUnifiedCategoryLabel(key, language)}</option>)}
    </select>
    <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
  </div>;
};