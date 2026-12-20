// Search engine helpers: the canonical address, the sitemap, robots.txt and the pages for the Mobile / Desktop wallpaper
// listings. No database and no network in here, so it is tested on its own (tests/seo.test.js).
//
// The routes that use it are at the end of index.js (GET /sitemap.xml, /robots.txt, /wallpapers/...).

import { artworkRef, escapeHtml } from "./share.js";

// The one public address of the website. Every canonical link, every og:url and every sitemap entry uses it, so the old
// Render address and the www address never appear. Set CANONICAL_URL only if the domain ever changes.
export const DEFAULT_CANONICAL_ORIGIN = "https://artversestore.in";
export const canonicalOrigin = (env = {}) => {
  const raw = String(env.CANONICAL_URL || "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^/\s]+$/i.test(raw) ? raw : DEFAULT_CANONICAL_ORIGIN;
};

// Pages every visitor can open that are not artworks. (/admin is not here on purpose.)
export const STATIC_PAGES = ["/", "/about", "/contact", "/privacy-policy", "/terms"];

// Public listing pages: /wallpapers/<device> and /wallpapers/<device>/<category>. The words in the address map to the
// values stored on each artwork. "Epic" is an old category that is not offered any more, so it has no page.
export const DEVICE_SLUGS = { mobile: "Mobile", desktop: "Desktop" };
export const CATEGORY_SLUGS = { top: "Top", premium: "Premium", "live-wallpapers": "Live Wallpapers" };

export const wallpaperPath = (device, category) => {
  const d = Object.keys(DEVICE_SLUGS).find((k) => DEVICE_SLUGS[k] === device);
  if (!d) return null;
  if (!category || category === "All") return `/wallpapers/${d}`;
  const c = Object.keys(CATEGORY_SLUGS).find((k) => CATEGORY_SLUGS[k] === category);
  return c ? `/wallpapers/${d}/${c}` : null;
};

// { device: "Mobile", category: "Top" | null, path } for a valid address, otherwise null
export const parseWallpaperRoute = (deviceSlug, categorySlug) => {
  if (!Object.hasOwn(DEVICE_SLUGS, deviceSlug)) return null;
  if (categorySlug !== undefined && !Object.hasOwn(CATEGORY_SLUGS, categorySlug)) return null;
  const device = DEVICE_SLUGS[deviceSlug];
  const category = categorySlug === undefined ? null : CATEGORY_SLUGS[categorySlug];
  return { device, category, path: wallpaperPath(device, category) };
};

// The title and description of a listing page. Each one is different, and says only what the page holds.
export const buildListingMeta = ({ device, category, path }, origin, firstImage) => {
  const d = device.toLowerCase();
  let title, description;
  if (!category) {
    title = `${device} Wallpapers - Free & Premium Digital Art | Artverse`;
    description = `Browse digital art wallpapers for ${d === "mobile" ? "phones" : "desktop and laptop screens"} on Artverse, with free downloads and premium artwork to preview and download.`;
  } else if (category === "Top") {
    title = `Top ${device} Wallpapers | Artverse`;
    description = `The most popular free ${d} wallpapers on Artverse, a digital art and wallpaper platform. Preview and download them.`;
  } else if (category === "Premium") {
    title = `Premium ${device} Wallpapers | Artverse`;
    description = `Premium digital art ${d} wallpapers on Artverse. Preview each artwork and download it in full quality.`;
  } else {
    title = `Live Wallpapers for ${device} | Artverse`;
    description = `Animated live wallpapers for ${d === "mobile" ? "your phone" : "your desktop"} on Artverse, a digital art and wallpaper platform.`;
  }
  return { title, description, url: `${origin}${path}`, image: firstImage || null, video: null, siteName: "Artverse" };
};

// ---------- sitemap.xml ----------

// Google accepts at most 50,000 URLs in one sitemap file
export const SITEMAP_MAX_URLS = 50000;

const isoDay = (date) => {
  const d = date ? new Date(date) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};

const urlEntry = (loc, { lastmod, image } = {}) =>
  `  <url>\n    <loc>${escapeHtml(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}${image ? `\n    <image:image><image:loc>${escapeHtml(image)}</image:loc></image:image>` : ""}\n  </url>`;

// artworks: the gallery records (needs _id, title, category, device, mediaType, imageURL, date_created).
// Everything in the gallery collection is public: there are no drafts, and a deleted artwork is gone from the collection,
// so it leaves the sitemap with the next request. Nothing private (storage keys, download links) is ever read here.
export const buildSitemapXml = ({ origin, artworks }) => {
  const usable = artworks.filter((a) => a && a._id && a.imageURL);
  const entries = [];
  const seen = new Set();
  const add = (path, opts) => { const loc = `${origin}${path}`; if (!seen.has(loc)) { seen.add(loc); entries.push(urlEntry(loc, opts)); } };

  for (const path of STATIC_PAGES) add(path);

  // A listing page is only listed when it has artworks, so the sitemap never points at an empty page
  for (const device of Object.values(DEVICE_SLUGS)) {
    const ofDevice = usable.filter((a) => a.device === device);
    if (!ofDevice.length) continue;
    add(wallpaperPath(device));
    for (const category of Object.values(CATEGORY_SLUGS)) if (ofDevice.some((a) => a.category === category)) add(wallpaperPath(device, category));
  }

  for (const a of usable) {
    add(`/artwork/${artworkRef(a)}`, { lastmod: isoDay(a.date_created), image: a.mediaType === "video" ? null : a.imageURL });
    if (entries.length >= SITEMAP_MAX_URLS) break;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join("\n")}\n</urlset>\n`;
};

// ---------- robots.txt ----------

// IMPORTANT: /artverse/gallery, /artverse/artworks and the other public GET routes must stay crawlable. The website loads
// its gallery from them, and Google needs them to render the page. Only private and admin paths are blocked.
// The same text is in artverse/public/robots.txt (the website's host serves that file by itself). Keep the two the same.
export const buildRobotsTxt = (origin) => `User-agent: *
Allow: /
Disallow: /admin
Disallow: /artverse/admin/
Disallow: /artverse/payment/
Disallow: /artverse/download/

Sitemap: ${origin}/sitemap.xml
`;

// ---------- crawler-readable list on listing pages ----------

// A short list of links that is in the HTML itself, for crawlers that do not run the website's scripts
export const noscriptList = (heading, items, origin) => {
  const links = items.map((a) => `<li><a href="${escapeHtml(`${origin}/artwork/${artworkRef(a)}`)}">${escapeHtml((a.title || "").trim() || "Digital artwork")}</a></li>`).join("");
  return `<noscript><h1>${escapeHtml(heading)}</h1><ul>${links}</ul></noscript>`;
};
export const injectIntoBody = (html, snippet) => (/<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${snippet}</body>`) : `${html}${snippet}`);
