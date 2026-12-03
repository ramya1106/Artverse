import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { startServer, stopServer, adminToken, api, db, oid, clearAll, imageForm, videoForm } from "./helpers.js";
import { media, assetsToDestroy } from "../media.js";
import { makePreview, readImage, watermarkRow } from "../preview.js";
import { UploadError, describeUploadError } from "../uploads.js";
import { resetLinkLimit } from "../visitors.js";

const real = { ...media };
let token, dir;

before(async () => { await startServer(); token = await adminToken(); dir = fs.mkdtempSync(path.join(os.tmpdir(), "artverse-media-test-")); });
after(async () => { fs.rmSync(dir, { recursive: true, force: true }); await stopServer(); });
beforeEach(async () => { await clearAll(); Object.assign(media, real); resetLinkLimit(); });

// A real picture file made with Sharp. The colour is flat so the watermark is easy to find.
const makeImage = async (name, width, height, { format = "png", orientation, color = { r: 90, g: 90, b: 90 } } = {}) => {
  const file = path.join(dir, name);
  let img = sharp({ create: { width, height, channels: 3, background: color } });
  if (orientation) img = img.withMetadata({ orientation });
  await img[format]().toFile(file);
  return file;
};

describe("preview (real Sharp)", () => {
  it("is at most 1000px on the longest side, keeps the shape, and is a webp", async () => {
    for (const [w, h, pw, ph] of [[3000, 2000, 1000, 667], [2000, 3000, 667, 1000], [4000, 4000, 1000, 1000], [6000, 1000, 1000, 167]]) {
      const file = await makeImage(`shape-${w}x${h}.png`, w, h);
      const p = await makePreview(file);
      const meta = await sharp(p.buffer).metadata();
      assert.equal(meta.format, "webp");
      assert.equal(meta.width, pw, `${w}x${h}`); assert.equal(meta.height, ph, `${w}x${h}`);
      assert.deepEqual([p.originalWidth, p.originalHeight], [w, h], "the size of the original is reported");
    }
  });

  it("never makes a small picture bigger", async () => {
    const meta = await sharp((await makePreview(await makeImage("small.png", 500, 300))).buffer).metadata();
    assert.deepEqual([meta.width, meta.height], [500, 300]);
  });

  it("reads the original without changing it", async () => {
    const file = await makeImage("untouched.jpg", 2400, 1600, { format: "jpeg" });
    const before = fs.readFileSync(file);
    await makePreview(file);
    assert.ok(before.equals(fs.readFileSync(file)));
  });

  it("turns a sideways phone photo the right way up, for the preview and for the reported size", async () => {
    const file = await makeImage("sideways.jpg", 4000, 3000, { format: "jpeg", orientation: 6 }); // stored 4000x3000, shown 3000x4000
    assert.deepEqual(await readImage(file), { width: 3000, height: 4000, format: "jpeg" });
    const meta = await sharp((await makePreview(file)).buffer).metadata();
    assert.deepEqual([meta.width, meta.height], [750, 1000]);
    assert.equal(meta.exif, undefined, "the preview carries no camera data");
  });

  it("puts one row of watermark in the middle and leaves the rest of the picture alone", async () => {
    const file = await makeImage("flat.png", 3000, 2000);
    const { buffer } = await makePreview(file);
    const plain = await sharp(file).resize({ width: 1000, height: 1000, fit: "inside" }).webp({ quality: 82 }).raw().toBuffer({ resolveWithObject: true });
    const marked = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
    const { width, height, channels } = marked.info;
    let minX = width, maxX = -1, minY = height, maxY = -1, changed = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      if (Math.abs(marked.data[i] - plain.data[i]) > 12) { changed++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    }
    assert.ok(changed > 300, "the watermark is there");
    const rowShare = (maxX - minX + 1) / width;
    assert.ok(rowShare > 0.42 && rowShare < 0.56, `the row covers ${(rowShare * 100).toFixed(0)}% of the width`);
    assert.ok(Math.abs((minX + maxX) / 2 - width / 2) < 12, "centred left to right");
    assert.ok(Math.abs((minY + maxY) / 2 - height / 2) < 12, "centred top to bottom");
    assert.ok((maxY - minY + 1) / height < 0.08, "a single thin line, not spread over the picture");
  });

  it("shows ARTVERSE up to three times in the row, fewer on narrow pictures so it stays readable", async () => {
    const counts = {};
    for (const w of [1000, 667, 400, 250, 120]) counts[w] = (await watermarkRow(w)).repeats;
    assert.deepEqual(counts, { 1000: 3, 667: 2, 400: 1, 250: 1, 120: 1 });
    for (const w of [1000, 667, 400]) {
      const row = await watermarkRow(w);
      assert.ok(row.width <= w * 0.56 && row.width >= w * 0.42, `${w}: row is ${row.width}px wide`);
    }
  });

  it("refuses a file that is not a picture, whatever name it has", async () => {
    const fake = path.join(dir, "fake.png"); fs.writeFileSync(fake, "this is not an image");
    await assert.rejects(makePreview(fake), (err) => err instanceof UploadError && err.status === 415);
    const svg = path.join(dir, "vector.svg"); fs.writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await assert.rejects(readImage(svg), (err) => err instanceof UploadError && err.status === 415);
  });
});

