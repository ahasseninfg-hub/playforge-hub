import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  Edit3,
  Gamepad2,
  Heart,
  Loader2,
  Play,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { CommunityGameCard, ExternalGameCard } from '../components/GameCard';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import type { CommunityGame, ExternalGame, Profile } from '../types';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { compressImageToWebP, type ImageCompressionResult } from '../utils/imageCompressor';

export const UserProfilePage: React.FC = () => {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { user, openAuthModal, setUserProfile } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [games, setGames] = useState<CommunityGame[]>([]);
  const [bookmarks, setBookmarks] = useState<ExternalGame[]>([]);
  const [viewerBookmarkIds, setViewerBookmarkIds] = useState<string[]>([]);
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 });
  const [following, setFollowing] = useState(false);
  const [activeTab, setActiveTab] = useState<'games' | 'bookmarks'>('games');
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const editDialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(editOpen, editDialogRef, () => setEditOpen(false));
  const [editDisplay, setEditDisplay] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarCompression, setAvatarCompression] = useState<Omit<ImageCompressionResult, 'file'> | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const resolveProfile = async () => {
      if (username) {
        return dataProvider.getProfileByUsername(username);
      }
      if (user) return user;
      return null;
    };

    resolveProfile()
      .then(async (prof) => {
        if (!active) return;
        setProfile(prof);
        if (!prof) return;

        const [creatorGames, savedGuides, counts] = await Promise.all([
          dataProvider.listGamesByCreator(prof.id),
          dataProvider.getBookmarkedExternalGames(prof.id),
          dataProvider.getFollowCounts(prof.id),
        ]);
        if (!active) return;
        setGames(creatorGames);
        setBookmarks(savedGuides);
        setFollowCounts(counts);

        if (user && user.id !== prof.id) {
          const isFol = await dataProvider.isFollowingCreator(user.id, prof.id);
          if (active) setFollowing(isFol);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username, user]);

  useEffect(() => {
    if (!user) {
      setViewerBookmarkIds([]);
      return;
    }
    dataProvider.getBookmarkedExternalIds(user.id).then(setViewerBookmarkIds);
  }, [user]);

  if (!username && !user && !loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState
          title={t.auth.signInTitle}
          subtitle={t.auth.subtitleDefault}
          action={
            <button
              type="button"
              onClick={() => openAuthModal('default')}
              className="btn-tactile rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              {t.nav.signIn}
            </button>
          }
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-56 animate-pulse rounded-3xl bg-slate-200 dark:bg-white/5" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState title={t.profile.notFound} subtitle="" />
      </div>
    );
  }

  const isOwner = user?.id === profile.id;
  const totalPlays = games.reduce((sum, g) => sum + g.plays_count, 0);
  const totalLikes = games.reduce((sum, g) => sum + g.likes_count, 0);

  const openEditModal = () => {
    setEditDisplay(profile.display_name);
    setEditUsername(profile.username);
    setEditBio(profile.bio);
    setAvatarPreview(profile.avatar_url);
    setAvatarFile(null);
    setAvatarCompression(null);
    setEditOpen(true);
  };

  const handleAvatarSelect = async (file?: File) => {
    if (!file) return;
    try {
      const result = await compressImageToWebP(file, 'avatar');
      const preview = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not preview the compressed avatar.'));
        reader.readAsDataURL(result.file);
      });
      setAvatarFile(result.file);
      setAvatarPreview(preview);
      setAvatarCompression({
        originalSize: result.originalSize,
        compressedSize: result.compressedSize,
        savingsPercent: result.savingsPercent,
      });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Avatar compression failed.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !user) return;
    setSavingProfile(true);
    try {
      const updated = await dataProvider.updateProfile(user.id, {
        display_name: editDisplay,
        username: editUsername,
        bio: editBio,
        ...(avatarFile
          ? { avatar_url: (await dataProvider.uploadProfileAvatar(user.id, avatarFile)).url }
          : {}),
      });
      setProfile(updated);
      setUserProfile(updated);
      setAvatarFile(null);
      setAvatarCompression(null);
      setEditOpen(false);
      showToast(t.profile.profileUpdated, 'success');
      if (username && updated.username !== username) {
        navigate(`/u/${updated.username}`, { replace: true });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!user) {
      openAuthModal('follow');
      return;
    }
    const next = await dataProvider.toggleFollowCreator(user.id, profile.id);
    setFollowing(next);
    setFollowCounts((prev) => ({
      ...prev,
      followers: Math.max(0, prev.followers + (next ? 1 : -1)),
    }));
  };

  const handleDeleteGame = async (gameId: string) => {
    if (!isOwner || !user) return;
    if (!window.confirm(t.playPage.confirmDelete)) return;
    await dataProvider.deleteCommunityGame(gameId, user.id);
    setGames((prev) => prev.filter((g) => g.id !== gameId));
    showToast(t.playPage.deletedToast, 'info');
  };

  const handleToggleBookmark = async (e: React.MouseEvent, externalGameId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('bookmark');
      return;
    }
    const added = await dataProvider.toggleBookmark(user.id, externalGameId);
    setViewerBookmarkIds((prev) =>
      added ? [...prev, externalGameId] : prev.filter((id) => id !== externalGameId)
    );
    if (isOwner && !added) {
      setBookmarks((prev) => prev.filter((g) => g.id !== externalGameId));
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Profile Header with Ambient Banner */}
      <div className="glass-surface relative overflow-hidden rounded-3xl border border-slate-200/90 p-6 dark:border-white/10 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-r from-violet-600/15 via-cyan-500/10 to-fuchsia-500/15 blur-2xl dark:from-violet-600/25 dark:via-cyan-500/15 dark:to-fuchsia-500/20"
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--accent)] font-display text-2xl font-bold text-[var(--on-accent)]">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                profile.display_name.slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {profile.display_name}
              </h1>
              <p className="text-sm font-semibold text-violet-600 dark:text-violet-400">
                @{profile.username}
              </p>
              {profile.bio && (
                <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
                  {profile.bio}
                </p>
              )}
              <div className="tabular-nums mt-3 flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>
                  <strong className="text-slate-900 dark:text-white">{followCounts.followers}</strong>{' '}
                  {t.profile.followers}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">{followCounts.following}</strong>{' '}
                  {t.profile.followingCount}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOwner ? (
              <button
                type="button"
                onClick={openEditModal}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
              >
                <Edit3 className="h-4 w-4" />
                <span>{t.profile.editProfile}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`btn-tactile inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold ${
                  following
                    ? 'border border-slate-200 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-white'
                    : 'bg-[var(--accent)] text-[var(--on-accent)]'
                }`}
              >
                {following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                <span>{following ? t.profile.following : t.profile.follow}</span>
              </button>
            )}
          </div>
        </div>

        {/* Tabular-Nums Stats Bar */}
        <div className="relative z-10 mt-6 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-6 dark:border-white/10 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Gamepad2 className="h-3.5 w-3.5 text-violet-500" />
              {t.profile.stats.published}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {games.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Play className="h-3.5 w-3.5 text-cyan-500" />
              {t.profile.stats.totalPlays}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {totalPlays}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Heart className="h-3.5 w-3.5 text-rose-500" />
              {t.profile.stats.totalLikes}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {totalLikes}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Bookmark className="h-3.5 w-3.5 text-amber-400" />
              {t.profile.stats.bookmarks}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {bookmarks.length}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200/80 dark:border-white/10">
        <button
          type="button"
          onClick={() => setActiveTab('games')}
          className={`inline-flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-bold transition ${
            activeTab === 'games'
              ? 'border-violet-500 text-violet-600 dark:text-violet-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>{t.profile.tabs.games}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bookmarks')}
          className={`inline-flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-bold transition ${
            activeTab === 'bookmarks'
              ? 'border-cyan-500 text-cyan-600 dark:text-cyan-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Bookmark className="h-4 w-4" />
          <span>{t.profile.tabs.bookmarks}</span>
        </button>
      </div>

      {activeTab === 'games' && (
        <>
          {games.length === 0 ? (
            <EmptyState
              title={isOwner ? t.profile.noGamesOwner : t.profile.noGamesVisitor}
              subtitle=""
              action={
                isOwner ? (
                  <Link
                    to="/create"
                    className="btn-tactile rounded-xl bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                  >
                    {t.nav.create}
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {games.map((g) => (
                <div key={g.id} className="space-y-2">
                  <CommunityGameCard game={g} />
                  {isOwner && (
                    <div className="flex items-center justify-end gap-2 px-1">
                      <Link
                        to={`/edit/${g.id}`}
                        className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-[var(--surface-container)] dark:text-slate-200"
                      >
                        <Edit3 className="h-3 w-3" />
                        {t.common.edit}
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeleteGame(g.id)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t.common.delete}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'bookmarks' && (
        <>
          {bookmarks.length === 0 ? (
            <EmptyState
              title={isOwner ? t.profile.noBookmarksOwner : t.profile.noBookmarksVisitor}
              subtitle=""
              action={
                isOwner ? (
                  <Link
                    to="/explore"
                    className="btn-tactile rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-bold text-white"
                  >
                    {t.nav.explore}
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {bookmarks.map((ext) => (
                <ExternalGameCard
                  key={ext.id}
                  game={ext}
                  bookmarked={viewerBookmarkIds.includes(ext.id)}
                  onToggleBookmark={handleToggleBookmark}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setEditOpen(false)}
        >
          <div
            ref={editDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            tabIndex={-1}
            className="glass-surface w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/15 dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 id="edit-profile-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.profile.editModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'ar' ? 'الصورة الشخصية (WebP تلقائي)' : 'Profile image (auto WebP)'}
                </label>
                <div className="flex items-center gap-3">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="" className="h-14 w-14 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-xl font-bold text-[var(--accent)]">
                      {profile.display_name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => void handleAvatarSelect(event.target.files?.[0])}
                    className="min-w-0 text-xs"
                  />
                </div>
                {avatarCompression && (
                  <p className="mt-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                    Compressed: {(avatarCompression.originalSize / 1024 / 1024).toFixed(2)} MB →{' '}
                    {(avatarCompression.compressedSize / 1024).toFixed(0)} KB (-{avatarCompression.savingsPercent.toFixed(0)}%)
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.profile.displayName}
                </label>
                <input
                  type="text"
                  required
                  value={editDisplay}
                  onChange={(e) => setEditDisplay(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.profile.username}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.profile.bio}
                </label>
                <textarea
                  rows={3}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="btn-tactile rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 dark:border-white/10 dark:text-slate-300"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{t.profile.saveProfile}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
