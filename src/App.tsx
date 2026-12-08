import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthModal } from './components/AuthModal';
import { DemoBanner } from './components/DemoBanner';
import { Footer } from './components/Footer';
import { Interactive3DBackground, type AccentMode } from './components/Interactive3DBackground';
import { Navbar } from './components/Navbar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { SEED_PC_VAULT_GAMES } from './data/seedPcVaultGames';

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

const PC_VAULT_SLUGS = new Set(SEED_PC_VAULT_GAMES.map((g) => g.slug));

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

const AppShell: React.FC = () => {
  const location = useLocation();
  const { theme } = useTheme();

  const accentMode: AccentMode = useMemo(() => {
    if (location.pathname.startsWith('/pc-vault')) return 'vault';
    if (location.pathname.startsWith('/game/')) {
      const slug = decodeURIComponent(location.pathname.replace(/^\/game\//, '').split('/')[0] || '');
      if (PC_VAULT_SLUGS.has(slug)) return 'vault';
    }
    return 'default';
  }, [location.pathname]);

  useEffect(() => {
    const root = document.documentElement;
    if (accentMode === 'vault') {
      root.setAttribute('data-accent', 'vault');
    } else {
      root.removeAttribute('data-accent');
    }
  }, [accentMode]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [location.pathname, location.search, location.key]);

  return (
    <div className="relative flex min-h-screen w-full flex-col text-[var(--text-primary)]">
      {/* WebGL2 Interactive 3D Mouse-Reactive Architectural Background */}
      <Interactive3DBackground accentMode={accentMode} theme={theme} />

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
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
      <AuthModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
