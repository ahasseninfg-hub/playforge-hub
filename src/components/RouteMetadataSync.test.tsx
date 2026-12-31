// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { RouteMetadataSync } from './RouteMetadataSync';

describe('RouteMetadataSync', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.title = '';
  });

  afterEach(() => cleanup());

  it.each([
    ['/pc-game/until-you-fall', 'https://www.playforgehub.me/pc-game/until-you-fall'],
    ['/mobile-games/roster-game', 'https://www.playforgehub.me/mobile-games/roster-game'],
    ['/game/browser-game', 'https://www.playforgehub.me/game/browser-game'],
    ['/developer-games', 'https://www.playforgehub.me/developer-games'],
    ['/u/developer_handle', 'https://www.playforgehub.me/u/developer_handle'],
    ['/developer-rights?game=Spiral+Knights&game_url=https%3A%2F%2Fexample.com', 'https://www.playforgehub.me/developer-rights'],
    ['/promote?submissionId=123e4567-e89b-12d3-a456-426614174000&title=Spiral+Knights', 'https://www.playforgehub.me/promote'],
  ])('sets the route canonical before waiting for page data for %s', (entry, expectedCanonical) => {
    render(
      <MemoryRouter initialEntries={[entry]}>
        <LanguageProvider>
          <RouteMetadataSync />
        </LanguageProvider>
      </MemoryRouter>,
    );

    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(expectedCanonical);
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(expectedCanonical);
  });

  it.each(['/admin', '/forge-admin', '/auth', '/profile/saved', '/play/community-game'])('marks private or non-indexable routes as noindex (%s)', (entry) => {
    render(
      <MemoryRouter initialEntries={[entry]}>
        <LanguageProvider>
          <RouteMetadataSync />
        </LanguageProvider>
      </MemoryRouter>,
    );

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });
});