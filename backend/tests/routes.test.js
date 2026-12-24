// Route tests: the REAL Express app (index.js) is started on a random port and called over HTTP.
// WHAT IS REAL: routing, admin auth (JWT), validation, pricing.js, pricingStore.js, geo detection (geoip database),
//               the share page HTML, the order route's price/currency logic.
// WHAT IS A STAND-IN (no MongoDB, no network here): the Gallery, Payment and PricingConfig database calls are replaced
//               by in-memory objects, and the Razorpay API call is replaced by a function that records what the server
//               WOULD have sent to Razorpay (no request leaves this machine, so no payment of any kind happens).
// So these tests do not prove behaviour against a real MongoDB or against Razorpay's servers.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { fakePricingModel } from "./helpers/fakePricingModel.js";

Object.assign(process.env, {
  NODE_ENV: "test", PORT: "0", TRUST_PROXY: "1", JWT_SECRET: "test-secret", ADMIN_USERNAME: "a", ADMIN_PASSWORD_HASH: "x",
  RAZORPAY_KEY_ID: "rzp_test_dummy", RAZORPAY_KEY_SECRET: "dummy", MONGO_URI: "mongodb://127.0.0.1:1/none",
  PREMIUM_PRICE_RUPEES: "9", PRICE_USD: "1.99", PRICE_GBP: "1.99", PRICE_EUR: "1.99",
  SITE_URL: "", CLIENT_ORIGIN: "",
});
delete process.env.GEO_DEV_COUNTRY;
mongoose.set("bufferCommands", false);
mongoose.connect = async () => mongoose;

let app, base, Gallery, Payment, shellServer;
const orders = [], payments = [];
const docs = [];
const ADMIN = { authorization: `Bearer ${jwt.sign({ role: "admin" }, "test-secret")}` };
const IPS = { US: "8.8.8.8", GB: "81.2.69.142", IN: "49.36.0.1" };
const SHELL = `<!doctype html><html><head><meta charset="utf-8" /><title>Artverse - Premium Digital Art</title><meta property="og:title" content="Generic" /></head><body><div id="root"></div></body></html>`;

