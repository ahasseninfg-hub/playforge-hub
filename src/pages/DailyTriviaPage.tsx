import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Brain, CalendarClock, Check, Clock3, Copy, Flame, Gamepad2, Sparkles, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  claimDailyTriviaCompletion,
  fetchDailyTriviaPuzzle,
  getDailyTriviaAccessToken,
  getMyDailyTriviaProfile,
  submitDailyTriviaAnswer,
  type DailyTriviaAnswerResult,
  type DailyTriviaProfileSnapshot,
  type DailyTriviaPuzzle,
} from '../services/dailyTriviaService';
import type { RecordedDailyResult } from '../services/dailyGuessService';
import {
  loadDailyTriviaState,
  loadGuestDailyTriviaStats,
  recordGuestDailyTriviaResult,
  saveDailyTriviaState,
  saveGuestDailyTriviaStats,
  type DailyTriviaSavedAnswer,
  type DailyTriviaSavedState,
  type GuestDailyTriviaStats,
} from '../utils/dailyTriviaStorage';
import { buildDailyTriviaShareText } from '../utils/dailyTriviaShare';
import { formatUtcResetCountdown, getPuzzleNumberLabel } from '../services/dailyGuessService';
import { loadGuestDailyStats } from '../utils/dailyGuessStorage';

const EMPTY_PROFILE: DailyTriviaProfileSnapshot = {
  totalXp: 0,
  guessCurrentStreak: 0,
  guessBestStreak: 0,
  guessWins: 0,
  guessPlayed: 0,
  guessLastDate: null,
  triviaCurrentStreak: 0,
  triviaBestStreak: 0,
  triviaWins: 0,
  triviaPlayed: 0,
  triviaLastDate: null,
  todayCompleted: false,
  todayWon: false,
  todayTriviaCompleted: false,
  todayTriviaWon: false,
};

function difficultyLabel(difficulty: DailyTriviaPuzzle['questions'][number]['difficulty'], t: ReturnType<typeof useLanguage>['t']): string {
  return difficulty === 'easy' ? t.dailyTrivia.easy : difficulty === 'hard' ? t.dailyTrivia.hard : t.dailyTrivia.medium;
}

function normalizeRecordedProfile(profile: RecordedDailyResult, current: DailyTriviaProfileSnapshot | null, date: string, won: boolean): DailyTriviaProfileSnapshot {
  return {
    ...(current ?? EMPTY_PROFILE),
    totalXp: profile.totalXp,
    triviaCurrentStreak: profile.currentStreak,
    triviaBestStreak: profile.bestStreak,
    triviaWins: profile.gamesWon,
    triviaPlayed: profile.gamesPlayed,
    triviaLastDate: date,
    todayTriviaCompleted: true,
    todayTriviaWon: won,
  };
}

