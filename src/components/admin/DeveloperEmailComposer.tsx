import React from 'react';
import { WandSparkles } from 'lucide-react';
import type { FeaturedDeveloperEmailPreview, FeaturedEmailLanguage } from '../../utils/featuredDeveloperGames';

export interface DeveloperEmailComposerCopy {
  sendNotification: string;
  emailLanguage: string;
  english: string;
  arabic: string;
  customNote: string;
  customNotePlaceholder: string;
  characterCount: string;
  polishPreview: string;
  polishing: string;
  previewSubject: string;
  previewBody: string;
  editPreviewNote: string;
  aiFallback: string;
  restoreOriginalNote?: string;
}

export const DeveloperEmailComposer: React.FC<{
  isArabic: boolean;
  copy: DeveloperEmailComposerCopy;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  language: FeaturedEmailLanguage;
  onLanguageChange: (language: FeaturedEmailLanguage) => void;
  customNote: string;
  onCustomNoteChange: (note: string) => void;
  preview: FeaturedDeveloperEmailPreview | null;
  previewSubject: string;
  onPreviewSubjectChange: (subject: string) => void;
  previewNote: string;
  onPreviewNoteChange: (note: string) => void;
  previewLoading: boolean;
  onPreview: () => void;
  noteLabel?: string;
  previewToLabel?: string;
  previewReplyToLabel?: string;
  previewTo?: string;
  previewReplyTo?: string;
  originalPreviewNote?: string;
  previewDisabled?: boolean;
  controlsEnabled?: boolean;
}> = ({
  isArabic,
  copy,
  enabled,
  onEnabledChange,
  language,
  onLanguageChange,
  customNote,
  onCustomNoteChange,
  preview,
  previewSubject,
  onPreviewSubjectChange,
  previewNote,
  onPreviewNoteChange,
  previewLoading,
  onPreview,
  noteLabel,
  previewToLabel,
  previewReplyToLabel,
  previewTo,
  previewReplyTo,
  originalPreviewNote,
  previewDisabled = false,
  controlsEnabled = true,
}) => (
  <section dir={isArabic ? 'rtl' : 'ltr'} className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
    <label className="flex min-w-0 cursor-pointer items-start gap-3 text-sm font-semibold text-slate-200">
      <input type="checkbox" checked={enabled} onChange={(event) => onEnabledChange(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500" />
      <span>{copy.sendNotification}</span>
    </label>
    {enabled && controlsEnabled && (
      <div className="mt-4 space-y-4">
        <fieldset>
          <legend className="mb-2 text-xs font-bold text-slate-300">{copy.emailLanguage}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['en', 'ar'] as const).map((value) => (
              <button key={value} type="button" aria-pressed={language === value} onClick={() => onLanguageChange(value)} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition ${language === value ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-black/20 text-slate-300 hover:border-violet-400/30'}`} dir={value === 'ar' ? 'rtl' : 'ltr'}>
                {value === 'ar' ? copy.arabic : copy.english}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block text-xs font-bold text-slate-300">
          {noteLabel ?? copy.customNote}
          <textarea value={customNote} maxLength={500} onChange={(event) => onCustomNoteChange(event.target.value)} rows={3} placeholder={copy.customNotePlaceholder} className="mt-2 min-h-20 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-base font-normal leading-6 text-white placeholder:text-slate-500 sm:text-sm" />
          <span className="mt-1 block text-end text-[10px] font-medium text-slate-500" dir="ltr">{copy.characterCount.replace('{count}', String(customNote.length))}</span>
        </label>
        <button type="button" disabled={previewLoading || previewDisabled} onClick={onPreview} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 text-xs font-bold text-violet-100 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-50">
          <WandSparkles className="h-4 w-4" />{previewLoading ? copy.polishing : copy.polishPreview}
        </button>
        {preview && (
          <div className="space-y-3 rounded-xl border border-violet-400/20 bg-violet-950/20 p-3 sm:p-4">
            {preview.fallbackUsed && <p role="status" className="rounded-lg border border-amber-300/15 bg-amber-400/5 px-3 py-2 text-xs leading-5 text-amber-100">{copy.aiFallback}</p>}
            {previewTo && <div className="space-y-1 text-[11px] text-slate-400">
              <p>{previewToLabel}: <bdi dir="ltr" className="font-semibold text-slate-200">{previewTo}</bdi></p>
              {previewReplyTo && <p>{previewReplyToLabel}: <bdi dir="ltr" className="font-semibold text-slate-200">{previewReplyTo}</bdi></p>}
            </div>}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wide text-violet-200">
                {copy.previewSubject}
                <input value={previewSubject} maxLength={250} onChange={(event) => onPreviewSubjectChange(event.target.value)} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-black/20 px-3 text-base font-semibold normal-case tracking-normal text-white sm:text-sm" />
              </label>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-violet-200">{copy.previewBody}</p>
              <pre dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 whitespace-pre-wrap break-words font-sans text-xs leading-6 text-slate-200">{`${preview.bodyBeforeNote}${previewNote ? `${previewNote}\n` : ''}${preview.bodyAfterNote}`}</pre>
            </div>
            <label className="block text-xs font-bold text-slate-300">
              {copy.editPreviewNote}
              <textarea value={previewNote} maxLength={1200} onChange={(event) => onPreviewNoteChange(event.target.value)} rows={2} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-2 min-h-16 w-full resize-y rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-base font-normal leading-6 text-white sm:text-sm" />
            </label>
            {originalPreviewNote !== undefined && previewNote !== originalPreviewNote && <button type="button" onClick={() => onPreviewNoteChange(originalPreviewNote)} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-violet-200 underline decoration-violet-400/30 underline-offset-2 hover:text-violet-100">{copy.restoreOriginalNote ?? 'Restore original note'}</button>}
          </div>
        )}
      </div>
    )}
  </section>
);