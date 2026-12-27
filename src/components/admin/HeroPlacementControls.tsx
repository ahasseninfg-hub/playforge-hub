import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ManagedGameCatalog } from '../../types';

const SECTION_LABELS: Record<ManagedGameCatalog, [string, string]> = {
  web_arcade: ['هيرو صالة المتصفح', 'Browser Arcade Hero'],
  pc_official: ['هيرو ألعاب PC', 'PC Games Hero'],
  mobile_official: ['هيرو ألعاب الهاتف', 'Mobile Games Hero'],
};

export const HeroPlacementControls: React.FC<{
  isArabic: boolean;
  catalog: ManagedGameCatalog;
  homepageEnabled: boolean;
  sectionEnabled: boolean;
  canManageHomepage: boolean;
  canManageSection: boolean;
  hidden: boolean;
  hasBanner: boolean;
  onHomepageChange: (enabled: boolean) => void;
  onSectionChange: (enabled: boolean) => void;
}> = ({
  isArabic,
  catalog,
  homepageEnabled,
  sectionEnabled,
  canManageHomepage,
  canManageSection,
  hidden,
  hasBanner,
  onHomepageChange,
  onSectionChange,
}) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const warning = (homepageEnabled || sectionEnabled) && (hidden || !hasBanner);

  return <fieldset className="space-y-2 rounded-xl border border-violet-400/20 bg-violet-400/[0.04] p-3">
    <legend className="px-1 text-xs font-bold text-violet-200">{text('أماكن الظهور في الهيرو', 'Hero Placements')}</legend>
    <label className="flex min-h-11 items-start gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs">
      <input type="checkbox" checked={homepageEnabled} disabled={!canManageHomepage} onChange={(event) => onHomepageChange(event.target.checked)} className="mt-0.5" />
      <span className="min-w-0"><b className="block">{text('هيرو الصفحة الرئيسية', 'Homepage Hero')}</b><span className="mt-1 block leading-relaxed text-[var(--text-secondary)]">{text('تظهر اللعبة في البانر العلوي في الواجهة الرئيسية.', 'Shows in the top banner on the main homepage.')}</span>{!canManageHomepage && <span className="mt-1 block text-amber-400">{text('تتطلب صلاحية أفضل ألعاب المطورين.', 'Requires the Featured Games scope.')}</span>}</span>
    </label>
    <label className="flex min-h-11 items-start gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs">
      <input type="checkbox" checked={sectionEnabled} disabled={!canManageSection} onChange={(event) => onSectionChange(event.target.checked)} className="mt-0.5" />
      <span className="min-w-0"><b className="block">{text(...SECTION_LABELS[catalog])}</b><span className="mt-1 block leading-relaxed text-[var(--text-secondary)]">{text('تظهر اللعبة في البانر العلوي داخل هذا القسم فقط.', 'Shows in the top banner of this section only.')}</span></span>
    </label>
    {warning && <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-300"><AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{hidden ? text('اللعبة مخفية؛ لن تظهر في أي هيرو حتى إعادة إظهارها.', 'This game is hidden and will not appear in a Hero until it is visible again.') : text('أضف صورة بانر واضحة لتظهر اللعبة بصورة مناسبة في الهيرو.', 'Add a clear banner image so the game has suitable Hero artwork.')}</p>}
  </fieldset>;
};