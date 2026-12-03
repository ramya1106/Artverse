// The storage layer the routes use: images and videos in Cloudflare R2.
//
// How files are stored:
//   - an image has a PRIVATE original (untouched, in the originals bucket) and a PUBLIC watermarked
//     preview (in the public bucket). The site only ever shows the preview.
//   - a video (Live Wallpapers) is one public file in the public bucket, as before.
// Files are named with a random id, so an address cannot be guessed.
//
// Older artworks that were uploaded to Cloudinary are left as they are. See legacyCloudinary.js.

import crypto from "crypto";
import path from "path";
import * as r2 from "./r2.js";
import { makePreview } from "./preview.js";
import { legacyDownloadUrl } from "./legacyCloudinary.js";

export const DOWNLOAD_LINK_SECONDS = 300; // a download link works for 5 minutes

// The type of an image is what Sharp found in the file, the type the browser sent is not trusted
const IMAGE_TYPES = {
  jpeg: { mime: "image/jpeg", ext: "jpg" }, png: { mime: "image/png", ext: "png" }, webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" }, avif: { mime: "image/avif", ext: "avif" }, tiff: { mime: "image/tiff", ext: "tiff" },
};
const CACHE_FOREVER = "public, max-age=31536000, immutable"; // the file name is random and never reused

// Everything in R2 that belongs to one artwork, so a delete can remove all of it.
// Artworks from before the move to R2 have nothing in R2, they are not touched.
export const assetsToDestroy = (artwork) => {
  const list = [];
  if (artwork.previewKey)  list.push({ bucket: r2.publicBucket(),    key: artwork.previewKey });
  if (artwork.originalKey) list.push({ bucket: r2.originalsBucket(), key: artwork.originalKey });
  if (artwork.videoKey)    list.push({ bucket: r2.publicBucket(),    key: artwork.videoKey });
  return list;
};

// Deletes the files and never throws. Returns the ones that could not be deleted.
const destroyAssets = (assets) => (assets.length ? r2.deleteObjects(assets) : Promise.resolve([]));

// Stores an image: the preview is made first (a broken or unreadable image fails here, before anything
// is uploaded), then the original goes to the private bucket, then the preview to the public one.
// If a step fails, what was already uploaded is removed again, so nothing is left behind.
const uploadImage = async (filePath) => {
  const preview = await makePreview(filePath);
  const type = IMAGE_TYPES[preview.format];
  const id = crypto.randomUUID();
  const originalKey = `originals/${id}.${type.ext}`;
  const previewKey  = `previews/${id}.webp`;
  const uploaded = [];
  try {
    await r2.putFile({ bucket: r2.originalsBucket(), key: originalKey, filePath, contentType: type.mime });
    uploaded.push({ bucket: r2.originalsBucket(), key: originalKey });
    await r2.putBuffer({ bucket: r2.publicBucket(), key: previewKey, body: preview.buffer, contentType: "image/webp", cacheControl: CACHE_FOREVER });
    uploaded.push({ bucket: r2.publicBucket(), key: previewKey });
  } catch (err) {
    await destroyAssets(uploaded);
    throw err;
  }
  return {
    originalKey, previewKey,
    previewUrl: r2.publicUrl(previewKey),
    // The size of the original, the preview has the same shape
    width: preview.originalWidth, height: preview.originalHeight,
    assets: uploaded,
  };
};

// Stores a video as one public file, streamed from disk
const uploadVideo = async (filePath) => {
  const videoKey = `videos/${crypto.randomUUID()}.mp4`;
  await r2.putFile({ bucket: r2.publicBucket(), key: videoKey, filePath, contentType: "video/mp4" });
  return { videoKey, url: r2.publicUrl(videoKey), assets: [{ bucket: r2.publicBucket(), key: videoKey }] };
};

// The link to give a visitor for an artwork, after the route has decided they may have it:
//   - R2 image: a signed link to the private original, valid for 5 minutes
//   - video, or an older artwork with a public file: that public address
//   - older image whose original is private in Cloudinary: a signed Cloudinary link
const downloadLink = async (artwork, seconds = DOWNLOAD_LINK_SECONDS) => {
  if (artwork.originalKey) {
    const ext = path.extname(artwork.originalKey);
    return r2.signedGetUrl({ bucket: r2.originalsBucket(), key: artwork.originalKey, filename: `artverse-${artwork._id}${ext}`, seconds });
  }
  if (artwork.originalProtected && artwork.originalPublicId)
    return legacyDownloadUrl({ publicId: artwork.originalPublicId, format: artwork.originalFormat, seconds });
  return { url: artwork.imageURL, expiresAt: null };
};

// Kept as one plain object so the tests can swap the functions for fakes.
export const media = { uploadImage, uploadVideo, downloadLink, destroyAssets };
