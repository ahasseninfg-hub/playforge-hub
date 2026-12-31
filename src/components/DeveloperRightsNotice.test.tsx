// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { DeveloperRightsNotice } from './DeveloperRightsNotice';

describe('DeveloperRightsNotice crawl behavior', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.removeItem('playforge_lang');
  });

  it.each(['ar', 'en'] as const)('keeps the user-prefilled utility link clickable and nofollow (%s)', (lang) => {
    window.localStorage.setItem('playforge_lang', lang);
    render(
      <MemoryRouter initialEntries={['/pc-game/spiral-knights']}>
        <LanguageProvider>
          <DeveloperRightsNotice title="Spiral Knights" submissionId="submission-123" />
        </LanguageProvider>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: lang === 'ar' ? 'طالب بملكية الصفحة أو اطلب إزالتها' : 'Claim this page or request removal' });
    expect(link.getAttribute('rel')).toBe('nofollow');
    expect(link.getAttribute('href')).toMatch(/^\/developer-rights\?/);
    const params = new URLSearchParams(link.getAttribute('href')?.split('?')[1]);
    expect(params.get('game')).toBe('Spiral Knights');
    expect(new URL(params.get('game_url') ?? '').origin).toBe(window.location.origin);
    expect(new URL(params.get('game_url') ?? '').pathname).toBe('/pc-game/spiral-knights');
    expect(params.get('submission_id')).toBe('submission-123');
  });
});