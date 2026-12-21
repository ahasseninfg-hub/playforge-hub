import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Brain, Flame, Gamepad2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchDailyGuessPuzzle, getMyDailyProfile, getUtcDateString, type DailyProfileSnapshot } from '../services/dailyGuessService';
import { loadDailyGuessState, loadGuestDailyStats } from '../utils/dailyGuessStorage';
import { loadDailyTriviaState, loadGuestDailyTriviaStats } from '../utils/dailyTriviaStorage';
import { dailyChallengeCardHeaderClass, dailyChallengeTitleClass } from '../utils/mobileLayout';

export const DailyChallengesHomeCard: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [profile, setProfile] = useState<DailyProfileSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [guessFinished, setGuessFinished] = useState(() => loadDailyGuessState(getUtcDateString())?.finished ?? false);
  const [triviaFinished, setTriviaFinished] = useState(() => loadDailyTriviaState(getUtcDateString())?.finished ?? false);
  const [triviaStats, setTriviaStats] = useState(() => loadGuestDailyTriviaStats());
  const guessStats = loadGuestDailyStats();

  useEffect(() => {
    let active = true;
    const today = getUtcDateString();
    setGuessFinished(loadDailyGuessState(today)?.finished ?? false);
    setTriviaFinished(loadDailyTriviaState(today)?.finished ?? false);
    setTriviaStats(loadGuestDailyTriviaStats());
    Promise.allSettled([
      fetchDailyGuessPuzzle(),
      user ? getMyDailyProfile() : Promise.resolve(null),
    ]).then(([puzzleResult, profileResult]) => {
      if (!active) return;
      if (puzzleResult.status === 'fulfilled') setPuzzleNumber(puzzleResult.value.puzzleNumber);
      if (profileResult.status === 'fulfilled') setProfile(profileResult.value);
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  const guessCompletedToday = guessFinished || Boolean(profile?.todayCompleted);
  const triviaCompletedToday = triviaFinished || Boolean(profile?.todayTriviaCompleted);
  const guessStreak = profile?.guessCurrentStreak ?? guessStats.currentStreak;
  const triviaStreak = profile?.triviaCurrentStreak ?? triviaStats.currentStreak;
  const number = (value: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', { useGrouping: false }).format(value);

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-lg)] border border-violet-500/25 bg-[var(--surface-container)] p-5 shadow-[0_20px_70px_-48px_rgba(124,58,237,0.7)] sm:p-6" aria-labelledby="daily-challenges-home-title">
      <div aria-hidden="true" className="pointer-events-none absolute -end-16 -top-20 h-52 w-52 rounded-full bg-violet-500/10 blur-3xl" />
      <div className="relative">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-violet-800 dark:text-violet-200">
              <Sparkles className="h-3.5 w-3.5" />{t.dailyGuess.puzzle} {puzzleNumber === null ? '—' : `#${number(puzzleNumber)}`}
            </div>
            <h2 id="daily-challenges-home-title" className="mt-3 font-display text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">{t.dailyTrivia.hubTitle}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.dailyTrivia.hubSubtitle}</p>
          </div>
          {!user && <button type="button" onClick={() => openAuthModal('default')} className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--accent)] hover:underline">{t.dailyGuess.signInPrompt}</button>}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]/65 p-4">
            <div className={dailyChallengeCardHeaderClass}>
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Gamepad2 className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h3 className={dailyChallengeTitleClass}>{t.dailyGuess.homeTitle}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{t.dailyGuess.homeSubtitle}</p>
                </div>
              </div>
              <span className={`max-w-full rounded-full border px-2.5 py-1.5 text-[10px] font-bold leading-relaxed ${guessCompletedToday ? 'border-violet-500/30 bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-tertiary)]'}`}>
                {loading ? '—' : guessCompletedToday ? t.dailyGuess.homeSolved : t.dailyGuess.homeWaiting}
              </span>
            </div>
            <div className="mt-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"><Flame className="h-3.5 w-3.5 text-amber-500" />{number(guessStreak)} {t.dailyGuess.currentStreak.toLowerCase()}</span>
              <Link to="/daily-guess" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] sm:w-auto">
                {guessCompletedToday ? t.dailyGuess.completedToday : t.dailyGuess.playToday}<ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </article>

          <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)]/65 p-4">
            <div className={dailyChallengeCardHeaderClass}>
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Brain className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h3 className={dailyChallengeTitleClass}>{t.dailyTrivia.homeTitle}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{t.dailyTrivia.homeSubtitle}</p>
                </div>
              </div>
              <span className={`max-w-full rounded-full border px-2.5 py-1.5 text-[10px] font-bold leading-relaxed ${triviaCompletedToday ? 'border-violet-500/30 bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-tertiary)]'}`}>
                {loading ? '—' : triviaCompletedToday ? t.dailyTrivia.homeSolved : t.dailyTrivia.homeWaiting}
              </span>
            </div>
            <div className="mt-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"><Flame className="h-3.5 w-3.5 text-amber-500" />{number(triviaStreak)} {t.dailyTrivia.currentStreak.toLowerCase()}</span>
              <Link to="/daily-trivia" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)] sm:w-auto">
                {triviaCompletedToday ? t.dailyTrivia.completedToday : t.dailyTrivia.playToday}<ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};