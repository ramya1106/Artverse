import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { ACTIVE_THEME } from './themeConfig';

// Add future themes here. "default" has no entry, so nothing is loaded or rendered.
const THEMES = {
  christmas: lazy(() => import('./christmas/ChristmasTheme')),
};
const Decorations = THEMES[ACTIVE_THEME];

const SeasonalTheme = () => {
  const { pathname } = useLocation();
  if (!Decorations || pathname.startsWith('/admin')) return null;
  return <Suspense fallback={null}><Decorations /></Suspense>;
};

export default SeasonalTheme;
