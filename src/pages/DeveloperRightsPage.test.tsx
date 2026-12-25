// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { DeveloperRightsPage } from './DeveloperRightsPage';

const mocks = vi.hoisted(() => ({
  user: null as { username: string } | null,
  submit: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('../services/developerRightsService', () => ({ submitDeveloperRightsRequest: mocks.submit }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('playforge_lang', 'en');
  mocks.user = { username: 'hail' };
  mocks.submit.mockReset().mockResolvedValue(undefined);
  mocks.showToast.mockReset();
});
afterEach(cleanup);

describe('DeveloperRightsPage', () => {
  it('prefills details-page context and submits a guest-or-account request through the inbox RPC service', async () => {
    render(
      <MemoryRouter initialEntries={['/developer-rights?game=Neon%20Sprint&game_url=https%3A%2F%2Fplayforgehub.me%2Fgame%2Fneon-sprint&submission_id=4a9ad7e7-9be7-48d0-9080-3d4c37eaed22']}>
        <LanguageProvider><DeveloperRightsPage /></LanguageProvider>
      </MemoryRouter>,
    );

    expect((screen.getByLabelText(/Game name or PlayForge game URL/i) as HTMLInputElement).value).toBe('Neon Sprint');
    expect(screen.getByText('https://playforgehub.me/game/neon-sprint')).toBeTruthy();
    expect(screen.getByText('4a9ad7e7-9be7-48d0-9080-3d4c37eaed22')).toBeTruthy();
    const username = screen.getByLabelText(/PlayForge account username/i) as HTMLInputElement;
    expect(username.value).toBe('@hail');
    expect(username.getAttribute('dir')).toBe('ltr');

    fireEvent.change(screen.getByLabelText(/Official contact email/i), { target: { value: 'Dev@Studio.example' } });
    fireEvent.change(screen.getByLabelText(/Quick ownership proof/i), { target: { value: 'https://studio.example/neon-sprint' } });
    fireEvent.change(screen.getByLabelText(/Additional notes/i), { target: { value: 'Please update the credit.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({
      p_game_name_or_url: 'Neon Sprint',
      p_game_page_url: 'https://playforgehub.me/game/neon-sprint',
      p_submission_id: '4a9ad7e7-9be7-48d0-9080-3d4c37eaed22',
      p_requested_action: 'claim',
      p_playforge_username: '@hail',
      p_contact_email: 'dev@studio.example',
    })));
    expect(await screen.findByText('Review typically takes 24–48 hours. We’ll contact you using the official email you provided.')).toBeTruthy();
  });
});