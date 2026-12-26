import { Navigate, Route } from 'react-router-dom';

export const RETIRED_DAILY_ARCADE_PATHS = [
  '/play/forge-prism',
  '/play/hexa-forge',
  '/play/neon-cipher',
  '/play/orbit-stack',
  '/play/circuit-pulse',
] as const;

export const RETIRED_DAILY_ARCADE_ROUTES = RETIRED_DAILY_ARCADE_PATHS.map((path) => (
  <Route key={path} path={path} element={<Navigate to="/web-arcade" replace />} />
));