// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameSubmission } from '../../types';
import { en } from '../../i18n/en';
import { GameSubmissionsAdminPanel } from './GameSubmissionsAdminPanel';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  update: vi.fn(),
  preview: vi.fn(),
  send: vi.fn(),
  saveManagedGame: vi.fn(),
  audit: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin-id' } }) }));
vi.mock('../../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: en }) }));
vi.mock('../../services/supabaseClient', () => ({ supabase: null }));
vi.mock('../../services/gameSubmissionService', () => ({
  getSubmissionRoute: (_platform: string, slug: string) => `/game/${slug}`,
  listGameSubmissionsForReview: mocks.list,
  updateGameSubmission: mocks.update,
}));
vi.mock('../../services/featuredDeveloperGamesService', () => ({
  previewGameSubmissionEmail: mocks.preview,
  sendGameSubmissionEmail: mocks.send,
}));
vi.mock('../../services/dataProvider', () => ({ dataProvider: {
  listCatalogGamesForAdmin: vi.fn().mockResolvedValue([]),
  listOfficialPcGamesForAdmin: vi.fn().mockResolvedValue([]),
  listMobileGamesForAdmin: vi.fn().mockResolvedValue([]),
  saveManagedGame: mocks.saveManagedGame,
} }));
vi.mock('../../services/adminAuditService', () => ({ logAdminActivity: mocks.audit }));
vi.mock('../../utils/gameSubmission', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/gameSubmission')>();
  return { ...actual, validateGameSubmission: vi.fn(() => null) };
});
vi.mock('../../hooks/useFormImagePaste', () => ({ useFormImagePaste: () => ({
  handleFormPaste: vi.fn(),
  selectTarget: vi.fn(),
}) }));

const pendingSubmission: GameSubmission = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  user_id: 'developer-id',
  developer_name: 'Indie House',
  contact_email: 'dev@example.com',
  platform: 'web',
  title: 'Star Trail',
  description: 'A short puzzle game.',
  genre: 'Puzzle',
  tags: ['puzzle'],
  game_url: 'https://games.example.com/play',
  cover_image_url: 'https://images.example.com/cover.jpg',
  platform_meta: {},
  status: 'pending',
  review_note: null,
  reviewed_by: null,
  reviewed_at: null,
  published_game_id: null,
  published_route: null,
  email_notification_status: 'pending',
  created_at: '2026-12-22T00:00:00.000Z',
  updated_at: '2026-12-22T00:00:00.000Z',
};

const mobileWebSubmission: GameSubmission = {
  ...pendingSubmission,
  platform: 'mobile',
  title: 'BeamRun',
  developer_name: 'CoderGenius72',
  description: 'Think fast and move quickly in this fast-paced arcade game.',
  genre: 'Arcade',
  game_url: 'https://codergenius72.itch.io/beamrun',
  platform_meta: {
    mode: 'mobile_web',
    mobileOs: 'Mobile Web',
    rating: 4.5,
    pricing: 'free',
    title_ar: 'BeamRun',
    developer: 'CoderGenius72',
    platforms: ['mobile_web'],
    summary_ar: 'غير قابلة للعب باللغة العربية',
    summary_en: 'Think fast and move quickly.',
    officialLinks: { webPlay: 'https://codergenius72.itch.io/beamrun' },
    controls: [
      { key: 'Touch', action: 'Move', actionAr: 'التصويب والتفاعل' },
      { key: 'WASD / Arrows', action: 'Move', actionAr: 'الحركة' },
    ],
    difficulty: 'Variable',
    estimated_duration: '5-10 min',
  },
};

function renderPanel(isArabic = false) {
  return render(<MemoryRouter><GameSubmissionsAdminPanel
    isArabic={isArabic}
    isOwner={false}
    scopes={{ manage_web_games: true, manage_pc_games: true, manage_mobile_games: true, manage_game_submissions: false, manage_featured_games: false, manage_hero_placements: false, send_developer_emails: false, manage_complaints: false, manage_announcements: false, manage_settings: false }}
    onPendingCountChange={vi.fn()}
    showToast={vi.fn()}
  /></MemoryRouter>);
}

