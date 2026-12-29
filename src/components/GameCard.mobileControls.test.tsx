// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExternalGame } from '../types';

const languageMocks = vi.hoisted(() => ({ lang: 'en' as 'ar' | 'en' }));
vi.mock('../contexts/LanguageContext', () => ({ useLanguage: () => ({ lang: languageMocks.lang, t: {
  explore: { addToFavorite: 'Add to favorites', removeFavorite: 'Remove from favorites' },
  genres: { action: 'Action' },
  profile: { saveGame: 'Save game', removeSavedGame: 'Remove saved game' },
  playPage: { localTwoPlayer: 'Local two-player' },
} }) }));
vi.mock('./GameCoverImage', () => ({ GameCoverImage: () => <div aria-hidden="true" /> }));

import { ExternalGameCard } from './GameCard';

const game = {
  id: 'web-game-1',
  slug: 'web-game-1',
  title_en: 'Web Game',
  title_ar: 'لعبة ويب',
  summary_en: 'A game.',
  summary_ar: 'لعبة.',
  genre: 'action',
  platform: 'Web',
  tags: [],
  cover_url: '',
} as unknown as ExternalGame;

describe('ExternalGameCard touch actions', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    languageMocks.lang = 'en';
  });

  it('keeps favorite and save actions visible and at least 44px tall without hover', () => {
    render(<MemoryRouter><ExternalGameCard game={game} saved={false} onToggleSave={vi.fn()} /></MemoryRouter>);

    const title = screen.getByRole('heading', { name: 'Web Game' });
    const favorite = screen.getByRole('button', { name: 'Add to favorites' });
    const save = screen.getByRole('button', { name: 'Save game' });
    expect(favorite.className).toContain('h-11 w-11');
    expect(save.className).toContain('h-11 w-11');
    expect(favorite.parentElement?.className).not.toContain('opacity-0');
    expect(favorite.getAttribute('aria-pressed')).toBe('false');
    expect(title.getAttribute('dir')).toBe('ltr');
    expect(title.className).toContain('text-left');
  });

  it('aligns the shared game card to Arabic RTL instead of forcing an English title direction', () => {
    languageMocks.lang = 'ar';
    render(<MemoryRouter><ExternalGameCard game={game} saved={false} onToggleSave={vi.fn()} /></MemoryRouter>);

    const title = screen.getByRole('heading', { name: 'Web Game' });
    expect(title.getAttribute('dir')).toBe('rtl');
    expect(title.className).toContain('text-right');
  });
});