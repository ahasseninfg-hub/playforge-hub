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
import { DeveloperGameRankNotice } from '../components/DeveloperGameRankNotice';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';
import { MobileGameMedia } from '../components/MobileGameMedia';
import {
  cleanMobileGameDescription,
  formatMobileGameSize,
  getDeduplicatedMobileDeveloper,
  getLocalizedMobileOrientation,
  getMobileGameOriginLabel,
} from '../utils/mobileGamePresentation';


function ActionLinks({ game, isArabic }: { game: MobileGame; isArabic: boolean }) {
  const entries = [
    ['googlePlay', game.officialLinks.googlePlay, 'Google Play'],
    ['appStore', game.officialLinks.appStore, 'App Store'],
    ['webPlay', game.officialLinks.webPlay, isArabic ? 'العب من الموقع الرسمي' : 'Play on official site'],
    ['officialSite', game.officialLinks.officialSite, isArabic ? 'الموقع الرسمي' : 'Official website'],
  ] as const;
  const links = entries.filter((entry) => entry[1] && isMobileGameOfficialLink(entry[0], entry[1]));
  if (links.length === 0) return null;
  return <div className="grid min-w-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap">{links.map(([key, url, label]) => <a key={key} href={url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 px-3 text-xs font-semibold text-white shadow-[0_8px_24px_-6px_rgba(139,92,246,0.6)] transition hover:from-violet-500 hover:to-purple-400 sm:px-5 sm:text-sm ${links.length === 1 ? 'col-span-2 sm:col-span-1' : ''}`}>{label}<ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" /></a>)}</div>;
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
  const [canEditMobileGames, setCanEditMobileGames] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) { setCanEditMobileGames(false); return; }
    void dataProvider.getAdminAccess().then((access) => {
      if (active) setCanEditMobileGames(access.isOwner || (access.scopes.manage_mobile_games && access.permissions.can_edit_games));
    }).catch(() => { if (active) setCanEditMobileGames(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    getMobileGameCatalog().then((catalog) => { if (active) setGames(catalog); }).catch(() => { if (active) setFailed(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const game = games.find((item) => item.slug === slug);
  const related = useMemo(() => game ? games.filter((item) => item.slug !== game.slug && item.genre === game.genre).slice(0, 4) : [], [games, game]);
  const summary = game ? cleanMobileGameDescription(isArabic ? game.summary_ar : game.summary_en, Object.values(game.officialLinks)) : '';
  const developerAttribution = game ? getDeduplicatedMobileDeveloper({
    developer: game.developer,
    profile_display_name: developerGame?.profile_display_name,
    profile_username: developerGame?.profile_username,
  }, lang) : null;
  const originLabel = game?.developerSubmitted === true || developerGame
    ? getMobileGameOriginLabel({ developerSubmitted: true }, lang)
    : game?.mode === 'mobile_web'
      ? (isArabic ? 'متصفح فوري' : 'Instant mobile web')
      : getMobileGameOriginLabel({}, lang);
  useEffect(() => {
    const path = `/mobile-games/${encodeURIComponent(slug)}`;
    const defaults = getDefaultSeoMetadata(lang, path);
    if (!game) {
      updatePageMetadata({
        path,
        lang,
        ...defaults,
        robots: loading ? 'index, follow' : 'noindex, nofollow',
      });
      return;
    }
    const title = `${game.title} — ${isArabic ? 'ألعاب الهاتف' : 'Mobile Games'} | PlayForge Hub`;
    const description = isArabic ? game.summary_ar : game.summary_en;
    updatePageMetadata({ path, lang, title: title || defaults.title, description: description || defaults.description, image: game.coverUrl });
  }, [game, isArabic, lang, loading, slug]);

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

  return <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
    <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3">
      <Link to={developerGame ? '/developer-games' : '/mobile-games'} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-400/20 bg-[#17112b]/80 px-3 text-sm font-semibold text-[var(--text-secondary)] transition hover:border-violet-400/50 hover:text-violet-200">
        {isArabic ? <ArrowRight aria-hidden="true" className="h-4 w-4" /> : <ArrowLeft aria-hidden="true" className="h-4 w-4" />}
        {developerGame ? (isArabic ? 'ألعاب المطورين' : 'Developer Games') : (isArabic ? 'كل ألعاب الهاتف' : 'All Mobile Games')}
      </Link>
      {canEditMobileGames && <Link to={developerGame ? `/forge-admin?tab=developer-games&edit=${encodeURIComponent(developerGame.id)}` : '/forge-admin?tab=mobile-games'} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-400/20 bg-[#17112b]/80 px-3 text-xs font-semibold text-violet-200 transition hover:border-violet-400/50"><Pencil aria-hidden="true" className="h-4 w-4" />{isArabic ? 'تعديل في الإدارة' : 'Edit in Admin'}</Link>}
    </div>
    <section className="relative isolate overflow-hidden rounded-3xl border border-violet-500/25 bg-gradient-to-br from-[#1b1236] via-[#120d22] to-[#0e0a1b] p-4 shadow-[0_20px_60px_-24px_rgba(124,58,237,0.45)] sm:p-7 lg:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -end-24 -top-24 z-0 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 z-0 h-px bg-gradient-to-r from-transparent via-violet-300/35 to-transparent" />
      <div className="relative z-10 flex min-w-0 flex-col gap-5 md:flex-row md:items-center md:gap-6">
        <MobileGameMedia src={game.coverUrl} title={game.title} alt={game.title} loading="eager" frameClassName="relative aspect-video w-full shrink-0 overflow-hidden rounded-2xl border border-violet-400/30 shadow-[0_14px_40px_-12px_rgba(139,92,246,0.4)] transition-transform duration-300 hover:scale-[1.015] md:aspect-[16/10] md:w-[320px] lg:w-[400px] xl:w-[440px]" />
        <div dir={isArabic ? 'rtl' : 'ltr'} className="min-w-0 flex-1 text-start">
          <div className="flex min-w-0 flex-wrap items-center justify-start gap-2">
            <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/20 px-2.5 text-[10px] font-bold text-violet-200"><Smartphone aria-hidden="true" className="h-3.5 w-3.5" />{originLabel}</span>
            <span className="inline-flex min-h-7 items-center rounded-full border border-violet-300/20 bg-white/[0.06] px-2.5 text-[10px] font-semibold text-slate-200">{getUnifiedCategoryLabel(game.genre, lang)}</span>
            {typeof game.rating === 'number' && game.rating > 0 && game.rating <= 5 && <span className="inline-flex min-h-7 items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 text-xs font-bold text-amber-300"><Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" /><bdi dir="ltr" className="tabular-nums">{game.rating.toFixed(1)}</bdi></span>}
          </div>
          <h1 dir={isArabic ? 'rtl' : 'ltr'} className="mt-3 break-words text-start font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl"><bdi dir={isArabic ? 'rtl' : 'ltr'}>{game.title}</bdi></h1>
          {developerGame
            ? <div className="mt-2 text-start"><DeveloperGameAttribution game={developerGame} developerName={developerAttribution?.name || game.developer} /></div>
            : developerAttribution?.name && <p dir={isArabic ? 'rtl' : 'ltr'} className="mt-2 break-words text-start text-sm text-slate-400"><span>{developerAttribution.prefix} </span><bdi dir="auto" className="font-medium text-slate-100">{developerAttribution.name}</bdi>{developerAttribution.handle && <bdi dir="ltr" className="ms-1.5 text-violet-300">@{developerAttribution.handle}</bdi>}</p>}

          <div className="mt-5 grid min-w-0 gap-2.5 pt-1">
            <ActionLinks game={game} isArabic={isArabic} />
            <div className="grid w-full max-w-[25rem] min-w-0 grid-cols-3 gap-2">
              <div className="min-w-0 [&>button]:h-11 [&>button]:w-full [&>button]:rounded-xl [&>button]:border-violet-400/25 [&>button]:bg-[#1b1433]/90 [&>button]:hover:border-violet-400/60 [&>button]:hover:bg-violet-500/20">{developerGame ? <DeveloperGameLikeButton game={developerGame} /> : <GameFavoriteButton gameId={`mobile:${game.slug}`} />}</div>
              <div className="flex min-w-0 justify-center [&>button]:h-11 [&>button]:w-full [&>button]:rounded-xl [&>button]:border-violet-400/25 [&>button]:bg-[#1b1433]/90 [&>button]:hover:border-violet-400/60 [&>button]:hover:bg-violet-500/20"><SavedGameButton
                size="regular"
                saved={savedGames.isSaved('mobile_official', game.slug)}
                pending={savedGames.isPending('mobile_official', game.slug)}
                onClick={() => void savedGames.toggleSavedGame({ catalog: 'mobile_official', slug: game.slug, title: game.title, coverUrl: game.coverUrl })}
              /></div>
              <button type="button" onClick={() => void share()} aria-label={isArabic ? 'مشاركة اللعبة' : 'Share game'} className="inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-violet-400/25 bg-[#1b1433]/90 px-1.5 text-[10px] font-semibold text-slate-100 transition hover:border-violet-400/60 hover:bg-violet-500/20 sm:gap-1.5 sm:px-2 sm:text-xs"><Share2 aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="truncate">{isArabic ? 'مشاركة اللعبة' : 'Share game'}</span><Copy aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 sm:block" /></button>
            </div>
          </div>
        </div>
      </div>
      {developerGame && <div className="mt-3"><DeveloperGameRankNotice submissionId={developerGame.id} /></div>}
    </section>

    <section className="mt-5 grid min-w-0 gap-5 lg:grid-cols-12 lg:items-start">
      <article className="min-w-0 rounded-2xl border border-violet-500/20 bg-gradient-to-b from-[#151026] to-[#100c1e] p-5 sm:p-6 lg:col-span-8">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><span aria-hidden="true" className="h-5 w-1 rounded-full bg-violet-500" />{isArabic ? 'عن اللعبة' : 'About this game'}</h2>
        <p dir="auto" className="mt-3 whitespace-pre-line break-words text-start text-sm leading-7 text-[var(--text-secondary)]">{summary}</p>
      </article>
      <aside className="min-w-0 rounded-2xl border border-violet-500/20 bg-gradient-to-b from-[#151026] to-[#100c1e] p-5 sm:p-6 lg:col-span-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><span aria-hidden="true" className="h-5 w-1 rounded-full bg-violet-500" />{isArabic ? 'معلومات اللعبة' : 'Game Info'}</h2>
        <dl className="mt-3 divide-y divide-violet-400/10 text-xs">
          <div className="flex items-start justify-between gap-4 py-3"><dt className="shrink-0 text-[var(--text-tertiary)]">{isArabic ? 'السعر' : 'Pricing'}</dt><dd className="text-end font-semibold">{game.pricing === 'free' ? (isArabic ? 'مجانية' : 'Free') : game.pricing === 'freemium' ? (isArabic ? 'مجانية مع مشتريات' : 'Freemium') : (isArabic ? 'مدفوعة' : 'Paid')}</dd></div>
          <div className="flex items-start justify-between gap-4 py-3"><dt className="shrink-0 text-[var(--text-tertiary)]">{isArabic ? 'المنصات' : 'Platforms'}</dt><dd dir="ltr" className="text-end font-semibold">{game.platforms.map((platform) => platform === 'mobile_web' ? (isArabic ? 'متصفح الهاتف' : 'Mobile web') : platform === 'ios' ? 'iOS' : 'Android').join(' · ')}</dd></div>
          <div className="flex items-start justify-between gap-4 py-3"><dt className="shrink-0 text-[var(--text-tertiary)]">{isArabic ? 'الاتجاه' : 'Orientation'}</dt><dd className="text-end font-semibold">{getLocalizedMobileOrientation(game.orientation, lang)}</dd></div>
          <div className="flex items-start justify-between gap-4 py-3"><dt className="shrink-0 text-[var(--text-tertiary)]">{isArabic ? 'الحجم' : 'Size'}</dt><dd className="text-end font-semibold"><bdi dir={/^\d/.test(formatMobileGameSize(game.sizeLabel, lang)) ? 'ltr' : 'auto'} className="tabular-nums">{formatMobileGameSize(game.sizeLabel, lang)}</bdi></dd></div>
          <div className="flex items-start justify-between gap-4 py-3"><dt className="shrink-0 text-[var(--text-tertiary)]">{isArabic ? 'التصنيف' : 'Category'}</dt><dd className="text-end font-semibold">{getUnifiedCategoryLabel(game.genre, lang)}</dd></div>
        </dl>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">{game.offlinePlayable && <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--text-secondary)]"><WifiOff aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'تعمل دون اتصال' : 'Offline playable'}</span>}{game.multiplayer && <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-[var(--text-secondary)]"><Users aria-hidden="true" className="h-3.5 w-3.5" />{isArabic ? 'لعب جماعي' : 'Multiplayer'}</span>}</div>
      </aside>
    </section>
    {(game.controls?.length || game.difficulty || game.estimated_duration) && <div className="mt-8 max-w-2xl">
      <GameDetailsCard controls={game.controls} difficulty={game.difficulty} estimatedDuration={game.estimated_duration} isArabic={isArabic} />
    </div>}
    <DeveloperRightsNotice title={game.title} submissionId={developerGame?.id} />
    {developerGame && <DeveloperGameCommentsSection game={developerGame} />}
    {related.length > 0 && <section className="mt-10"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-bold">{isArabic ? 'ألعاب هاتف مشابهة' : 'Similar Mobile Games'}</h2><Link to="/mobile-games" className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--accent)]">{isArabic ? 'عرض الكل' : 'View all'}<ArrowRight aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" /></Link></div><div className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-4">{related.map((item) => <Link key={item.slug} to={`/mobile-games/${item.slug}`} className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] transition-colors hover:border-[var(--accent-soft)]"><MobileGameMedia src={item.coverUrl} title={item.title} alt="" frameClassName="relative aspect-[16/10] w-full shrink-0 overflow-hidden" /><div className="flex min-h-0 flex-1 flex-col p-3"><p dir={isArabic ? 'rtl' : 'ltr'} className={`line-clamp-1 font-display text-sm font-bold ${isArabic ? 'text-right' : 'text-left'}`}>{item.title}</p><p dir={isArabic ? 'rtl' : 'ltr'} className={`mt-1 line-clamp-1 text-xs text-[var(--text-secondary)] ${isArabic ? 'text-right' : 'text-left'}`}>{getUnifiedCategoryLabel(item.genre, lang)} · {getDeduplicatedMobileDeveloper({ developer: item.developer }, lang).name}</p></div></Link>)}</div></section>}
  </main>;
};