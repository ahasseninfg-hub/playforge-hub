import React, { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import type { SupportTicket } from '../../types';
import { parseDeveloperRightsTicket } from '../../utils/developerRightsTicket';
import type { DeveloperRightsDecision } from '../../services/developerRightsAdminService';

export interface DeveloperRightsDecisionInput {
  targetUsername: string;
  deleteProof: boolean;
  note: string;
}

const REJECTION_REASONS = [
  { ar: 'الصورة غير واضحة؛ يرجى إرسال لقطة أوضح.', en: 'The screenshot is unclear; please send a clearer image.' },
  { ar: 'الصورة لا تُظهر لوحة المطوّر للعبة بوضوح.', en: 'The screenshot does not clearly show the game developer dashboard.' },
  { ar: 'تعذر العثور على اسم مستخدم PlayForge Hub المحدد.', en: 'The supplied PlayForge Hub username could not be found.' },
];

export const DeveloperRightsDecisionModal: React.FC<{
  ticket: SupportTicket;
  decision: DeveloperRightsDecision;
  isArabic: boolean;
  onClose: () => void;
  onConfirm: (input: DeveloperRightsDecisionInput) => Promise<void>;
}> = ({ ticket, decision, isArabic, onClose, onConfirm }) => {
  const parsed = parseDeveloperRightsTicket(ticket.details);
  const [targetUsername, setTargetUsername] = useState(parsed?.username ?? '');
  const [deleteProof, setDeleteProof] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const isReject = decision === 'reject';
  const isClaim = decision === 'claim';
  const title = parsed?.gameName || ticket.name || text('اللعبة المحددة', 'the selected game');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (isClaim && !targetUsername.trim()) {
      setError(text('أدخل اسم مستخدم PlayForge Hub للتحقق منه.', 'Enter a PlayForge Hub username to verify.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm({ targetUsername: targetUsername.trim(), deleteProof, note: note.trim() });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      const localizedMessage = isArabic
        ? /username was not found/i.test(message)
          ? 'لم يتم العثور على اسم مستخدم PlayForge Hub هذا.'
          : /not open|already been resolved/i.test(message)
            ? 'تمت معالجة هذا الطلب أو لم يعد مفتوحاً.'
            : /submission.*not found|no valid linked game/i.test(message)
              ? 'تعذر العثور على طلب اللعبة المنشور المرتبط بهذه الرسالة.'
              : /support inbox|complaints inbox/i.test(message)
                ? 'يلزم الوصول المصرّح به إلى صندوق الدعم لتنفيذ هذا الإجراء.'
                : message || 'تعذر تنفيذ القرار.'
        : message || 'Could not complete the decision.';
      setError(localizedMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-black/75 p-3 sm:p-5" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="developer-rights-decision-title" className="my-auto w-full max-w-lg space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="developer-rights-decision-title" className="font-display text-lg font-bold">
              {isReject
                ? text('رفض طلب حقوق المطوّر', 'Reject Developer Rights request')
                : isClaim
                  ? text('الموافقة ونقل الملكية', 'Approve & Transfer Ownership')
                  : text('الموافقة على إزالة اللعبة', 'Approve & Remove Game')}
            </h2>
            <p className="mt-1 break-words text-sm text-[var(--text-secondary)]">{title}</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={text('إغلاق', 'Close')} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] text-[var(--text-secondary)] disabled:opacity-50"><X className="h-4 w-4" /></button>
        </div>

        {isClaim && <label className="block text-sm font-semibold">
          {text('اسم مستخدم PlayForge Hub المستهدف', 'Target PlayForge Hub username')}
          <input dir="ltr" required maxLength={25} pattern="@?[A-Za-z0-9_]{3,24}" value={targetUsername} onChange={(event) => setTargetUsername(event.target.value)} placeholder="@username" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" />
          <span className="mt-1 block text-xs font-normal text-[var(--text-tertiary)]">{text('سيتم التحقق من وجود الحساب قبل نقل الملكية.', 'The account is verified against PlayForge Hub profiles before transfer.')}</span>
        </label>}

        {isReject && <section className="space-y-2">
          <label htmlFor="developer-rights-rejection-reason" className="block text-sm font-semibold">{text('سبب الرفض (اختياري)', 'Rejection reason (optional)')}</label>
          <textarea id="developer-rights-rejection-reason" maxLength={500} rows={3} value={note} onChange={(event) => setNote(event.target.value)} className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" />
          <div className="flex flex-wrap gap-2">
            {REJECTION_REASONS.map((reason) => <button key={reason.en} type="button" onClick={() => setNote(parsed?.language === 'ar' ? reason.ar : reason.en)} className="min-h-11 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-start text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]">{text(reason.ar, reason.en)}</button>)}
          </div>
        </section>}

        {!isReject && <label className="block text-sm font-semibold">
          {text('ملاحظة إدارية (اختيارية)', 'Admin note (optional)')}
          <textarea maxLength={500} rows={2} value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" />
        </label>}

        <label className="flex min-h-11 items-start gap-2 rounded-lg border border-[var(--border-hairline)] p-3 text-sm">
          <input type="checkbox" checked={deleteProof} onChange={(event) => setDeleteProof(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
          <span>{text('حذف صورة الإثبات تلقائياً بعد التنفيذ', 'Automatically delete the proof screenshot after completion')}</span>
        </label>

        {error && <p role="alert" className="break-words rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
          <button type="button" disabled={saving} onClick={onClose} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-4 text-sm font-semibold disabled:opacity-50">{text('إلغاء', 'Cancel')}</button>
          <button type="submit" disabled={saving} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-bold text-white disabled:opacity-50 ${isReject ? 'bg-rose-600 hover:bg-rose-500' : 'bg-violet-600 hover:bg-violet-500'}`}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {saving ? text('جارٍ التنفيذ...', 'Working...') : isReject ? text('تأكيد الرفض', 'Confirm rejection') : isClaim ? text('موافقة ونقل الملكية', 'Approve & Transfer Ownership') : text('موافقة وحذف اللعبة', 'Approve & Remove Game')}
          </button>
        </div>
      </form>
    </div>
  );
};