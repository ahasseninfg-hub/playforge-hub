// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getContactEmail: vi.fn(),
  listMine: vi.fn(),
  submit: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'developer-id', display_name: 'Studio' }, openAuthModal: vi.fn() }) }));
vi.mock('../contexts/LanguageContext', async () => {
  const { en } = await import('../i18n/en');
  return { useLanguage: () => ({ lang: 'en', t: en }) };
});
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ showToast: mocks.showToast }) }));
vi.mock('../services/gameSubmissionService', () => ({
  getSubmissionContactEmail: mocks.getContactEmail,
  listMyGameSubmissions: mocks.listMine,
  submitGameSubmission: mocks.submit,
  uploadGameSubmissionCover: vi.fn(),
}));
vi.mock('../hooks/useFormImagePaste', () => ({ useFormImagePaste: () => ({ handleFormPaste: vi.fn(), selectTarget: vi.fn() }) }));
vi.mock('../components/SubmitGameGuide', () => ({ SubmitGameGuide: () => null }));

import { SubmitGamePage } from './SubmitGamePage';

function renderPage() {
  return render(<MemoryRouter><SubmitGamePage /></MemoryRouter>);
}

async function fillRequiredFields() {
  await screen.findByDisplayValue('dev@example.com');
  fireEvent.change(screen.getByLabelText('Game title'), { target: { value: 'Demo Game' } });
  fireEvent.change(screen.getByLabelText('Developer / Studio'), { target: { value: 'Indie Studio' } });
  fireEvent.change(screen.getByRole('textbox', { name: /Description/ }), { target: { value: 'A short and fun game description.' } });
  fireEvent.change(screen.getByLabelText('Official game URL (HTTPS)'), { target: { value: 'https://studio.example.com/game' } });
  fireEvent.change(screen.getByLabelText('Cover image URL (HTTPS)'), { target: { value: 'https://cdn.example.com/game-cover.jpg' } });
}

describe('SubmitGamePage referral source', () => {
  beforeEach(() => {
    mocks.getContactEmail.mockResolvedValue('dev@example.com');
    mocks.listMine.mockResolvedValue([]);
    mocks.submit.mockResolvedValue({
      submission: { id: 'submitted-1', title: 'Demo Game', status: 'pending', created_at: '2026-12-29T00:00:00.000Z' },
      referralSourceSaved: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders unified categories and allows clearing referral choices and sanitizing the custom single-line value', async () => {
    renderPage();
    const category = await screen.findByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
    expect(Array.from(category.options).map((option) => option.value)).toEqual([
      'action_adventure', 'arcade_casual', 'puzzle_brain', 'strategy_rpg', 'sports_racing',
    ]);
    expect(screen.getByText('Where did you hear about us? (Optional)')).toBeTruthy();

    const reddit = screen.getByRole('button', { name: 'Reddit' });
    fireEvent.click(reddit);
    expect(reddit.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(reddit);
    expect(reddit.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    const otherField = screen.getByPlaceholderText('Platform name (e.g., YouTube or X)') as HTMLInputElement;
    expect(otherField.type).toBe('text');
    expect(otherField.maxLength).toBe(60);
    fireEvent.change(otherField, { target: { value: ' YouTube\n Gaming ' } });
    expect(otherField.value).toBe('YouTube Gaming');
    expect(screen.getByText('14 / 60')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    expect(screen.queryByPlaceholderText('Platform name (e.g., YouTube or X)')).toBeNull();
  });

  it('submits normally when referral is skipped and persists a sanitized Other source when selected', async () => {
    const { unmount } = renderPage();
    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledOnce());
    expect(mocks.submit.mock.calls[0][0]).not.toHaveProperty('referral_source');

    unmount();
    mocks.submit.mockClear();
    renderPage();
    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    fireEvent.change(screen.getByPlaceholderText('Platform name (e.g., YouTube or X)'), { target: { value: '  YouTube \n Gaming  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledOnce());
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({ referral_source: 'other', referral_source_other: 'YouTube Gaming' });
  });
});