describe("what is stored for an artwork, and the download link", () => {
  it("lists every R2 file of an artwork for deletion, and nothing for older Cloudinary artworks", () => {
    assert.deepEqual(assetsToDestroy({ originalKey: "originals/a.png", previewKey: "previews/a.webp" }),
      [{ bucket: "artverse-public", key: "previews/a.webp" }, { bucket: "artverse-originals", key: "originals/a.png" }]);
    assert.deepEqual(assetsToDestroy({ videoKey: "videos/v.mp4" }), [{ bucket: "artverse-public", key: "videos/v.mp4" }]);
    assert.deepEqual(assetsToDestroy({ imageURL: "https://res.cloudinary.com/x/image/upload/v1/a.jpg", originalPublicId: "o" }), []);
  });

  it("signs a 5 minute link to the private original, and gives public files their public address", async () => {
    const link = await real.downloadLink({ _id: "abc", originalKey: "originals/a.png" });
    const u = new URL(link.url);
    assert.ok(u.href.includes("artverse-originals") && u.pathname.endsWith("originals/a.png"));
    assert.equal(u.searchParams.get("X-Amz-Expires"), "300");
    assert.ok(Math.abs(link.expiresAt - (Date.now() / 1000 + 300)) < 5);
    assert.equal((await real.downloadLink({ _id: "v", mediaType: "video", imageURL: "https://media.example.test/videos/v.mp4" })).url, "https://media.example.test/videos/v.mp4");
  });
});