const mkDoc = (fields) => { const d = new Gallery({ imageURL: "https://cdn.test/p.jpg", mediaType: "image", device: "Mobile", width: 1080, height: 1920, storage: "r2", ...fields }); docs.push(d); return d; };
const call = (path, { method = "GET", body, headers = {}, ip } = {}) => fetch(`${base}${path}`, {
  method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(ip ? { "x-forwarded-for": ip } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined,
});

before(async () => {
  shellServer = http.createServer((req, res) => { res.setHeader("content-type", "text/html"); res.end(SHELL); });
  await new Promise((r) => shellServer.listen(0, "127.0.0.1", r));
  process.env.SITE_URL = `http://127.0.0.1:${shellServer.address().port}`;

  const razorpayApi = (await import("razorpay/dist/api.js")).default;
  razorpayApi.prototype.post = async function ({ data }) { orders.push(data); return { id: `order_test_${orders.length}`, ...data }; };

  const mod = await import("../index.js");
  app = mod.server;
  await new Promise((r) => (app.listening ? r() : app.once("listening", r)));
  base = `http://127.0.0.1:${app.address().port}`;

  Gallery = mongoose.model("Gallery");
  Payment = mongoose.model("Payment");
  const fake = fakePricingModel();
  const PricingConfig = mongoose.model("PricingConfig");
  for (const k of ["findOne", "updateOne", "findOneAndUpdate"]) PricingConfig[k] = fake[k];
  Gallery.findById = (id) => Object.assign(Promise.resolve(docs.find((d) => String(d._id) === String(id)) || null), { select() { return this; } });
  Gallery.find = () => { const q = { sort: () => q, skip: () => q, limit: () => q, then: (ok, bad) => Promise.resolve(docs).then(ok, bad) }; return q; };
  Gallery.countDocuments = async () => docs.length;
  Gallery.prototype.save = async function () { return this; };
  Payment.create = async (doc) => { payments.push(doc); return doc; };
});

after(async () => { app?.close(); shellServer?.close(); });

// ---------- Feature 2: country detection and prices ----------
test("detected country gets only its own region price and no selector data", async () => {
  for (const [code, [currency, minor]] of Object.entries({ US: ["USD", 199], GB: ["GBP", 199], IN: ["INR", 900] })) {
    const body = await (await call("/artverse/pricing/region", { ip: IPS[code] })).json();
    assert.equal(body.detected, true);
    assert.equal(body.needsChoice, false);
    assert.deepEqual([body.prices.Premium.currency, body.prices.Premium.minor], [currency, minor]);
    assert.deepEqual(body.selectable, []);
    const text = JSON.stringify(body);
    for (const other of ["INR", "USD", "GBP", "EUR"].filter((c) => c !== currency)) assert.equal(text.includes(other), false, `${other} leaked to a ${code} visitor`);
  }
});

test("failed detection: needsChoice, no prices at all, region names only", async () => {
  const body = await (await call("/artverse/pricing/region")).json(); // loopback has no country
  assert.equal(body.detected, false);
  assert.equal(body.needsChoice, true);
  assert.equal(body.prices.Premium, null);
  assert.ok(body.selectable.length >= 2);
  assert.equal(JSON.stringify(body.selectable).match(/amount|minor|price/i), null);
});

test("failed detection + a valid manual choice is accepted; an invalid one is not", async () => {
  const ok = await (await call("/artverse/pricing/region", { headers: { "x-pricing-region": "GB" } })).json();
  assert.equal(ok.needsChoice, false);
  assert.equal(ok.prices.Premium.currency, "GBP");
  const bad = await (await call("/artverse/pricing/region", { headers: { "x-pricing-region": "ZZ" } })).json();
  assert.equal(bad.needsChoice, true);
});

test("a detected country ignores the manual header (cannot pick a cheaper region)", async () => {
  const body = await (await call("/artverse/pricing/region", { ip: IPS.US, headers: { "x-pricing-region": "IN" } })).json();
  assert.equal(body.prices.Premium.currency, "USD");
});

// ---------- Feature 3: global pricing management ----------
let version;
test("pricing admin routes require the admin token", async () => {
  assert.equal((await call("/artverse/admin/pricing")).status, 401);
  assert.equal((await call("/artverse/admin/pricing/preview", { method: "POST", body: { inr: 10, mode: "proportional" } })).status, 401);
  assert.equal((await call("/artverse/admin/pricing", { method: "PUT", body: { inr: 10, regions: {}, confirm: true, expectedVersion: 1 } })).status, 401);
  assert.equal((await call("/artverse/admin/gallery/65f1c2a9e4b0a1b2c3d4e5f6/price", { method: "PUT", body: {} })).status, 401);
});

test("the stored price list is seeded from the environment", async () => {
  const body = await (await call("/artverse/admin/pricing", { headers: ADMIN })).json();
  version = body.version;
  assert.equal(body.book.inr, 9);
  assert.equal(body.book.regions.US.price, 1.99);
});

test("preview (proportional) shows old/new/percent and saves NOTHING", async () => {
  const res = await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: { inr: 10, mode: "proportional" } });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.rows.find((r) => r.id === "US").new, 2.21);
  assert.equal(body.rows.find((r) => r.id === "US").changePct, 11.06);
  const after = await (await call("/artverse/admin/pricing", { headers: ADMIN })).json();
  assert.equal(after.book.inr, 9);
  assert.equal(after.version, version);
});

test("preview lets the admin edit one region and keeps the rest proportional", async () => {
  const body = await (await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: { inr: 10, mode: "proportional", regions: { US: "2.50" } } })).json();
  assert.equal(body.proposed.regions.US.price, 2.5);
  assert.equal(body.proposed.regions.GB.price, 2.21);
});

test("preview (manual) keeps other regions and applies the typed ones; bad input is a 400", async () => {
  const body = await (await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: { inr: 10, mode: "manual", regions: { US: "2.99", GB: "2.49", EU: "2.79" } } })).json();
  assert.deepEqual([body.proposed.regions.US.price, body.proposed.regions.GB.price, body.proposed.regions.EU.price], [2.99, 2.49, 2.79]);
  for (const bad of [{ inr: "x", mode: "manual" }, { inr: 10, mode: "weird" }, { inr: 10, mode: "manual", regions: { US: "-1" } }])
    assert.equal((await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: bad })).status, 400);
});

