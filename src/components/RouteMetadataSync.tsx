import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { getDefaultSeoMetadata, updatePageMetadata } from '../utils/seo';

export const RouteMetadataSync: React.FC = () => {
  const location = useLocation();
  const { lang } = useLanguage();

  useLayoutEffect(() => {
    const metadata = getDefaultSeoMetadata(lang, `${location.pathname}${location.search}`);
    updatePageMetadata({ path: location.pathname, lang, ...metadata });
  }, [location.pathname, location.search, lang]);

  return null;
};