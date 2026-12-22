import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Check, Copy, Flame, Gamepad2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { getUtcDaySeed } from './arcadeSeed';
import { getDailyArcadeShareText, hasCompletedDailyArcade, loadDailyArcadeStats, recordDailyArcadeResult, recordEndlessArcadeScore } from './dailyArcadeStorage';
import { loadArcadeMutedPreference, saveArcadeMutedPreference, unlockArcadeAudio } from './arcadeSound';
import { DAILY_ARCADE_GAMES } from './registry';
import type { DailyArcadeDefinition, DailyArcadeMode } from './dailyArcadeTypes';

interface Props {
  slug: string;
  onScoreUpdate?: (score: number, state: 'playing' | 'gameover') => void;
}

export function getDailyArcadeDefinition(slug: string): DailyArcadeDefinition | undefined {
  return DAILY_ARCADE_GAMES.find((game) => game.slug === slug);
}

export const DailyArcadeGame: React.FC<Props> = ({ slug, onScoreUpdate }) => {
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const definition = useMemo(() => getDailyArcadeDefinition(slug), [slug]);
  const [date, setDate] = useState(getUtcDaySeed());
  const [mode, setMode] = useState<DailyArcadeMode>('daily');
  const [restartToken, setRestartToken] = useState(0);
  const [muted, setMuted] = useState(loadArcadeMutedPreference);
  const [paused, setPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [sharePattern, setSharePattern] = useState('');
  const [stats, setStats] = useState(() => loadDailyArcadeStats(slug));
  const [dailyCompleted, setDailyCompleted] = useState(() => hasCompletedDailyArcade(slug, date));
  const title = definition ? (lang === 'ar' ? definition.titleAr : definition.titleEn) : slug;

  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDate = getUtcDaySeed();
      if (currentDate !== date) setDate(currentDate);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [date]);

  useEffect(() => {
    setStats(loadDailyArcadeStats(slug));
    setDailyCompleted(hasCompletedDailyArcade(slug, date));
    setScore(0);
    setSharePattern('');
  }, [date, slug]);

  const handleScore = useCallback((nextScore: number) => {
    const safeScore = Math.max(0, Math.floor(nextScore));
    setScore(safeScore);
    onScoreUpdate?.(safeScore, 'playing');
  }, [onScoreUpdate]);

  const handleComplete = useCallback((finalScore: number, won: boolean) => {
    const safeScore = Math.max(0, Math.floor(finalScore));
    setScore(safeScore);
    if (mode === 'daily') {
      setStats(recordDailyArcadeResult(slug, date, safeScore, won));
      setDailyCompleted(true);
    } else {
      setStats(recordEndlessArcadeScore(slug, safeScore));
    }
    onScoreUpdate?.(safeScore, 'gameover');
  }, [date, mode, onScoreUpdate, slug]);

  const restart = () => {
    setScore(0);
    setSharePattern('');
    setPaused(false);
    setRestartToken((value) => value + 1);
  };

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    saveArcadeMutedPreference(next);
    if (!next) unlockArcadeAudio();
  };

  const share = async () => {
    const text = getDailyArcadeShareText(slug, score, stats.dailyResults[date]?.won ?? false, lang, date, mode, sharePattern);
    try {
      await navigator.clipboard.writeText(text);
      showToast(lang === 'ar' ? 'تم نسخ نتيجة اللعبة!' : 'Game result copied!', 'success');
    } catch {
      showToast(lang === 'ar' ? 'تعذر نسخ النتيجة.' : 'Could not copy the result.', 'error');
    }
  };

  if (!definition) return null;
  const GameComponent = definition.Component;
  const completed = mode === 'daily' && dailyCompleted;

  return (
    <section className="space-y-4 rounded-2xl border border-violet-500/25 bg-[var(--surface-container)] p-3 shadow-xl sm:p-5" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src={definition.cover} alt="" className="h-12 w-16 shrink-0 rounded-lg border border-violet-500/20 object-cover" />
          <div className="min-w-0"><h2 className="truncate font-display font-extrabold text-[var(--text-primary)]">{title}</h2><p className="text-xs text-[var(--text-secondary)]">{lang === 'ar' ? definition.genreAr : definition.genreEn}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3"><Award className="h-3.5 w-3.5 text-amber-500" />{new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US').format(score)}</span>
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3"><Flame className="h-3.5 w-3.5 text-amber-500" />{new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US').format(stats.currentStreak)}</span>
          {completed && <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 text-[var(--accent)]"><Check className="h-4 w-4" />{lang === 'ar' ? 'أُنجز تحدي اليوم' : 'Daily complete'}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label={lang === 'ar' ? 'نمط اللعب' : 'Game mode'}>
        <button type="button" aria-pressed={mode === 'daily'} onClick={() => { setMode('daily'); restart(); }} className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${mode === 'daily' ? 'border-violet-500 bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{lang === 'ar' ? 'تحدي اليوم' : 'Daily Challenge'} · {date}</button>
        <button type="button" aria-pressed={mode === 'endless'} onClick={() => { setMode('endless'); restart(); }} className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${mode === 'endless' ? 'border-violet-500 bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{lang === 'ar' ? 'اللعب الحر' : 'Endless Arcade'}</button>
        <span className="ms-auto inline-flex items-center gap-1 text-[10px] text-[var(--text-tertiary)]"><Gamepad2 className="h-3.5 w-3.5" />{lang === 'ar' ? `أفضل نتيجة ${stats.bestScore}` : `Best ${stats.bestScore}`}</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-violet-500/20 bg-slate-950/95">
        <GameComponent key={`${slug}:${mode}:${date}:${restartToken}`} mode={mode} seed={mode === 'daily' ? `${slug}:${date}` : `${slug}:endless:${restartToken}`} lang={lang} muted={muted} paused={paused} onScore={handleScore} onComplete={handleComplete} onSharePattern={setSharePattern} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setPaused((value) => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-bold"><span className="sr-only">{paused ? (lang === 'ar' ? 'استئناف' : 'Resume') : (lang === 'ar' ? 'إيقاف مؤقت' : 'Pause')}</span>{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}{paused ? (lang === 'ar' ? 'استئناف' : 'Resume') : (lang === 'ar' ? 'إيقاف' : 'Pause')}</button>
        <button type="button" onClick={restart} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-bold"><RotateCcw className="h-4 w-4" />{lang === 'ar' ? 'إعادة' : 'Restart'}</button>
        <button type="button" onClick={toggleMuted} aria-pressed={muted} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-bold">{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}{muted ? (lang === 'ar' ? 'تشغيل الصوت' : 'Unmute') : (lang === 'ar' ? 'كتم الصوت' : 'Mute')}</button>
        <button type="button" onClick={() => void share()} className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-extrabold text-[var(--on-accent)]"><Copy className="h-4 w-4" />{lang === 'ar' ? 'مشاركة النتيجة' : 'Share Score'}</button>
      </div>
    </section>
  );
};