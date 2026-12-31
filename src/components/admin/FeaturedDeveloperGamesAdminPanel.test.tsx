// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { FeaturedDeveloperGamesAdminPanel } from './FeaturedDeveloperGamesAdminPanel';

const serviceMocks = vi.hoisted(() => ({
  listFeaturedDeveloperGameSlotsForAdmin: vi.fn(),
  listApprovedFeaturedDeveloperGameCandidates: vi.fn(),
  saveFeaturedDeveloperGameSlot: vi.fn(),
  removeFeaturedDeveloperGameSlot: vi.fn(),
  previewFeaturedDeveloperGameEmail: vi.fn(),
  sendFeaturedDeveloperGameEmail: vi.fn(),
  listFeaturedPromotionRequestsForAdmin: vi.fn(),
  updateFeaturedPromotionRequestForAdmin: vi.fn(),
  notifyFeaturedPromotionRequestsChanged: vi.fn(),
  previewPromotionDecisionEmail: vi.fn(),
  sendPromotionDecisionEmail: vi.fn(),
  recordPromotionDecisionEmailFailure: vi.fn(),
  listFeaturedSlotAnalytics: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({ showToast: vi.fn() }));

vi.mock('../../services/featuredDeveloperGamesService', () => serviceMocks);
vi.mock('../../services/featuredPromotionRequestService', () => ({
  listFeaturedPromotionRequestsForAdmin: serviceMocks.listFeaturedPromotionRequestsForAdmin,
  updateFeaturedPromotionRequestForAdmin: serviceMocks.updateFeaturedPromotionRequestForAdmin,
  notifyFeaturedPromotionRequestsChanged: serviceMocks.notifyFeaturedPromotionRequestsChanged,
  previewPromotionDecisionEmail: serviceMocks.previewPromotionDecisionEmail,
  sendPromotionDecisionEmail: serviceMocks.sendPromotionDecisionEmail,
  recordPromotionDecisionEmailFailure: serviceMocks.recordPromotionDecisionEmailFailure,
}));
vi.mock('../../services/featuredSlotAnalyticsService', () => ({
  listFeaturedSlotAnalytics: serviceMocks.listFeaturedSlotAnalytics,
  isFeaturedSlotAnalyticsMigrationMissing: (error: unknown) => Boolean(error && typeof error === 'object' && 'code' in error && ['PGRST205', '42P01', '42703'].includes(String((error as { code: unknown }).code))),
}));
vi.mock('../../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: en }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => toastMocks }));

const gameA = {
  submission_id: 'submission-a', title: 'Star Trail', description: 'A star puzzle.', developer_name: 'Indie House',
  genre: 'Puzzle', platform: 'web', cover_image_url: '', published_route: '/game/star-trail',
};
const gameB = {
  submission_id: 'submission-b', title: 'Pocket Racer', description: 'A mobile racer.', developer_name: 'Studio B',
  genre: 'Racing', platform: 'mobile', cover_image_url: '', published_route: '/mobile-games/pocket-racer',
};
const slotA = {
  slot_number: 2, submission_id: gameA.submission_id, starts_at: new Date(Date.now() - 60_000).toISOString(),
  expires_at: null, title: gameA.title, description: gameA.description, developer_name: gameA.developer_name,
  genre: gameA.genre, platform: gameA.platform, cover_image_url: '', published_route: gameA.published_route,
};
const slotB = {
  ...slotA, slot_number: 3, submission_id: gameB.submission_id, title: gameB.title,
  description: gameB.description, developer_name: gameB.developer_name, genre: gameB.genre,
  platform: gameB.platform, published_route: gameB.published_route,
};
const promotionRequest = {
  id: 'request-1', user_id: 'developer-1', submission_id: gameB.submission_id,
  game_title: gameB.title, game_url: 'https://studio.example.com/pocket-racer', request_type: 'cross_promo' as const,
  duration_days: 14 as const, budget_offer: null, contact_channel: 'email' as const, contact_value: 'dev@studio.example',
  notes: 'Please consider a launch partnership.', language: 'en' as const, status: 'new' as const, admin_notes: null,
  last_notified_at: null, last_notification_status: null, last_notification_language: null,
  last_notification_decision: null, last_notification_error: null,
  created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
};

describe('FeaturedDeveloperGamesAdminPanel', () => {
  beforeEach(() => {
    serviceMocks.listFeaturedDeveloperGameSlotsForAdmin.mockResolvedValue([slotA]);
    serviceMocks.listApprovedFeaturedDeveloperGameCandidates.mockResolvedValue([gameA, gameB]);
    serviceMocks.saveFeaturedDeveloperGameSlot.mockResolvedValue(undefined);
    serviceMocks.removeFeaturedDeveloperGameSlot.mockResolvedValue(undefined);
    serviceMocks.previewFeaturedDeveloperGameEmail.mockResolvedValue({
      subject: 'Star Trail featured on PlayForge Hub',
      body: 'Hello developer. Thanks for your work.',
      bodyBeforeNote: 'Hello developer.\n',
      bodyAfterNote: '\nWarm regards.',
      editableNote: 'Thanks for your work.',
      aiPolished: true,
      fallbackUsed: false,
    });
    serviceMocks.sendFeaturedDeveloperGameEmail.mockResolvedValue({ emailSent: true, emailStatus: 'sent', aiPolished: true });
    serviceMocks.listFeaturedPromotionRequestsForAdmin.mockResolvedValue([]);
    serviceMocks.updateFeaturedPromotionRequestForAdmin.mockResolvedValue(undefined);
    serviceMocks.previewPromotionDecisionEmail.mockResolvedValue({
      subject: 'An update for Pocket Racer',
      body: 'Hello. The request is accepted.',
      bodyBeforeNote: 'Hello.\n',
      bodyAfterNote: '\nRegards.',
      editableNote: 'The request is accepted.',
      aiPolished: true,
      fallbackUsed: false,
      recipientEmail: 'dev@studio.example',
      replyTo: 'playforgehub@playforgehub.me',
    });
    serviceMocks.sendPromotionDecisionEmail.mockResolvedValue({ emailSent: true, emailStatus: 'sent', logged: true, notificationStatusSaved: true });
    serviceMocks.recordPromotionDecisionEmailFailure.mockResolvedValue(undefined);
    serviceMocks.listFeaturedSlotAnalytics.mockResolvedValue([]);
  });

  it('keeps the existing two sub-tabs and adds Click Analytics as the third tab', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['Active Slots (5)', 'Promotion Requests', 'Click Analytics']);
    fireEvent.click(tabs[2]);
    expect(await screen.findByText('Tracking is live; no events yet')).toBeTruthy();
    expect(serviceMocks.listFeaturedSlotAnalytics).toHaveBeenCalled();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('renders five slots, filters approved games, prevents duplicates, and saves a permanent slot', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    expect(await screen.findByText('Slot 5')).toBeTruthy();
    expect(await screen.findByText('Star Trail')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Add Game/ })[0]);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Studio B' } });
    expect(await screen.findByText('Pocket Racer')).toBeTruthy();
    expect(within(screen.getByRole('dialog')).queryByText('Star Trail')).toBeNull();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(await screen.findByText('Already in slot #2')).toBeTruthy();
    const pocketRacer = screen.getByText('Pocket Racer').closest('button');
    expect(pocketRacer).toBeTruthy();
    fireEvent.click(pocketRacer!);
    fireEvent.click(screen.getByRole('button', { name: 'No expiry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(serviceMocks.saveFeaturedDeveloperGameSlot).toHaveBeenCalledWith({
      slotNumber: 1,
      submissionId: 'submission-b',
      expiresAt: null,
      userId: 'admin-1',
      badgeType: 'editorial',
    }));
    expect(toastMocks.showToast).toHaveBeenCalledWith('Featured game slot saved.', 'success');
  });

  it('filters and updates promotion requests, copies contacts, and prefills a requested game in its slot editor', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
    serviceMocks.listFeaturedPromotionRequestsForAdmin.mockResolvedValue([promotionRequest]);
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    fireEvent.click(await screen.findByRole('tab', { name: /Promotion Requests/ }));
    expect(await screen.findByText('Pocket Racer')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open game link' }).getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText('Published game on PlayForge Hub')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open game page' }).getAttribute('href')).toBe('https://www.playforgehub.me/mobile-games/pocket-racer');
    fireEvent.click(screen.getByRole('button', { name: /Copy/ }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('dev@studio.example'));

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'reviewing' } });
    fireEvent.change(screen.getByLabelText('Internal admin notes'), { target: { value: 'Reviewed for next slot.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save status internally only' }));
    await waitFor(() => expect(serviceMocks.updateFeaturedPromotionRequestForAdmin).toHaveBeenCalledWith({
      id: 'request-1', status: 'reviewing', adminNotes: 'Reviewed for next slot.',
    }));

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'accepted' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Active Slots' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText('Pocket Racer').length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('button', { name: 'Featured' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(serviceMocks.saveFeaturedDeveloperGameSlot).toHaveBeenCalledWith(expect.objectContaining({
      slotNumber: 1,
      submissionId: gameB.submission_id,
      userId: 'admin-1',
      badgeType: 'featured',
    })));
  });

  it('previews a decision email without sending and sends only after the decision is saved', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    serviceMocks.listFeaturedPromotionRequestsForAdmin.mockResolvedValue([promotionRequest]);
    serviceMocks.previewPromotionDecisionEmail.mockResolvedValue({
      subject: 'An update for Pocket Racer',
      body: 'Hello.\nThe request has been accepted.',
      bodyBeforeNote: 'Hello.\n',
      bodyAfterNote: '\nRegards.',
      editableNote: 'The request has been accepted.',
      aiPolished: true,
      fallbackUsed: false,
      recipientEmail: 'dev@studio.example',
      replyTo: 'playforgehub@playforgehub.me',
    });
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    fireEvent.click(await screen.findByRole('tab', { name: /Promotion Requests/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'accepted' } });
    fireEvent.click(screen.getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }));
    fireEvent.change(screen.getByPlaceholderText(en.adminFeaturedGames.customNotePlaceholder), { target: { value: 'Please confirm your linked game.' } });
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.polishPreview }));

    expect(await screen.findByDisplayValue('An update for Pocket Racer')).toBeTruthy();
    expect(screen.getAllByText('dev@studio.example').length).toBeGreaterThan(0);
    expect(screen.getAllByText('playforgehub@playforgehub.me').length).toBeGreaterThan(0);
    expect(serviceMocks.previewPromotionDecisionEmail).toHaveBeenCalledWith({
      requestId: 'request-1', decision: 'accepted', language: 'en', customNote: 'Please confirm your linked game.',
    });
    expect(serviceMocks.sendPromotionDecisionEmail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore original note' }));
    expect(screen.getByLabelText(en.adminFeaturedGames.editPreviewNote)).toHaveProperty('value', 'Please confirm your linked game.');

    fireEvent.click(screen.getByRole('button', { name: 'Save decision and email the developer' }));
    await waitFor(() => expect(serviceMocks.sendPromotionDecisionEmail).toHaveBeenCalledWith(expect.objectContaining({
      requestId: 'request-1', decision: 'accepted', language: 'en',
      preparedNote: 'Please confirm your linked game.', noteAiPolished: false,
    })));
    expect(confirm).toHaveBeenCalled();
    expect(serviceMocks.updateFeaturedPromotionRequestForAdmin).toHaveBeenCalledWith({ id: 'request-1', status: 'accepted', adminNotes: '' });
    expect(serviceMocks.updateFeaturedPromotionRequestForAdmin.mock.invocationCallOrder[0]).toBeLessThan(serviceMocks.sendPromotionDecisionEmail.mock.invocationCallOrder[0]);
    expect(toastMocks.showToast).toHaveBeenCalledWith(en.adminFeaturedGames.decisionSavedEmailSent, 'success');
  });

  it('keeps an accepted/rejected decision saved and displays retry guidance when email delivery fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    serviceMocks.listFeaturedPromotionRequestsForAdmin.mockResolvedValue([promotionRequest]);
    serviceMocks.sendPromotionDecisionEmail.mockResolvedValue({
      emailSent: false, emailStatus: 'failed', error: 'provider_temporarily_unavailable', logged: true, notificationStatusSaved: true,
    });
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    fireEvent.click(await screen.findByRole('tab', { name: /Promotion Requests/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'declined' } });
    fireEvent.click(screen.getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }));
    fireEvent.click(screen.getByRole('button', { name: 'Save decision and email the developer' }));

    await waitFor(() => expect(serviceMocks.updateFeaturedPromotionRequestForAdmin).toHaveBeenCalledWith({ id: 'request-1', status: 'declined', adminNotes: '' }));
    await waitFor(() => expect(serviceMocks.sendPromotionDecisionEmail).toHaveBeenCalledWith(expect.objectContaining({ requestId: 'request-1', decision: 'declined' })));
    expect(await screen.findByText(/Email delivery failed/)).toBeTruthy();
    expect(toastMocks.showToast).toHaveBeenCalledWith(expect.stringContaining('The decision was saved, but email delivery failed.'), 'error');
  });

  it('labels requests without a linked published game as legacy', async () => {
    serviceMocks.listFeaturedPromotionRequestsForAdmin.mockResolvedValue([{ ...promotionRequest, submission_id: null }]);
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Promotion Requests/ }));
    expect(await screen.findByText('Legacy request — no linked site game')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open game page' })).toBeNull();
  });

  it('refreshes featured slot cards and picker data when the admin returns to the tab', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    expect(await screen.findByText('Star Trail')).toBeTruthy();

    serviceMocks.listFeaturedDeveloperGameSlotsForAdmin.mockResolvedValue([{
      ...slotA,
      title: 'Updated Live Title',
      cover_image_url: 'https://images.example.com/updated-cover.jpg',
    }]);
    serviceMocks.listApprovedFeaturedDeveloperGameCandidates.mockResolvedValue([{
      ...gameA,
      title: 'Updated Live Title',
      cover_image_url: 'https://images.example.com/updated-cover.jpg',
    }]);
    act(() => window.dispatchEvent(new Event('focus')));

    expect(await screen.findByText('Updated Live Title')).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: /Add Game/ }))[0]);
    expect(await within(screen.getByRole('dialog')).findByText('Updated Live Title')).toBeTruthy();
  });

  it('previews and sends the selected language email after the slot save succeeds', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    fireEvent.click((await screen.findAllByRole('button', { name: /Add Game/ }))[0]);
    expect((screen.getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click((await screen.findByText('Pocket Racer')).closest('button')!);

    const englishButton = screen.getByRole('button', { name: en.adminFeaturedGames.english });
    expect(englishButton.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.arabic }));
    expect(screen.getByRole('button', { name: en.adminFeaturedGames.arabic }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByPlaceholderText(en.adminFeaturedGames.customNotePlaceholder), { target: { value: 'Thanks for building this.' } });
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.polishPreview }));

    expect(await screen.findByDisplayValue('Star Trail featured on PlayForge Hub')).toBeTruthy();
    expect(serviceMocks.previewFeaturedDeveloperGameEmail).toHaveBeenCalledWith(expect.objectContaining({
      submissionId: 'submission-b',
      slotNumber: 1,
      language: 'ar',
      customNote: 'Thanks for building this.',
    }));
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.save }));

    await waitFor(() => expect(serviceMocks.saveFeaturedDeveloperGameSlot).toHaveBeenCalled());
    await waitFor(() => expect(serviceMocks.sendFeaturedDeveloperGameEmail).toHaveBeenCalledWith({
      submissionId: 'submission-b',
      slotNumber: 1,
      language: 'ar',
      preparedNote: 'Thanks for your work.',
      noteAiPolished: true,
    }));
    expect(toastMocks.showToast).toHaveBeenCalledWith(en.adminFeaturedGames.emailSavedAi, 'success');
  });

  it('leaves notification disabled when the modal only changes a slot duration', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    const gameCard = (await screen.findByText('Star Trail')).closest('article');
    fireEvent.click(within(gameCard!).getByRole('button', { name: en.adminFeaturedGames.duration }));

    expect((screen.getByRole('checkbox', { name: en.adminFeaturedGames.sendNotification }) as HTMLInputElement).checked).toBe(false);
  });

  it('keeps the saved slot when email delivery fails and shows the preview fallback notice', async () => {
    serviceMocks.previewFeaturedDeveloperGameEmail.mockResolvedValue({
      subject: 'Star Trail featured on PlayForge Hub',
      body: 'Hello developer.',
      bodyBeforeNote: 'Hello developer.\n',
      bodyAfterNote: '\nWarm regards.',
      editableNote: '',
      aiPolished: false,
      fallbackUsed: true,
    });
    serviceMocks.sendFeaturedDeveloperGameEmail.mockResolvedValue({
      emailSent: false, emailStatus: 'skipped_not_configured', emailError: 'resend_not_configured', aiPolished: false,
    });
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    fireEvent.click((await screen.findAllByRole('button', { name: /Add Game/ }))[0]);
    fireEvent.click((await screen.findByText('Pocket Racer')).closest('button')!);
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.polishPreview }));

    expect(await screen.findByText(en.adminFeaturedGames.aiFallback)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.save }));

    await waitFor(() => expect(serviceMocks.saveFeaturedDeveloperGameSlot).toHaveBeenCalled());
    await waitFor(() => expect(toastMocks.showToast).toHaveBeenCalledWith(
      `${en.adminFeaturedGames.emailWarning} ${en.adminFeaturedGames.emailErrorNotConfigured}`,
      'error',
    ));
    expect(serviceMocks.sendFeaturedDeveloperGameEmail).toHaveBeenCalled();
  });

  it('shows safe database diagnostics and both HTTP statuses instead of blaming email configuration', async () => {
    const failure = Object.assign(new Error('FEATURED_GAMES_SCOPE_REQUIRED'), {
      code: 'FEATURED_SLOT_LOOKUP_FAILED',
      httpStatus: 503,
      upstreamStatus: 403,
      upstreamCode: '42501',
    });
    serviceMocks.sendFeaturedDeveloperGameEmail.mockRejectedValue(failure);
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    fireEvent.click((await screen.findAllByRole('button', { name: /Add Game/ }))[0]);
    fireEvent.click((await screen.findByText('Pocket Racer')).closest('button')!);
    fireEvent.click(screen.getByRole('button', { name: en.adminFeaturedGames.save }));

    await waitFor(() => expect(toastMocks.showToast).toHaveBeenCalledWith(
      expect.stringContaining('FEATURED_SLOT_LOOKUP_FAILED'),
      'error',
    ));
    expect(toastMocks.showToast).toHaveBeenCalledWith(expect.stringContaining('Supabase HTTP 403'), 'error');
    expect(toastMocks.showToast).toHaveBeenCalledWith(expect.stringContaining('DB code 42501'), 'error');
    expect(toastMocks.showToast).toHaveBeenCalledWith(expect.stringContaining('HTTP 503'), 'error');
    expect(toastMocks.showToast).not.toHaveBeenCalledWith(
      expect.stringContaining(en.adminFeaturedGames.emailErrorGeneric),
      'error',
    );
  });

  it('removes only the selected slot', async () => {
    serviceMocks.listFeaturedDeveloperGameSlotsForAdmin.mockResolvedValue([slotA, slotB]);
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);
    const starTrailCard = (await screen.findByText('Star Trail')).closest('article');
    expect(starTrailCard).toBeTruthy();
    fireEvent.click(within(starTrailCard!).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(serviceMocks.removeFeaturedDeveloperGameSlot).toHaveBeenCalledWith(2));
    expect(screen.getByText('Pocket Racer')).toBeTruthy();
    expect(toastMocks.showToast).toHaveBeenCalledWith('Featured game slot cleared.', 'success');
  });
});