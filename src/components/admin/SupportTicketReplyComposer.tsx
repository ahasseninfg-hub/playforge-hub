import React, { useRef, useState } from 'react';
import { Loader2, Mail, WandSparkles } from 'lucide-react';
import type { SupportTicket } from '../../types';
import { ar } from '../../i18n/ar';
import { en } from '../../i18n/en';
import { previewSupportTicketReply, sendSupportTicketReply, type SupportReplyLanguage } from '../../services/supportTicketReplyService';

type SupportReplyCopy = typeof en.adminSupportReply;

function containsArabic(value: string): boolean {
  return /[\u0600-\u06ff]/.test(value);
}

function getReplySubject(ticket: SupportTicket, language: SupportReplyLanguage): string {
  const labels = {
    ar: {
      complaint: 'شكوى أو طلب',
      game_issue: 'مشكلة في لعبة',
      maintenance: 'طلب صيانة أو اقتراح',
    },
    en: {
      complaint: 'Support request',
      game_issue: 'Game issue',
      maintenance: 'Support / Suggestion Request',
    },
  };
  return `Re: ${labels[language][ticket.type]}`;
}

function safeErrorCode(error: unknown): string {
  return error instanceof Error && /^[A-Z0-9_]{2,100}$/.test(error.message) ? error.message : 'REQUEST_FAILED';
}

