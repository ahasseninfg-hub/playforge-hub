import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Flame, Gamepad2, Sparkles, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchDailyGuessPuzzle, getMyDailyProfile, getUtcDateString, type DailyProfileSnapshot } from '../services/dailyGuessService';
import { loadDailyGuessState, loadGuestDailyStats } from '../utils/dailyGuessStorage';

export const DailyGuessHomeCard: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const [puzzleNumber, setPuzzleNumber] = useState<number | null>(null);
  const [profile, setProfile] = useState<DailyProfileSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [localFinished, setLocalFinished] = useState(() => loadDailyGuessState(getUtcDateString())?.finished ?? false);
  const guestStats = loadGuestDailyStats();

  useEffect(() => {
    let active = true;
    const today = getUtcDateString();
    setLocalFinished(loadDailyGuessState(today)?.finished ?? false);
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

  const finished = localFinished || Boolean(profile?.todayCompleted);
  const currentStreak = profile?.guessCurrentStreak ?? guestStats.currentStreak;
  const number = (value: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', { useGrouping: false }).format(value);

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-lg)] border border-violet-500/25 bg-[var(--surface-container)] p-5 shadow-[0_20px_70px_-48px_rgba(124,58,237,0.7)] sm:p-6" aria-labelledby="daily-guess-home-title">
      <div aria-hidden="true" className="pointer-events-none absolute -end-16 -top-20 h-52 w-52 rounded-full bg-violet-500/10 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-violet-800 dark:text-violet-200">
            <Sparkles className="h-3.5 w-3.5" />{t.dailyGuess.puzzle} {puzzleNumber === null ? '—' : `#${number(puzzleNumber)}`}
          </div>
          <h2 id="daily-guess-home-title" className="mt-3 font-display text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">{t.dailyGuess.homeTitle}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.dailyGuess.homeSubtitle}</p>
          <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]" aria-live="polite">
            {loading ? t.dailyGuess.loading : finished ? t.dailyGuess.homeSolved : t.dailyGuess.homeWaiting}
          </p>
          {!user && <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">{t.dailyGuess.signInPrompt}</p>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]">
            <Flame className="h-4 w-4 text-amber-500" />{number(currentStreak)} {t.dailyGuess.currentStreak.toLowerCase()}
          </div>
          <Link to="/daily-guess" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
            <Gamepad2 className="h-4 w-4" />{finished ? t.dailyGuess.completedToday : t.dailyGuess.playToday}<ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          {!user && (
            <button type="button" onClick={() => openAuthModal('default')} aria-label={t.dailyGuess.signInSave} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--accent)] transition hover:border-violet-500/50">
              <Zap className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};