test("saving needs explicit confirmation and the reviewed version", async () => {
  const put = (body) => call("/artverse/admin/pricing", { method: "PUT", headers: ADMIN, body });
  assert.equal((await put({ inr: 10, regions: {}, expectedVersion: version })).status, 400); // no confirm
  assert.equal((await put({ inr: 10, regions: {}, confirm: true })).status, 400); // no version
  assert.equal((await put({ inr: 10, regions: { US: -4 }, confirm: true, expectedVersion: version })).status, 400);
  assert.equal((await call("/artverse/admin/pricing", { headers: ADMIN }).then((r) => r.json())).book.inr, 9); // nothing changed yet
});

test("confirmed save applies the proportional prices and visitors see them", async () => {
  const proposed = (await (await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: { inr: 10, mode: "proportional" } })).json()).proposed;
  const res = await call("/artverse/admin/pricing", { method: "PUT", headers: ADMIN, body: { ...proposed, mode: "proportional", confirm: true, expectedVersion: version } });
  const saved = await res.json();
  assert.equal(res.status, 200);
  assert.equal(saved.book.inr, 10);
  assert.equal(saved.history.length, 1);
  const us = await (await call("/artverse/pricing/region", { ip: IPS.US })).json();
  assert.equal(us.prices.Premium.minor, 221);
  const old = await call("/artverse/admin/pricing", { method: "PUT", headers: ADMIN, body: { ...proposed, confirm: true, expectedVersion: version } });
  assert.equal(old.status, 409); // a stale screen cannot overwrite
  version = saved.version;
});

// ---------- Feature 4: per-artwork price and the order route ----------
let defaultArt, customArt, freeArt;
test("suggest: Rs 20 on a Rs 10 base gives 4.42 in each region", async () => {
  const body = await (await call("/artverse/admin/pricing/suggest", { method: "POST", headers: ADMIN, body: { inr: 20 } })).json();
  assert.equal(body.multiplier, 2);
  assert.equal(body.suggested.regions.US.price, 4.42);
});

test("setting a custom price on an artwork (with an override) and refusing it on a free one", async () => {
  defaultArt = mkDoc({ category: "Premium", title: "Default One" });
  customArt = mkDoc({ category: "Premium", title: "Custom One" });
  freeArt = mkDoc({ category: "Top", title: "Free One" });
  const put = (doc, body) => call(`/artverse/admin/gallery/${doc._id}/price`, { method: "PUT", headers: ADMIN, body });
  const ok = await put(customArt, { priceMode: "custom", inr: 20, regions: { GB: "5.00" } });
  assert.equal(ok.status, 200);
  const got = await (await call(`/artverse/admin/gallery/${customArt._id}/price`, { headers: ADMIN })).json();
  assert.equal(got.mode, "custom");
  assert.equal(got.custom.regions.US.price, 4.42);
  assert.equal(got.custom.regions.GB.price, 5);
  assert.equal((await put(freeArt, { priceMode: "custom", inr: 20 })).status, 400);
  assert.equal((await put(customArt, { priceMode: "custom", inr: "abc" })).status, 400);
  assert.equal((await put(defaultArt, { priceMode: "default" })).status, 200);
});

test("visitors get one price per artwork and never the artwork's price list", async () => {
  const body = await (await call("/artverse/artworks", { ip: IPS.US })).json();
  const byTitle = Object.fromEntries(body.items.map((i) => [i.title, i]));
  assert.equal(byTitle["Default One"].price.minor, 221);
  assert.equal(byTitle["Custom One"].price.minor, 442);
  assert.equal(byTitle["Free One"].price, null);
  assert.equal(byTitle["Custom One"].customPriced, true);
  const text = JSON.stringify(body);
  assert.equal(text.includes("\"customPrice\""), false); // (customPriced, a plain yes/no, is allowed)
  assert.equal(text.includes("GBP"), false); // a US visitor never receives UK prices
});

