// Google Analytics through Google Tag Manager. The GA4 tag lives in the GTM container (not here), this file only
// pushes small events into GTM's dataLayer. GTM decides what to do with them.
//
// Nothing personal is ever sent: no email addresses, names, payment ids or card details, only the artwork's id, title
// and category, plus the page path without its query string. Every push is wrapped so analytics can never break the site.

const text = (value, max = 100) => String(value ?? '').trim().slice(0, max);

export const cleanParams = (params = {}) => {
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string' && value.trim()) out[key] = text(value);
  }
  return out;
};

export const trackEvent = (event, params) => {
  try {
    (window.dataLayer = window.dataLayer || []).push({ event, ...cleanParams(params) });
  } catch { /* analytics must never break the page */ }
};

// A page change inside the app. The first page of a visit is sent by the GA4 tag in GTM itself, so this is only for
// the moves after it. The path has no query string.
export const trackPageView = (pathname, title) =>
  trackEvent('spa_page_view', {
    page_path: pathname,
    page_location: `${window.location.origin}${pathname}`,
    page_title: title || document.title,
  });

// Search words: trimmed, lower case, at most 80 characters. Anything that looks like an email address is not sent.
export const searchTermFor = (input) => {
  const term = text(input, 80).toLowerCase();
  return term && !term.includes('@') ? term : null;
};

export const artworkParams = (artwork) => ({
  item_id: artwork?._id,
  item_name: artwork?.title,
  item_category: artwork?.category,
  device: artwork?.device,
});
