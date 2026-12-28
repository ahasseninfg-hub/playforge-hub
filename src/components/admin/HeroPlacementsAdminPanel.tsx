import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, Loader2, Plus, Trash2 } from 'lucide-react';
import type { AdminScopes, ManagedGameCatalog } from '../../types';
import { listLiveHeroCatalogGames } from '../../services/heroCatalogService';
import { setGameHeroPlacement } from '../../services/gameHeroPlacementService';
import { useGameHeroPlacements } from '../../hooks/useGameHeroPlacements';
import { CATALOG_UPDATED_EVENT } from '../../services/catalogInvalidation';
import { getGameHeroPlacement, reorderHeroPlacements, selectHeroGames, type HeroCatalogGame, type HeroPlacementTarget } from '../../utils/gameHeroPlacements';
import { GameCoverImage } from '../GameCoverImage';

type HeroView = HeroPlacementTarget | ManagedGameCatalog;
type HeroViewDefinition = { id: HeroView; placement: HeroPlacementTarget; catalog?: ManagedGameCatalog; ar: string; en: string; scope: keyof AdminScopes };

const HERO_VIEWS: HeroViewDefinition[] = [
  { id: 'homepage', placement: 'homepage', ar: 'هيرو الصفحة الرئيسية', en: 'Homepage Hero', scope: 'manage_featured_games' },
  { id: 'web_arcade', placement: 'section', catalog: 'web_arcade', ar: 'هيرو صالة المتصفح', en: 'Browser Arcade Hero', scope: 'manage_web_games' },
  { id: 'pc_official', placement: 'section', catalog: 'pc_official', ar: 'هيرو ألعاب PC', en: 'PC Games Hero', scope: 'manage_pc_games' },
  { id: 'mobile_official', placement: 'section', catalog: 'mobile_official', ar: 'هيرو ألعاب الهاتف', en: 'Mobile Games Hero', scope: 'manage_mobile_games' },
];

