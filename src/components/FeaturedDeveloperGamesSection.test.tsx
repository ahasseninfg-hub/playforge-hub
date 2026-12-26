// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { en } from '../i18n/en';
import { FeaturedDeveloperGamesSection } from './FeaturedDeveloperGamesSection';

const serviceMocks = vi.hoisted(() => ({ listActiveFeaturedDeveloperGames: vi.fn() }));

vi.mock('../services/featuredDeveloperGamesService', () => serviceMocks);
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: en }) }));

function makeGame(slotNumber: number, title: string, expiresAt: string | null = null) {
  const now = Date.now();
  return {
    slot_number: slotNumber,
    submission_id: `submission-${slotNumber}`,
    title,
    description: `${title} description`,
    developer_name: 'Indie Studio',
    genre: 'Puzzle',
    platform: 'web',
    cover_image_url: '',
    published_route: `/game/${title.toLowerCase().replace(/ /g, '-')}`,
    starts_at: new Date(now - 60_000).toISOString(),
    expires_at: expiresAt,
  };
}

describe('FeaturedDeveloperGamesSection', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders up to five active, non-expired developer games on the homepage', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([
      makeGame(1, 'Studio Game 1'),
      makeGame(2, 'Studio Game 2'),
      makeGame(3, 'Studio Game 3'),
      makeGame(4, 'Studio Game 4'),
      makeGame(5, 'Studio Game 5'),
      makeGame(6, 'Expired Spotlight', new Date(Date.now() - 60_000).toISOString()),
    ]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Featured Developer Games' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Studio Game 5')).toBeTruthy());
    expect(screen.queryByText('Expired Spotlight')).toBeNull();
    expect(screen.getAllByRole('link', { name: /^Open Studio Game/ })).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Explore Developer Games' }).getAttribute('href')).toBe('/developer-games');
  });

  it('shows a developer submission invitation when no slot is active', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect(await screen.findByText('No featured games are live right now.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Submit your game/ }).getAttribute('href')).toBe('/submit-game');
  });
});