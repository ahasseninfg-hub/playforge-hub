import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, RefreshCw, Save, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AdminScopes, GameSubmission, GameSubmissionPlatform, GameSubmissionStatus } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { dataProvider } from '../../services/dataProvider';
import { logAdminActivity } from '../../services/adminAuditService';
import { supabase } from '../../services/supabaseClient';
import { AdminCoverImageField } from '../AdminCoverImageField';
import { useFormImagePaste } from '../../hooks/useFormImagePaste';
import { ResponsivePagination } from '../ResponsivePagination';
import { isSafeAdminCoverUrl } from '../../utils/adminCoverUpload';
import { validateGameSubmission } from '../../utils/gameSubmission';
import { gameFromSubmission } from '../../utils/gameSubmissionPublish';
import { emptyOptionalGameDetails, optionalDetailsToMetadata, readOptionalGameDetails, type OptionalGameDetails } from '../../utils/gameDetails';
import { getSubmissionRoute, listGameSubmissionsForReview, listSubmissionReferralSourcesForAdmin, updateGameSubmission } from '../../services/gameSubmissionService';
import { previewGameSubmissionEmail, sendGameSubmissionEmail } from '../../services/featuredDeveloperGamesService';
import { triggerSeoRebuild } from '../../services/seoRebuildService';
import { formatGameSubmissionError, getPendingCountAfterReview } from '../../utils/gameSubmissionErrors';
import { normalizeUnifiedCategory, preserveLegacyGenreAsTag } from '../../utils/unifiedCategories';
import { UnifiedCategorySelect } from '../UnifiedCategorySelect';
import { createSubmissionDraftUpdates, filterGameSubmissions, getSubmissionEmailErrorMessage, getSubmissionFilterCounts, type SubmissionReviewPlatformFilter, type SubmissionReviewStatusFilter } from '../../utils/gameSubmissionReview';
import { SubmissionLoadErrorBanner } from './GameSubmissionStatus';
import { GameSubmissionActions } from './GameSubmissionActions';
import { GameSubmissionSummary } from './GameSubmissionSummary';
import { OptionalGameDetailsFields } from './OptionalGameDetailsFields';
import { DeveloperEmailComposer } from './DeveloperEmailComposer';
import { getFeaturedEmailLanguage, type FeaturedDeveloperEmailPreview, type FeaturedEmailLanguage } from '../../utils/featuredDeveloperGames';
import { getSubmissionReferralBreakdown, type SubmissionReferralSource } from '../../utils/submissionReferralSource';

type StatusFilter = SubmissionReviewStatusFilter;
type PlatformFilter = SubmissionReviewPlatformFilter;
type EditingMode = 'edit' | 'reject' | 'approve' | 'email';

type GameSubmissionScope = 'manage_pc_games' | 'manage_mobile_games' | 'manage_web_games';
const PLATFORM_SCOPE: Record<GameSubmissionPlatform, GameSubmissionScope> = { pc: 'manage_pc_games', mobile: 'manage_mobile_games', web: 'manage_web_games' };

