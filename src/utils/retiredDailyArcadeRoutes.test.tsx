// @vitest-environment jsdom

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { RETIRED_DAILY_ARCADE_PATHS, RETIRED_DAILY_ARCADE_ROUTES } from './retiredDailyArcadeRoutes';

const CurrentPath: React.FC = () => {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
};

describe('retired Featured Daily Arcade routes', () => {
  afterEach(cleanup);

  it.each(RETIRED_DAILY_ARCADE_PATHS)('redirects %s to the remaining Browser Arcade catalog', async (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {RETIRED_DAILY_ARCADE_ROUTES}
          <Route path="/web-arcade" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>,
    );

    expect((await screen.findByTestId('current-path')).textContent).toBe('/web-arcade');
  });
});