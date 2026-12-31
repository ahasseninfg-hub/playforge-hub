/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminDeveloperGame, GameSubmission, ManagedGame } from '../../types';

const mocks = vi.hoisted(() => ({
  listDeveloperGamesForAdmin: vi.fn(),
  saveManagedGame: vi.fn(),
  uploadAdminGameAsset: vi.fn(),
  listActiveFeaturedDeveloperGames: vi.fn(),
  getSubmissionContactEmail: vi.fn(),
  getSubmissionRoute: vi.fn(),
  submitGameSubmission: vi.fn(),
  updateGameSubmission: vi.fn(),
  triggerSeoRebuild: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin-user' } }) }));
vi.mock('../../services/dataProvider', () => ({ dataProvider: {
  listDeveloperGamesForAdmin: mocks.listDeveloperGamesForAdmin,
  saveManagedGame: mocks.saveManagedGame,
  uploadAdminGameAsset: mocks.uploadAdminGameAsset,
} }));
vi.mock('../../services/supabaseClient', () => ({ supabase: null, isSupabaseConfigured: true }));
vi.mock('../../services/featuredDeveloperGamesService', () => ({ listActiveFeaturedDeveloperGames: mocks.listActiveFeaturedDeveloperGames }));
vi.mock('../../services/gameSubmissionService', () => ({
  getSubmissionContactEmail: mocks.getSubmissionContactEmail,
  getSubmissionRoute: mocks.getSubmissionRoute,
  submitGameSubmission: mocks.submitGameSubmission,
  updateGameSubmission: mocks.updateGameSubmission,
}));
vi.mock('../../services/seoRebuildService', () => ({ triggerSeoRebuild: mocks.triggerSeoRebuild }));
vi.mock('../../hooks/useGameHeroPlacements', () => ({ useGameHeroPlacements: () => ({ placements: [] }) }));
vi.mock('../AdminCoverImageField', () => ({
  AdminCoverImageField: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => <label>Cover URL<input aria-label="Cover URL" value={value} onChange={(event) => onChange(event.target.value)} /></label>,
}));
vi.mock('./AdminCatalogIdentity', () => ({ AdminCatalogIdentity: ({ game }: { game: ManagedGame }) => <p>{game.title_en}</p> }));
vi.mock('./HeroPlacementBadges', () => ({ HeroPlacementBadges: () => null }));
vi.mock('./OptionalGameDetailsFields', () => ({ OptionalGameDetailsFields: () => null }));
vi.mock('../ResponsivePagination', () => ({ ResponsivePagination: () => null }));

import { DeveloperGamesAdminPanel } from './DeveloperGamesAdminPanel';

const game: ManagedGame = {
  id: 'managed-dev-1',
  catalog: 'web_arcade',
  slug: 'developer-game',
  title_en: 'Developer Web Game',
  title_ar: 'لعبة المطور',
  summary_en: 'English description',
  summary_ar: 'وصف عربي',
  genre: 'action_adventure',
  tags: ['action'],
  screenshots: [],
  rating: 4.5,
  play_url: 'https://game.example/play',
  cover_url: 'https://cdn.example/game.webp',
  featured_hero: false,
  hidden: false,
  allow_iframe: false,
  payload: { developerSubmissionId: 'submission-1', developer: 'Studio One', customField: 'keep' },
};

const submission: GameSubmission = {
  id: 'submission-1',
  user_id: 'developer-user',
  developer_name: 'Studio One',
  contact_email: 'dev@example.test',
  platform: 'web',
  title: 'Developer Web Game',
  description: 'English description',
  genre: 'action_adventure',
  tags: ['action'],
  game_url: 'https://game.example/play',
  cover_image_url: 'https://cdn.example/game.webp',
  platform_meta: { title_ar: 'لعبة المطور' },
  status: 'approved',
  review_note: null,
  reviewed_by: 'admin-user',
  reviewed_at: '2026-01-01T00:00:00.000Z',
  published_game_id: 'managed-dev-1',
  published_route: '/game/developer-game',
  email_notification_status: 'sent',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  referral_source: 'discord',
};

const entry: AdminDeveloperGame = {
  submission: { ...submission, profile_username: 'devone', profile_display_name: 'Studio One' },
  game,
};
const platformAccess = {
  web: { canAdd: true, canEdit: true },
  pc: { canAdd: true, canEdit: true },
  mobile: { canAdd: true, canEdit: true },
};
const showToast = vi.fn();

function renderPanel(path = '/forge-admin?tab=developer-games', access = platformAccess) {
  return render(<MemoryRouter initialEntries={[path]}><DeveloperGamesAdminPanel isArabic={false} platformAccess={access} showToast={showToast} /></MemoryRouter>);
}

describe('DeveloperGamesAdminPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listDeveloperGamesForAdmin.mockResolvedValue([entry]);
    mocks.listActiveFeaturedDeveloperGames.mockResolvedValue([]);
    mocks.saveManagedGame.mockImplementation(async (record: ManagedGame) => record);
    mocks.uploadAdminGameAsset.mockResolvedValue({ url: 'https://cdn.example/uploaded.webp' });
    mocks.getSubmissionContactEmail.mockResolvedValue('admin@example.test');
    mocks.getSubmissionRoute.mockImplementation((platform: string, slug: string) => `/${platform === 'pc' ? 'pc-game' : platform === 'mobile' ? 'mobile-games' : 'game'}/${slug}`);
    mocks.submitGameSubmission.mockImplementation(async (input: Partial<GameSubmission>) => ({
      referralSourceSaved: true,
      submission: {
        ...submission,
        ...input,
        id: 'submission-new',
        status: 'pending',
        reviewed_by: null,
        reviewed_at: null,
        published_game_id: null,
        published_route: null,
        created_at: '2026-01-02T00:00:00.000Z',
        updated_at: '2026-01-02T00:00:00.000Z',
      } as GameSubmission,
    }));
    mocks.updateGameSubmission.mockResolvedValue(undefined);
    mocks.triggerSeoRebuild.mockResolvedValue({ triggered: false, reason: 'DEPLOY_HOOK_NOT_CONFIGURED' });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('searches and filters only the provided developer-game list, including hidden entries', async () => {
    renderPanel();

    expect(await screen.findByText('Developer Web Game')).toBeTruthy();
    expect(screen.getByText('1 / 1')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Developer Games' }), { target: { value: 'Studio One' } });
    expect(screen.getByText('Developer Web Game')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Developer Games' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Hidden$/ }));
    expect(screen.queryByText('Developer Web Game')).toBeNull();
  });

  it('preloads an edit deep link and preserves developer markers without updating submission ownership or referral fields', async () => {
    renderPanel('/forge-admin?tab=developer-games&edit=submission-1');

    await screen.findByRole('heading', { name: 'Edit Developer Game' });
    await waitFor(() => expect((within(document.querySelector('form')!).getByLabelText('Title (English)') as HTMLInputElement).value).toBe('Developer Web Game'));
    const form = document.querySelector('form')!;
    const title = within(form).getByLabelText('Title (English)') as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'Edited Developer Game' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mocks.saveManagedGame).toHaveBeenCalled());
    const [savedGame, mode] = mocks.saveManagedGame.mock.calls[0] as [ManagedGame, string];
    expect(mode).toBe('edit');
    expect(savedGame.slug).toBe('developer-game');
    expect(savedGame.payload).toMatchObject({ developerSubmissionId: 'submission-1', customField: 'keep' });
    expect(mocks.updateGameSubmission).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.triggerSeoRebuild).toHaveBeenCalledWith({ reason: 'developer-game-saved' }));
    expect(showToast).toHaveBeenCalledWith('Developer game updated.', 'success');
  });

  it('queues an SEO rebuild only after the developer-game visibility save succeeds', async () => {
    renderPanel();
    await screen.findByText('Developer Web Game');
    fireEvent.click(screen.getByRole('button', { name: 'Hide Developer Web Game' }));
    await waitFor(() => expect(mocks.saveManagedGame).toHaveBeenCalledWith(expect.objectContaining({ hidden: true }), 'edit'));
    await waitFor(() => expect(mocks.triggerSeoRebuild).toHaveBeenCalledWith({ reason: 'developer-game-visibility' }));
  });

  it('archives only after confirmation and preserves the submission-linked game record', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderPanel();
    await screen.findAllByText('Developer Web Game');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove / Archive' })[0]);
    expect(mocks.saveManagedGame).not.toHaveBeenCalled();
  });

  it('defaults the add form to the first platform the current admin can manage', async () => {
    renderPanel('/forge-admin?tab=developer-games', {
      web: { canAdd: false, canEdit: false },
      pc: { canAdd: true, canEdit: true },
      mobile: { canAdd: false, canEdit: false },
    });

    const platform = await screen.findByRole('combobox', { name: 'Platform' }) as HTMLSelectElement;
    expect(platform.value).toBe('pc');
    expect(screen.getByText('Official store links')).toBeTruthy();
  });

  it('creates a published developer-origin row through existing submission and managed-game flows', async () => {
    renderPanel();
    const form = document.querySelector('form')!;
    const formQueries = within(form);
    await formQueries.findByLabelText('Title (English)');
    fireEvent.change(formQueries.getByLabelText('Title (English)'), { target: { value: 'New Web Game' } });
    fireEvent.change(formQueries.getByLabelText('Title (Arabic)'), { target: { value: 'لعبة جديدة' } });
    fireEvent.change(formQueries.getByLabelText('Slug'), { target: { value: 'new-web-game' } });
    fireEvent.change(formQueries.getByLabelText('Developer / studio'), { target: { value: 'New Studio' } });
    fireEvent.change(formQueries.getByLabelText('Description (English)'), { target: { value: 'New description' } });
    fireEvent.change(formQueries.getByLabelText('Description (Arabic)'), { target: { value: 'وصف جديد' } });
    fireEvent.change(formQueries.getByLabelText('Play URL (HTTPS)'), { target: { value: 'https://itch.io/new-web-game' } });
    fireEvent.change(formQueries.getByLabelText('Cover URL'), { target: { value: 'https://cdn.example/new-game.webp' } });
    fireEvent.click(formQueries.getByRole('button', { name: 'Add Developer Game' }));

    await waitFor(() => expect(mocks.submitGameSubmission).toHaveBeenCalled());
    expect(mocks.submitGameSubmission).toHaveBeenCalledWith(expect.objectContaining({
      user_id: 'admin-user',
      platform: 'web',
      developer_name: 'New Studio',
      title: 'New Web Game',
    }));
    expect(mocks.updateGameSubmission).toHaveBeenCalledWith('submission-new', expect.objectContaining({
      status: 'approved',
      published_route: '/game/new-web-game',
    }));
    await waitFor(() => expect(mocks.saveManagedGame).toHaveBeenCalled());
    await waitFor(() => expect(mocks.triggerSeoRebuild).toHaveBeenCalledWith({ reason: 'developer-game-saved' }));
    expect(mocks.saveManagedGame).toHaveBeenCalledWith(expect.objectContaining({
      slug: 'new-web-game',
      catalog: 'web_arcade',
      payload: expect.objectContaining({ developerSubmissionId: 'submission-new' }),
    }), 'add');
  });
});