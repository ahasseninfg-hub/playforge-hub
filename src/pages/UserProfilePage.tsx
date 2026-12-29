import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  BadgeCheck,
  Edit3,
  Gamepad2,
  Heart,
  Loader2,
  Play,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { SavedGamesPanel } from '../components/SavedGamesPanel';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import { getDeveloperTotalGameLikes, listDeveloperPublishedGames, listMyGameSubmissions } from '../services/gameSubmissionService';
import { resolveSavedGameCatalog } from '../services/savedGamesService';
import { useSavedGames } from '../hooks/useSavedGames';
import type { DeveloperPublishedGame, GameSubmission, Profile } from '../types';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { compressImageToWebP, type ImageCompressionResult } from '../utils/imageCompressor';
import { buildFeaturedPromotionProfileLink } from '../utils/featuredPromotionRequests';
import { resolveSavedGameRows, type SavedGameDisplay } from '../utils/savedGames';
import { listLiveHeroCatalogGames } from '../services/heroCatalogService';
import type { HeroCatalogGame } from '../utils/gameHeroPlacements';
import { isSafeDeveloperGameRoute, resolveDeveloperGameDestination } from '../utils/developerGameDestination';
import { MobileGameMedia } from '../components/MobileGameMedia';
import { cleanMobileGameDescription } from '../utils/mobileGamePresentation';