test("a global price change does not touch the custom artwork but moves the default one", async () => {
  const preview = (await (await call("/artverse/admin/pricing/preview", { method: "POST", headers: ADMIN, body: { inr: 15, mode: "proportional" } })).json()).proposed;
  const res = await call("/artverse/admin/pricing", { method: "PUT", headers: ADMIN, body: { ...preview, mode: "proportional", confirm: true, expectedVersion: version } });
  version = (await res.json()).version;
  const body = await (await call("/artverse/artworks", { ip: IPS.US })).json();
  const byTitle = Object.fromEntries(body.items.map((i) => [i.title, i]));
  assert.equal(byTitle["Default One"].price.minor, 332); // 2.21 * 1.5 = 3.315 -> 3.32
  assert.equal(byTitle["Custom One"].price.minor, 442);
});

test("order: the server sets amount and currency, whatever the browser sends", async () => {
  orders.length = 0; payments.length = 0;
  const order = (doc, extra = {}, ip) => call("/artverse/payment/order", { method: "POST", ip, body: { artworkId: String(doc._id), amount: 1, currency: "INR", ...extra } });
  let res = await order(customArt, {}, IPS.US);
  assert.equal(res.status, 200);
  assert.deepEqual([orders.at(-1).amount, orders.at(-1).currency], [442, "USD"]);
  res = await order(customArt, {}, IPS.GB);
  assert.deepEqual([orders.at(-1).amount, orders.at(-1).currency], [500, "GBP"]); // the artwork's own GB override
  res = await order(customArt, {}, IPS.IN);
  assert.deepEqual([orders.at(-1).amount, orders.at(-1).currency], [2000, "INR"]);
  res = await order(defaultArt, {}, IPS.US);
  assert.deepEqual([orders.at(-1).amount, orders.at(-1).currency], [332, "USD"]);
  assert.equal(payments.at(-1).amount, 332); // the payment record keeps its own amount and currency
  assert.equal(payments.at(-1).currency, "USD");
  assert.equal(payments.at(-1).region, "US");
});

test("order: detected country beats a manual region; free artworks are refused; the shown price is checked", async () => {
  orders.length = 0;
  await call("/artverse/payment/order", { method: "POST", ip: IPS.US, headers: { "x-pricing-region": "IN" }, body: { artworkId: String(defaultArt._id) } });
  assert.equal(orders.at(-1).currency, "USD");
  const free = await call("/artverse/payment/order", { method: "POST", ip: IPS.US, body: { artworkId: String(freeArt._id) } });
  assert.equal(free.status, 400);
  const before = orders.length;
  const stale = await call("/artverse/payment/order", { method: "POST", ip: IPS.US, body: { artworkId: String(defaultArt._id), expected: { currency: "USD", minor: 221 } } });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).code, "PRICE_CHANGED");
  assert.equal(orders.length, before); // no order was made
});

test("order: failed detection + chosen region uses that region; no choice falls back to India", async () => {
  orders.length = 0;
  await call("/artverse/payment/order", { method: "POST", headers: { "x-pricing-region": "GB" }, body: { artworkId: String(defaultArt._id) } });
  assert.equal(orders.at(-1).currency, "GBP");
  await call("/artverse/payment/order", { method: "POST", body: { artworkId: String(defaultArt._id) } });
  assert.equal(orders.at(-1).currency, "INR");
});

// ---------- Feature 5: share links ----------
test("share page: crawler-style request gets the artwork's own tags in the HTML", async () => {
  const art = mkDoc({ category: "Premium", title: "Sunset Over Hills", keywords: ["sunset", "hills"] });
  const res = await fetch(`${base}/artwork/sunset-over-hills-${art._id}`, { headers: { "user-agent": "WhatsApp/2.23 A", accept: "text/html" } });
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  assert.match(html, /<meta property="og:title" content="Sunset Over Hills \| Artverse"/);
  assert.match(html, /<meta property="og:image" content="https:\/\/cdn.test\/p.jpg"/);
  assert.match(html, new RegExp(`<meta property="og:url" content="https://artversestore\\.in/artwork/sunset-over-hills-${art._id}"`)); // the public address, not the address the shell is fetched from
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /<meta property="og:description"/);
  assert.equal(html.includes("Generic"), false); // the homepage's own tag was replaced
  assert.match(html, /<div id="root">/);
});

