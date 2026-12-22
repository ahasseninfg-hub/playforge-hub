import React from 'react';
import { Bot, Gamepad2, Gift, House, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';

export type MobileNavKey = 'home' | 'mobile' | 'games' | 'free' | 'radar';

export function getMobileNavActiveKey(pathname: string): MobileNavKey | null {
  if (pathname.startsWith('/mobile-games')) return 'mobile';
  if (pathname.startsWith('/pc-games') || pathname.startsWith('/pc-game') || pathname.startsWith('/web-arcade') || pathname.startsWith('/explore') || pathname.startsWith('/game/') || pathname.startsWith('/developer-games') || pathname.startsWith('/submit-game') || pathname.startsWith('/play/')) return 'games';
  if (pathname.startsWith('/free-games') || pathname.startsWith('/pc-deals') || pathname.startsWith('/steam-updates')) return 'free';
  if (pathname.startsWith('/ai-radar') || pathname.startsWith('/ai-news') || pathname.startsWith('/ai-offers') || pathname.startsWith('/github-student')) return 'radar';
  return pathname === '/' ? 'home' : null;
}

export function getMobileNavItemState(pathname: string, key: MobileNavKey): { active: boolean; ariaCurrent: 'page' | undefined } {
  const active = getMobileNavActiveKey(pathname) === key;
  return { active, ariaCurrent: active ? 'page' : undefined };
}

interface MobileBottomNavProps {
  pathname: string;
  lang: 'ar' | 'en';
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ pathname, lang }) => {
  const isArabic = lang === 'ar';
  const items = [
    { key: 'home' as const, to: '/', label: isArabic ? 'الرئيسية' : 'Home', icon: House },
    { key: 'mobile' as const, to: '/mobile-games', label: isArabic ? 'الهاتف' : 'Mobile', icon: Smartphone },
    { key: 'games' as const, to: '/web-arcade', label: isArabic ? 'PC / ويب' : 'PC / Web', icon: Gamepad2 },
    { key: 'free' as const, to: '/free-games', label: isArabic ? 'مجانيات' : 'Free / Deals', icon: Gift },
    { key: 'radar' as const, to: '/ai-radar', label: isArabic ? 'رادار AI' : 'AI Radar', icon: Bot },
  ];

  return (
    <nav aria-label={isArabic ? 'تنقل سريع' : 'Quick navigation'} className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border-hairline)] bg-[var(--surface-glass)] px-1 pt-1.5 pb-[calc(0.375rem_+_env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(2,6,23,0.12)] backdrop-blur-xl md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1">
        {items.map(({ key, to, label, icon: Icon }) => {
          const { active: isActive, ariaCurrent } = getMobileNavItemState(pathname, key);
          return (
            <li key={key} className="min-w-0">
              <Link to={to} aria-label={label} aria-current={ariaCurrent} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-semibold leading-tight transition ${isActive ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)]'}`}>
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};