import { Navigate, Route } from 'react-router-dom';

export const RETIRED_AI_RADAR_PATHS = [
  '/ai-radar',
  '/ai-radar/*',
  '/ai-news',
  '/ai-offers',
  '/github-student-pack',
  '/github-student-developer-pack',
] as const;

export const RETIRED_AI_RADAR_ROUTES = RETIRED_AI_RADAR_PATHS.map((path) => (
  <Route key={path} path={path} element={<Navigate to="/" replace />} />
));