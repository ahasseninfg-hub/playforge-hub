import React, { useEffect, useId, useRef, useState } from 'react';
import { ClipboardPaste, ImagePlus, Loader2 } from 'lucide-react';
import {
  extractImageFilesFromClipboardItems,
  extractImageFilesFromTransfer,
  type ClipboardImagePurpose,
} from '../utils/clipboardImage';

interface PasteImageZoneProps {
  purpose: ClipboardImagePurpose;
  isArabic: boolean;
  onFiles: (files: File[]) => void;
  onFocusTarget?: () => void;
  disabled?: boolean;
  uploading?: boolean;
  multiple?: boolean;
  count?: number;
  maxFiles?: number;
  onLimitExceeded?: (overflowCount: number) => void;
}

export const PasteImageZone: React.FC<PasteImageZoneProps> = ({
  purpose,
  isArabic,
  onFiles,
  onFocusTarget,
  disabled = false,
  uploading = false,
  multiple = false,
  count = 0,
  maxFiles,
  onLimitExceeded,
}) => {
  const inputId = useId();
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dragging, setDragging] = useState(false);
  const [flash, setFlash] = useState(false);
  const [clipboardBusy, setClipboardBusy] = useState(false);
  const [status, setStatus] = useState('');

  const text = (ar: string, en: string) => isArabic ? ar : en;
  const isDisabled = disabled || uploading;
  const isCover = purpose === 'cover';
  const heading = isCover ? text('رفع صورة أو لقطة شاشة', 'Upload cover image') : text('لقطات الشاشة', 'Screenshots');
  const instruction = isCover
    ? text('اضغط لاختيار صورة، أو اسحبها هنا، أو اضغط Ctrl+V', 'Choose or drop a cover, or press Ctrl+V')
    : text('اضغط لاختيار صور، أو اسحبها هنا، أو اضغط Ctrl+V', 'Choose or drop screenshots, or press Ctrl+V');

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  const acceptFiles = (files: File[]) => {
    if (files.length === 0 || isDisabled) return;
    const available = maxFiles === undefined ? files.length : Math.max(0, maxFiles - count);
    const accepted = files.slice(0, Math.min(available, isCover ? 1 : files.length));
    const rejected = files.length - accepted.length;
    if (rejected > 0) onLimitExceeded?.(rejected);
    if (accepted.length === 0) {
      if (maxFiles !== undefined) setStatus(text('تم الوصول إلى الحد الأقصى للصور.', 'The image limit has been reached.'));
      return;
    }
    setStatus(text('تم استلام الصورة، جارٍ تجهيزها.', 'Image received and processing started.'));
    setFlash(true);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(false), 850);
    onFiles(accepted);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const files = extractImageFilesFromTransfer(event.clipboardData, purpose);
    if (files.length === 0) return;
    event.preventDefault();
    if (isDisabled) {
      event.stopPropagation();
      return;
    }
    onFocusTarget?.();
    acceptFiles(files);
  };

  const pasteFromClipboard = async () => {
    onFocusTarget?.();
    setStatus('');
    if (!navigator.clipboard?.read) {
      setStatus(text('الحافظة غير متاحة؛ اضغط Ctrl+V داخل هذه المنطقة.', 'Clipboard access is unavailable; press Ctrl+V in this area.'));
      return;
    }
    setClipboardBusy(true);
    try {
      const items = await navigator.clipboard.read();
      const files = await extractImageFilesFromClipboardItems(items, purpose);
      if (files.length === 0) {
        setStatus(text('لم تُعثر على صورة مدعومة؛ جرّب Ctrl+V.', 'No supported image found; try Ctrl+V.'));
      } else {
        acceptFiles(files);
      }
    } catch {
      setStatus(text('تعذّر الوصول إلى الحافظة؛ اضغط Ctrl+V داخل هذه المنطقة.', 'Clipboard permission was denied; press Ctrl+V in this area.'));
    } finally {
      setClipboardBusy(false);
    }
  };

  const handleInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    acceptFiles(Array.from(event.currentTarget.files ?? []));
    event.currentTarget.value = '';
    onFocusTarget?.();
  };

  return (
    <div
      tabIndex={0}
      data-image-paste-zone={purpose}
      onFocus={onFocusTarget}
      onPaste={handlePaste}
      onDragOver={(event) => { event.preventDefault(); if (!isDisabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (isDisabled) return;
        onFocusTarget?.();
        acceptFiles(extractImageFilesFromTransfer(event.dataTransfer, purpose));
      }}
      aria-label={heading}
      className={`min-w-0 rounded-xl border border-dashed p-3 transition ${dragging ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border-strong)] bg-[var(--surface-container)]'} ${flash ? 'ring-2 ring-[var(--accent)]' : ''} focus:outline-none focus:ring-2 focus:ring-[var(--accent)]`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ImagePlus aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span className="min-w-0 flex-1 text-xs font-semibold text-[var(--text-primary)]">{instruction}</span>
        <label htmlFor={inputId} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)]">
          {heading}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple={multiple}
          disabled={isDisabled}
          onChange={handleInput}
          className="sr-only"
        />
        <button
          type="button"
          disabled={isDisabled || clipboardBusy}
          onClick={() => void pasteFromClipboard()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          {clipboardBusy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <ClipboardPaste aria-hidden="true" className="h-4 w-4" />}
          {text('لصق من الحافظة', 'Paste from Clipboard')}
        </button>
        {maxFiles !== undefined && (
          <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]" dir="ltr">
            {count} / {maxFiles}
          </span>
        )}
      </div>
      {status && <p role="status" aria-live="polite" className="mt-2 break-words text-xs text-[var(--text-secondary)]">{status}</p>}
    </div>
  );
};

export const ImagePasteTargetSwitcher: React.FC<{
  target: ClipboardImagePurpose;
  isArabic: boolean;
  onChange: (target: ClipboardImagePurpose) => void;
}> = ({ target, isArabic, onChange }) => (
  <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label={isArabic ? 'وجهة لصق الصورة' : 'Image paste destination'}>
    <span className="text-xs font-medium text-[var(--text-secondary)]">{isArabic ? 'لصق Ctrl+V إلى:' : 'Ctrl+V pastes to:'}</span>
    {(['cover', 'screenshot'] as const).map((value) => (
      <button
        key={value}
        type="button"
        aria-pressed={target === value}
        onClick={() => onChange(value)}
        className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${target === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}
      >
        {value === 'cover' ? (isArabic ? 'الغلاف' : 'Cover') : (isArabic ? 'لقطات الشاشة' : 'Screenshots')}
      </button>
    ))}
  </div>
);