export const UserProfilePage: React.FC = () => {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { user, openAuthModal, setUserProfile } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [developerGames, setDeveloperGames] = useState<DeveloperPublishedGame[]>([]);
  const [liveDeveloperCatalog, setLiveDeveloperCatalog] = useState<HeroCatalogGame[] | null>(null);
  const [mySubmissions, setMySubmissions] = useState<GameSubmission[]>([]);
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 });
  const [totalGameLikes, setTotalGameLikes] = useState(0);
  const [following, setFollowing] = useState(false);
  const [activeTab, setActiveTab] = useState<'developer-games' | 'submissions' | 'saved-games'>('developer-games');
  const [loading, setLoading] = useState(true);
  const [resolvedSavedGames, setResolvedSavedGames] = useState<SavedGameDisplay[]>([]);
  const [savedCatalogLoading, setSavedCatalogLoading] = useState(false);
  const [savedCatalogError, setSavedCatalogError] = useState(false);
  const [savedCatalogAttempt, setSavedCatalogAttempt] = useState(0);
  const isOwner = user?.id === profile?.id;
  const savedGamesState = useSavedGames({ enabled: isOwner });

  useEffect(() => {
    let active = true;
    const hasMissingOrInvalidRoute = developerGames.some((game) => !isSafeDeveloperGameRoute(game.published_route, game.platform));
    if (!hasMissingOrInvalidRoute) {
      setLiveDeveloperCatalog([]);
      return () => { active = false; };
    }
    setLiveDeveloperCatalog(null);
    void listLiveHeroCatalogGames(true)
      .then((games) => { if (active) setLiveDeveloperCatalog(games); })
      .catch(() => { if (active) setLiveDeveloperCatalog([]); });
    return () => { active = false; };
  }, [developerGames]);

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

        const [counts, developed, gameLikes] = await Promise.all([
          dataProvider.getFollowCounts(prof.id),
          listDeveloperPublishedGames(prof.username).catch(() => []),
          getDeveloperTotalGameLikes(prof.id).catch(() => 0),
        ]);
        if (!active) return;
        setDeveloperGames(developed);
        setTotalGameLikes(gameLikes);
        setFollowCounts(counts);

        if (user?.id === prof.id) {
          const ownSubmissions = await listMyGameSubmissions(prof.id).catch(() => []);
          if (active) setMySubmissions(ownSubmissions);
        }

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
    let active = true;
    if (!isOwner || savedGamesState.savedGames.length === 0) {
      setResolvedSavedGames([]);
      setSavedCatalogError(false);
      setSavedCatalogLoading(false);
      return () => { active = false; };
    }
    setSavedCatalogLoading(true);
    setSavedCatalogError(false);
    resolveSavedGameCatalog()
      .then((catalog) => {
        if (active) setResolvedSavedGames(resolveSavedGameRows(savedGamesState.savedGames, catalog));
      })
      .catch(() => {
        if (active) setSavedCatalogError(true);
      })
      .finally(() => { if (active) setSavedCatalogLoading(false); });
    return () => { active = false; };
  }, [isOwner, savedGamesState.savedGames, savedCatalogAttempt]);

  useEffect(() => {
    if (!isOwner && activeTab === 'saved-games') {
      setActiveTab('developer-games');
    }
  }, [activeTab, isOwner]);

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

  const handleRemoveSavedGame = (game: SavedGameDisplay) => {
    void savedGamesState.toggleSavedGame({
      catalog: game.catalog,
      slug: game.game_slug,
      title: game.title,
      coverUrl: game.coverUrl,
    });
  };

  const handleRetrySavedGames = () => {
    setSavedCatalogAttempt((current) => current + 1);
    if (savedGamesState.loadError) void savedGamesState.refresh().catch(() => undefined);
  };

  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Profile Header with Ambient Banner */}
      <div className="glass-surface relative overflow-hidden rounded-3xl border border-slate-200/90 p-6 dark:border-white/10 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-r from-violet-600/15 via-indigo-500/10 to-fuchsia-500/15 blur-2xl dark:from-violet-600/25 dark:via-indigo-500/15 dark:to-fuchsia-500/20"
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-4">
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
            <div className="min-w-0">
              <h1 className="break-words font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {profile.display_name}
              </h1>
              <p dir="ltr" className="text-start text-sm font-semibold text-violet-600 dark:text-violet-400">
                <bdi dir="ltr">@{profile.username}</bdi>
              </p>
              {developerGames.length > 0 && <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]"><BadgeCheck className="h-3.5 w-3.5" />{lang === 'ar' ? 'مطوّر ألعاب' : 'Game Developer'}</span>}
              {profile.bio && (
                <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
                  {profile.bio}
                </p>
              )}
              <div className="tabular-nums mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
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
                className="btn-tactile inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-bold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
              >
                <Edit3 className="h-4 w-4" />
                <span>{t.profile.editProfile}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`btn-tactile inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-xs font-bold ${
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
        <div className="relative z-10 mt-6 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-6 dark:border-white/10 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Gamepad2 className="h-3.5 w-3.5 text-violet-500" />
              {lang === 'ar' ? 'ألعاب مطوّرة' : 'Developed games'}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {developerGames.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Heart className="h-3.5 w-3.5 text-rose-400" />
              {lang === 'ar' ? 'إعجابات الألعاب' : 'Game Likes'}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {totalGameLikes}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
              {lang === 'ar' ? 'المتابعون' : 'Followers'}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {followCounts.followers}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Users className="h-3.5 w-3.5 text-violet-500" />
              {lang === 'ar' ? 'يتابع' : 'Following'}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {followCounts.following}
            </p>
          </div>
          {isOwner && <div className="rounded-2xl border border-slate-200/70 bg-slate-50/85 p-4 dark:border-white/[0.06] dark:bg-[var(--bg-canvas)]">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Bookmark className="h-3.5 w-3.5 text-amber-400" />
              {t.profile.stats.bookmarks}
            </p>
            <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {savedGamesState.savedGames.length}
            </p>
          </div>}
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label={lang === 'ar' ? 'أقسام الملف الشخصي' : 'Profile sections'} className="scrollbar-none flex min-w-0 max-w-full snap-x gap-1 overflow-x-auto touch-pan-x border-b border-slate-200/80 dark:border-white/10">
        <button
          type="button"
          onClick={() => setActiveTab('developer-games')}
          role="tab"
          aria-selected={activeTab === 'developer-games'}
          className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center gap-2 border-b-2 px-4 text-sm font-bold transition ${activeTab === 'developer-games' ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}
        >
          <Gamepad2 className="h-4 w-4" />
          <span>{lang === 'ar' ? 'ألعاب من تطويره' : 'Developed Games'}</span>
        </button>
        {isOwner && <button
          type="button"
          onClick={() => setActiveTab('submissions')}
          role="tab"
          aria-selected={activeTab === 'submissions'}
          className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center gap-2 border-b-2 px-4 text-sm font-bold transition ${activeTab === 'submissions' ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}
        >
          <span>{lang === 'ar' ? 'حالة طلباتي' : 'My submissions'}</span>
        </button>}
        {isOwner && <button
          type="button"
          onClick={() => setActiveTab('saved-games')}
          role="tab"
          aria-selected={activeTab === 'saved-games'}
          className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center gap-2 border-b-2 px-5 text-sm font-bold transition ${
            activeTab === 'saved-games'
              ? 'border-[var(--accent)] text-[var(--accent)]'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Bookmark className="h-4 w-4" />
          <span>{t.profile.tabs.bookmarks}</span>
          <bdi dir="ltr" className="tabular-nums">({savedGamesState.savedGames.length})</bdi>
        </button>}
      </div>

      {activeTab === 'developer-games' && <section className="space-y-4">
        {developerGames.length === 0 ? <EmptyState
          title={lang === 'ar' ? 'لا توجد ألعاب منشورة لهذا المطور بعد' : 'No approved developer games yet'}
          subtitle={lang === 'ar' ? 'يمكنك إرسال لعبة للمراجعة لتظهر هنا بعد اعتمادها.' : 'Submit a game for review and it will appear here after approval.'}
          action={<Link to="/submit-game" className="btn-tactile inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-5 text-xs font-bold text-[var(--on-accent)]">{lang === 'ar' ? 'أضف لعبة جديدة' : 'Submit a game'}</Link>}
        /> : <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{developerGames.map((game) => {
          const titleAr = game.platform_meta.title_ar;
          const summaryAr = game.platform_meta.summary_ar;
          const description = lang === 'ar' && typeof summaryAr === 'string' ? summaryAr : game.description;
          const cardDescription = game.platform === 'mobile' ? cleanMobileGameDescription(description) : description;
          const destination = resolveDeveloperGameDestination(game, liveDeveloperCatalog);
          const platformLabel = game.platform === 'web'
            ? (lang === 'ar' ? 'متصفح' : 'Browser')
            : game.platform === 'pc' ? 'PC' : (lang === 'ar' ? 'هاتف' : 'Mobile');
          return <article key={game.id} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-[var(--surface-container)] dark:border-white/10">
            {game.platform === 'mobile'
              ? <MobileGameMedia src={game.cover_image_url} title={game.title} alt="" frameClassName="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950" />
              : <div className="aspect-video bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950"><img src={game.cover_image_url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none'; }} /></div>}
            <div className="space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex min-h-7 items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{platformLabel}</span>
                {game.platform === 'mobile' && <span className="inline-flex min-h-7 items-center rounded-full border border-violet-400/20 bg-violet-400/5 px-2.5 py-1 text-[10px] font-semibold text-violet-200">{lang === 'ar' ? 'لعبة مطوّر' : 'Developer Game'}</span>}
              </div>
              <h3 dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`break-words font-display text-lg font-bold ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{lang === 'ar' && typeof titleAr === 'string' ? titleAr : game.title}</h3>
              <p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`line-clamp-3 break-words text-sm leading-6 text-slate-600 dark:text-slate-300 ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{cardDescription}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {destination?.kind === 'internal' && <Link to={destination.href} className="inline-flex min-h-11 items-center font-semibold text-[var(--accent)]">{lang === 'ar' ? 'عرض اللعبة' : 'View game'}</Link>}
                {destination?.kind === 'external' && <a href={destination.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-[var(--accent)]">{lang === 'ar' ? 'عرض اللعبة' : 'View game'}</a>}
                {!destination && <span className="inline-flex min-h-11 items-center text-xs text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'اللعبة غير متاحة حالياً' : 'Game currently unavailable'}</span>}
                {isOwner && destination?.kind === 'internal' && <Link to={buildFeaturedPromotionProfileLink({ id: game.id, title: game.title, published_route: destination.href })} className="inline-flex min-h-11 items-center font-semibold text-violet-400 hover:text-violet-300">{t.profile.requestSpotlight}</Link>}
              </div>
            </div>
          </article>;
        })}</div>}
      </section>}

      {activeTab === 'submissions' && isOwner && <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">{lang === 'ar' ? 'حالة طلبات ألعابي' : 'My Game Submissions'}</h2><Link to="/submit-game" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)]">{lang === 'ar' ? 'إضافة لعبة جديدة' : 'Submit a game'}</Link></div>
        {mySubmissions.length === 0 ? <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">{lang === 'ar' ? 'لا توجد طلبات بعد.' : 'No submissions yet.'}</p> : mySubmissions.map((item) => <article key={item.id} className="rounded-xl border border-slate-200 p-4 dark:border-white/10"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{item.title}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${item.status === 'approved' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : item.status === 'rejected' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>{item.status === 'approved' ? (lang === 'ar' ? 'مقبولة' : 'Approved') : item.status === 'rejected' ? (lang === 'ar' ? 'مرفوضة' : 'Rejected') : (lang === 'ar' ? 'قيد المراجعة' : 'Pending')}</span></div>{item.review_note && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{item.review_note}</p>}{item.published_route && <Link to={item.published_route} className="mt-2 inline-flex min-h-10 items-center text-xs font-bold text-[var(--accent)]">{lang === 'ar' ? 'فتح اللعبة' : 'Open game'}</Link>}</article>)}
      </section>}


      {activeTab === 'saved-games' && isOwner && <SavedGamesPanel
        games={resolvedSavedGames}
        loading={savedGamesState.loading || savedCatalogLoading}
        error={savedGamesState.loadError || savedCatalogError}
        onRetry={handleRetrySavedGames}
        onRemove={handleRemoveSavedGame}
      />}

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
            className="glass-surface max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-white/15 dark:bg-[#0F172A] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 id="edit-profile-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.profile.editModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label={t.common.close}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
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
                  <p className="mt-1 text-[10px] font-semibold text-[var(--accent)]">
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
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white sm:text-sm"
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
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white sm:text-sm"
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
                  className="min-h-24 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white sm:text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="btn-tactile min-h-11 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 dark:border-white/10 dark:text-slate-300"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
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