export const DailyTriviaPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [puzzle, setPuzzle] = useState<DailyTriviaPuzzle | null>(null);
  const [runState, setRunState] = useState<DailyTriviaSavedState | null>(null);
  const [feedback, setFeedback] = useState<DailyTriviaSavedAnswer | null>(null);
  const [profile, setProfile] = useState<DailyTriviaProfileSnapshot | null>(null);
  const [guestStats, setGuestStats] = useState<GuestDailyTriviaStats>(() => loadGuestDailyTriviaStats());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [cloudSaveFailed, setCloudSaveFailed] = useState(false);
  const [retrySync, setRetrySync] = useState(0);
  const [now, setNow] = useState(Date.now());
  const answerInFlight = useRef(false);
  const guestGuessXp = loadGuestDailyStats().totalXp;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    Promise.allSettled([
      fetchDailyTriviaPuzzle(),
      user ? getMyDailyTriviaProfile() : Promise.resolve(null),
    ]).then(([puzzleResult, profileResult]) => {
      if (!active) return;
      if (puzzleResult.status !== 'fulfilled') {
        setLoadError(true);
        setLoading(false);
        return;
      }
      const dailyPuzzle = puzzleResult.value;
      const saved = loadDailyTriviaState(dailyPuzzle.date);
      const restored: DailyTriviaSavedState = saved ?? {
        date: dailyPuzzle.date,
        answers: [],
        sessionToken: dailyPuzzle.sessionToken,
        finished: false,
        synced: false,
      };
      setPuzzle(dailyPuzzle);
      setRunState(restored);
      setFeedback(!restored.finished && restored.answers.length > 0 ? restored.answers[restored.answers.length - 1] : null);
      if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
      setGuestStats(loadGuestDailyTriviaStats());
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (puzzle && runState?.date === puzzle.date) saveDailyTriviaState(runState);
  }, [puzzle, runState]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!puzzle) return;
    const resetDelay = Date.parse(puzzle.nextResetUtc) - Date.now();
    if (resetDelay <= 0) {
      window.location.reload();
      return;
    }
    const resetTimer = window.setTimeout(() => window.location.reload(), resetDelay + 1000);
    return () => window.clearTimeout(resetTimer);
  }, [puzzle]);

  useEffect(() => {
    if (!user || !runState?.finished || !runState.completionToken || runState.synced) return;
    let active = true;
    const claim = async () => {
      try {
        const accessToken = await getDailyTriviaAccessToken(user.id);
        if (!accessToken) throw new Error('AUTH_REQUIRED');
        const recorded = await claimDailyTriviaCompletion(runState.completionToken!, accessToken);
        if (!active) return;
        const refreshedProfile = await getMyDailyTriviaProfile().catch(() => null);
        if (refreshedProfile) setProfile(refreshedProfile);
        else setProfile((current) => normalizeRecordedProfile(recorded, current, runState.date, runState.won === true));
        setRunState((current) => current ? {
          ...current,
          synced: true,
          xpEarned: recorded.xpEarned,
          streakAfter: recorded.currentStreak,
          totalXpAfter: recorded.totalXp,
        } : current);
        setCloudSaveFailed(false);
      } catch {
        if (active) setCloudSaveFailed(true);
      }
    };
    void claim();
    return () => { active = false; };
  }, [user?.id, runState?.finished, runState?.completionToken, runState?.synced, retrySync]);

  const puzzleNumber = puzzle?.puzzleNumber ?? 1;
  const answers = runState?.answers ?? [];
  const finished = runState?.finished ?? false;
  const correctCount = runState?.correctCount ?? answers.filter((answer) => answer.correct).length;
  const won = runState?.won ?? correctCount >= 3;
  const questionIndex = feedback?.questionIndex ?? answers.length;
  const currentQuestion = puzzle && !finished ? puzzle.questions[questionIndex] : null;
  const countdown = puzzle ? formatUtcResetCountdown(puzzle.nextResetUtc, now) : null;
  const currentStreak = profile?.triviaCurrentStreak ?? guestStats.currentStreak;
  const bestStreak = profile?.triviaBestStreak ?? guestStats.bestStreak;
  const totalXp = profile?.totalXp ?? (guestGuessXp + guestStats.totalXp);
  const number = (value: number, pad = false) => {
    const text = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', { useGrouping: false }).format(value);
    return pad && value < 10 ? `0${text}` : text;
  };
  const shareText = puzzle && finished ? buildDailyTriviaShareText({
    lang,
    puzzleNumber: puzzle.puzzleNumber,
    results: answers.map((answer) => answer.correct),
    correctCount,
    streak: runState?.streakAfter ?? currentStreak,
    url: `${window.location.origin}/daily-trivia`,
  }) : '';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;

  const updateProfileFromResult = useCallback((recorded: RecordedDailyResult, date: string, didWin: boolean) => {
    setProfile((current) => normalizeRecordedProfile(recorded, current, date, didWin));
  }, []);

  const submitAnswer = useCallback(async (selectedIndex: number) => {
    if (!puzzle || !runState || !currentQuestion || feedback || submitting || answerInFlight.current || selectedIndex < 0 || selectedIndex > 3) return;
    answerInFlight.current = true;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const accessToken = user ? await getDailyTriviaAccessToken(user.id) : null;
      const result: DailyTriviaAnswerResult = await submitDailyTriviaAnswer({
        date: puzzle.date,
        questionIndex,
        selectedIndex,
        sessionToken: runState.sessionToken,
      }, accessToken ?? undefined);
      const savedAnswer: DailyTriviaSavedAnswer = {
        questionIndex,
        selectedIndex,
        correct: result.correct,
        correctIndex: result.correctIndex,
        explanation_en: result.explanation_en,
        explanation_ar: result.explanation_ar,
      };
      const nextAnswers = [...runState.answers, savedAnswer];
      const nextRun: DailyTriviaSavedState = {
        ...runState,
        answers: nextAnswers,
        sessionToken: result.updatedSessionToken,
        finished: result.finished,
        completionToken: result.completionToken ?? runState.completionToken,
        won: result.won ?? (result.correctCount >= 3),
        correctCount: result.correctCount,
        synced: Boolean(result.recordedProfile),
      };

      if (result.finished && user) {
        nextRun.xpEarned = result.recordedProfile?.xpEarned ?? 0;
        nextRun.streakAfter = result.recordedProfile?.currentStreak ?? currentStreak;
        nextRun.totalXpAfter = result.recordedProfile?.totalXp ?? profile?.totalXp ?? totalXp;
        setCloudSaveFailed(Boolean(result.recordingError) || !result.recordedProfile);
        if (result.recordedProfile) updateProfileFromResult(result.recordedProfile, puzzle.date, result.won === true);
      } else if (result.finished) {
        const guestResult = recordGuestDailyTriviaResult(guestStats, puzzle.date, result.correctCount);
        nextRun.xpEarned = guestResult.xpEarned;
        nextRun.streakAfter = guestResult.currentStreak;
        nextRun.totalXpAfter = guestGuessXp + guestResult.stats.totalXp;
        nextRun.synced = false;
        setGuestStats(guestResult.stats);
        saveGuestDailyTriviaStats(guestResult.stats);
      }

      setRunState(nextRun);
      setFeedback(savedAnswer);
    } catch {
      setErrorMessage(t.dailyTrivia.error);
    } finally {
      answerInFlight.current = false;
      setSubmitting(false);
    }
  }, [puzzle, runState, currentQuestion, feedback, submitting, user, questionIndex, currentStreak, guestStats, guestGuessXp, profile?.totalXp, totalXp, updateProfileFromResult, t.dailyTrivia.error]);

  const goToNextQuestion = useCallback(() => {
    if (runState?.finished) return;
    setFeedback(null);
    setErrorMessage('');
  }, [runState?.finished]);

  useEffect(() => {
    if (!currentQuestion || finished) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      if (feedback && event.key === 'Enter' && answers.length < 5) {
        event.preventDefault();
        goToNextQuestion();
        return;
      }
      if (!feedback && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        void submitAnswer(Number(event.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQuestion, finished, feedback, answers.length, goToNextQuestion, submitAnswer]);

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(t.dailyTrivia.copied, 'success');
    } catch {
      showToast(t.dailyTrivia.copyFailed, 'error');
    }
  };

  const copyForDiscord = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(t.dailyTrivia.discordHint, 'success');
    } catch {
      showToast(t.dailyTrivia.copyFailed, 'error');
    }
  };

  if (loading) {
    return (
      <main className="mx-auto min-h-[65vh] max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-5"><div className="h-9 w-2/3 rounded-lg bg-[var(--surface-container-high)]" /><div className="h-24 rounded-2xl bg-[var(--surface-container-high)]" /><div className="h-96 rounded-2xl bg-[var(--surface-container-high)]" /></div>
      </main>
    );
  }

  if (loadError || !puzzle || !runState) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-3xl flex-col items-center justify-center px-4 py-12 text-center">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8">
          <Brain className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h1 className="mt-4 text-2xl font-extrabold">{t.dailyTrivia.loadFailed}</h1>
          <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)]">{t.dailyTrivia.retry}</button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-7 pb-16 sm:px-6 lg:px-8">
      <header className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-violet-800 dark:text-violet-200">
          <Sparkles className="h-3.5 w-3.5" />{t.dailyTrivia.puzzle} #{getPuzzleNumberLabel(puzzleNumber, lang)}
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">{t.dailyTrivia.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--text-secondary)] sm:text-base">{t.dailyTrivia.subtitle}</p>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t.dailyTrivia.totalXp}>
        <StatCard icon={<Flame className="h-3.5 w-3.5 text-amber-500" />} label={t.dailyTrivia.currentStreak} value={number(currentStreak)} />
        <StatCard icon={<Trophy className="h-3.5 w-3.5 text-amber-500" />} label={t.dailyTrivia.bestStreak} value={number(bestStreak)} />
        <StatCard icon={<Zap className="h-3.5 w-3.5 text-[var(--accent)]" />} label={t.dailyTrivia.totalXp} value={number(totalXp)} accent />
        <StatCard icon={<CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />} label={t.dailyTrivia.countdown} value={countdown ? `${number(countdown.hours, true)}:${number(countdown.minutes, true)}:${number(countdown.seconds, true)}` : '—'} ltr />
      </section>

      {!user && <div className="mb-5 flex flex-col gap-3 rounded-xl border border-violet-500/20 bg-[var(--accent-soft)] p-3.5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between"><span>{t.dailyTrivia.signInPrompt}</span><button type="button" onClick={() => openAuthModal('default')} className="shrink-0 rounded-lg border border-violet-500/30 px-3 py-2 font-bold text-[var(--accent)] transition hover:bg-[var(--surface-container)]">{t.nav.signIn}</button></div>}

      {!finished && currentQuestion && (
        <section className="overflow-hidden rounded-2xl border border-violet-500/25 bg-[var(--surface-container)] shadow-[0_20px_70px_-48px_rgba(124,58,237,0.7)]" aria-labelledby="trivia-question-title">
          <div className="border-b border-[var(--border-hairline)] p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-[var(--text-secondary)]">{t.dailyTrivia.questionProgress.replace('{current}', number(questionIndex + 1)).replace('{total}', number(5))}</p>
              <span className="rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">{number(correctCount)} / 5</span>
            </div>
            <div className="mb-5 flex items-center gap-2" aria-label={t.dailyTrivia.questionProgress.replace('{current}', number(answers.length)).replace('{total}', '5')}>
              {Array.from({ length: 5 }, (_, index) => {
                const answer = answers[index];
                const active = index === questionIndex;
                return <span key={index} aria-current={active ? 'step' : undefined} className={`h-2.5 flex-1 rounded-full transition ${answer ? answer.correct ? 'bg-violet-500' : 'bg-rose-500' : active ? 'bg-[var(--accent-soft)] ring-2 ring-violet-500' : 'bg-[var(--surface-container-high)]'}`} />;
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${currentQuestion.difficulty === 'hard' ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'border-violet-500/20 bg-[var(--accent-soft)] text-[var(--accent)]'}`}>{difficultyLabel(currentQuestion.difficulty, t)}</span>
              <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-tertiary)]">{puzzle.source === 'opentdb' ? t.dailyTrivia.sourceOpenTrivia : t.dailyTrivia.sourceCurated}</span>
              {lang === 'ar' && currentQuestion.question_ar === null && <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-800 dark:text-amber-200">{t.dailyTrivia.englishQuestion}</span>}
            </div>
            <h2 id="trivia-question-title" dir={lang === 'ar' && currentQuestion.question_ar ? 'rtl' : 'ltr'} className={`mt-4 text-xl font-extrabold leading-relaxed text-[var(--text-primary)] sm:text-2xl ${lang === 'ar' && currentQuestion.question_ar ? 'text-start' : 'text-start'}`}>
              {lang === 'ar' && currentQuestion.question_ar ? currentQuestion.question_ar : currentQuestion.question_en}
            </h2>
            <p className="mt-2 text-[10px] text-[var(--text-tertiary)]">{t.dailyTrivia.answerPrompt} · 1–4</p>
          </div>

          <div className="space-y-2.5 p-4 sm:p-5">
            {(lang === 'ar' && currentQuestion.options_ar ? currentQuestion.options_ar : currentQuestion.options_en).map((option, index) => {
              const isCorrect = feedback ? index === feedback.correctIndex : false;
              const isWrongSelection = feedback ? index === feedback.selectedIndex && !feedback.correct : false;
              const optionClass = feedback
                ? isCorrect
                  ? 'border-amber-400/45 bg-amber-400/10 text-[var(--text-primary)]'
                  : isWrongSelection
                    ? 'border-rose-500/40 bg-rose-500/10 text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)]/50 text-[var(--text-secondary)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)]/55 text-[var(--text-primary)] hover:border-violet-500/50 hover:bg-[var(--accent-soft)]';
              return (
                <button key={`${index}-${option}`} type="button" disabled={Boolean(feedback) || submitting} onClick={() => void submitAnswer(index)} dir={lang === 'ar' && currentQuestion.options_ar ? 'rtl' : 'ltr'} className={`flex min-h-12 w-full min-w-0 items-center gap-3 rounded-xl border p-3.5 text-start text-sm font-semibold transition disabled:cursor-default sm:p-4 ${optionClass}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border font-mono-tabular text-xs font-extrabold ${isCorrect ? 'border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-200' : isWrongSelection ? 'border-rose-400/40 bg-rose-500/10 text-rose-700 dark:text-rose-200' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-tertiary)]'}`}>{index + 1}</span>
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                  {feedback && isCorrect && <Check className="h-4 w-4 shrink-0 text-amber-500" />}
                  {submitting && !feedback && <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-400/30 border-t-violet-500" />}
                </button>
              );
            })}

            {feedback && (
              <div role="status" aria-live="polite" className={`mt-4 rounded-xl border p-4 ${feedback.correct ? 'border-amber-400/35 bg-amber-400/[0.07]' : 'border-rose-500/25 bg-rose-500/[0.06]'}`}>
                <p className={`text-sm font-extrabold ${feedback.correct ? 'text-amber-800 dark:text-amber-200' : 'text-rose-700 dark:text-rose-200'}`}>{feedback.correct ? t.dailyTrivia.correct : t.dailyTrivia.incorrect}</p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{t.dailyTrivia.explanation}</p>
                <p dir={lang === 'ar' && feedback.explanation_ar ? 'rtl' : 'ltr'} className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">{lang === 'ar' && feedback.explanation_ar ? feedback.explanation_ar : feedback.explanation_en}</p>
                {answers.length < 5 && <button type="button" onClick={goToNextQuestion} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">{t.dailyTrivia.nextQuestion}<ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" /></button>}
              </div>
            )}
            {errorMessage && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">{errorMessage}</p>}
          </div>
        </section>
      )}

      {finished && (
        <section className="relative overflow-hidden rounded-2xl border border-violet-500/25 bg-[var(--surface-container)] p-5 shadow-[0_20px_70px_-48px_rgba(124,58,237,0.7)] sm:p-7" aria-labelledby="trivia-result-title">
          <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-24 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
          <div className="relative">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/35 bg-amber-400/10 text-amber-500"><Trophy className="h-7 w-7" /></div>
            <h2 id="trivia-result-title" className="mt-4 text-center text-2xl font-extrabold text-[var(--text-primary)]">{t.dailyTrivia.completeTitle}</h2>
            <p className="mt-2 text-center text-lg font-bold text-[var(--accent)]">{correctCount === 5 ? t.dailyTrivia.perfectResult : won ? t.dailyTrivia.passResult : t.dailyTrivia.lossResult}</p>
            <div className="mx-auto mt-5 grid max-w-lg grid-cols-2 gap-2">
              <ResultStat label={t.dailyTrivia.score} value={`${number(correctCount)} / 5`} />
              <ResultStat label={t.dailyTrivia.xpEarned} value={`+${number(runState.xpEarned ?? 0)}`} accent />
              <ResultStat label={t.dailyTrivia.currentStreak} value={number(runState.streakAfter ?? currentStreak)} />
              <ResultStat label={t.dailyTrivia.totalXp} value={number(runState.totalXpAfter ?? totalXp)} />
            </div>
            {won && (runState.streakAfter ?? currentStreak) >= 3 && <p className="mt-3 text-center text-[10px] font-semibold text-amber-700 dark:text-amber-300">{t.dailyTrivia.streakBonus}</p>}
            {cloudSaveFailed && user && <div role="status" className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-center text-[11px] text-amber-800 dark:text-amber-200">{t.dailyTrivia.resultSaveFailed}<button type="button" onClick={() => setRetrySync((value) => value + 1)} className="ms-2 font-bold underline">{t.dailyTrivia.retrySync}</button></div>}
            {!user && <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-center text-[11px] text-[var(--text-secondary)]"><span>{t.dailyTrivia.signInSave}</span><button type="button" onClick={() => openAuthModal('default')} className="rounded-lg border border-violet-500/30 px-3 py-2 font-bold text-[var(--accent)]">{t.dailyTrivia.claimResult}</button></div>}
            <div className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]/60 p-3">
              <p className="mb-2 text-center text-[10px] font-bold text-[var(--text-secondary)]">{t.dailyTrivia.shareHeading}</p>
              <pre dir="auto" className="whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-canvas)] p-3 font-sans text-xs leading-relaxed text-[var(--text-primary)]">{shareText}</pre>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button type="button" onClick={() => void copyResult()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--on-accent)]"><Copy className="h-3.5 w-3.5" />{t.dailyTrivia.copyResult}</button>
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyTrivia.whatsapp}</a>
                <button type="button" onClick={() => void copyForDiscord()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyTrivia.discord}</button>
                <a href={xUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 py-2.5 text-[10px] font-bold text-[var(--text-primary)]">{t.dailyTrivia.shareX}</a>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="mt-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-bold text-[var(--text-primary)]">{t.dailyTrivia.crossChallengeTitle}</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">{t.dailyTrivia.crossChallengeDescription}</p></div>
          <Link to="/daily-guess" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-violet-500/25 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-bold text-[var(--accent)]"><Gamepad2 className="h-4 w-4" />{t.dailyTrivia.playGuess}</Link>
        </div>
      </section>

      <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[10px] text-[var(--text-tertiary)]"><Clock3 className="h-3 w-3" />{t.dailyTrivia.nextResetUtc}</p>
    </main>
  );
};

const StatCard: React.FC<{ icon: React.ReactNode; label: string; value: string; accent?: boolean; ltr?: boolean }> = ({ icon, label, value, accent = false, ltr = false }) => (
  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:p-4">
    <p className="flex items-center gap-2 text-[10px] font-semibold text-[var(--text-tertiary)] sm:text-xs">{icon}{label}</p>
    <p dir={ltr ? 'ltr' : undefined} className={`mt-1.5 font-mono-tabular text-xl font-extrabold ${accent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>{value}</p>
  </div>
);

const ResultStat: React.FC<{ label: string; value: string; accent?: boolean }> = ({ label, value, accent = false }) => (
  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3 text-center">
    <p className="text-[10px] font-semibold text-[var(--text-tertiary)]">{label}</p>
    <p className={`mt-1 font-mono-tabular text-lg font-extrabold ${accent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>{value}</p>
  </div>
);