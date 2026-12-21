import React, { useEffect, useState } from 'react';
import { Download, Share2, WifiOff, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  canPromptInstall,
  isIosSafari,
  isStandaloneDisplay,
  PWA_INSTALLED_EVENT,
  PWA_INSTALL_AVAILABLE_EVENT,
  promptInstall,
} from '../utils/registerPwa';

const DISMISSED_KEY = 'playforge-pwa-install-dismissed-v1';

function wasDismissed(): boolean {
  try { return localStorage.getItem(DISMISSED_KEY) === '1'; } catch { return false; }
}

export const PwaStatusBar: React.FC = () => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [installAvailable, setInstallAvailable] = useState(canPromptInstall);
  const [installed, setInstalled] = useState(() => typeof window !== 'undefined'
    && isStandaloneDisplay(window.matchMedia?.('(display-mode: standalone)').matches ?? false, Boolean((navigator as Navigator & { standalone?: boolean }).standalone)));
  const [dismissed, setDismissed] = useState(wasDismissed);
  const iosSafari = typeof navigator !== 'undefined' && isIosSafari(navigator.userAgent);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    const handleInstallAvailable = () => setInstallAvailable(canPromptInstall());
    const handleInstalled = () => {
      setInstalled(true);
      setInstallAvailable(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(PWA_INSTALL_AVAILABLE_EVENT, handleInstallAvailable);
    window.addEventListener(PWA_INSTALLED_EVENT, handleInstalled);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(PWA_INSTALL_AVAILABLE_EVENT, handleInstallAvailable);
      window.removeEventListener(PWA_INSTALLED_EVENT, handleInstalled);
    };
  }, []);

  const hideInstall = () => {
    setDismissed(true);
    try { localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* Storage may be disabled. */ }
  };

  const install = async () => {
    const outcome = await promptInstall();
    setInstallAvailable(false);
    if (outcome === 'accepted') setInstalled(true);
  };

  const showInstall = !installed && !dismissed && (installAvailable || iosSafari);

  return <div className="space-y-2">
    {!online && <div role="status" aria-live="polite" className="flex min-w-0 items-start gap-2 border-b border-amber-400/25 bg-amber-400/[0.08] px-4 py-2.5 text-xs leading-5 text-amber-800 dark:text-amber-200 sm:px-6">
      <WifiOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{isArabic ? 'أنت في وضع عدم الاتصال — يمكنك تصفّح البيانات المحفوظة وتشغيل ألعاب الاستوديو المحلية.' : 'Offline Mode — browse cached data and play local Studio games.'}</p>
    </div>}
    {showInstall && <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-start gap-2 rounded-xl border border-[var(--accent-soft)] bg-[var(--surface-container)] px-3 py-2 text-xs text-[var(--text-secondary)]">
        {iosSafari ? <Share2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" /> : <Download aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />}
        <p className="min-w-0 leading-5">{iosSafari
          ? (isArabic ? 'ثبّت PlayForge: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية» في Safari.' : 'Install PlayForge: tap Share, then “Add to Home Screen” in Safari.')
          : (isArabic ? 'ثبّت تطبيق PlayForge للوصول السريع واستخدام الصفحات المحفوظة دون اتصال.' : 'Install PlayForge for quick access and saved pages offline.')}</p>
        {!iosSafari && <button type="button" onClick={() => void install()} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] px-3 text-xs font-bold text-[var(--on-accent)]">{isArabic ? 'تثبيت' : 'Install App'}</button>}
        <button type="button" onClick={hideInstall} aria-label={isArabic ? 'إخفاء اقتراح التثبيت' : 'Dismiss install prompt'} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-[var(--text-tertiary)] hover:bg-[var(--surface-container-high)]"><X aria-hidden="true" className="h-4 w-4" /></button>
      </div>
    </div>}
  </div>;
};