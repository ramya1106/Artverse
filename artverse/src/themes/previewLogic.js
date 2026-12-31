// The rules of the local theme preview, kept free of the browser so they can be tested.
// The preview exists ONLY in development (npm run dev). In a production build `isDev` is false, so nothing here ever applies.
import { THEME_IDS } from './themeConfig.js';

export const PREVIEW_KEY = 'artverse-theme-preview';

// Which theme should be previewed? search = location.search, stored = what sessionStorage holds (or null).
// Returns { theme, store } where theme is an id or null (no preview) and store says what to write: undefined = leave, null = clear, id = save.
export const resolvePreview = ({ isDev, search = '', stored = null }) => {
  if (!isDev) return { theme: null, store: undefined };
  const asked = new URLSearchParams(search).get('theme');
  if (asked === 'reset' || asked === 'off' || asked === 'live') return { theme: null, store: null };
  if (asked && THEME_IDS.includes(asked)) return { theme: asked, store: asked };
  if (stored && THEME_IDS.includes(stored)) return { theme: stored, store: undefined };
  return { theme: null, store: undefined };
};

// The theme to show: the preview when there is one, otherwise the live theme.
export const pickTheme = (preview, active) => (preview && THEME_IDS.includes(preview) ? preview : active);
