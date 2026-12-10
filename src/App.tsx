import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { DemoBanner } from './components/DemoBanner';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { SiteSettingsProvider, useSiteSettings } from './contexts/SiteSettingsContext';
import { DEFAULT_SEO_DESCRIPTION, DEFAULT_SEO_TITLE, updatePageMetadata } from './utils/seo';

const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const Interactive3DBackground = lazy(() =>
  import('./components/Interactive3DBackground').then((m) => ({ default: m.Interactive3DBackground }))
);
const AuthCallback = lazy(() => import('./pages/AuthCallback').then((m) => ({ default: m.AuthCallback })));
const CommunityArcadePage = lazy(() =>
  import('./pages/CommunityArcadePage').then((m) => ({ default: m.CommunityArcadePage }))
);
const CreateGamePage = lazy(() =>
  import('./pages/CreateGamePage').then((m) => ({ default: m.CreateGamePage }))
);
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const ExternalGameDetailPage = lazy(() =>
  import('./pages/ExternalGameDetailPage').then((m) => ({ default: m.ExternalGameDetailPage }))
);
const PcVaultPage = lazy(() =>
  import('./pages/PcVaultPage').then((m) => ({ default: m.PcVaultPage }))
);
const PlayGamePage = lazy(() =>
  import('./pages/PlayGamePage').then((m) => ({ default: m.PlayGamePage }))
);
const UserProfilePage = lazy(() =>
  import('./pages/UserProfilePage').then((m) => ({ default: m.UserProfilePage }))
);
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

const AuthRouteGate: React.FC = () => {
  const { openAuthModal } = useAuth();
  useEffect(() => {
    openAuthModal('default');
  }, [openAuthModal]);
  return <ExplorePage showHero />;
};

const RouteFallback: React.FC = () => (
  <div className="flex min-h-[45vh] items-center justify-center" role="status" aria-live="polite">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
  </div>
);

const DeferredBackground: React.FC<{
  accentMode: 'default' | 'vault';
  theme: 'dark' | 'light';
}> = ({ accentMode, theme }) => {
  const [enabled, setEnabled] = React.useState(false);

  useEffect(() => {
    type NetworkInformation = EventTarget & { saveData?: boolean; effectiveType?: string };
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    const shouldSaveData = () =>
      connection?.saveData === true ||
      connection?.effectiveType === '2g' ||
      connection?.effectiveType === 'slow-2g';
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let timer = 0;
    let idleHandle: number | undefined;

    const schedule = () => {
      window.clearTimeout(timer);
      if (idleHandle !== undefined) idleWindow.cancelIdleCallback?.(idleHandle);
      idleHandle = undefined;
      if (shouldSaveData()) {
        setEnabled(false);
        return;
      }
      if (idleWindow.requestIdleCallback) {
        idleHandle = idleWindow.requestIdleCallback(() => setEnabled(true), { timeout: 1200 });
      } else {
        timer = window.setTimeout(() => setEnabled(true), 500);
      }
    };

    schedule();
    connection?.addEventListener('change', schedule);
    return () => {
      window.clearTimeout(timer);
      if (idleHandle !== undefined) idleWindow.cancelIdleCallback?.(idleHandle);
      connection?.removeEventListener('change', schedule);
    };
  }, []);

  if (!enabled) return null;
  return (
    <React.Suspense fallback={null}>
      <Interactive3DBackground accentMode={accentMode} theme={theme} />
    </React.Suspense>
  );
};

const AppShell: React.FC = () => {
  const location = useLocation();
  const { theme } = useTheme();
  const { authModalOpen } = useAuth();
  const { pcVaultEnabled } = useSiteSettings();

  const accentMode = useMemo(
    () =>
      pcVaultEnabled && location.pathname.startsWith('/pc-vault')
        ? 'vault'
        : 'default',
    [location.pathname, pcVaultEnabled]
  );

  useEffect(() => {
    const root = document.documentElement;
    if (accentMode === 'vault') {
      root.setAttribute('data-accent', 'vault');
    } else {
      root.removeAttribute('data-accent');
    }
  }, [accentMode]);

  useEffect(() => {
    if (location.pathname.startsWith('/game/')) return;
    updatePageMetadata({
      path: location.pathname,
      title: pcVaultEnabled
        ? 'PlayForge Hub | Free Browser Games & PC Vault — ألعاب متصفح وخزنة الحاسوب'
        : DEFAULT_SEO_TITLE,
      description: pcVaultEnabled
        ? 'العب ألعاب المتصفح واكتشف ألعاب PC Vault مع PlayForge Hub — Play free browser games, explore curated PC releases, and discover community-created games.'
        : DEFAULT_SEO_DESCRIPTION,
    });
  }, [location.pathname, pcVaultEnabled]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [location.pathname, location.search, location.key]);

  return (
    <div className="relative flex min-h-screen w-full flex-col text-[var(--text-primary)]">
      <DeferredBackground accentMode={accentMode} theme={theme} />

      <div className="relative z-10 flex min-h-screen flex-col">
        <DemoBanner />
        <Navbar />
        <main className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<ExplorePage showHero />} />
              <Route path="/explore" element={<ExplorePage showHero={false} />} />
              <Route path="/web-arcade" element={<ExplorePage showHero={false} />} />
              <Route path="/pc-vault" element={<PcVaultPage />} />
              <Route path="/game/:slug" element={<ExternalGameDetailPage />} />
              <Route path="/create" element={<CreateGamePage />} />
              <Route path="/studio" element={<CreateGamePage />} />
              <Route path="/edit/:id" element={<CreateGamePage />} />
              <Route path="/community" element={<CommunityArcadePage />} />
              <Route path="/play/:slug" element={<PlayGamePage />} />
              <Route path="/u/:username" element={<UserProfilePage />} />
              <Route path="/profile" element={<UserProfilePage />} />
              <Route path="/auth" element={<AuthRouteGate />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/forge-admin" element={<AdminDashboard />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <SiteSettingsProvider>
              <BrowserRouter>
                <AppShell />
              </BrowserRouter>
            </SiteSettingsProvider>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
