import React from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { GameSubmission } from '../../types';
import { getSubmissionEmailStatus } from '../../utils/gameSubmissionReview';

export const GameSubmissionActions: React.FC<{
  item: Pick<GameSubmission, 'status' | 'email_notification_status'>;
  isArabic: boolean;
  canReview: boolean;
  saving?: boolean;
  retrying?: boolean;
  onEdit: () => void;
  onApprove: () => void;
  onReject: () => void;
  onRetryEmail: () => void;
}> = ({ item, isArabic, canReview, saving = false, retrying = false, onEdit, onApprove, onReject, onRetryEmail }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const emailStatus = getSubmissionEmailStatus(item.email_notification_status ?? 'pending');
  const canRetry = item.status !== 'pending' && (emailStatus === 'failed' || emailStatus === 'skipped');
  return <>
    {item.status === 'pending' && canReview && <>
      <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)]">{text('تعديل البيانات', 'Edit')}</button>
      <button type="button" disabled={saving} onClick={onApprove} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><Check aria-hidden="true" className="h-4 w-4" />{text('قبول ونشر', 'Approve & Publish')}</button>
      <button type="button" onClick={onReject} className="inline-flex min-h-11 items-center rounded-lg border border-rose-500/30 px-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{text('رفض الطلب', 'Reject')}</button>
    </>}
    {canRetry && canReview && <button type="button" disabled={retrying} onClick={onRetryEmail} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--accent)] disabled:opacity-50"><RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />{text('إعادة إرسال البريد', 'Retry Email')}</button>}
  </>;
};