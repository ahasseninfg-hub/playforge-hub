import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, RefreshCw, Send, WandSparkles } from 'lucide-react';
import type {
  DeveloperEmailLanguage,
  DeveloperEmailLog,
  DeveloperEmailRecipient,
  DeveloperEmailSourceType,
  DeveloperEmailStatus,
  DeveloperEmailTemplateKey,
} from '../../types';
import { ar } from '../../i18n/ar';
import { en } from '../../i18n/en';
import {
  listDeveloperEmailLogs,
  listDeveloperEmailRecipients,
  polishDeveloperEmailDraft,
  sendDeveloperOutreach,
} from '../../services/developerEmailService';

type EmailTone = 'friendly_professional' | 'concise_direct' | 'collaboration_pitch';
type PanelTab = 'compose' | 'sent';

const TEMPLATE_KEYS: DeveloperEmailTemplateKey[] = ['spotlight_invite', 'promotion_followup', 'developer_update', 'custom'];
const TONES: EmailTone[] = ['friendly_professional', 'concise_direct', 'collaboration_pitch'];
const SOURCE_TYPES: DeveloperEmailSourceType[] = ['submission', 'promotion_request', 'manual'];

function renderTemplate(value: string, recipientName: string, gameTitle: string, language: DeveloperEmailLanguage): string {
  const defaultName = language === 'ar' ? 'المطوّر' : 'Developer';
  const defaultGame = language === 'ar' ? 'لعبتك' : 'your game';
  return value
    .replace(/\{name\}/g, recipientName.trim() || defaultName)
    .replace(/\{game\}/g, gameTitle.trim() || defaultGame);
}

