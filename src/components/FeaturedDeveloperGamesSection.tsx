import React, { useEffect, useState } from 'react';
import { ArrowUpLeft, ArrowUpRight, Gamepad2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { listActiveFeaturedDeveloperGames } from '../services/featuredDeveloperGamesService';
import { PromoteGameForm } from './PromoteGameForm';
import { getActiveFeaturedGames, type FeaturedDeveloperGameSlot } from '../utils/featuredDeveloperGames';
import { shouldEnableFeaturedSlotTracking } from '../utils/featuredSlotAnalytics';
import { useFeaturedSlotAnalytics } from '../hooks/useFeaturedSlotAnalytics';

const FeaturedGameCard: React.FC<{
  game: FeaturedDeveloperGameSlot;
  lang: 'ar' | 'en';
  trackingEnabled: boolean;
  labels: { editorial: string; sponsored: string; featured: string };
}> = ({ game, lang, trackingEnabled, labels }) => {
  const [coverLoaded, setCoverLoaded] = useState(Boolean(game.cover_image_url));
  const { impressionRef, trackClick } = useFeaturedSlotAnalytics(game, lang, trackingEnabled);
  const title = game.title;
  const linkLabel = lang === 'ar' ? `فتح صفحة ${title}` : `Open ${title}`;
  const badgeLabel = game.badge_type === 'sponsored' ? labels.sponsored
    : game.badge_type === 'featured' ? labels.featured : labels.editorial;

  useEffect(() => {
    setCoverLoaded(Boolean(game.cover_image_url));
  }, [game.cover_image_url]);

  return (
    <Link ref={impressionRef} onClick={trackClick} to={game.published_route} aria-label={linkLabel} className="group min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition duration-200 hover:-translate-y-1 hover:border-violet-400/40 hover:shadow-xl">
      <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-violet-950/70 via-slate-950 to-slate-900">
        {coverLoaded && <img src={game.cover_image_url} alt="" loading="lazy" decoding="async" onError={() => setCoverLoaded(false)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
        {!coverLoaded && <div className="flex h-full items-center justify-center text-violet-300/70"><Gamepad2 className="h-9 w-9" /></div>}
        <span className="absolute start-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-full border border-violet-300/20 bg-slate-950/80 px-2.5 py-1 text-[10px] font-bold text-violet-100 backdrop-blur">{badgeLabel}</span>
      </div>
      <div className="min-w-0 p-3">
        <h3 dir="auto" className="line-clamp-1 font-display text-sm font-extrabold text-[var(--text-primary)]">{title}</h3>
        <p dir="auto" className="mt-1 line-clamp-2 min-h-8 text-xs leading-4 text-[var(--text-secondary)]">{game.description}</p>
        <div className="mt-3 flex min-w-0 items-center justify-between gap-2 text-[10px]">
          <bdi dir="auto" className="min-w-0 truncate font-semibold text-[var(--text-secondary)]">{game.developer_name}</bdi>
          <span className="shrink-0 rounded-full border border-violet-400/15 bg-violet-500/10 px-2 py-1 font-bold text-violet-200">{game.genre || game.platform}</span>
        </div>
      </div>
    </Link>
  );
};

export const FeaturedDeveloperGamesSection: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const [games, setGames] = useState<FeaturedDeveloperGameSlot[]>([]);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [adminCheck, setAdminCheck] = useState<{ userId: string; isAdmin: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    if (authLoading) {
      setAdminCheck(null);
      return () => { active = false; };
    }
    if (!user) {
      setAdminCheck({ userId: '', isAdmin: false });
      return () => { active = false; };
    }

    setAdminCheck(null);
    void import('../services/dataProvider')
      .then(({ dataProvider }) => dataProvider.isAdmin())
      .then((isAdmin) => { if (active) setAdminCheck({ userId: user.id, isAdmin }); })
      .catch(() => { if (active) setAdminCheck({ userId: user.id, isAdmin: true }); });
    return () => { active = false; };
  }, [authLoading, user?.id]);

  const trackingEnabled = shouldEnableFeaturedSlotTracking({ authLoading, userId: user?.id ?? null, adminCheck });

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const refresh = () => {
      const version = ++requestVersion;
      void listActiveFeaturedDeveloperGames()
        .then((slots) => {
          if (active && version === requestVersion) setGames(getActiveFeaturedGames(slots).slice(0, 5));
        })
        .catch(() => { if (active && version === requestVersion) setGames([]); });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  const copy = t.home.featuredDeveloperGames;
  const mixedSpotlight = games.some((game) => game.badge_type === 'sponsored' || game.badge_type === 'featured');
  return (
    <>
    <section aria-labelledby="featured-developer-games-title" className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-950 via-[#100d20] to-slate-950 p-4 shadow-xl sm:p-5">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-[10px] font-bold text-violet-200"><Sparkles className="h-3.5 w-3.5" />{mixedSpotlight ? copy.mixedBadge : copy.badge}</span>
          <h2 id="featured-developer-games-title" className="mt-2 font-display text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">{copy.title}</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-secondary)]">{copy.subtitle}</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <Link to="/developer-games" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:underline">
            {copy.explore}{lang === 'ar' ? <ArrowUpLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
          </Link>
          <button type="button" onClick={() => setPromoteOpen(true)} className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-violet-400/20 bg-violet-500/[0.06] px-3 text-xs font-bold text-violet-200 transition hover:border-violet-400/40 hover:bg-violet-500/10">{copy.promote}</button>
        </div>
      </div>
      {games.length > 0 ? (
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {games.map((game) => <FeaturedGameCard key={game.slot_number} game={game} lang={lang} trackingEnabled={trackingEnabled} labels={{ editorial: copy.editorialBadge, sponsored: copy.sponsoredBadge, featured: copy.featuredCardBadge }} />)}
        </div>
      ) : (
        <Link to="/submit-game" className="block rounded-xl border border-dashed border-violet-400/25 bg-white/[0.02] px-4 py-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-violet-400/50 hover:text-[var(--text-primary)]">
          {copy.empty} <span className="font-bold text-[var(--accent)]">{copy.submit}</span>
        </Link>
      )}
    </section>
    {promoteOpen && <PromoteGameForm onClose={() => setPromoteOpen(false)} />}
    </>
  );
};