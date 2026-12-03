import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { startServer, stopServer, adminToken, db, clearAll, streamUpload, api } from "./helpers.js";
import { media } from "../media.js";
import { MAX_IMAGE_BYTES as FRONT_IMAGE, MAX_VIDEO_BYTES as FRONT_VIDEO, MAX_IMAGE_MB, MAX_VIDEO_MB, formatFileSize } from "../../artverse/src/data/uploadLimits.js";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, describeUploadError, UploadError } from "../uploads.js";

const MB = 1024 * 1024;
const real = { ...media };
let token, calls, server;

const tempFiles = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("artverse-upload-"));
const waitForTempClean = async () => { for (let i = 0; i < 40 && tempFiles().length; i++) await new Promise((r) => setTimeout(r, 25)); };

before(async () => {
  await startServer(); token = await adminToken();
  ({ server } = await import("../index.js"));
});
after(stopServer);
beforeEach(async () => {
  await clearAll(); Object.assign(media, real); calls = [];
  await waitForTempClean();
  // The fakes record what they were given. The file must exist while they run, like for real Cloudinary.
  media.uploadImage = async (input) => {
    calls.push({ kind: "image", input, existed: fs.existsSync(input), size: fs.statSync(input).size });
    return {
      originalKey: "originals/o1.png", previewKey: "previews/p1.webp", previewUrl: "https://media.example.test/previews/p1.webp", width: 4000, height: 3000,
      assets: [{ bucket: "artverse-originals", key: "originals/o1.png" }, { bucket: "artverse-public", key: "previews/p1.webp" }],
    };
  };
  media.uploadVideo = async (input) => {
    calls.push({ kind: "video", input, existed: fs.existsSync(input), size: fs.statSync(input).size });
    return { videoKey: "videos/v1.mp4", url: "https://media.example.test/videos/v1.mp4", assets: [{ bucket: "artverse-public", key: "videos/v1.mp4" }] };
  };
  media.destroyAssets = async () => [];
});

describe("the limits", () => {
  it("are 50 MB for images and 100 MB for videos, the same in the browser and on the server", () => {
    assert.equal(MAX_IMAGE_BYTES, 50 * MB); assert.equal(MAX_VIDEO_BYTES, 100 * MB);
    assert.equal(FRONT_IMAGE, MAX_IMAGE_BYTES); assert.equal(FRONT_VIDEO, MAX_VIDEO_BYTES);
    assert.equal(MAX_IMAGE_MB, 50); assert.equal(MAX_VIDEO_MB, 100);
  });
  it("sizes are shown rounded up, so a file over the limit never shows the limit's number", () => {
    assert.equal(formatFileSize(50 * MB + 1), "50.1 MB");
    assert.equal(formatFileSize(100 * MB + 1), "100.1 MB");
    assert.equal(formatFileSize(50 * MB), "50.0 MB");
  });
  it("the server waits up to 15 minutes for a request to arrive, so slow uploads of 100 MB are not cut off", () => {
    assert.equal(server.requestTimeout, 15 * 60 * 1000);
  });
});

describe("images", () => {
  it("accepts exactly 50 MB, streams it from a temp file, and deletes the temp file", async () => {
    const res = await streamUpload({ token, size: 50 * MB });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.originalProtected, true);
    assert.equal(calls.length, 1);
    assert.equal(typeof calls[0].input, "string", "the media layer is given a file path, not the whole file in memory");
    assert.equal(calls[0].existed, true); assert.equal(calls[0].size, 50 * MB);
    await waitForTempClean();
    assert.deepEqual(tempFiles(), [], "the temp file is gone");
  });

  it("refuses 50 MB plus one byte with a clear message and keeps nothing", async () => {
    const res = await streamUpload({ token, size: 50 * MB + 1 });
    assert.equal(res.status, 413);
    assert.equal(res.json.error, "This image is too large. Images can be up to 50 MB.");
    assert.equal(calls.length, 0, "R2 is never contacted");
    assert.equal(await db().collection("gallery").countDocuments(), 0);
    await waitForTempClean();
    assert.deepEqual(tempFiles(), []);
  });

  it("an image of 60 MB is refused although a video of the same size is fine", async () => {
    assert.equal((await streamUpload({ token, size: 60 * MB })).status, 413);
    const video = await streamUpload({ token, size: 60 * MB, filename: "a.mp4", mimetype: "video/mp4" });
    assert.equal(video.status, 200, JSON.stringify(video.json));
  });
});

describe("videos (Live Wallpapers)", () => {
  it("accepts exactly 100 MB and keeps the existing behaviour: public file, Live Wallpapers, free", async () => {
    const res = await streamUpload({ token, size: 100 * MB, filename: "a.mp4", mimetype: "video/mp4" });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.category, "Live Wallpapers"); assert.equal(res.json.mediaType, "video");
    assert.equal(res.json.originalProtected, false);
    assert.match(res.json.imageURL, /v1\.mp4$/);
    assert.equal(calls[0].kind, "video"); assert.equal(calls[0].size, 100 * MB);
    await waitForTempClean();
    assert.deepEqual(tempFiles(), []);
  });

  it("refuses 100 MB plus one byte with a clear message and keeps nothing", async () => {
    const res = await streamUpload({ token, size: 100 * MB + 1, filename: "a.mp4", mimetype: "video/mp4" });
    assert.equal(res.status, 413);
    assert.equal(res.json.error, "This video is too large. Videos can be up to 100 MB.");
    assert.equal(calls.length, 0);
    assert.equal(await db().collection("gallery").countDocuments(), 0);
    await waitForTempClean();
    assert.deepEqual(tempFiles(), []);
  });
});

