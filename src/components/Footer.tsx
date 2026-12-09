import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';

export const Footer: React.FC = () => {
  const { t } = useLanguage();
  const { pcVaultEnabled } = useSiteSettings();

  return (
    <footer className="theme-surface border-t border-[var(--border-hairline)] bg-[var(--surface-glass)] backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center md:px-8">
        <div className="flex items-center gap-2.5">
          <svg
            className="h-4 w-4 shrink-0 text-[var(--text-primary)]"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="M4 6H20L17 12H7L4 6Z" fill="currentColor" />
            <path
              d="M8 14H16L14.5 19H9.5L8 14Z"
              style={{ fill: 'var(--accent)', transition: 'fill 450ms ease' }}
            />
          </svg>
          <span className="font-medium text-[var(--text-primary)]">{t.brand.name}</span>
          <span aria-hidden="true">·</span>
          <span>{t.brand.footerNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-medium">
          <Link to="/web-arcade" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.explore}
          </Link>
          {pcVaultEnabled && (
            <Link to="/pc-vault" className="transition-colors hover:text-[var(--accent)]">
              {t.nav.pcVault}
            </Link>
          )}
          <Link to="/community" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.community}
          </Link>
          <Link to="/create" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.create}
          </Link>
          <span className="inline-flex items-center gap-1 text-[var(--verified)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.player.sandboxBadge}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
