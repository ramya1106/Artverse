import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { canonicalOrigin, DEFAULT_CANONICAL_ORIGIN, buildSitemapXml, buildRobotsTxt, parseWallpaperRoute, wallpaperPath, buildListingMeta, STATIC_PAGES, noscriptList, injectIntoBody } from "../seo.js";
import { buildMeta, metaTags } from "../share.js";

const ID1 = "65f1c2a9e4b0a1b2c3d4e5f6", ID2 = "65f1c2a9e4b0a1b2c3d4e5f7", ID3 = "65f1c2a9e4b0a1b2c3d4e5f8";
const ORIGIN = "https://artversestore.in";
const art = (o) => ({ imageURL: "https://cdn.test/p.jpg", mediaType: "image", device: "Mobile", category: "Top", date_created: new Date("2026-12-01T10:00:00Z"), ...o });

test("canonical origin is artversestore.in unless CANONICAL_URL is a valid address", () => {
  assert.equal(canonicalOrigin({}), "https://artversestore.in");
  assert.equal(canonicalOrigin({ SITE_URL: "https://artverse-vs7l.onrender.com/" }), DEFAULT_CANONICAL_ORIGIN); // the old address never leaks in
  assert.equal(canonicalOrigin({ CANONICAL_URL: "https://example.com/" }), "https://example.com");
  assert.equal(canonicalOrigin({ CANONICAL_URL: "javascript:alert(1)" }), DEFAULT_CANONICAL_ORIGIN);
  assert.equal(canonicalOrigin({ CANONICAL_URL: "https://a.com/path" }), DEFAULT_CANONICAL_ORIGIN);
});

test("sitemap is well formed, has the static pages, listings and artworks, all on the canonical domain", () => {
  const xml = buildSitemapXml({ origin: ORIGIN, artworks: [
    art({ _id: ID1, title: "Sunset & <Hills>", category: "Premium" }),
    art({ _id: ID2, title: "Loop", mediaType: "video", category: "Live Wallpapers", device: "Desktop", imageURL: "https://cdn.test/v.mp4" }),
    art({ _id: ID3, title: "" }),
  ] });
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const p of STATIC_PAGES) assert.ok(locs.includes(`${ORIGIN}${p}`), p);
  for (const p of ["/wallpapers/mobile", "/wallpapers/mobile/top", "/wallpapers/mobile/premium", "/wallpapers/desktop", "/wallpapers/desktop/live-wallpapers"]) assert.ok(locs.includes(`${ORIGIN}${p}`), p);
  assert.equal(locs.includes(`${ORIGIN}/wallpapers/desktop/top`), false, "no page for an empty listing");
  assert.ok(locs.includes(`${ORIGIN}/artwork/sunset-hills-${ID1}`));
  assert.ok(locs.includes(`${ORIGIN}/artwork/loop-${ID2}`));
  assert.ok(locs.includes(`${ORIGIN}/artwork/${ID3}`)); // untitled: id only
  assert.ok(locs.every((l) => l.startsWith(`${ORIGIN}/`)));
  assert.equal(new Set(locs).size, locs.length, "no duplicates");
  assert.match(xml, /<lastmod>2026-12-01<\/lastmod>/);
  assert.equal(xml.includes("cdn.test/v.mp4"), false, "videos get no image entry"); 
  assert.match(xml, /<image:loc>https:\/\/cdn.test\/p.jpg<\/image:loc>/);
  assert.equal(/[<>]Hills|&Hills|Sunset &[^a]/.test(xml), false);
  assert.equal(/admin|\/api\/|\/artverse\/|download|onrender|www\./i.test(xml.replace(/xmlns[^>]*/g, "")), false);
});

test("sitemap skips records without a picture and still has the static pages when the gallery is empty", () => {
  const xml = buildSitemapXml({ origin: ORIGIN, artworks: [art({ _id: ID1, imageURL: "" }), null] });
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, STATIC_PAGES.map((p) => `${ORIGIN}${p}`));
});

