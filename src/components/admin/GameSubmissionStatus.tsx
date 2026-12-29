import React from 'react';

export const PendingSubmissionsBadge: React.FC<{
  count: number | null;
  countError: boolean;
  isArabic: boolean;
}> = ({ count, countError, isArabic }) => {
  if ((count === 0 || count === null) && !countError) return null;
  const label = countError || count === null ? '!' : count > 99 ? '99+' : String(count);
  const accessibleLabel = countError || count === null
    ? isArabic ? 'تعذر تحميل عدد الطلبات' : 'Pending submission count unavailable'
    : isArabic ? `${count} طلبات قيد المراجعة` : `${count} pending submissions`;
  return <span aria-label={accessibleLabel} title={accessibleLabel} className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-slate-950">{label}</span>;
};

export const PendingPromotionRequestsBadge: React.FC<{
  count: number | null;
  countError: boolean;
  isArabic: boolean;
}> = ({ count, countError, isArabic }) => {
  if ((count === 0 || count === null) && !countError) return null;
  const label = countError || count === null ? '!' : count > 99 ? '99+' : String(count);
  const accessibleLabel = countError || count === null
    ? isArabic ? 'تعذر تحميل عدد طلبات الإعلان الجديدة' : 'New promotion request count unavailable'
    : isArabic ? `${count} طلبات ترويج جديدة` : `${count} new promotion requests`;
  return <span aria-label={accessibleLabel} title={accessibleLabel} className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-slate-950">{label}</span>;
};

export const SubmissionLoadErrorBanner: React.FC<{
  error: string;
  isArabic: boolean;
  onRetry: () => void;
}> = ({ error, isArabic, onRetry }) => (
  <aside role="alert" className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-100">
    <p>{isArabic ? 'تعذر تحميل الطلبات من Supabase:' : 'Could not load submissions from Supabase:'}</p>
    <p dir="ltr" className="break-words font-mono text-xs">{error}</p>
    <p>{isArabic ? 'تحقق من تشغيل ترحيل قاعدة البيانات وسياسات الوصول.' : 'Check that the database migration and access policies are applied.'}</p>
    <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-600/30 px-3 font-semibold">
      {isArabic ? 'تحديث / إعادة المحاولة' : 'Refresh / Retry'}
    </button>
  </aside>
);