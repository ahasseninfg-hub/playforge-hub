import React, { useEffect, useState } from 'react';
import { Gamepad2, Loader2, X } from 'lucide-react';
import { PasteImageZone } from './PasteImageZone';
import { formatCompressionStats } from '../utils/clipboardImage';
import { isSafeAdminCoverUrl, validateAdminCoverFile } from '../utils/adminCoverUpload';

export interface AdminCoverCompression {
  originalSize: number;
  compressedSize: number;
  savingsPercent: number;
}

interface AdminCoverImageFieldProps {
  value: string;
  onChange: (value: string) => void;
  onUpload: (file: File) => Promise<void>;
  isArabic: boolean;
  uploading?: boolean;
  error?: string | null;
  compression?: AdminCoverCompression | null;
  onFocusTarget?: () => void;
}

export const AdminCoverImageField: React.FC<AdminCoverImageFieldProps> = ({
  value,
  onChange,
  onUpload,
  isArabic,
  uploading = false,
  error,
  compression,
  onFocusTarget,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const text = (ar: string, en: string) => isArabic ? ar : en;

  useEffect(() => { setImageFailed(false); }, [value]);

  const selectImage = async (file?: File | null) => {
    if (!file) return;
    const validation = validateAdminCoverFile(file);
    if (validation) {
      setFileError(validation === 'too_large'
        ? text('يجب ألا يتجاوز حجم الصورة 20 ميغابايت قبل الضغط.', 'Images must be smaller than 20 MB before compression.')
        : validation === 'empty_file'
          ? text('ملف الصورة فارغ.', 'The selected image is empty.')
          : text('اختر صورة PNG أو JPEG أو WebP أو GIF.', 'Choose a PNG, JPEG, WebP, or GIF image.'));
      return;
    }
    setFileError(null);
    await onUpload(file);
  };

  const coverIsSafe = value.trim() !== '' && isSafeAdminCoverUrl(value);

  return <section className="min-w-0 space-y-2" aria-label={text('إعداد صورة الغلاف', 'Cover image controls')}>
    <label className="block text-xs font-semibold">
      {text('رابط صورة الغلاف (HTTPS)', 'Cover image URL (HTTPS)')}
      <input
        dir="ltr"
        type="url"
        value={value}
        onChange={(event) => { onChange(event.target.value); setImageFailed(false); setFileError(null); }}
        placeholder="https://…"
        inputMode="url"
        className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base text-[var(--text-primary)] sm:text-sm"
      />
    </label>

    <PasteImageZone
      purpose="cover"
      isArabic={isArabic}
      onFiles={(files) => { void selectImage(files[0]); }}
      onFocusTarget={onFocusTarget}
      uploading={uploading}
      maxFiles={1}
      onLimitExceeded={() => setFileError(text('يمكن اختيار صورة غلاف واحدة فقط.', 'Choose one cover image at a time.'))}
    />

    <div className="flex min-h-28 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">
      {coverIsSafe && !imageFailed
        ? <img src={value} alt={text('معاينة غلاف اللعبة', 'Game cover preview')} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="max-h-48 w-full object-contain" />
        : <div className="flex min-h-28 flex-col items-center justify-center gap-2 p-3 text-center text-violet-200"><Gamepad2 aria-hidden="true" className="h-8 w-8" /><span className="text-xs">{text('معاينة الغلاف ستظهر هنا', 'Cover preview appears here')}</span></div>}
    </div>

    {value && <button type="button" onClick={() => { onChange(''); setImageFailed(false); setFileError(null); }} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]">
      <X aria-hidden="true" className="h-4 w-4" />{text('إزالة الصورة', 'Remove image')}
    </button>}

    {uploading && <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />{text('جارٍ ضغط الصورة ورفعها...', 'Compressing and uploading image...')}</p>}
    {compression && <p className="text-xs font-semibold text-[var(--accent)]">{text('الحجم بعد الضغط', 'Compressed')}: <bdi dir="ltr" className="inline-block text-left tabular-nums">{formatCompressionStats(compression.originalSize, compression.compressedSize)}</bdi></p>}
    {(fileError || error) && <p role="alert" className="break-words text-sm font-medium text-rose-500">{fileError || error}</p>}
  </section>;
};