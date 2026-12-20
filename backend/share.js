// Shareable artwork links. No database and no network in here, so it is tested on its own (tests/share.test.js).
//
// WHY THE SERVER: WhatsApp, LinkedIn, Instagram, X and friends read the link's HTML WITHOUT running JavaScript, so tags
// that React adds in the browser are invisible to them. GET /artwork/:ref (index.js) therefore answers with the real
// website page (index.html of the frontend) in which the artwork's own title, description and image are already written
// into <head>. The browser then runs the React app from that same HTML as usual and shows the artwork.
//
// A link looks like /artwork/<title-words>-<id>, for example /artwork/sunset-over-hills-65f1c2a9e4b0a1b2c3d4e5f6.
// Only the 24 character id at the end is used to find the artwork, the words are for people and search engines. So the
// link keeps working when the title is edited, and /artwork/<id> alone works too.

const OBJECT_ID_END = /(?:^|-)([0-9a-f]{24})$/i;

export const slugify = (text) =>
  String(text || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");

export const artworkRef = (artwork) => {
  const slug = slugify(artwork.title);
  return slug ? `${slug}-${artwork._id}` : String(artwork._id);
};

// The id inside a link, or null when the link cannot be one of ours
export const parseArtworkRef = (ref) => {
  if (typeof ref !== "string" || ref.length > 120) return null;
  const match = OBJECT_ID_END.exec(ref);
  return match ? match[1].toLowerCase() : null;
};

// The public address of the website (where the React app is hosted). SITE_URL wins, CLIENT_ORIGIN is the fallback
// because it already has to be the website's address for CORS.
export const siteOrigin = (env) => {
  const raw = (env.SITE_URL || env.CLIENT_ORIGIN || "").split(",")[0].trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(raw) ? raw : "";
};

export const escapeHtml = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Untitled artworks (older uploads) get a name from their first two search words, so their pages are not all called
// "Digital artwork". Only words the artwork already has are used.
const titleCase = (text) => text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
const nameOf = (artwork, isVideo, kind) => {
  const title = (artwork.title || "").trim();
  if (title) return title;
  const words = (artwork.keywords || []).slice(0, 2).map((k) => String(k).trim()).filter(Boolean);
  if (words.length) return titleCase(`${words.join(" ")} ${isVideo ? "live wallpaper" : kind}`.trim());
  return isVideo ? "Live wallpaper" : "Digital artwork";
};

// The words and image the social preview and the search result show
export const buildMeta = (artwork, origin) => {
  const isVideo = artwork.mediaType === "video";
  const free = artwork.category !== "Premium";
  const kind = isVideo ? "live wallpaper" : `${(artwork.device || "").toLowerCase()} wallpaper`.trim();
  const named = (artwork.title || "").trim();
  const name = nameOf(artwork, isVideo, kind);
  const tags = (artwork.keywords || []).slice(0, 6).join(", ");
  const description = `${free ? "Free" : "Premium"} ${kind}${named ? ` \u201c${named}\u201d` : ""} on Artverse, a digital art and wallpaper platform${tags ? `. Themes: ${tags}` : ""}. Preview and download it.`;
  return {
    title: `${name} | Artverse`, description, url: `${origin}/artwork/${artworkRef(artwork)}`,
    image: isVideo ? null : artwork.imageURL, video: isVideo ? artwork.imageURL : null,
    imageAlt: `${name} - ${free ? "free" : "premium"} ${kind} by Artverse`,
    width: artwork.width, height: artwork.height, siteName: "Artverse",
  };
};

const tag = (attr, key, value) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
export const metaTags = (m) => [
  `<link rel="canonical" href="${escapeHtml(m.url)}" />`,
  tag("name", "description", m.description),
  tag("property", "og:type", m.video ? "video.other" : "website"),
  tag("property", "og:site_name", m.siteName),
  tag("property", "og:title", m.title),
  tag("property", "og:description", m.description),
  tag("property", "og:url", m.url),
  ...(m.image ? [tag("property", "og:image", m.image), ...(m.imageAlt ? [tag("property", "og:image:alt", m.imageAlt)] : []), ...(m.width && m.height ? [tag("property", "og:image:width", m.width), tag("property", "og:image:height", m.height)] : [])] : []),
  ...(m.video ? [tag("property", "og:video", m.video), tag("property", "og:video:type", "video/mp4")] : []),
  tag("name", "twitter:card", m.image ? "summary_large_image" : "summary"),
  tag("name", "twitter:title", m.title),
  tag("name", "twitter:description", m.description),
  ...(m.image ? [tag("name", "twitter:image", m.image), ...(m.imageAlt ? [tag("name", "twitter:image:alt", m.imageAlt)] : [])] : []),
].join("\n    ");

// Puts the tags into the website's own HTML. Tags the shell already has (the homepage title, description and
// preview) are removed first so a crawler never sees two different answers.
export const renderSharePage = (shell, meta, { origin } = {}) => {
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<meta[^>]+(?:property|name)=["'](?:og:[^"']+|twitter:[^"']+|description)["'][^>]*>/gi, "");
  // A person who lands on the SERVER's address (not the website's) is sent to the same path on the website, because
  // the page's scripts and styles only exist there. Crawlers do not run scripts, so they keep reading these tags.
  const hop = origin ? `<script>if(location.origin!==${JSON.stringify(origin).replace(/</g, "\\u003c")})location.replace(${JSON.stringify(origin).replace(/</g, "\\u003c")}+location.pathname+location.search+location.hash)</script>\n    ` : "";
  const head = `${hop}<title>${escapeHtml(meta.title)}</title>\n    ${metaTags(meta)}\n  `;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${head}</head>`) : `<head>${head}</head>${html}`;
};

// Used when the website's HTML cannot be fetched: a tiny page that still has the tags, and sends people to the website
export const fallbackSharePage = (meta, origin) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(meta.title)}</title>
    ${metaTags(meta)}
    <meta http-equiv="refresh" content="0; url=${escapeHtml(meta.url)}" />
</head><body><p><a href="${escapeHtml(meta.url)}">Open ${escapeHtml(meta.title)}</a></p></body></html>`;
