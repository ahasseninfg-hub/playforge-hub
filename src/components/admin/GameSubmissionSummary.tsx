import React, { useState } from 'react';
import { AlertCircle, Check, Clock3, ExternalLink, Gamepad2, Mail, Tag } from 'lucide-react';
import type { GameSubmission, GameSubmissionPlatform } from '../../types';
import { parseSafeSubmissionUrl } from '../../utils/gameSubmission';
import { getSubmissionEmailErrorMessage, getSubmissionEmailStatus } from '../../utils/gameSubmissionReview';
import { getUnifiedCategoryLabel } from '../../utils/unifiedCategories';
import { MobileGameMedia } from '../MobileGameMedia';
import { cleanMobileGameDescription, formatMobileGameSize } from '../../utils/mobileGamePresentation';

const PLATFORM_LABELS: Record<GameSubmissionPlatform, [string, string]> = {
  pc: ['ألعاب PC', 'PC'],
  mobile: ['ألعاب الهاتف', 'Mobile'],
  web: ['ألعاب الويب', 'Web'],
};

const META_LABELS: Record<string, [string, string]> = {
  store: ['المتجر', 'Store'],
  priceLabel: ['السعر', 'Price'],
  mobileOs: ['نظام الهاتف', 'Mobile OS'],
  secondaryUrl: ['رابط إضافي', 'Additional link'],
  controls: ['التحكم', 'Controls'],
  mobileFriendly: ['ملائمة للهاتف', 'Mobile friendly'],
  mode: ['الوضع', 'Mode'],
  platforms: ['المنصات', 'Platforms'],
  pricing: ['السعر', 'Pricing'],
  offlinePlayable: ['تعمل دون اتصال', 'Offline playable'],
  multiplayer: ['متعددة اللاعبين', 'Multiplayer'],
  sizeLabel: ['الحجم', 'Size'],
  difficulty: ['الصعوبة', 'Difficulty'],
  estimated_duration: ['المدة التقديرية', 'Estimated duration'],
};

function displayMetaValue(value: unknown, isArabic: boolean): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return String(entry);
    const control = entry as Record<string, unknown>;
    const key = typeof control.key === 'string' ? control.key : '';
    const action = isArabic && typeof control.actionAr === 'string' && control.actionAr
      ? control.actionAr
      : typeof control.action === 'string' ? control.action : '';
    return [key, action].filter(Boolean).join(': ');
  }).filter(Boolean).join(', ');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return '';
}

function submissionMetaRows(meta: Record<string, unknown>, isArabic: boolean): Array<[string, string]> {
  const rows = Object.entries(meta)
    .filter(([key]) => key in META_LABELS)
    .map(([key, value]) => [isArabic ? META_LABELS[key][0] : META_LABELS[key][1], displayMetaValue(value, isArabic)] as [string, string])
    .filter(([, value]) => Boolean(value));
  const links = meta.officialLinks;
  if (typeof links === 'object' && links !== null && !Array.isArray(links)) {
    for (const [key, value] of Object.entries(links as Record<string, unknown>)) {
      if (typeof value === 'string' && value.trim()) rows.push([key, value]);
    }
  }
  return rows;
}

