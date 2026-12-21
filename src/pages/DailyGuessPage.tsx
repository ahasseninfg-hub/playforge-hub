import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Check, Clock3, Copy, Flame, Gamepad2, Lightbulb, LockKeyhole, Search, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchDailyGuessPuzzle,
  claimDailyGuessCompletion,
  formatUtcResetCountdown,
  getDailyGuessAccessToken,
  getMyDailyProfile,
  getPuzzleNumberLabel,
  getUtcDateString,
  submitDailyGuess,
  type DailyGuessAnswer,
  type DailyGuessPuzzle,
  type DailyProfileSnapshot,
} from '../services/dailyGuessService';
import {
  loadDailyGuessState,
  loadGuestDailyStats,
  recordGuestDailyResult,
  saveDailyGuessState,
  saveGuestDailyStats,
  type DailyGuessSavedAttempt,
} from '../utils/dailyGuessStorage';
import { buildDailyGuessShareText } from '../utils/dailyGuessShare';

const RESULT_STYLES = {
  exact: 'border-amber-400/45 bg-violet-500/10 text-violet-800 dark:text-violet-200',
  partial: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
  miss: 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-secondary)]',
};

function safeText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

export const DailyGuessPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [puzzle, setPuzzle] = useState<DailyGuessPuzzle | null>(null);
  const [attempts, setAttempts] = useState<DailyGuessSavedAttempt[]>([]);
  const [attemptToken, setAttemptToken] = useState('');
  const [completionToken, setCompletionToken] = useState('');
  const [unlockedClues, setUnlockedClues] = useState<Record<string, unknown>>({});
  const [answer, setAnswer] = useState<DailyGuessAnswer | null>(null);
  const [finished, setFinished] = useState(false);
  const [won, setWon] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [activeOption, setActiveOption] = useState(-1);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [coverLoaded, setCoverLoaded] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [profile, setProfile] = useState<DailyProfileSnapshot | null>(null);
  const [guestStats, setGuestStats] = useState(() => loadGuestDailyStats());
  const [xpEarned, setXpEarned] = useState(0);
  const [streakAfter, setStreakAfter] = useState<number | null>(null);
  const [totalXpAfter, setTotalXpAfter] = useState<number | null>(null);
  const [cloudSaveFailed, setCloudSaveFailed] = useState(false);
  const [retryCloudSave, setRetryCloudSave] = useState(0);
  const [statsRecorded, setStatsRecorded] = useState(false);
  const submissionInFlight = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    fetchDailyGuessPuzzle().then((data) => {
      if (!active) return;
      setPuzzle(data);
      const saved = loadDailyGuessState(data.date);
      if (saved) {
        setAttempts(saved.guesses);
        setAttemptToken(saved.attemptToken);
        setCompletionToken(saved.completionToken ?? '');
        setUnlockedClues(saved.unlockedClues ?? data.initialClue);
        setAnswer(saved.answer ?? null);
        setFinished(saved.finished);
        setWon(saved.won ?? false);
        setXpEarned(saved.xpEarned ?? 0);
        setStreakAfter(saved.streakAfter ?? null);
        setTotalXpAfter(saved.totalXpAfter ?? null);
        setStatsRecorded(saved.statsRecorded ?? false);
        setShowResult(saved.finished);
      } else {
        setAttempts([]);
        setAttemptToken(data.attemptToken);
        setCompletionToken('');
        setUnlockedClues(data.initialClue);
        setAnswer(null);
        setFinished(false);
        setWon(false);
        setXpEarned(0);
        setStreakAfter(null);
        setTotalXpAfter(null);
        setStatsRecorded(false);
        setShowResult(false);
      }
      setCoverLoaded(false);
      setCoverFailed(false);
      setLoading(false);
    }).catch(() => {
      if (active) {
        setLoadError(true);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setGuestStats(loadGuestDailyStats());
      return;
    }
    let active = true;
    getMyDailyProfile().then((dailyProfile) => {
      if (active) setProfile(dailyProfile);
    }).catch(() => {
      if (active) setProfile(null);
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (puzzle && getUtcDateString() !== puzzle.date) window.location.reload();
  }, [puzzle, now]);

  useEffect(() => {
    if (!puzzle) return;
    saveDailyGuessState({
      date: puzzle.date,
      guesses: attempts,
      attemptToken,
      completionToken: completionToken || undefined,
      finished,
      won,
      answer: answer ?? undefined,
      unlockedClues,
      xpEarned,
      streakAfter: streakAfter ?? undefined,
      totalXpAfter: totalXpAfter ?? undefined,
      statsRecorded,
    });
  }, [puzzle, attempts, attemptToken, completionToken, finished, won, answer, unlockedClues, xpEarned, streakAfter, totalXpAfter, statsRecorded]);

  useEffect(() => {
    if (!user || !puzzle || !finished || !completionToken || statsRecorded) return;
    let active = true;
    const claimResult = async () => {
      try {
        const accessToken = await getDailyGuessAccessToken(user.id);
        if (!accessToken) throw new Error('AUTH_REQUIRED');
        const result = await claimDailyGuessCompletion(completionToken, accessToken);
        if (!active) return;
        setProfile((current) => ({
          totalXp: result.totalXp,
          guessCurrentStreak: result.currentStreak,
          guessBestStreak: result.bestStreak,
          guessWins: result.gamesWon,
          guessPlayed: result.gamesPlayed,
          guessLastDate: puzzle.date,
          triviaCurrentStreak: current?.triviaCurrentStreak ?? 0,
          triviaBestStreak: current?.triviaBestStreak ?? 0,
          triviaWins: current?.triviaWins ?? 0,
          triviaPlayed: current?.triviaPlayed ?? 0,
          triviaLastDate: current?.triviaLastDate ?? null,
          todayCompleted: true,
          todayWon: current?.todayWon ?? won,
          todayTriviaCompleted: current?.todayTriviaCompleted ?? false,
          todayTriviaWon: current?.todayTriviaWon ?? false,
        }));
        setXpEarned(result.xpEarned);
        setStreakAfter(result.currentStreak);
        setTotalXpAfter(result.totalXp);
        setStatsRecorded(true);
        setCloudSaveFailed(false);
      } catch {
        if (active) setCloudSaveFailed(true);
      }
    };
    void claimResult();
    return () => { active = false; };
  }, [user?.id, puzzle, finished, completionToken, statsRecorded, retryCloudSave, won]);

  const guessedIds = useMemo(() => new Set(attempts.map((attempt) => attempt.guess.id)), [attempts]);
  const filteredCandidates = useMemo(() => {
    if (!puzzle || !query.trim()) return [];
    const search = normalizeSearch(query);
    return puzzle.candidates
      .filter((candidate) => !guessedIds.has(candidate.id))
      .filter((candidate) => [candidate.title, candidate.titleAr, ...candidate.aliases].some((value) => normalizeSearch(value).includes(search)))
      .slice(0, 8);
  }, [puzzle, query, guessedIds]);

  const number = (value: number, digits = false) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', {
    minimumIntegerDigits: digits ? 2 : 1,
    useGrouping: false,
  }).format(value);
  const currentStreak = profile?.guessCurrentStreak ?? streakAfter ?? guestStats.currentStreak;
  const bestStreak = profile?.guessBestStreak ?? guestStats.bestStreak;
  const totalXp = totalXpAfter ?? profile?.totalXp ?? guestStats.totalXp;
  const countdown = puzzle ? formatUtcResetCountdown(puzzle.nextResetUtc, now) : null;
  const blurLevel = finished ? 0 : Number(unlockedClues.blurLevel ?? puzzle?.initialClue.blurLevel ?? 24);

  const chooseCandidate = (candidateId: string) => {
    const candidate = puzzle?.candidates.find((item) => item.id === candidateId);
    if (!candidate) return;
    setSelectedCandidateId(candidate.id);
    setQuery(lang === 'ar' ? candidate.titleAr : candidate.title);
    setSuggestionsOpen(false);
    setActiveOption(-1);
    inputRef.current?.focus();
  };

  const handleGuess = async (explicitGuess?: string) => {
    if (!puzzle || submissionInFlight.current || submitting || finished) return;
    const rawGuess = (explicitGuess ?? selectedCandidateId) || query.trim();
    const normalizedGuess = normalizeSearch(rawGuess);
    const matchingCandidate = puzzle.candidates.find((candidate) => [candidate.id, candidate.title, candidate.titleAr, ...candidate.aliases]
      .some((value) => normalizeSearch(value) === normalizedGuess));
    const guessId = (explicitGuess ?? selectedCandidateId) || matchingCandidate?.id || rawGuess;
    if (!guessId) {
      setErrorMessage(t.dailyGuess.error);
      return;
    }
    if (attempts.some((attempt) => attempt.guess.id === guessId || [attempt.guess.title, attempt.guess.titleAr]
      .some((title) => normalizeSearch(title) === normalizeSearch(rawGuess)))) {
      setErrorMessage(t.dailyGuess.guessedAlready);
      return;
    }
    submissionInFlight.current = true;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const accessToken = user ? await getDailyGuessAccessToken(user.id) : null;
      const result = await submitDailyGuess({
        date: puzzle.date,
        guessId,
        previousGuesses: attempts.map((attempt) => attempt.guess.id),
        attemptToken,
      }, accessToken ?? undefined);
      const nextAttempts: DailyGuessSavedAttempt[] = [...attempts, {
        guess: result.guessMeta,
        comparison: result.comparison,
        correct: result.correct,
      }];
      setAttempts(nextAttempts);
      setAttemptToken(result.attemptToken);
      setUnlockedClues(result.unlockedClues);
      setQuery('');
      setSelectedCandidateId('');
      setSuggestionsOpen(false);
      if (result.finished) {
        setFinished(true);
        setWon(result.correct);
        setAnswer(result.answer ?? null);
        setShowResult(true);
        setCompletionToken(result.completionToken ?? '');
        setStatsRecorded(Boolean(result.recordedProfile));
        setCloudSaveFailed(Boolean(user && result.recordingError));
        if (result.recordedProfile) {
          setProfile({
            totalXp: result.recordedProfile.totalXp,
            guessCurrentStreak: result.recordedProfile.currentStreak,
            guessBestStreak: result.recordedProfile.bestStreak,
            guessWins: result.recordedProfile.gamesWon,
            guessPlayed: result.recordedProfile.gamesPlayed,
            guessLastDate: puzzle.date,
            triviaCurrentStreak: profile?.triviaCurrentStreak ?? 0,
            triviaBestStreak: profile?.triviaBestStreak ?? 0,
            triviaWins: profile?.triviaWins ?? 0,
            triviaPlayed: profile?.triviaPlayed ?? 0,
            triviaLastDate: profile?.triviaLastDate ?? null,
            todayCompleted: true,
            todayWon: result.correct,
            todayTriviaCompleted: profile?.todayTriviaCompleted ?? false,
            todayTriviaWon: profile?.todayTriviaWon ?? false,
          });
          setXpEarned(result.recordedProfile.xpEarned);
          setStreakAfter(result.recordedProfile.currentStreak);
          setTotalXpAfter(result.recordedProfile.totalXp);
        }
        if (!user && puzzle) {
          const previous = loadGuestDailyStats();
          const guestResult = recordGuestDailyResult(previous, puzzle.date, result.correct, nextAttempts.length, puzzle.maxAttempts);
          saveGuestDailyStats(guestResult.stats);
          setGuestStats(guestResult.stats);
          setXpEarned(guestResult.xpEarned);
          setStreakAfter(guestResult.stats.currentStreak);
          setTotalXpAfter(guestResult.stats.totalXp);
        }
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setErrorMessage(code === 'DUPLICATE_GUESS' ? t.dailyGuess.guessedAlready : t.dailyGuess.error);
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  const copyResult = async (discord = false) => {
    if (!puzzle) return;
    const shareText = buildDailyGuessShareText({
      lang,
      puzzleNumber: puzzle.puzzleNumber,
      attempts,
      won,
      streak: currentStreak,
      maxAttempts: puzzle.maxAttempts,
      url: `${window.location.origin}/daily-guess`,
    });
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(discord ? t.dailyGuess.discordHint : t.dailyGuess.copied, 'success');
    } catch {
      showToast(t.dailyGuess.copyFailed, 'error');
      return;
    }
    if (discord) window.open('https://discord.com/app', '_blank', 'noopener,noreferrer');
  };

  const shareText = puzzle ? buildDailyGuessShareText({
    lang,
    puzzleNumber: puzzle.puzzleNumber,
    attempts,
    won,
    streak: currentStreak,
    maxAttempts: puzzle.maxAttempts,
    url: `${window.location.origin}/daily-guess`,
  }) : '';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
  const initialGenres = lang === 'ar' ? puzzle?.initialClue.genres_ar : puzzle?.initialClue.genres_en;
  const clueGenres = Array.isArray(unlockedClues[lang === 'ar' ? 'genres_ar' : 'genres_en'])
    ? unlockedClues[lang === 'ar' ? 'genres_ar' : 'genres_en'] as string[]
    : initialGenres ?? [];
  const cluePlatforms = Array.isArray(unlockedClues.platforms) ? unlockedClues.platforms as string[] : puzzle?.initialClue.platforms ?? [];
  const labelsForStatus = (value: string) => value === 'exact' ? t.dailyGuess.exact : value === 'partial' ? t.dailyGuess.partial : t.dailyGuess.miss;
  const comparisonClass = (value: string) => value === 'exact' ? RESULT_STYLES.exact : value === 'partial' ? RESULT_STYLES.partial : RESULT_STYLES.miss;
  const formatTitle = (attempt: DailyGuessSavedAttempt) => lang === 'ar' ? attempt.guess.titleAr : attempt.guess.title;
  const remainingGuesses = Math.max((puzzle?.maxAttempts ?? 5) - attempts.length, 0);

  if (loading) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-5">
          <div className="h-9 w-2/3 rounded-lg bg-[var(--surface-container-high)]" />
          <div className="h-24 rounded-2xl bg-[var(--surface-container-high)]" />
          <div className="grid gap-5 lg:grid-cols-2"><div className="aspect-video rounded-2xl bg-[var(--surface-container-high)]" /><div className="h-72 rounded-2xl bg-[var(--surface-container-high)]" /></div>
        </div>
      </main>
    );
  }

  if (loadError || !puzzle) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-3xl flex-col items-center justify-center px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8">
          <Gamepad2 className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h1 className="mt-4 text-2xl font-extrabold">{t.dailyGuess.loadFailed}</h1>
          <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)]">{t.dailyGuess.retry}</button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 pb-16 sm:px-6 lg:px-8">
      <header className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-violet-800 dark:text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />{t.dailyGuess.puzzle} #{getPuzzleNumberLabel(puzzle.puzzleNumber, lang)}
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">{t.dailyGuess.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--text-secondary)] sm:text-base">{t.dailyGuess.subtitle}</p>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t.dailyGuess.totalXp}>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
          <p className="flex items-center gap-2 text-[10px] font-semibold text-[var(--text-tertiary)] sm:text-xs"><Flame className="h-3.5 w-3.5 text-amber-500" />{t.dailyGuess.currentStreak}</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-extrabold text-[var(--text-primary)]">{number(currentStreak)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
          <p className="flex items-center gap-2 text-[10px] font-semibold text-[var(--text-tertiary)] sm:text-xs"><Trophy className="h-3.5 w-3.5 text-amber-500" />{t.dailyGuess.bestStreak}</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-extrabold text-[var(--text-primary)]">{number(bestStreak)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
          <p className="flex items-center gap-2 text-[10px] font-semibold text-[var(--text-tertiary)] sm:text-xs"><Zap className="h-3.5 w-3.5 text-[var(--accent)]" />{t.dailyGuess.totalXp}</p>
          <p className="mt-1.5 font-mono-tabular text-xl font-extrabold text-[var(--accent)]">{number(totalXp)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
          <p className="flex items-center gap-2 text-[10px] font-semibold text-[var(--text-tertiary)] sm:text-xs"><CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />{t.dailyGuess.countdown}</p>
          <p className="mt-1.5 font-mono-tabular text-sm font-extrabold text-[var(--text-primary)]" dir="ltr">
            {countdown ? `${number(countdown.hours, true)}:${number(countdown.minutes, true)}:${number(countdown.seconds, true)}` : '—'}
          </p>
        </div>
      </section>

      {!user && (
        <div className="mb-5 flex flex-col gap-3 rounded-xl border border-violet-500/20 bg-[var(--accent-soft)] p-3.5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
          <span>{t.dailyGuess.signInSave}</span>
          <button type="button" onClick={() => openAuthModal('default')} className="shrink-0 rounded-lg border border-violet-500/30 px-3 py-2 font-bold text-[var(--accent)] transition hover:bg-[var(--surface-container)]">{t.nav.signIn}</button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-5">
          <section className="relative aspect-video overflow-hidden rounded-2xl border border-violet-500/25 bg-slate-950 shadow-[0_20px_70px_-45px_rgba(124,58,237,0.65)]" aria-label={t.dailyGuess.mysteryCover} onContextMenu={(event) => event.preventDefault()}>
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_45%,rgba(139,92,246,0.3),transparent_58%),linear-gradient(135deg,#100b20,#101522_60%,#17102c)] px-6 text-center">
              <div className="absolute inset-0 animate-pulse opacity-30" aria-hidden="true" style={{ backgroundImage: 'linear-gradient(rgba(139,92,246,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,.12) 1px, transparent 1px)', backgroundSize: '38px 38px' }} />
              <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-violet-300/25 bg-violet-400/10 text-violet-200 shadow-[0_0_40px_rgba(139,92,246,0.18)] sm:h-20 sm:w-20">
                <LockKeyhole className="h-8 w-8 sm:h-9 sm:w-9" />
              </div>
              <p className="relative mt-3 text-xs font-bold tracking-[0.2em] text-violet-100/85">PLAYFORGE · #{getPuzzleNumberLabel(puzzle.puzzleNumber, lang)}</p>
              {coverFailed && <p className="relative mt-2 max-w-sm text-xs text-slate-300">{t.dailyGuess.noCover}</p>}
            </div>
            {puzzle.hasCoverImage && !coverFailed && (
              <img
                src={`/api/daily-guess?asset=cover&date=${encodeURIComponent(puzzle.date)}`}
                alt=""
                aria-hidden="true"
                draggable={false}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setCoverLoaded(true)}
                onError={() => setCoverFailed(true)}
                onContextMenu={(event) => event.preventDefault()}
                className={`absolute inset-0 h-full w-full select-none object-cover transition-[filter,transform,opacity] duration-700 ease-out ${coverLoaded ? 'opacity-100' : 'opacity-0'}`}
                style={{ filter: `blur(${blurLevel}px)`, transform: blurLevel > 0 ? 'scale(1.15)' : 'scale(1)' }}
              />
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-4 pt-12 text-white">
              <span className="inline-flex items-center gap-2 text-xs font-bold"><LockKeyhole className="h-3.5 w-3.5" />{finished ? (won ? t.dailyGuess.winTitle : t.dailyGuess.lossTitle) : t.dailyGuess.mysteryCover}</span>
              <span className="rounded-full border border-white/20 bg-black/35 px-3 py-1 font-mono-tabular text-[11px] font-bold">{number(remainingGuesses)} / {number(puzzle.maxAttempts)}</span>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5" aria-labelledby="daily-clues-title">
            <h2 id="daily-clues-title" className="flex items-center gap-2 font-bold text-[var(--text-primary)]"><Lightbulb className="h-4 w-4 text-amber-500" />{t.dailyGuess.clueHeading}</h2>
            <div className="mt-4 space-y-2">
              <div className="rounded-xl border border-violet-500/20 bg-[var(--accent-soft)] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--accent)]">{t.dailyGuess.clueCategories}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {clueGenres.map((genre) => <span key={genre} className="rounded-full border border-violet-500/20 bg-[var(--surface-container)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)]">{genre}</span>)}
                  {cluePlatforms.map((platform) => <span key={platform} className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">{platform}</span>)}
                </div>
              </div>
              {typeof unlockedClues.releaseYear === 'number' && <ClueCard label={t.dailyGuess.clueYear} value={number(unlockedClues.releaseYear)} index="01" />}
              {typeof unlockedClues.studio === 'string' && <ClueCard label={t.dailyGuess.clueStudio} value={safeText(unlockedClues.studio)} index="02" />}
              {typeof unlockedClues.clue1_en === 'string' && <ClueCard label={t.dailyGuess.clueOne} value={safeText(unlockedClues[lang === 'ar' ? 'clue1_ar' : 'clue1_en'])} index="03" />}
              {typeof unlockedClues.clue2_en === 'string' && <ClueCard label={t.dailyGuess.clueTwo} value={safeText(unlockedClues[lang === 'ar' ? 'clue2_ar' : 'clue2_en'])} index="04" />}
              {typeof unlockedClues.clue3_en === 'string' && <ClueCard label={t.dailyGuess.clueThree} value={safeText(unlockedClues[lang === 'ar' ? 'clue3_ar' : 'clue3_en'])} index="05" />}
              {typeof unlockedClues.maskedTitle === 'string' && <ClueCard label={t.dailyGuess.clueMask} value={safeText(unlockedClues.maskedTitle)} index="06" mono />}
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold text-[var(--text-primary)]">{t.dailyGuess.guessCount.replace('{current}', number(Math.min(attempts.length + 1, puzzle.maxAttempts))).replace('{total}', number(puzzle.maxAttempts))}</h2>
              <span className="rounded-full border border-violet-500/20 bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{number(remainingGuesses)} {t.dailyGuess.guessesLeft}</span>
            </div>
            <div className="relative mt-4">
              <label htmlFor="daily-guess-input" className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">{t.dailyGuess.inputLabel}</label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    ref={inputRef}
                    id="daily-guess-input"
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={suggestionsOpen && filteredCandidates.length > 0}
                    aria-controls="daily-guess-suggestions"
                    aria-activedescendant={activeOption >= 0 ? `daily-guess-option-${activeOption}` : undefined}
                    autoComplete="off"
                    value={query}
                    disabled={finished || submitting}
                    placeholder={t.dailyGuess.inputPlaceholder}
                    onFocus={() => setSuggestionsOpen(true)}
                    onChange={(event) => { setQuery(event.target.value); setSelectedCandidateId(''); setSuggestionsOpen(true); setActiveOption(-1); setErrorMessage(''); }}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown' && filteredCandidates.length) {
                        event.preventDefault(); setSuggestionsOpen(true); setActiveOption((value) => (value + 1) % filteredCandidates.length);
                      } else if (event.key === 'ArrowUp' && filteredCandidates.length) {
                        event.preventDefault(); setActiveOption((value) => value <= 0 ? filteredCandidates.length - 1 : value - 1);
                      } else if (event.key === 'Escape') {
                        setSuggestionsOpen(false); setActiveOption(-1);
                      } else if (event.key === 'Enter') {
                        event.preventDefault();
                        const candidate = activeOption >= 0 ? filteredCandidates[activeOption] : filteredCandidates[0];
                        void handleGuess(selectedCandidateId || candidate?.id || query.trim());
                      }
                    }}
                    className="min-h-12 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] ps-10 pe-3 text-base text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-tertiary)] focus:border-violet-500/55 focus:ring-2 focus:ring-violet-500/10 disabled:opacity-60 sm:text-sm"
                  />
                  {suggestionsOpen && query.trim() && filteredCandidates.length > 0 && !finished && (
                    <ul id="daily-guess-suggestions" role="listbox" className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-64 overflow-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1.5 shadow-2xl">
                      {filteredCandidates.map((candidate, index) => (
                        <li key={candidate.id} id={`daily-guess-option-${index}`} role="option" aria-selected={index === activeOption}>
                          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCandidate(candidate.id)} className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-start text-xs transition ${index === activeOption ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-primary)] hover:bg-[var(--surface-container-high)]'}`}>
                            <span className="min-w-0 break-words text-start font-semibold">{lang === 'ar' ? candidate.titleAr : candidate.title}</span>
                            <span className="shrink-0 text-[10px] text-[var(--text-tertiary)]">{lang === 'ar' ? candidate.title : candidate.titleAr}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button type="button" aria-label={t.dailyGuess.submit} onClick={() => void handleGuess()} disabled={finished || submitting || !query.trim()} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4">
                  {submitting ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Check className="h-4 w-4" />}
                  <span className="hidden sm:inline">{t.dailyGuess.submit}</span>
                </button>
              </div>
              {suggestionsOpen && query.trim() && filteredCandidates.length === 0 && !finished && <p className="mt-2 text-[10px] text-[var(--text-tertiary)]">{t.dailyGuess.noCandidates}</p>}
              {errorMessage && <p role="alert" className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-300">{errorMessage}</p>}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5" aria-labelledby="guess-history-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="guess-history-title" className="font-bold text-[var(--text-primary)]">{t.dailyGuess.history}</h2>
              <span className="font-mono-tabular text-xs font-bold text-[var(--text-tertiary)]">{number(attempts.length)} / {number(puzzle.maxAttempts)}</span>
            </div>
            {attempts.length === 0 ? (
              <div className="mt-4 flex min-h-28 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-container-high)]/50 px-4 text-center text-xs text-[var(--text-tertiary)]">
                <Search className="mb-2 h-5 w-5 text-[var(--accent)]" />{t.dailyGuess.homeWaiting}
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {attempts.map((attempt, index) => (
                  <article key={`${attempt.guess.id}-${index}`} className={`rounded-xl border p-3 ${attempt.correct ? 'border-amber-400/35 bg-amber-400/[0.07]' : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)]/55'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-xs font-bold text-[var(--text-primary)]">{formatTitle(attempt)}</p>
                      <span className="shrink-0 rounded-full border border-[var(--border-hairline)] px-2 py-0.5 font-mono-tabular text-[9px] text-[var(--text-tertiary)]">#{number(index + 1)}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      <ComparisonBadge label={t.dailyGuess.year} value={<>{number(attempt.guess.year)} {attempt.comparison.year === 'exact' ? t.dailyGuess.exact : attempt.comparison.year === 'higher' ? <><ArrowUp className="h-3 w-3" />{t.dailyGuess.newer}</> : <><ArrowDown className="h-3 w-3" />{t.dailyGuess.older}</>}</>} status={attempt.comparison.year} className={comparisonClass(attempt.comparison.year)} />
                      <ComparisonBadge label={t.dailyGuess.genre} value={labelsForStatus(attempt.comparison.genre)} status={attempt.comparison.genre} className={comparisonClass(attempt.comparison.genre)} />
                      <ComparisonBadge label={t.dailyGuess.platform} value={labelsForStatus(attempt.comparison.platform)} status={attempt.comparison.platform} className={comparisonClass(attempt.comparison.platform)} />
                      <ComparisonBadge label={t.dailyGuess.studio} value={labelsForStatus(attempt.comparison.studio)} status={attempt.comparison.studio} className={comparisonClass(attempt.comparison.studio)} />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold text-[var(--text-primary)]">{t.dailyGuess.otherChallengeTitle}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.dailyGuess.otherChallengeDescription}</p>
              </div>
              <Link to="/daily-trivia" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-violet-500/25 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent)]">
                <Sparkles className="h-4 w-4" />{t.dailyGuess.playTrivia}
              </Link>
            </div>
          </section>

          <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-[var(--text-tertiary)]"><Clock3 className="h-3 w-3" />{t.dailyGuess.resetAtUtc}</p>
        </div>
      </div>

      {showResult && finished && answer && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="daily-result-title" onClick={() => setShowResult(false)}>
          <div className="relative my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-violet-400/30 bg-[var(--surface-container)] shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-24 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
            <button type="button" aria-label={t.common.close} onClick={() => setShowResult(false)} className="absolute end-3 top-3 z-10 inline-flex h-11 min-h-11 w-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-secondary)]"><X className="h-4 w-4" /></button>
            <div className="relative p-5 pt-9 sm:p-7 sm:pt-10">
              <div className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl border ${won ? 'border-amber-400/35 bg-amber-400/10 text-amber-500' : 'border-violet-400/30 bg-violet-400/10 text-violet-500'}`}>
                {won ? <Trophy className="h-7 w-7" /> : <Gamepad2 className="h-7 w-7" />}
              </div>
              <h2 id="daily-result-title" className="mt-4 text-center text-2xl font-extrabold text-[var(--text-primary)]">{won ? t.dailyGuess.winTitle : t.dailyGuess.lossTitle}</h2>
              <p className="mt-1 text-center text-xs text-[var(--text-secondary)]">{t.dailyGuess.answerWas}</p>
              <div className="mt-4 rounded-xl border border-violet-500/20 bg-[var(--accent-soft)] p-4 text-center">
                <p className="text-xl font-extrabold text-[var(--text-primary)]">{lang === 'ar' ? answer.titleAr : answer.title}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{answer.year} · {answer.studio}</p>
                <p className="mt-3 text-xs font-semibold text-[var(--text-primary)]">{t.dailyGuess.funFact}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{lang === 'ar' ? answer.funFact_ar : answer.funFact_en}</p>
              </div>
              <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-4 py-3 text-xs font-bold">
                <Zap className="h-4 w-4 text-[var(--accent)]" />{t.dailyGuess.xpEarned}: <span className="font-mono-tabular text-[var(--accent)]">+{number(xpEarned)}</span>
              </div>
              {won && currentStreak >= 3 && <p className="mt-2 text-center text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t.dailyGuess.streakBonus}</p>}
              {cloudSaveFailed && user && <div role="status" className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-center text-[11px] text-amber-800 dark:text-amber-200">{t.dailyGuess.resultSaveFailed}<button type="button" onClick={() => { setCloudSaveFailed(false); setRetryCloudSave((value) => value + 1); }} className="ms-2 font-bold underline">{t.dailyGuess.retry}</button></div>}
              {!user && <p className="mt-3 text-center text-[11px] text-[var(--text-tertiary)]">{t.dailyGuess.signInSave}</p>}
              <div className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]/60 p-3">
                <p className="mb-2 text-center text-[10px] font-bold text-[var(--text-secondary)]">{t.dailyGuess.shareHeading}</p>
                <pre dir="auto" className="whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-canvas)] p-3 font-sans text-xs leading-relaxed text-[var(--text-primary)]">{shareText}</pre>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button type="button" onClick={() => void copyResult()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--on-accent)]"><Copy className="h-3.5 w-3.5" />{t.dailyGuess.copyResult}</button>
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyGuess.whatsapp}</a>
                  <button type="button" onClick={() => void copyResult(true)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyGuess.discord}</button>
                  <a href={xUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyGuess.shareX}</a>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link to="/web-arcade" className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)]"><Gamepad2 className="h-4 w-4" />{t.dailyGuess.playGames}</Link>
                {!user && <button type="button" onClick={() => openAuthModal('default')} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)]"><Zap className="h-4 w-4 text-[var(--accent)]" />{t.nav.signIn}</button>}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

const ClueCard: React.FC<{ label: string; value: string; index: string; mono?: boolean }> = ({ label, value, index, mono = false }) => (
  <div className="flex gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]/60 p-3">
    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-violet-500/20 bg-[var(--accent-soft)] font-mono-tabular text-[9px] font-bold text-[var(--accent)]">{index}</span>
    <div className="min-w-0"><p className="text-[10px] font-bold text-[var(--text-tertiary)]">{label}</p><p className={`mt-1 text-xs leading-relaxed text-[var(--text-primary)] ${mono ? 'font-mono-tabular tracking-widest' : ''}`}>{value}</p></div>
  </div>
);

const ComparisonBadge: React.FC<{ label: string; value: React.ReactNode; status: string; className: string }> = ({ label, value, status, className }) => (
  <div className={`min-w-0 rounded-lg border px-1.5 py-1.5 text-center ${className}`} title={`${label}: ${typeof value === 'string' ? value : status}`}>
    <p className="truncate text-[8px] font-semibold opacity-75">{label}</p>
    <p className="mt-0.5 flex items-center justify-center gap-0.5 truncate text-[9px] font-bold">{value}</p>
  </div>
);