export const HeroPlacementsAdminPanel: React.FC<{
  isArabic: boolean;
  isOwner: boolean;
  scopes: AdminScopes;
  canEditGame?: (catalog: ManagedGameCatalog) => boolean;
  onEdit?: (game: HeroCatalogGame) => void;
}> = ({ isArabic, isOwner, scopes, canEditGame, onEdit }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const { placements, error: placementLoadError } = useGameHeroPlacements();
  const [games, setGames] = useState<HeroCatalogGame[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState(false);
  const [activeView, setActiveView] = useState<HeroView>(() => {
    const first = HERO_VIEWS.find((view) => isOwner || scopes.manage_hero_placements || scopes[view.scope]);
    return first?.id ?? 'homepage';
  });
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const availableViews = useMemo(() => HERO_VIEWS.filter((view) => isOwner || scopes.manage_hero_placements || scopes[view.scope]), [isOwner, scopes]);
  const currentView = availableViews.find((view) => view.id === activeView) ?? availableViews[0];

  const refreshGames = useCallback(async () => {
    setCatalogLoading(true);
    try { setGames(await listLiveHeroCatalogGames(true)); }
    catch { setGames([]); }
    finally { setCatalogLoading(false); }
  }, []);

  useEffect(() => {
    void refreshGames();
    window.addEventListener(CATALOG_UPDATED_EVENT, refreshGames);
    return () => window.removeEventListener(CATALOG_UPDATED_EVENT, refreshGames);
  }, [refreshGames]);

  const viewGames = useMemo(() => {
    if (!currentView) return [];
    return games.filter((game) => !currentView.catalog || game.catalog === currentView.catalog);
  }, [currentView, games]);
  const targetPlacements = useMemo(() => placements.filter((item) => currentView
    && item.placement === currentView.placement
    && (!currentView.catalog || item.catalog === currentView.catalog)), [currentView, placements]);
  const selection = useMemo(() => currentView
    ? selectHeroGames(games, placements, currentView.placement, currentView.catalog, 5)
    : { games: [], fallback: true }, [currentView, games, placements]);
  const selectedOrder = useMemo(() => [...targetPlacements].sort((a, b) => a.display_order - b.display_order || a.slug.localeCompare(b.slug)), [targetPlacements]);
  const filteredGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return viewGames.filter((game) => !query || [game.titleEn, game.titleAr, game.slug, game.genre, ...game.tags].some((value) => value.toLocaleLowerCase().includes(query)));
  }, [search, viewGames]);

  const toggle = async (game: HeroCatalogGame, enabled: boolean) => {
    if (!currentView || placementLoadError) return;
    const key = `${currentView.placement}:${game.catalog}:${game.slug}`;
    setBusyKey(key);
    try {
      const current = getGameHeroPlacement(placements, game.catalog, game.slug, currentView.placement);
      const nextOrder = Math.max(0, ...targetPlacements.map((item) => item.display_order)) + 10;
      await setGameHeroPlacement({ catalog: game.catalog, slug: game.slug, placement: currentView.placement, enabled, displayOrder: enabled ? (current?.display_order ?? nextOrder) : undefined });
      setActionError(false);
    } catch { setActionError(true); }
    finally { setBusyKey(null); }
  };

  const move = async (index: number, delta: -1 | 1) => {
    if (!currentView || placementLoadError) return;
    const reordered = reorderHeroPlacements(placements, currentView.catalog, currentView.placement, index, index + delta);
    setBusyKey(`move:${currentView.id}`);
    try {
      for (const item of reordered) {
        await setGameHeroPlacement({ catalog: item.catalog, slug: item.slug, placement: item.placement, enabled: true, displayOrder: item.display_order });
      }
      setActionError(false);
    } catch { setActionError(true); }
    finally { setBusyKey(null); }
  };

  if (!currentView) return <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{text('لا توجد صلاحية لإدارة مواضع الهيرو.', 'No permission is available for Hero placement management.')}</p>;

  return <section className="min-w-0 space-y-4">
    <header className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="font-display text-lg font-bold">{text('إدارة أبطال الألعاب', 'Game Hero placements')}</h2><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{text('كل عرض مستقل ومرتّب يدوياً. عند عدم وجود اختيارات صريحة، يستخدم البطل حتى خمس ألعاب ظاهرة كخيار احتياطي.', 'Each Hero is independent and manually ordered. With no explicit picks, it uses at most five visible games as a fallback.')}</p></div>
        <div className="shrink-0 rounded-lg border border-violet-400/20 bg-violet-400/[0.05] px-3 py-2 text-xs font-bold tabular-nums">{selection.games.length} {text('شرائح نشطة', 'live slides')}</div>
      </div>
      <div role="tablist" aria-label={text('طرق عرض الهيرو', 'Hero placement views')} className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-1">
        {availableViews.map((view) => <button key={view.id} type="button" role="tab" aria-selected={currentView.id === view.id} onClick={() => { setActiveView(view.id); setSearch(''); }} className={`min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold ${currentView.id === view.id ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{text(view.ar, view.en)}</button>)}
      </div>
      <p className="mt-2 text-xs text-[var(--text-secondary)]">{selection.fallback
        ? text(`وضع احتياطي: ${selection.games.length} من 5 ألعاب ظاهرة. أضف اختياراً صريحاً لإيقافه.`, `Fallback mode: ${selection.games.length} of 5 visible games. Add an explicit pick to replace it.`)
        : text(`اختيار صريح: ${selection.games.length} شريحة، حسب ترتيب العرض.`, `Explicit selection: ${selection.games.length} slides in saved order.`)}</p>
    </header>

    {placementLoadError && <p role="alert" className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-xs text-amber-300">{text('يلزم تطبيق ترحيل game_hero_placements في Supabase قبل حفظ المواضع.', 'Apply the game_hero_placements Supabase migration before saving Hero placements.')}</p>}
    {actionError && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3 text-xs text-rose-300">{text('تعذر تحديث موضع الهيرو. تحقق من صلاحيات القسم واتصال Supabase.', 'Could not update this Hero placement. Check the section scope and Supabase connection.')}</p>}
    <label className="block"><span className="sr-only">{text('ابحث في الألعاب', 'Search games')}</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالاسم أو النوع أو الرابط المختصر...', 'Search title, genre, or slug...')} className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-base sm:text-sm" /></label>

    {catalogLoading ? <div role="status" className="flex min-h-32 items-center justify-center rounded-xl border border-[var(--border-hairline)]"><Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" /></div> : <div className="space-y-2">
      {filteredGames.map((game) => {
        const assignment = getGameHeroPlacement(placements, game.catalog, game.slug, currentView.placement);
        const explicitIndex = selectedOrder.findIndex((item) => item.catalog === game.catalog && item.slug === game.slug);
        const isFallback = selection.fallback && selection.games.some((item) => item.catalog === game.catalog && item.slug === game.slug);
        const isBusy = busyKey === `${currentView.placement}:${game.catalog}:${game.slug}` || busyKey === `move:${currentView.id}`;
        return <article key={`${game.catalog}:${game.slug}`} className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3 sm:flex-row sm:items-center">
          <div className="h-20 w-full shrink-0 overflow-hidden rounded-lg bg-[var(--surface-container-high)] sm:w-32"><GameCoverImage src={game.coverUrl} alt={isArabic ? game.titleAr : game.titleEn} title={isArabic ? game.titleAr : game.titleEn} genre={game.genre} tags={game.tags} loading="lazy" className="h-full w-full object-cover" /></div>
          <div className="min-w-0 flex-1"><h3 dir="auto" className="truncate text-sm font-bold">{isArabic ? game.titleAr : game.titleEn}</h3><p className="mt-1 truncate text-xs text-[var(--text-secondary)]"><bdi dir="ltr">{game.slug}</bdi> · {game.genre} · {game.catalog === 'web_arcade' ? 'Web' : game.catalog === 'pc_official' ? 'PC' : text('الهاتف', 'Mobile')}</p><div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">{assignment ? <span className="rounded-full bg-violet-500/15 px-2 py-1 text-violet-300">{text(`اختيار صريح #${explicitIndex + 1}`, `Explicit pick #${explicitIndex + 1}`)}</span> : isFallback ? <span className="rounded-full bg-amber-500/10 px-2 py-1 text-amber-300">{text('عرض احتياطي', 'Fallback slide')}</span> : <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1 text-[var(--text-tertiary)]">{text('غير معيّنة', 'Not assigned')}</span>}</div></div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {onEdit && canEditGame?.(game.catalog) && <button type="button" onClick={() => onEdit(game)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold"><Edit3 aria-hidden="true" className="h-3.5 w-3.5" />{text('تعديل', 'Edit')}</button>}
            {assignment && <>
              <button type="button" disabled={isBusy || explicitIndex <= 0} onClick={() => void move(explicitIndex, -1)} aria-label={text('تحريك للأعلى', 'Move up')} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] disabled:opacity-40"><ArrowUp aria-hidden="true" className="h-4 w-4" /></button>
              <button type="button" disabled={isBusy || explicitIndex >= selectedOrder.length - 1} onClick={() => void move(explicitIndex, 1)} aria-label={text('تحريك للأسفل', 'Move down')} className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] disabled:opacity-40"><ArrowDown aria-hidden="true" className="h-4 w-4" /></button>
            </>}
            <button type="button" disabled={isBusy || placementLoadError} onClick={() => void toggle(game, !assignment)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${assignment ? 'border border-rose-400/20 text-rose-300' : 'bg-[var(--accent)] text-[var(--on-accent)]'} disabled:opacity-40`}>
              {assignment ? <Trash2 aria-hidden="true" className="h-3.5 w-3.5" /> : <Plus aria-hidden="true" className="h-3.5 w-3.5" />}{assignment ? text('إزالة من الهيرو', 'Remove from Hero') : text('إضافة إلى الهيرو', 'Add to Hero')}
            </button>
          </div>
        </article>;
      })}
      {filteredGames.length === 0 && <p className="rounded-xl border border-[var(--border-hairline)] p-6 text-center text-sm text-[var(--text-secondary)]">{text('لا توجد ألعاب مطابقة.', 'No matching games.')}</p>}
    </div>}
  </section>;
};