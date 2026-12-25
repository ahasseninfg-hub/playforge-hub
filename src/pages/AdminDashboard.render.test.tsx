// @vitest-environment jsdom

import React from 'react';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { Navbar } from '../components/Navbar';
import { AdminDashboard } from './AdminDashboard';
import { ExplorePage } from './ExplorePage';
import { SubmitGamePage } from './SubmitGamePage';

const mocks = vi.hoisted(() => {
  const resolvedArray = () => vi.fn().mockResolvedValue([]);
  return {
    useAuth: vi.fn(),
    useSiteSettings: vi.fn(),
    useToast: vi.fn(),
    dataProvider: {
      getAdminAccess: vi.fn(),
      listExternalGames: resolvedArray(),
      listCatalogGamesForAdmin: resolvedArray(),
      listOfficialPcGamesForAdmin: resolvedArray(),
      listAdminUsers: resolvedArray(),
      listSiteSettings: resolvedArray(),
      getCurrentAdminEmail: vi.fn().mockResolvedValue('owner@example.com'),
      listSupportTickets: resolvedArray(),
      deleteSupportTicketProof: vi.fn().mockResolvedValue(undefined),
      deleteSupportTicket: vi.fn().mockResolvedValue(undefined),
      listMobileGamesForAdmin: resolvedArray(),
      uploadAdminGameAsset: vi.fn(),
    },
    countPendingGameSubmissions: vi.fn().mockResolvedValue(0),
    listGameSubmissionsForReview: vi.fn().mockResolvedValue([]),
    getBuiltInMobileGameCatalog: vi.fn().mockResolvedValue([]),
    supabase: {
      channel: vi.fn(() => ({
        on() { return this; },
        subscribe() { return this; },
      })),
      removeChannel: vi.fn(),
    },
  };
});

vi.mock('../contexts/AuthContext', () => ({ useAuth: mocks.useAuth }));
vi.mock('../contexts/SiteSettingsContext', () => ({ useSiteSettings: mocks.useSiteSettings }));
vi.mock('../contexts/ToastContext', () => ({ useToast: mocks.useToast }));
vi.mock('../services/dataProvider', () => ({ dataProvider: mocks.dataProvider }));
vi.mock('../services/supabaseClient', () => ({ supabase: mocks.supabase }));
vi.mock('../services/adminAuditService', () => ({
  isAdminAuditOwner: ({ isOwner }: { isOwner: boolean }) => isOwner,
  logAdminActivity: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../services/gameSubmissionService', () => ({
  countPendingGameSubmissions: mocks.countPendingGameSubmissions,
  listGameSubmissionsForReview: mocks.listGameSubmissionsForReview,
  getSubmissionRoute: (platform: string, slug: string) => `/${platform}/${slug}`,
  updateGameSubmission: vi.fn(),
}));
vi.mock('../services/mobileGameService', () => ({
  clearMobileGameCatalogCache: vi.fn(),
  getBuiltInMobileGameCatalog: mocks.getBuiltInMobileGameCatalog,
}));
vi.mock('../services/freeGamesService', () => ({
  getFreeGamesData: vi.fn().mockResolvedValue({
    updatedAt: new Date(0).toISOString(),
    liveGiveaways: [],
    upcomingFreebies: [],
    freeToPlayPc: [],
    sources: { gamerpower: { status: 'ok' }, epic: { status: 'ok' }, freetogame: { status: 'ok' } },
  }),
}));

class RenderErrorBoundary extends React.Component<React.PropsWithChildren, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return <div role="alert">Unexpected render failure: {this.state.error.message}</div>;
    }
    return this.props.children;
  }
}

const scopes = {
  manage_web_games: true,
  manage_pc_games: true,
  manage_mobile_games: true,
  manage_game_submissions: true,
  manage_ai_content: true,
  manage_radar_bot: true,
  manage_complaints: true,
  manage_announcements: true,
  manage_settings: true,
};

const access = {
  authorized: true,
  isOwner: true,
  isSupportInbox: false,
  ownerEmail: 'owner@example.com',
  scopes,
  permissions: {
    can_add_games: true,
    can_edit_games: true,
    can_delete_games: true,
    can_manage_settings: true,
    can_manage_tickets: true,
  },
};