export const DeveloperEmailAdminPanel: React.FC<{
  isArabic: boolean;
  showToast: (message: string, kind: 'success' | 'error' | 'info') => void;
}> = ({ isArabic, showToast }) => {
  const copy = isArabic ? ar.adminDeveloperEmail : en.adminDeveloperEmail;
  const [tab, setTab] = useState<PanelTab>('compose');
  const [sourceType, setSourceType] = useState<DeveloperEmailSourceType>('submission');
  const [recipients, setRecipients] = useState<DeveloperEmailRecipient[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [recipientsLoading, setRecipientsLoading] = useState(true);
  const [recipientLoadFailed, setRecipientLoadFailed] = useState(false);
  const [language, setLanguage] = useState<DeveloperEmailLanguage>('ar');
  const [templateKey, setTemplateKey] = useState<DeveloperEmailTemplateKey>('custom');
  const [tone, setTone] = useState<EmailTone>('friendly_professional');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [gameTitle, setGameTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [originalDraft, setOriginalDraft] = useState<{ subject: string; bodyText: string } | null>(null);
  const [polishing, setPolishing] = useState(false);
  const [sending, setSending] = useState(false);
  const [logs, setLogs] = useState<DeveloperEmailLog[]>([]);
  const [logStatus, setLogStatus] = useState<DeveloperEmailStatus | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsLoadFailed, setLogsLoadFailed] = useState(false);

  const refreshRecipients = async () => {
    setRecipientsLoading(true);
    setRecipientLoadFailed(false);
    try {
      setRecipients(await listDeveloperEmailRecipients());
    } catch {
      setRecipientLoadFailed(true);
    } finally {
      setRecipientsLoading(false);
    }
  };

  const refreshLogs = async (status: DeveloperEmailStatus | null = logStatus) => {
    setLogsLoading(true);
    setLogsLoadFailed(false);
    try {
      setLogs(await listDeveloperEmailLogs(status));
    } catch {
      setLogsLoadFailed(true);
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => { void refreshRecipients(); }, []);
  useEffect(() => {
    if (tab === 'sent') void refreshLogs();
  }, [tab, logStatus]);

  const sourceRecipients = useMemo(
    () => recipients.filter((recipient) => recipient.source_type === sourceType),
    [recipients, sourceType],
  );
  const selectedRecipient = sourceRecipients.find((recipient) => recipient.source_id === selectedSourceId) ?? null;

  useEffect(() => {
    if (sourceType === 'manual') return;
    if (!selectedRecipient) {
      setSelectedSourceId(sourceRecipients[0]?.source_id ?? '');
      if (sourceRecipients.length === 0) {
        setRecipientEmail('');
        setRecipientName('');
        setGameTitle('');
      }
      return;
    }
    setRecipientEmail(selectedRecipient.recipient_email);
    setRecipientName(selectedRecipient.recipient_name ?? '');
    setGameTitle(selectedRecipient.game_title ?? '');
    setLanguage(selectedRecipient.language);
  }, [selectedRecipient, sourceRecipients, sourceType]);

  const visibleLogs = useMemo(() => {
    const query = logSearch.trim().toLocaleLowerCase();
    if (!query) return logs;
    return logs.filter((log) => [log.recipient_email, log.game_title, log.subject]
      .some((value) => value?.toLocaleLowerCase().includes(query)));
  }, [logSearch, logs]);

  const selectSource = (next: DeveloperEmailSourceType) => {
    setSourceType(next);
    setSelectedSourceId('');
    if (next === 'manual') {
      setRecipientEmail('');
      setRecipientName('');
      setGameTitle('');
    }
  };

  const applyTemplate = (key: DeveloperEmailTemplateKey) => {
    setTemplateKey(key);
    setOriginalDraft(null);
    const templateCopy = language === 'ar' ? ar.adminDeveloperEmail.templates[key] : en.adminDeveloperEmail.templates[key];
    setSubject(renderTemplate(templateCopy.subject, recipientName, gameTitle, language));
    setBodyText(renderTemplate(templateCopy.body, recipientName, gameTitle, language));
  };

  const polishDraft = async () => {
    setPolishing(true);
    try {
      const polished = await polishDeveloperEmailDraft({ subject, bodyText, language, tone, gameTitle });
      setOriginalDraft({ subject, bodyText });
      setSubject(polished.subject);
      setBodyText(polished.bodyText);
      showToast(copy.improveSuccess, 'success');
    } catch {
      showToast(copy.improveFailed, 'error');
    } finally {
      setPolishing(false);
    }
  };

  const sendEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending || polishing) return;
    if (!window.confirm(copy.confirmSend.replace('{email}', recipientEmail.trim()))) return;
    setSending(true);
    try {
      const result = await sendDeveloperOutreach({
        recipientEmail,
        sourceType,
        submissionId: sourceType === 'submission' ? selectedRecipient?.source_id : null,
        promotionRequestId: sourceType === 'promotion_request' ? selectedRecipient?.source_id : null,
        recipientName,
        gameTitle,
        templateKey,
        language,
        subject,
        bodyText,
      });
      if (result.emailSent) {
        showToast(result.logged ? copy.sent : copy.sentLogWarning, result.logged ? 'success' : 'error');
        await refreshLogs(null);
        setTab('sent');
        return;
      }
      const errorMessage = result.error === 'DUPLICATE_EMAIL_BLOCKED'
        ? copy.duplicate
        : result.error === 'EMAIL_RATE_LIMITED' ? copy.rateLimited
          : `${copy.failed} ${copy.failedReason.replace('{code}', result.error ?? result.emailStatus)}`;
      showToast(errorMessage, 'error');
      await refreshLogs(null);
    } catch (error) {
      const code = error instanceof Error && /^[A-Z0-9_]{2,80}$/.test(error.message) ? error.message : 'REQUEST_FAILED';
      showToast(`${copy.failed} ${copy.failedReason.replace('{code}', code)}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const statusLabel = (status: string) => status === 'approved' ? (isArabic ? 'مقبولة' : 'Approved')
    : status === 'rejected' ? (isArabic ? 'مرفوضة' : 'Rejected')
      : status === 'pending' ? (isArabic ? 'قيد المراجعة' : 'Pending')
        : status === 'new' ? (isArabic ? 'جديد' : 'New') : status;

  return (
    <section className="min-w-0 space-y-4" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Mail className="h-5 w-5" /></span>
          <div className="min-w-0"><h2 className="font-display text-lg font-bold">{copy.title}</h2><p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">{copy.subtitle}</p></div>
        </div>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={copy.title}>
        {(['compose', 'sent'] as const).map((value) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${tab === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
          {value === 'compose' ? copy.composeTab : copy.sentLogTab}
        </button>)}
      </div>

      {tab === 'compose' ? (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
          <form onSubmit={sendEmail} className="min-w-0 space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
            <fieldset className="space-y-2">
              <legend className="text-xs font-bold text-[var(--text-secondary)]">{copy.selectRecipient}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SOURCE_TYPES.map((value) => <button key={value} type="button" aria-pressed={sourceType === value} onClick={() => selectSource(value)} className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition ${sourceType === value ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{copy.sources[value]}</button>)}
              </div>
              {sourceType === 'promotion_request' && <p className="text-xs leading-5 text-[var(--text-secondary)]">{copy.nonEmailPromoNote}</p>}
            </fieldset>

            {sourceType !== 'manual' && <label className="block text-xs font-semibold">
              {copy.selectRecipient}
              <select value={selectedSourceId} onChange={(event) => setSelectedSourceId(event.target.value)} disabled={recipientsLoading} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">
                <option value="">{recipientsLoading ? (isArabic ? 'جارٍ التحميل…' : 'Loading…') : copy.selectRecipient}</option>
                {sourceRecipients.map((recipient) => <option key={recipient.source_id} value={recipient.source_id}>
                  {[recipient.game_title, recipient.recipient_name, recipient.recipient_email, statusLabel(recipient.source_status)].filter(Boolean).join(' · ')}
                </option>)}
              </select>
            </label>}
            {recipientLoadFailed && <p role="alert" className="text-xs text-rose-400">{copy.recipientsLoadFailed}</p>}
            {sourceType !== 'manual' && !recipientsLoading && sourceRecipients.length === 0 && <p className="rounded-lg border border-[var(--border-hairline)] p-3 text-xs text-[var(--text-secondary)]">{copy.noRecipients}</p>}

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="block min-w-0 text-xs font-semibold">{copy.recipientEmail}<input required type="email" maxLength={160} value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} dir="ltr" className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>
              <label className="block min-w-0 text-xs font-semibold">{copy.recipientName}<input maxLength={120} value={recipientName} onChange={(event) => setRecipientName(event.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
            </div>
            <label className="block text-xs font-semibold">{copy.gameTitle}<input maxLength={120} value={gameTitle} onChange={(event) => setGameTitle(event.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>

            <fieldset className="space-y-2">
              <legend className="text-xs font-bold text-[var(--text-secondary)]">{copy.templateLabel}</legend>
              <div className="flex flex-wrap gap-2">{TEMPLATE_KEYS.map((key) => <button key={key} type="button" aria-pressed={templateKey === key} onClick={() => applyTemplate(key)} className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${templateKey === key ? 'border-violet-400/40 bg-violet-500/15 text-violet-100' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{copy.templates[key].label}</button>)}</div>
            </fieldset>

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <fieldset>
                <legend className="mb-1 text-xs font-semibold">{copy.emailLanguage}</legend>
                <div className="grid grid-cols-2 gap-2">{(['ar', 'en'] as const).map((value) => <button key={value} type="button" aria-pressed={language === value} onClick={() => setLanguage(value)} dir={value === 'ar' ? 'rtl' : 'ltr'} className={`min-h-11 rounded-lg border px-2 text-xs font-bold ${language === value ? 'border-violet-400/40 bg-violet-500/15 text-violet-100' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{value === 'ar' ? copy.arabic : copy.english}</button>)}</div>
              </fieldset>
              <label className="block text-xs font-semibold">{copy.tone}<select value={tone} onChange={(event) => setTone(event.target.value as EmailTone)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">{TONES.map((value) => <option key={value} value={value}>{copy.tones[value]}</option>)}</select></label>
            </div>

            <label className="block text-xs font-semibold">{copy.subject}<input required minLength={2} maxLength={160} value={subject} onChange={(event) => setSubject(event.target.value)} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" placeholder={copy.subjectPlaceholder} /></label>
            <label className="block text-xs font-semibold">{copy.body}<textarea required minLength={5} maxLength={4000} rows={8} value={bodyText} onChange={(event) => setBodyText(event.target.value)} dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-1 min-h-40 w-full min-w-0 resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base leading-6 sm:text-sm" placeholder={copy.bodyPlaceholder} /></label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={polishing || sending || subject.trim().length < 2 || bodyText.trim().length < 5} onClick={() => void polishDraft()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-400/30 bg-violet-500/10 px-4 text-sm font-semibold text-violet-100 disabled:opacity-50">{polishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}{polishing ? copy.improving : copy.improve}</button>
              {originalDraft && <button type="button" disabled={polishing || sending} onClick={() => { setSubject(originalDraft.subject); setBodyText(originalDraft.bodyText); setOriginalDraft(null); }} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold">{copy.restoreDraft}</button>}
              <button type="submit" disabled={sending || polishing || !recipientEmail.trim() || !subject.trim() || !bodyText.trim()} className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{sending ? copy.sending : copy.send}</button>
            </div>
            <p className="rounded-lg border border-violet-400/15 bg-violet-500/[0.06] p-3 text-xs leading-5 text-[var(--text-secondary)]">{copy.repliesNote}</p>
          </form>

          <aside className="min-w-0 self-start rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
            <h3 className="font-semibold">{copy.preview}</h3>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-2"><dt className="text-[var(--text-secondary)]">{copy.from}</dt><dd className="break-words">PlayForge Hub</dd></div>
              <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-2"><dt className="text-[var(--text-secondary)]">{copy.replyTo}</dt><dd dir="ltr" className="break-all text-start">playforgehub@playforgehub.me</dd></div>
              <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-2"><dt className="text-[var(--text-secondary)]">{copy.recipient}</dt><dd dir="ltr" className="break-all text-start">{recipientEmail || '—'}</dd></div>
              <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-2"><dt className="text-[var(--text-secondary)]">{copy.subject}</dt><dd dir={language === 'ar' ? 'rtl' : 'ltr'} className="break-words font-semibold">{subject || '—'}</dd></div>
            </dl>
            <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-3 min-h-28 whitespace-pre-wrap break-words rounded-xl border border-[var(--border-hairline)] bg-black/10 p-3 text-sm leading-6">{bodyText || '—'}</div>
          </aside>
        </div>
      ) : (
        <section className="min-w-0 space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">{copy.logs}</h2>
            <button type="button" onClick={() => void refreshLogs()} disabled={logsLoading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${logsLoading ? 'animate-spin' : ''}`} />{logsLoading ? copy.refreshing : copy.refresh}</button>
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(220px,.7fr)]">
            <label className="block min-w-0 text-xs font-semibold">{copy.filter}<select value={logStatus ?? 'all'} onChange={(event) => setLogStatus(event.target.value === 'all' ? null : event.target.value as DeveloperEmailStatus)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">{(['all', 'sent', 'failed'] as const).map((value) => <option key={value} value={value}>{copy.filters[value]}</option>)}</select></label>
            <label className="block min-w-0 text-xs font-semibold">{copy.search}<input type="search" value={logSearch} onChange={(event) => setLogSearch(event.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
          </div>
          {logsLoadFailed && <p role="alert" className="text-sm text-rose-400">{copy.logsLoadFailed}</p>}
          {logsLoading && <p role="status" className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><Loader2 className="h-4 w-4 animate-spin" />{copy.refreshing}</p>}
          {!logsLoading && visibleLogs.length === 0 && <p className="rounded-xl border border-[var(--border-hairline)] p-4 text-sm text-[var(--text-secondary)]">{copy.noLogs}</p>}
          <div className="space-y-3">
            {visibleLogs.map((log) => <article key={log.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-black/[0.08] p-3 sm:p-4">
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <p className="break-words text-xs"><span className="text-[var(--text-secondary)]">{copy.timestamp}: </span><bdi dir="ltr">{new Date(log.created_at).toLocaleString(isArabic ? 'ar' : 'en')}</bdi></p>
                <p className="min-w-0 break-all text-xs"><span className="text-[var(--text-secondary)]">{copy.sender}: </span>{log.sender_email ?? log.sender_user_id ?? '—'}</p>
                <p dir="ltr" className="min-w-0 break-all text-left text-xs"><span className="text-[var(--text-secondary)]">{copy.recipient}: </span>{log.recipient_email}</p>
                <p className="min-w-0 break-words text-xs"><span className="text-[var(--text-secondary)]">{copy.game}: </span>{log.game_title || '—'}</p>
                <p className="min-w-0 break-words text-xs"><span className="text-[var(--text-secondary)]">{copy.template}: </span>{copy.templates[log.template_key].label} · {log.language.toUpperCase()}</p>
                <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-bold ${log.status === 'sent' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>{log.status === 'sent' ? copy.sentStatus : copy.failedStatus}</span>
              </div>
              <p dir={log.language === 'ar' ? 'rtl' : 'ltr'} className="break-words text-sm font-semibold">{log.subject}</p>
              {log.error_summary && <p className="break-words text-xs text-rose-300">{copy.failedDetail} <code dir="ltr">{log.error_summary}</code></p>}
              <details className="rounded-lg border border-[var(--border-hairline)] px-3 py-2">
                <summary className="min-h-11 cursor-pointer py-2 text-xs font-semibold text-[var(--accent)]">{copy.details}</summary>
                <pre dir={log.language === 'ar' ? 'rtl' : 'ltr'} className="mt-2 whitespace-pre-wrap break-words font-sans text-xs leading-6 text-[var(--text-secondary)]">{log.body_text}</pre>
              </details>
            </article>)}
          </div>
        </section>
      )}
    </section>
  );
};