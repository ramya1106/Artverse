// END TO END upload of very large pictures through the REAL pipeline: Express route, multer, Sharp, the AWS SDK and
// the R2 code in r2.js. The storage is a local S3 SERVER (s3rver) instead of Cloudflare R2: same S3 protocol, same
// multipart upload code, but it is not R2. The database is a stand-in (Gallery.create is replaced, no MongoDB here).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import crypto from "node:crypto";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import S3rver from "s3rver";

const free = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });
const work = fs.mkdtempSync(path.join(os.tmpdir(), "artverse-big-"));
let s3, base, server, Gallery, r2;
const saved = [];
const ADMIN = { authorization: `Bearer ${jwt.sign({ role: "admin" }, "test-secret")}` };

before(async () => {
  const port = await free();
  s3 = new S3rver({ port, address: "127.0.0.1", silent: true, directory: path.join(work, "s3"), configureBuckets: [{ name: "t-originals" }, { name: "t-public" }] });
  await s3.run();
  Object.assign(process.env, {
    NODE_ENV: "test", PORT: "0", TRUST_PROXY: "1", JWT_SECRET: "test-secret", ADMIN_USERNAME: "a", ADMIN_PASSWORD_HASH: "x",
    RAZORPAY_KEY_ID: "rzp_test_dummy", RAZORPAY_KEY_SECRET: "dummy", MONGO_URI: "mongodb://127.0.0.1:1/none", PREMIUM_PRICE_RUPEES: "9",
    R2_ENDPOINT: `http://127.0.0.1:${port}`, R2_ACCESS_KEY_ID: "S3RVER", R2_SECRET_ACCESS_KEY: "S3RVER", R2_BUCKET_ORIGINALS: "t-originals",
    R2_BUCKET_PUBLIC: "t-public", R2_PUBLIC_URL: "https://cdn.test",
  });
  delete process.env.MAX_IMAGE_MEGAPIXELS; // the default limit is what is tested
  mongoose.set("bufferCommands", false);
  mongoose.connect = async () => mongoose;
  const mod = await import("../index.js");
  server = mod.server;
  await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
  base = `http://127.0.0.1:${server.address().port}`;
  Gallery = mongoose.model("Gallery");
  Gallery.create = async (doc) => { const d = new Gallery(doc); saved.push(d); return d; };
  r2 = await import("../r2.js");
});
after(async () => { server?.close(); await s3?.close(); fs.rmSync(work, { recursive: true, force: true }); });

const makeJpeg = async (name, width, height, extra = {}) => {
  const file = path.join(work, name);
  await sharp({ create: { width, height, channels: 3, background: { r: 40, g: 90, b: 160 }, noise: { type: "gaussian", mean: 128, sigma: 8 } } }).jpeg({ quality: 55 }).withMetadata(extra).toFile(file);
  return file;
};
const upload = async (file, fields) => {
  const form = new FormData();
  const buf = fs.readFileSync(file);
  form.append("image", new Blob([buf], { type: file.endsWith(".png") ? "image/png" : file.endsWith(".mp4") ? "video/mp4" : "image/jpeg" }), path.basename(file));
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(`${base}/artverse/upload`, { method: "POST", headers: ADMIN, body: form });
  return { status: res.status, body: await res.json() };
};
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const fetchKey = async (bucket, key) => { const out = path.join(work, `dl-${crypto.randomUUID()}`); await r2.getFile({ bucket, key, filePath: out }); return out; };
const listPublic = () => r2.listKeys("t-public", "");
const listOriginals = () => r2.listKeys("t-originals", "");

test("a normal image still uploads: original kept byte for byte, preview made", async () => {
  const file = await makeJpeg("normal.jpg", 1600, 2400);
  const res = await upload(file, { device: "Mobile", category: "Top" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.width, res.body.height], [1600, 2400]);
  const doc = saved.at(-1);
  assert.equal(sha(await fetchKey("t-originals", doc.get("originalKey"))), sha(file));
  const pm = await sharp(await fetchKey("t-public", doc.get("previewKey"))).metadata();
  assert.deepEqual([pm.format, pm.width, pm.height], ["webp", 667, 1000]);
});

