import React, { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, RefreshCw, Save, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AdminScopes, GameSubmission, GameSubmissionPlatform, ManagedGame, OfficialStorePlatform } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { dataProvider } from '../../services/dataProvider';
import { logAdminActivity } from '../../services/adminAuditService';
import { supabase } from '../../services/supabaseClient';
import { AdminCoverImageField } from '../AdminCoverImageField';
import { ResponsivePagination } from '../ResponsivePagination';
import { isSafeAdminCoverUrl } from '../../utils/adminCoverUpload';
import { mobileGameToManagedGame } from '../../utils/mobileGameAdmin';
import { parseSafeSubmissionUrl, validateGameSubmission } from '../../utils/gameSubmission';
import { getSubmissionRoute, listGameSubmissionsForReview, updateGameSubmission } from '../../services/gameSubmissionService';

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';
type PlatformFilter = 'all' | GameSubmissionPlatform;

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
      payload: { officialStoreLinks: [{ platform, url: submission.game_url }], publisher: submission.developer_name, developer: submission.developer_name, pricing: String(meta.priceLabel ?? 'paid').toLowerCase().includes('free') ? 'free' : 'paid' },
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
    return mobileGameToManagedGame(mobileGame);
  }
  return { ...common, catalog: 'web_arcade', payload: { platform: 'Web', controls: meta.controls ?? '', mobileFriendly: meta.mobileFriendly === true } };
}