function renderDashboard(tab: string) {
  return render(
    <MemoryRouter initialEntries={[`/forge-admin?tab=${tab}`]}>
      <LanguageProvider>
        <RenderErrorBoundary>
          <AdminDashboard />
        </RenderErrorBoundary>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

function renderSmokePage(page: React.ReactNode, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LanguageProvider>
        <ThemeProvider>
          <RenderErrorBoundary>{page}</RenderErrorBoundary>
        </ThemeProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

describe('AdminDashboard mounted render regression', () => {
  beforeEach(() => {
    localStorage.setItem('playforge_lang', 'en');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    mocks.useAuth.mockReturnValue({ user: { id: 'owner-user', email: 'owner@example.com' }, loading: false });
    mocks.useSiteSettings.mockReturnValue({
      settings: { maintenance_banner: '', hero_announcement: '', hero_autoplay_ms: '4000' },
      settingsLoaded: true,
      updateSettings: vi.fn(),
    });
    mocks.useToast.mockReturnValue({ showToast: vi.fn() });
    mocks.dataProvider.getAdminAccess.mockResolvedValue(access);
    for (const method of [
      'listCatalogGamesForAdmin', 'listOfficialPcGamesForAdmin', 'listAdminUsers',
      'listSiteSettings', 'listSupportTickets', 'listMobileGamesForAdmin',
    ] as const) mocks.dataProvider[method].mockResolvedValue([]);
    mocks.dataProvider.getCurrentAdminEmail.mockResolvedValue('owner@example.com');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each([
    ['games', 'Web Arcade catalog'],
    ['pc-games', 'Official PC Games catalog'],
    ['mobile-games', 'Mobile Games'],
    ['submissions', 'Game Submission Review'],
  ])('renders the authenticated owner dashboard on the %s tab without an ErrorBoundary fallback', async (tab, heading) => {
    renderDashboard(tab);

    expect(await screen.findByRole('heading', { name: 'PlayForge Administration' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(mocks.dataProvider.getAdminAccess).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Game Submissions' }));
    expect(await screen.findByRole('heading', { name: 'Game Submission Review' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the all-game-submissions visibility scope in moderator settings', async () => {
    renderDashboard('ownership');

    expect(await screen.findByLabelText('View all game submissions')).toBeTruthy();
    expect(screen.getByText('Shows submissions from every platform; editing, review, and publishing still require the matching platform scope.')).toBeTruthy();
  });

  it('previews private Developer Rights proof images and exposes attachment and ticket cleanup actions', async () => {
    const ticket = {
      id: 'ticket-1',
      name: '[Developer Rights - Claim]',
      email: 'dev@studio.example',
      type: 'complaint' as const,
      details: '[Developer Rights - Claim]\nGame Name: Neon Sprint',
      status: 'new' as const,
      created_at: '2026-12-25T00:00:00.000Z',
      proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      proof_image_url: 'https://storage.example/signed-proof',
    };
    mocks.dataProvider.listSupportTickets.mockResolvedValue([ticket]);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderDashboard('tickets');

    expect(await screen.findByRole('img', { name: 'Ownership proof screenshot preview' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open full-size proof image' }).getAttribute('href')).toBe(ticket.proof_image_url);
    fireEvent.click(screen.getByRole('button', { name: 'Delete proof image' }));
    await waitFor(() => expect(mocks.dataProvider.deleteSupportTicketProof).toHaveBeenCalledWith(ticket.id));

    fireEvent.click(screen.getByRole('button', { name: 'Delete ticket' }));
    await waitFor(() => expect(mocks.dataProvider.deleteSupportTicket).toHaveBeenCalledWith(ticket.id));
    expect(confirmSpy).toHaveBeenCalled();
  });

  it('keeps proof deletion available when a signed preview URL cannot be created', async () => {
    mocks.dataProvider.listSupportTickets.mockResolvedValue([{
      id: 'ticket-2', name: '[Developer Rights - Removal]', email: 'dev@studio.example',
      type: 'complaint', details: 'Developer Rights', status: 'new', created_at: '2026-12-25T00:00:00.000Z',
      proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png', proof_image_url: null,
    }]);
    renderDashboard('tickets');

    expect(await screen.findByText('A secure preview link could not be created.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete proof image' })).toBeTruthy();
  });

  it('mounts the guest Submit Game page without a runtime error', async () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false, openAuthModal: vi.fn() });
    renderSmokePage(<SubmitGamePage />, '/submit-game');

    expect(await screen.findByRole('heading', { name: 'List your game in Developer Games' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mounts Explore and Navbar together without a runtime error', async () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false, openAuthModal: vi.fn(), signOut: vi.fn() });
    renderSmokePage(<><Navbar /><ExplorePage showHero={false} /></>, '/');

    expect(await screen.findByRole('main')).toBeTruthy();
    expect(screen.getByRole('link', { name: /PlayForge/i })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});