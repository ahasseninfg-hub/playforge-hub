import React from 'react';
import type { ManagedGameCatalog } from '../../types';
import { getGameHeroPlacement, type GameHeroPlacement } from '../../utils/gameHeroPlacements';

const SECTION_LABELS: Record<ManagedGameCatalog, [string, string]> = {
  web_arcade: ['هيرو المتصفح', 'Browser Hero'],
  pc_official: ['هيرو PC', 'PC Hero'],
  mobile_official: ['هيرو الهاتف', 'Mobile Hero'],
};

export const HeroPlacementBadges: React.FC<{
  isArabic: boolean;
  catalog: ManagedGameCatalog;
  slug: string;
  hidden: boolean;
  placements: readonly GameHeroPlacement[];
}> = ({ isArabic, catalog, slug, hidden, placements }) => {
  const homepage = getGameHeroPlacement(placements, catalog, slug, 'homepage');
  const section = getGameHeroPlacement(placements, catalog, slug, 'section');
  const label = (ar: string, en: string) => isArabic ? ar : en;
  const hiddenSuffix = hidden ? label(' · مخفية', ' · hidden') : '';

  return <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold" aria-label={label('أماكن ظهور اللعبة في الهيرو', 'Game Hero placements')}>
    {homepage && <span className={`rounded-full px-2 py-1 ${hidden ? 'bg-amber-500/10 text-amber-400' : 'bg-violet-500/15 text-violet-300'}`}>{label('هيرو الرئيسية', 'Homepage Hero')}{hiddenSuffix}</span>}
    {section && <span className={`rounded-full px-2 py-1 ${hidden ? 'bg-amber-500/10 text-amber-400' : 'bg-indigo-500/15 text-indigo-300'}`}>{label(...SECTION_LABELS[catalog])}{hiddenSuffix}</span>}
    {!homepage && !section && <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1 text-[var(--text-tertiary)]">{label('لا يظهر في هيرو', 'Not in any Hero')}</span>}
  </div>;
};