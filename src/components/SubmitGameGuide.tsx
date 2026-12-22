import React from 'react';
import type { GameSubmissionPlatform } from '../types';
import { getSubmitGameGuideFields, type SubmitGameGuideCopy } from '../utils/submitGameGuide';

export const SubmitGameGuide: React.FC<{
  guide: SubmitGameGuideCopy;
  platform: GameSubmissionPlatform;
}> = ({ guide, platform }) => {
  const fields = getSubmitGameGuideFields(guide, platform);

  return (
    <details className="min-w-0 overflow-hidden rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm font-bold text-[var(--text-primary)] marker:text-[var(--accent)]">
        {guide.toggleLabel}
      </summary>
      <div className="space-y-3 border-t border-[var(--border-hairline)] p-3 sm:p-4">
        <p className="text-xs leading-5 text-[var(--text-secondary)]">{guide.intro}</p>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          {fields.map((field) => (
            <article key={field.label} className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
              <h4 className="text-sm font-bold text-[var(--text-primary)]">{field.label}</h4>
              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{field.description}</p>
              <p className="mt-2 flex min-w-0 flex-wrap items-baseline gap-1 text-xs">
                <span className="shrink-0 font-semibold text-[var(--accent)]">{guide.exampleLabel}:</span>
                <bdi dir={field.direction === 'ltr' || field.direction === 'rtl' || field.direction === 'auto' ? field.direction : 'auto'} className="min-w-0 break-words font-mono text-[var(--text-primary)]">{field.example}</bdi>
              </p>
            </article>
          ))}
        </div>
        <p className="break-words rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 text-xs leading-5 text-[var(--text-secondary)]">
          {guide.reviewNote}
        </p>
      </div>
    </details>
  );
};