export const SupportTicketReplyComposer: React.FC<{
  ticket: SupportTicket;
  isArabic: boolean;
  onCancel: () => void;
  onSent: (recipientEmail: string) => void;
}> = ({ ticket, isArabic, onCancel, onSent }) => {
  const copy: SupportReplyCopy = isArabic ? ar.adminSupportReply : en.adminSupportReply;
  const [language, setLanguage] = useState<SupportReplyLanguage>(() =>
    containsArabic(ticket.details) ? 'ar' : 'en'
  );
  const [draft, setDraft] = useState('');
  const [previewSubject, setPreviewSubject] = useState(() => getReplySubject(ticket, language));
  const [previewBody, setPreviewBody] = useState('');
  const [previewReady, setPreviewReady] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const sendInFlight = useRef(false);

  const changeLanguage = (next: SupportReplyLanguage) => {
    setLanguage(next);
    setPreviewSubject(getReplySubject(ticket, next));
    setPreviewBody('');
    setPreviewReady(false);
    setErrorMessage('');
  };

  const updateDraft = (value: string) => {
    setDraft(value);
    setPreviewBody('');
    setPreviewSubject(getReplySubject(ticket, language));
    setPreviewReady(false);
    setErrorMessage('');
  };

  const polishPreview = async () => {
    if (previewLoading || sending) return;
    setPreviewLoading(true);
    setErrorMessage('');
    try {
      const preview = await previewSupportTicketReply({ supportTicketId: ticket.id, language, draft: draft.trim() });
      setPreviewSubject(preview.subject);
      setPreviewBody(preview.bodyText);
      setPreviewReady(true);
    } catch (error) {
      setErrorMessage(copy.previewFailed.replace('{code}', safeErrorCode(error)));
    } finally {
      setPreviewLoading(false);
    }
  };

  const sendReply = async () => {
    const bodyText = (previewReady ? previewBody : draft).trim();
    if (sendInFlight.current || sending || previewLoading || bodyText.length < 5) return;
    sendInFlight.current = true;
    setSending(true);
    setErrorMessage('');
    try {
      const result = await sendSupportTicketReply({
        supportTicketId: ticket.id,
        language,
        subject: previewSubject.trim(),
        bodyText,
      });
      onSent(result.recipientEmail);
    } catch (error) {
      setErrorMessage(copy.sendFailed.replace('{code}', safeErrorCode(error)));
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  };

  const effectiveBody = previewReady ? previewBody : draft;

  return (
    <section id={`support-ticket-reply-${ticket.id}`} dir={isArabic ? 'rtl' : 'ltr'} className="space-y-4 rounded-xl border border-violet-400/25 bg-gradient-to-br from-[#17112b] to-[#100c1e] p-4">
      <header className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-500/10 text-violet-200"><Mail className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-sm font-bold text-white">{copy.title}</h3>
          <p className="mt-1 break-words text-xs text-slate-400">
            {copy.recipient}: <bdi dir="auto" className="font-semibold text-slate-200">{ticket.name || copy.noName}</bdi>
            <span className="mx-1" aria-hidden="true">·</span><bdi dir="ltr" className="break-all font-semibold text-slate-200">{ticket.email}</bdi>
          </p>
          <p className="mt-1 break-words text-xs text-slate-400">{copy.subject}: <bdi dir={language === 'ar' ? 'rtl' : 'ltr'} className="font-medium text-violet-200">{previewSubject}</bdi></p>
        </div>
      </header>

      <fieldset>
        <legend className="mb-2 text-xs font-bold text-slate-300">{copy.language}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['ar', 'en'] as const).map((value) => (
            <button key={value} type="button" aria-pressed={language === value} onClick={() => changeLanguage(value)} dir={value === 'ar' ? 'rtl' : 'ltr'} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition ${language === value ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-black/20 text-slate-300 hover:border-violet-400/30'}`}>
              {value === 'ar' ? copy.arabic : copy.english}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block text-xs font-bold text-slate-300">
        {copy.draftLabel}
        <textarea value={draft} maxLength={500} onChange={(event) => updateDraft(event.target.value)} rows={3} dir={language === 'ar' ? 'rtl' : 'ltr'} placeholder={language === 'ar' ? copy.arabicPlaceholder : copy.englishPlaceholder} className="mt-2 min-h-24 w-full resize-y rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-base font-normal leading-6 text-white placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none sm:text-sm" />
      </label>
      <span dir="ltr" className="-mt-3 block text-end text-[10px] font-medium text-slate-500">{copy.characterCount.replace('{count}', String(draft.length))}</span>

      <button type="button" disabled={previewLoading || sending} onClick={() => void polishPreview()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 text-xs font-bold text-violet-100 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-50">
        {previewLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <WandSparkles className="h-4 w-4" aria-hidden="true" />}
        {previewLoading ? copy.polishing : copy.polishPreview}
      </button>

      {previewReady && <div className="space-y-3 rounded-xl border border-violet-400/20 bg-violet-950/20 p-3 sm:p-4">
        <label className="block text-[10px] font-bold uppercase tracking-wide text-violet-200">
          {copy.previewSubject}
          <input value={previewSubject} maxLength={160} onChange={(event) => setPreviewSubject(event.target.value)} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-black/20 px-3 text-base font-semibold normal-case tracking-normal text-white sm:text-sm" />
        </label>
        <label className="block text-[10px] font-bold uppercase tracking-wide text-violet-200">
          {copy.previewBody}
          <textarea value={previewBody} maxLength={500} onChange={(event) => setPreviewBody(event.target.value)} rows={5} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 min-h-28 w-full resize-y rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-base font-normal leading-6 text-slate-100 sm:text-sm" />
        </label>
        <span dir="ltr" className="-mt-3 block text-end text-[10px] font-medium text-slate-500">{copy.characterCount.replace('{count}', String(previewBody.length))}</span>
      </div>}

      {errorMessage && <p role="alert" className="break-words rounded-lg border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs leading-5 text-rose-200">{errorMessage}</p>}

      <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-3">
        <button type="button" disabled={sending} onClick={onCancel} className="min-h-11 rounded-lg border border-white/10 px-4 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50">{copy.cancel}</button>
        <button type="button" disabled={sending || previewLoading || effectiveBody.trim().length < 5 || previewSubject.trim().length < 2} onClick={() => void sendReply()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-purple-500 px-4 text-xs font-bold text-white shadow-[0_8px_24px_-10px_rgba(139,92,246,0.65)] disabled:cursor-not-allowed disabled:opacity-50">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
          {sending ? copy.sending : copy.send}
        </button>
      </div>
    </section>
  );
};