export const GameSubmissionSummary: React.FC<{
  item: GameSubmission;
  isArabic: boolean;
  emailError?: string;
}> = ({ item, isArabic, emailError }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const cover = parseSafeSubmissionUrl(item.cover_image_url)?.href;
  const gameUrl = parseSafeSubmissionUrl(item.game_url);
  const emailStatus = getSubmissionEmailStatus(item.email_notification_status ?? 'pending');
  const emailStyle = emailStatus === 'sent'
    ? 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300'
    : emailStatus === 'failed'
      ? 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300'
      : emailStatus === 'skipped'
        ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-200'
        : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-secondary)]';
  const emailLabel = emailStatus === 'sent'
    ? text('تم إرسال البريد', 'Email sent')
    : emailStatus === 'failed'
      ? text('فشل إرسال البريد', 'Email failed')
      : emailStatus === 'skipped'
        ? item.email_notification_status === 'skipped_by_admin'
          ? text('لم يُرسل حسب الاختيار', 'Not sent by choice')
          : text('البريد غير مفعّل', 'Email not configured')
        : text('بانتظار الإرسال', 'Email pending');
  const statusLabel = item.status === 'pending'
    ? text('قيد المراجعة', 'Pending')
    : item.status === 'approved' ? text('مقبولة', 'Approved') : text('مرفوضة', 'Rejected');
  const statusStyle = item.status === 'pending'
    ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-200'
    : item.status === 'approved'
      ? 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300'
      : 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  const metaRows = submissionMetaRows(item.platform_meta ?? {}, isArabic).map(([label, value]) => {
    const sizeLabel = isArabic ? 'الحجم' : 'Size';
    return label === sizeLabel && item.platform === 'mobile' ? [label, formatMobileGameSize(value, isArabic ? 'ar' : 'en')] as [string, string] : [label, value] as [string, string];
  });
  const description = item.platform === 'mobile'
    ? cleanMobileGameDescription(item.description, Object.values((item.platform_meta?.officialLinks ?? {}) as Record<string, unknown>).filter((value): value is string => typeof value === 'string'))
    : item.description;
  const referralLabel = item.referral_source === 'other'
    ? text('منصة أخرى', 'Other')
    : item.referral_source === 'itch_io' ? 'itch.io'
      : item.referral_source === 'discord' ? 'Discord'
        : item.referral_source === 'reddit' ? 'Reddit' : '';

  return <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-3 text-[var(--text-primary)] sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
    {item.platform === 'mobile'
      ? <MobileGameMedia src={cover} title={item.title} alt="" frameClassName="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-hairline)]" />
      : <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">{cover && !imageFailed ? <img src={cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 flex items-center justify-center text-violet-300"><Gamepad2 aria-hidden="true" className="h-7 w-7 sm:h-9 sm:w-9" /></div>}</div>}

    <div className="min-w-0 space-y-3 text-[var(--text-primary)]">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{text(...PLATFORM_LABELS[item.platform])}</span>
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusStyle}`}>{statusLabel}</span>
        <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">{getUnifiedCategoryLabel(item.genre, isArabic ? 'ar' : 'en')}</span>
        {item.platform === 'mobile' && <span className="rounded-full border border-violet-400/20 bg-violet-400/5 px-2.5 py-1 text-[10px] font-semibold text-violet-200">{isArabic ? 'لعبة مطوّر' : 'Developer Game'}</span>}
        {referralLabel && <span className="rounded-full border border-violet-400/20 bg-violet-400/5 px-2.5 py-1 text-[10px] font-semibold text-violet-200">{text('المصدر:', 'Source:')} {referralLabel}{item.referral_source === 'other' && item.referral_source_other ? <> — <bdi dir="auto">{item.referral_source_other}</bdi></> : null}</span>}
      </div>

      <div className="min-w-0">
        <h3 dir={isArabic ? 'rtl' : 'ltr'} className={`break-words text-base font-display font-extrabold leading-snug text-[var(--text-primary)] sm:text-lg ${isArabic ? 'text-right' : 'text-left'}`}>{item.title || text('لعبة بلا عنوان', 'Untitled game')}</h3>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span className="break-words font-semibold text-[var(--text-primary)]">{item.developer_name}</span>
          <span aria-hidden="true">·</span>
          <Mail aria-hidden="true" className="h-3 w-3 shrink-0" />
          <bdi dir="ltr" className="break-all text-left">{item.contact_email}</bdi>
          <span aria-hidden="true">·</span>
          <Clock3 aria-hidden="true" className="h-3 w-3 shrink-0" />
          <time dateTime={item.created_at} dir="ltr" className="text-left">{new Date(item.created_at).toLocaleString(isArabic ? 'ar' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })}</time>
        </div>
      </div>

      <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="shrink-0 rounded-full bg-[var(--surface-container-high)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)]">{text('الرابط الرسمي', 'Official URL')}</span>
          {gameUrl
            ? <a href={gameUrl.href} target="_blank" rel="noopener noreferrer" dir="ltr" className="inline-flex min-w-0 max-w-full items-center gap-1 break-all text-left text-xs font-semibold text-[var(--accent)] underline-offset-2 hover:underline"><bdi className="break-all">{gameUrl.href}</bdi><ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /></a>
            : <span dir="ltr" className="break-all text-left text-xs font-medium text-rose-600 dark:text-rose-300">{item.game_url || text('لا يوجد رابط', 'No URL provided')}</span>}
          {gameUrl && <span dir="ltr" className="rounded-full border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">{gameUrl.hostname.replace(/^www\./i, '')}</span>}
        </div>
      </div>

      <p dir={isArabic ? 'rtl' : 'ltr'} className={`whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-secondary)] ${isArabic ? 'text-right' : 'text-left'}`}>{description}</p>

      {(item.tags.length > 0 || metaRows.length > 0) && <div className="flex min-w-0 flex-wrap gap-1.5">
        {item.tags.map((tag) => <span key={tag} className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)]"><Tag aria-hidden="true" className="h-3 w-3 shrink-0" />{tag}</span>)}
        {metaRows.map(([label, value]) => {
          const metaUrl = parseSafeSubmissionUrl(value);
          return <span key={`${label}:${value}`} className="max-w-full break-all rounded-lg bg-[var(--surface-container-high)] px-2 py-1 text-[10px] text-[var(--text-secondary)]"><b className="text-[var(--text-primary)]">{label}:</b> {metaUrl ? <a href={metaUrl.href} target="_blank" rel="noopener noreferrer" dir="ltr" className="text-[var(--accent)] underline-offset-2 hover:underline"><bdi>{metaUrl.href}</bdi></a> : <bdi dir={/^https:\/\//i.test(value) ? 'ltr' : 'auto'}>{value}</bdi>}</span>;
        })}
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${emailStyle}`}>
          {emailStatus === 'sent' ? <Check aria-hidden="true" className="h-3 w-3" /> : emailStatus === 'failed' ? <AlertCircle aria-hidden="true" className="h-3 w-3" /> : <Mail aria-hidden="true" className="h-3 w-3" />}
          {emailLabel}
        </span>
        {emailError && <span role="status" className="break-words text-[10px] font-medium text-rose-600 dark:text-rose-300">{getSubmissionEmailErrorMessage(emailError, isArabic)}</span>}
      </div>

      {item.review_note && item.status !== 'pending' && <p className={`break-words rounded-lg border p-3 text-xs leading-5 text-[var(--text-primary)] ${item.status === 'rejected' ? 'border-rose-500/20 bg-rose-500/5' : 'border-violet-500/20 bg-violet-500/5'}`}><b>{text('ملاحظة المراجعة:', 'Review note:')}</b> {item.review_note}</p>}
      {item.status !== 'pending' && item.reviewed_at && <p className="text-[10px] text-[var(--text-tertiary)]">{text('تمت المراجعة:', 'Reviewed:')} <time dateTime={item.reviewed_at} dir="ltr">{new Date(item.reviewed_at).toLocaleString(isArabic ? 'ar' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })}</time></p>}
    </div>
  </div>;
};