test("share page: the bare id works; editing the title does not break the old link", async () => {
  const art = mkDoc({ category: "Top", title: "Old Title" });
  art.title = "New Title";
  assert.match(await (await fetch(`${base}/artwork/old-title-${art._id}`)).text(), /New Title \| Artverse/);
  assert.equal((await fetch(`${base}/artwork/${art._id}`)).status, 200);
});

test("share page: invalid and deleted links answer 404 but still serve the website page", async () => {
  for (const ref of ["nonsense", "x".repeat(300), "65f1c2a9e4b0a1b2c3d4e5f6", "..%2F..%2Fetc%2Fpasswd"]) {
    const res = await fetch(`${base}/artwork/${ref}`);
    assert.equal(res.status, 404, ref);
    assert.match(await res.text(), /<div id="root">/);
  }
});

test("share page: titles with markup cannot inject HTML", async () => {
  const art = mkDoc({ category: "Top", title: `"><script>alert(1)</script>` });
  const html = await (await fetch(`${base}/artwork/${art._id}`)).text();
  assert.equal(html.includes("<script>alert(1)"), false);
});

test("share JSON route: public, no login, with the visitor's price; 404 for bad refs", async () => {
  const art = docs.find((d) => d.title === "Custom One");
  const res = await call(`/artverse/artwork/custom-one-${art._id}`, { ip: IPS.US });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.price.minor, 442);
  assert.equal(body.customPrice, undefined);
  assert.equal((await call("/artverse/artwork/garbage")).status, 404);
  assert.equal((await call("/artverse/artwork/65f1c2a9e4b0a1b2c3d4e5f6")).status, 404);
});

test("the shell-fetch loop guard answers 404", async () => {
  const res = await fetch(`${base}/artwork/${docs[0]._id}`, { headers: { "x-artverse-shell": "1" } });
  assert.equal(res.status, 404);
});

// ---------- Gallery sorting (GET /artverse/artworks?sort=) ----------
// There is no MongoDB here, so Gallery.find is replaced by one that applies the REAL query the route builds (the matching is
// done by sift, the library Mongoose uses for MongoDB style conditions) and the sort, skip and limit the route asks for. MongoDB
// puts a missing value below every number, so the stand-in does the same.
import sift from "sift";
const emulateFind = () => {
  const call = {};
  Gallery.find = (query = {}) => {
    let rows = docs.filter(sift(query));
    const q = {
      sort: (spec) => { call.sort = spec; rows = [...rows].sort((a, b) => { for (const [k, dir] of Object.entries(spec)) { const x = a.get(k), y = b.get(k); const cx = x === undefined || x === null ? -Infinity : x instanceof Date ? +x : String(x) === String(x) && k === "_id" ? String(x) : x; const cy = y === undefined || y === null ? -Infinity : y instanceof Date ? +y : k === "_id" ? String(y) : y; if (cx < cy) return -dir; if (cx > cy) return dir; } return 0; }); return q; },
      skip: (n) => { call.skip = n; rows = rows.slice(n); return q; },
      limit: (n) => { call.limit = n; rows = rows.slice(0, n); return q; },
      then: (ok, bad) => Promise.resolve(rows).then(ok, bad),
    };
    return q;
  };
  Gallery.countDocuments = async (query = {}) => docs.filter(sift(query)).length;
  return call;
};

