import React, { useState } from 'react';
import { Database, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export const DemoBanner: React.FC = () => {
  const { t } = useLanguage();
  const isDemoMode =
    !import.meta.env.VITE_SUPABASE_URL ||
    (!import.meta.env.VITE_SUPABASE_ANON_KEY &&
      !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY &&
      !import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('playforge_demo_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  if (!isDemoMode || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('playforge_demo_banner_dismissed', '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-4 py-2 text-xs text-[var(--text-secondary)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 md:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
            <Database className="h-3.5 w-3.5" />
            {t.demoBanner.badge}
          </span>
          <span className="text-start">{t.demoBanner.message}</span>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t.demoBanner.dismiss}
          className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
