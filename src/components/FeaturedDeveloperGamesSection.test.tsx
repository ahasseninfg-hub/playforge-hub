// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { FeaturedDeveloperGamesSection } from './FeaturedDeveloperGamesSection';

const serviceMocks = vi.hoisted(() => ({ listActiveFeaturedDeveloperGames: vi.fn(), lang: 'en' as 'ar' | 'en' }));

vi.mock('../services/featuredDeveloperGamesService', () => serviceMocks);
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: serviceMocks.lang, t: serviceMocks.lang === 'ar' ? ar : en }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock('../services/gameSubmissionService', () => ({ listMyGameSubmissions: vi.fn().mockResolvedValue([]) }));
vi.mock('../services/featuredPromotionRequestService', () => ({ submitFeaturedPromotionRequest: vi.fn() }));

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
    serviceMocks.lang = 'en';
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
    expect(screen.getAllByText("Editor's Pick")).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Feature Your Game' })).toBeTruthy();
  });

  it('uses the mixed header and honest per-card badges when slots are sponsored or featured', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([
      { ...makeGame(1, 'Sponsored Game'), badge_type: 'sponsored' },
      { ...makeGame(2, 'Featured Game'), badge_type: 'featured' },
    ]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect(await screen.findByText('Developer Spotlight')).toBeTruthy();
    expect(screen.getByText('Sponsored')).toBeTruthy();
    expect(screen.getByText('Featured')).toBeTruthy();
  });

  it('opens the bilingual promotion form from the homepage CTA', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Feature Your Game' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Request a Homepage Spotlight' })).toBeTruthy();
    expect(screen.getByLabelText('Game title')).toBeTruthy();
  });

  it('opens the matching Arabic promotion CTA and form copy', async () => {
    serviceMocks.lang = 'ar';
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'أبرز لعبتك هنا' }));
    expect(screen.getByRole('heading', { name: 'طلب إبراز اللعبة في الرئيسية' })).toBeTruthy();
    expect(screen.getByLabelText('اسم اللعبة')).toBeTruthy();
  });

  it('shows a developer submission invitation when no slot is active', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect(await screen.findByText('No featured games are live right now.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Submit your game/ }).getAttribute('href')).toBe('/submit-game');
  });

  it('uses automatic bidi direction for titles, descriptions, and developer names in Arabic layouts', async () => {
    serviceMocks.lang = 'ar';
    serviceMocks.listActiveFeaturedDeveloperGames.mockResolvedValue([{
      ...makeGame(1, 'Valinor'),
      description: 'Explore a luminous world and discover its hidden paths.',
      developer_name: '@godisagirl',
    }]);
    render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect((await screen.findByRole('heading', { name: 'Valinor' })).getAttribute('dir')).toBe('auto');
    expect(screen.getByText('Explore a luminous world and discover its hidden paths.').getAttribute('dir')).toBe('auto');
    const developer = screen.getByText('@godisagirl');
    expect(developer.tagName.toLowerCase()).toBe('bdi');
    expect(developer.getAttribute('dir')).toBe('auto');
  });

  it('refreshes featured card metadata and cover when the homepage regains focus', async () => {
    serviceMocks.listActiveFeaturedDeveloperGames
      .mockResolvedValueOnce([makeGame(1, 'Original Title')])
      .mockResolvedValueOnce([{
        ...makeGame(1, 'Latest Live Title'),
        description: 'Latest live description.',
        developer_name: 'Latest Studio',
        cover_image_url: 'https://images.example.com/latest.webp?pfh=updated',
      }]);
    const { container } = render(<MemoryRouter><FeaturedDeveloperGamesSection /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Original Title' })).toBeTruthy();
    act(() => window.dispatchEvent(new Event('focus')));

    expect(await screen.findByRole('heading', { name: 'Latest Live Title' })).toBeTruthy();
    expect(screen.getByText('Latest live description.')).toBeTruthy();
    expect(screen.getByText('Latest Studio')).toBeTruthy();
    expect(container.querySelector('img')?.getAttribute('src')).toContain('latest.webp?pfh=updated');
  });
});