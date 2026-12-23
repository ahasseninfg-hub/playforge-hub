import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, RefreshCw, Save, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AdminScopes, GameSubmission, GameSubmissionPlatform, GameSubmissionStatus, ManagedGame, OfficialStorePlatform } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { dataProvider } from '../../services/dataProvider';
import { logAdminActivity } from '../../services/adminAuditService';
import { supabase } from '../../services/supabaseClient';
import { AdminCoverImageField } from '../AdminCoverImageField';
import { useFormImagePaste } from '../../hooks/useFormImagePaste';
import { ResponsivePagination } from '../ResponsivePagination';
import { isSafeAdminCoverUrl } from '../../utils/adminCoverUpload';
import { mobileGameToManagedGame } from '../../utils/mobileGameAdmin';
import { validateGameSubmission } from '../../utils/gameSubmission';
import { getSubmissionRoute, listGameSubmissionsForReview, updateGameSubmission } from '../../services/gameSubmissionService';
import { formatGameSubmissionError, getPendingCountAfterReview } from '../../utils/gameSubmissionErrors';
import { createSubmissionDraftUpdates, filterGameSubmissions, getSubmissionFilterCounts, type SubmissionReviewPlatformFilter, type SubmissionReviewStatusFilter } from '../../utils/gameSubmissionReview';
import { SubmissionLoadErrorBanner } from './GameSubmissionStatus';
import { GameSubmissionActions } from './GameSubmissionActions';
import { GameSubmissionSummary } from './GameSubmissionSummary';

type StatusFilter = SubmissionReviewStatusFilter;
type PlatformFilter = SubmissionReviewPlatformFilter;
type EditingMode = 'edit' | 'reject';

type GameSubmissionScope = 'manage_pc_games' | 'manage_mobile_games' | 'manage_web_games';
const PLATFORM_SCOPE: Record<GameSubmissionPlatform, GameSubmissionScope> = { pc: 'manage_pc_games', mobile: 'manage_mobile_games', web: 'manage_web_games' };

function safeSlug(value: string): string {
  return value.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || `developer-game-${Date.now()}`;
}

function gameFromSubmission(submission: GameSubmission): ManagedGame {
  const meta = submission.platform_meta ?? {};
  const slug = safeSlug(submission.title);
  const titleAr = typeof meta.title_ar === 'string' && meta.title_ar.trim() ? meta.title_ar : submission.title;
  const summaryAr = typeof meta.summary_ar === 'string' && meta.summary_ar.trim() ? meta.summary_ar : submission.description;
  const common = {
    slug,
    title_en: submission.title,
    title_ar: titleAr,
    summary_en: submission.description,
    summary_ar: summaryAr,
    genre: submission.genre,
    tags: submission.tags ?? [],
    screenshots: [],
    rating: 4.5,
    play_url: submission.game_url,
    cover_url: submission.cover_image_url,
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
  };
  if (submission.platform === 'pc') {
    const store = String(meta.store ?? 'Official Site');
    const platform = (store === 'Epic' ? 'Epic Games' : store === 'Official Site' ? 'Official Site' : store) as OfficialStorePlatform;
    return {
      ...common,
      catalog: 'pc_official',
      payload: { officialStoreLinks: [{ platform, url: submission.game_url }], publisher: submission.developer_name, developer: submission.developer_name, pricing: String(meta.priceLabel ?? 'paid').toLowerCase().includes('free') ? 'free' : 'paid', developerSubmissionId: submission.id },
    };
  }
  if (submission.platform === 'mobile') {
    const mobileMeta = meta as Record<string, unknown>;
    const platforms = Array.isArray(mobileMeta.platforms) ? mobileMeta.platforms.filter((entry): entry is 'android' | 'ios' | 'mobile_web' => ['android', 'ios', 'mobile_web'].includes(String(entry))) : ['android'];
    const links = typeof mobileMeta.officialLinks === 'object' && mobileMeta.officialLinks !== null ? mobileMeta.officialLinks as Record<string, string> : {};
    const mobileGame = {
      id: `submission-${submission.id}`,
      slug,
      title: submission.title,
      developer: submission.developer_name,
      mode: mobileMeta.mode === 'mobile_web' || mobileMeta.mode === 'hybrid' ? mobileMeta.mode : 'store',
      platforms,
      genre: ['action', 'battle_royale', 'racing', 'puzzle', 'sports', 'strategy', 'rpg'].includes(submission.genre.toLowerCase().replace(/ /g, '_')) ? submission.genre.toLowerCase().replace(/ /g, '_') : 'arcade_io',
      orientation: 'both',
      pricing: String(mobileMeta.pricing) === 'free' || String(mobileMeta.pricing) === 'freemium' ? mobileMeta.pricing : 'paid',
      offlinePlayable: mobileMeta.offlinePlayable === true,
      multiplayer: mobileMeta.multiplayer === true,
      rating: 4.5,
      sizeLabel: typeof mobileMeta.sizeLabel === 'string' ? mobileMeta.sizeLabel : 'See official store',
      summary_ar: summaryAr,
      summary_en: submission.description,
      coverUrl: submission.cover_image_url,
      officialLinks: links,
    } as Parameters<typeof mobileGameToManagedGame>[0];
    const managed = mobileGameToManagedGame(mobileGame);
    managed.payload = { ...managed.payload, developerSubmissionId: submission.id };
    return managed;
  }
  return { ...common, catalog: 'web_arcade', payload: { platform: 'Web', controls: meta.controls ?? '', mobileFriendly: meta.mobileFriendly === true, developerSubmissionId: submission.id } };
}

