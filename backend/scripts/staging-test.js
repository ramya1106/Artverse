// A real end to end check of the Cloudflare R2 setup, before the first real upload.
// It does not touch the database or any real artwork. Everything it uploads is deleted again.
//
// Usage:   node scripts/staging-test.js [--large-image] [--large-video] [--keep] [--no-wait]
//
// What it checks:
//   1. Connection and keys: it can write, read and delete in both buckets.
//   2. The public bucket is served on R2_PUBLIC_URL, and the private bucket is not served there.
//   3. A sample image goes through the same code as a real upload: the original stays untouched in
//      the private bucket, the preview is a watermarked picture of about 1000px, a link signed by this
//      server gives back the exact original, and the original cannot be opened without that link
//      (not directly, not through the public domain, not with a changed signature, not after it expired).
//   4. It prints two preview addresses (a dark and a light picture). Open them and look at the watermark.
//   5. What the buckets send for the browser (CORS), so you know if the website may read the files.
//
// --large-image  also uploads a picture of about 93 MB (5700 x 5700), close to the biggest an artist can upload (100 MB),
//                and checks the original comes back byte for byte. This is the real test of the 100 MB image limit.
// --large-video  also uploads a 100 MB file as a video and checks that it is served with range support,
//                which video playback needs. This is the real test of the 100 MB limit.
// Both need a good connection and take a few minutes.

import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import zlib from "zlib";
import { pathToFileURL } from "url";
import { parseArgs, httpGet, sha256 } from "./lib.js";
import { checkProtection } from "./checks.js";
import { linksFor } from "./verify-protection.js";
import { media } from "../media.js";
import * as r2 from "../r2.js";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
// Wraps raw RGB rows (each starting with a filter byte) into a PNG file
const pngFrom = (width, height, raw, level) => {
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(raw, { level })), chunk("IEND", Buffer.alloc(0))]);
};

// A plain picture with a soft gradient around a base colour, so no sample file is needed
export const makePng = (width, height, base = [140, 100, 140]) => {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * (width * 3 + 1) + 1 + x * 3;
    raw[i] = (base[0] + (x * 40 / width)) | 0; raw[i + 1] = (base[1] + (y * 40 / height)) | 0; raw[i + 2] = base[2];
  }
  return pngFrom(width, height, raw, 6);
};

// A picture of random noise. It cannot be compressed, so a 4000 x 4000 one is about 48 MB.
const makeNoisePng = (width, height) => {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) crypto.randomFillSync(raw, y * row + 1, width * 3);
  return pngFrom(width, height, raw, 0);
};

