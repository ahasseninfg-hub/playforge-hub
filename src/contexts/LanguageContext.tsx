import React, { createContext, useContext, useEffect, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { dictionaries } from '../i18n';
import type { TranslationDict } from '../i18n/en';
import type { Language } from '../types';
import { updatePageLocale } from '../utils/seo';

interface LanguageContextValue {
  lang: Language;
  dir: 'rtl' | 'ltr';
  t: TranslationDict;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
}

const STORAGE_KEY = 'playforge_lang';

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'ar' || saved === 'en') return saved;
    } catch {
      // Ignore storage failures
    }
    return BRAND_CONFIG.defaultLanguage;
  });

  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    updatePageLocale(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang, dir]);

  const setLanguage = (next: Language) => setLangState(next);
  const toggleLanguage = () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en'));

  return (
    <LanguageContext.Provider
      value={{
        lang,
        dir,
        t: dictionaries[lang],
        setLanguage,
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
