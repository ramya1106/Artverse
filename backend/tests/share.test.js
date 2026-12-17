import test from "node:test";
import assert from "node:assert/strict";
import { slugify, artworkRef, parseArtworkRef, siteOrigin, buildMeta, renderSharePage, fallbackSharePage, escapeHtml } from "../share.js";

const ID = "65f1c2a9e4b0a1b2c3d4e5f6";
const shell = `<!doctype html><html><head><meta charset="utf-8" /><title>Artverse - Premium Digital Art</title>
<meta name="description" content="generic" /><meta property="og:title" content="generic" /><meta name="twitter:card" content="summary" />
<link rel="canonical" href="https://x.test/" /></head><body><div id="root"></div></body></html>`;

test("slugs are lowercase words and safe", () => {
  assert.equal(slugify("Sunset  over Hills!"), "sunset-over-hills");
  assert.equal(slugify("Café Ünder <script>"), "cafe-under-script");
  assert.equal(slugify(""), "");
  assert.equal(slugify("a".repeat(200)).length <= 60, true);
});

test("a ref holds the id at the end, and the id alone works too", () => {
  assert.equal(artworkRef({ _id: ID, title: "Sunset over Hills" }), `sunset-over-hills-${ID}`);
  assert.equal(artworkRef({ _id: ID, title: "" }), ID);
  assert.equal(parseArtworkRef(`sunset-over-hills-${ID}`), ID);
  assert.equal(parseArtworkRef(ID), ID);
  assert.equal(parseArtworkRef(ID.toUpperCase()), ID);
});

test("refs that cannot be ours are refused", () => {
  for (const bad of ["", "abc", `${ID}x`, `x${ID}`, "../../etc/passwd", "a".repeat(200), undefined, null, ["a"], `${ID.slice(0, 23)}`]) assert.equal(parseArtworkRef(bad), null);
});

test("site origin prefers SITE_URL and drops slashes and extra origins", () => {
  assert.equal(siteOrigin({ SITE_URL: "https://artverse.example/" }), "https://artverse.example");
  assert.equal(siteOrigin({ CLIENT_ORIGIN: "https://a.example, https://b.example" }), "https://a.example");
  assert.equal(siteOrigin({}), "");
  assert.equal(siteOrigin({ SITE_URL: "javascript:alert(1)" }), "");
});

test("meta: title, description, image and url come from the artwork", () => {
  const m = buildMeta({ _id: ID, title: "Sunset", category: "Premium", device: "Mobile", mediaType: "image", imageURL: "https://cdn.test/p.jpg", width: 1080, height: 1920, keywords: ["sunset", "hills"] }, "https://artverse.example");
  assert.equal(m.title, "Sunset | Artverse");
  assert.equal(m.url, `https://artverse.example/artwork/sunset-${ID}`);
  assert.equal(m.image, "https://cdn.test/p.jpg");
  assert.match(m.description, /Premium mobile wallpaper/);
  assert.match(m.description, /sunset, hills/);
});

test("rendered page has the artwork's tags once and none of the generic ones", () => {
  const meta = buildMeta({ _id: ID, title: 'He said "hi" <b>', category: "Top", device: "Desktop", mediaType: "image", imageURL: "https://cdn.test/p.jpg?a=1&b=2", keywords: [] }, "https://artverse.example");
  const html = renderSharePage(shell, meta, { origin: "https://artverse.example" });
  for (const needle of ['property="og:title"', 'property="og:description"', 'property="og:image"', 'property="og:url"', 'name="twitter:card" content="summary_large_image"', 'name="twitter:image"', 'rel="canonical"']) assert.equal(html.split(needle).length - 1, 1, needle);
  assert.equal(html.includes("generic"), false);
  assert.equal(html.includes("Premium Digital Art"), false);
  assert.match(html, /<div id="root">/); // the React app is still there
  assert.match(html, /a=1&amp;b=2/); // escaped
  assert.equal(html.includes("<b>"), false); // injected markup is escaped
  assert.match(html, /<title>He said &quot;hi&quot; &lt;b&gt; \| Artverse<\/title>/);
});

test("a video uses og:video and a plain summary card", () => {
  const html = renderSharePage(shell, buildMeta({ _id: ID, title: "Loop", category: "Live Wallpapers", mediaType: "video", imageURL: "https://cdn.test/v.mp4", keywords: [] }, "https://a.test"));
  assert.match(html, /og:video/);
  assert.equal(html.includes("og:image"), false);
  assert.match(html, /twitter:card" content="summary"/);
});

test("the fallback page still carries the tags", () => {
  const meta = buildMeta({ _id: ID, title: "Sunset", category: "Top", device: "Mobile", mediaType: "image", imageURL: "https://cdn.test/p.jpg", keywords: [] }, "https://a.test");
  const html = fallbackSharePage(meta, "https://a.test");
  assert.match(html, /og:image/);
  assert.match(html, /http-equiv="refresh"/);
});

test("escapeHtml", () => assert.equal(escapeHtml(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;"));
