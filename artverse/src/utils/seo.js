// Small helpers for search engines and accessibility. The listing addresses must match backend/seo.js.
import { SITE_ORIGIN } from '../data/site.js';

export const DEVICE_SLUGS = { mobile: 'Mobile', desktop: 'Desktop' };
export const CATEGORY_SLUGS = { top: 'Top', premium: 'Premium', 'live-wallpapers': 'Live Wallpapers' };

const slugOf = (map, value) => Object.keys(map).find((k) => map[k] === value);

// /wallpapers/mobile or /wallpapers/mobile/top, or null when there is no page for that choice (for example "Epic")
export const wallpaperPath = (device, category) => {
  const d = slugOf(DEVICE_SLUGS, device);
  if (!d) return null;
  if (!category || category === 'All') return `/wallpapers/${d}`;
  const c = slugOf(CATEGORY_SLUGS, category);
  return c ? `/wallpapers/${d}/${c}` : null;
};

// The device and category for the address params, or null if the address is not a real listing
export const parseWallpaperParams = ({ device, category } = {}) => {
  if (!Object.hasOwn(DEVICE_SLUGS, device)) return null;
  if (category !== undefined && !Object.hasOwn(CATEGORY_SLUGS, category)) return null;
  return { device: DEVICE_SLUGS[device], category: category === undefined ? 'All' : CATEGORY_SLUGS[category] };
};

// Same words as backend/seo.js buildListingMeta, used when the visitor moves between pages without a reload
export const listingMeta = ({ device, category }) => {
  const d = device.toLowerCase();
  if (category === 'All') return {
    title: `${device} Wallpapers - Free & Premium Digital Art | Artverse`,
    description: `Browse digital art wallpapers for ${d === 'mobile' ? 'phones' : 'desktop and laptop screens'} on Artverse, with free downloads and premium artwork to preview and download.`,
  };
  if (category === 'Top') return { title: `Top ${device} Wallpapers | Artverse`, description: `The most popular free ${d} wallpapers on Artverse, a digital art and wallpaper platform. Preview and download them.` };
  if (category === 'Premium') return { title: `Premium ${device} Wallpapers | Artverse`, description: `Premium digital art ${d} wallpapers on Artverse. Preview each artwork and download it in full quality.` };
  return { title: `Live Wallpapers for ${device} | Artverse`, description: `Animated live wallpapers for ${d === 'mobile' ? 'your phone' : 'your desktop'} on Artverse, a digital art and wallpaper platform.` };
};

// Alt text from what the artwork already has: its title (or search words) and what kind of wallpaper it is
export const artworkAlt = (artwork) => {
  if (!artwork) return 'Artverse artwork';
  const title = (artwork.title || '').trim();
  const kind = artwork.mediaType === 'video' ? 'live wallpaper' : `${(artwork.device || '').toLowerCase()} wallpaper`.trim();
  const words = (artwork.keywords || []).slice(0, 3).join(', ');
  const label = artwork.category === 'Premium' ? `premium ${kind}` : kind;
  if (title) return `${title} - ${label} on Artverse`;
  return words ? `${words} ${label} on Artverse` : `Digital art ${label} on Artverse`;
};

export const canonicalUrl = (path) => `${SITE_ORIGIN}${path}`;
