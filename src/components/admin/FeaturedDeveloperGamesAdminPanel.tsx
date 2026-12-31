import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Clock3, Copy, ExternalLink, ImagePlus, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { DeveloperEmailComposer } from './DeveloperEmailComposer';
import {
  listApprovedFeaturedDeveloperGameCandidates,
  listFeaturedDeveloperGameSlotsForAdmin,
  previewFeaturedDeveloperGameEmail,
  removeFeaturedDeveloperGameSlot,
  sendFeaturedDeveloperGameEmail,
  saveFeaturedDeveloperGameSlot,
} from '../../services/featuredDeveloperGamesService';
import {
  listFeaturedPromotionRequestsForAdmin,
  notifyFeaturedPromotionRequestsChanged,
  previewPromotionDecisionEmail,
  recordPromotionDecisionEmailFailure,
  sendPromotionDecisionEmail,
  updateFeaturedPromotionRequestForAdmin,
} from '../../services/featuredPromotionRequestService';
import type { FeaturedPromotionRequest, PromotionDecisionEmailPreview } from '../../services/featuredPromotionRequestService';
import {
  calculateFeaturedExpiry,
  filterFeaturedGameCandidates,
  getFeaturedDurationLabel,
  getFeaturedEmailLanguage,
  isFeaturedSlotActive,
  isSafeFeaturedGameRoute,
  type FeaturedDeveloperEmailPreview,
  type FeaturedDeveloperGameAdminSlot,
  type FeaturedDeveloperGameCandidate,
  type FeaturedEmailLanguage,
  type FeaturedDurationChoice,
} from '../../utils/featuredDeveloperGames';
import { getSuggestedPromotionBadge, isValidFeaturedPromotionUrl, type FeaturedPromotionStatus, type FeaturedSlotBadgeType } from '../../utils/featuredPromotionRequests';
import { FeaturedSlotAnalyticsPanel } from './FeaturedSlotAnalyticsPanel';

const SLOT_NUMBERS = [1, 2, 3, 4, 5];

type SlotModalState = { slotNumber: number; mode: 'pick' | 'duration' };
type PromotionRequestDraft = {
  status: FeaturedPromotionStatus;
  adminNotes: string;
  sendNotification: boolean;
  emailLanguage: FeaturedEmailLanguage;
  customNote: string;
  preview: PromotionDecisionEmailPreview | null;
  previewSubject: string;
  previewNote: string;
  previewBaseNote: string;
  previewLoading: boolean;
};

function makePromotionRequestDraft(request: FeaturedPromotionRequest): PromotionRequestDraft {
  return {
    status: request.status,
    adminNotes: request.admin_notes ?? '',
    sendNotification: false,
    emailLanguage: request.language,
    customNote: '',
    preview: null,
    previewSubject: '',
    previewNote: '',
    previewBaseNote: '',
    previewLoading: false,
  };
}

function emptySlot(slotNumber: number): FeaturedDeveloperGameAdminSlot {
  return {
    slot_number: slotNumber,
    submission_id: null,
    title: null,
    description: null,
    developer_name: null,
    genre: null,
    platform: null,
    cover_image_url: null,
    published_route: null,
    starts_at: null,
    expires_at: null,
    badge_type: 'editorial',
  };
}

function allFiveSlots(rows: FeaturedDeveloperGameAdminSlot[]): FeaturedDeveloperGameAdminSlot[] {
  return SLOT_NUMBERS.map((slotNumber) => rows.find((row) => row.slot_number === slotNumber) ?? emptySlot(slotNumber));
}

function getEmailFailureMessage(copy: {
  emailErrorNotConfigured: string;
  emailErrorSenderUnverified: string;
  emailErrorInvalidContact: string;
  emailErrorRejected: string;
  emailErrorRateLimited: string;
  emailErrorTemporary: string;
  emailErrorTimeout: string;
  emailErrorNetwork: string;
  emailErrorReason: string;
  emailErrorHttpStatus: string;
  emailErrorUpstreamStatus: string;
  emailErrorDatabaseCode: string;
  emailErrorGeneric: string;
}, code?: string, status?: string, httpStatus?: number, upstreamStatus?: number, upstreamCode?: string): string {
  const normalizedCode = code?.split(';')[0].toLowerCase();
  let message: string;
  if (status === 'skipped_not_configured' || normalizedCode === 'resend_not_configured') message = copy.emailErrorNotConfigured;
  else if (normalizedCode === 'sender_domain_or_address_not_verified') message = copy.emailErrorSenderUnverified;
  else if (normalizedCode === 'contact_email_invalid') message = copy.emailErrorInvalidContact;
  else if (normalizedCode === 'sender_or_message_rejected') message = copy.emailErrorRejected;
  else if (normalizedCode === 'provider_rate_limited') message = copy.emailErrorRateLimited;
  else if (normalizedCode === 'provider_temporarily_unavailable') message = copy.emailErrorTemporary;
  else if (normalizedCode === 'provider_timeout') message = copy.emailErrorTimeout;
  else if (normalizedCode === 'provider_network_error') message = copy.emailErrorNetwork;
  else {
    const safeCodes = code?.split(';').map((part) => part.trim()).filter((part) => /^[a-z0-9_]{2,80}$/i.test(part));
    message = safeCodes?.length ? `${copy.emailErrorReason} ${safeCodes.join(', ')}` : copy.emailErrorGeneric;
  }
  const upstreamDetails = [
    Number.isInteger(upstreamStatus) ? `${copy.emailErrorUpstreamStatus} ${upstreamStatus}` : '',
    upstreamCode && (/^[A-Z0-9_]{2,80}$/.test(upstreamCode) || /^\d{5}$/.test(upstreamCode))
      ? `${copy.emailErrorDatabaseCode} ${upstreamCode}`
      : '',
  ].filter(Boolean).join(', ');
  const withUpstreamDetails = upstreamDetails ? `${message} (${upstreamDetails})` : message;
  return Number.isInteger(httpStatus) ? `${withUpstreamDetails} (${copy.emailErrorHttpStatus} ${httpStatus})` : withUpstreamDetails;
}

