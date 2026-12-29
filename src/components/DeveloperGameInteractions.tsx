import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Heart, MessageCircle, Pencil, Send, ShieldAlert, Trash2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import { formatPublicLikeCount, shouldShowPublicLikeCount } from '../utils/developerGameRanking';
import {
  addDeveloperGameComment,
  deleteDeveloperGameComment,
  getDeveloperGameEngagementSummary,
  listDeveloperGameComments,
  reportDeveloperGameComment,
  toggleDeveloperCommentLike,
  toggleDeveloperGameLike,
  DEVELOPER_GAME_LIKES_UPDATED_EVENT,
  updateDeveloperGameComment,
  type DeveloperGameComment,
  type DeveloperGameIdentity,
} from '../services/developerGameEngagementService';
import { getDeveloperPublishedGameByRoute } from '../services/gameSubmissionService';
import { getDeduplicatedMobileDeveloper } from '../utils/mobileGamePresentation';

const MAX_COMMENT_LENGTH = 500;
const COMMENT_COOLDOWN_MS = 8000;

export function useDeveloperPublishedGame(route: string): DeveloperGameIdentity | null {
  const [game, setGame] = useState<DeveloperGameIdentity | null>(null);

  useEffect(() => {
    let active = true;
    setGame(null);
    if (!route) return () => { active = false; };
    void getDeveloperPublishedGameByRoute(route)
      .then((published) => {
        if (active && published) {
          setGame({
            id: published.id,
            profile_username: published.profile_username,
            profile_display_name: published.profile_display_name,
            platform: published.platform,
          });
        }
      })
      .catch(() => {
        if (active) setGame(null);
      });
    return () => { active = false; };
  }, [route]);

  return game;
}

export const DeveloperGameAttribution: React.FC<{ game: DeveloperGameIdentity; developerName?: string }> = ({ game, developerName }) => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const attribution = getDeduplicatedMobileDeveloper({
    developer: developerName,
    profile_display_name: game.profile_display_name,
    profile_username: game.profile_username,
  }, lang);
  const name = attribution.name || game.profile_display_name || game.profile_username;

  if (!game.profile_username || !name) return null;

  return (
    <Link
      to={`/u/${encodeURIComponent(game.profile_username)}`}
      aria-label={isArabic ? `صفحة المطور ${name}` : `Developer profile: ${name}`}
      className="group inline-flex min-h-9 max-w-full items-center rounded-lg px-1.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-violet-500/10 hover:text-violet-300"
    >
      <span dir={isArabic ? 'rtl' : 'ltr'} className="inline-flex min-w-0 items-center gap-1.5">
        <span className="shrink-0">{attribution.prefix}</span>
        <bdi dir="auto" className="max-w-full truncate font-semibold group-hover:underline">{name}</bdi>
        {attribution.handle && <bdi dir="ltr" className="shrink-0 text-[var(--text-tertiary)]">@{attribution.handle}</bdi>}
      </span>
    </Link>
  );
};

export const DeveloperGameLikeButton: React.FC<{ game: DeveloperGameIdentity }> = ({ game }) => {
  const { lang } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const [likesCount, setLikesCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void getDeveloperGameEngagementSummary(game.id)
      .then((summary) => {
        if (!active) return;
        setLikesCount(summary.likesCount);
        setLiked(summary.liked);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [game.id, user?.id]);

  const toggle = async () => {
    if (busy) return;
    if (!user) {
      openAuthModal('default');
      return;
    }
    setBusy(true);
    const previous = { likesCount, liked };
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikesCount((count) => Math.max(0, count + (nextLiked ? 1 : -1)));
    const publishCount = (count: number) => window.dispatchEvent(new CustomEvent(DEVELOPER_GAME_LIKES_UPDATED_EVENT, { detail: { submissionId: game.id, likesCount: count } }));
    publishCount(Math.max(0, likesCount + (nextLiked ? 1 : -1)));
    try {
      const updated = await toggleDeveloperGameLike(game.id);
      setLiked(updated.liked);
      setLikesCount(updated.likesCount);
      publishCount(updated.likesCount);
    } catch (error) {
      setLiked(previous.liked);
      setLikesCount(previous.likesCount);
      publishCount(previous.likesCount);
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تحديث الإعجاب.' : 'Could not update like.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={liked}
      aria-label={isArabic ? (liked ? 'إزالة الإعجاب' : 'أعجبني') : (liked ? 'Unlike game' : 'Like game')}
      className={`inline-flex h-11 min-h-11 min-w-16 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 transition-colors disabled:cursor-wait disabled:opacity-70 ${liked ? 'border-rose-400/40 bg-rose-500/10 text-rose-300' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-violet-400/40 hover:text-violet-300'}`}
    >
      <Heart aria-hidden="true" className={`h-4 w-4 transition-transform ${liked ? 'scale-110 fill-current' : ''}`} />
      {shouldShowPublicLikeCount(likesCount) && <span dir={isArabic ? 'auto' : 'ltr'} className="font-mono-tabular text-xs tabular-nums">{formatPublicLikeCount(likesCount, isArabic ? 'ar' : 'en')}</span>}
    </button>
  );
};

function relativeTime(value: string, lang: 'ar' | 'en'): string {
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1],
  ];
  const [unit, seconds] = units.find(([, size]) => elapsedSeconds >= size) ?? units[units.length - 1];
  return new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : 'en', { numeric: 'auto' })
    .format(-Math.floor(elapsedSeconds / seconds), unit);
}

