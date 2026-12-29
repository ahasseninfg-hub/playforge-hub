// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { PromoteGameForm } from './PromoteGameForm';

const serviceMocks = vi.hoisted(() => ({ submitFeaturedPromotionRequest: vi.fn(), listMyGameSubmissions: vi.fn() }));
const authMocks = vi.hoisted(() => ({ user: null as { id: string } | null, openAuthModal: vi.fn() }));
const languageMocks = vi.hoisted(() => ({ lang: 'en' as 'ar' | 'en' }));

vi.mock('../services/featuredPromotionRequestService', () => ({ submitFeaturedPromotionRequest: serviceMocks.submitFeaturedPromotionRequest }));
vi.mock('../services/gameSubmissionService', () => ({ listMyGameSubmissions: serviceMocks.listMyGameSubmissions }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: authMocks.user, openAuthModal: authMocks.openAuthModal }) }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: languageMocks.lang, t: languageMocks.lang === 'ar' ? ar : en }) }));

describe('PromoteGameForm', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    authMocks.user = null;
    languageMocks.lang = 'en';
  });

  it('prefills a valid developer game from route query parameters', () => {
    render(<MemoryRouter initialEntries={['/promote?submissionId=123e4567-e89b-12d3-a456-426614174000&title=Star%20Trail&url=https%3A%2F%2Fwww.playforgehub.me%2Fgame%2Fstar-trail']}><PromoteGameForm /></MemoryRouter>);

    expect(screen.getByLabelText('Game title')).toHaveProperty('value', 'Star Trail');
    expect(screen.getByLabelText('Game or official page URL')).toHaveProperty('value', 'https://www.playforgehub.me/game/star-trail');
  });

  it('keeps the form visible but blocks guests and offers sign-in and game-submission links', () => {
    render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(screen.getByLabelText('Game title')).toBeTruthy();
    expect(screen.getByText('Please sign in and add your game first in "Submit Your Game" before requesting promotion.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Submit Your Game' }).getAttribute('href')).toBe('/submit-game');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(authMocks.openAuthModal).toHaveBeenCalled();
    expect(serviceMocks.submitFeaturedPromotionRequest).not.toHaveBeenCalled();
  });

  it('shows the pending-game explanation and does not submit before publication', async () => {
    authMocks.user = { id: 'developer-1' };
    serviceMocks.listMyGameSubmissions.mockResolvedValue([{ id: 'pending-1', status: 'pending' }]);
    render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);

    expect(await screen.findByText('Your game is currently under review. You can request promotion once it is approved and published on the site.')).toBeTruthy();
    expect(serviceMocks.submitFeaturedPromotionRequest).not.toHaveBeenCalled();
  });

  it('blocks signed-in developers who have no added games and links them to game submission', async () => {
    authMocks.user = { id: 'developer-2' };
    serviceMocks.listMyGameSubmissions.mockResolvedValue([]);
    render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);

    expect(await screen.findByText('You need to add your game first in "Submit Your Game" before requesting promotion.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Submit Your Game' }).getAttribute('href')).toBe('/submit-game');
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(serviceMocks.submitFeaturedPromotionRequest).not.toHaveBeenCalled();
  });

  it('renders the Arabic request form copy for RTL visitors', () => {
    languageMocks.lang = 'ar';
    render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);

    expect(screen.getByRole('heading', { name: 'طلب إبراز اللعبة في الرئيسية' })).toBeTruthy();
    expect(screen.getByLabelText('اسم اللعبة')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'طلب ظهور مجاني' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إرسال الطلب' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '7 أيام' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '14 يوماً' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '30 يوماً' })).toBeTruthy();
  });

  it('defaults to cross-promo and updates the linked helper caption for each request type', () => {
    render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);

    const crossPromoButton = screen.getByRole('button', { name: en.promote.requestTypes.cross_promo });
    expect(crossPromoButton.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(en.promote.requestTypeDescriptions.cross_promo)).toBeTruthy();
    expect(screen.getByRole('group', { name: en.promote.requestType }).getAttribute('aria-describedby')).toBe('promote-request-type-description');

    fireEvent.click(screen.getByRole('button', { name: en.promote.requestTypes.sponsored }));
    expect(screen.getByText(en.promote.requestTypeDescriptions.sponsored)).toBeTruthy();
    expect(screen.queryByText(en.promote.requestTypeDescriptions.cross_promo)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: en.promote.requestTypes.community_feature }));
    expect(screen.getByText(en.promote.requestTypeDescriptions.community_feature)).toBeTruthy();
    expect(screen.queryByText(en.promote.requestTypeDescriptions.sponsored)).toBeNull();
    expect(ar.adminFeaturedGames.requestTypes.community_feature).toBe('طلب ظهور مجاني');
    expect(en.adminFeaturedGames.requestTypes.community_feature).toBe('Free Feature Request');
  });

  it('pretends success for a filled honeypot without calling the submission RPC', () => {
    const { container } = render(<MemoryRouter><PromoteGameForm /></MemoryRouter>);
    fireEvent.change(container.querySelector('input[name="website"]')!, { target: { value: 'spam' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(screen.getByText('Request received')).toBeTruthy();
    expect(serviceMocks.submitFeaturedPromotionRequest).not.toHaveBeenCalled();
  });

  it('submits the selected fields and confirms success', async () => {
    authMocks.user = { id: 'developer-1' };
    serviceMocks.listMyGameSubmissions.mockResolvedValue([{
      id: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Star Trail',
      status: 'approved',
      published_route: '/game/star-trail',
    }]);
    serviceMocks.submitFeaturedPromotionRequest.mockResolvedValue({ id: 'request-1', created_at: new Date().toISOString() });
    render(<MemoryRouter initialEntries={['/promote?submissionId=123e4567-e89b-12d3-a456-426614174000&title=Star%20Trail&url=https%3A%2F%2Fwww.playforgehub.me%2Fgame%2Fstar-trail']}><PromoteGameForm /></MemoryRouter>);
    await waitFor(() => expect((screen.getByLabelText(en.promote.signedInGames) as HTMLSelectElement).value).toBe('123e4567-e89b-12d3-a456-426614174000'));
    fireEvent.change(screen.getByLabelText('Contact detail'), { target: { value: 'dev@studio.example' } });
    fireEvent.change(screen.getByPlaceholderText('Share any useful context for reviewing your request.'), { target: { value: 'Please consider our launch timing.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(serviceMocks.submitFeaturedPromotionRequest).toHaveBeenCalledWith(expect.objectContaining({
      gameTitle: 'Star Trail',
      submissionId: '123e4567-e89b-12d3-a456-426614174000',
      requestType: 'cross_promo',
      durationDays: 7,
      contactValue: 'dev@studio.example',
      language: 'en',
    })));
    expect(await screen.findByText('Request received')).toBeTruthy();
  });
});