export const FeaturedDeveloperGamesAdminPanel: React.FC<{ userId: string | null }> = ({ userId }) => {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const copy = t.adminFeaturedGames;
  const [slots, setSlots] = useState<FeaturedDeveloperGameAdminSlot[]>(() => allFiveSlots([]));
  const [candidates, setCandidates] = useState<FeaturedDeveloperGameCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [savingRequestId, setSavingRequestId] = useState<string | null>(null);
  const [modal, setModal] = useState<SlotModalState | null>(null);
  const [activePanel, setActivePanel] = useState<'slots' | 'requests' | 'analytics'>('slots');
  const [promotionRequests, setPromotionRequests] = useState<FeaturedPromotionRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<'all' | FeaturedPromotionStatus>('all');
  const [requestDrafts, setRequestDrafts] = useState<Record<string, PromotionRequestDraft>>({});
  const [search, setSearch] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('');
  const [durationChoice, setDurationChoice] = useState<FeaturedDurationChoice>('7-days');
  const [badgeType, setBadgeType] = useState<FeaturedSlotBadgeType>('editorial');
  const [customDays, setCustomDays] = useState('7');
  const [customDate, setCustomDate] = useState('');
  const [sendNotification, setSendNotification] = useState(false);
  const [emailLanguage, setEmailLanguage] = useState<FeaturedEmailLanguage>('en');
  const [customNote, setCustomNote] = useState('');
  const [emailPreview, setEmailPreview] = useState<FeaturedDeveloperEmailPreview | null>(null);
  const [emailPreviewSubject, setEmailPreviewSubject] = useState('');
  const [previewNote, setPreviewNote] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const refresh = useCallback(async () => {
    const [slotRows, gameRows] = await Promise.all([
      listFeaturedDeveloperGameSlotsForAdmin(),
      listApprovedFeaturedDeveloperGameCandidates(),
    ]);
    setSlots(allFiveSlots(slotRows));
    setCandidates(gameRows);
    try {
      const requests = await listFeaturedPromotionRequestsForAdmin();
      setPromotionRequests(requests);
      setRequestDrafts(Object.fromEntries(requests.map((request) => [request.id, makePromotionRequestDraft(request)])));
    } catch {
      setPromotionRequests([]);
      setRequestDrafts({});
    }
  }, []);

  useEffect(() => {
    let active = true;
    const refreshData = () => {
      void refresh()
        .catch(() => { if (active) showToast(copy.saveFailed, 'error'); })
        .finally(() => { if (active) setLoading(false); });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshData();
    };
    refreshData();
    window.addEventListener('focus', refreshData);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshData);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [copy.saveFailed, refresh, showToast]);

  const filteredCandidates = useMemo(() => filterFeaturedGameCandidates(candidates, search), [candidates, search]);
  const filteredPromotionRequests = useMemo(() => requestFilter === 'all'
    ? promotionRequests
    : promotionRequests.filter((request) => request.status === requestFilter), [promotionRequests, requestFilter]);
  const activeCount = slots.filter((slot) => slot.submission_id && slot.title && slot.starts_at && isFeaturedSlotActive(slot as { starts_at: string; expires_at: string | null })).length;
  const newPromotionRequestCount = promotionRequests.filter((request) => request.status === 'new').length;
  const expiry = calculateFeaturedExpiry(durationChoice, new Date(), customDays, customDate);
  const currentSlot = modal ? slots.find((slot) => slot.slot_number === modal.slotNumber) ?? emptySlot(modal.slotNumber) : null;
  const selectedCandidate = candidates.find((candidate) => candidate.submission_id === selectedSubmissionId) ?? null;
  const previewDate = expiry.expiresAt?.slice(0, 10) ?? null;

  const interpolateSlot = (message: string, slotNumber: number) => message.replace('{slot}', new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(slotNumber));

  const openModal = (slot: FeaturedDeveloperGameAdminSlot, mode: SlotModalState['mode']) => {
    setSearch('');
    setSelectedSubmissionId(slot.submission_id ?? '');
    setBadgeType(slot.badge_type === 'sponsored' || slot.badge_type === 'featured' ? slot.badge_type : 'editorial');
    setSendNotification(mode === 'pick');
    setEmailLanguage(getFeaturedEmailLanguage(slot.title ?? '', slot.description ?? ''));
    setCustomNote('');
    setEmailPreview(null);
    setEmailPreviewSubject('');
    setPreviewNote('');
    if (mode === 'duration' && slot.expires_at) {
      setDurationChoice('custom-date');
      setCustomDate(slot.expires_at.slice(0, 10));
    } else if (mode === 'duration' && slot.submission_id) {
      setDurationChoice('never');
      setCustomDate('');
    } else {
      setDurationChoice('7-days');
      setCustomDate('');
    }
    setCustomDays('7');
    setModal({ slotNumber: slot.slot_number, mode });
  };

  const chooseCandidate = (candidate: FeaturedDeveloperGameCandidate) => {
    setSelectedSubmissionId(candidate.submission_id);
    setEmailLanguage(getFeaturedEmailLanguage(candidate.title, candidate.description));
    setEmailPreview(null);
    setEmailPreviewSubject('');
    setPreviewNote('');
  };

  const chooseDuration = (choice: FeaturedDurationChoice) => {
    setDurationChoice(choice);
    setEmailPreview(null);
    setEmailPreviewSubject('');
    setPreviewNote('');
  };

  const handleEmailPreview = async () => {
    if (!modal || !selectedSubmissionId || !expiry.valid) return;
    setPreviewLoading(true);
    try {
      const preview = await previewFeaturedDeveloperGameEmail({
        submissionId: selectedSubmissionId,
        slotNumber: modal.slotNumber,
        language: emailLanguage,
        expiresAt: expiry.expiresAt,
        customNote,
      });
      setEmailPreview(preview);
      setEmailPreviewSubject(preview.subject);
      setPreviewNote(preview.editableNote);
    } catch (error) {
      showToast(`${copy.previewFailed}${error instanceof Error ? ` ${error.message}` : ''}`, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSave = async () => {
    if (!modal || !userId || !expiry.valid) return;
    const submissionId = modal.mode === 'duration' ? currentSlot?.submission_id : selectedSubmissionId;
    if (!submissionId) return;
    setSavingSlot(modal.slotNumber);
    try {
      await saveFeaturedDeveloperGameSlot({
        slotNumber: modal.slotNumber,
        submissionId,
        expiresAt: expiry.expiresAt,
        userId,
        badgeType,
      });
      let emailResult: Awaited<ReturnType<typeof sendFeaturedDeveloperGameEmail>> | null = null;
      let emailRequestError: string | undefined;
      let emailRequestStatus: number | undefined;
      let emailRequestUpstreamStatus: number | undefined;
      let emailRequestUpstreamCode: string | undefined;
      if (sendNotification) {
        try {
          emailResult = await sendFeaturedDeveloperGameEmail({
            submissionId,
            slotNumber: modal.slotNumber,
            language: emailLanguage,
            ...(emailPreview && emailPreviewSubject !== emailPreview.subject ? { editedSubject: emailPreviewSubject } : {}),
            ...(emailPreview
              ? { preparedNote: previewNote, noteAiPolished: emailPreview.aiPolished && previewNote === emailPreview.editableNote }
              : { customNote }),
          });
        } catch (error) {
          emailResult = null;
          const requestError = error as { code?: unknown; httpStatus?: unknown; upstreamStatus?: unknown; upstreamCode?: unknown };
          emailRequestError = typeof requestError.code === 'string'
            ? requestError.code
            : 'notification_request_failed';
          emailRequestStatus = typeof requestError.httpStatus === 'number' && Number.isInteger(requestError.httpStatus)
            ? requestError.httpStatus
            : undefined;
          emailRequestUpstreamStatus = typeof requestError.upstreamStatus === 'number' && Number.isInteger(requestError.upstreamStatus)
            ? requestError.upstreamStatus
            : undefined;
          emailRequestUpstreamCode = typeof requestError.upstreamCode === 'string'
            && (/^[A-Z0-9_]{2,80}$/.test(requestError.upstreamCode) || /^\d{5}$/.test(requestError.upstreamCode))
            ? requestError.upstreamCode
            : undefined;
        }
      }
      await refresh();
      if (!sendNotification) showToast(copy.saveSuccess, 'success');
      else if (emailResult?.emailSent && emailResult.aiPolished) showToast(copy.emailSavedAi, 'success');
      else if (emailResult?.emailSent) showToast(copy.emailSavedDefault, 'success');
      else showToast(`${copy.emailWarning} ${getEmailFailureMessage(
        copy,
        emailResult?.emailError ?? emailRequestError,
        emailResult?.emailStatus,
        emailResult?.providerStatus ?? emailRequestStatus,
        emailRequestUpstreamStatus,
        emailRequestUpstreamCode,
      )}`, 'error');
      setModal(null);
    } catch (error) {
      showToast(`${copy.saveFailed}${error instanceof Error ? ` ${error.message}` : ''}`, 'error');
    } finally {
      setSavingSlot(null);
    }
  };

  const handleRemove = async (slot: FeaturedDeveloperGameAdminSlot) => {
    setSavingSlot(slot.slot_number);
    try {
      await removeFeaturedDeveloperGameSlot(slot.slot_number);
      setSlots((current) => current.map((entry) => entry.slot_number === slot.slot_number ? emptySlot(slot.slot_number) : entry));
      showToast(copy.removeSuccess, 'success');
    } catch (error) {
      showToast(`${copy.removeFailed}${error instanceof Error ? ` ${error.message}` : ''}`, 'error');
    } finally {
      setSavingSlot(null);
    }
  };

  const updateRequestDraft = (request: FeaturedPromotionRequest, updates: Partial<PromotionRequestDraft>) => {
    setRequestDrafts((current) => {
      const previous = current[request.id] ?? makePromotionRequestDraft(request);
      const next = { ...previous, ...updates };
      if (updates.status !== undefined && updates.status !== previous.status) {
        next.preview = null;
        next.previewSubject = '';
        next.previewNote = '';
        next.previewBaseNote = '';
      }
      if (updates.emailLanguage !== undefined || updates.customNote !== undefined) {
        next.preview = null;
        next.previewSubject = '';
        next.previewNote = '';
        next.previewBaseNote = '';
      }
      return { ...current, [request.id]: next };
    });
  };

  const handlePromotionEmailPreview = async (request: FeaturedPromotionRequest) => {
    const draft = requestDrafts[request.id] ?? makePromotionRequestDraft(request);
    if (draft.status !== 'accepted' && draft.status !== 'declined') return;
    updateRequestDraft(request, { previewLoading: true });
    try {
      const preview = await previewPromotionDecisionEmail({
        requestId: request.id,
        decision: draft.status,
        language: draft.emailLanguage,
        customNote: draft.customNote,
      });
      setRequestDrafts((current) => ({
        ...current,
        [request.id]: {
          ...(current[request.id] ?? draft),
          preview,
          previewSubject: preview.subject,
          previewNote: preview.editableNote,
          previewBaseNote: preview.editableNote,
          previewLoading: false,
        },
      }));
    } catch (error) {
      updateRequestDraft(request, { previewLoading: false });
      showToast(`${copy.emailPreviewFailed} ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    }
  };

  const setPromotionNotificationResult = (request: FeaturedPromotionRequest, decision: 'accepted' | 'declined', language: FeaturedEmailLanguage, status: 'sent' | 'failed', error: string | null) => {
    const notifiedAt = new Date().toISOString();
    setPromotionRequests((current) => current.map((entry) => entry.id === request.id ? {
      ...entry,
      last_notified_at: notifiedAt,
      last_notification_status: status,
      last_notification_language: language,
      last_notification_decision: decision,
      last_notification_error: error,
    } : entry));
    notifyFeaturedPromotionRequestsChanged();
  };

  const handleSavePromotionRequest = async (request: FeaturedPromotionRequest) => {
    const draft = requestDrafts[request.id] ?? makePromotionRequestDraft(request);
    const decisionStatus = draft.status === 'accepted' || draft.status === 'declined' ? draft.status : null;
    const shouldSendEmail = Boolean(draft.sendNotification && decisionStatus && request.contact_channel === 'email');
    if (draft.sendNotification && decisionStatus && request.contact_channel === 'email' && !window.confirm(copy.decisionConfirm)) return;
    setSavingRequestId(request.id);
    try {
      await updateFeaturedPromotionRequestForAdmin({ id: request.id, status: draft.status, adminNotes: draft.adminNotes });
      setPromotionRequests((current) => current.map((entry) => entry.id === request.id
        ? { ...entry, status: draft.status, admin_notes: draft.adminNotes.trim() || null }
        : entry));
      if (!shouldSendEmail || !decisionStatus) {
        showToast(copy.decisionSavedInternal, 'success');
        return;
      }

      try {
        const result = await sendPromotionDecisionEmail({
          requestId: request.id,
          decision: decisionStatus,
          language: draft.emailLanguage,
          customNote: draft.customNote,
          ...(draft.preview ? {
            preparedNote: draft.previewNote,
            noteAiPolished: draft.preview.aiPolished && draft.previewNote === draft.previewBaseNote,
            editedSubject: draft.previewSubject,
          } : {}),
        });
        let notificationStatusSaved = result.notificationStatusSaved;
        if (!notificationStatusSaved) {
          try {
            await recordPromotionDecisionEmailFailure({
              requestId: request.id,
              decision: decisionStatus,
              language: draft.emailLanguage,
              errorCode: result.emailSent ? 'notification_status_update_failed' : result.error ?? 'email_delivery_failed',
              status: result.emailStatus,
            });
            notificationStatusSaved = true;
          } catch { /* The decision and delivery outcome remain visible in this session. */ }
        }
        setPromotionNotificationResult(request, decisionStatus, draft.emailLanguage, result.emailStatus, result.emailStatus === 'failed' ? result.error ?? 'email_delivery_failed' : null);
        if (result.emailSent) {
          showToast(notificationStatusSaved ? copy.decisionSavedEmailSent : copy.decisionSavedEmailLoggedWarning, notificationStatusSaved ? 'success' : 'error');
        } else {
          showToast(`${copy.decisionSavedEmailFailed} ${result.error ? getEmailFailureMessage(copy, result.error) : ''}`.trim(), 'error');
        }
      } catch (error) {
        const rawCode = error instanceof Error ? error.message : 'notification_request_failed';
        const safeCode = /^[A-Za-z0-9_]{2,80}$/.test(rawCode) ? rawCode.toLowerCase() : 'notification_request_failed';
        try {
          await recordPromotionDecisionEmailFailure({ requestId: request.id, decision: decisionStatus, language: draft.emailLanguage, errorCode: safeCode });
        } catch { /* The saved decision remains successful even if status recovery cannot reach Supabase. */ }
        setPromotionNotificationResult(request, decisionStatus, draft.emailLanguage, 'failed', safeCode);
        showToast(`${copy.decisionSavedEmailFailed} ${getEmailFailureMessage(copy, safeCode)}`, 'error');
      }
    } catch {
      showToast(copy.requestSaveFailed, 'error');
    } finally {
      setSavingRequestId(null);
    }
  };

  const handleAssignPromotionRequest = (request: FeaturedPromotionRequest) => {
    if (!request.submission_id || !candidates.some((candidate) => candidate.submission_id === request.submission_id)) return;
    const existing = slots.find((slot) => slot.submission_id === request.submission_id);
    const target = existing ?? slots.find((slot) => !slot.submission_id);
    if (!target) {
      showToast(copy.noEmptySlot, 'error');
      return;
    }
    setActivePanel('slots');
    openModal(target, 'pick');
    setSelectedSubmissionId(request.submission_id);
    setBadgeType(getSuggestedPromotionBadge(request.request_type));
    setDurationChoice(request.duration_days === 30 ? '30-days' : request.duration_days === 14 ? '14-days' : '7-days');
    setCustomDate('');
    showToast(interpolateSlot(copy.requestAssigned, target.slot_number), 'success');
  };

  const handleCopyPromotionContact = async (value: string) => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      showToast(copy.contactCopied, 'success');
    } catch {
      showToast(copy.contactCopyFailed, 'error');
    }
  };

  const openModalTitle = modal && currentSlot
    ? modal.mode === 'duration'
      ? interpolateSlot(copy.durationTitle, modal.slotNumber)
      : interpolateSlot(currentSlot.submission_id ? copy.changeTitle : copy.addTitle, modal.slotNumber)
    : '';

  return (
    <section className="min-w-0 space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">{copy.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{copy.subtitle}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span dir="ltr" className="tabular-nums">{new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(activeCount)} / 5</span>
          {copy.activeCount}
        </span>
      </header>

      <div role="tablist" aria-label={copy.title} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-white/10 bg-black/20 p-1">
        <button type="button" role="tab" aria-selected={activePanel === 'slots'} onClick={() => setActivePanel('slots')} className={`min-h-11 rounded-lg px-3 text-xs font-bold transition ${activePanel === 'slots' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>{copy.slotsTab}</button>
        <button type="button" role="tab" aria-selected={activePanel === 'requests'} onClick={() => setActivePanel('requests')} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-bold transition ${activePanel === 'requests' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
          {copy.promotionRequestsTab}
          {newPromotionRequestCount > 0 && <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] tabular-nums text-rose-200">{newPromotionRequestCount}</span>}
        </button>
        <button type="button" role="tab" aria-selected={activePanel === 'analytics'} onClick={() => setActivePanel('analytics')} className={`min-h-11 rounded-lg px-3 text-xs font-bold transition ${activePanel === 'analytics' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>{copy.analyticsTab}</button>
      </div>

      {loading && <p role="status" className="text-sm text-[var(--text-secondary)]">{isArabic ? 'جارٍ تحميل الخانات والألعاب…' : 'Loading slots and games…'}</p>}
      {activePanel === 'slots' && <div className="space-y-4">
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {slots.map((slot) => {
          const filled = Boolean(slot.submission_id);
          const isActive = Boolean(filled && slot.title && slot.starts_at && isFeaturedSlotActive(slot as { starts_at: string; expires_at: string | null }));
          const slotLabel = `${copy.slot} ${new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(slot.slot_number)}`;
          return (
            <article key={slot.slot_number} className={`min-w-0 rounded-2xl border p-3 ${filled ? 'border-white/10 bg-white/[0.03]' : 'border-dashed border-violet-400/25 bg-violet-500/[0.03]'}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{slotLabel}</h3>
                {filled && <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${isActive ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>{isActive ? copy.active : copy.expired}</span>}
              </div>
              {filled ? (
                <>
                  <div className="mt-3 flex min-w-0 items-center gap-2">
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-violet-950 to-slate-900 text-violet-300">
                      {slot.cover_image_url ? <img src={slot.cover_image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-bold text-[var(--text-primary)]">{slot.title || copy.unavailable}</p>
                      {slot.developer_name && <p className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]"><bdi>{slot.developer_name}</bdi></p>}
                    </div>
                  </div>
                  <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 font-bold text-[var(--text-secondary)]">{copy.platform[(slot.platform ?? 'web') as keyof typeof copy.platform] ?? slot.platform}</span>
                    {slot.genre && <span className="max-w-full truncate rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[var(--text-secondary)]">{slot.genre}</span>}
                    <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2 py-1 font-bold text-violet-200">{slot.badge_type === 'sponsored' ? copy.badgeSponsored : slot.badge_type === 'featured' ? copy.badgeFeatured : copy.badgeEditorial}</span>
                  </div>
                  <p className="mt-3 flex min-w-0 items-start gap-1.5 text-xs leading-5 text-[var(--text-secondary)]">
                    {slot.expires_at ? <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                    <span>{slot.starts_at ? getFeaturedDurationLabel({ starts_at: slot.starts_at, expires_at: slot.expires_at }, lang) : copy.expired}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => openModal(slot, 'pick')} className="min-h-11 rounded-lg border border-white/10 px-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-violet-400/40">{copy.changeGame}</button>
                    <button type="button" onClick={() => openModal(slot, 'duration')} className="min-h-11 rounded-lg border border-violet-400/20 bg-violet-500/10 px-2.5 text-xs font-bold text-violet-200 hover:bg-violet-500/20">{copy.duration}</button>
                    <button type="button" disabled={savingSlot === slot.slot_number} onClick={() => void handleRemove(slot)} className="ms-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{copy.remove}</button>
                  </div>
                </>
              ) : (
                <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300"><Star className="h-5 w-5" /></span>
                  <button type="button" onClick={() => openModal(slot, 'pick')} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white transition hover:bg-violet-500"><ImagePlus className="h-4 w-4" />+ {copy.addGame}</button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {modal && currentSlot && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black/75 p-4 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && savingSlot === null) setModal(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="featured-games-modal-title" className="my-auto flex max-h-[90dvh] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11101b] shadow-2xl">
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 id="featured-games-modal-title" className="font-display text-lg font-extrabold text-white">{openModalTitle}</h3>
                <p className="mt-1 text-xs text-slate-400">{copy.subtitle}</p>
              </div>
              <button type="button" disabled={savingSlot !== null} aria-label={isArabic ? 'إغلاق' : 'Close'} onClick={() => setModal(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 disabled:opacity-50"><X className="h-5 w-5" /></button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-violet-400/30 [&::-webkit-scrollbar-track]:bg-transparent">
              {modal.mode === 'pick' ? (
                <div className="space-y-3">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input autoFocus type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 ps-10 pe-3 text-base text-white placeholder:text-slate-500 sm:text-sm" />
                  </label>
                  <div className="space-y-2">
                    {filteredCandidates.map((candidate) => {
                      const assignedSlot = slots.find((slot) => slot.submission_id === candidate.submission_id && slot.slot_number !== modal.slotNumber);
                      const disabled = Boolean(assignedSlot);
                      const selected = selectedSubmissionId === candidate.submission_id;
                      return (
                        <button key={candidate.submission_id} type="button" disabled={disabled} onClick={() => chooseCandidate(candidate)} className={`flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl border p-2.5 text-start transition ${disabled ? 'cursor-not-allowed border-white/5 bg-white/[0.02] opacity-60' : selected ? 'border-violet-400/50 bg-violet-500/10' : 'border-white/10 bg-white/[0.025] hover:border-violet-400/30'}`}>
                          <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-900 text-violet-300">
                            {candidate.cover_image_url ? <img src={candidate.cover_image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4" />}
                          </div>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-white">{candidate.title}</span>
                            <span className="mt-1 block truncate text-xs text-slate-400"><bdi>{candidate.developer_name}</bdi> · {candidate.genre} · {copy.platform[candidate.platform as keyof typeof copy.platform] ?? candidate.platform}</span>
                          </span>
                          <span className="shrink-0 text-[10px] font-semibold text-violet-200">{disabled ? interpolateSlot(copy.alreadyAssigned, assignedSlot!.slot_number) : selected ? '✓' : ''}</span>
                        </button>
                      );
                    })}
                    {filteredCandidates.length === 0 && <p className="rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-sm text-slate-400">{copy.noResults}</p>}
                  </div>
                  {selectedCandidate && <p className="text-xs font-semibold text-violet-200"><bdi>{selectedCandidate.title}</bdi> · {copy.selectGame}</p>}
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-200">
                  <bdi>{currentSlot.title || copy.unavailable}</bdi>
                  {currentSlot.developer_name ? <span className="ms-2 text-xs text-slate-400"><bdi>{currentSlot.developer_name}</bdi></span> : null}
                </div>
              )}

              <fieldset className="mt-5 space-y-3">
                <legend className="mb-2 text-sm font-bold text-white">{copy.duration}</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {([
                    ['3-days', copy.presets.threeDays],
                    ['7-days', copy.presets.oneWeek],
                    ['14-days', copy.presets.twoWeeks],
                    ['30-days', copy.presets.oneMonth],
                    ['never', copy.presets.noExpiry],
                  ] as Array<[FeaturedDurationChoice, string]>).map(([choice, label]) => (
                    <button key={choice} type="button" aria-pressed={durationChoice === choice} onClick={() => chooseDuration(choice)} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition ${durationChoice === choice ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-violet-400/30'}`}>{label}</button>
                  ))}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${durationChoice === 'custom-days' ? 'border-violet-400/40 bg-violet-500/10 text-white' : 'border-white/10 text-slate-300'}`}>
                    <input type="radio" name="featured-duration" checked={durationChoice === 'custom-days'} onChange={() => chooseDuration('custom-days')} />{copy.customDays}
                    <input type="number" min="1" max="365" value={customDays} disabled={durationChoice !== 'custom-days'} onChange={(event) => { setCustomDays(event.target.value); chooseDuration('custom-days'); }} className={`ms-auto w-20 rounded-md border border-white/10 bg-black/20 px-2 py-1 text-center text-base text-white transition-opacity sm:text-sm ${durationChoice === 'custom-days' ? '' : 'cursor-not-allowed opacity-40'}`} aria-label={copy.customDaysHint} />
                  </label>
                  <label className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${durationChoice === 'custom-date' ? 'border-violet-400/40 bg-violet-500/10 text-white' : 'border-white/10 text-slate-300'}`}>
                    <input type="radio" name="featured-duration" checked={durationChoice === 'custom-date'} onChange={() => chooseDuration('custom-date')} />{copy.customDate}
                    <input type="date" min={new Date().toISOString().slice(0, 10)} value={customDate} onChange={(event) => { setCustomDate(event.target.value); chooseDuration('custom-date'); }} className="ms-auto min-w-0 max-w-[9rem] rounded-md border border-white/10 bg-black/20 px-2 py-1 text-base text-white sm:text-sm" aria-label={copy.customDate} />
                  </label>
                </div>
                <p aria-live="polite" className={`text-xs ${expiry.valid ? 'text-slate-300' : 'text-amber-200'}`}>
                  {expiry.valid && previewDate ? <>{copy.previewUntil}: <span dir="ltr" className="ms-1 inline-block tabular-nums">{previewDate}</span></> : expiry.valid ? copy.previewPermanent : copy.invalidDuration}
                </p>
              </fieldset>

              <fieldset className="mt-4 space-y-2">
                <legend className="text-sm font-bold text-white">{copy.badgeType}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {([
                    ['editorial', copy.badgeEditorial],
                    ['featured', copy.badgeFeatured],
                    ['sponsored', copy.badgeSponsored],
                  ] as Array<[FeaturedSlotBadgeType, string]>).map(([type, label]) => (
                    <button key={type} type="button" aria-pressed={badgeType === type} onClick={() => setBadgeType(type)} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition ${badgeType === type ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-violet-400/30'}`}>{label}</button>
                  ))}
                </div>
              </fieldset>

              <DeveloperEmailComposer
                isArabic={isArabic}
                copy={copy}
                enabled={sendNotification}
                onEnabledChange={(enabled) => { setSendNotification(enabled); setEmailPreview(null); setEmailPreviewSubject(''); setPreviewNote(''); }}
                language={emailLanguage}
                onLanguageChange={(language) => { setEmailLanguage(language); setEmailPreview(null); setEmailPreviewSubject(''); setPreviewNote(''); }}
                customNote={customNote}
                onCustomNoteChange={(note) => { setCustomNote(note); setEmailPreview(null); setEmailPreviewSubject(''); setPreviewNote(''); }}
                preview={emailPreview}
                previewSubject={emailPreviewSubject}
                onPreviewSubjectChange={setEmailPreviewSubject}
                previewNote={previewNote}
                onPreviewNoteChange={setPreviewNote}
                previewLoading={previewLoading}
                onPreview={() => void handleEmailPreview()}
                previewDisabled={!expiry.valid}
                controlsEnabled={Boolean(selectedSubmissionId)}
              />
            </div>

            <footer className="sticky bottom-0 flex shrink-0 flex-wrap justify-end gap-2 border-t border-white/10 bg-[#11101b] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              <button type="button" disabled={savingSlot !== null} onClick={() => setModal(null)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-300 hover:bg-white/5 disabled:opacity-50">{copy.cancel}</button>
              <button type="button" disabled={savingSlot !== null || previewLoading || !expiry.valid || !userId || (modal.mode === 'pick' && !selectedSubmissionId) || (sendNotification && !selectedSubmissionId)} onClick={() => void handleSave()} className="min-h-11 rounded-lg bg-violet-600 px-5 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-70">{savingSlot === modal.slotNumber ? copy.saving : copy.save}</button>
            </footer>
          </div>
        </div>
      )}
      </div>}

      {activePanel === 'requests' && <section aria-label={copy.promotionRequestsTab} className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={copy.statusLabel}>
          {(['all', 'new', 'reviewing', 'accepted', 'declined'] as const).map((status) => (
            <button key={status} type="button" aria-pressed={requestFilter === status} onClick={() => setRequestFilter(status)} className={`min-h-11 rounded-full border px-3 text-xs font-bold transition ${requestFilter === status ? 'border-violet-400/40 bg-violet-600 text-white' : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-violet-400/25 hover:text-white'}`}>{copy.requestFilters[status]}</button>
          ))}
        </div>
        {filteredPromotionRequests.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">{copy.noPromotionRequests}</p> : (
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            {filteredPromotionRequests.map((request) => {
              const draft = requestDrafts[request.id] ?? makePromotionRequestDraft(request);
              const gameUrlIsSafe = isValidFeaturedPromotionUrl(request.game_url);
              const createdAt = new Date(request.created_at);
              const linkedGame = request.submission_id
                ? candidates.find((candidate) => candidate.submission_id === request.submission_id) ?? null
                : null;
              const linkedGameUrl = linkedGame && isSafeFeaturedGameRoute(linkedGame.published_route)
                ? new URL(linkedGame.published_route, 'https://www.playforgehub.me').href
                : null;
              const canAssign = Boolean(linkedGame && draft.status === 'accepted'
                && slots.some((slot) => !slot.submission_id || slot.submission_id === request.submission_id));
              const decisionStatus = draft.status === 'accepted' || draft.status === 'declined' ? draft.status : null;
              const notificationDate = request.last_notified_at ? new Date(request.last_notified_at) : null;
              const hasSentNotificationDate = request.last_notification_status === 'sent'
                && notificationDate && !Number.isNaN(notificationDate.getTime());
              const notificationStatusText = request.last_notification_status === 'failed'
                ? copy.notificationFailed
                : hasSentNotificationDate ? null : copy.notificationNotSent;
              const notificationSentParts = copy.notificationSent
                .replace('{decision}', copy.requestFilters[request.last_notification_decision ?? 'accepted'])
                .split('{date}');
              return (
                <article key={request.id} className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="break-words font-display text-base font-extrabold text-white">{request.game_title}</h3>
                      {gameUrlIsSafe && <a href={request.game_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 max-w-full items-center gap-1.5 break-all text-xs text-violet-300 hover:text-violet-200"><ExternalLink className="h-3.5 w-3.5 shrink-0" />{copy.requestGameLink}</a>}
                    </div>
                    <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-[10px] font-bold text-violet-200">{copy.requestTypes[request.request_type]}</span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full border px-2.5 py-1 font-bold ${linkedGameUrl ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/20 bg-amber-500/10 text-amber-100'}`}>
                      {linkedGameUrl ? copy.linkedGameStatus : copy.legacyGameStatus}
                    </span>
                    {linkedGameUrl && <a href={linkedGameUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 font-semibold text-slate-200 hover:border-violet-400/30 hover:text-violet-100"><ExternalLink className="h-3.5 w-3.5" />{copy.openPublishedGame}</a>}
                    {canAssign && <button type="button" onClick={() => handleAssignPromotionRequest(request)} className="min-h-11 rounded-lg border border-violet-400/25 px-2.5 font-bold text-violet-200 hover:bg-violet-500/10">{copy.addToActiveSlots}</button>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                    <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1">{copy.requestDuration.replace('{days}', String(request.duration_days))}</span>
                    {request.budget_offer && <span className="max-w-full break-words rounded-full border border-white/10 bg-black/20 px-2.5 py-1">{copy.budgetOffer}: <bdi dir="auto">{request.budget_offer}</bdi></span>}
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-black/20 px-2.5 py-1">
                      {copy.contactChannels[request.contact_channel]}: <bdi dir={request.contact_channel === 'email' ? 'ltr' : 'auto'} className="max-w-[13rem] break-all font-semibold">{request.contact_value}</bdi>
                      <button type="button" aria-label={`${copy.copyContact}: ${request.contact_value}`} onClick={() => void handleCopyPromotionContact(request.contact_value)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1.5 text-violet-300 hover:bg-violet-500/10"><Copy className="h-3.5 w-3.5" />{copy.copyContact}</button>
                    </span>
                  </div>
                  {request.notes && <p dir="auto" className="whitespace-pre-wrap break-words rounded-xl border border-white/5 bg-black/15 p-3 text-sm leading-6 text-slate-300">{request.notes}</p>}
                  <p className="text-[10px] text-slate-500">{copy.requestCreated}: <bdi dir="ltr" className="inline-block tabular-nums">{Number.isNaN(createdAt.getTime()) ? request.created_at : createdAt.toLocaleString('en-GB')}</bdi></p>
                  <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <label className="block min-w-0 text-xs font-bold text-slate-300">
                      <span>{copy.statusLabel}</span>
                      <select value={draft.status} onChange={(event) => updateRequestDraft(request, { status: event.target.value as FeaturedPromotionStatus })} className="mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#151321] px-3 text-sm text-white focus:border-violet-400 focus:outline-none">
                        {(['new', 'reviewing', 'accepted', 'declined'] as FeaturedPromotionStatus[]).map((status) => <option key={status} value={status}>{copy.requestFilters[status]}</option>)}
                      </select>
                    </label>
                    <label className="block min-w-0 text-xs font-bold text-slate-300">
                      <span>{copy.requestAdminNotes}</span>
                      <textarea aria-label={copy.requestAdminNotes} maxLength={1000} rows={2} value={draft.adminNotes} onChange={(event) => updateRequestDraft(request, { adminNotes: event.target.value })} className="mt-1.5 min-h-11 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none" />
                      <span className="mt-1 block text-[10px] leading-4 text-slate-500">{copy.requestInternalNotesHint}</span>
                    </label>
                  </div>
                  <p role="status" className={`text-xs ${request.last_notification_status === 'failed' ? 'text-rose-200' : request.last_notification_status === 'sent' ? 'text-emerald-200' : 'text-slate-500'}`}>
                    {copy.emailStatusLabel}: {notificationStatusText ?? <>{notificationSentParts[0]}<bdi dir="ltr" className="inline-block tabular-nums">{notificationDate!.toLocaleString('en-GB')}</bdi>{notificationSentParts[1]}</>}
                    {request.last_notification_status === 'failed' && request.last_notification_error && <bdi dir="ltr" className="ms-1 text-[10px] text-slate-400">({request.last_notification_error})</bdi>}
                  </p>
                  {decisionStatus && request.contact_channel === 'email' && <DeveloperEmailComposer
                    isArabic={isArabic}
                    copy={copy}
                    enabled={draft.sendNotification}
                    onEnabledChange={(enabled) => updateRequestDraft(request, { sendNotification: enabled })}
                    language={draft.emailLanguage}
                    onLanguageChange={(language) => updateRequestDraft(request, { emailLanguage: language })}
                    customNote={draft.customNote}
                    onCustomNoteChange={(note) => updateRequestDraft(request, { customNote: note })}
                    preview={draft.preview}
                    previewSubject={draft.previewSubject}
                    onPreviewSubjectChange={(subject) => updateRequestDraft(request, { previewSubject: subject })}
                    previewNote={draft.previewNote}
                    onPreviewNoteChange={(note) => updateRequestDraft(request, { previewNote: note })}
                    previewLoading={draft.previewLoading}
                    onPreview={() => void handlePromotionEmailPreview(request)}
                    noteLabel={copy.emailDecisionNote}
                    previewToLabel={copy.emailToLabel}
                    previewReplyToLabel={copy.emailReplyToLabel}
                    previewTo={request.contact_value}
                    previewReplyTo="playforgehub@playforgehub.me"
                    originalPreviewNote={draft.customNote}
                    previewDisabled={savingRequestId === request.id}
                  />}
                  {decisionStatus && request.contact_channel !== 'email' && <p className="rounded-xl border border-amber-400/15 bg-amber-500/[0.05] p-3 text-xs leading-5 text-amber-100">{copy.emailContactUnavailable}</p>}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-2">
                    <button type="button" disabled={savingRequestId === request.id || draft.previewLoading} onClick={() => void handleSavePromotionRequest(request)} className="min-h-11 rounded-lg bg-violet-600 px-4 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-60">{savingRequestId === request.id ? copy.saving : draft.sendNotification && decisionStatus && request.contact_channel === 'email' ? copy.saveDecisionWithEmail : copy.saveInternalOnly}</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>}

      {activePanel === 'analytics' && <FeaturedSlotAnalyticsPanel />}
    </section>
  );
};