const Avatar: React.FC<{ name: string; url?: string; size?: 'sm' | 'md' }> = ({ name, url, size = 'md' }) => (
  <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-violet-400/20 bg-violet-500/15 font-bold text-violet-200 ${size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'}`}>
    {url ? <img src={url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : name.slice(0, 1).toUpperCase() || '?'}
  </span>
);

export const DeveloperGameCommentsSection: React.FC<{ game: DeveloperGameIdentity }> = ({ game }) => {
  const { lang } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const [comments, setComments] = useState<DeveloperGameComment[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [rootCount, setRootCount] = useState(0);
  const [sort, setSort] = useState<'newest' | 'top'>('newest');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [posting, setPosting] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(() => new Set());
  const [likingComments, setLikingComments] = useState<Set<string>>(() => new Set());
  const [moderator, setModerator] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - clock) / 1000));

  const loadPage = useCallback(async (offset: number, replace: boolean) => {
    const page = await listDeveloperGameComments(game.id, offset, sort);
    setComments((current) => replace ? page.comments : [...current, ...page.comments]);
    setTotalCount(page.total_count);
    setRootCount(page.root_count);
  }, [game.id, sort]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setComments([]);
    void listDeveloperGameComments(game.id, 0, sort)
      .then((page) => {
        if (!active) return;
        setComments(page.comments);
        setTotalCount(page.total_count);
        setRootCount(page.root_count);
      })
      .catch((error: unknown) => {
        if (active) showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تحميل التعليقات.' : 'Could not load comments.'), 'error');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [game.id, sort, isArabic, showToast]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setModerator(false);
      return () => { active = false; };
    }
    void dataProvider.getAdminAccess()
      .then((access) => {
        const platformModerator = game.platform === 'web'
          ? access.scopes.manage_web_games
          : game.platform === 'pc'
            ? access.scopes.manage_pc_games
            : access.scopes.manage_mobile_games;
        if (active) setModerator(access.isOwner || platformModerator);
      })
      .catch(() => { if (active) setModerator(false); });
    return () => { active = false; };
  }, [game.platform, user?.id]);

  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClock(now);
      if (now >= cooldownUntil) setCooldownUntil(0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const refreshComments = async () => {
    try {
      await loadPage(0, true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تحديث التعليقات.' : 'Could not refresh comments.'), 'error');
    }
  };

  const post = async (parentId: string | null) => {
    if (!user) {
      openAuthModal('default');
      return;
    }
    const content = parentId ? replyDraft : draft;
    if (!content.trim() || content.trim().length > MAX_COMMENT_LENGTH || posting) return;
    if (cooldownSeconds > 0) return;
    setPosting(true);
    try {
      await addDeveloperGameComment(game.id, user.id, content, parentId);
      setDraft('');
      setReplyDraft('');
      setReplyTo(null);
      setCooldownUntil(Date.now() + COMMENT_COOLDOWN_MS);
      setClock(Date.now());
      await refreshComments();
      showToast(isArabic ? 'تم نشر تعليقك.' : 'Your comment was posted.', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      showToast(message.toLowerCase().includes('wait')
        ? (isArabic ? 'انتظر قليلاً قبل نشر تعليق آخر.' : 'Please wait before posting another comment.')
        : message || (isArabic ? 'تعذر نشر التعليق.' : 'Could not post comment.'), 'error');
    } finally {
      setPosting(false);
    }
  };

  const updateComment = async (commentId: string) => {
    if (!editDraft.trim() || editDraft.trim().length > MAX_COMMENT_LENGTH) return;
    try {
      await updateDeveloperGameComment(commentId, editDraft);
      setEditing(null);
      await refreshComments();
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تعديل التعليق.' : 'Could not edit comment.'), 'error');
    }
  };

  const removeComment = async (commentId: string) => {
    if (!window.confirm(isArabic ? 'هل تريد إزالة هذا التعليق؟' : 'Delete this comment?')) return;
    try {
      await deleteDeveloperGameComment(commentId);
      await refreshComments();
      showToast(isArabic ? 'تم حذف التعليق.' : 'Comment deleted.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر حذف التعليق.' : 'Could not delete comment.'), 'error');
    }
  };

  const toggleCommentLike = async (comment: DeveloperGameComment) => {
    if (likingComments.has(comment.id)) return;
    if (!user) {
      openAuthModal('default');
      return;
    }
    setLikingComments((current) => new Set(current).add(comment.id));
    const nextLiked = !comment.liked_by_viewer;
    const update = (id: string, liked: boolean, count: number) => setComments((current) => current.map((root) => {
      if (root.id === id) return { ...root, liked_by_viewer: liked, likes_count: count };
      return { ...root, replies: root.replies.map((reply) => reply.id === id ? { ...reply, liked_by_viewer: liked, likes_count: count } : reply) };
    }));
    update(comment.id, nextLiked, Math.max(0, comment.likes_count + (nextLiked ? 1 : -1)));
    try {
      const result = await toggleDeveloperCommentLike(comment.id);
      update(comment.id, result.liked, result.likesCount);
    } catch (error) {
      update(comment.id, comment.liked_by_viewer, comment.likes_count);
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تحديث الإعجاب.' : 'Could not update like.'), 'error');
    } finally {
      setLikingComments((current) => {
        const next = new Set(current);
        next.delete(comment.id);
        return next;
      });
    }
  };

  const submitReport = async (commentId: string) => {
    if (!user) {
      openAuthModal('default');
      return;
    }
    try {
      await reportDeveloperGameComment(commentId, user.id, reportReason);
      setReporting(null);
      setReportReason('');
      showToast(isArabic ? 'تم إرسال البلاغ للمراجعة.' : 'Report submitted for review.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر إرسال البلاغ.' : 'Could not submit report.'), 'error');
    }
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      await loadPage(comments.length, false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : (isArabic ? 'تعذر تحميل المزيد.' : 'Could not load more.'), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const renderComment = (comment: DeveloperGameComment, isReply = false) => {
    const authorName = comment.user?.display_name || comment.user?.username || (isArabic ? 'لاعب' : 'Player');
    const isAuthor = user?.id === comment.user_id;
    const canDelete = isAuthor || moderator;
    return (
      <article key={comment.id} className={`min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 sm:p-4 ${isReply ? 'border-violet-400/10 bg-white/[0.02]' : ''}`}>
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={authorName} url={comment.user?.avatar_url} size={isReply ? 'sm' : 'md'} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="max-w-full truncate text-sm font-bold text-[var(--text-primary)]">{authorName}</span>
              {comment.is_game_developer && <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-300">{isArabic ? 'المطور' : 'Developer'}</span>}
              <time className="text-[11px] text-[var(--text-tertiary)]" dateTime={comment.created_at}>{relativeTime(comment.created_at, lang)}</time>
            </div>
            {editing === comment.id ? (
              <div className="mt-2 space-y-2">
                <textarea value={editDraft} maxLength={MAX_COMMENT_LENGTH} onChange={(event) => setEditDraft(event.target.value)} rows={3} className="w-full resize-y rounded-xl border border-white/10 bg-[var(--bg-canvas)] p-3 text-sm leading-6 text-[var(--text-primary)] focus:border-violet-400/50 focus:outline-none" />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => setEditing(null)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-white/10 px-3 text-xs text-[var(--text-secondary)]"><X className="h-3.5 w-3.5" />{isArabic ? 'إلغاء' : 'Cancel'}</button>
                  <button type="button" onClick={() => void updateComment(comment.id)} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white"><Send className="h-3.5 w-3.5" />{isArabic ? 'حفظ' : 'Save'}</button>
                </div>
              </div>
            ) : <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-[var(--text-secondary)]">{comment.content}</p>}

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" onClick={() => void toggleCommentLike(comment)} disabled={likingComments.has(comment.id)} aria-pressed={comment.liked_by_viewer} className={`inline-flex min-h-9 items-center gap-1.5 text-xs transition-colors disabled:opacity-50 ${comment.liked_by_viewer ? 'text-rose-300' : 'text-[var(--text-tertiary)] hover:text-violet-300'}`}>
                <Heart aria-hidden="true" className={`h-3.5 w-3.5 ${comment.liked_by_viewer ? 'fill-current' : ''}`} /><span className="tabular-nums">{comment.likes_count}</span>{isArabic ? 'إعجاب' : 'Like'}
              </button>
              {!isReply && <button type="button" onClick={() => { setReplyTo(replyTo === comment.id ? null : comment.id); setReplyDraft(''); }} className="inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--text-tertiary)] transition-colors hover:text-violet-300"><MessageCircle aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'رد' : 'Reply'}</button>}
              {isAuthor && <button type="button" onClick={() => { setEditing(comment.id); setEditDraft(comment.content); }} className="inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--text-tertiary)] transition-colors hover:text-violet-300"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'تعديل' : 'Edit'}</button>}
              {canDelete && <button type="button" onClick={() => void removeComment(comment.id)} className="inline-flex min-h-9 items-center gap-1.5 text-xs text-rose-300/80 transition-colors hover:text-rose-200"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'حذف' : 'Delete'}</button>}
              {!isAuthor && <button type="button" onClick={() => { setReporting(reporting === comment.id ? null : comment.id); setReportReason(''); }} className="inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--text-tertiary)] transition-colors hover:text-violet-300"><ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'إبلاغ' : 'Report'}</button>}
            </div>

            {reporting === comment.id && <div className="mt-2 rounded-xl border border-white/10 bg-[var(--bg-canvas)] p-3">
              <textarea value={reportReason} maxLength={500} onChange={(event) => setReportReason(event.target.value)} rows={2} placeholder={isArabic ? 'سبب البلاغ (3 أحرف على الأقل)' : 'Reason for reporting (at least 3 characters)'} className="w-full resize-y rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs leading-5 text-[var(--text-primary)] focus:border-violet-400/50 focus:outline-none" />
              <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => setReporting(null)} className="min-h-9 rounded-lg px-3 text-xs text-[var(--text-secondary)]">{isArabic ? 'إلغاء' : 'Cancel'}</button><button type="button" onClick={() => void submitReport(comment.id)} className="min-h-9 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white">{isArabic ? 'إرسال البلاغ' : 'Send report'}</button></div>
            </div>}

            {replyTo === comment.id && !isReply && <form onSubmit={(event) => { event.preventDefault(); void post(comment.id); }} className="mt-3 rounded-xl border border-violet-400/15 bg-violet-500/[0.04] p-3">
              {user ? <><div className="flex gap-2"><Avatar name={user.display_name} url={user.avatar_url} size="sm" /><textarea value={replyDraft} maxLength={MAX_COMMENT_LENGTH} onChange={(event) => setReplyDraft(event.target.value)} rows={2} placeholder={isArabic ? 'اكتب ردك...' : 'Write a reply...'} className="min-w-0 flex-1 resize-y rounded-lg border border-white/10 bg-[var(--bg-canvas)] p-2.5 text-sm leading-6 text-[var(--text-primary)] focus:border-violet-400/50 focus:outline-none" /></div><div className="mt-2 flex items-center justify-between gap-2"><span className="text-[10px] tabular-nums text-[var(--text-tertiary)]">{replyDraft.length}/{MAX_COMMENT_LENGTH}</span><button type="submit" disabled={posting || !replyDraft.trim() || cooldownSeconds > 0} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3 text-xs font-bold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" />{cooldownSeconds ? `${cooldownSeconds}s` : isArabic ? 'نشر الرد' : 'Post reply'}</button></div></> : <button type="button" onClick={() => openAuthModal('default')} className="min-h-10 text-xs font-semibold text-violet-300">{isArabic ? 'سجّل الدخول للرد' : 'Sign in to reply'}</button>}
            </form>}

            {comment.replies.length > 0 && <div className="mt-3">
              {comment.replies.length > 1 && <button type="button" onClick={() => setExpandedReplies((current) => { const next = new Set(current); if (next.has(comment.id)) next.delete(comment.id); else next.add(comment.id); return next; })} className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-violet-300">
                {expandedReplies.has(comment.id) ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
                {expandedReplies.has(comment.id) ? (isArabic ? 'إخفاء الردود' : 'Hide replies') : (isArabic ? `عرض ${comment.replies.length} ردود` : `View ${comment.replies.length} replies`)}
              </button>}
              {(comment.replies.length <= 1 || expandedReplies.has(comment.id)) && <div className="space-y-2 border-s-2 border-violet-400/15 ps-3">{comment.replies.map((reply) => renderComment(reply, true))}</div>}
            </div>}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section aria-labelledby="developer-comments-heading" className="mt-10 min-w-0 rounded-2xl border border-white/10 bg-gradient-to-br from-[var(--surface-container-high)]/90 to-[var(--surface-container)] p-4 shadow-xl shadow-black/10 sm:p-6">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <h2 id="developer-comments-heading" className="inline-flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]">
          <MessageCircle aria-hidden="true" className="h-5 w-5 text-violet-300" />{isArabic ? 'التعليقات' : 'Comments'}
          <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-violet-200">{totalCount}</span>
        </h2>
        <div className="inline-flex shrink-0 rounded-xl border border-white/10 bg-black/10 p-1" role="group" aria-label={isArabic ? 'ترتيب التعليقات' : 'Sort comments'}>
          <button type="button" aria-pressed={sort === 'newest'} onClick={() => setSort('newest')} className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${sort === 'newest' ? 'bg-violet-500/20 text-violet-100' : 'text-[var(--text-secondary)] hover:text-white'}`}>{isArabic ? 'الأحدث' : 'Newest'}</button>
          <button type="button" aria-pressed={sort === 'top'} onClick={() => setSort('top')} className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${sort === 'top' ? 'bg-violet-500/20 text-violet-100' : 'text-[var(--text-secondary)] hover:text-white'}`}>{isArabic ? 'الأكثر إعجاباً' : 'Top'}</button>
        </div>
      </header>

      {user ? <form onSubmit={(event) => { event.preventDefault(); void post(null); }} className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
        <div className="flex min-w-0 items-start gap-3"><Avatar name={user.display_name} url={user.avatar_url} /><textarea value={draft} maxLength={MAX_COMMENT_LENGTH} onChange={(event) => setDraft(event.target.value)} rows={3} placeholder={isArabic ? 'شارك رأيك أو ملاحظة تساعد المطور...' : 'Share your thoughts or feedback for the developer...'} className="min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-[var(--bg-canvas)] p-3 text-sm leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-violet-400/50 focus:outline-none" /></div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs tabular-nums text-[var(--text-tertiary)]">{draft.length}/{MAX_COMMENT_LENGTH}</span><button type="submit" disabled={posting || !draft.trim() || cooldownSeconds > 0} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-xs font-bold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"><Send aria-hidden="true" className="h-3.5 w-3.5" />{posting ? (isArabic ? 'جارٍ النشر...' : 'Posting...') : cooldownSeconds ? (isArabic ? `انتظر ${cooldownSeconds} ث` : `Wait ${cooldownSeconds}s`) : (isArabic ? 'نشر التعليق' : 'Post')}</button></div>
      </form> : <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-4"><p className="text-sm text-[var(--text-secondary)]">{isArabic ? 'سجّل الدخول لمشاركة رأيك والتفاعل مع المطور.' : 'Sign in to share feedback and interact with the developer.'}</p><button type="button" onClick={() => openAuthModal('default')} className="min-h-10 rounded-xl border border-violet-400/25 bg-violet-500/10 px-4 text-xs font-bold text-violet-200 transition hover:bg-violet-500/20">{isArabic ? 'تسجيل الدخول' : 'Sign in'}</button></div>}

      <div className="mt-5 space-y-3">
        {loading ? <p role="status" className="py-5 text-center text-sm text-[var(--text-tertiary)]">{isArabic ? 'جارٍ تحميل التعليقات...' : 'Loading comments...'}</p>
          : comments.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-[var(--text-tertiary)]">{isArabic ? 'لا توجد تعليقات بعد. ابدأ الحوار!' : 'No comments yet. Start the conversation!'}</p>
            : comments.map((comment) => renderComment(comment))}
      </div>

      {!loading && comments.length < rootCount && <div className="mt-4 text-center"><button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="inline-flex min-h-10 items-center rounded-xl border border-white/10 bg-white/[0.03] px-4 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-violet-400/30 hover:text-violet-200 disabled:opacity-50">{loadingMore ? (isArabic ? 'جارٍ التحميل...' : 'Loading...') : (isArabic ? 'عرض المزيد' : 'Load more')}</button></div>}
    </section>
  );
};