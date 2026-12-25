import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { DemoBanner } from './components/DemoBanner';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { PwaStatusBar } from './components/PwaStatusBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { SiteSettingsProvider } from './contexts/SiteSettingsContext';
import { getDefaultSeoMetadata, updatePageMetadata } from './utils/seo';

const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const Interactive3DBackground = lazy(() =>
  import('./components/Interactive3DBackground').then((m) => ({ default: m.Interactive3DBackground }))
);
const AuthCallback = lazy(() => import('./pages/AuthCallback').then((m) => ({ default: m.AuthCallback })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const DeveloperRightsPage = lazy(() => import('./pages/DeveloperRightsPage').then((m) => ({ default: m.DeveloperRightsPage })));
const DeveloperGamesPage = lazy(() =>
  import('./pages/DeveloperGamesPage').then((m) => ({ default: m.DeveloperGamesPage }))
);
const SubmitGamePage = lazy(() =>
  import('./pages/SubmitGamePage').then((m) => ({ default: m.SubmitGamePage }))
);
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const ExternalGameDetailPage = lazy(() =>
  import('./pages/ExternalGameDetailPage').then((m) => ({ default: m.ExternalGameDetailPage }))
);
const FreeGamesPage = lazy(() =>
  import('./pages/FreeGamesPage').then((m) => ({ default: m.FreeGamesPage }))
);
const AiRadarPage = lazy(() =>
  import('./pages/AiRadarPage').then((m) => ({ default: m.AiRadarPage }))
);
const PcGameDetailPage = lazy(() =>
  import('./pages/PcGameDetailPage').then((m) => ({ default: m.PcGameDetailPage }))
);
const MobileGamesPage = lazy(() =>
  import('./pages/MobileGamesPage').then((m) => ({ default: m.MobileGamesPage }))
);
const PcGamesPage = lazy(() =>
  import('./pages/PcGamesPage').then((m) => ({ default: m.PcGamesPage }))
);
const MobileGameDetailPage = lazy(() =>
  import('./pages/MobileGameDetailPage').then((m) => ({ default: m.MobileGameDetailPage }))
);
const PlayGamePage = lazy(() =>
  import('./pages/PlayGamePage').then((m) => ({ default: m.PlayGamePage }))
);
const DailyTriviaPage = lazy(() =>
  import('./pages/DailyTriviaPage').then((m) => ({ default: m.DailyTriviaPage }))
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
  theme: 'dark' | 'light';
}> = ({ theme }) => {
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
      <Interactive3DBackground accentMode="default" theme={theme} />
    </React.Suspense>
  );
};

const AppShell: React.FC = () => {
  const location = useLocation();
  const { theme } = useTheme();
  const { authModalOpen } = useAuth();
  const { lang } = useLanguage();

  useEffect(() => {
    if (location.pathname.startsWith('/game/')) return;
    const metadata = getDefaultSeoMetadata(lang, `${location.pathname}${location.search}`);
    updatePageMetadata({
      path: location.pathname,
      lang,
      ...metadata,
    });
  }, [location.pathname, location.search, lang]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [location.pathname, location.search, location.key]);

  return (
    <div className="relative flex min-h-screen w-full flex-col text-[var(--text-primary)]">
      <DeferredBackground theme={theme} />

      <div className="relative z-10 flex min-h-screen flex-col">
        <DemoBanner />
        <Navbar />
        <PwaStatusBar />
        <main className="min-w-0 flex-1 pb-[calc(4.5rem_+_env(safe-area-inset-bottom))] md:pb-0">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<ExplorePage showHero />} />
              <Route path="/explore" element={<ExplorePage showHero={false} />} />
              <Route path="/web-arcade" element={<ExplorePage showHero={false} />} />
              <Route path="/web-games" element={<Navigate to="/web-arcade" replace />} />
              <Route path="/free-games" element={<FreeGamesPage />} />
              <Route path="/pc-deals" element={<Navigate to="/free-games?tab=deals" replace />} />
              <Route path="/steam-updates" element={<Navigate to="/free-games?tab=updates" replace />} />
              <Route path="/ai-radar" element={<AiRadarPage />} />
              <Route path="/ai-news" element={<Navigate to="/ai-radar?tab=news" replace />} />
              <Route path="/ai-offers" element={<Navigate to="/ai-radar?tab=offers" replace />} />
              <Route path="/github-student-pack" element={<Navigate to="/ai-radar?tab=student-pack" replace />} />
              <Route path="/github-student-developer-pack" element={<Navigate to="/ai-radar?tab=student-pack" replace />} />
              <Route path="/weekly-jam" element={<Navigate to="/web-arcade" replace />} />
              <Route path="/weekly-jam/*" element={<Navigate to="/web-arcade" replace />} />
              <Route path="/daily-guess" element={<Navigate to="/daily-trivia" replace />} />
              <Route path="/developer-games" element={<DeveloperGamesPage />} />
              <Route path="/submit-game" element={<SubmitGamePage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/developer-rights" element={<DeveloperRightsPage />} />
              <Route path="/pc-game/:slug" element={<PcGameDetailPage />} />
              <Route path="/pc-games" element={<PcGamesPage />} />
              <Route path="/mobile-games" element={<MobileGamesPage />} />
              <Route path="/mobile-games/:slug" element={<MobileGameDetailPage />} />
              <Route path="/pc-vault" element={<Navigate to="/free-games" replace />} />
              <Route path="/pc-vault/*" element={<Navigate to="/free-games" replace />} />
              <Route path="/game/:slug" element={<ExternalGameDetailPage />} />
              <Route path="/studio" element={<Navigate to="/submit-game" replace />} />
              <Route path="/studio/*" element={<Navigate to="/submit-game" replace />} />
              <Route path="/create" element={<Navigate to="/submit-game" replace />} />
              <Route path="/edit/:id" element={<Navigate to="/submit-game" replace />} />
              <Route path="/community" element={<Navigate to="/developer-games" replace />} />
              <Route path="/community/*" element={<Navigate to="/developer-games" replace />} />
              <Route path="/play/:slug" element={<PlayGamePage />} />
              <Route path="/daily-trivia" element={<DailyTriviaPage />} />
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
      <MobileBottomNav pathname={location.pathname} lang={lang} />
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