describe("other problems are answered clearly and clean up", () => {
  it("wrong file types are refused as JSON", async () => {
    for (const [filename, mimetype] of [["a.txt", "text/plain"], ["a.webm", "video/webm"], ["a.pdf", "application/pdf"]]) {
      const res = await streamUpload({ token, size: 1000, filename, mimetype });
      assert.equal(res.status, 415, mimetype);
      assert.equal(res.json.error, "Only images and MP4 videos are allowed.");
    }
    assert.deepEqual(tempFiles(), []);
  });

  it("a wrong form field name is a clear 400", async () => {
    const res = await streamUpload({ token, size: 1000, field: "file" });
    assert.equal(res.status, 400); assert.match(res.json.error, /Unexpected file field/);
  });

  it("nobody can upload without the admin token", async () => {
    const res = await streamUpload({ size: 100 * 1024 });
    assert.equal(res.status, 401);
    assert.equal(calls.length, 0);
    assert.deepEqual(tempFiles(), []);
  });

  it("the temp file is deleted when the category is invalid", async () => {
    const res = await streamUpload({ token, size: 2 * MB, category: "Nope" });
    assert.equal(res.status, 400);
    await waitForTempClean(); assert.deepEqual(tempFiles(), []);
    assert.equal(calls.length, 0);
  });

  it("the temp file is deleted when R2 fails, and when the database save fails", async () => {
    media.uploadImage = async () => { throw new Error("r2 down"); };
    let res = await streamUpload({ token, size: 3 * MB });
    assert.equal(res.status, 500); assert.equal(res.json.error, "r2 down");
    await waitForTempClean(); assert.deepEqual(tempFiles(), []);

    const destroyed = [];
    media.uploadImage = async () => ({ originalKey: "o", previewKey: "p", previewUrl: "https://x/p.webp", width: "not a number", height: 1,
      assets: [{ bucket: "artverse-originals", key: "o" }, { bucket: "artverse-public", key: "p" }] });
    media.destroyAssets = async (a) => { destroyed.push(...a); return []; };
    res = await streamUpload({ token, size: 3 * MB });
    assert.equal(res.status, 500);
    assert.equal(destroyed.length, 2, "both Cloudinary files are removed");
    await waitForTempClean(); assert.deepEqual(tempFiles(), []);
  });

  it("explains it when R2 cannot be reached, and passes on other errors", async () => {
    media.uploadImage = async () => { throw Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" }); };
    const res = await streamUpload({ token, size: 3 * MB });
    assert.equal(res.status, 504); assert.match(res.json.error, /Could not reach the file storage/);
    assert.deepEqual(describeUploadError(new UploadError(418, "x")), { status: 418, message: "x" });
  });

  it("a connection that drops half way leaves no temp file and the server keeps working", async () => {
    const res = await streamUpload({ token, size: 40 * MB, abortAfter: 8 * MB });
    assert.equal(res.aborted, true);
    await waitForTempClean(); assert.deepEqual(tempFiles(), []);
    assert.equal(calls.length, 0);
    assert.equal((await api("/artverse/pricing")).status, 200);
    assert.equal((await streamUpload({ token, size: 1 * MB })).status, 200, "the next upload works");
  });
});

describe("memory", () => {
  // The old way kept the whole file in memory, so a 100 MB upload grew the server by 100 MB or more.
  // Streaming to a temp file keeps it small. The numbers are generous, they only need to catch the old way.
  const peakGrowth = async (work) => {
    global.gc?.();
    const base = process.memoryUsage().rss;
    let peak = base;
    const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 10);
    await work();
    clearInterval(timer);
    return (peak - base) / MB;
  };

  it("a 100 MB video upload does not grow the server by anything near 100 MB", async () => {
    const growth = await peakGrowth(async () => {
      const res = await streamUpload({ token, size: 100 * MB, filename: "a.mp4", mimetype: "video/mp4" });
      assert.equal(res.status, 200);
    });
    console.log(`    peak memory growth during a 100 MB upload: ${growth.toFixed(1)} MB`);
    assert.ok(growth < 60, `memory grew by ${growth.toFixed(0)} MB`);
  });

  it("three uploads at the same time are fine", async () => {
    const growth = await peakGrowth(async () => {
      const all = await Promise.all([1, 2, 3].map(() => streamUpload({ token, size: 70 * MB, filename: "a.mp4", mimetype: "video/mp4" })));
      assert.ok(all.every((r) => r.status === 200));
    });
    console.log(`    peak memory growth during three 70 MB uploads at once: ${growth.toFixed(1)} MB`);
    assert.ok(growth < 90, `memory grew by ${growth.toFixed(0)} MB`);
    await waitForTempClean(); assert.deepEqual(tempFiles(), []);
  });
});
