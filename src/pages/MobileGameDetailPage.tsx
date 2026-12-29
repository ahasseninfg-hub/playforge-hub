import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Copy, ExternalLink, Gamepad2, Pencil, Share2, Smartphone, Star, Users, WifiOff } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { GameDetailsCard } from '../components/GameDetailsCard';
import { SavedGameButton } from '../components/SavedGameButton';
import { GameFavoriteButton } from '../components/GameFavoriteButton';
import { dataProvider } from '../services/dataProvider';
import { useSavedGames } from '../hooks/useSavedGames';
import { getMobileGameCatalog, isMobileGameOfficialLink } from '../services/mobileGameService';
import type { MobileGame } from '../types/mobileGame';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';
import {
  DeveloperGameAttribution,
  DeveloperGameCommentsSection,
  DeveloperGameLikeButton,
  useDeveloperPublishedGame,
} from '../components/DeveloperGameInteractions';
import { DeveloperRightsNotice } from '../components/DeveloperRightsNotice';

const genreName: Record<MobileGame['genre'], { ar: string; en: string }> = {
  action: { ar: 'أكشن', en: 'Action' }, battle_royale: { ar: 'باتل رويال', en: 'Battle Royale' },
  racing: { ar: 'سباقات', en: 'Racing' }, puzzle: { ar: 'ألغاز', en: 'Puzzle' },
  sports: { ar: 'رياضة', en: 'Sports' }, strategy: { ar: 'استراتيجية', en: 'Strategy' },
  rpg: { ar: 'RPG', en: 'RPG' }, arcade_io: { ar: 'أركيد و.io', en: 'Arcade & .io' },
};

function ActionLinks({ game, isArabic }: { game: MobileGame; isArabic: boolean }) {
  const entries = [
    ['googlePlay', game.officialLinks.googlePlay, 'Google Play'],
    ['appStore', game.officialLinks.appStore, 'App Store'],
    ['webPlay', game.officialLinks.webPlay, isArabic ? 'العب من الموقع الرسمي' : 'Play on official site'],
    ['officialSite', game.officialLinks.officialSite, isArabic ? 'الموقع الرسمي' : 'Official website'],
  ] as const;
  return <div className="grid gap-2 sm:grid-cols-2">{entries.filter((entry) => entry[1] && isMobileGameOfficialLink(entry[0], entry[1])).map(([key, url, label]) => <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-bold text-[var(--on-accent)] transition hover:bg-[var(--accent-hover)]">{label}<ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" /></a>)}</div>;
}

