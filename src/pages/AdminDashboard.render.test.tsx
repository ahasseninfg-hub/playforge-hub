// @vitest-environment jsdom

import React from 'react';
import { fireEvent, render, screen, waitFor, cleanup, within, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { MobileBottomNav } from '../components/MobileBottomNav';
import { AdminDashboard } from './AdminDashboard';
import { ExplorePage } from './ExplorePage';
import { FreeGamesPage } from './FreeGamesPage';
import { SubmitGamePage } from './SubmitGamePage';

const mocks = vi.hoisted(() => {
  const resolvedArray = () => vi.fn().mockResolvedValue([]);
  const realtimeHandlers: Array<{ table: string; callback: () => void }> = [];
  const channel = {
    on(_event: string, filter: { table?: string }, callback: () => void) {
      if (filter.table) realtimeHandlers.push({ table: filter.table, callback });
      return channel;
    },
    subscribe() { return channel; },
  };
  return {
    useAuth: vi.fn(),
    useSiteSettings: vi.fn(),
    useToast: vi.fn(),
    showToast: vi.fn(),
    dataProvider: {
      getAdminAccess: vi.fn(),
      listExternalGames: resolvedArray(),
      listCatalogGamesForAdmin: resolvedArray(),
      listOfficialPcGamesForAdmin: resolvedArray(),
      listAdminUsers: resolvedArray(),
      updateAdminPermissions: vi.fn().mockResolvedValue(undefined),
      listSiteSettings: resolvedArray(),
      getCurrentAdminEmail: vi.fn().mockResolvedValue('owner@example.com'),
      listSupportTickets: resolvedArray(),
      deleteSupportTicketProof: vi.fn().mockResolvedValue(undefined),
      deleteSupportTicket: vi.fn().mockResolvedValue(undefined),
      listVisibleOfficialPcGames: resolvedArray(),
      approveDeveloperRightsClaim: vi.fn().mockResolvedValue(undefined),
      approveDeveloperRightsRemoval: vi.fn().mockResolvedValue(undefined),
      rejectDeveloperRightsRequest: vi.fn().mockResolvedValue(undefined),
      listMobileGamesForAdmin: resolvedArray(),
      listDeveloperGamesForAdmin: resolvedArray(),
      uploadAdminGameAsset: vi.fn(),
    },
    countPendingGameSubmissions: vi.fn().mockResolvedValue(0),
    countNewFeaturedPromotionRequestsForAdmin: vi.fn().mockResolvedValue(0),
    listGameSubmissionsForReview: vi.fn().mockResolvedValue([]),
    listSubmissionReferralSourcesForAdmin: vi.fn().mockResolvedValue({ sources: [], available: true }),
    getBuiltInMobileGameCatalog: vi.fn().mockResolvedValue([]),
    sendDeveloperRightsDecisionEmail: vi.fn().mockResolvedValue({ sent: true, emailStatus: 'sent' }),
    previewSupportTicketReply: vi.fn(),
    sendSupportTicketReply: vi.fn(),
    triggerSeoRebuild: vi.fn(),
    realtimeHandlers,
    channel,
    supabase: {
      channel: vi.fn(() => channel),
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
vi.mock('../services/developerRightsAdminService', () => ({
  sendDeveloperRightsDecisionEmail: mocks.sendDeveloperRightsDecisionEmail,
}));
vi.mock('../services/supportTicketReplyService', () => ({
  previewSupportTicketReply: mocks.previewSupportTicketReply,
  sendSupportTicketReply: mocks.sendSupportTicketReply,
}));
vi.mock('../services/gameSubmissionService', () => ({
  countPendingGameSubmissions: mocks.countPendingGameSubmissions,
  listDeveloperPublishedGames: vi.fn().mockResolvedValue([]),
  listGameSubmissionsForReview: mocks.listGameSubmissionsForReview,
  listSubmissionReferralSourcesForAdmin: mocks.listSubmissionReferralSourcesForAdmin,
  getSubmissionRoute: (platform: string, slug: string) => `/${platform}/${slug}`,
  updateGameSubmission: vi.fn(),
}));
vi.mock('../services/featuredPromotionRequestService', () => ({
  FEATURED_PROMOTION_REQUESTS_CHANGED: 'playforge:featured-promotion-requests-changed',
  countNewFeaturedPromotionRequestsForAdmin: mocks.countNewFeaturedPromotionRequestsForAdmin,
  listFeaturedPromotionRequestsForAdmin: vi.fn().mockResolvedValue([]),
  updateFeaturedPromotionRequestForAdmin: vi.fn().mockResolvedValue(undefined),
  notifyFeaturedPromotionRequestsChanged: vi.fn(),
  previewPromotionDecisionEmail: vi.fn(),
  sendPromotionDecisionEmail: vi.fn(),
  recordPromotionDecisionEmailFailure: vi.fn(),
}));
vi.mock('../services/mobileGameService', () => ({
  clearMobileGameCatalogCache: vi.fn(),
  getBuiltInMobileGameCatalog: mocks.getBuiltInMobileGameCatalog,
}));
vi.mock('../services/freeGamesService', () => ({
  getCachedFreeGamesData: vi.fn().mockReturnValue(null),
  getFreeGamesData: vi.fn().mockResolvedValue({
    updatedAt: new Date(0).toISOString(),
    liveGiveaways: [],
    upcomingFreebies: [],
    freeToPlayPc: [],
    sources: { gamerpower: { status: 'ok' }, epic: { status: 'ok' }, freetogame: { status: 'ok' } },
  }),
}));
vi.mock('../services/heroCatalogService', () => ({ listLiveHeroCatalogGames: vi.fn().mockResolvedValue([]) }));
vi.mock('../services/featuredDeveloperGamesService', () => ({ listActiveFeaturedDeveloperGames: vi.fn().mockResolvedValue([]) }));
vi.mock('../hooks/useGameHeroPlacements', () => ({ useGameHeroPlacements: () => ({ placements: [] }) }));
vi.mock('../services/developerEmailService', () => ({
  listDeveloperEmailRecipients: vi.fn().mockResolvedValue([]),
  listDeveloperEmailLogs: vi.fn().mockResolvedValue([]),
  polishDeveloperEmailDraft: vi.fn(),
  sendDeveloperOutreach: vi.fn(),
}));
vi.mock('../services/seoRebuildService', () => ({ triggerSeoRebuild: mocks.triggerSeoRebuild }));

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
  manage_featured_games: true,
  manage_hero_placements: true,
  send_developer_emails: true,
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
    mocks.showToast.mockClear();
    mocks.useToast.mockReturnValue({ showToast: mocks.showToast });
    mocks.dataProvider.getAdminAccess.mockResolvedValue(access);
    for (const method of [
      'listCatalogGamesForAdmin', 'listOfficialPcGamesForAdmin', 'listAdminUsers',
      'listSiteSettings', 'listSupportTickets', 'listMobileGamesForAdmin',
    ] as const) mocks.dataProvider[method].mockResolvedValue([]);
    mocks.dataProvider.getCurrentAdminEmail.mockResolvedValue('owner@example.com');
    mocks.countNewFeaturedPromotionRequestsForAdmin.mockResolvedValue(0);
    mocks.realtimeHandlers.length = 0;
    mocks.sendDeveloperRightsDecisionEmail.mockResolvedValue({ sent: true, emailStatus: 'sent' });
    mocks.previewSupportTicketReply.mockResolvedValue({ subject: 'Re: Support request', bodyText: 'Thank you for contacting PlayForge Hub.' });
    mocks.sendSupportTicketReply.mockResolvedValue({ recipientEmail: 'contact@example.com' });
    mocks.triggerSeoRebuild.mockResolvedValue({ triggered: false, reason: 'DEPLOY_HOOK_NOT_CONFIGURED' });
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
    ['developer-games', 'Developer Games Catalog'],
    ['featured-games', 'Featured Developer Games (5 Homepage Slots)'],
    ['developer-email', 'Developer Email'],
  ])('renders the authenticated owner dashboard on the %s tab without an ErrorBoundary fallback', async (tab, heading) => {
    renderDashboard(tab);

    expect(await screen.findByRole('heading', { name: 'PlayForge Administration' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(mocks.dataProvider.getAdminAccess).toHaveBeenCalled());
    fireEvent.click(screen.getAllByRole('button', { name: 'Game Submissions' })[0]);
    expect(await screen.findByRole('heading', { name: 'Game Submission Review' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('loads the featured promotion pending badge on mount and refreshes it after request changes', async () => {
    mocks.countNewFeaturedPromotionRequestsForAdmin.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    renderDashboard('featured-games');

    expect(await screen.findByLabelText('1 new promotion requests')).toBeTruthy();
    expect(mocks.countNewFeaturedPromotionRequestsForAdmin).toHaveBeenCalled();
    act(() => window.dispatchEvent(new Event('playforge:featured-promotion-requests-changed')));
    await waitFor(() => expect(screen.queryByLabelText('1 new promotion requests')).toBeNull());
  });

  it('does not request the promotion badge count from users without featured-game access', async () => {
    mocks.dataProvider.getAdminAccess.mockResolvedValue({
      ...access,
      isOwner: false,
      scopes: { ...scopes, manage_featured_games: false },
    });
    renderDashboard('games');

    expect(await screen.findByRole('heading', { name: 'Web Arcade catalog' })).toBeTruthy();
    expect(mocks.countNewFeaturedPromotionRequestsForAdmin).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Featured Games/ })).toBeNull();
  });

  it('offers the manual SEO rebuild from Site Settings and reports configured or missing-hook results', async () => {
    renderDashboard('settings');
    const rebuild = await screen.findByRole('button', { name: 'Rebuild SEO Pages Now' });
    fireEvent.click(rebuild);
    await waitFor(() => expect(mocks.triggerSeoRebuild).toHaveBeenCalledWith({ reason: 'manual', force: true }));
    const hookSetting = ['VERCEL', 'DEPLOY', 'HOOK', 'URL'].join('_');
    expect(mocks.showToast).toHaveBeenCalledWith(expect.stringContaining(`${hookSetting} is not configured`), 'error');

    mocks.triggerSeoRebuild.mockResolvedValueOnce({ triggered: true, jobId: 'vercel-job' });
    fireEvent.click(rebuild);
    await waitFor(() => expect(mocks.showToast).toHaveBeenCalledWith('Rebuild request sent to Vercel.', 'success'));
  });

  it('shows Developer Games beside Game Submissions only for catalog managers', async () => {
    renderDashboard('submissions');
    const developerTab = await screen.findByRole('button', { name: 'Developer Games' });
    expect(developerTab.className).toContain('min-w-max');
    expect(developerTab.className).toContain('shrink-0');
    expect(developerTab.parentElement?.className).toContain('overflow-x-auto');
    fireEvent.click(developerTab);
    expect(await screen.findByRole('heading', { name: 'Developer Games Catalog' })).toBeTruthy();

    cleanup();
    mocks.dataProvider.getAdminAccess.mockResolvedValue({
      ...access,
      isOwner: false,
      scopes: {
        ...scopes,
        manage_web_games: false,
        manage_pc_games: false,
        manage_mobile_games: false,
        manage_game_submissions: false,
      },
      permissions: { can_add_games: false, can_edit_games: false, can_delete_games: false, can_manage_settings: false, can_manage_tickets: false },
    });
    renderDashboard('developer-games');
    await screen.findByRole('heading', { name: 'PlayForge Administration' });
    expect(screen.queryByRole('button', { name: 'Developer Games' })).toBeNull();
  });

  it('hides the Developer Email tab from delegated moderators until its dedicated scope is granted', async () => {
    mocks.dataProvider.getAdminAccess.mockResolvedValue({
      ...access,
      isOwner: false,
      scopes: { ...scopes, send_developer_emails: false },
      permissions: { can_add_games: false, can_edit_games: false, can_delete_games: false, can_manage_settings: false, can_manage_tickets: false },
    });
    renderDashboard('games');
    await screen.findByRole('heading', { name: 'PlayForge Administration' });
    expect(screen.queryByRole('button', { name: 'Developer Email' })).toBeNull();

    cleanup();
    mocks.dataProvider.getAdminAccess.mockResolvedValue({
      ...access,
      isOwner: false,
      scopes: { ...scopes, send_developer_emails: true },
    });
    renderDashboard('developer-email');
    expect(await screen.findByRole('heading', { name: 'Developer Email' })).toBeTruthy();
    expect(await screen.findByText(/Developer replies arrive at playforgehub@playforgehub.me/)).toBeTruthy();
  });

  it('lets the owner grant the independent Hero placements scope to a moderator', async () => {
    const moderator = {
      email: 'moderator@example.com',
      role: 'moderator',
      permissions: { can_add_games: false, can_edit_games: false, can_delete_games: false, can_manage_settings: false, can_manage_tickets: false },
      scopes: {
        manage_web_games: false,
        manage_pc_games: false,
        manage_mobile_games: false,
        manage_game_submissions: false,
        manage_featured_games: false,
        manage_hero_placements: false,
        send_developer_emails: false,
        manage_complaints: false,
        manage_announcements: false,
        manage_settings: false,
      },
    };
    mocks.dataProvider.listAdminUsers.mockResolvedValue([moderator]);
    renderDashboard('ownership');

    fireEvent.click(await screen.findByRole('button', { name: 'Edit permissions moderator@example.com' }));
    const heroScope = screen.getByRole('checkbox', { name: /Customize Hero placements/ }) as HTMLInputElement;
    fireEvent.click(heroScope);
    fireEvent.click(screen.getByRole('button', { name: 'Save permissions' }));

    await waitFor(() => expect(mocks.dataProvider.updateAdminPermissions).toHaveBeenCalledWith(
      'moderator@example.com',
      expect.objectContaining({ can_add_games: false, can_edit_games: false }),
      expect.objectContaining({ manage_hero_placements: true }),
    ));
  });

  it('omits retired Radar admin tabs and help copy and falls back from an old tab to Web Arcade', async () => {
    const oldTabView = renderDashboard('ai-hub');

    expect(await screen.findByRole('heading', { name: 'Web Arcade catalog' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'AI Hub' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Radar Bot' })).toBeNull();
    expect(screen.queryByText(/AI Offers & News|Radar Bot|GitHub Student Pack|عروض وأخبار AI|رادار البوت|حزمة الطلاب/i)).toBeNull();

    oldTabView.unmount();
    renderDashboard('guide');
    expect(await screen.findByRole('heading', { name: 'PlayForge Administration' })).toBeTruthy();
    expect(screen.queryByText(/AI Offers & News|Radar Bot|GitHub Student Pack|عروض وأخبار AI|رادار البوت|حزمة الطلاب/i)).toBeNull();
  });

  it('shows the all-game-submissions visibility scope in moderator settings', async () => {
    renderDashboard('ownership');

    expect(await screen.findByLabelText('View all game submissions')).toBeTruthy();
    expect(screen.getByText('Shows submissions from every platform; editing, review, and publishing still require the matching platform scope.')).toBeTruthy();
  });

  it('shows the explicit send-only Developer Email permission in Ownership & Admins', async () => {
    renderDashboard('ownership');

    expect(await screen.findByLabelText('Developer Email (Send Outbox)')).toBeTruthy();
    expect(screen.getByText('Allows accessing the Developer Email tab, sending emails from the platform, and viewing the sent log (no edit/delete access to games or logs).')).toBeTruthy();
  });

  it('previews private Developer Rights proof images and exposes attachment and ticket cleanup actions', async () => {
    const ticket = {
      id: 'ticket-1',
      name: '[Developer Rights - Claim]',
      email: 'dev@studio.example',
      type: 'complaint' as const,
      details: '[Developer Rights - Claim]\nGame Name/PlayForge Hub URL: Neon Sprint\nPlayForge Hub Page URL: https://www.playforgehub.me/game/neon-sprint\nSubmission ID: 4a9ad7e7-9be7-48d0-9080-3d4c37eaed22\nPlayForge Hub Username: @neondev\nOfficial Contact Email: dev@studio.example',
      status: 'new' as const,
      created_at: '2026-12-25T00:00:00.000Z',
      proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      proof_image_url: 'https://storage.example/signed-proof',
    };
    mocks.dataProvider.listSupportTickets.mockResolvedValue([ticket]);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderDashboard('tickets');

    expect(await screen.findByRole('img', { name: 'Ownership proof screenshot preview' })).toBeTruthy();
    expect(screen.getByText('Neon Sprint')).toBeTruthy();
    expect(screen.getByText('4a9ad7e7-9be7-48d0-9080-3d4c37eaed22')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Game Page' }).getAttribute('href')).toBe('https://www.playforgehub.me/game/neon-sprint');
    expect(screen.queryByText(ticket.details)).toBeNull();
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

  it('opens the support reply composer inline without launching mailto or sending on click', async () => {
    mocks.dataProvider.listSupportTickets.mockResolvedValue([{
      id: 'ticket-reply', name: 'Lantern Dynasty team', email: 'contact@example.com', type: 'maintenance',
      details: 'Lantern Dynasty team. Please help us with our account.', status: 'new', created_at: '2026-12-25T00:00:00.000Z',
    }]);
    renderDashboard('tickets');

    const replyButton = await screen.findByRole('button', { name: 'Reply by email' });
    fireEvent.click(replyButton);

    expect(await screen.findByRole('heading', { name: 'Reply via Email' })).toBeTruthy();
    expect(screen.getByText('Lantern Dynasty team. Please help us with our account.').getAttribute('dir')).toBe('auto');
    expect(screen.getByRole('button', { name: 'English (EN)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText('contact@example.com').some((email) => email.getAttribute('dir') === 'ltr')).toBe(true);
    expect(replyButton.closest('article')?.querySelector('time')?.getAttribute('dir')).toBe('ltr');
    expect(screen.queryByRole('link', { name: 'Reply by email' })).toBeNull();
    expect(mocks.previewSupportTicketReply).not.toHaveBeenCalled();
    expect(mocks.sendSupportTicketReply).not.toHaveBeenCalled();
    expect(replyButton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Reply via Email' })).toBeNull();
  });

  it('loads the new-ticket tab badge immediately and refreshes it from support-ticket realtime events', async () => {
    mocks.dataProvider.listSupportTickets.mockResolvedValue([
      {
        id: 'ticket-new', name: null, email: 'dev@studio.example', type: 'complaint',
        details: 'Regular ticket details', status: 'new', created_at: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 'ticket-processed', name: null, email: 'other@example.com', type: 'complaint',
        details: 'Already processed', status: 'processed', created_at: '2026-12-24T00:00:00.000Z',
      },
    ]);
    renderDashboard('games');

    expect(await screen.findByLabelText('1 new ticket')).toBeTruthy();
    mocks.dataProvider.listSupportTickets.mockResolvedValue([{
      id: 'ticket-processed', name: null, email: 'other@example.com', type: 'complaint',
      details: 'Already processed', status: 'processed', created_at: '2026-12-24T00:00:00.000Z',
    }]);
    const supportTicketsHandler = mocks.realtimeHandlers.find((handler) => handler.table === 'support_tickets')?.callback;
    expect(supportTicketsHandler).toBeTruthy();
    await act(async () => { supportTicketsHandler?.(); });
    await waitFor(() => expect(screen.queryByLabelText('1 new ticket')).toBeNull());
  });

  it('approves a Developer Rights claim transactionally, deletes the proof, and sends the existing email notification', async () => {
    const ticket = {
      id: 'ticket-claim', name: '[Developer Rights - Claim]', email: 'dev@studio.example', type: 'complaint' as const,
      details: '[Developer Rights - Claim]\nGame Name/URL: Neon Sprint\nSubmission ID: 4a9ad7e7-9be7-48d0-9080-3d4c37eaed22\nPlayForge Hub Username: @neondev',
      status: 'new' as const, created_at: '2026-12-25T00:00:00.000Z',
      proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
    };
    mocks.dataProvider.listSupportTickets.mockResolvedValue([ticket]);
    renderDashboard('tickets');

    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Transfer Ownership' }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByPlaceholderText('@username') as HTMLInputElement).value).toBe('@neondev');
    fireEvent.change(within(dialog).getByPlaceholderText('@username'), { target: { value: '@newowner' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve & Transfer Ownership' }));

    await waitFor(() => expect(mocks.dataProvider.approveDeveloperRightsClaim).toHaveBeenCalledWith('ticket-claim', '@newowner', ''));
    expect(mocks.dataProvider.deleteSupportTicketProof).toHaveBeenCalledWith('ticket-claim');
    expect(mocks.sendDeveloperRightsDecisionEmail).toHaveBeenCalledWith('ticket-claim', 'claim');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('wires removal approval and reject-with-reason to their RPCs and the existing email sender', async () => {
    const removalTicket = {
      id: 'ticket-remove', name: '[Developer Rights - Removal]', email: 'dev@studio.example', type: 'complaint' as const,
      details: '[Developer Rights - Removal]\nGame Name/URL: Orbit Racer\nSubmission ID: 4a9ad7e7-9be7-48d0-9080-3d4c37eaed22',
      status: 'new' as const, created_at: '2026-12-25T00:00:00.000Z',
    };
    mocks.dataProvider.listSupportTickets.mockResolvedValue([removalTicket]);
    const view = renderDashboard('tickets');
    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Remove Game' }));
    const removalDialog = await screen.findByRole('dialog');
    fireEvent.click(within(removalDialog).getByRole('button', { name: 'Approve & Remove Game' }));
    await waitFor(() => expect(mocks.dataProvider.approveDeveloperRightsRemoval).toHaveBeenCalledWith('ticket-remove', ''));
    expect(mocks.sendDeveloperRightsDecisionEmail).toHaveBeenCalledWith('ticket-remove', 'remove');

    view.unmount();
    mocks.dataProvider.listSupportTickets.mockResolvedValue([{ ...removalTicket, id: 'ticket-reject', name: '[Developer Rights - Claim]', details: '[Developer Rights - Claim]\nGame Name/URL: Orbit Racer' }]);
    renderDashboard('tickets');
    fireEvent.click(await screen.findByRole('button', { name: 'Reject Request' }));
    const rejectDialog = await screen.findByRole('dialog');
    fireEvent.click(within(rejectDialog).getByRole('button', { name: 'The screenshot is unclear; please send a clearer image.' }));
    fireEvent.click(within(rejectDialog).getByRole('button', { name: 'Confirm rejection' }));
    await waitFor(() => expect(mocks.dataProvider.rejectDeveloperRightsRequest).toHaveBeenCalledWith('ticket-reject', 'The screenshot is unclear; please send a clearer image.'));
    expect(mocks.sendDeveloperRightsDecisionEmail).toHaveBeenCalledWith('ticket-reject', 'reject');
  });

  it('shows a clear warning after the database decision succeeds but email delivery fails', async () => {
    const ticket = {
      id: 'ticket-mail-warning', name: '[Developer Rights - Removal]', email: 'dev@studio.example', type: 'complaint' as const,
      details: '[Developer Rights - Removal]\nGame Name/URL: Orbit Racer',
      status: 'new' as const, created_at: '2026-12-25T00:00:00.000Z',
    };
    mocks.dataProvider.listSupportTickets.mockResolvedValue([ticket]);
    mocks.sendDeveloperRightsDecisionEmail.mockResolvedValue({ sent: false, emailStatus: 'failed', errorCode: 'provider_temporarily_unavailable' });
    renderDashboard('tickets');

    fireEvent.click(await screen.findByRole('button', { name: 'Approve & Remove Game' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve & Remove Game' }));

    await waitFor(() => expect(mocks.dataProvider.approveDeveloperRightsRemoval).toHaveBeenCalledWith('ticket-mail-warning', ''));
    expect(mocks.sendDeveloperRightsDecisionEmail).toHaveBeenCalledWith('ticket-mail-warning', 'remove');
    expect(mocks.showToast).toHaveBeenCalledWith(expect.stringContaining('Action completed, but the email to dev@studio.example could not be sent.'), 'error');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('preserves newlines in standard complaint details', async () => {
    mocks.dataProvider.listSupportTickets.mockResolvedValue([{
      id: 'ticket-standard', name: null, email: 'user@example.com', type: 'complaint',
      details: 'First detail line\nSecond detail line', status: 'new', created_at: '2026-12-25T00:00:00.000Z',
    }]);
    renderDashboard('tickets');

    const details = await screen.findByText(/First detail line/);
    expect(details.textContent).toBe('First detail line\nSecond detail line');
    expect(details.className).toContain('whitespace-pre-line');
  });

  it('mounts the guest Submit Game page without a runtime error', async () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false, openAuthModal: vi.fn() });
    renderSmokePage(<SubmitGamePage />, '/submit-game');

    expect(await screen.findByRole('heading', { name: 'List your game in Developer Games' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mounts Explore and Navbar together without a runtime error', async () => {
    mocks.useAuth.mockReturnValue({ user: null, loading: false, openAuthModal: vi.fn(), signOut: vi.fn() });
    const publicView = renderSmokePage(<><Navbar /><ExplorePage showHero={false} /></>, '/');

    expect(await screen.findByRole('main')).toBeTruthy();
    expect(screen.getByRole('link', { name: /PlayForge/i })).toBeTruthy();
    expect(publicView.container.querySelector('a[href="/ai-radar"]')).toBeNull();
    expect(screen.queryByText(/AI Radar|GitHub Student Pack/i)).toBeNull();
    expect(screen.getByRole('link', { name: 'Free Games' })).toBeTruthy();

    const hamburger = publicView.container.querySelector('button[aria-controls="mobile-navigation-drawer"]');
    expect(hamburger).toBeTruthy();
    fireEvent.click(hamburger!);
    const mobileDrawer = screen.getByRole('navigation', { name: 'Mobile navigation' });
    expect(within(mobileDrawer).queryByText(/AI Radar|GitHub Student Pack/i)).toBeNull();
    expect(within(mobileDrawer).getByRole('link', { name: 'Free Games' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Search games, guides, creators...' }));
    const searchPalette = await screen.findByRole('dialog', { name: 'Search games, guides, creators...' });
    expect(searchPalette.querySelector('a[href^="/ai"]')).toBeNull();
    expect(within(searchPalette).queryByText(/AI Radar|GitHub Student Pack/i)).toBeNull();

    publicView.unmount();
    const bottomNav = renderSmokePage(<MobileBottomNav pathname="/" lang="en" />);
    const quickNavigation = screen.getByRole('navigation', { name: 'Quick navigation' });
    expect(within(quickNavigation).getAllByRole('link')).toHaveLength(4);
    expect(within(quickNavigation).getByRole('link', { name: 'Free Games' })).toBeTruthy();
    expect(within(quickNavigation).queryByText(/AI Radar/i)).toBeNull();

    bottomNav.unmount();
    const footer = renderSmokePage(<Footer />);
    expect(screen.getByRole('link', { name: 'Free Games' })).toBeTruthy();
    expect(screen.queryByText(/AI Radar|GitHub Student Pack/i)).toBeNull();
    footer.unmount();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the Free Games page and its existing giveaway entry intact', async () => {
    renderSmokePage(<FreeGamesPage />, '/free-games');

    expect(await screen.findByRole('heading', { name: 'Free Games' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Free Now/ })).toBeTruthy();
    expect(screen.queryByText(/AI Radar|GitHub Student Pack/i)).toBeNull();
  });

  it('omits retired Radar entries from Arabic desktop/mobile navigation and the mobile bottom bar', () => {
    localStorage.setItem('playforge_lang', 'ar');
    mocks.useAuth.mockReturnValue({ user: null, loading: false, openAuthModal: vi.fn(), signOut: vi.fn() });
    const navbar = renderSmokePage(<Navbar />, '/');

    expect(navbar.container.querySelector('a[href="/ai-radar"]')).toBeNull();
    expect(navbar.container.querySelector('a[href="/free-games"]')).toBeTruthy();
    expect(screen.queryByText(/رادار AI|عروض وأخبار AI|عروض AI وحزمة الطلاب/)).toBeNull();

    fireEvent.click(navbar.container.querySelector('button[aria-controls="mobile-navigation-drawer"]')!);
    const drawer = screen.getByRole('navigation', { name: 'قائمة التنقل' });
    expect(within(drawer).queryByText(/رادار AI|عروض وأخبار AI|عروض AI وحزمة الطلاب/)).toBeNull();
    expect(within(drawer).getByRole('link', { name: 'ألعاب مجانية' })).toBeTruthy();

    navbar.unmount();
    renderSmokePage(<MobileBottomNav pathname="/" lang="ar" />);
    const bottomNavigation = screen.getByRole('navigation', { name: 'تنقل سريع' });
    expect(within(bottomNavigation).getAllByRole('link')).toHaveLength(4);
    expect(within(bottomNavigation).queryByText(/رادار AI/)).toBeNull();
  });
});