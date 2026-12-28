import { useEffect, type FC } from 'react';
import { useLocation } from 'react-router-dom';

export const RouteScrollReset: FC = () => {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.querySelectorAll('main').forEach((main) => {
      if (main instanceof HTMLElement) main.scrollTop = 0;
    });
  }, [location.pathname]);

  return null;
};