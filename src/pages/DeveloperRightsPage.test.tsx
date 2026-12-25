// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { DeveloperRightsPage } from './DeveloperRightsPage';

const mocks = vi.hoisted(() => ({
  user: null as { username: string } | null,
  submit: vi.fn(),
  uploadProof: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('../services/developerRightsService', () => ({ submitDeveloperRightsRequest: mocks.submit, uploadDeveloperRightsProof: mocks.uploadProof }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('playforge_lang', 'en');
  mocks.user = { username: 'hail' };
  mocks.submit.mockReset().mockResolvedValue(undefined);
  mocks.uploadProof.mockReset().mockResolvedValue('proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png');
  mocks.showToast.mockReset();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:ownership-proof') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});
afterEach(cleanup);

describe('DeveloperRightsPage', () => {
  it('prefills details-page context and submits a guest-or-account request through the inbox RPC service', async () => {
    render(
      <MemoryRouter initialEntries={['/developer-rights?game=Neon%20Sprint&game_url=https%3A%2F%2Fplayforgehub.me%2Fgame%2Fneon-sprint&submission_id=4a9ad7e7-9be7-48d0-9080-3d4c37eaed22']}>
        <LanguageProvider><DeveloperRightsPage /></LanguageProvider>
      </MemoryRouter>,
    );

    expect((screen.getByLabelText(/Game name or PlayForge Hub game URL/i) as HTMLInputElement).value).toBe('Neon Sprint');
    expect(screen.getByText('https://playforgehub.me/game/neon-sprint')).toBeTruthy();
    expect(screen.getByText('4a9ad7e7-9be7-48d0-9080-3d4c37eaed22')).toBeTruthy();
    const username = screen.getByLabelText(/PlayForge Hub account username/i) as HTMLInputElement;
    expect(username.value).toBe('@hail');
    expect(username.getAttribute('dir')).toBe('ltr');

    fireEvent.change(screen.getByLabelText(/Official contact email/i), { target: { value: 'Dev@Studio.example' } });
    fireEvent.change(screen.getByLabelText('Ownership proof screenshot'), { target: { files: [new File(['image'], 'dashboard.png', { type: 'image/png' })] } });
    expect(await screen.findByRole('img', { name: 'Ownership proof screenshot preview' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Extra link or short note/i), { target: { value: 'https://studio.example/neon-sprint' } });
    fireEvent.change(screen.getByLabelText(/Additional notes/i), { target: { value: 'Please update the credit.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(mocks.uploadProof).toHaveBeenCalledWith(expect.objectContaining({ name: 'dashboard.png', type: 'image/png' })));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledWith(expect.objectContaining({
      p_game_name_or_url: 'Neon Sprint',
      p_game_page_url: 'https://playforgehub.me/game/neon-sprint',
      p_submission_id: '4a9ad7e7-9be7-48d0-9080-3d4c37eaed22',
      p_requested_action: 'claim',
      p_playforge_username: '@hail',
      p_contact_email: 'dev@studio.example',
      p_ownership_proof: 'https://studio.example/neon-sprint',
      p_proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
    })));
    expect(await screen.findByText('Review typically takes 24–48 hours. We’ll contact you using the official email you provided.')).toBeTruthy();
  });

  it('does not upload a screenshot when the honeypot is filled or the selected file type is invalid', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/developer-rights']}>
        <LanguageProvider><DeveloperRightsPage /></LanguageProvider>
      </MemoryRouter>,
    );
    const proofInput = screen.getByLabelText('Ownership proof screenshot');
    fireEvent.change(proofInput, { target: { files: [new File(['not an image'], 'proof.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText('Unsupported file type. Choose PNG, JPEG, or WebP.')).toBeTruthy();
    fireEvent.change(proofInput, { target: { files: [new File(['image'], 'proof.png', { type: 'image/png' })] } });
    const honeypot = container.querySelector<HTMLInputElement>('input[autocomplete="off"]');
    expect(honeypot).not.toBeNull();
    fireEvent.change(honeypot!, { target: { value: 'automated submission' } });
    fireEvent.change(screen.getByLabelText(/Official contact email/i), { target: { value: 'dev@studio.example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(mocks.uploadProof).not.toHaveBeenCalled());
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it('uses the full PlayForge Hub name and exact screenshot guidance in Arabic', () => {
    localStorage.setItem('playforge_lang', 'ar');
    render(
      <MemoryRouter initialEntries={['/developer-rights']}>
        <LanguageProvider><DeveloperRightsPage /></LanguageProvider>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/اسم اللعبة أو رابط صفحة PlayForge Hub/i)).toBeTruthy();
    expect(screen.getByText('كيف تلتقط صورة إثبات الملكية بأمان؟')).toBeTruthy();
    expect(screen.getByText('Steam: لقطة مقصوصة تُظهر اسم اللعبة داخل الشريط العلوي في Steamworks.')).toBeTruthy();
    expect(screen.getByText(/هذه الصورة سرّية تماماً لمراجعة الإدارة فقط، ولا تُنشر على الموقع، وتُحذف بعد انتهاء المراجعة/)).toBeTruthy();
  });
});