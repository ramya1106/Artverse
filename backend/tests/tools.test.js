import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startServer, stopServer, adminToken, api, db, clearAll, imageForm } from "./helpers.js";
import { media } from "../media.js";
import { resetLinkLimit } from "../visitors.js";
import { checkProtection } from "../scripts/checks.js";
import { runReset } from "../scripts/reset-test-data.js";
import { parseArgs, sha256 } from "../scripts/lib.js";

let lines, token, bucket;
const gallery = () => db().collection("gallery");
const log = (l) => lines.push(l);
const text = () => lines.join("\n");

before(async () => { await startServer(); token = await adminToken(); });
after(stopServer);
beforeEach(async () => { await clearAll(); lines = []; resetLinkLimit(); bucket = new Map(); });

// A pretend R2 that only remembers which files exist, enough for the cleanup script
const fakeStorage = () => {
  const failing = new Set();
  return {
    failing,
    put: (b, key) => bucket.set(`${b}:${key}`, true),
    listAssets: async () => [...bucket.keys()].map((k) => { const i = k.indexOf(":"); return { bucket: k.slice(0, i), key: k.slice(i + 1) }; }),
    media: { destroyAssets: async (list) => {
      const failed = [];
      for (const a of list) { if (failing.has(a.key)) { failed.push({ ...a, reason: "boom" }); continue; } bucket.delete(`${a.bucket}:${a.key}`); }
      return failed;
    } },
  };
};
const r2Doc = (n, extra = {}) => ({ imageURL: `https://media.example.test/previews/p${n}.webp`, category: "Top", device: "Mobile", mediaType: "image", storage: "r2", originalKey: `originals/o${n}.png`, previewKey: `previews/p${n}.webp`, originalProtected: true, date_created: new Date(), ...extra });

describe("checkProtection (what verify-protection and staging-test rely on)", () => {
  // A pretend web: every address answers with the status given for it
  const make = (overrides = {}) => {
    const answers = { signed: 206, direct: 403, viaPublic: 404, expired: 403, forged: 403, preview: 200, ...overrides };
    const body = Buffer.from("original bytes");
    return {
      http: { get: async (url) => {
        const key = url.split("//")[1];
        const status = answers[key];
        return { status, body: key === "preview" ? Buffer.from("img") : key === "signed" ? body : Buffer.alloc(0), contentType: key === "preview" ? "image/webp" : "" };
      } },
      links: { signed: async () => "https://signed", expired: async () => "https://expired", forged: async () => "https://forged", direct: () => "https://direct", viaPublic: () => "https://viaPublic" },
      body,
    };
  };
  const run = (ctx, extra = {}) => checkProtection(ctx, { previewUrl: "https://preview", strict: true, ...extra });

  it("passes when only the signed link works and the preview loads", async () => {
    assert.deepEqual(await run(make()), []);
  });
  it("passes a full check against the exact file", async () => {
    const ctx = make({ signed: 200 });
    assert.deepEqual(await run(ctx, { expectSha256: sha256(ctx.body), expectBytes: ctx.body.length }), []);
  });
  it("reports every way around the protection", async () => {
    assert.match((await run(make({ direct: 200 }))).join("|"), /PUBLIC/);
    assert.match((await run(make({ viaPublic: 200 }))).join("|"), /public domain/);
    assert.match((await run(make({ expired: 200 }))).join("|"), /expired signed link still works/);
    assert.match((await run(make({ forged: 200 }))).join("|"), /changed signature works/);
  });
  it("reports a broken link, a wrong file and a broken preview", async () => {
    assert.match((await run(make({ signed: 403 }))).join("|"), /signed link gave status 403/);
    const ctx = make({ signed: 200 });
    assert.match((await run(ctx, { expectSha256: sha256(Buffer.from("something else")) })).join("|"), /different checksum/);
    assert.match((await run(make({ preview: 404 }))).join("|"), /preview did not load/);
  });
});

