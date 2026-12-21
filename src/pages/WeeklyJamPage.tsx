import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, Gamepad2, Heart, Medal, Repeat2, Sparkles, Trophy, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import { fetchWeeklyJamSpotlight, type WeeklyJamSpotlight } from '../services/weeklyJamService';
import { formatJamCountdown } from '../utils/weeklyJam';

const PODIUM_STYLES = [
  'border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-200',
  'border-slate-400/40 bg-slate-400/10 text-slate-700 dark:text-slate-200',
  'border-orange-700/35 bg-orange-700/10 text-orange-800 dark:text-orange-200',
];

export const WeeklyJamPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const jamSlug = searchParams.get('jam');
  const [data, setData] = useState<WeeklyJamSpotlight | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [likingId, setLikingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setData(await fetchWeeklyJamSpotlight(jamSlug));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [jamSlug]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const jam = data?.jam ?? null;
  const isArabic = lang === 'ar';
  const sortedEntries = useMemo(() => data?.entries ?? [], [data]);
  const ended = jam ? Date.parse(jam.ends_at) <= now || jam.status === 'completed' : false;
  const countdownTarget = jam && (jam.status === 'upcoming' || Date.parse(jam.starts_at) > now) ? jam.starts_at : jam?.ends_at;
  const canJoinJam = Boolean(jam?.status === 'active' && Date.parse(jam.starts_at) <= now && !ended);

  const toggleLike = async (gameId: string) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (likingId) return;
    setLikingId(gameId);
    try {
      const result = await dataProvider.toggleGameLike(user.id, gameId);
      setLikedIds((current) => result.liked
        ? [...new Set([...current, gameId])]
        : current.filter((id) => id !== gameId));
      await refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update like.', 'error');
    } finally {
      setLikingId(null);
    }
  };

  const renderEntry = (entry: NonNullable<WeeklyJamSpotlight['entries'][number]>, index: number, podium = false) => (
    <article key={entry.slug} className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition hover:border-violet-500/45">
      <Link to={`/play/${encodeURIComponent(entry.slug)}`} className="group relative block aspect-[16/9] overflow-hidden bg-[var(--surface-container-high)]">
        {entry.cover_image && <img src={entry.cover_image} alt={entry.title} loading={index < 3 ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />}
        {podium && <span className={`absolute start-3 top-3 inline-flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-sm font-black ${PODIUM_STYLES[index] ?? PODIUM_STYLES[2]}`}>#{index + 1}</span>}
        {entry.player_mode === 'local_2p' && (
          <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-full border border-violet-300/25 bg-slate-950/85 px-2.5 py-1 text-[10px] font-bold text-violet-100 backdrop-blur-sm">
            <Users className="h-3 w-3" />{t.playPage.localTwoPlayer}
          </span>
        )}
      </Link>
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-display text-base font-bold text-[var(--text-primary)]">{entry.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]"><Users className="h-3.5 w-3.5" />{entry.creator_name}</p>
          </div>
          <span className="shrink-0 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 font-mono-tabular text-xs font-extrabold text-[var(--accent)]">{entry.jam_score} pts</span>
        </div>
        {entry.player_mode === 'local_2p' && <p className="text-[10px] font-semibold text-violet-700 dark:text-violet-300">{t.playPage.localControls}</p>}
        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">{entry.description}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-tertiary)]">
          <span>{entry.real_likes} {t.weeklyJam.likes} · {entry.distinct_players} {t.weeklyJam.players} · {entry.valid_remixes} {t.weeklyJam.remixes}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={likingId === entry.id} aria-pressed={likedIds.includes(entry.id)} onClick={() => void toggleLike(entry.id)} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold transition ${likedIds.includes(entry.id) ? 'border-violet-500/40 bg-[var(--accent-soft)] text-violet-700 dark:text-violet-200' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-violet-500/40'}`}>
              <Heart className={`h-3.5 w-3.5 ${likedIds.includes(entry.id) ? 'fill-current' : ''}`} />{likedIds.includes(entry.id) ? t.weeklyJam.liked : t.weeklyJam.like}
            </button>
            <Link to={`/studio?remix=${encodeURIComponent(entry.slug)}`} className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 px-2.5 py-1.5 font-semibold text-violet-700 hover:border-violet-500/50 dark:text-violet-200"><Repeat2 className="h-3.5 w-3.5" />{t.weeklyJam.remix}</Link>
          </div>
        </div>
      </div>
    </article>
  );

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="relative overflow-hidden rounded-[var(--radius-lg)] border border-violet-500/25 bg-[var(--surface-container)] p-6 sm:p-9">
        <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-32 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="relative grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-[var(--accent-soft)] px-3 py-1 text-xs font-bold text-violet-800 dark:text-violet-200"><Sparkles className="h-3.5 w-3.5" />{t.weeklyJam.title}</span>
            <h1 className="mt-4 font-display text-3xl font-black text-[var(--text-primary)] sm:text-4xl">{jam ? (isArabic ? jam.title_ar : jam.title_en) : t.weeklyJam.title}</h1>
            <p className="mt-2 max-w-3xl text-sm text-[var(--text-secondary)]">{t.weeklyJam.subtitle}</p>
            {jam && <p className="mt-5 text-lg font-bold text-[var(--accent)]">{isArabic ? jam.theme_ar : jam.theme_en}</p>}
            {jam && <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{isArabic ? jam.rules_ar : jam.rules_en}</p>}
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-4 sm:min-w-72">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]"><CalendarClock className="h-4 w-4 text-[var(--accent)]" />{jam?.status === 'upcoming' ? t.weeklyJam.beginsIn : ended ? t.weeklyJam.ended : t.weeklyJam.countdown}</div>
            {!ended && countdownTarget && <time className="font-display text-xl font-extrabold tabular-nums text-[var(--text-primary)]">{formatJamCountdown(countdownTarget, lang, now)}</time>}
            <div className="border-t border-[var(--border-hairline)] pt-3">
              <p className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]"><Medal className="h-4 w-4 text-amber-500" />{t.weeklyJam.prize}</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{t.weeklyJam.prizeText}</p>
            </div>
            {canJoinJam && jam && <Link to={`/studio?jam=${encodeURIComponent(jam.slug)}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"><Gamepad2 className="h-4 w-4" />{t.weeklyJam.join}</Link>}
          </div>
        </div>
      </header>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="aspect-[16/9] animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-violet-500/[0.05]" />)}</div>
      ) : failed ? (
        <section className="rounded-2xl border border-violet-500/20 bg-[var(--surface-container)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-secondary)]">{t.weeklyJam.loadFailed}</p>
          <button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--on-accent)]">{isArabic ? 'إعادة المحاولة' : 'Try again'}</button>
        </section>
      ) : !jam ? (
        <section className="rounded-2xl border border-dashed border-violet-500/25 bg-[var(--surface-container)] p-10 text-center text-sm text-[var(--text-secondary)]">{t.weeklyJam.noJam}</section>
      ) : (
        <>
          <section className="space-y-4" aria-labelledby="jam-podium-title">
            <div className="flex items-center gap-2"><Trophy className="h-5 w-5 text-[var(--accent)]" /><h2 id="jam-podium-title" className="font-display text-xl font-extrabold text-[var(--text-primary)]">{t.weeklyJam.podium}</h2></div>
            {data?.top_three.length ? <div className="grid gap-4 md:grid-cols-3">{data.top_three.map((entry, index) => renderEntry(entry, index, true))}</div> : <div className="rounded-2xl border border-dashed border-violet-500/25 bg-violet-500/[0.04] p-8 text-center text-sm font-semibold text-[var(--text-secondary)]">{t.weeklyJam.noEntries}</div>}
          </section>

          <section className="space-y-4" aria-labelledby="jam-entries-title">
            <div className="flex items-center justify-between gap-3"><h2 id="jam-entries-title" className="font-display text-xl font-extrabold text-[var(--text-primary)]">{t.weeklyJam.entries}</h2><span className="rounded-full border border-[var(--border-hairline)] px-3 py-1 text-xs text-[var(--text-secondary)]">{sortedEntries.length}</span></div>
            {sortedEntries.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{sortedEntries.map((entry, index) => renderEntry(entry, index))}</div> : <p className="text-sm text-[var(--text-secondary)]">{t.weeklyJam.submitHint}</p>}
            <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 text-xs text-[var(--text-tertiary)]">{t.weeklyJam.score}: {t.weeklyJam.likes} × 3 + {t.weeklyJam.players} × 2 + {t.weeklyJam.remixes} × 2</p>
          </section>
        </>
      )}

      {data?.past_jams.length ? (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">{t.weeklyJam.archive}</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {data.past_jams.map((past) => (
              <article key={past.id} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
                <h3 className="font-bold text-[var(--text-primary)]">{isArabic ? past.title_ar : past.title_en}</h3>
                <p className="mt-1 text-xs text-[var(--text-tertiary)]">{new Date(past.ends_at).toLocaleDateString(isArabic ? 'ar' : 'en-US')}</p>
                <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">{t.weeklyJam.winners}: {past.winner_slugs.length ? past.winner_slugs.map((slug, index) => <React.Fragment key={slug}>{index > 0 ? ' · ' : ''}<Link className="text-[var(--accent)] hover:underline" to={`/play/${encodeURIComponent(slug)}`}>#{index + 1} {slug}</Link></React.Fragment>) : '—'}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
};