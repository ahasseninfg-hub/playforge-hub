import React from 'react';
import type { ControlBinding, DifficultyLevel, GameControl } from '../types';
import { formatPlaytimeLabel } from '../utils/formatPlaytimeLabel';
import { legacyBindingsToOptionalControls } from '../utils/gameDetails';

export const GameDetailsCard: React.FC<{
  controls?: GameControl[] | null;
  legacyControls?: ControlBinding[];
  difficulty?: DifficultyLevel | null;
  estimatedDuration?: string | null;
  isArabic: boolean;
}> = ({ controls, legacyControls = [], difficulty, estimatedDuration, isArabic }) => {
  const displayedControls = controls !== undefined && controls !== null ? controls : legacyBindingsToOptionalControls(legacyControls);
  const duration = estimatedDuration?.trim() ?? '';
  if (displayedControls.length === 0 && !difficulty && !duration) return null;

  const text = (ar: string, en: string) => isArabic ? ar : en;
  const difficultyLabel = difficulty === 'Easy' ? text('سهل', 'Easy')
    : difficulty === 'Medium' ? text('متوسط', 'Medium')
      : difficulty === 'Hard' ? text('صعب', 'Hard')
        : difficulty === 'Variable' ? text('متغيرة', 'Variable')
          : '';
  const heading = displayedControls.length > 0
    ? text('عارض أزرار التحكم', 'Controls')
    : text('معلومات سريعة', 'Quick Info');
  const durationIsNumericRange = /\d\s*[-–]\s*\d/.test(duration);

  return <section aria-label={heading} className="theme-surface rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
    <h2 className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]">{heading}</h2>
    {displayedControls.length > 0 && <div className="space-y-3">
      {displayedControls.map((control, index) => <div key={`${control.key}-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
        <kbd dir="ltr" className="font-mono-tabular shrink-0 rounded border border-[var(--border-strong)] bg-[var(--surface-container)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]">{control.key}</kbd>
        <span className="text-end text-xs font-medium text-[var(--text-secondary)]">{isArabic ? control.actionAr || control.action : control.action}</span>
      </div>)}
    </div>}
    {(difficultyLabel || duration) && <dl className={`${displayedControls.length ? 'mt-5 border-t border-[var(--border-hairline)] pt-2' : ''} divide-y divide-[var(--border-hairline)] text-xs`}>
      {difficultyLabel && <div className="flex items-center justify-between gap-3 py-2.5"><dt className="text-[var(--text-secondary)]">{text('الصعوبة', 'Difficulty')}</dt><dd className="font-semibold text-[var(--text-primary)]">{difficultyLabel}</dd></div>}
      {duration && <div className="flex items-center justify-between gap-3 py-2.5"><dt className="text-[var(--text-secondary)]">{text('المدة التقديرية', 'Estimated duration')}</dt><dd dir={durationIsNumericRange ? 'ltr' : 'auto'} className={`font-mono-tabular font-semibold text-[var(--text-primary)] ${durationIsNumericRange ? 'tabular-nums' : ''}`}>{formatPlaytimeLabel(duration, isArabic ? 'ar' : 'en')}</dd></div>}
    </dl>}
  </section>;
};