describe('Game Submissions email composer', () => {
  beforeEach(() => {
    mocks.list.mockResolvedValue([pendingSubmission]);
    mocks.update.mockImplementation(async (id: string, updates: Partial<GameSubmission>) => ({ ...pendingSubmission, ...updates, id }));
    mocks.saveManagedGame.mockResolvedValue({ id: 'managed-star-trail' });
    mocks.preview.mockResolvedValue({
      subject: 'Star Trail review update', body: 'Hello developer.', bodyBeforeNote: 'Hello developer.\n',
      bodyAfterNote: '\nRegards.', editableNote: 'Please use the official link.', aiPolished: true, fallbackUsed: false,
    });
    mocks.send.mockResolvedValue({ emailSent: true, emailStatus: 'sent', aiPolished: true });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the shared composer checked by default on approval and isolates the PC count in RTL', async () => {
    renderPanel(true);
    await screen.findByText('Star Trail');

    const pcFilter = screen.getByRole('button', { name: /ألعاب PC/ });
    expect(within(pcFilter).getByText('0').getAttribute('dir')).toBe('ltr');
    fireEvent.click(screen.getByRole('button', { name: 'قبول ونشر' }));

    const emailToggle = await screen.findByRole('checkbox', { name: en.adminFeaturedGames.sendNotification });
    expect((emailToggle as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('button', { name: en.adminFeaturedGames.polishPreview })).toBeTruthy();
    expect(screen.getByText('0 / 500')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.adminSubmissionEmail.approve }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(pendingSubmission.id, expect.objectContaining({ status: 'approved' })));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
      submissionId: pendingSubmission.id, platform: 'web', decision: 'approved', language: 'en', skipEmail: false,
    })));
    expect(mocks.update.mock.invocationCallOrder[0]).toBeLessThan(mocks.send.mock.invocationCallOrder[0]);
  });

  it('shows a safe database reason when publishing a mobile web game is rejected', async () => {
    const showToast = vi.fn();
    mocks.list.mockResolvedValueOnce([mobileWebSubmission]);
    mocks.saveManagedGame.mockRejectedValueOnce({
      code: 'P0001',
      message: 'Mobile web play URLs must use a verified official game domain.',
    });
    render(<MemoryRouter><GameSubmissionsAdminPanel
      isArabic={false}
      isOwner={false}
      scopes={{ manage_web_games: false, manage_pc_games: false, manage_mobile_games: true, manage_game_submissions: false, manage_featured_games: false, manage_hero_placements: false, send_developer_emails: false, manage_complaints: false, manage_announcements: false, manage_settings: false }}
      onPendingCountChange={vi.fn()}
      showToast={showToast}
    /></MemoryRouter>);

    await screen.findByText('BeamRun');
    fireEvent.click(screen.getByRole('button', { name: 'Approve & Publish' }));
    fireEvent.click(screen.getByRole('button', { name: en.adminSubmissionEmail.approve }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining('Mobile web play URLs must use a verified official game domain.'),
      'error',
    ));
  });

  it('defaults the composer to Arabic when the game submission contains Arabic text', async () => {
    const arabicSubmission = { ...pendingSubmission, title: 'مغامرة النجوم', description: 'لعبة ألغاز قصيرة' };
    mocks.list.mockResolvedValueOnce([arabicSubmission]);
    renderPanel(true);
    await screen.findByText('مغامرة النجوم');
    fireEvent.click(screen.getByRole('button', { name: /قبول ونشر/ }));
    const arabicLanguageButton = await screen.findByRole('button', { name: en.adminFeaturedGames.arabic });
    expect(arabicLanguageButton.getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps rejection reason in the database, previews the email note, and does not roll back the saved decision on email failure', async () => {
    const showToast = vi.fn();
    render(<MemoryRouter><GameSubmissionsAdminPanel
      isArabic={false} isOwner={false} scopes={{ manage_web_games: true, manage_pc_games: false, manage_mobile_games: false, manage_game_submissions: false, manage_featured_games: false, manage_hero_placements: false, send_developer_emails: false, manage_complaints: false, manage_announcements: false, manage_settings: false }}
      onPendingCountChange={vi.fn()} showToast={showToast}
    /></MemoryRouter>);
    await screen.findByText('Star Trail');
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByLabelText(/Saved review reason/), { target: { value: 'Use the official link.' } });
    fireEvent.change(screen.getByPlaceholderText(en.adminFeaturedGames.customNotePlaceholder), { target: { value: 'Thanks for your work.' } });
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.polishPreview }));

    await waitFor(() => expect(mocks.preview).toHaveBeenCalledWith(expect.objectContaining({
      decision: 'rejected', reviewNote: 'Use the official link.', customNote: 'Thanks for your work.', language: 'en',
    })));
    await screen.findByDisplayValue('Star Trail review update');
    mocks.send.mockResolvedValueOnce({ emailSent: false, emailStatus: 'failed', emailError: 'provider_network_error', aiPolished: false });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm rejection' }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(pendingSubmission.id, expect.objectContaining({ status: 'rejected', review_note: 'Use the official link.' })));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
      submissionId: pendingSubmission.id, decision: 'rejected', preparedNote: 'Please use the official link.', customNote: 'Thanks for your work.',
    })));
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('The review decision was saved, but the developer email was not sent.'), 'error');
  });

  it('opens the shared composer for an already-approved game and lets admins skip a resend', async () => {
    const approved: GameSubmission = { ...pendingSubmission, status: 'approved', reviewed_by: 'admin-id', published_route: '/game/star-trail' };
    mocks.list.mockResolvedValueOnce([approved]);
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Approved/ }));
    await screen.findByText('Star Trail');
    fireEvent.click(await screen.findByRole('button', { name: 'Send / Resend Email' }));

    const emailToggle = await screen.findByRole('checkbox', { name: en.adminFeaturedGames.sendNotification });
    expect((emailToggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(emailToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Save without sending' }));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
      submissionId: approved.id, decision: 'approved', skipEmail: true,
    })));
  });
});