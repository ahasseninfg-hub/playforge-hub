// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { FeaturedDeveloperGamesAdminPanel } from './FeaturedDeveloperGamesAdminPanel';

const serviceMocks = vi.hoisted(() => ({
  listFeaturedDeveloperGameSlotsForAdmin: vi.fn(),
  listApprovedFeaturedDeveloperGameCandidates: vi.fn(),
  saveFeaturedDeveloperGameSlot: vi.fn(),
  removeFeaturedDeveloperGameSlot: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({ showToast: vi.fn() }));

vi.mock('../../services/featuredDeveloperGamesService', () => serviceMocks);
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

describe('FeaturedDeveloperGamesAdminPanel', () => {
  beforeEach(() => {
    serviceMocks.listFeaturedDeveloperGameSlotsForAdmin.mockResolvedValue([slotA]);
    serviceMocks.listApprovedFeaturedDeveloperGameCandidates.mockResolvedValue([gameA, gameB]);
    serviceMocks.saveFeaturedDeveloperGameSlot.mockResolvedValue(undefined);
    serviceMocks.removeFeaturedDeveloperGameSlot.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders five slots, filters approved games, prevents duplicates, and saves a permanent slot', async () => {
    render(<FeaturedDeveloperGamesAdminPanel userId="admin-1" />);

    expect(await screen.findByText('Slot 5')).toBeTruthy();
    expect(await screen.findByText('Star Trail')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Add Game/ })[0]);
    expect(await screen.findByRole('dialog')).toBeTruthy();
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
    }));
    expect(toastMocks.showToast).toHaveBeenCalledWith('Featured game slot saved.', 'success');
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