export const GameSubmissionsAdminPanel: React.FC<{
  isArabic: boolean;
  isOwner: boolean;
  scopes: AdminScopes;
  onPendingCountChange: (count: number | null) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ isArabic, isOwner, scopes, onPendingCountChange, showToast }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const { user } = useAuth();
  const { t } = useLanguage();
  const [rows, setRows] = useState<GameSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');
  const [referralFilter, setReferralFilter] = useState<SubmissionReferralSource | 'all'>('all');
  const [showReferralBreakdown, setShowReferralBreakdown] = useState(false);
  const [referralSourcesAvailable, setReferralSourcesAvailable] = useState<boolean | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<GameSubmission | null>(null);
  const [editingMode, setEditingMode] = useState<EditingMode>('edit');
  const [platformMetaText, setPlatformMetaText] = useState('');
  const [gameDetails, setGameDetails] = useState<OptionalGameDetails>(emptyOptionalGameDetails);
  const [platformMetaError, setPlatformMetaError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [notificationBusy, setNotificationBusy] = useState<Record<string, boolean>>({});
  const [notificationErrors, setNotificationErrors] = useState<Record<string, string>>({});
  const [sendNotification, setSendNotification] = useState(true);
  const [emailLanguage, setEmailLanguage] = useState<FeaturedEmailLanguage>('en');
  const [customEmailNote, setCustomEmailNote] = useState('');
  const [emailPreview, setEmailPreview] = useState<FeaturedDeveloperEmailPreview | null>(null);
  const [emailPreviewSubject, setEmailPreviewSubject] = useState('');
  const [previewNote, setPreviewNote] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const refreshVersion = useRef(0);

  const refresh = useCallback(async () => {
    const requestVersion = ++refreshVersion.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [all, referralResult] = await Promise.all([
        listGameSubmissionsForReview(),
        listSubmissionReferralSourcesForAdmin().catch(() => ({ sources: [], available: false })),
      ]);
      if (requestVersion !== refreshVersion.current) return;
      const uniqueRows = [...new Map(all.map((item) => [item.id, item])).values()];
      const sourcesBySubmission = new Map(referralResult.sources.map((source) => [source.submission_id, source]));
      setRows(uniqueRows.map((item) => {
        const source = sourcesBySubmission.get(item.id);
        return { ...item, referral_source: source?.referral_source ?? null, referral_source_other: source?.referral_source_other ?? null };
      }));
      setReferralSourcesAvailable(referralResult.available);
      onPendingCountChange(uniqueRows.filter((item) => item.status === 'pending').length);
    } catch (error) {
      if (requestVersion !== refreshVersion.current) return;
      setLoadError(formatGameSubmissionError(error));
      onPendingCountChange(null);
    } finally {
      if (requestVersion === refreshVersion.current) setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void refresh();
    window.addEventListener('focus', refresh);
    const channel = supabase?.channel(`admin-submission-queue-${user?.id ?? 'session'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_submissions' }, () => { void refresh(); })
      .subscribe();
    return () => {
      window.removeEventListener('focus', refresh);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [refresh, user?.id]);

  const filtered = useMemo(() => filterGameSubmissions(rows, platform, status, search)
    .filter((item) => referralFilter === 'all' || item.referral_source === referralFilter), [rows, platform, status, search, referralFilter]);
  const filterCounts = useMemo(() => getSubmissionFilterCounts(rows, search), [rows, search]);
  const referralBreakdown = useMemo(() => getSubmissionReferralBreakdown(rows), [rows]);
  const referralSourceCount = referralBreakdown.totalResponses;
  const pageCount = Math.max(1, Math.ceil(filtered.length / 24));
  const visibleRows = filtered.slice((page - 1) * 24, page * 24);

  useEffect(() => { setPage(1); }, [platform, status, search, referralFilter]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);

  const saveEdits = async () => {
    if (!editing) return;
    let platformMeta: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(platformMetaText);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('Expected a JSON object.');
      platformMeta = parsed as Record<string, unknown>;
    } catch {
      setPlatformMetaError(text('يجب أن تكون بيانات المنصة كائن JSON صالحاً.', 'Platform metadata must be a valid JSON object.'));
      return;
    }
    if (!isOwner && !scopes[PLATFORM_SCOPE[editing.platform]]) {
      showToast(text('لا تملك صلاحية لهذه المنصة.', 'You do not have permission for this platform.'), 'error');
      return;
    }
    const draft = { ...editing, platform_meta: platformMeta };
    setSaving(true);
    try {
      const stored = await updateGameSubmission(draft.id, createSubmissionDraftUpdates(draft));
      setRows((current) => current.map((item) => item.id === stored.id
        ? { ...stored, referral_source: item.referral_source ?? null, referral_source_other: item.referral_source_other ?? null }
        : item));
      setEditing(null);
      setPlatformMetaError('');
      const section = stored.platform === 'pc' ? 'pc_games' : stored.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: 'update', targetId: stored.id, targetTitle: stored.title, details: { submissionEdit: true } });
      showToast(text('تم حفظ التعديلات.', 'Edits saved.'), 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر الحفظ.', 'Could not save edits.'), 'error'); }
    finally { setSaving(false); }
  };

  const resetEmailPreview = () => {
    setEmailPreview(null);
    setEmailPreviewSubject('');
    setPreviewNote('');
  };

  const handleEmailPreview = async () => {
    if (!editing || editingMode === 'edit') return;
    const decision: 'approved' | 'rejected' = editingMode === 'approve'
      ? 'approved'
      : editingMode === 'reject' ? 'rejected' : editing.status as 'approved' | 'rejected';
    setPreviewLoading(true);
    try {
      const suggestedRoute = decision === 'approved' && editing.status === 'pending'
        ? getSubmissionRoute(editing.platform, gameFromSubmission(editing).slug)
        : editing.published_route ?? undefined;
      const preview = await previewGameSubmissionEmail({
        submissionId: editing.id,
        platform: editing.platform,
        decision,
        language: emailLanguage,
        customNote: customEmailNote,
        ...(decision === 'rejected' ? { reviewNote: editing.status === 'pending'
          ? reviewNote.trim() || text('يرجى مراجعة الرابط والبيانات ثم إعادة الإرسال.', 'Please review the link and details before resubmitting.')
          : editing.review_note ?? '' } : {}),
        ...(suggestedRoute ? { publishedRoute: suggestedRoute } : {}),
      });
      setEmailPreview(preview);
      setEmailPreviewSubject(preview.subject);
      setPreviewNote(preview.editableNote);
    } catch (error) {
      const safeCode = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'notification_request_failed';
      showToast(`${text('تعذر إعداد المعاينة:', 'Could not prepare preview:')} ${safeCode}`, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const sendSubmissionNotification = async (
    item: GameSubmission,
    decision: 'approved' | 'rejected',
    afterReview: boolean,
  ) => {
    setNotificationBusy((current) => ({ ...current, [item.id]: true }));
    try {
      const result = await sendGameSubmissionEmail({
        submissionId: item.id,
        platform: item.platform,
        decision,
        language: emailLanguage,
        customNote: customEmailNote,
        ...(decision === 'rejected' ? { reviewNote: item.review_note ?? '' } : {}),
        ...(emailPreview ? {
          preparedNote: previewNote,
          noteAiPolished: emailPreview.aiPolished && previewNote === emailPreview.editableNote,
          editedSubject: emailPreviewSubject,
        } : {}),
        skipEmail: !sendNotification,
      });
      setRows((current) => current.map((row) => row.id === item.id ? { ...row, email_notification_status: result.emailStatus } : row));
      if (result.emailError) setNotificationErrors((current) => ({ ...current, [item.id]: result.emailError! }));
      else setNotificationErrors((current) => { const next = { ...current }; delete next[item.id]; return next; });

      if (!sendNotification) {
        showToast(afterReview ? t.adminSubmissionEmail.savedWithoutEmail : t.adminSubmissionEmail.savedWithoutEmail, 'success');
      } else if (result.emailSent) {
        const aiPolished = result.aiPolished;
        showToast(afterReview
          ? aiPolished ? t.adminSubmissionEmail.savedAi : t.adminSubmissionEmail.savedDefault
          : aiPolished ? t.adminSubmissionEmail.emailSentAi : t.adminSubmissionEmail.emailSentDefault, 'success');
      } else {
        const code = result.emailError ?? 'notification_request_failed';
        const reason = getSubmissionEmailErrorMessage(code, isArabic);
        const statusText = result.providerStatus ? ` HTTP ${result.providerStatus}` : '';
        showToast(`${afterReview ? t.adminSubmissionEmail.emailWarning : t.adminSubmissionEmail.deliveryFailed} ${reason}${statusText} (${code})`, 'error');
      }
    } catch (error) {
      const errorRecord = error && typeof error === 'object' ? error as { code?: unknown; httpStatus?: unknown } : {};
      const code = typeof errorRecord.code === 'string' && /^[A-Z0-9_]{2,80}$/.test(errorRecord.code)
        ? errorRecord.code
        : 'notification_request_failed';
      const httpStatus = Number.isInteger(errorRecord.httpStatus) ? ` HTTP ${Number(errorRecord.httpStatus)}` : '';
      const message = getSubmissionEmailErrorMessage(code, isArabic);
      setRows((current) => current.map((row) => row.id === item.id ? { ...row, email_notification_status: 'failed' } : row));
      setNotificationErrors((current) => ({ ...current, [item.id]: code }));
      showToast(`${afterReview ? t.adminSubmissionEmail.emailWarning : t.adminSubmissionEmail.deliveryFailed} ${message}${httpStatus} (${code})`, 'error');
    } finally {
      setNotificationBusy((current) => ({ ...current, [item.id]: false }));
    }
  };

  const review = async (original: GameSubmission, decision: Exclude<GameSubmissionStatus, 'pending'>, candidate = original) => {
    if (!user || !isOwner && !scopes[PLATFORM_SCOPE[original.platform]] || !isOwner && !scopes[PLATFORM_SCOPE[candidate.platform]]) return;
    let candidateMeta = candidate.platform_meta;
    if (editing?.id === original.id && editingMode === 'edit') {
      try {
        const parsed: unknown = JSON.parse(platformMetaText);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('Invalid metadata.');
        candidateMeta = parsed as Record<string, unknown>;
        setPlatformMetaError('');
      } catch {
        setPlatformMetaError(text('يجب أن تكون بيانات المنصة كائن JSON صالحاً.', 'Platform metadata must be a valid JSON object.'));
        return;
      }
    }
    const item = { ...candidate, platform_meta: candidateMeta };
    const savedReviewNote = decision === 'rejected'
      ? reviewNote.trim() || text('يرجى مراجعة الرابط والبيانات ثم إعادة الإرسال.', 'Please review the link and details before resubmitting.')
      : null;
    setSaving(true);
    try {
      let publishedId: string | null = null;
      let publishedRoute: string | null = null;
      if (decision === 'approved') {
        const game = gameFromSubmission(item);
        const errorCode = validateGameSubmission({
          platform: item.platform,
          title: item.title,
          developerName: item.developer_name,
          contactEmail: item.contact_email,
          description: item.description,
          genre: item.genre,
          gameUrl: item.game_url,
          coverImageUrl: item.cover_image_url,
          platformMeta: { ...item.platform_meta, store: String(item.platform_meta.store ?? '').toLowerCase(), mobileOs: item.platform_meta.mobileOs },
        });
        if (errorCode) throw new Error(`Please fix the submission link or metadata before approval (${errorCode}).`);
        if (!isSafeAdminCoverUrl(item.cover_image_url)) throw new Error('The cover URL is invalid.');
        const catalogRows = item.platform === 'pc'
          ? await dataProvider.listOfficialPcGamesForAdmin()
          : item.platform === 'mobile'
            ? await dataProvider.listMobileGamesForAdmin()
            : await dataProvider.listCatalogGamesForAdmin();
        const priorPublish = catalogRows.find((entry) => !entry.isBuiltin && entry.game.catalog === game.catalog
          && (entry.game.payload as Record<string, unknown> | null)?.developerSubmissionId === item.id);
        const duplicateSlug = catalogRows.find((entry) => entry.game.catalog === game.catalog && entry.game.slug === game.slug);
        if (priorPublish) {
          publishedId = priorPublish.game.id ?? null;
        } else {
          if (duplicateSlug) throw new Error(`A ${game.catalog} game already uses the slug "${game.slug}". Edit the submission slug/title before approving.`);
          const saved = await dataProvider.saveManagedGame(game, 'add');
          publishedId = saved.id ?? null;
        }
        publishedRoute = getSubmissionRoute(item.platform, game.slug);
      }
      const updated = await updateGameSubmission(item.id, {
        developer_name: item.developer_name,
        platform: item.platform,
        title: item.title,
        description: item.description,
        genre: item.genre,
        tags: item.tags,
        game_url: item.game_url,
        cover_image_url: item.cover_image_url,
        platform_meta: item.platform_meta,
        status: decision,
        review_note: savedReviewNote,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        published_game_id: publishedId,
        published_route: publishedRoute,
      });
      if (decision === 'approved') {
        void triggerSeoRebuild({ reason: 'submission-approved' }).then((result) => {
          if (result.triggered) showToast(text('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
        });
      }
      const updatedWithReferral = {
        ...updated,
        referral_source: item.referral_source ?? null,
        referral_source_other: item.referral_source_other ?? null,
      };
      setRows((current) => current.map((row) => row.id === updated.id ? updatedWithReferral : row));
      onPendingCountChange(getPendingCountAfterReview(rows, updated.id, decision));
      setPlatformMetaError('');
      const emailItem = { ...updatedWithReferral, review_note: savedReviewNote };
      await sendSubmissionNotification(emailItem, decision, true);
      const section = item.platform === 'pc' ? 'pc_games' : item.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: decision === 'approved' ? 'create' : 'update', targetId: item.id, targetTitle: item.title, details: { submission: decision } });
      setEditing(null);
      setEditingMode('edit');
      setReviewNote('');
    } catch (error) { showToast(formatGameSubmissionError(error), 'error'); }
    finally { setSaving(false); }
  };

  const uploadCover = async (file: File) => {
    if (!editing) return;
    setUploading(true);
    try {
      const scope = PLATFORM_SCOPE[editing.platform];
      const uploaded = await dataProvider.uploadAdminGameAsset(file, 'cover', scope);
      setEditing((current) => current ? { ...current, cover_image_url: uploaded.url } : current);
    } catch (error) { showToast(formatGameSubmissionError(error), 'error'); }
    finally { setUploading(false); }
  };

  const editingCoverPaste = useFormImagePaste({
    coverIsSet: Boolean(editing?.cover_image_url),
    onCover: (file) => { void uploadCover(file); },
  });

  const startEditing = (item: GameSubmission, mode: EditingMode) => {
    setEditing({ ...item, genre: normalizeUnifiedCategory(item.genre), tags: preserveLegacyGenreAsTag(item.genre, item.tags ?? []), platform_meta: { ...(item.platform_meta ?? {}) } });
    setEditingMode(mode);
    setPlatformMetaText(JSON.stringify(item.platform_meta ?? {}, null, 2));
    setGameDetails(readOptionalGameDetails(item.platform_meta));
    setPlatformMetaError('');
    setReviewNote(mode === 'reject' ? '' : item.review_note ?? '');
    setSendNotification(true);
    setEmailLanguage(getFeaturedEmailLanguage(item.title, item.description));
    setCustomEmailNote('');
    resetEmailPreview();
  };

  const retryEmail = (item: GameSubmission) => startEditing(item, 'email');

  const platformLabels: Record<GameSubmissionPlatform, [string, string]> = { pc: ['ألعاب PC', 'PC Games'], mobile: ['ألعاب الهاتف', 'Mobile Games'], web: ['ألعاب الويب', 'Web Games'] };
  const statusLabels: Record<StatusFilter, [string, string]> = { pending: ['قيد المراجعة', 'Pending'], approved: ['مقبولة', 'Approved'], rejected: ['مرفوضة', 'Rejected'], all: ['الكل', 'All'] };
  const referralLabels: Record<SubmissionReferralSource, [string, string]> = { reddit: ['Reddit', 'Reddit'], discord: ['Discord', 'Discord'], itch_io: ['itch.io', 'itch.io'], other: ['منصة أخرى', 'Other'] };
  const inputClass = 'mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none text-base sm:text-sm';
  const platformOptions = (['pc', 'mobile', 'web'] as const).filter((value) => isOwner || scopes[PLATFORM_SCOPE[value]]);
  const emailComposer = editing && editingMode !== 'edit' ? <DeveloperEmailComposer
    isArabic={isArabic}
    copy={t.adminFeaturedGames}
    enabled={sendNotification}
    onEnabledChange={(enabled) => { setSendNotification(enabled); resetEmailPreview(); }}
    language={emailLanguage}
    onLanguageChange={(language) => { setEmailLanguage(language); resetEmailPreview(); }}
    customNote={customEmailNote}
    onCustomNoteChange={(note) => { setCustomEmailNote(note); resetEmailPreview(); }}
    preview={emailPreview}
    previewSubject={emailPreviewSubject}
    onPreviewSubjectChange={setEmailPreviewSubject}
    previewNote={previewNote}
    onPreviewNoteChange={setPreviewNote}
    previewLoading={previewLoading}
    onPreview={() => void handleEmailPreview()}
    noteLabel={editingMode === 'reject' || (editingMode === 'email' && editing.status === 'rejected') ? t.adminSubmissionEmail.additionalEmailNote : undefined}
    previewDisabled={saving || !editing}
  /> : null;

  return <section className="min-w-0 space-y-4 text-[var(--text-primary)]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><h2 className="font-display text-xl font-bold">{text('طلبات إضافة الألعاب', 'Game Submission Review')}</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{text('راجع الطلب وعدّل البيانات قبل نشرها في كتالوج المنصة المناسبة.', 'Review and edit submissions before publishing them into the matching platform catalog.')}</p></div>
      <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-60" aria-label={text('تحديث الطلبات والعداد', 'Refresh submissions and pending count')}><RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{text('تحديث', 'Refresh')}</button>
    </header>

    {scopes.manage_game_submissions && !isOwner && <aside className="flex items-start gap-3 rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-3 text-sm leading-6 text-[var(--accent)]">
      <ShieldCheck aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
      <p>{text('صلاحية عرض موسعة: تظهر الطلبات من جميع المنصات، وتظل إجراءات التعديل والمراجعة والنشر متاحة فقط للمنصات المعيّنة لحسابك.', 'Expanded viewing access: submissions from all platforms are visible, while editing, review, and publishing remain limited to platforms assigned to your account.')}</p>
    </aside>}

    <div className="scrollbar-none flex flex-wrap gap-2 pb-1" role="group" aria-label={text('تصفية المنصة', 'Filter by platform')}>
      {(['all', 'pc', 'mobile', 'web'] as const).map((value) => <button key={value} type="button" aria-pressed={platform === value} onClick={() => setPlatform(value)} className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-bold ${platform === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
        <span className="inline-flex items-center gap-1.5">{value === 'all' ? text('الكل', 'All') : text(...platformLabels[value])}<span dir="ltr" className="inline-block font-mono tabular-nums">{filterCounts.platforms[value]}</span></span>
      </button>)}
      <button type="button" aria-pressed={showReferralBreakdown} onClick={() => setShowReferralBreakdown((visible) => !visible)} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold ${showReferralBreakdown ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
        {text('من أين أتى المطورون', 'Developer Sources')}<span dir="ltr" className="font-mono tabular-nums">{referralSourceCount}</span>
      </button>
    </div>
    {showReferralBreakdown && <section aria-label={text('مصادر المطورين', 'Developer sources breakdown')} className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="font-display font-bold">{text('من أين أتى المطورون', 'Where Developers Came From')}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{text(`إجابات مسجلة: ${referralBreakdown.totalResponses} · لم يُحدد / قديم: ${referralBreakdown.withoutSource}`, `Recorded responses: ${referralBreakdown.totalResponses} · Unspecified / legacy: ${referralBreakdown.withoutSource}`)}</p></div>
        <button type="button" onClick={() => setShowReferralBreakdown(false)} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold">{text('العودة للطلبات', 'Back to submissions')}</button>
      </header>
      {referralSourcesAvailable === false && <p role="status" className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">{text('تُعرض الإحالات بعد تطبيق ترحيل add_submission_referral_source.sql ومنح صلاحية مراجعة الطلبات.', 'Referral details appear after applying add_submission_referral_source.sql and granting submission-review access.')}</p>}
      {referralSourcesAvailable && referralBreakdown.totalResponses === 0 && <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">{text('لا توجد مصادر إحالة مسجلة بعد.', 'No referral sources have been recorded yet.')}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {(['reddit', 'discord', 'itch_io', 'other'] as const).map((source) => {
          const count = referralBreakdown.counts[source];
          const percent = referralBreakdown.totalResponses ? Math.round(count / referralBreakdown.totalResponses * 100) : 0;
          return <button key={source} type="button" onClick={() => { setReferralFilter(source); setShowReferralBreakdown(false); }} className="min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-start hover:border-[var(--accent)]">
            <span className="flex items-center justify-between gap-2 text-xs font-semibold"><span>{text(...referralLabels[source])}</span><bdi dir="ltr" className="tabular-nums">{count} · {percent}%</bdi></span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-container-high)]"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${percent}%` }} /></span>
          </button>;
        })}
      </div>
      {referralBreakdown.customAnswers.length > 0 && <div className="space-y-2"><h4 className="text-xs font-bold text-[var(--text-secondary)]">{text('إجابات «منصة أخرى»', 'Custom “Other” answers')}</h4><ul className="flex flex-wrap gap-2">{referralBreakdown.customAnswers.map(({ value, count }) => <li key={value} className="max-w-full break-words rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"><bdi dir="auto">{value}</bdi><bdi dir="ltr" className="ms-2 tabular-nums text-[var(--text-secondary)]">{count}</bdi></li>)}</ul></div>}
    </section>}
    {referralFilter !== 'all' && <p className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-2 text-xs text-[var(--accent)]"><span>{text('تصفية المصدر:', 'Source filter:')} {text(...referralLabels[referralFilter])}</span><button type="button" onClick={() => setReferralFilter('all')} className="min-h-9 rounded-md border border-current px-2 font-semibold">{text('مسح', 'Clear')}</button></p>}
    <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1" role="group" aria-label={text('تصفية الحالة', 'Filter by status')}>
      {(['pending', 'approved', 'rejected', 'all'] as const).map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={`min-h-11 shrink-0 rounded-full border px-3 text-xs font-semibold ${status === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
        <span className="inline-flex items-center gap-1.5">{text(...statusLabels[value])}<span dir="ltr" className="inline-block font-mono tabular-nums">{filterCounts.statuses[value]}</span></span>
      </button>)}
    </div>
    <label className="block">
      <span className="sr-only">{text('ابحث بالاسم أو المطور أو البريد أو الرابط أو الوصف', 'Search title, developer, email, link, or description')}</span>
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالاسم أو المطور أو البريد أو الرابط أو الوصف...', 'Search title, developer, email, link, or description...')} className={`${inputClass} bg-[var(--surface-container)]`} />
    </label>

    {loadError ? <SubmissionLoadErrorBanner error={loadError} isArabic={isArabic} onRetry={() => void refresh()} />
      : loading ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]" role="status">{text('جارٍ تحميل الطلبات…', 'Loading submissions…')}</p>
        : filtered.length === 0 ? <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 text-center">
          <p className="text-sm text-[var(--text-secondary)]">{rows.length === 0 ? text('لا توجد طلبات ألعاب حتى الآن.', 'There are no game submissions yet.') : text('لا توجد طلبات تطابق البحث أو عوامل التصفية.', 'No submissions match the current search or filters.')}</p>
          {rows.length > 0 && <button type="button" onClick={() => { setPlatform('all'); setStatus('all'); setSearch(''); setReferralFilter('all'); }} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--accent)]">{text('إعادة ضبط الفلاتر', 'Reset filters')}</button>}
        </div>
          : <div className="space-y-4">{visibleRows.map((item) => {
            const isEditing = editing?.id === item.id;
            const canReviewItem = isOwner || scopes[PLATFORM_SCOPE[item.platform]];
            return <article key={item.id} className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 text-[var(--text-primary)] sm:p-4">
              <GameSubmissionSummary item={item} isArabic={isArabic} emailError={notificationErrors[item.id]} />
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
                <GameSubmissionActions
                  item={item}
                  isArabic={isArabic}
                  canReview={canReviewItem}
                  saving={saving}
                  retrying={notificationBusy[item.id]}
                  onEdit={() => startEditing(item, 'edit')}
                  onApprove={() => startEditing(isEditing && editingMode === 'edit' && editing ? editing : item, 'approve')}
                  onReject={() => startEditing(item, 'reject')}
                  onRetryEmail={() => retryEmail(item)}
                />
                {item.published_route && <Link to={item.published_route} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)]">{text('فتح اللعبة المنشورة', 'Open published game')}</Link>}
              </div>

              {isEditing && editing && editingMode === 'edit' && <div onPaste={editingCoverPaste.handleFormPaste} className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <h4 className="font-semibold">{text('تعديل الطلب قبل المراجعة', 'Edit submission before review')}</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold">{text('العنوان', 'Title')}<input dir="ltr" value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} className={`${inputClass} text-left`} /></label>
                  <label className="text-xs font-semibold">{text('المطور', 'Developer')}<input dir="auto" value={editing.developer_name} onChange={(event) => setEditing({ ...editing, developer_name: event.target.value })} className={inputClass} /></label>
                  <label className="text-xs font-semibold">{text('المنصة', 'Platform')}<select value={editing.platform} onChange={(event) => setEditing({ ...editing, platform: event.target.value as GameSubmissionPlatform })} className={inputClass}>{platformOptions.map((value) => <option key={value} value={value}>{text(...platformLabels[value])}</option>)}</select></label>
                  <label className="text-xs font-semibold">{text('التصنيف', 'Category')}<UnifiedCategorySelect className="mt-1" value={editing.genre} language={isArabic ? 'ar' : 'en'} ariaLabel={text('التصنيف', 'Category')} onChange={(category) => { if (category !== 'all') setEditing({ ...editing, genre: category }); }} /></label>
                </div>
                <label className="block text-xs font-semibold">{text('الوسوم، افصل بينها بفاصلة', 'Tags, comma separated')}<input dir="ltr" value={editing.tags.join(', ')} onChange={(event) => setEditing({ ...editing, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12) })} className={`${inputClass} text-left`} /></label>
                <label className="block text-xs font-semibold">{text('الوصف', 'Description')}<textarea dir="ltr" rows={3} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} className={`${inputClass} min-h-24 p-3 text-left`} /></label>
                <label className="block text-xs font-semibold">{text('رابط اللعبة الرسمي', 'Official game URL')}<input dir="ltr" value={editing.game_url} type="url" inputMode="url" onChange={(event) => setEditing({ ...editing, game_url: event.target.value })} className={`${inputClass} text-left`} /></label>
                <AdminCoverImageField value={editing.cover_image_url} onChange={(value) => setEditing({ ...editing, cover_image_url: value })} onUpload={uploadCover} isArabic={isArabic} uploading={uploading} onFocusTarget={() => editingCoverPaste.selectTarget('cover')} />
                <OptionalGameDetailsFields value={gameDetails} onChange={(value) => {
                  setGameDetails(value);
                  const metadata = { ...(editing.platform_meta ?? {}), ...optionalDetailsToMetadata(value) };
                  setEditing((current) => current ? { ...current, platform_meta: metadata } : current);
                  setPlatformMetaText(JSON.stringify(metadata, null, 2));
                }} isArabic={isArabic} />
                <label className="block text-xs font-semibold">{text('بيانات المنصة (JSON)', 'Platform metadata (JSON)')}<textarea dir="ltr" rows={4} value={platformMetaText} onChange={(event) => {
                  const value = event.target.value;
                  setPlatformMetaText(value);
                  setPlatformMetaError('');
                  try {
                    const parsed: unknown = JSON.parse(value);
                    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) setGameDetails(readOptionalGameDetails(parsed));
                  } catch { /* The JSON validation is shown when edits are saved or approved. */ }
                }} className={`${inputClass} min-h-28 p-3 text-left font-mono text-xs`} /></label>
                {platformMetaError && <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-xs text-rose-700 dark:text-rose-300">{platformMetaError}</p>}
                <div className="flex flex-wrap gap-2"><button type="button" disabled={saving || uploading} onClick={() => void saveEdits()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50"><Save aria-hidden="true" className="h-4 w-4" />{text('حفظ مسودة التعديلات', 'Save Draft Edits')}</button><button type="button" disabled={saving || uploading} onClick={() => startEditing(editing, 'approve')} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><Check aria-hidden="true" className="h-4 w-4" />{text('قبول ونشر', 'Approve & Publish')}</button><button type="button" onClick={() => { setEditing(null); setEditingMode('edit'); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm text-[var(--text-primary)]"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء', 'Cancel')}</button></div>
              </div>}

              {isEditing && editing && editingMode === 'reject' && <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <h4 className="font-semibold">{t.adminSubmissionEmail.rejectTitle}</h4>
                <label className="block text-xs font-semibold">{text('سبب الرفض المحفوظ ويُرسل للمطوّر', 'Saved review reason (shown to the developer)')}<textarea value={reviewNote} onChange={(event) => { setReviewNote(event.target.value); resetEmailPreview(); }} rows={3} maxLength={2000} className={`${inputClass} min-h-24 p-3 text-base sm:text-sm`} /></label>
                <div className="flex flex-wrap gap-2">{[text('يرجى استخدام الرابط الرسمي المباشر.', 'Please use a direct official game URL.'), text('يرجى إكمال وصف اللعبة وبياناتها.', 'Please complete the game description and details.')].map((preset) => <button key={preset} type="button" onClick={() => { setReviewNote(preset); resetEmailPreview(); }} className="min-h-11 rounded-full border border-[var(--border-hairline)] px-3 text-xs text-[var(--text-secondary)]">{preset}</button>)}</div>
                {emailComposer}
                <div className="flex flex-wrap gap-2"><button type="button" disabled={saving || previewLoading} onClick={() => void review(item, 'rejected')} className="inline-flex min-h-11 items-center rounded-lg border border-rose-500/30 px-3 text-sm font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50">{t.adminSubmissionEmail.reject}</button><button type="button" onClick={() => { setEditing(null); setEditingMode('edit'); }} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm">{text('إلغاء', 'Cancel')}</button></div>
              </div>}

              {isEditing && editing && editingMode === 'approve' && <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <h4 className="font-semibold">{t.adminSubmissionEmail.approveTitle}</h4>
                <p className="text-sm text-[var(--text-secondary)]">{text('سيُحفظ قرار النشر أولاً، ثم يُرسل البريد وفق الإعداد أدناه.', 'The publish decision is saved first, then the email is sent using the options below.')}</p>
                {emailComposer}
                <div className="flex flex-wrap gap-2"><button type="button" disabled={saving || previewLoading} onClick={() => void review(item, 'approved', editing)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><Check aria-hidden="true" className="h-4 w-4" />{t.adminSubmissionEmail.approve}</button><button type="button" onClick={() => { setEditing(null); setEditingMode('edit'); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء', 'Cancel')}</button></div>
              </div>}

              {isEditing && editing && editingMode === 'email' && <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <h4 className="font-semibold">{t.adminSubmissionEmail.emailTitle}</h4>
                {emailComposer}
                <div className="flex flex-wrap gap-2"><button type="button" disabled={notificationBusy[item.id] || previewLoading} onClick={() => { void sendSubmissionNotification(editing, editing.status as 'approved' | 'rejected', false).then(() => { setEditing(null); setEditingMode('edit'); }); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><RefreshCw aria-hidden="true" className={`h-4 w-4 ${notificationBusy[item.id] ? 'animate-spin' : ''}`} />{sendNotification ? t.adminSubmissionEmail.send : text('حفظ دون إرسال', 'Save without sending')}</button><button type="button" onClick={() => { setEditing(null); setEditingMode('edit'); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء', 'Cancel')}</button></div>
              </div>}
            </article>;
          })}</div>}
    {!loadError && !loading && filtered.length > 24 && <ResponsivePagination page={page} pageCount={pageCount} isArabic={isArabic} label={text('صفحات طلبات الألعاب', 'Game submission pages')} onPageChange={setPage} />}
  </section>;
};