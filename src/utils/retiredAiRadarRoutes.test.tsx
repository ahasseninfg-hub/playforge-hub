// @vitest-environment jsdom

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { RETIRED_AI_RADAR_PATHS, RETIRED_AI_RADAR_ROUTES } from './retiredAiRadarRoutes';

const CurrentPath: React.FC = () => {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
};

describe('retired AI Radar routes', () => {
  afterEach(cleanup);

  it.each(RETIRED_AI_RADAR_PATHS)('redirects %s to the homepage instead of rendering a missing page', async (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          {RETIRED_AI_RADAR_ROUTES}
          <Route path="/" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>,
    );

    expect((await screen.findByTestId('current-path')).textContent).toBe('/');
  });
});