describe("reset-test-data command", () => {
  let snapshots, ids;
  const ctx = (storage, over = {}) => ({
    gallery: gallery(), download: db().collection("download"), payments: db().collection("payments"),
    media: storage.media, listAssets: storage.listAssets,
    razorpayKeyId: "rzp_test_abc123", dbName: "artverse_test", bucketNames: "artverse-originals + artverse-public",
    snapshot: (name, docs) => { snapshots[name] = docs; }, log, ...over,
  });
  const APPLY = { apply: true, "confirm-database": "artverse_test" };
  const count = (name) => db().collection(name).countDocuments();
  let storage;

  // Test data like the real situation: R2 artworks, a video, an older Cloudinary artwork, test downloads and payments
  beforeEach(async () => {
    snapshots = {}; storage = fakeStorage();
    const image = await gallery().insertOne(r2Doc(1));
    const video = await gallery().insertOne({ imageURL: "https://media.example.test/videos/v1.mp4", category: "Live Wallpapers", device: "Mobile", mediaType: "video", storage: "r2", videoKey: "videos/v1.mp4", date_created: new Date() });
    const older = await gallery().insertOne({ imageURL: "https://res.cloudinary.com/x/image/upload/v1/old.jpg", category: "Epic", mediaType: "image", date_created: new Date() });
    ids = { image: String(image.insertedId), video: String(video.insertedId), older: String(older.insertedId) };
    storage.put("artverse-originals", "originals/o1.png"); storage.put("artverse-public", "previews/p1.webp"); storage.put("artverse-public", "videos/v1.mp4");
    await db().collection("download").insertMany([{ artworkId: ids.image, date_time: new Date() }, { artworkId: ids.video }, { artworkId: ids.older }, { artworkId: "deleted-long-ago" }]);
    await db().collection("payments").insertMany([
      { razorpayOrderId: "o1", razorpayPaymentId: "pay_1", artworkId: ids.image, amount: 100, refundedAmount: 0, status: "paid" },
      { razorpayOrderId: "o2", artworkId: ids.older, amount: 100, status: "created" },
    ]);
    await db().collection("stats").insertOne({ instagramFollowers: 4321, totalViews: 99 });
  });

  it("a dry run only reports and changes nothing", async () => {
    const r = await runReset({}, ctx(storage));
    assert.equal(r.dryRun, true);
    assert.equal(await count("gallery"), 3); assert.equal(await count("download"), 4);
    assert.equal((await storage.listAssets()).length, 3);
    assert.deepEqual(snapshots, {});
    assert.match(text(), /Artworks: +3/); assert.match(text(), /1 older artwork\(s\) still in Cloudinary whose files are NOT deleted/);
    assert.match(text(), /Dry run, nothing was changed/);
  });

  it("refuses to run with a live, missing or unknown Razorpay key, and without the exact database name", async () => {
    for (const key of ["rzp_live_abc", undefined, "", "something"]) await assert.rejects(runReset(APPLY, ctx(storage, { razorpayKeyId: key })), /not a test key/);
    await assert.rejects(runReset({ apply: true }, ctx(storage)), /--confirm-database artverse_test/);
    await assert.rejects(runReset({ apply: true, "confirm-database": "artverse" }, ctx(storage)), /must match/);
    assert.equal(await count("gallery"), 3);
  });

  it("deletes the artworks, their R2 files and their download records, and keeps everything else", async () => {
    storage.put("artverse-public", "previews/leftover.webp");
    const r = await runReset(APPLY, ctx(storage));
    assert.equal(r.ok, true); assert.equal(r.summary.artworksDeleted, 3);
    assert.equal(await count("gallery"), 0); assert.equal(await count("download"), 0);
    assert.deepEqual((await storage.listAssets()).map((a) => a.key), ["previews/leftover.webp"], "only the unrelated leftover remains, it was not asked for");
    assert.equal(await count("payments"), 2, "payments are kept unless --include-payments");
    const stats = await db().collection("stats").findOne({});
    assert.deepEqual([stats.instagramFollowers, stats.totalViews], [4321, 99], "followers and views are never touched");
    const names = (await db().listCollections().toArray()).map((c) => c.name);
    for (const n of ["gallery", "download", "payments", "stats"]) assert.ok(names.includes(n), `${n} collection must still exist`);
    assert.ok((await db().collection("download").indexes()).some((i) => /dedupeKey/.test(i.name)), "the unique download index is still there");
    assert.match(text(), /files stay in Cloudinary/);
  });

  it("saves a copy first, and deletes the payments and leftovers only when asked", async () => {
    storage.put("artverse-originals", "originals/leftover.png");
    const r = await runReset({ ...APPLY, "include-payments": true, "include-orphans": true }, ctx(storage));
    assert.equal(r.ok, true);
    assert.equal(snapshots.gallery.length, 3); assert.equal(snapshots.payments.length, 2);
    assert.equal(await count("payments"), 0);
    assert.equal((await storage.listAssets()).length, 0);
    assert.equal((await api("/artverse/admin/revenue", { token })).json.net, 0);
  });

  it("keeps an artwork, its downloads and its payments if its files cannot be deleted, and finishes on the next run", async () => {
    storage.failing.add("originals/o1.png");
    let r = await runReset({ ...APPLY, "include-payments": true, "include-orphans": true }, ctx(storage));
    assert.equal(r.ok, false); assert.equal(r.summary.artworksKept, 1);
    assert.match(text(), /KEPT/);
    assert.equal(await count("gallery"), 1);
    assert.equal((await db().collection("download").find({}).toArray()).filter((d) => d.artworkId === ids.image).length, 1);
    assert.equal((await db().collection("payments").find({}).toArray()).filter((p) => p.artworkId === ids.image).length, 1);
    assert.ok(bucket.has("artverse-originals:originals/o1.png"), "files of a kept artwork are not swept as leftovers");
    storage.failing.clear(); lines = [];
    r = await runReset({ ...APPLY, "include-payments": true, "include-orphans": true }, ctx(storage));
    assert.equal(r.ok, true); assert.equal(await count("gallery"), 0); assert.equal(await count("payments"), 0); assert.equal(bucket.size, 0);
  });

  it("is harmless on an empty gallery, and carries on if the buckets cannot be listed", async () => {
    await runReset(APPLY, ctx(storage));
    assert.equal((await runReset(APPLY, ctx(storage))).ok, true);
    await gallery().insertOne(r2Doc(9));
    const r = await runReset({ ...APPLY, "include-orphans": true }, ctx(storage, { listAssets: async () => { throw new Error("rate limited"); } }));
    assert.match(text(), /Could not list the R2 buckets/); assert.equal(r.ok, true);
  });

  it("reads its arguments", () => {
    assert.deepEqual(parseArgs(["--apply", "--confirm-database", "artverse", "--include-payments"]), { apply: true, "confirm-database": "artverse", "include-payments": true });
  });
});

