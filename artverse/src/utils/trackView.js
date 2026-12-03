// Counts one website view. It runs once for every real page load or refresh and never again until the
// page is loaded again.
//
// It is called from index.jsx at module level, not from a React component, so React re-renders,
// remounts and the double run of effects in development can never count a view twice.
// Nothing is retried: if the request fails, that view is simply not counted.
// The admin pages are not counted, and the server ignores robots and health checks.
import { API_BASE } from '../api';

let counted = false;

export const trackView = () => {
  if (counted) return;
  counted = true;
  if (window.location.pathname.startsWith('/admin')) return;
  // keepalive lets the request finish even if the page is closed or refreshed straight away
  fetch(`${API_BASE}/artverse/views`, { method: 'POST', keepalive: true }).catch(() => {});
};
