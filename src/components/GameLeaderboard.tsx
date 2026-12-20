import React, { useEffect, useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchGameLeaderboard, type GameLeaderboard as GameLeaderboardData } from '../services/leaderboardService';

interface GameLeaderboardProps {
  gameSlug: string;
  userId?: string;
  refreshToken?: number;
}

const EMPTY_RESULT: GameLeaderboardData = { entries: [], playerScore: null, playerRank: null };

function formatRelativeDate(value: string, lang: 'ar' | 'en'): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : 'en', { numeric: 'auto' });
  const units: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.345, 'week'],
    [12, 'month'],
  ];
  let amount = seconds;
  for (const [divisor, unit] of units) {
    if (Math.abs(amount) < divisor) return formatter.format(amount, unit);
    amount = Math.round(amount / divisor);
  }
  return formatter.format(amount, 'year');
}

export const GameLeaderboard: React.FC<GameLeaderboardProps> = ({ gameSlug, userId, refreshToken = 0 }) => {
  const { lang, t } = useLanguage();
  const [result, setResult] = useState<GameLeaderboardData>(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    fetchGameLeaderboard(gameSlug, 10, userId)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameSlug, refreshToken, userId]);

  const numberFormat = new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US');
  const isCurrentUserInTop = Boolean(userId && result.entries.some((entry) => entry.user_id === userId));
  const outsideEntry = result.playerScore && !isCurrentUserInTop ? result.playerScore : null;

  const rankBadge = (rank: number) => {
    const colors = rank === 1
      ? 'border-amber-400/50 bg-amber-400/15 text-amber-700 dark:text-amber-300'
      : rank === 2
        ? 'border-slate-400/50 bg-slate-400/15 text-slate-700 dark:text-slate-200'
        : rank === 3
          ? 'border-amber-700/35 bg-amber-700/10 text-amber-800 dark:text-amber-300'
          : 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300';
    return (
      <span className={`inline-flex h-9 min-w-9 items-center justify-center rounded-xl border px-2 text-sm font-extrabold tabular-nums ${colors}`}>
        {rank <= 3 ? (
          <span className="inline-flex items-center gap-1">
            <Award className="h-4 w-4" aria-hidden="true" />
            {numberFormat.format(rank)}
          </span>
        ) : `#${numberFormat.format(rank)}`}
      </span>
    );
  };

  const renderEntry = (entry: GameLeaderboardData['entries'][number], rank: number, currentUser: boolean) => (
    <li
      key={entry.id}
      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
        currentUser
          ? 'border-violet-500/45 bg-violet-500/10 shadow-sm'
          : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)]'
      }`}
    >
      {rankBadge(rank)}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-[var(--text-primary)]">{entry.player_name}</p>
        <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">{formatRelativeDate(entry.updated_at, lang)}</p>
      </div>
      <span className="shrink-0 font-display text-sm font-extrabold tabular-nums text-violet-700 dark:text-violet-300">
        {numberFormat.format(entry.best_score)}
      </span>
    </li>
  );

  return (
    <section className="glass-surface rounded-2xl border border-[var(--border-hairline)] p-5 sm:p-6" aria-labelledby="game-leaderboard-title">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <Trophy className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="game-leaderboard-title" className="font-display text-lg font-extrabold text-[var(--text-primary)]">
            {t.playPage.leaderboardTitle}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">{t.playPage.leaderboardSubtitle}</p>
        </div>
      </div>

      {loading && result.entries.length === 0 ? (
        <div className="mt-5 space-y-2" aria-label={t.playPage.leaderboardLoading}>
          {[0, 1, 2].map((item) => <div key={item} className="h-[58px] animate-pulse rounded-xl bg-[var(--surface-container-high)]" />)}
        </div>
      ) : failed ? (
        <p className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-4 py-5 text-center text-sm text-[var(--text-secondary)]">
          {t.playPage.leaderboardUnavailable}
        </p>
      ) : result.entries.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-violet-500/30 bg-[var(--accent-soft)] px-4 py-6 text-center text-sm font-medium text-[var(--text-secondary)]">
          {t.playPage.leaderboardEmpty}
        </p>
      ) : (
        <ol className="mt-5 space-y-2">
          {result.entries.map((entry, index) => renderEntry(entry, index + 1, Boolean(userId && entry.user_id === userId)))}
        </ol>
      )}

      {outsideEntry && result.playerRank && (
        <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
          <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
            {t.playPage.yourRank.replace('{rank}', numberFormat.format(result.playerRank))}
          </p>
          <ol>{renderEntry(outsideEntry, result.playerRank, true)}</ol>
        </div>
      )}
    </section>
  );
};