export const runStaging = async (args, ctx) => {
  const results = [];
  const check = (name, pass, detail = "") => { results.push({ name, pass }); ctx.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
  const served = (res) => res.status === 200 || res.status === 206;
  const toDelete = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "artverse-staging-"));
  const originals = ctx.r2.originalsBucket(), pub = ctx.r2.publicBucket();

  try {
    // 1 and 2. Keys, buckets and what is public
    ctx.log(`Private bucket: ${originals}    Public bucket: ${pub}    Public address: ${process.env.R2_PUBLIC_URL}\n`);
    const id = crypto.randomUUID();
    const probe = { priv: `_check/${id}.txt`, pub: `_check/${id}.txt` };
    const text = Buffer.from(`artverse check ${id}`);
    await ctx.r2.putBuffer({ bucket: originals, key: probe.priv, body: text, contentType: "text/plain" });
    await ctx.r2.putBuffer({ bucket: pub, key: probe.pub, body: text, contentType: "text/plain" });
    toDelete.push({ bucket: originals, key: probe.priv }, { bucket: pub, key: probe.pub });
    check("keys work: could write to both buckets", true);

    const publicRead = await ctx.http.get(ctx.r2.publicUrl(probe.pub));
    check("the public bucket is served on the public address", served(publicRead) && publicRead.body.equals(text), `status ${publicRead.status}`);
    check("the private bucket is not served on the public address", !served(await ctx.http.get(ctx.r2.publicUrl(probe.priv))));
    check("the private bucket cannot be read without a signature", !served(await ctx.http.get(ctx.r2.directUrl(originals, probe.priv))));
    const signedProbe = await ctx.r2.signedGetUrl({ bucket: originals, key: probe.priv, filename: "check.txt", seconds: 60 });
    const signedRead = await ctx.http.get(signedProbe.url);
    check("a link signed by this server can read the private bucket", served(signedRead) && signedRead.body.equals(text), `status ${signedRead.status}`);

    // 3. A sample image through the real upload code
    const samples = [];
    for (const [label, base] of [["dark picture ", [25, 30, 55]], ["light picture", [200, 195, 170]]]) {
      const file = path.join(tmp, `${label.trim().replace(" ", "-")}.png`);
      fs.writeFileSync(file, makePng(1600, 1000, base));
      const stored = await ctx.media.uploadImage(file);
      toDelete.push(...stored.assets);
      samples.push({ label, stored, file });
    }
    const first = samples[0];
    const bytes = fs.statSync(first.file).size;
    check("the original is stored in the private bucket under originals/", first.stored.originalKey.startsWith("originals/"));
    check("the preview is about 1000px and the original size is kept", first.stored.width === 1600 && first.stored.height === 1000, `original ${first.stored.width}x${first.stored.height}`);
    const previewRes = await ctx.http.get(first.stored.previewUrl);
    const previewMeta = await ctx.previewSize(previewRes.body);
    check("the preview loads from the public address as an image of at most 1000px", served(previewRes) && previewRes.contentType.startsWith("image/") && Math.max(previewMeta.width, previewMeta.height) <= 1000, `${previewMeta.width}x${previewMeta.height}, ${previewRes.contentType}`);
    const problems = await checkProtection({ http: ctx.http, links: ctx.linksFor(first.stored.originalKey) }, { previewUrl: first.stored.previewUrl, expectSha256: sha256(fs.readFileSync(first.file)), expectBytes: bytes, strict: true });
    check("the signed link returns the exact original, and nothing else can reach it", !problems.length, problems.join("; "));

    // 5. What the browser is allowed to do
    const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
    const previewCors = await ctx.http.get(first.stored.previewUrl, { Origin: origin });
    const link = await ctx.r2.signedGetUrl({ bucket: originals, key: first.stored.originalKey, filename: "artverse-sample.png", seconds: 60 });
    const originalCors = await ctx.http.get(link.url, { Origin: origin, Range: "bytes=0-0" });
    ctx.log("");
    ctx.log(`What the buckets say to a browser on ${origin} (CORS):`);
    ctx.log(`  public bucket   access-control-allow-origin: ${previewCors.headers.get("access-control-allow-origin") || "(none)"}`);
    ctx.log(`  private bucket  access-control-allow-origin: ${originalCors.headers.get("access-control-allow-origin") || "(none)"}`);
    ctx.log(`  private bucket  content-disposition:         ${originalCors.headers.get("content-disposition") || "(none)"}`);
    ctx.log("  Videos are saved by the browser reading them, so the PUBLIC bucket needs a CORS rule for your site.");
    ctx.log("  Originals still download without it (the link makes the browser save the file), but add it to the private bucket too.");

    // 4. The watermark, to look at
    ctx.log("");
    ctx.log("Watermark samples (open these in a browser and check that the ARTVERSE row in the centre is clean and readable on both):");
    for (const { label, stored } of samples) ctx.log(`  ${label} ${stored.previewUrl}`);

    // The biggest image
    if (args["large-image"]) {
      const side = Number(args["large-side"]) || 5700;
      ctx.log(`\nBuilding a ${side} x ${side} noise picture and uploading it (this can take a few minutes)...`);
      const file = path.join(tmp, "large.png");
      fs.writeFileSync(file, makeNoisePng(side, side));
      const size = fs.statSync(file).size;
      const started = Date.now();
      try {
        const big = await ctx.media.uploadImage(file);
        toDelete.push(...big.assets);
        ctx.log(`  uploaded ${(size / 1048576).toFixed(1)} MB in ${Math.round((Date.now() - started) / 1000)} seconds`);
        const bigProblems = await checkProtection({ http: ctx.http, links: ctx.linksFor(big.originalKey) }, { previewUrl: big.previewUrl, expectSha256: sha256(fs.readFileSync(file)), expectBytes: size });
        check("large image: the private original is exactly the file that was uploaded", !bigProblems.length, `${(size / 1048576).toFixed(1)} MB. ${bigProblems.join("; ")}`);
      } catch (err) {
        check("large image: upload", false, err.message);
      }
    }

    // The biggest video
    if (args["large-video"]) {
      const mb = Number(args["large-video-mb"]) || 100;
      ctx.log(`\nUploading a ${mb} MB file as a video (this can take a few minutes)...`);
      const file = path.join(tmp, "large.mp4");
      const fd = fs.openSync(file, "w");
      const piece = Buffer.alloc(1024 * 1024, 7);
      for (let i = 0; i < mb; i++) fs.writeSync(fd, piece);
      fs.closeSync(fd);
      const started = Date.now();
      try {
        const video = await ctx.media.uploadVideo(file);
        toDelete.push(...video.assets);
        ctx.log(`  uploaded ${mb} MB in ${Math.round((Date.now() - started) / 1000)} seconds`);
        const ranged = await ctx.http.get(video.url, { Range: "bytes=0-1023" });
        check("large video: served with range support, as playback needs", ranged.status === 206 && ranged.body.length === 1024, `status ${ranged.status}`);
        check("large video: served as video/mp4", ranged.contentType.startsWith("video/mp4"), ranged.contentType);
      } catch (err) {
        check("large video: upload", false, err.message);
      }
    }

    if (args.keep) ctx.log("\n--keep given, so the test files stay in R2 under previews/ originals/ videos/ and _check/. Delete them yourself when done.");
    else {
      if (!args["no-wait"]) { ctx.log("\nLook at the samples now if you want to. Cleaning up in 60 seconds..."); await new Promise((r) => setTimeout(r, 60000)); }
      const failed = await ctx.media.destroyAssets(toDelete);
      const gone = await ctx.http.get((await ctx.r2.signedGetUrl({ bucket: originals, key: first.stored.originalKey, filename: "x", seconds: 60 })).url);
      check("test files were deleted", failed.length === 0 && !served(gone), failed.length ? `${failed.length} not deleted` : "");
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const failedChecks = results.filter((r) => !r.pass).length;
  ctx.log(failedChecks ? `\n${failedChecks} check(s) FAILED. Do not launch yet.` : "\nAll checks passed.");
  return { ok: failedChecks === 0, results };
};

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { default: sharp } = await import("sharp");
  try {
    const result = await runStaging(parseArgs(), {
      media, r2, http: { get: httpGet }, linksFor, log: console.log,
      previewSize: async (buffer) => { const m = await sharp(buffer).metadata(); return { width: m.width, height: m.height }; },
    });
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    // Most often a missing R2 setting in .env or wrong keys, say so plainly
    console.error(`\nStopped: ${err.message}`);
    process.exit(1);
  }
}
