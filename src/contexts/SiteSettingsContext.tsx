import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { SiteSetting } from '../types';

interface SiteSettingsContextValue {
  settings: Record<string, string>;
  pcVaultEnabled: boolean;
  settingsLoaded: boolean;
  updateSettings: (settings: SiteSetting[]) => void;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue | null>(null);

export const SiteSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<Record<string, string>>({
    pc_vault_enabled: 'true',
    owner_email: '',
    support_email: '',
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const updateSettings = useCallback((rows: SiteSetting[]) => {
    setSettings((current) => ({
      ...current,
      ...Object.fromEntries(rows.map((row) => [row.key, row.value])),
    }));
  }, []);

  useEffect(() => {
    let active = true;
    import('../services/siteSettings')
      .then(({ listSiteSettings }) => listSiteSettings())
      .then((rows) => {
        if (active) {
          updateSettings(rows);
          setSettingsLoaded(true);
        }
      })
      .catch((error: unknown) => {
        console.error('Could not load site settings.', error);
        if (active) setSettingsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [updateSettings]);

  const value = useMemo(
    () => ({
      settings,
      pcVaultEnabled: settingsLoaded && settings.pc_vault_enabled !== 'false',
      settingsLoaded,
      updateSettings,
    }),
    [settings, settingsLoaded, updateSettings]
  );

  return <SiteSettingsContext.Provider value={value}>{children}</SiteSettingsContext.Provider>;
};

export function useSiteSettings(): SiteSettingsContextValue {
  const context = useContext(SiteSettingsContext);
  if (!context) throw new Error('useSiteSettings must be used within SiteSettingsProvider.');
  return context;
}
