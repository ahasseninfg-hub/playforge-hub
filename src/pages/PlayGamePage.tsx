import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  Flag,
  Heart,
  MessageSquare,
  PartyPopper,
  Play,
  Repeat2,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { GameCarouselShelf } from '../components/GameCarouselShelf';
import { CommunityGameCard, ExternalGameCard } from '../components/GameCard';
import { GameLeaderboard } from '../components/GameLeaderboard';
import { ReportModal } from '../components/ReportModal';
import { SandboxedGamePlayer, type PlayForgeScoreUpdate } from '../components/SandboxedGamePlayer';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { SEED_COMMUNITY_GAMES, SEED_DEMO_PROFILES } from '../data/seedCommunityGames';
import { dataProvider } from '../services/dataProvider';
import { submitGameScore } from '../services/leaderboardService';
import type { CommunityGame, GameComment } from '../types';
import { getSimilarGamesForCommunity, type RecommendedGameItem } from '../utils/recommendations';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { buildChallengeUrl, parseChallengeParams } from '../utils/challengeLinks';
import { DailyArcadeGame, getDailyArcadeDefinition } from '../games/daily-arcade/DailyArcadeGame';

export const PlayGamePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const challenge = useMemo(() => parseChallengeParams(searchParams.toString()), [searchParams]);
  const dailyArcadeDefinition = useMemo(() => getDailyArcadeDefinition(slug ?? ''), [slug]);
  const isDailyArcade = Boolean(dailyArcadeDefinition);

  const [game, setGame] = useState<CommunityGame | null>(null);
  const [similarGames, setSimilarGames] = useState<CommunityGame[]>([]);
  const [moreToPlay, setMoreToPlay] = useState<RecommendedGameItem[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [comments, setComments] = useState<GameComment[]>([]);
  const [liked, setLiked] = useState(false);
  const [following, setFollowing] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [celebrateOpen, setCelebrateOpen] = useState(searchParams.get('published') === '1');
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [scoreUpdate, setScoreUpdate] = useState<PlayForgeScoreUpdate & { received: boolean }>({
    score: 0,
    state: 'playing',
    received: false,
  });
  const [bestSessionScore, setBestSessionScore] = useState(0);
  const [leaderboardRefresh, setLeaderboardRefresh] = useState(0);
  const celebrationDialogRef = useRef<HTMLDivElement>(null);
  const lastSubmittedScoreRef = useRef(-1);
  const lastSubmittedGameOverRef = useRef<number | null>(null);
  const scoreSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setScoreUpdate({ score: 0, state: 'playing', received: false });
    setBestSessionScore(0);
    setComments([]);
    lastSubmittedScoreRef.current = -1;
    lastSubmittedGameOverRef.current = null;
    if (scoreSaveTimerRef.current !== null) window.clearTimeout(scoreSaveTimerRef.current);

    const hydratedSeedComm = SEED_COMMUNITY_GAMES.map((g) => ({
      ...g,
      creator: g.creator ?? SEED_DEMO_PROFILES.find((p) => p.id === g.creator_id),
    }));

    if (dailyArcadeDefinition) {
      const now = new Date().toISOString();
      setGame({
        id: `daily-arcade-${dailyArcadeDefinition.slug}`,
        slug: dailyArcadeDefinition.slug,
        creator_id: 'playforge-daily-arcade',
        title: lang === 'ar' ? dailyArcadeDefinition.titleAr : dailyArcadeDefinition.titleEn,
        description: lang === 'ar' ? dailyArcadeDefinition.summaryAr : dailyArcadeDefinition.summaryEn,
        genre: lang === 'ar' ? dailyArcadeDefinition.genreAr : dailyArcadeDefinition.genreEn,
        art_style: 'Neon Arcade',
        game_language: lang,
        html_code: '',
        cover_image: dailyArcadeDefinition.cover,
        tags: [dailyArcadeDefinition.genreEn, 'daily-arcade'],
        plays_count: 0,
        likes_count: 0,
        status: 'published',
        player_mode: 'single',
        created_at: now,
        updated_at: now,
      });
      setSimilarGames([]);
      setMoreToPlay([]);
      setLoading(false);
      return () => { active = false; };
    }

    Promise.allSettled([
      dataProvider.getCommunityGameBySlug(slug),
      dataProvider.listCommunityGames(),
      dataProvider.listExternalGames(),
    ])
      .then(async ([foundRes, allCommRes, allExtRes]) => {
        if (!active) return;
        const allGames =
          allCommRes.status === 'fulfilled' && allCommRes.value.length
            ? allCommRes.value
            : hydratedSeedComm;
        const allExt = allExtRes.status === 'fulfilled' ? allExtRes.value : [];
        const found =
          (foundRes.status === 'fulfilled' ? foundRes.value : null) ??
          allGames.find((g) => g.slug === slug) ??
          null;

        setGame(found);
        if (found) {
          const similar = allGames
            .filter(
              (g) =>
                g.id !== found.id &&
                (g.genre === found.genre || g.tags.some((tg) => found.tags.includes(tg)))
            )
            .slice(0, 3);
          setSimilarGames(
            similar.length ? similar : allGames.filter((g) => g.id !== found.id).slice(0, 3)
          );
          setMoreToPlay(getSimilarGamesForCommunity(found, allGames, allExt, 6));

          const cmts = await dataProvider.listGameComments(found.id).catch(() => []);
          if (active) setComments(cmts);

          // Increment play count once per session per game
          const sessionKey = `pf_played_${found.id}`;
          try {
            if (!sessionStorage.getItem(sessionKey)) {
              sessionStorage.setItem(sessionKey, '1');
              let viewKey = '';
              try {
                viewKey = localStorage.getItem('playforge_viewer_id') || '';
                if (!viewKey) {
                  viewKey = typeof crypto.randomUUID === 'function'
                    ? crypto.randomUUID()
                    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                  localStorage.setItem('playforge_viewer_id', viewKey);
                }
              } catch {
                viewKey = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
              }
              const nextPlays = await dataProvider.incrementGamePlays(found.id, viewKey);
              if (active && nextPlays > 0) {
                setGame((prev) => (prev ? { ...prev, plays_count: nextPlays } : prev));
              }
            }
          } catch {
            // ignore sessionStorage error
          }
        } else {
          setMoreToPlay([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, dailyArcadeDefinition, lang]);

  const handleGameScoreUpdate = useCallback((update: PlayForgeScoreUpdate) => {
    setScoreUpdate({ ...update, received: true });
    setBestSessionScore((best) => Math.max(best, update.score));
  }, []);

  useEffect(() => {
    if (!game || !user || !scoreUpdate.received) return;
    const isGameOver = scoreUpdate.state === 'gameover';
    const score = scoreUpdate.score;
    if (!isGameOver && (score <= 0 || score <= lastSubmittedScoreRef.current)) return;
    if (isGameOver && lastSubmittedGameOverRef.current === score) return;

    if (scoreSaveTimerRef.current !== null) window.clearTimeout(scoreSaveTimerRef.current);
    scoreSaveTimerRef.current = window.setTimeout(() => {
      scoreSaveTimerRef.current = null;
      lastSubmittedScoreRef.current = Math.max(lastSubmittedScoreRef.current, score);
      if (isGameOver) lastSubmittedGameOverRef.current = score;
      void submitGameScore(game.slug, score, user.display_name)
        .then(() => setLeaderboardRefresh((version) => version + 1))
        .catch(() => showToast(t.playPage.scoreSaveFailed, 'error'));
    }, isGameOver ? 0 : 900);

    return () => {
      if (scoreSaveTimerRef.current !== null) {
        window.clearTimeout(scoreSaveTimerRef.current);
        scoreSaveTimerRef.current = null;
      }
    };
  }, [game?.slug, scoreUpdate, showToast, t.playPage.scoreSaveFailed, user?.display_name, user?.id]);

  useEffect(() => {
    if (!user) {
      setBookmarkedIds([]);
    } else {
      dataProvider.getBookmarkedExternalIds(user.id).then(setBookmarkedIds).catch(() => setBookmarkedIds([]));
    }
    if (!user || !game || isDailyArcade) {
      setLiked(false);
      setFollowing(false);
      return;
    }
    dataProvider.hasLikedGame(user.id, game.id).then(setLiked).catch(() => setLiked(false));
    if (game.creator_id !== user.id) {
      dataProvider.isFollowingCreator(user.id, game.creator_id).then(setFollowing).catch(() => setFollowing(false));
    }
  }, [user, game, isDailyArcade]);

  const handleToggleRecommendedBookmark = async (e: React.MouseEvent, externalGameId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('bookmark');
      return;
    }
    const added = await dataProvider.toggleBookmark(user.id, externalGameId);
    setBookmarkedIds((prev) =>
      added ? [...prev, externalGameId] : prev.filter((id) => id !== externalGameId)
    );
    showToast(added ? t.explore.bookmarkAdded : t.explore.bookmarkRemoved, 'success');
  };

  const handleToggleLike = async () => {
    if (!game || isDailyArcade) return;
    if (!user) {
      openAuthModal('like');
      return;
    }
    const res = await dataProvider.toggleGameLike(user.id, game.id);
    setLiked(res.liked);
    setGame((prev) => (prev ? { ...prev, likes_count: res.likesCount } : prev));
  };

  const handleToggleFollow = async () => {
    if (!game || isDailyArcade) return;
    if (!user) {
      openAuthModal('follow');
      return;
    }
    const next = await dataProvider.toggleFollowCreator(user.id, game.creator_id);
    setFollowing(next);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      showToast(t.playPage.linkCopied, 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Copy failed', 'error');
    }
  };

  const handleRemixGame = () => {
    if (!game || game.status !== 'published' || isDailyArcade) return;
    navigate(`/studio?remix=${encodeURIComponent(game.slug)}`);
  };

  const handleCopyChallenge = async (score: number) => {
    if (!game) return;
    try {
      const challengeUrl = buildChallengeUrl(window.location.origin, game.slug, score, user?.display_name);
      await navigator.clipboard.writeText(challengeUrl);
      showToast(t.playPage.challengeCopied, 'success');
    } catch {
      showToast(t.playPage.challengeCopyFailed, 'error');
    }
  };

  const getChallengeShareLinks = (score: number) => {
    if (!game) return null;
    const challengeUrl = buildChallengeUrl(window.location.origin, game.slug, score, user?.display_name);
    const formattedScore = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US').format(score);
    const shareText = t.playPage.shareChallengeCopy
      .replace('{score}', formattedScore)
      .replace('{game}', game.title);
    const whatsappUrl = new URL('https://wa.me/');
    whatsappUrl.searchParams.set('text', `${shareText} ${challengeUrl}`);
    const xUrl = new URL('https://twitter.com/intent/tweet');
    xUrl.searchParams.set('text', shareText);
    xUrl.searchParams.set('url', challengeUrl);
    return { whatsapp: whatsappUrl.toString(), x: xUrl.toString() };
  };

  const handleDelete = async () => {
    if (!game || isDailyArcade || !user || user.id !== game.creator_id) return;
    if (!window.confirm(t.playPage.confirmDelete)) return;
    await dataProvider.deleteCommunityGame(game.id, user.id);
    showToast(t.playPage.deletedToast, 'info');
    navigate('/profile');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game || isDailyArcade) return;
    if (!user) {
      openAuthModal('comment');
      return;
    }
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await dataProvider.addGameComment(game.id, user.id, commentText);
      setComments((prev) => [created, ...prev]);
      setCommentText('');
      showToast(t.playPage.commentPosted, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Comment failed', 'error');
    } finally {
      setPostingComment(false);
    }
  };

  const closeCelebration = () => {
    setCelebrateOpen(false);
    if (searchParams.has('published')) {
      searchParams.delete('published');
      setSearchParams(searchParams, { replace: true });
    }
  };
  useDialogAccessibility(celebrateOpen, celebrationDialogRef, closeCelebration);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-[520px] animate-pulse rounded-3xl bg-slate-200 dark:bg-white/5" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <EmptyState
          title={t.playPage.notFoundTitle}
          subtitle={t.playPage.notFoundSubtitle}
          action={
            <Link
              to="/community"
              className="btn-tactile rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white"
            >
              {t.playPage.backToArcade}
            </Link>
          }
        />
      </div>
    );
  }

  const isOwner = user?.id === game.creator_id;
  const creatorUsername = isDailyArcade ? 'playforgehub' : game.creator?.username ?? 'creator';
  const creatorDisplay = isDailyArcade ? 'PlayForge Hub' : game.creator?.display_name || creatorUsername;
  const hasChallengeBeenBeaten = challenge.score !== null && scoreUpdate.score > challenge.score;
  const showScoreActions = scoreUpdate.received && (scoreUpdate.score > 0 || scoreUpdate.state === 'gameover');
  const scoreShareLinks = showScoreActions && scoreUpdate.score > 0
    ? getChallengeShareLinks(scoreUpdate.score)
    : null;
  const numberFormat = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US');

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
      <Link
        to="/community"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-violet-600 dark:text-slate-400 dark:hover:text-violet-300"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        <span>{t.playPage.backToArcade}</span>
      </Link>

      {challenge.score !== null && (
        <section className={`overflow-hidden rounded-2xl border p-4 shadow-sm transition-colors sm:p-5 ${
          hasChallengeBeenBeaten
            ? 'border-amber-400/45 bg-gradient-to-r from-violet-500/10 via-[var(--surface-container)] to-amber-400/10'
            : 'border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-[var(--surface-container)] to-indigo-500/10'
        }`} aria-live="polite">
          <div className="flex items-start gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              hasChallengeBeenBeaten ? 'bg-amber-400/15 text-amber-600 dark:text-amber-300' : 'bg-[var(--accent-soft)] text-[var(--accent)]'
            }`}>
              <Trophy className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-extrabold text-[var(--text-primary)] sm:text-lg">
                {hasChallengeBeenBeaten
                  ? t.playPage.challengeVictory
                  : t.playPage.challengeTarget.replace('{score}', numberFormat.format(challenge.score))}
              </h2>
              {hasChallengeBeenBeaten ? (
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.playPage.challengeVictoryHint}</p>
              ) : (
                <>
                  {challenge.challengerName && (
                    <p className="mt-1 text-sm font-medium text-violet-700 dark:text-violet-300">
                      {t.playPage.challengedBy.replace('{name}', challenge.challengerName)}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {t.playPage.challengeProgress
                      .replace('{score}', numberFormat.format(scoreUpdate.score))
                      .replace('{target}', numberFormat.format(challenge.score))}
                  </p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-container-high)]" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400 transition-[width] duration-300"
                      style={{ width: `${Math.min(100, (scoreUpdate.score / challenge.score) * 100)}%` }}
                    />
                  </div>
                </>
              )}
              {hasChallengeBeenBeaten && (
                <button
                  type="button"
                  onClick={() => void handleCopyChallenge(scoreUpdate.score)}
                  className="btn-tactile mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                >
                  <Share2 className="h-4 w-4" />
                  {t.playPage.counterChallenge}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Cinema Theater Player */}
      <div className={`transition-all duration-300 ${theaterMode ? 'mx-auto max-w-6xl' : ''}`}>
        {game.player_mode === 'local_2p' && (
          <p className="mb-2 inline-flex items-center gap-2 rounded-lg border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-violet-800 dark:text-violet-200">
            <Users className="h-3.5 w-3.5" />{t.playPage.localTwoPlayer} · {t.playPage.localControls}
          </p>
        )}
        {isDailyArcade ? (
          <DailyArcadeGame
            slug={game.slug}
            onScoreUpdate={(score, state) => handleGameScoreUpdate({ score, state })}
          />
        ) : (
          <SandboxedGamePlayer
            htmlCode={game.html_code}
            title={game.title}
            genre={game.genre}
            theaterMode={theaterMode}
            onToggleTheater={() => setTheaterMode((v) => !v)}
            onScoreUpdate={handleGameScoreUpdate}
            heightClass={theaterMode ? 'h-[72vh] min-h-[520px]' : 'h-[480px] sm:h-[580px]'}
          />
        )}
      </div>

      {showScoreActions && (
        <section className="glass-surface rounded-2xl border border-violet-500/25 p-4 sm:p-5" aria-live="polite">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3.5 py-2">
                <p className="text-[11px] font-semibold text-[var(--text-tertiary)]">{t.playPage.currentScore}</p>
                <p className="font-display text-lg font-extrabold tabular-nums text-[var(--text-primary)]">{numberFormat.format(scoreUpdate.score)}</p>
              </div>
              <div className="rounded-xl border border-violet-500/20 bg-[var(--accent-soft)] px-3.5 py-2">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">{t.playPage.bestSessionScore}</p>
                <p className="font-display text-lg font-extrabold tabular-nums text-violet-700 dark:text-violet-300">{numberFormat.format(bestSessionScore)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {scoreUpdate.score > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyChallenge(scoreUpdate.score)}
                    className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                  >
                    <Copy className="h-4 w-4" />
                    {t.playPage.challengeFriend}
                  </button>
                  {scoreShareLinks && (
                    <>
                      <a href={scoreShareLinks.whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-[var(--border-strong)] px-3 py-2.5 text-xs font-bold text-[var(--text-secondary)] transition hover:border-violet-500/50 hover:text-[var(--accent)]">
                        {t.playPage.shareWhatsApp}
                      </a>
                      <a href={scoreShareLinks.x} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-[var(--border-strong)] px-3 py-2.5 text-xs font-bold text-[var(--text-secondary)] transition hover:border-violet-500/50 hover:text-[var(--accent)]">
                        {t.playPage.shareX}
                      </a>
                    </>
                  )}
                </>
              )}
              {!user && (
                <button type="button" onClick={() => openAuthModal()} className="text-start text-xs font-semibold text-violet-700 underline decoration-violet-400/40 underline-offset-4 hover:text-violet-500 dark:text-violet-300">
                  {t.playPage.signInToSaveScore}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <GameLeaderboard gameSlug={game.slug} userId={user?.id} refreshToken={leaderboardRefresh} />

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Title & Cohesive Arcade Engagement Toolbar */}
          <div className="glass-surface rounded-2xl border border-slate-200/90 p-6 dark:border-white/10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-violet-500/20 bg-violet-500/15 px-3 py-0.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                    {t.genres[game.genre] ?? game.genre}
                  </span>
                  <span className="rounded-full border border-violet-500/20 bg-violet-500/15 px-3 py-0.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                    {t.styles[game.art_style] ?? game.art_style}
                  </span>
                </div>
                <h1 className="mt-2.5 font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                  {game.title}
                </h1>
                {game.remixed_from_slug && (
                  <Link
                    to={`/play/${encodeURIComponent(game.remixed_from_slug)}`}
                    className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-violet-500/25 bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-violet-800 transition hover:border-violet-500/50 dark:text-violet-200"
                  >
                    <Repeat2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {t.playPage.remixAttribution
                        .replace('{title}', game.remixed_from_title || game.remixed_from_slug)
                        .replace('{author}', game.remixed_from_author || t.playPage.creatorRole)}
                    </span>
                  </Link>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-1.5 dark:border-white/10 dark:bg-[var(--bg-canvas)]">
                <span className="tabular-nums inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm dark:bg-white/[0.06] dark:text-slate-200">
                  <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {t.playPage.playsCount.replace('{count}', String(game.plays_count))}
                </span>
                {(game.remix_count ?? 0) > 0 && (
                  <span className="tabular-nums inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-violet-800 dark:text-violet-200">
                    <Repeat2 className="h-3.5 w-3.5" />
                    {t.playPage.remixCount.replace('{count}', String(game.remix_count))}
                  </span>
                )}

                {!isDailyArcade && <button
                  type="button"
                  onClick={handleRemixGame}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-violet-800 transition hover:border-violet-500/60 hover:bg-violet-500/15 dark:text-violet-200"
                >
                  <Repeat2 className="h-3.5 w-3.5" />
                  {t.playPage.remix}
                </button>}

                {!isDailyArcade && <button
                  type="button"
                  onClick={handleToggleLike}
                  className={`btn-tactile tabular-nums inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    liked
                      ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-rose-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                  <span>{liked ? t.playPage.liked : t.playPage.like}</span>
                  <span>({game.likes_count})</span>
                </button>}

                <button
                  type="button"
                  onClick={handleShare}
                  className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    copiedLink
                      ? 'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200'
                  }`}
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-violet-500" /> : <Share2 className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? t.studio.prompt.copiedBtn : t.playPage.share}</span>
                </button>

                {!isDailyArcade && <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-500 dark:text-slate-400"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{t.playPage.report}</span>
                </button>}
              </div>
            </div>

            {game.description && (
              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {game.description}
              </p>
            )}

            {game.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {game.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-slate-200/70 bg-slate-100/80 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-white/[0.06] dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Owner Actions */}
            {isOwner && (
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-4 dark:border-white/10">
                <Link
                  to={`/edit/${game.id}`}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t.playPage.editGame}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.playPage.deleteGame}</span>
                </button>
              </div>
            )}
          </div>

          {/* Creator Strip */}
          <div className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 p-5 dark:border-white/10">
            <div className={`group flex items-center gap-3 ${isDailyArcade ? '' : 'cursor-pointer'}`} onClick={() => { if (!isDailyArcade) navigate(`/u/${creatorUsername}`); }}>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] font-display text-base font-bold text-[var(--on-accent)]">
                {creatorDisplay.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="font-display text-sm font-bold text-slate-900 group-hover:text-violet-500 dark:text-white">
                  {creatorDisplay}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  @{creatorUsername} • {t.playPage.creatorRole}
                </p>
              </div>
            </div>

            {!isOwner && !isDailyArcade && (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                  following
                    ? 'border border-slate-200 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/10 dark:text-white'
                    : 'bg-violet-600 text-white  hover:bg-violet-500'
                }`}
              >
                {following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                <span>{following ? t.playPage.following : t.playPage.follow}</span>
              </button>
            )}
          </div>

          {/* Comments Section */}
          {!isDailyArcade && <div className="glass-surface space-y-4 rounded-2xl border border-slate-200/90 p-6 dark:border-white/10">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[var(--accent)]" />
              <h2 className="tabular-nums font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.playPage.commentsTitle} ({comments.length})
              </h2>
            </div>

            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                maxLength={500}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t.playPage.commentPlaceholder}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
              />
              <button
                type="submit"
                disabled={postingComment || !commentText.trim()}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 rtl:rotate-180" />
                <span className="hidden sm:inline">{t.playPage.postComment}</span>
              </button>
            </form>

            {comments.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.playPage.noComments}
              </p>
            ) : (
              <div className="space-y-3">
                {comments.map((cmt) => (
                  <div
                    key={cmt.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/85 p-3.5 dark:border-white/5 dark:bg-[var(--bg-canvas)]"
                  >
                    <div>
                      <Link
                        to={`/u/${cmt.user?.username ?? 'creator'}`}
                        className="text-xs font-bold text-violet-600 hover:underline dark:text-violet-400"
                      >
                        @{cmt.user?.username ?? 'player'}
                      </Link>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{cmt.content}</p>
                    </div>
                    {user?.id === cmt.user_id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await dataProvider.deleteGameComment(cmt.id, user.id);
                          setComments((prev) => prev.filter((item) => item.id !== cmt.id));
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>}
        </div>

        {/* Similar Games Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t.playPage.similarTitle}
          </h2>
          <div className="space-y-4">
            {similarGames.map((sg) => (
              <CommunityGameCard key={sg.id} game={sg} />
            ))}
          </div>
        </aside>
      </div>

      {/* More Games to Play Next Shelf */}
      {moreToPlay.length > 0 && (
        <GameCarouselShelf
          title={t.playPage.moreGamesToPlay}
          subtitle={t.playPage.moreGamesToPlaySub}
          count={moreToPlay.length}
          icon={<Sparkles className="h-5 w-5 text-[var(--accent)]" />}
          viewAllLabel={t.explore.viewAll}
          viewAllTo="/explore"
        >
          {moreToPlay.map((item) => (
            <div
              key={`${item.kind}-${item.game.id}`}
              className="w-[275px] shrink-0 snap-start sm:w-[300px]"
            >
              {item.kind === 'community' ? (
                <CommunityGameCard game={item.game} />
              ) : (
                <ExternalGameCard
                  game={item.game}
                  bookmarked={bookmarkedIds.includes(item.game.id)}
                  onToggleBookmark={handleToggleRecommendedBookmark}
                />
              )}
            </div>
          ))}
        </GameCarouselShelf>
      )}

      <ReportModal open={reportOpen} gameId={game.id} onClose={() => setReportOpen(false)} />

      {/* Celebratory Share Modal */}
      {celebrateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={closeCelebration}
        >
          <div
            ref={celebrationDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="celebration-title"
            tabIndex={-1}
            className="glass-surface w-full max-w-md rounded-2xl border border-violet-500/40 bg-white p-6 text-center shadow-2xl dark:bg-[#0F172A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeCelebration}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--on-accent)]">
              <PartyPopper className="h-7 w-7" />
            </div>
            <h3 id="celebration-title" className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {t.playPage.celebrateTitle}
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {t.playPage.celebrateSubtitle}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="btn-tactile flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-violet-500 dark:border-white/15 dark:text-white"
              >
                {t.playPage.share}
              </button>
              <button
                type="button"
                onClick={closeCelebration}
                className="btn-tactile flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
              >
                {t.playPage.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