export const MobileGameDetailPage: React.FC = () => {
  const { slug = '' } = useParams();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const { user } = useAuth();
  const savedGames = useSavedGames();
  const isArabic = lang === 'ar';
  const developerGame = useDeveloperPublishedGame(slug ? `/mobile-games/${encodeURIComponent(slug)}` : '');
  const [games, setGames] = useState<MobileGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [canEditMobileGames, setCanEditMobileGames] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) { setCanEditMobileGames(false); return; }
    void dataProvider.getAdminAccess().then((access) => {
      if (active) setCanEditMobileGames(access.isOwner || access.scopes.manage_mobile_games);
    }).catch(() => { if (active) setCanEditMobileGames(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    getMobileGameCatalog().then((catalog) => { if (active) setGames(catalog); }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const game = games.find((item) => item.slug === slug);
  useEffect(() => { setImageFailed(false); }, [game?.coverUrl]);
  const related = useMemo(() => game ? games.filter((item) => item.slug !== game.slug && item.genre === game.genre).slice(0, 4) : [], [games, game]);
  useEffect(() => {
    if (!game) return;
    const title = `${game.title} — ${isArabic ? 'ألعاب الهاتف' : 'Mobile Games'} | PlayForge Hub`;
    const description = isArabic ? game.summary_ar : game.summary_en;
    const defaults = getDefaultSeoMetadata(lang, `/mobile-games/${game.slug}`);
    updatePageMetadata({ path: `/mobile-games/${game.slug}`, lang, title: title || defaults.title, description: description || defaults.description, image: game.coverUrl });
  }, [game, isArabic, lang]);

  const share = async () => {
    if (!game) return;
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: game.title, text: isArabic ? 'اكتشف اللعبة على PlayForge Hub' : 'Discover this game on PlayForge Hub', url });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); showToast(isArabic ? 'تم نسخ الرابط' : 'Link copied', 'success'); }
    } catch { /* User cancelled the share sheet. */ }
  };

  if (loading) return <main role="status" className="mx-auto flex min-h-[55vh] max-w-6xl items-center justify-center px-4"><div className="pf-skeleton h-10 w-40 rounded-xl" /></main>;
  if (failed || !game) return <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[55vh] max-w-4xl px-4 py-16 text-center"><Gamepad2 aria-hidden="true" className="mx-auto h-10 w-10 text-[var(--accent)]" /><h1 className="mt-4 font-display text-2xl font-bold">{failed ? (isArabic ? 'تعذر تحميل اللعبة' : 'Game could not be loaded') : (isArabic ? 'اللعبة غير موجودة' : 'Game not found')}</h1><Link to="/mobile-games" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">{isArabic ? 'العودة إلى ألعاب الهاتف' : 'Back to Mobile Games'}<ArrowUpRight aria-hidden="true" className="h-4 w-4" /></Link></main>;

  return <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
    <Link to="/mobile-games" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:text-[var(--accent)]"><ArrowLeft aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />{isArabic ? 'كل ألعاب الهاتف' : 'All Mobile Games'}</Link>
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
      <div className="relative min-h-64 overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950 sm:min-h-[420px]">
        {game.coverUrl && !imageFailed ? <img src={game.coverUrl} alt={game.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" /> : <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 p-6 text-center text-violet-200 sm:min-h-[420px]"><Gamepad2 aria-hidden="true" className="h-14 w-14" /><bdi dir="auto" className="font-display text-2xl font-extrabold">{game.title}</bdi></div>}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-transparent p-5 pt-20 text-white"><span className="rounded-full border border-white/20 bg-slate-950/70 px-3 py-1 text-xs font-semibold">{isArabic ? genreName[game.genre].ar : genreName[game.genre].en}</span><h1 className="mt-3 break-words font-display text-3xl font-extrabold"><bdi dir="auto">{game.title}</bdi></h1><p dir="ltr" className="mt-1 break-words text-start text-sm text-slate-200">{game.developer}</p>{developerGame && <div className="mt-2"><DeveloperGameAttribution game={developerGame} /></div>}</div>
      </div>
      <div className="space-y-5 rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--accent)]"><Smartphone aria-hidden="true" className="h-4 w-4" />{game.mode === 'mobile_web' ? (isArabic ? 'متصفح فوري' : 'Instant mobile web') : (isArabic ? 'متجر رسمي' : 'Official store')}</span><div className="flex items-center gap-3">{typeof game.rating === 'number' && <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-500"><Star aria-hidden="true" className="h-4 w-4 fill-current" />{game.rating.toFixed(1)}</span>}{canEditMobileGames && <Link to="/forge-admin?tab=mobile-games" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--accent)]"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'تعديل في الإدارة' : 'Edit in Admin'}</Link>}</div></div>
        <p dir="auto" className="break-words text-sm leading-7 text-[var(--text-secondary)]">{isArabic ? game.summary_ar : game.summary_en}</p>
        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"><dt className="text-[var(--text-tertiary)]">{isArabic ? 'الاتجاه' : 'Orientation'}</dt><dd className="mt-1 font-semibold">{game.orientation === 'portrait' ? (isArabic ? 'عمودي' : 'Portrait') : game.orientation === 'landscape' ? (isArabic ? 'أفقي' : 'Landscape') : (isArabic ? 'عمودي أو أفقي' : 'Portrait or landscape')}</dd></div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"><dt className="text-[var(--text-tertiary)]">{isArabic ? 'الحجم' : 'Size'}</dt><dd className="mt-1 font-semibold">{game.sizeLabel}</dd></div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"><dt className="text-[var(--text-tertiary)]">{isArabic ? 'المنصات' : 'Platforms'}</dt><dd className="mt-1 font-semibold">{game.platforms.map((platform) => platform === 'mobile_web' ? (isArabic ? 'متصفح الهاتف' : 'Mobile web') : platform === 'ios' ? 'iOS' : 'Android').join(' · ')}</dd></div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"><dt className="text-[var(--text-tertiary)]">{isArabic ? 'السعر' : 'Pricing'}</dt><dd className="mt-1 font-semibold">{game.pricing === 'free' ? (isArabic ? 'مجانية' : 'Free') : game.pricing === 'freemium' ? (isArabic ? 'مجانية مع مشتريات' : 'Freemium') : (isArabic ? 'مدفوعة' : 'Paid')}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2 text-[11px]">{game.offlinePlayable && <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--text-secondary)]"><WifiOff aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'تعمل دون اتصال' : 'Offline playable'}</span>}{game.multiplayer && <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--text-secondary)]"><Users aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'لعب جماعي' : 'Multiplayer'}</span>}</div>
        <ActionLinks game={game} isArabic={isArabic} />
        <div className="flex flex-wrap items-center gap-2">
          {developerGame ? <DeveloperGameLikeButton game={developerGame} /> : <GameFavoriteButton gameId={`mobile:${game.slug}`} />}
          <SavedGameButton
            size="regular"
            saved={savedGames.isSaved('mobile_official', game.slug)}
            pending={savedGames.isPending('mobile_official', game.slug)}
            onClick={() => void savedGames.toggleSavedGame({ catalog: 'mobile_official', slug: game.slug, title: game.title, coverUrl: game.coverUrl })}
          />
        </div>
        <button type="button" onClick={() => void share()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] sm:w-auto"><Share2 aria-hidden="true" className="h-4 w-4" />{isArabic ? 'مشاركة اللعبة' : 'Share game'}<Copy aria-hidden="true" className="h-3.5 w-3.5" /></button>
      </div>
    </section>
    {(game.controls?.length || game.difficulty || game.estimated_duration) && <div className="mt-8 max-w-2xl">
      <GameDetailsCard controls={game.controls} difficulty={game.difficulty} estimatedDuration={game.estimated_duration} isArabic={isArabic} />
    </div>}
    <DeveloperRightsNotice title={game.title} submissionId={developerGame?.id} />
    {developerGame && <DeveloperGameCommentsSection game={developerGame} />}
    {related.length > 0 && <section className="mt-10"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-bold">{isArabic ? 'ألعاب هاتف مشابهة' : 'Similar Mobile Games'}</h2><Link to="/mobile-games" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">{isArabic ? 'عرض الكل' : 'View all'}<ArrowRight aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" /></Link></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{related.map((item) => <Link key={item.slug} to={`/mobile-games/${item.slug}`} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 transition hover:border-[var(--accent-soft)]"><p className="line-clamp-1 text-sm font-bold">{item.title}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{isArabic ? genreName[item.genre].ar : genreName[item.genre].en} · {item.developer}</p></Link>)}</div></section>}
  </main>;
};