test("robots.txt allows the site, blocks private paths and keeps the public gallery API crawlable", () => {
  const txt = buildRobotsTxt(ORIGIN);
  assert.match(txt, /^User-agent: \*\nAllow: \/\n/);
  for (const p of ["/admin", "/artverse/admin/", "/artverse/payment/", "/artverse/download/"]) assert.match(txt, new RegExp(`^Disallow: ${p}$`, "m"));
  assert.match(txt, /^Sitemap: https:\/\/artversestore\.in\/sitemap\.xml$/m);
  // the site loads its gallery from these, Google needs them to render the page
  assert.doesNotMatch(txt, /^Disallow: \/artverse\/?$/m);
  assert.doesNotMatch(txt, /^Disallow: \/$/m);
});

test("the website's own public/robots.txt matches the server's", () => {
  const file = new URL("../../artverse/public/robots.txt", import.meta.url);
  if (!fs.existsSync(file)) return; // the backend can be deployed alone
  assert.equal(fs.readFileSync(file, "utf8"), buildRobotsTxt(DEFAULT_CANONICAL_ORIGIN));
});

test("listing routes: only known devices and categories", () => {
  assert.deepEqual(parseWallpaperRoute("mobile"), { device: "Mobile", category: null, path: "/wallpapers/mobile" });
  assert.deepEqual(parseWallpaperRoute("desktop", "live-wallpapers"), { device: "Desktop", category: "Live Wallpapers", path: "/wallpapers/desktop/live-wallpapers" });
  for (const [d, c] of [["tablet"], ["mobile", "epic"], ["constructor"], ["mobile", "__proto__"], ["MOBILE"]]) assert.equal(parseWallpaperRoute(d, c), null, `${d}/${c}`);
  assert.equal(wallpaperPath("Mobile", "All"), "/wallpapers/mobile");
  assert.equal(wallpaperPath("Mobile", "Epic"), null);
});

test("every listing has its own title and description on the canonical address", () => {
  const seen = new Set();
  for (const d of ["mobile", "desktop"]) for (const c of [undefined, "top", "premium", "live-wallpapers"]) {
    const m = buildListingMeta(parseWallpaperRoute(d, c), ORIGIN);
    assert.ok(m.title.endsWith("| Artverse") && m.description.length > 60 && m.description.length <= 200);
    assert.ok(m.url.startsWith(`${ORIGIN}/wallpapers/`));
    assert.equal(seen.has(m.title) || seen.has(m.description), false);
    seen.add(m.title); seen.add(m.description);
  }
});

test("artwork meta: unique, honest and escaped; untitled artworks are named from their keywords", () => {
  const m = buildMeta({ _id: ID1, title: "Sunset", category: "Premium", device: "Mobile", mediaType: "image", imageURL: "https://cdn.test/p.jpg", keywords: ["sunset", "hills"] }, ORIGIN);
  assert.equal(m.title, "Sunset | Artverse");
  assert.match(m.description, /^Premium mobile wallpaper \u201cSunset\u201d on Artverse, a digital art and wallpaper platform\. Themes: sunset, hills\./);
  assert.equal(m.url, `${ORIGIN}/artwork/sunset-${ID1}`);
  assert.match(m.imageAlt, /Sunset - premium mobile wallpaper/);
  const untitled = buildMeta({ _id: ID2, title: "", category: "Top", device: "Desktop", mediaType: "image", imageURL: "x", keywords: ["neon city", "rain"] }, ORIGIN);
  assert.equal(untitled.title, "Neon City Rain Desktop Wallpaper | Artverse");
  assert.equal(buildMeta({ _id: ID2, title: "", category: "Top", device: "Desktop", mediaType: "image", imageURL: "x", keywords: [] }, ORIGIN).title, "Digital artwork | Artverse");
  const tags = metaTags(m);
  assert.match(tags, /og:image:alt/); assert.match(tags, /twitter:image:alt/);
});

test("noscript list escapes titles and links to canonical artwork addresses", () => {
  const html = noscriptList("Top Mobile Wallpapers", [{ _id: ID1, title: `<img onerror=x>` }, { _id: ID2, title: "" }], ORIGIN);
  assert.equal(html.includes("<img"), false);
  assert.match(html, new RegExp(`href="${ORIGIN}/artwork/${ID2}"`));
  assert.equal(injectIntoBody("<body>a</body>", "<p>x</p>"), "<body>a<p>x</p></body>");
});