describe("upload route", () => {
  const fakeStored = () => ({
    originalKey: "originals/o1.png", previewKey: "previews/p1.webp", previewUrl: "https://media.example.test/previews/p1.webp", width: 2400, height: 3600,
    assets: [{ bucket: "artverse-originals", key: "originals/o1.png" }, { bucket: "artverse-public", key: "previews/p1.webp" }],
  });
  beforeEach(() => { media.uploadImage = async () => fakeStored(); });

  it("saves an image with the preview as its address, the device and category, and hides the storage keys", async () => {
    const form = imageForm("Premium", "Desktop");
    const res = await api("/artverse/upload", { method: "POST", token, form });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.imageURL, "https://media.example.test/previews/p1.webp");
    assert.equal(res.json.category, "Premium"); assert.equal(res.json.device, "Desktop");
    assert.equal(res.json.storage, "r2"); assert.equal(res.json.originalProtected, true);
    assert.equal(res.json.width, 2400); assert.equal(res.json.height, 3600);
    for (const f of ["originalKey", "previewKey", "videoKey", "originalPublicId"]) assert.equal(res.json[f], undefined, f);
    const row = await db().collection("gallery").findOne({});
    assert.equal(row.originalKey, "originals/o1.png"); assert.equal(row.previewKey, "previews/p1.webp");
  });

  it("never sends the storage keys from any public route, and keeps them when the admin edits the artwork", async () => {
    const up = await api("/artverse/upload", { method: "POST", token, form: imageForm("Top", "Mobile") });
    for (const p of ["/artverse/gallery", "/artverse/gallery/Top", "/artverse/gallery?device=Mobile", "/artverse/latest"]) {
      const r = await api(p);
      assert.equal(r.json.length, 1, p);
      assert.equal(JSON.stringify(r.json).includes("originals/o1"), false, p);
    }
    const patched = await api(`/artverse/admin/gallery/${up.json._id}`, { method: "PATCH", token, body: { category: "Premium" } });
    assert.equal(JSON.stringify(patched.json).includes("originals/o1"), false);
    assert.equal((await db().collection("gallery").findOne({})).originalKey, "originals/o1.png");
  });

  it("needs a device and a valid category, and only Top or Premium for images", async () => {
    const attempt = async (category, device) => (await api("/artverse/upload", { method: "POST", token, form: imageForm(category, device) })).status;
    assert.equal(await attempt("Top", "Phone"), 400);
    assert.equal(await attempt("Top", ""), 400);
    assert.equal(await attempt("Epic", "Mobile"), 400, "Epic is an older category, it is not offered any more");
    assert.equal(await attempt("Live Wallpapers", "Mobile"), 400, "only videos are Live Wallpapers");
    assert.equal(await attempt("Nope", "Mobile"), 400);
    assert.equal(await attempt("", "Mobile"), 400);
    assert.equal(await db().collection("gallery").countDocuments(), 0);
  });

  it("removes both R2 files if the database save fails", async () => {
    const destroyed = [];
    media.uploadImage = async () => ({ ...fakeStored(), width: "not a number" });
    media.destroyAssets = async (a) => { destroyed.push(...a); return []; };
    const res = await api("/artverse/upload", { method: "POST", token, form: imageForm() });
    assert.equal(res.status, 500);
    assert.deepEqual(destroyed.map((a) => a.key), ["originals/o1.png", "previews/p1.webp"]);
    assert.equal(await db().collection("gallery").countDocuments(), 0);
  });

  it("explains what went wrong when the file is not a picture or R2 refuses", async () => {
    media.uploadImage = async () => { throw new UploadError(415, "This file could not be read as an image. Use a JPG, PNG or WEBP file."); };
    let res = await api("/artverse/upload", { method: "POST", token, form: imageForm() });
    assert.equal(res.status, 415); assert.match(res.json.error, /could not be read as an image/);
    media.uploadImage = async () => { throw Object.assign(new Error("denied"), { name: "AccessDenied", $metadata: { httpStatusCode: 403 } }); };
    res = await api("/artverse/upload", { method: "POST", token, form: imageForm() });
    assert.equal(res.status, 502); assert.match(res.json.error, /R2 403 AccessDenied/); assert.match(res.json.error, /write access to both buckets/);
    assert.equal(describeUploadError(Object.assign(new Error("x"), { code: "ENOTFOUND" })).status, 504);
    assert.equal(describeUploadError(Object.assign(new Error("File storage is not configured. Missing: R2_ACCESS_KEY_ID"), { constructor: { name: "StorageConfigError" } })).status, 500);
  });

  it("stores a video as one public file, in Live Wallpapers, with the size the browser measured", async () => {
    const calls = [];
    media.uploadImage = async () => { calls.push("image"); };
    media.uploadVideo = async (file) => { calls.push(fs.existsSync(file) ? "video" : "missing"); return { videoKey: "videos/v1.mp4", url: "https://media.example.test/videos/v1.mp4", assets: [{ bucket: "artverse-public", key: "videos/v1.mp4" }] }; };
    const form = videoForm(); form.append("width", "1080"); form.append("height", "1920");
    const res = await api("/artverse/upload", { method: "POST", token, form });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(calls, ["video"]);
    assert.equal(res.json.category, "Live Wallpapers"); assert.equal(res.json.mediaType, "video"); assert.equal(res.json.device, "Mobile");
    assert.equal(res.json.imageURL, "https://media.example.test/videos/v1.mp4");
    assert.equal(res.json.width, 1080); assert.equal(res.json.height, 1920);
    assert.equal(res.json.originalProtected, false);
    assert.equal(res.json.videoKey, undefined);
    assert.equal((await db().collection("gallery").findOne({})).videoKey, "videos/v1.mp4");
  });

  it("ignores a nonsense video size, and removes the video if the database save fails", async () => {
    media.uploadVideo = async () => ({ videoKey: "videos/v1.mp4", url: "https://media.example.test/videos/v1.mp4", assets: [{ bucket: "artverse-public", key: "videos/v1.mp4" }] });
    const form = videoForm(); form.append("width", "-5"); form.append("height", "abc");
    const res = await api("/artverse/upload", { method: "POST", token, form });
    assert.equal(res.status, 200); assert.equal(res.json.width, undefined); assert.equal(res.json.height, undefined);
    const destroyed = [];
    media.destroyAssets = async (a) => { destroyed.push(...a); return []; };
    const bad = videoForm(); bad.set("device", "Phone");
    assert.equal((await api("/artverse/upload", { method: "POST", token, form: bad })).status, 400);
    Object.assign(media, { uploadVideo: async () => ({ videoKey: "videos/v2.mp4", url: "https://x", assets: [{ bucket: "artverse-public", key: "videos/v2.mp4" }] }) });
    const original = (await import("mongoose")).default.models.Gallery.create;
    (await import("mongoose")).default.models.Gallery.create = async () => { throw new Error("db down"); };
    const failed = await api("/artverse/upload", { method: "POST", token, form: videoForm() });
    (await import("mongoose")).default.models.Gallery.create = original;
    assert.equal(failed.status, 500); assert.deepEqual(destroyed.map((a) => a.key), ["videos/v2.mp4"]);
  });

  it("only the admin can upload", async () => {
    assert.equal((await api("/artverse/upload", { method: "POST", form: imageForm() })).status, 401);
  });
});