export const GameSubmissionsAdminPanel: React.FC<{
  isArabic: boolean;
  isOwner: boolean;
  scopes: AdminScopes;
  onPendingCountChange: (count: number | null) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ isArabic, isOwner, scopes, onPendingCountChange, showToast }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const { user } = useAuth();
  const [rows, setRows] = useState<GameSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<GameSubmission | null>(null);
  const [editingMode, setEditingMode] = useState<EditingMode>('edit');
  const [platformMetaText, setPlatformMetaText] = useState('');
  const [platformMetaError, setPlatformMetaError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [notificationBusy, setNotificationBusy] = useState<Record<string, boolean>>({});
  const [notificationErrors, setNotificationErrors] = useState<Record<string, string>>({});
  const refreshVersion = useRef(0);

  const refresh = useCallback(async () => {
    const requestVersion = ++refreshVersion.current;
    setLoading(true);
    setLoadError(null);
    try {
      const all = await listGameSubmissionsForReview();
      if (requestVersion !== refreshVersion.current) return;
      const uniqueRows = [...new Map(all.map((item) => [item.id, item])).values()];
      setRows(uniqueRows);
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

  const filtered = useMemo(() => filterGameSubmissions(rows, platform, status, search), [rows, platform, status, search]);
  const filterCounts = useMemo(() => getSubmissionFilterCounts(rows, search), [rows, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 24));
  const visibleRows = filtered.slice((page - 1) * 24, page * 24);

  useEffect(() => { setPage(1); }, [platform, status, search]);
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
      setRows((current) => current.map((item) => item.id === stored.id ? stored : item));
      setEditing(null);
      setPlatformMetaError('');
      const section = stored.platform === 'pc' ? 'pc_games' : stored.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: 'update', targetId: stored.id, targetTitle: stored.title, details: { submissionEdit: true } });
      showToast(text('تم حفظ التعديلات.', 'Edits saved.'), 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر الحفظ.', 'Could not save edits.'), 'error'); }
    finally { setSaving(false); }
  };

  const sendNotification = async (submissionId: string): Promise<{ status: string; errorCode?: string }> => {
    if (!supabase) return { status: 'failed', errorCode: 'supabase_unavailable' };
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { status: 'failed', errorCode: 'auth_session_missing' };
    const response = await fetch('/api/game-submission-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ submissionId }),
    });
    const result = await response.json() as { emailStatus?: string; emailError?: string; error?: string };
    if (!response.ok) return { status: 'failed', errorCode: result.error ?? `notification_http_${response.status}` };
    return { status: result.emailStatus ?? 'failed', errorCode: result.emailError };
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
        review_note: decision === 'rejected' ? reviewNote.trim() || text('يرجى مراجعة الرابط والبيانات ثم إعادة الإرسال.', 'Please review the link and details before resubmitting.') : null,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        published_game_id: publishedId,
        published_route: publishedRoute,
      });
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      onPendingCountChange(getPendingCountAfterReview(rows, updated.id, decision));
      setEditing(null);
      setEditingMode('edit');
      setPlatformMetaError('');
      const emailResult = await sendNotification(item.id).catch(() => ({ status: 'failed', errorCode: 'notification_request_failed' }));
      const notified = { ...updated, email_notification_status: emailResult.status };
      setRows((current) => current.map((row) => row.id === notified.id ? notified : row));
      if (emailResult.errorCode) setNotificationErrors((current) => ({ ...current, [item.id]: emailResult.errorCode! }));
      else setNotificationErrors((current) => { const next = { ...current }; delete next[item.id]; return next; });
      const section = item.platform === 'pc' ? 'pc_games' : item.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: decision === 'approved' ? 'create' : 'update', targetId: item.id, targetTitle: item.title, details: { submission: decision, emailStatus: emailResult.status } });
      showToast(`${decision === 'approved' ? text('تم النشر.', 'Published.') : text('تم رفض الطلب.', 'Submission rejected.')} ${text('حالة البريد:', 'Email:')} ${emailResult.status}${emailResult.errorCode ? ` (${emailResult.errorCode})` : ''}`, emailResult.status === 'failed' ? 'info' : 'success');
      setReviewNote('');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر إكمال المراجعة.', 'Could not complete the review.'), 'error'); }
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
    setEditing({ ...item, tags: [...(item.tags ?? [])], platform_meta: { ...(item.platform_meta ?? {}) } });
    setEditingMode(mode);
    setPlatformMetaText(JSON.stringify(item.platform_meta ?? {}, null, 2));
    setPlatformMetaError('');
    setReviewNote(mode === 'reject' ? '' : item.review_note ?? '');
  };

  const retryEmail = async (item: GameSubmission) => {
    setNotificationBusy((current) => ({ ...current, [item.id]: true }));
    try {
      const result = await sendNotification(item.id);
      setRows((current) => current.map((row) => row.id === item.id ? { ...row, email_notification_status: result.status } : row));
      if (result.errorCode) setNotificationErrors((current) => ({ ...current, [item.id]: result.errorCode! }));
      else setNotificationErrors((current) => { const next = { ...current }; delete next[item.id]; return next; });
      showToast(`${text('حالة البريد:', 'Email status:')} ${result.status}${result.errorCode ? ` (${result.errorCode})` : ''}`, result.status === 'sent' ? 'success' : 'info');
    } catch (error) {
      const code = error instanceof Error ? formatGameSubmissionError(error) : 'notification_request_failed';
      setNotificationErrors((current) => ({ ...current, [item.id]: code }));
      showToast(`${text('تعذرت إعادة الإرسال:', 'Email retry failed:')} ${code}`, 'error');
    } finally {
      setNotificationBusy((current) => ({ ...current, [item.id]: false }));
    }
  };

  const platformLabels: Record<GameSubmissionPlatform, [string, string]> = { pc: ['ألعاب PC', 'PC Games'], mobile: ['ألعاب الهاتف', 'Mobile Games'], web: ['ألعاب الويب', 'Web Games'] };
  const statusLabels: Record<StatusFilter, [string, string]> = { pending: ['قيد المراجعة', 'Pending'], approved: ['مقبولة', 'Approved'], rejected: ['مرفوضة', 'Rejected'], all: ['الكل', 'All'] };
  const inputClass = 'mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none text-base sm:text-sm';
  const platformOptions = (['pc', 'mobile', 'web'] as const).filter((value) => isOwner || scopes[PLATFORM_SCOPE[value]]);

  return <section className="min-w-0 space-y-4 text-[var(--text-primary)]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><h2 className="font-display text-xl font-bold">{text('طلبات إضافة الألعاب', 'Game Submission Review')}</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{text('راجع الطلب وعدّل البيانات قبل نشرها في كتالوج المنصة المناسبة.', 'Review and edit submissions before publishing them into the matching platform catalog.')}</p></div>
      <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-60" aria-label={text('تحديث الطلبات والعداد', 'Refresh submissions and pending count')}><RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{text('تحديث', 'Refresh')}</button>
    </header>

    {scopes.manage_game_submissions && !isOwner && <aside className="flex items-start gap-3 rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-3 text-sm leading-6 text-[var(--accent)]">
      <ShieldCheck aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
      <p>{text('صلاحية عرض موسعة: تظهر الطلبات من جميع المنصات، وتظل إجراءات التعديل والمراجعة والنشر متاحة فقط للمنصات المعيّنة لحسابك.', 'Expanded viewing access: submissions from all platforms are visible, while editing, review, and publishing remain limited to platforms assigned to your account.')}</p>
    </aside>}

    <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1" role="group" aria-label={text('تصفية المنصة', 'Filter by platform')}>
      {(['all', 'pc', 'mobile', 'web'] as const).map((value) => <button key={value} type="button" aria-pressed={platform === value} onClick={() => setPlatform(value)} className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-bold ${platform === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
        {value === 'all' ? text('الكل', 'All') : text(...platformLabels[value])}<span className="ms-1 font-mono tabular-nums">{filterCounts.platforms[value]}</span>
      </button>)}
    </div>
    <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1" role="group" aria-label={text('تصفية الحالة', 'Filter by status')}>
      {(['pending', 'approved', 'rejected', 'all'] as const).map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={`min-h-11 shrink-0 rounded-full border px-3 text-xs font-semibold ${status === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)]'}`}>
        {text(...statusLabels[value])}<span className="ms-1 font-mono tabular-nums">{filterCounts.statuses[value]}</span>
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
          {rows.length > 0 && <button type="button" onClick={() => { setPlatform('all'); setStatus('all'); setSearch(''); }} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--accent)]">{text('إعادة ضبط الفلاتر', 'Reset filters')}</button>}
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
                  onApprove={() => void review(item, 'approved', isEditing && editingMode === 'edit' ? editing! : item)}
                  onReject={() => startEditing(item, 'reject')}
                  onRetryEmail={() => void retryEmail(item)}
                />
                {item.published_route && <Link to={item.published_route} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)]">{text('فتح اللعبة المنشورة', 'Open published game')}</Link>}
              </div>

              {isEditing && editing && editingMode === 'edit' && <div onPaste={editingCoverPaste.handleFormPaste} className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <h4 className="font-semibold">{text('تعديل الطلب قبل المراجعة', 'Edit submission before review')}</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold">{text('العنوان', 'Title')}<input dir="ltr" value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} className={`${inputClass} text-left`} /></label>
                  <label className="text-xs font-semibold">{text('المطور', 'Developer')}<input dir="auto" value={editing.developer_name} onChange={(event) => setEditing({ ...editing, developer_name: event.target.value })} className={inputClass} /></label>
                  <label className="text-xs font-semibold">{text('المنصة', 'Platform')}<select value={editing.platform} onChange={(event) => setEditing({ ...editing, platform: event.target.value as GameSubmissionPlatform })} className={inputClass}>{platformOptions.map((value) => <option key={value} value={value}>{text(...platformLabels[value])}</option>)}</select></label>
                  <label className="text-xs font-semibold">{text('التصنيف', 'Genre')}<input dir="ltr" value={editing.genre} onChange={(event) => setEditing({ ...editing, genre: event.target.value })} className={`${inputClass} text-left`} /></label>
                </div>
                <label className="block text-xs font-semibold">{text('الوسوم، افصل بينها بفاصلة', 'Tags, comma separated')}<input dir="ltr" value={editing.tags.join(', ')} onChange={(event) => setEditing({ ...editing, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12) })} className={`${inputClass} text-left`} /></label>
                <label className="block text-xs font-semibold">{text('الوصف', 'Description')}<textarea dir="ltr" rows={3} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} className={`${inputClass} min-h-24 p-3 text-left`} /></label>
                <label className="block text-xs font-semibold">{text('رابط اللعبة الرسمي', 'Official game URL')}<input dir="ltr" value={editing.game_url} type="url" inputMode="url" onChange={(event) => setEditing({ ...editing, game_url: event.target.value })} className={`${inputClass} text-left`} /></label>
                <AdminCoverImageField value={editing.cover_image_url} onChange={(value) => setEditing({ ...editing, cover_image_url: value })} onUpload={uploadCover} isArabic={isArabic} uploading={uploading} onFocusTarget={() => editingCoverPaste.selectTarget('cover')} />
                <label className="block text-xs font-semibold">{text('بيانات المنصة (JSON)', 'Platform metadata (JSON)')}<textarea dir="ltr" rows={4} value={platformMetaText} onChange={(event) => { setPlatformMetaText(event.target.value); setPlatformMetaError(''); }} className={`${inputClass} min-h-28 p-3 text-left font-mono text-xs`} /></label>
                {platformMetaError && <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-xs text-rose-700 dark:text-rose-300">{platformMetaError}</p>}
                <div className="flex flex-wrap gap-2"><button type="button" disabled={saving || uploading} onClick={() => void saveEdits()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50"><Save aria-hidden="true" className="h-4 w-4" />{text('حفظ مسودة التعديلات', 'Save Draft Edits')}</button><button type="button" disabled={saving || uploading} onClick={() => void review(item, 'approved', editing)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><Check aria-hidden="true" className="h-4 w-4" />{text('قبول ونشر', 'Approve & Publish')}</button><button type="button" onClick={() => setEditing(null)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm text-[var(--text-primary)]"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء', 'Cancel')}</button></div>
              </div>}

              {isEditing && editing && editingMode === 'reject' && <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <label className="block text-xs font-semibold">{text('سبب الرفض (يظهر للمطور ويُرسل بالبريد)', 'Rejection reason (shown to the developer and emailed)')}<textarea value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} rows={3} maxLength={2000} className={`${inputClass} min-h-24 p-3`} /></label>
                <div className="flex flex-wrap gap-2">{[text('يرجى استخدام الرابط الرسمي المباشر.', 'Please use a direct official game URL.'), text('يرجى إكمال وصف اللعبة وبياناتها.', 'Please complete the game description and details.')].map((preset) => <button key={preset} type="button" onClick={() => setReviewNote(preset)} className="min-h-10 rounded-full border border-[var(--border-hairline)] px-3 text-xs text-[var(--text-secondary)]">{preset}</button>)}</div>
                <div className="flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={() => void review(item, 'rejected')} className="inline-flex min-h-11 items-center rounded-lg border border-rose-500/30 px-3 text-sm font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-50">{text('تأكيد رفض الطلب', 'Confirm Rejection')}</button><button type="button" onClick={() => setEditing(null)} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm">{text('إلغاء', 'Cancel')}</button></div>
              </div>}
            </article>;
          })}</div>}
    {!loadError && !loading && filtered.length > 24 && <ResponsivePagination page={page} pageCount={pageCount} isArabic={isArabic} label={text('صفحات طلبات الألعاب', 'Game submission pages')} onPageChange={setPage} />}
  </section>;
};