test("gallery sorting: all four orders, ties by newest, missing counters, filters, search and paging", async () => {
  const saveFind = Gallery.find, saveCount = Gallery.countDocuments, keep = docs.splice(0);
  try {
    const day = (n) => new Date(Date.UTC(2026, 0, n));
    const a = mkDoc({ title: "Alpha sunset",  device: "Mobile",  category: "Top",     views: 50, downloads: 1, date_created: day(1) });
    const b = mkDoc({ title: "Bravo sunset",  device: "Mobile",  category: "Top",     views: 50, downloads: 9, date_created: day(5) }); // same views as a, newer
    const c = mkDoc({ title: "Charlie",       device: "Mobile",  category: "Premium", views: 7,  downloads: 9, date_created: day(3) }); // same downloads as b, older
    const d = mkDoc({ title: "Delta sunset",  device: "Desktop", category: "Top",     views: 99, downloads: 0, date_created: day(4) });
    const e = mkDoc({ title: "Echo",          device: "Mobile",  category: "Top",     views: 0,  downloads: 0, date_created: day(2) });
    const f = mkDoc({ title: "Foxtrot",       device: "Mobile",  category: "Top",     date_created: day(6) }); f.set("views", undefined); f.set("downloads", undefined); // an old artwork with no counters
    const call = emulateFind();
    const get = async (qs) => { const r = await fetch(`${base}/artverse/artworks?${qs}`); return { status: r.status, body: await r.json() }; };
    const titles = (res) => res.body.items.map((i) => i.title);

    assert.deepEqual(titles(await get("sort=views")),     ["Delta sunset", "Bravo sunset", "Alpha sunset", "Charlie", "Echo", "Foxtrot"]); // 99, then 50 and 50 (newest first), 7, 0, none
    assert.deepEqual(titles(await get("sort=downloads")), ["Bravo sunset", "Charlie", "Alpha sunset", "Delta sunset", "Echo", "Foxtrot"]); // 9 and 9 (newest first), 1, then 0 and 0 (newest first), then the artwork with no counter at all: MongoDB puts a missing value below 0
    assert.deepEqual(titles(await get("sort=latest")),    ["Foxtrot", "Bravo sunset", "Delta sunset", "Charlie", "Echo", "Alpha sunset"]);
    assert.deepEqual(titles(await get("sort=oldest")),    ["Alpha sunset", "Echo", "Charlie", "Delta sunset", "Bravo sunset", "Foxtrot"]);
    assert.deepEqual(titles(await get("")), titles(await get("sort=latest")), "without sort the order is the old one");

    // sorting applies to the whole collection, then the page is cut, and works with the filters and the search
    assert.deepEqual(titles(await get("sort=views&limit=2&page=1")), ["Delta sunset", "Bravo sunset"]);
    assert.deepEqual(titles(await get("sort=views&limit=2&page=2")), ["Alpha sunset", "Charlie"]);
    assert.deepEqual(titles(await get("sort=views&limit=2&page=3")), ["Echo", "Foxtrot"]);
    const mobileTop = await get("sort=downloads&device=Mobile&category=Top");
    assert.deepEqual(titles(mobileTop), ["Bravo sunset", "Alpha sunset", "Echo", "Foxtrot"]);
    assert.equal(mobileTop.body.total, 4);
    const searched = await get("sort=views&q=sunset&device=Mobile&limit=1&page=2");
    assert.deepEqual(titles(searched), ["Alpha sunset"]); // Mobile + sunset: Bravo, Alpha. Page 2 of 1 per page.
    assert.equal(searched.body.total, 2);
    assert.equal(searched.body.totalPages, 2);
    assert.deepEqual(call.sort, { views: -1, date_created: -1, _id: -1 });
    assert.equal(call.skip, 1);

    // refused values
    for (const bad of ["sort=random", "sort=", "sort=views&sort=latest", "sort=__proto__"]) assert.equal((await get(bad)).status, 400, bad);
  } finally { Gallery.find = saveFind; Gallery.countDocuments = saveCount; docs.splice(0, docs.length, ...keep); }
});

// ---------- SEO: sitemap, robots.txt, listing pages ----------
test("sitemap.xml: real XML with the right content type, published artworks in, nothing private", async () => {
  const art = mkDoc({ category: "Premium", title: "Sitemap Sunset", device: "Desktop", width: 1920, height: 1080 });
  const res = await fetch(`${base}/sitemap.xml`, { headers: { accept: "text/html" } }); // even a browser-style request gets XML, never the React page
  const xml = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^application\/xml/);
  assert.match(xml, /^<\?xml version="1.0"/);
  assert.equal(xml.includes('<div id="root">'), false);
  assert.match(xml, new RegExp(`<loc>https://artversestore\\.in/artwork/sitemap-sunset-${art._id}</loc>`));
  assert.match(xml, /<loc>https:\/\/artversestore\.in\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/artversestore\.in\/wallpapers\/desktop\/premium<\/loc>/);
  assert.equal(/127\.0\.0\.1|localhost|onrender|originalKey|previewKey|admin|\/artverse\//.test(xml), false);
});