test("a 120 megapixel JPEG (over the old 100 MP limit) is accepted; the original is identical in storage; the preview is 1000px", async () => {
  const file = await makeJpeg("mp120.jpg", 12000, 10000);
  assert.ok(fs.statSync(file).size < 100 * 1024 * 1024, "test file must be within the 100 MB upload limit");
  const before = (await listOriginals()).length;
  const res = await upload(file, { device: "Desktop", category: "Premium", title: "big" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.width, res.body.height], [12000, 10000]);
  const orig = saved.at(-1);
  const originalKey = orig.get("originalKey"), previewKey = orig.get("previewKey"), downloadKey = orig.get("watermarkedKey");
  assert.equal((await listOriginals()).length, before + 1);
  // original preserved exactly
  assert.equal(sha(await fetchKey("t-originals", originalKey)), sha(file));
  // preview: WEBP, longest side 1000, same shape
  const previewFile = await fetchKey("t-public", previewKey);
  const pm = await sharp(previewFile).metadata();
  assert.equal(pm.format, "webp");
  assert.equal(Math.max(pm.width, pm.height), 1000);
  assert.equal(pm.width, 1000); assert.equal(pm.height, Math.round(1000 * 10000 / 12000));
  // premium watermarked download exists and is capped at 36 MP
  const dm = await sharp(await fetchKey("t-public", downloadKey)).metadata();
  assert.equal(dm.format, "jpeg");
  assert.ok(dm.width * dm.height <= 36_000_000 && dm.width * dm.height > 30_000_000, `${dm.width}x${dm.height}`);
});

test("a free 190 megapixel picture (just under the new limit) works and its clean preview has no watermark step", async () => {
  const file = await makeJpeg("mp190.jpg", 19000, 10000);
  const res = await upload(file, { device: "Desktop", category: "Top" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const doc = saved.at(-1);
  assert.equal(doc.get("watermarkedKey"), undefined);
  assert.equal(sha(await fetchKey("t-originals", doc.get("originalKey"))), sha(file));
});

test("a sideways (EXIF rotated) large photo is reported the right way up", async () => {
  const file = await makeJpeg("rot.jpg", 14000, 9000, { orientation: 6 });
  const res = await upload(file, { device: "Mobile", category: "Top" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.width, res.body.height], [9000, 14000]);
});

test("above the limit: clear 413 message, nothing stored, and the server stays up", async () => {
  const files = [await makeJpeg("mp230.jpg", 23000, 10000)];
  const bomb = path.join(work, "bomb.png"); // a flat 25000 x 25000 (625 MP) PNG is only a few MB: the classic decompression bomb
  await sharp({ create: { width: 25000, height: 25000, channels: 3, background: { r: 1, g: 2, b: 3 } }, limitInputPixels: false }).png({ compressionLevel: 9 }).toFile(bomb);
  assert.ok(fs.statSync(bomb).size < 100 * 1024 * 1024);
  files.push(bomb);
  const originalsBefore = (await listOriginals()).length, publicBefore = (await listPublic()).length, savedBefore = saved.length;
  for (const file of files) {
    const res = await upload(file, { device: "Desktop", category: "Premium" });
    assert.equal(res.status, 413, `${path.basename(file)} ${JSON.stringify(res.body)}`);
    assert.match(res.body.error, /too large to process safely/);
    assert.match(res.body.error, /200 megapixels/);
    assert.match(res.body.error, /resize it and upload again/);
  }
  assert.equal((await listOriginals()).length, originalsBefore);
  assert.equal((await listPublic()).length, publicBefore);
  assert.equal(saved.length, savedBefore);
  const health = await fetch(`${base}/artverse/admin/me`, { headers: ADMIN });
  assert.equal(health.status, 200); // still serving
});

// The exact boundary: 100 MB means 100 x 1024 x 1024 bytes, what a file explorer shows
const LIMIT = 100 * 1024 * 1024;
const padTo = (name, bytes) => { // a real JPEG with zero bytes after its end marker, which readers ignore
  const file = path.join(work, name);
  const jpg = fs.readFileSync(path.join(work, "pad-src.jpg"));
  fs.writeFileSync(file, Buffer.concat([jpg, Buffer.alloc(bytes - jpg.length)]));
  return file;
};

test("a real image of exactly 100 MB is accepted, the original in storage is identical and the preview is made", async () => {
  fs.writeFileSync(path.join(work, "pad-src.jpg"), await sharp({ create: { width: 1600, height: 900, channels: 3, background: { r: 9, g: 80, b: 160 } } }).jpeg().toBuffer());
  const file = padTo("exact100.jpg", LIMIT);
  assert.equal(fs.statSync(file).size, LIMIT);
  const before = (await listOriginals()).length;
  const res = await upload(file, { device: "Desktop", category: "Top" });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.width, res.body.height], [1600, 900]);
  assert.equal((await listOriginals()).length, before + 1);
  const stored = await fetchKey("t-originals", saved.at(-1).get("originalKey")); // a path to the downloaded copy
  assert.equal(fs.statSync(stored).size, LIMIT);
  assert.ok(fs.readFileSync(stored).equals(fs.readFileSync(file)));
});

