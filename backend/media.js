// The storage layer the routes use: images and videos in Cloudflare R2.
//
// How files are stored:
//   - an image always has a PRIVATE original (untouched, in the originals bucket).
//   - the website preview (public bucket) is CLEAN for free artworks and WATERMARKED for Premium ones.
//   - a Premium image also has a full size WATERMARKED download (public bucket). This is what a visitor
//     gets when they download a Premium artwork without paying. Only a verified purchase gets the original.
//   - a free video (Live Wallpapers) is one public file in the public bucket, unchanged.
//   - a Premium video has a PRIVATE original (originals bucket) and a public WATERMARKED video (public bucket).
//     That one file is both the website preview and the free download, so nothing is stored twice.
// Files are named with a random id, so an address cannot be guessed.

import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import * as r2 from "./r2.js";
import { makePreview, makeWatermarkedDownload } from "./preview.js";
import { makeWatermarkedVideo, ffmpegAvailable, removeTemp } from "./videoWatermark.js";
import { UploadError } from "./uploads.js";

export const DOWNLOAD_LINK_SECONDS = 300; // a download link works for 5 minutes

// The type of an image is what Sharp found in the file, the type the browser sent is not trusted
const IMAGE_TYPES = {
  jpeg: { mime: "image/jpeg", ext: "jpg" }, png: { mime: "image/png", ext: "png" }, webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" }, avif: { mime: "image/avif", ext: "avif" }, tiff: { mime: "image/tiff", ext: "tiff" },
};
const CACHE_FOREVER = "public, max-age=31536000, immutable"; // the file name is random and never reused

// Everything in R2 that belongs to one artwork, so a delete can remove all of it.
export const assetsToDestroy = (artwork) => {
  const list = [];
  if (artwork.previewKey)     list.push({ bucket: r2.publicBucket(),    key: artwork.previewKey });
  if (artwork.watermarkedKey) list.push({ bucket: r2.publicBucket(),    key: artwork.watermarkedKey });
  if (artwork.originalKey)    list.push({ bucket: r2.originalsBucket(), key: artwork.originalKey });
  if (artwork.videoKey)       list.push({ bucket: r2.publicBucket(),    key: artwork.videoKey });
  return list;
};

// Deletes the files and never throws. Returns the ones that could not be deleted.
const destroyAssets = (assets) => (assets.length ? r2.deleteObjects(assets) : Promise.resolve([]));

// Makes the public files of an image from a file on disk and uploads them to the public bucket.
//   premium: watermarked preview + watermarked full size download
//   free:    clean preview only
// The pictures are made before anything is uploaded, so a broken image fails here. If an upload fails,
// what was already uploaded is removed again.
const publishPublicFiles = async (filePath, { premium, id, preview: ready }) => {
  const preview = ready || await makePreview(filePath, { watermark: premium });
  const download = premium ? await makeWatermarkedDownload(filePath) : null;
  const previewKey = `previews/${id}.webp`;
  const watermarkedKey = premium ? `downloads/${id}.jpg` : undefined;
  const uploaded = [];
  try {
    await r2.putBuffer({ bucket: r2.publicBucket(), key: previewKey, body: preview.buffer, contentType: "image/webp", cacheControl: CACHE_FOREVER });
    uploaded.push({ bucket: r2.publicBucket(), key: previewKey });
    if (download) {
      await r2.putBuffer({ bucket: r2.publicBucket(), key: watermarkedKey, body: download.buffer, contentType: "image/jpeg", cacheControl: CACHE_FOREVER });
      uploaded.push({ bucket: r2.publicBucket(), key: watermarkedKey });
    }
  } catch (err) {
    await destroyAssets(uploaded);
    throw err;
  }
  return { preview, previewKey, watermarkedKey, previewUrl: r2.publicUrl(previewKey), assets: uploaded };
};

// Stores an image: the original goes to the private bucket, then the public files are made and uploaded.
// If a step fails, what was already uploaded is removed again, so nothing is left behind.
const uploadImage = async (filePath, { premium = false } = {}) => {
  // The preview is made first, so a file that is not a picture fails before anything is uploaded
  const probe = await makePreview(filePath, { watermark: premium });
  const type = IMAGE_TYPES[probe.format];
  const id = crypto.randomUUID();
  const originalKey = `originals/${id}.${type.ext}`;
  await r2.putFile({ bucket: r2.originalsBucket(), key: originalKey, filePath, contentType: type.mime });
  const original = { bucket: r2.originalsBucket(), key: originalKey };
  let files;
  try {
    files = await publishPublicFiles(filePath, { premium, id, preview: probe });
  } catch (err) {
    await destroyAssets([original]);
    throw err;
  }
  return {
    originalKey, previewKey: files.previewKey, watermarkedKey: files.watermarkedKey,
    previewUrl: files.previewUrl, previewWatermarked: premium,
    // The size of the original, the preview has the same shape
    width: probe.originalWidth, height: probe.originalHeight,
    assets: [original, ...files.assets],
  };
};

