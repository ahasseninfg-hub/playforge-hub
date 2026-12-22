import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getUtcDaySeed } from '../games/daily-arcade/arcadeSeed';
import { DAILY_ARCADE_GAMES } from '../games/daily-arcade/registry';
import { hasWonDailyArcade, loadDailyArcadeStats } from '../games/daily-arcade/dailyArcadeStorage';

export const DailyArcadeShowcase: React.FC = () => {
  const { lang } = useLanguage();
  const [date, setDate] = useState(getUtcDaySeed());
  const [, refresh] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDate = getUtcDaySeed();
      if (currentDate !== date) setDate(currentDate);
      refresh((value) => value + 1);
    }, 30_000);
    const onStorage = () => refresh((value) => value + 1);
    const onLocalProgress = () => refresh((value) => value + 1);
    window.addEventListener('storage', onStorage);
    window.addEventListener('playforge:daily-arcade-update', onLocalProgress);
    return () => { window.clearInterval(timer); window.removeEventListener('storage', onStorage); window.removeEventListener('playforge:daily-arcade-update', onLocalProgress); };
  }, [date]);

  return (
    <section className="space-y-4" aria-labelledby="daily-arcade-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-[10px] font-bold text-[var(--accent)]"><Sparkles className="h-3.5 w-3.5" />{date} UTC</span>
          <h2 id="daily-arcade-title" className="mt-2 font-display text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">{lang === 'ar' ? 'الألعاب اليومية المميزة' : 'Daily Arcade Games'}</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{lang === 'ar' ? 'خمسة تحديات أصلية يومية — العب تحدي اليوم أو استمر بلا نهاية.' : 'Five original daily challenges — beat today’s seed or play endlessly.'}</p>
        </div>
        <Link to="/web-arcade" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--accent)]">{lang === 'ar' ? 'استكشف الأركيد' : 'Explore Arcade'}<ArrowUpRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {DAILY_ARCADE_GAMES.map((game) => {
          const completed = hasWonDailyArcade(game.slug, date);
          const stats = loadDailyArcadeStats(game.slug);
          return <Link key={game.slug} to={`/play/${game.slug}`} className="group min-w-0 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:-translate-y-1 hover:border-violet-500/45 hover:shadow-xl">
            <div className="relative aspect-[16/9] overflow-hidden bg-slate-950"><img src={game.cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />{completed && <span className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-violet-100"><Check className="h-3 w-3" />{lang === 'ar' ? 'مكتمل اليوم' : 'Today complete'}</span>}</div>
            <div className="p-3"><h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">{lang === 'ar' ? game.titleAr : game.titleEn}</h3><p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-4 text-[var(--text-secondary)]">{lang === 'ar' ? game.summaryAr : game.summaryEn}</p><div className="mt-2 flex min-h-5 flex-wrap items-center gap-1.5"><span className="text-[10px] font-bold text-[var(--accent)]">{lang === 'ar' ? game.genreAr : game.genreEn}</span>{stats.bestScore > 0 && <span className="rounded-full border border-[var(--border-hairline)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-secondary)]">PB {stats.bestScore.toLocaleString(lang === 'ar' ? 'ar' : 'en-US')}</span>}{stats.currentStreak > 0 && <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-300">🔥 {stats.currentStreak}</span>}</div></div>
          </Link>;
        })}
      </div>
    </section>
  );
};