test("one byte over 100 MB is refused with a clear 413 and nothing is stored", async () => {
  const file = padTo("over100.jpg", LIMIT + 1);
  const originalsBefore = (await listOriginals()).length, publicBefore = (await listPublic()).length, savedBefore = saved.length;
  const res = await upload(file, { device: "Desktop", category: "Top" });
  assert.equal(res.status, 413, JSON.stringify(res.body));
  assert.match(res.body.error, /Images can be up to 100 MB/);
  assert.equal((await listOriginals()).length, originalsBefore);
  assert.equal((await listPublic()).length, publicBefore);
  assert.equal(saved.length, savedBefore);
});

test("an image between the old and new limit (60 MB) is accepted, and 100 MB of non-image data is refused as not an image, not as too large", async () => {
  fs.writeFileSync(path.join(work, "pad-src.jpg"), await sharp({ create: { width: 800, height: 450, channels: 3, background: { r: 200, g: 20, b: 20 } } }).jpeg().toBuffer());
  assert.equal((await upload(padTo("mb60.jpg", 60 * 1024 * 1024), { device: "Mobile", category: "Top" })).status, 200);
  const junk = path.join(work, "junk100.jpg");
  fs.writeFileSync(junk, Buffer.alloc(LIMIT, 1));
  const res = await upload(junk, { device: "Mobile", category: "Top" });
  assert.equal(res.status, 415, JSON.stringify(res.body)); // it passed the size check
});

test("the video limit is unchanged: exactly 100 MB passes the size check, one byte more is refused", async () => {
  const ok = path.join(work, "v100.mp4"), over = path.join(work, "v100p1.mp4");
  fs.writeFileSync(ok, Buffer.alloc(LIMIT, 2)); fs.writeFileSync(over, Buffer.alloc(LIMIT + 1, 2));
  const resOver = await upload(over, { device: "Desktop", category: "Live Wallpapers" });
  assert.equal(resOver.status, 413);
  assert.match(resOver.body.error, /Videos can be up to 100 MB/);
  const resOk = await upload(ok, { device: "Desktop", category: "Live Wallpapers" });
  assert.notEqual(resOk.status, 413, JSON.stringify(resOk.body));
});

test("a file that is not a picture is still refused with the old message", async () => {
  const txt = path.join(work, "fake.jpg");
  fs.writeFileSync(txt, "this is not an image");
  const res = await upload(txt, { device: "Desktop", category: "Top" });
  assert.equal(res.status, 415);
});