// Reads the private original back from R2 into a temporary file, runs fn on it, and always removes the file
const withOriginal = async (artwork, fn) => {
  const tmp = path.join(os.tmpdir(), `artverse-rebuild-${crypto.randomUUID()}`);
  try {
    await r2.getFile({ bucket: r2.originalsBucket(), key: artwork.originalKey, filePath: tmp });
    return await fn(tmp);
  } finally {
    fs.promises.unlink(tmp).catch(() => {});
  }
};

// Makes the public files of an existing image again from its private original, for example when the admin
// moves it between free and Premium. New file names are used (the old ones stay until the caller has saved
// the new ones). Returns the same shape as uploadImage, without the original.
const rebuildImage = (artwork, { premium }) =>
  withOriginal(artwork, async (tmp) => {
    const files = await publishPublicFiles(tmp, { premium, id: crypto.randomUUID() });
    return { previewKey: files.previewKey, watermarkedKey: files.watermarkedKey, previewUrl: files.previewUrl, previewWatermarked: premium, assets: files.assets };
  });

// Makes only the watermarked download of a Premium image that does not have one yet (artworks from before
// watermarked downloads existed). Returns { watermarkedKey, assets }.
const buildWatermarkedDownload = (artwork) =>
  withOriginal(artwork, async (tmp) => {
    const download = await makeWatermarkedDownload(tmp);
    const watermarkedKey = `downloads/${crypto.randomUUID()}.jpg`;
    await r2.putBuffer({ bucket: r2.publicBucket(), key: watermarkedKey, body: download.buffer, contentType: "image/jpeg", cacheControl: CACHE_FOREVER });
    return { watermarkedKey, assets: [{ bucket: r2.publicBucket(), key: watermarkedKey }] };
  });

// Stores a video as one public file, streamed from disk
const uploadVideo = async (filePath) => {
  const videoKey = `videos/${crypto.randomUUID()}.mp4`;
  await r2.putFile({ bucket: r2.publicBucket(), key: videoKey, filePath, contentType: "video/mp4" });
  return { videoKey, url: r2.publicUrl(videoKey), assets: [{ bucket: r2.publicBucket(), key: videoKey }] };
};

// Stores a Premium video: the untouched original goes to the private bucket and a watermarked copy of the
// same size to the public bucket. ffmpeg is needed, without it the upload is refused before anything is stored.
const uploadPremiumVideo = async (filePath) => {
  if (!(await ffmpegAvailable()))
    throw new UploadError(503, "Premium videos need ffmpeg on the server and it was not found. Nothing was uploaded.");
  const marked = await makeWatermarkedVideo(filePath);
  const id = crypto.randomUUID();
  const originalKey = `originals/${id}.mp4`;
  const videoKey = `videos/${id}.mp4`;
  const uploaded = [];
  try {
    await r2.putFile({ bucket: r2.originalsBucket(), key: originalKey, filePath, contentType: "video/mp4" });
    uploaded.push({ bucket: r2.originalsBucket(), key: originalKey });
    await r2.putFile({ bucket: r2.publicBucket(), key: videoKey, filePath: marked.filePath, contentType: "video/mp4" });
    uploaded.push({ bucket: r2.publicBucket(), key: videoKey });
  } catch (err) {
    await destroyAssets(uploaded);
    throw err;
  } finally {
    await removeTemp(marked.filePath);
  }
  return { videoKey, originalKey, url: r2.publicUrl(videoKey), assets: uploaded };
};

// The link to give a visitor for an artwork, after the route has decided they may have it:
//   - watermarked: a signed link to the full size WATERMARKED file in the public bucket
//   - otherwise an image: a signed link to the private original, valid for 5 minutes
//   - a video: its public address
// Both signed links are made here without asking R2 anything.
const downloadLink = async (artwork, { watermarked = false, seconds = DOWNLOAD_LINK_SECONDS } = {}) => {
  if (watermarked && artwork.mediaType === "video") {
    // the public video of a Premium artwork is already the watermarked one
    if (!artwork.videoKey) throw new Error("This artwork has no watermarked download");
    return r2.signedGetUrl({ bucket: r2.publicBucket(), key: artwork.videoKey, filename: `artverse-${artwork._id}-watermarked.mp4`, seconds });
  }
  if (watermarked) {
    if (!artwork.watermarkedKey) throw new Error("This artwork has no watermarked download");
    return r2.signedGetUrl({ bucket: r2.publicBucket(), key: artwork.watermarkedKey, filename: `artverse-${artwork._id}-watermarked.jpg`, seconds });
  }
  if (artwork.originalKey) { // an image, or a Premium video: the private original
    const ext = path.extname(artwork.originalKey);
    return r2.signedGetUrl({ bucket: r2.originalsBucket(), key: artwork.originalKey, filename: `artverse-${artwork._id}${ext}`, seconds });
  }
  return { url: artwork.imageURL, expiresAt: null };
};

// Kept as one plain object so the tests can swap the functions for fakes.
export const media = { uploadImage, uploadVideo, uploadPremiumVideo, downloadLink, destroyAssets, rebuildImage, buildWatermarkedDownload };
