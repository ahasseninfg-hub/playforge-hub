import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarClock, Gamepad2, Sparkles, Trophy, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchWeeklyJamSpotlight, type WeeklyJamSpotlight as SpotlightData } from '../services/weeklyJamService';
import { formatJamCountdown } from '../utils/weeklyJam';

const PODIUM_STYLES = [
  'border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-200',
  'border-slate-400/40 bg-slate-400/10 text-slate-700 dark:text-slate-200',
  'border-orange-700/35 bg-orange-700/10 text-orange-800 dark:text-orange-200',
];

export const WeeklyJamSpotlight: React.FC = () => {
  const { lang, t } = useLanguage();
  const [spotlight, setSpotlight] = useState<SpotlightData | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let active = true;
    fetchWeeklyJamSpotlight()
      .then((result) => { if (active) setSpotlight(result); })
      .catch(() => { if (active) setSpotlight(null); });
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const jam = spotlight?.jam;
  if (!jam) return null;

  const isArabic = lang === 'ar';
  const jamTitle = isArabic ? jam.title_ar : jam.title_en;
  const theme = isArabic ? jam.theme_ar : jam.theme_en;
  const ended = Date.parse(jam.ends_at) <= now || jam.status === 'completed';
  const startsLater = Date.parse(jam.starts_at) > now;
  const countdownTarget = jam.status === 'upcoming' || startsLater ? jam.starts_at : jam.ends_at;
  const entries = spotlight?.top_three ?? [];

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-lg)] border border-violet-500/25 bg-[var(--surface-container)] p-5 shadow-[0_20px_70px_-45px_rgba(124,58,237,0.65)] sm:p-7" aria-labelledby="weekly-jam-spotlight-title">
      <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-28 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
      <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-violet-800 dark:text-violet-200">
            <Sparkles className="h-3.5 w-3.5" />
            {t.weeklyJam.spotlight}
          </div>
          <h2 id="weekly-jam-spotlight-title" className="mt-3 font-display text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">
            {jamTitle}
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{theme}</p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
            <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
            <span>{ended ? t.weeklyJam.ended : jam.status === 'upcoming' ? t.weeklyJam.beginsIn : t.weeklyJam.countdown}</span>
            {!ended && <time className="font-mono-tabular text-[var(--accent)]">{formatJamCountdown(countdownTarget, lang, now)}</time>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {jam.status === 'active' && !startsLater && !ended && (
              <Link to={`/studio?jam=${encodeURIComponent(jam.slug)}`} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">
                <Gamepad2 className="h-4 w-4" />{t.weeklyJam.join}
              </Link>
            )}
            <Link to={`/weekly-jam?jam=${encodeURIComponent(jam.slug)}`} className="inline-flex items-center gap-2 rounded-xl border border-violet-500/30 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-bold text-violet-800 transition hover:border-violet-500/60 dark:text-violet-200">
              {t.weeklyJam.viewAll}<ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-3 lg:max-w-2xl">
          {entries.length ? entries.map((entry, index) => (
            <Link key={entry.slug} to={`/play/${encodeURIComponent(entry.slug)}`} className="group overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] transition hover:border-violet-500/50">
              <div className="relative aspect-[16/9] overflow-hidden bg-slate-950/10">
                {entry.cover_image && <img src={entry.cover_image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />}
                <span className={`absolute start-2 top-2 inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-xs font-extrabold ${PODIUM_STYLES[index] ?? PODIUM_STYLES[2]}`}>#{index + 1}</span>
              </div>
              <div className="p-3">
                <p className="truncate text-xs font-bold text-[var(--text-primary)]">{entry.title}</p>
                <p className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
                  <span className="inline-flex min-w-0 items-center gap-1 truncate"><Users className="h-3 w-3 shrink-0" />{entry.creator_name}</span>
                  <span className="shrink-0 font-mono-tabular font-bold text-[var(--accent)]">{entry.jam_score} pts</span>
                </p>
              </div>
            </Link>
          )) : (
            <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-violet-500/25 bg-violet-500/[0.04] px-4 text-center text-sm font-semibold text-[var(--text-secondary)] sm:col-span-3">
              {t.weeklyJam.noEntries}
            </div>
          )}
        </div>
      </div>
      <div className="relative mt-5 flex items-center gap-2 border-t border-[var(--border-hairline)] pt-4 text-[11px] text-[var(--text-tertiary)]">
        <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" />
        {t.weeklyJam.score}: {t.weeklyJam.likes} × 3 + {t.weeklyJam.players} × 2 + {t.weeklyJam.remixes} × 2
      </div>
    </section>
  );
};