describe("delete route", () => {
  const seedHistory = async (artworkId) => {
    await db().collection("download").insertOne({ artworkId: String(artworkId), date_time: new Date() });
    await db().collection("payments").insertOne({ razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", artworkId: String(artworkId), amount: 100, status: "paid", refundedAmount: 0, verifiedAt: new Date(), createdAt: new Date() });
  };

  it("deletes the preview and the private original from R2 and keeps payment and download history", async () => {
    const row = await db().collection("gallery").insertOne({ imageURL: "https://media.example.test/previews/p.webp", category: "Premium", mediaType: "image", device: "Mobile", storage: "r2", originalKey: "originals/o.png", previewKey: "previews/p.webp" });
    await seedHistory(row.insertedId);
    let destroyed;
    media.destroyAssets = async (a) => { destroyed = a; return []; };
    const res = await api(`/artverse/admin/gallery/${row.insertedId}`, { method: "DELETE", token });
    assert.equal(res.status, 200);
    assert.deepEqual(destroyed, [{ bucket: "artverse-public", key: "previews/p.webp" }, { bucket: "artverse-originals", key: "originals/o.png" }]);
    assert.equal(await db().collection("gallery").countDocuments(), 0);
    assert.equal(await db().collection("download").countDocuments(), 1);
    assert.equal(await db().collection("payments").countDocuments(), 1);
  });

  it("deletes a video from R2, and an older Cloudinary artwork only from the database", async () => {
    const video = await db().collection("gallery").insertOne({ imageURL: "https://media.example.test/videos/v.mp4", category: "Live Wallpapers", mediaType: "video", device: "Mobile", storage: "r2", videoKey: "videos/v.mp4" });
    const older = await db().collection("gallery").insertOne({ imageURL: "https://res.cloudinary.com/x/image/upload/v1/a.jpg", category: "Epic", mediaType: "image", originalProtected: true, originalPublicId: "o" });
    const seen = [];
    media.destroyAssets = async (a) => { seen.push(a); return []; };
    assert.equal((await api(`/artverse/admin/gallery/${video.insertedId}`, { method: "DELETE", token })).status, 200);
    assert.equal((await api(`/artverse/admin/gallery/${older.insertedId}`, { method: "DELETE", token })).status, 200);
    assert.deepEqual(seen, [[{ bucket: "artverse-public", key: "videos/v.mp4" }], []], "nothing is deleted for the older artwork, its files stay in Cloudinary");
  });

  it("needs an admin token and a real id", async () => {
    assert.equal((await api(`/artverse/admin/gallery/${oid()}`, { method: "DELETE" })).status, 401);
    assert.equal((await api(`/artverse/admin/gallery/${oid()}`, { method: "DELETE", token })).status, 404);
    assert.equal((await api("/artverse/admin/gallery/not-an-id", { method: "DELETE", token })).status, 400);
  });
});

describe("Mobile and Desktop, and the subcategories", () => {
  const add = (device, category, extra = {}) => db().collection("gallery").insertOne({ imageURL: `https://media.example.test/previews/${device}-${category}.webp`, category, device, mediaType: category === "Live Wallpapers" ? "video" : "image", width: 10, height: 20, date_created: new Date(), ...extra });
  const names = (r) => r.json.map((a) => `${a.device}/${a.category}`).sort();

  beforeEach(async () => {
    for (const device of ["Mobile", "Desktop"]) for (const category of ["Top", "Premium", "Live Wallpapers"]) await add(device, category);
    await add("Mobile", "Epic");
  });

  it("All shows every artwork of the device, including older Epic ones", async () => {
    assert.deepEqual(names(await api("/artverse/gallery?device=Mobile")), ["Mobile/Epic", "Mobile/Live Wallpapers", "Mobile/Premium", "Mobile/Top"]);
    assert.deepEqual(names(await api("/artverse/gallery?device=Desktop")), ["Desktop/Live Wallpapers", "Desktop/Premium", "Desktop/Top"]);
    assert.equal((await api("/artverse/gallery")).json.length, 7, "without a device everything is returned, as before");
  });

  it("Top, Premium and Live Wallpapers each show only their own artworks, per device", async () => {
    for (const device of ["Mobile", "Desktop"]) for (const category of ["Top", "Premium", "Live Wallpapers"])
      assert.deepEqual(names(await api(`/artverse/gallery/${category}?device=${device}`)), [`${device}/${category}`]);
    assert.equal((await api("/artverse/gallery/Live%20Wallpapers")).json.length, 2);
    assert.equal((await api("/artverse/gallery/All?device=Desktop")).json.length, 3);
  });

  it("refuses an unknown device", async () => {
    assert.equal((await api("/artverse/gallery?device=Tablet")).status, 400);
    assert.equal((await api("/artverse/gallery/Top?device=Tablet")).status, 400);
  });

  it("older artworks without a device get Mobile if they are taller than wide, otherwise Desktop, and nothing else changes", async () => {
    await clearAll();
    const old = (width, height, extra = {}) => db().collection("gallery").insertOne({ imageURL: "https://res.cloudinary.com/x/image/upload/v1/a.jpg", category: "Epic", mediaType: "image", width, height, ...extra });
    const tall = await old(1000, 2000), wide = await old(2000, 1000), square = await old(1000, 1000), unknown = await old(undefined, undefined);
    const keep = await old(2000, 1000, { device: "Mobile" });
    const { fillMissingDevices } = await import("../index.js");
    await fillMissingDevices();
    const device = async (r) => (await db().collection("gallery").findOne({ _id: r.insertedId })).device;
    assert.deepEqual([await device(tall), await device(wide), await device(square), await device(unknown), await device(keep)], ["Mobile", "Desktop", "Desktop", "Desktop", "Mobile"]);
    const after = await db().collection("gallery").findOne({ _id: tall.insertedId });
    assert.equal(after.category, "Epic"); assert.equal(after.width, 1000);
    await fillMissingDevices(); // safe to run again
  });
});

describe("admin edits the category and the device", () => {
  let id;
  const patch = (body) => api(`/artverse/admin/gallery/${id}`, { method: "PATCH", token, body });
  beforeEach(async () => { id = String((await db().collection("gallery").insertOne({ imageURL: "https://x/p.webp", category: "Top", device: "Mobile", mediaType: "image", storage: "r2", originalKey: "originals/o.png" })).insertedId); });

  it("changes the category, the device, or both", async () => {
    assert.equal((await patch({ category: "Premium" })).json.category, "Premium");
    assert.equal((await patch({ device: "Desktop" })).json.device, "Desktop");
    const both = await patch({ category: "Top", device: "Mobile" });
    assert.deepEqual([both.json.category, both.json.device], ["Top", "Mobile"]);
  });

  it("refuses wrong values and videos in the wrong category", async () => {
    assert.equal((await patch({})).status, 400);
    assert.equal((await patch({ device: "Tablet" })).status, 400);
    assert.equal((await patch({ category: "Nope" })).status, 400);
    assert.equal((await patch({ category: "Epic" })).status, 400, "Epic can be kept but not chosen");
    assert.equal((await patch({ category: "Live Wallpapers" })).status, 400, "an image cannot be a Live Wallpaper");
    const video = String((await db().collection("gallery").insertOne({ imageURL: "https://x/v.mp4", category: "Live Wallpapers", device: "Mobile", mediaType: "video" })).insertedId);
    assert.equal((await api(`/artverse/admin/gallery/${video}`, { method: "PATCH", token, body: { category: "Top" } })).status, 400);
    assert.equal((await api(`/artverse/admin/gallery/${video}`, { method: "PATCH", token, body: { device: "Desktop" } })).status, 200);
  });

  it("lets an older Epic artwork keep Epic when only its device is changed, and move away from it", async () => {
    const epic = String((await db().collection("gallery").insertOne({ imageURL: "https://x/e.jpg", category: "Epic", device: "Mobile", mediaType: "image" })).insertedId);
    const call = (body) => api(`/artverse/admin/gallery/${epic}`, { method: "PATCH", token, body });
    assert.equal((await call({ category: "Epic", device: "Desktop" })).json.category, "Epic");
    assert.equal((await call({ category: "Premium" })).json.category, "Premium");
  });

  it("only the admin can edit", async () => {
    assert.equal((await api(`/artverse/admin/gallery/${id}`, { method: "PATCH", body: { category: "Premium" } })).status, 401);
  });
});

describe("pricing: only Premium costs money", () => {
  it("lists Premium at Re 1 for testing and everything else as free", async () => {
    assert.deepEqual((await api("/artverse/pricing")).json, { Epic: 0, Top: 0, Premium: 1, "Live Wallpapers": 0 });
  });

  it("does not make a payment order for a free artwork", async () => {
    for (const category of ["Top", "Epic", "Live Wallpapers"]) {
      const id = String((await db().collection("gallery").insertOne({ imageURL: "https://x/a.webp", category, device: "Mobile", mediaType: "image" })).insertedId);
      const res = await api("/artverse/payment/order", { method: "POST", body: { artworkId: id } });
      assert.equal(res.status, 400, category); assert.match(res.json.error, /free/);
    }
  });
});

describe("website views", () => {
  const view = (ua) => fetch("http://127.0.0.1:8123/artverse/views", { method: "POST", headers: ua ? { "User-Agent": ua } : {} });
  const total = async () => (await api("/artverse/stats")).json.totalViews;
  const browser = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

  it("starts at 0 and counts every page load, including repeat visits, saved in the database", async () => {
    assert.equal(await total(), 0);
    for (let i = 0; i < 3; i++) assert.equal((await view(browser)).status, 204);
    assert.equal(await total(), 3);
    assert.equal((await db().collection("stats").findOne({})).totalViews, 3, "it is stored in the database");
  });

  it("counts a long run of visits one by one without losing any", async () => {
    // The count is a single atomic $inc in MongoDB, so visitors at the same moment cannot overwrite each
    // other. The test database cannot show that (it loses simultaneous updates), so this is sequential.
    for (let i = 0; i < 25; i++) await view(browser);
    assert.equal(await total(), 25);
  });

  it("there is always exactly one stats record, created at start", async () => {
    const { ensureStatsDocument } = await import("../index.js");
    assert.equal(await db().collection("stats").countDocuments(), 0);
    await ensureStatsDocument(); await ensureStatsDocument();
    assert.equal(await db().collection("stats").countDocuments(), 1);
    await view(browser);
    assert.deepEqual([(await api("/artverse/stats")).json.totalViews, await db().collection("stats").countDocuments()], [1, 1]);
  });

  it("does not count robots, health checks or requests without a browser name", async () => {
    for (const ua of ["Googlebot/2.1", "Render/1.0", "UptimeRobot/2.0", "curl/8.0", "HeadlessChrome/120"]) await view(ua);
    assert.equal(await total(), 0);
    const http = await import("node:http");
    const bare = await new Promise((resolve) => {
      const req = http.request({ host: "127.0.0.1", port: 8123, path: "/artverse/views", method: "POST", headers: { "User-Agent": "" } }, (res) => { res.resume(); resolve(res.statusCode); });
      req.end();
    });
    assert.equal(bare, 204); assert.equal(await total(), 0);
  });

  it("only the views route counts: the stats, the gallery and the admin routes never do", async () => {
    await api("/artverse/stats"); await api("/artverse/gallery"); await api("/artverse/pricing"); await api("/artverse/admin/revenue", { token });
    assert.equal(await total(), 0);
  });

  it("is kept when the follower count is updated, and the follower count is kept when views are counted", async () => {
    await view(browser); await view(browser);
    assert.equal((await api("/artverse/stats/followers", { method: "PATCH", token, body: { instagramFollowers: 4321 } })).status, 200);
    await view(browser);
    const stats = (await api("/artverse/stats")).json;
    assert.deepEqual([stats.totalViews, stats.instagramFollowers], [3, 4321]);
    assert.equal(await db().collection("stats").countDocuments(), 1, "still one stats record");
  });

  it("stops a script that hammers the route", async () => {
    for (let i = 0; i < 130; i++) await view(browser);
    assert.equal(await total(), 120);
  });
});