describe("a fresh start after the reset", () => {
  it("new uploads use the private original, counts start at zero, and the payment and revenue code is still alive", async () => {
    const storage = fakeStorage();
    await gallery().insertOne({ imageURL: "https://res.cloudinary.com/x/image/upload/v1/old.jpg", category: "Epic", mediaType: "image", date_created: new Date() });
    await db().collection("download").insertOne({ artworkId: "x", date_time: new Date() });
    await db().collection("payments").insertOne({ razorpayOrderId: "o1", razorpayPaymentId: "p1", artworkId: "x", amount: 100, status: "paid", refundedAmount: 0 });
    await runReset({ apply: true, "confirm-database": "artverse_test", "include-payments": true }, {
      gallery: gallery(), download: db().collection("download"), payments: db().collection("payments"), media: storage.media, listAssets: storage.listAssets,
      razorpayKeyId: "rzp_test_x", dbName: "artverse_test", bucketNames: "x", snapshot() {}, log,
    });
    assert.deepEqual((await api("/artverse/gallery")).json, []);
    const stats = (await api("/artverse/stats")).json;
    assert.deepEqual([stats.totalDownloads, stats.totalPosts], [0, 0]);

    media.uploadImage = async () => ({ originalKey: "originals/n1.png", previewKey: "previews/n1.webp", previewUrl: "https://media.example.test/previews/n1.webp", width: 100, height: 200, assets: [] });
    const up = await api("/artverse/upload", { method: "POST", token, form: imageForm("Premium", "Mobile") });
    assert.equal(up.status, 200); assert.equal(up.json.originalProtected, true); assert.match(up.json.imageURL, /previews\//);
    assert.equal(up.json.originalKey, undefined);
    assert.equal((await gallery().findOne({})).originalKey, "originals/n1.png");

    assert.equal((await api("/artverse/payment/order", { method: "POST", body: { artworkId: "64b7f0c2a1b2c3d4e5f60718" } })).status, 404);
    assert.equal((await api("/artverse/payment/verify", { method: "POST", body: { razorpay_order_id: "o", razorpay_payment_id: "p", razorpay_signature: "bad" } })).status, 400);
    assert.equal((await api("/artverse/payment/webhook", { method: "POST", headers: { "x-razorpay-signature": "bad" }, body: { event: "x" } })).status, 400);
    const body = JSON.stringify({ event: "payment.failed", payload: {} });
    const signature = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
    const okHook = await fetch("http://127.0.0.1:8123/artverse/payment/webhook", { method: "POST", headers: { "Content-Type": "application/json", "x-razorpay-signature": signature }, body });
    assert.equal(okHook.status, 200, "a correctly signed webhook is accepted");
    const revenue = await api("/artverse/admin/revenue", { token });
    assert.equal(revenue.status, 200); assert.equal(revenue.json.net, 0);
  });
});