export const GameSubmissionsAdminPanel: React.FC<{
  isArabic: boolean;
  isOwner: boolean;
  scopes: AdminScopes;
  onPendingCountChange: (count: number) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ isArabic, isOwner, scopes, onPendingCountChange, showToast }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const { user } = useAuth();
  const [rows, setRows] = useState<GameSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [platform, setPlatform] = useState<PlatformFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<GameSubmission | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reviewNote, setReviewNote] = useState('');

  const refresh = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const all = await listGameSubmissionsForReview();
      setRows(all);
      onPendingCountChange(all.filter((item) => item.status === 'pending').length);
    } catch (error) {
      setLoadError(true);
      if (error instanceof Error && !/game_submissions|PGRST205|42P01/i.test(error.message)) showToast(error.message, 'error');
    } finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => rows.filter((item) => {
    if (platform !== 'all' && item.platform !== platform) return false;
    if (status !== 'all' && item.status !== status) return false;
    const q = search.trim().toLowerCase();
    return !q || [item.title, item.developer_name, item.genre, item.contact_email, item.id].some((value) => value.toLowerCase().includes(q));
  }), [rows, platform, status, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 24));
  const visibleRows = filtered.slice((page - 1) * 24, page * 24);

  useEffect(() => { setPage(1); }, [platform, status, search]);

  const saveEdits = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const stored = await updateGameSubmission(editing.id, {
        developer_name: editing.developer_name,
        platform: editing.platform,
        title: editing.title,
        description: editing.description,
        genre: editing.genre,
        tags: editing.tags,
        game_url: editing.game_url,
        cover_image_url: editing.cover_image_url,
        platform_meta: editing.platform_meta,
      });
      setRows((current) => current.map((item) => item.id === stored.id ? stored : item));
      setEditing(null);
      const section = stored.platform === 'pc' ? 'pc_games' : stored.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: 'update', targetId: stored.id, targetTitle: stored.title, details: { submissionEdit: true } });
      showToast(text('تم حفظ التعديلات.', 'Edits saved.'), 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر الحفظ.', 'Could not save edits.'), 'error'); }
    finally { setSaving(false); }
  };

  const sendNotification = async (submissionId: string): Promise<string> => {
    if (!supabase) return 'skipped_not_configured';
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return 'skipped_not_configured';
    const response = await fetch('/api/game-submission-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ submissionId }),
    });
    const result = await response.json() as { emailStatus?: string };
    return result.emailStatus ?? (response.ok ? 'skipped_not_configured' : 'failed');
  };

  const review = async (item: GameSubmission, decision: 'approved' | 'rejected') => {
    if (!user || !isOwner && !scopes[PLATFORM_SCOPE[item.platform]]) return;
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
        const saved = await dataProvider.saveManagedGame(game, 'add');
        publishedId = saved.id ?? null;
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
      onPendingCountChange(Math.max(0, rows.filter((row) => row.status === 'pending').length - 1));
      setEditing(null);
      const emailStatus = await sendNotification(item.id).catch(() => 'failed');
      const section = item.platform === 'pc' ? 'pc_games' : item.platform === 'mobile' ? 'mobile_games' : 'web_games';
      void logAdminActivity({ section, action: decision === 'approved' ? 'create' : 'update', targetId: item.id, targetTitle: item.title, details: { submission: decision, emailStatus } });
      showToast(`${decision === 'approved' ? text('تم النشر.', 'Published.') : text('تم رفض الطلب.', 'Submission rejected.')} ${text('حالة البريد:', 'Email:')} ${emailStatus}`, 'success');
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
      setEditing({ ...editing, cover_image_url: uploaded.url });
    } catch (error) { showToast(error instanceof Error ? error.message : 'Cover upload failed.', 'error'); }
    finally { setUploading(false); }
  };

  const platformLabels: Record<GameSubmissionPlatform, [string, string]> = { pc: ['ألعاب PC', 'PC Games'], mobile: ['ألعاب الهاتف', 'Mobile Games'], web: ['ألعاب الويب', 'Web Games'] };
  const statusLabels: Record<StatusFilter, [string, string]> = { pending: ['قيد المراجعة', 'Pending'], approved: ['مقبولة', 'Approved'], rejected: ['مرفوضة', 'Rejected'], all: ['الكل', 'All'] };
  const migrationMissing = loadError;

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-xl font-bold">{text('طلبات إضافة الألعاب', 'Game Submission Review')}</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{text('راجع الطلب وعدّل البيانات قبل نشرها في كتالوج المنصة المناسبة.', 'Review and edit submissions before publishing them into the matching platform catalog.')}</p></div><button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{text('تحديث', 'Refresh')}</button></header>
    <div className="flex gap-2 overflow-x-auto pb-1">{(['all', 'pc', 'mobile', 'web'] as const).map((value) => { const label: [string, string] = value === 'all' ? ['الكل', 'All'] : platformLabels[value]; return <button key={value} type="button" onClick={() => setPlatform(value)} className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-bold ${platform === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)]'}`}>{text(...label)}<span className="ms-1 font-mono">{value === 'all' ? rows.length : rows.filter((item) => item.platform === value).length}</span></button>; })}</div>
    <div className="flex flex-wrap gap-2">{(['pending', 'approved', 'rejected', 'all'] as const).map((value) => <button key={value} type="button" onClick={() => setStatus(value)} className={`min-h-10 rounded-full border px-3 text-xs font-semibold ${status === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{text(...statusLabels[value])}{value === 'pending' ? ` (${rows.filter((row) => row.status === 'pending').length})` : ''}</button>)}</div>
    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('بحث بالاسم أو المطور أو البريد أو المعرّف', 'Search title, developer, email, or ID')} className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-base sm:text-sm" />
    {migrationMissing ? <aside role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">{text('تعذر تحميل قائمة الطلبات. شغّل supabase/migrations/add_developer_game_submissions.sql في Supabase.', 'Could not load submissions. Run supabase/migrations/add_developer_game_submissions.sql in Supabase.')}</aside>
      : loading ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">{text('جارٍ تحميل الطلبات…', 'Loading submissions…')}</p>
        : filtered.length === 0 ? <p className="rounded-xl border border-[var(--border-hairline)] p-6 text-center text-sm text-[var(--text-secondary)]">{text('لا توجد طلبات مطابقة لهذا المرشح.', 'No submissions match these filters.')}</p>
          : <div className="space-y-4">{visibleRows.map((item) => <article key={item.id} className="min-w-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{text(...platformLabels[item.platform])}</span><span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[10px] font-bold">{item.status}</span></div><h3 className="mt-2 break-words font-display text-lg font-bold">{item.title}</h3><p className="mt-1 break-all text-xs text-[var(--text-secondary)]">{item.developer_name} · {item.contact_email} · {new Date(item.created_at).toLocaleDateString(isArabic ? 'ar' : 'en')}</p></div><a href={parseSafeSubmissionUrl(item.game_url)?.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-[var(--accent)]">{text('الرابط الرسمي', 'Official link')}<ExternalLink className="h-3.5 w-3.5" /></a></div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-secondary)]">{item.description}</p>
            {item.review_note && item.status === 'rejected' && <p className="mt-2 rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs">{item.review_note}</p>}
            {editing?.id === item.id ? <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
              <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">{text('العنوان', 'Title')}<input value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label><label className="text-xs font-semibold">{text('المطور', 'Developer')}<input value={editing.developer_name} onChange={(event) => setEditing({ ...editing, developer_name: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label><label className="text-xs font-semibold">{text('المنصة', 'Platform')}<select value={editing.platform} onChange={(event) => setEditing({ ...editing, platform: event.target.value as GameSubmissionPlatform })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">{(['pc', 'mobile', 'web'] as const).map((value) => <option key={value} value={value}>{text(...platformLabels[value])}</option>)}</select></label><label className="text-xs font-semibold">{text('التصنيف', 'Genre')}<input value={editing.genre} onChange={(event) => setEditing({ ...editing, genre: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label></div>
              <label className="block text-xs font-semibold">{text('الوسوم، افصل بينها بفاصلة', 'Tags, comma separated')}<input value={editing.tags.join(', ')} onChange={(event) => setEditing({ ...editing, tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12) })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
              <label className="block text-xs font-semibold">{text('الوصف', 'Description')}<textarea rows={3} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>
              <label className="block text-xs font-semibold">{text('رابط HTTPS', 'HTTPS game URL')}<input value={editing.game_url} onChange={(event) => setEditing({ ...editing, game_url: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
              <AdminCoverImageField value={editing.cover_image_url} onChange={(value) => setEditing({ ...editing, cover_image_url: value })} onUpload={uploadCover} isArabic={isArabic} uploading={uploading} />
              <label className="block text-xs font-semibold">{text('بيانات المنصة (JSON)', 'Platform metadata (JSON)')}<textarea rows={4} value={JSON.stringify(editing.platform_meta, null, 2)} onChange={(event) => { try { const parsed = JSON.parse(event.target.value) as unknown; if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) setEditing({ ...editing, platform_meta: parsed as Record<string, unknown> }); } catch { /* Keep the last valid object until the JSON is corrected. */ } }} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs" /></label>
              <label className="block text-xs font-semibold">{text('ملاحظة الرفض (تُرسل للمطور)', 'Review note (included in rejection email)')}<textarea rows={2} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>
              <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void saveEdits()} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold"><Save className="h-4 w-4" />{text('حفظ التعديلات', 'Save edits')}</button>{item.status === 'pending' && <><button type="button" disabled={saving} onClick={() => void review(editing, 'approved')} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]"><Check className="h-4 w-4" />{text('اعتماد ونشر', 'Approve & publish')}</button><button type="button" disabled={saving} onClick={() => void review(editing, 'rejected')} className="inline-flex min-h-11 items-center rounded-lg border border-rose-500/30 px-3 text-sm font-semibold text-rose-600 dark:text-rose-300">{text('رفض', 'Reject')}</button></>}<button type="button" onClick={() => setEditing(null)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><X className="h-4 w-4" />{text('إلغاء', 'Cancel')}</button></div>
            </div> : <div className="mt-4 flex flex-wrap gap-2">{item.status === 'pending' && <><button type="button" onClick={() => { setEditing(item); setReviewNote(item.review_note ?? ''); }} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold">{text('تعديل قبل النشر', 'Edit before publishing')}</button><button type="button" disabled={saving} onClick={() => void review(item, 'approved')} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)]"><Check className="h-4 w-4" />{text('اعتماد ونشر', 'Approve & publish')}</button><button type="button" disabled={saving} onClick={() => { setEditing(item); setReviewNote(''); }} className="inline-flex min-h-11 items-center rounded-lg border border-rose-500/30 px-3 text-sm font-semibold text-rose-600 dark:text-rose-300">{text('رفض', 'Reject')}</button></>}{item.published_route && <Link to={item.published_route} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold">{text('فتح المنشور', 'Open published game')}</Link>}</div>}
          </article>)}</div>}
    {!migrationMissing && !loading && filtered.length > 24 && <ResponsivePagination page={page} pageCount={pageCount} isArabic={isArabic} label={text('صفحات طلبات الألعاب', 'Game submission pages')} onPageChange={setPage} />}
  </section>;
};