import { lazy, Suspense, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ACTIVE_THEME } from './themeConfig';
import { resolvePreview, pickTheme, PREVIEW_KEY } from './previewLogic';

// Every theme is loaded only when it is the one showing. "default" has no entry, so nothing is loaded or rendered.
const THEMES = {
  christmas: lazy(() => import('./christmas/ChristmasTheme')),
  newyear: lazy(() => import('./newyear/NewYearTheme')),
};

// The theme toggle (preview panel) is switched off; uncomment these lines to restore it. `import.meta.env.DEV` is a constant, so the production build drops this
// (and the panel's code) completely.
// const PreviewPanel = import.meta.env.DEV ? lazy(() => import('./dev/ThemePreviewPanel')) : null;

const readPreview = () => {
  if (!import.meta.env.DEV) return null;
  try {
    const { theme, store } = resolvePreview({ isDev: true, search: window.location.search, stored: sessionStorage.getItem(PREVIEW_KEY) });
    if (store === null) sessionStorage.removeItem(PREVIEW_KEY);
    else if (store) sessionStorage.setItem(PREVIEW_KEY, store);
    return theme;
  } catch { return null; }
};

const SeasonalTheme = () => {
  const { pathname, search } = useLocation();
  const [preview, setPreview] = useState(readPreview);

  // Development only: follow the panel and the ?theme= address
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const update = () => setPreview(readPreview());
    window.addEventListener('artverse-theme-preview', update);
    return () => window.removeEventListener('artverse-theme-preview', update);
  }, []);
  useEffect(() => { if (import.meta.env.DEV) setPreview(readPreview()); }, [search]);

  const theme = pickTheme(preview, ACTIVE_THEME);
  const Decorations = THEMES[theme];
  const showing = !pathname.startsWith('/admin');

  return (
    <>
      {showing && Decorations && <Suspense fallback={null}><Decorations key={theme} /></Suspense>}
      {/* PreviewPanel && showing && <Suspense fallback={null}><PreviewPanel current={theme} previewing={!!preview} /></Suspense> */}
    </>
  );
};

export default SeasonalTheme;