test("sitemap.xml follows the database: a removed artwork leaves it, a new one appears, no restart needed", async () => {
  const art = mkDoc({ category: "Top", title: "Short Lived" });
  assert.match(await (await fetch(`${base}/sitemap.xml`)).text(), new RegExp(`short-lived-${art._id}`));
  docs.splice(docs.indexOf(art), 1); // the admin deleted it
  assert.equal((await (await fetch(`${base}/sitemap.xml`)).text()).includes(String(art._id)), false);
});

test("sitemap.xml: a database failure is a plain 500, never a broken or HTML sitemap", async () => {
  const original = Gallery.find;
  Gallery.find = () => { throw new Error("db down"); };
  try {
    const res = await fetch(`${base}/sitemap.xml`);
    assert.equal(res.status, 500);
    assert.match(res.headers.get("content-type"), /text\/plain/);
  } finally { Gallery.find = original; }
});

test("robots.txt is plain text and points to the sitemap", async () => {
  const res = await fetch(`${base}/robots.txt`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/plain/);
  const txt = await res.text();
  assert.match(txt, /Sitemap: https:\/\/artversestore\.in\/sitemap\.xml/);
  assert.match(txt, /Disallow: \/admin/);
});

test("listing page: own title, description and canonical in the HTML; unknown listings are 404", async () => {
  const original = Gallery.find;
  const mobile = docs.filter((d) => d.device === "Mobile" && d.category === "Top");
  Gallery.find = (filter) => { const rows = docs.filter((d) => (!filter?.device || d.device === filter.device) && (!filter?.category || d.category === filter.category)); const q = { sort: () => q, limit: () => q, then: (ok, bad) => Promise.resolve(rows).then(ok, bad) }; return q; };
  try {
    const res = await fetch(`${base}/wallpapers/mobile/top`);
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /<title>Top Mobile Wallpapers \| Artverse<\/title>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/artversestore\.in\/wallpapers\/mobile\/top" \/>/);
    assert.match(html, /<meta property="og:url" content="https:\/\/artversestore\.in\/wallpapers\/mobile\/top"/);
    assert.equal(html.includes("Generic"), false);
    assert.match(html, /<div id="root">/);
    assert.ok(mobile.length === 0 || html.includes("<noscript>"));
    assert.match(await (await fetch(`${base}/wallpapers/desktop`)).text(), /<title>Desktop Wallpapers/);
    for (const bad of ["tablet", "mobile/epic", "mobile/top/extra"]) assert.equal((await fetch(`${base}/wallpapers/${bad}`)).status, 404, bad);
    assert.equal((await fetch(`${base}/wallpapers/mobile`, { headers: { "x-artverse-shell": "1" } })).status, 404);
  } finally { Gallery.find = original; }
});

// ---------- Upload form price validation (these are refused BEFORE any file goes to R2, so nothing is stored) ----------
test("upload: custom price is validated before anything is stored; free uploads cannot have one", async () => {
  const send = async (fields) => {
    const form = new FormData();
    form.append("image", new Blob([Buffer.from("not-really-a-jpeg")], { type: "image/jpeg" }), "a.jpg");
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    const res = await fetch(`${base}/artverse/upload`, { method: "POST", headers: ADMIN, body: form });
    return { status: res.status, body: await res.json() };
  };
  assert.equal((await send({ device: "Mobile", category: "Top", priceMode: "custom", customInr: "20" })).status, 400);
  assert.match((await send({ device: "Mobile", category: "Top", priceMode: "custom", customInr: "20" })).body.error, /free/i);
  assert.equal((await send({ device: "Mobile", category: "Premium", priceMode: "custom", customInr: "abc" })).status, 400);
  assert.equal((await send({ device: "Mobile", category: "Premium", priceMode: "custom", customInr: "20", customRegions: "{bad" })).status, 400);
  assert.equal((await send({ device: "Mobile", category: "Premium", priceMode: "weird" })).status, 400);
  assert.equal((await send({ device: "Mobile", category: "Premium", priceMode: "custom", customInr: "20", customRegions: JSON.stringify({ US: "-1" }) })).status, 400);
});
