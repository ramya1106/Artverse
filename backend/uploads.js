// Receiving an uploaded file from the admin page.
//
// Limits: images up to 50 MB, videos (Live Wallpapers) up to 100 MB. MB here is what a file
// explorer shows (1 MB = 1024 x 1024 bytes), so a file shown as "100 MB" is never refused by mistake.
// The same numbers are in artverse/src/data/uploadLimits.js for the check in the browser.
//
// Why the file goes to a temporary file on disk and not into memory:
// a 100 MB file kept in memory costs 100 MB of the server's RAM for every upload at the same time,
// and a small server (Render's 512 MB plans for example) would run out quickly. Written to a temp
// file and then streamed to R2, the server only holds a small piece at any moment.

import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { StorageConfigError } from "./r2.js";

const MB = 1024 * 1024;
export const MAX_IMAGE_BYTES = 50 * MB;
export const MAX_VIDEO_BYTES = 100 * MB;

// Only used to build the messages
const mb = (bytes) => Math.round((bytes / MB) * 10) / 10;

export class UploadError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const tooBig = (isVideo) =>
  new UploadError(413, isVideo
    ? `This video is too large. Videos can be up to ${mb(MAX_VIDEO_BYTES)} MB.`
    : `This image is too large. Images can be up to ${mb(MAX_IMAGE_BYTES)} MB.`);

// Writes the incoming file to a temp file and counts the bytes while they arrive. As soon as the
// file is bigger than the limit for its type, writing stops and the temp file is deleted. A file
// that is too big is therefore never kept, not even for a moment.
const limitedDiskStorage = () => ({
  _handleFile(req, file, cb) {
    const isVideo = file.mimetype === "video/mp4";
    const limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    const filePath = path.join(os.tmpdir(), `artverse-upload-${crypto.randomUUID()}`);
    const out = fs.createWriteStream(filePath);
    let size = 0, ended = false, finished = false;

    const finish = (err, info) => {
      if (finished) return;
      finished = true;
      if (!err) return cb(null, info);
      file.stream.unpipe(out);
      out.destroy();
      fs.unlink(filePath, () => cb(err));
    };

    file.stream.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) finish(tooBig(isVideo));
    });
    file.stream.on("end", () => { ended = true; });
    file.stream.on("error", finish);
    // The connection dropped before the whole file arrived
    file.stream.on("close", () => { if (!ended) finish(new UploadError(400, "The upload was interrupted. Please try again.")); });
    out.on("error", finish);
    out.on("finish", () => finish(null, { path: filePath, size }));
    file.stream.pipe(out);
  },
  _removeFile(req, file, cb) {
    fs.unlink(file.path, () => cb(null));
  },
});

const multerUpload = multer({
  storage: limitedDiskStorage(),
  // The size check for each type is in the storage above. This is only a safety net, set one byte
  // above the biggest limit so the storage always reports first with the clearer message.
  limits: { fileSize: MAX_VIDEO_BYTES + 1, files: 1, fields: 8, fieldSize: 4096 }, // category, device, width, height, title, keywords
  fileFilter: (req, file, cb) => {
    const isImage = file.mimetype.startsWith("image/");
    const isVideo = file.mimetype === "video/mp4";
    if (isImage || isVideo) cb(null, true);
    else cb(new UploadError(415, "Only images and MP4 videos are allowed."), false);
  },
});

// Gives the route a clear status and message for anything that can go wrong with an upload,
// including what R2 says when it refuses a file.
export const describeUploadError = (err) => {
  if (err instanceof UploadError) return { status: err.status, message: err.message };

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE")
      return { status: 413, message: `This file is too large. Images can be up to ${mb(MAX_IMAGE_BYTES)} MB and videos up to ${mb(MAX_VIDEO_BYTES)} MB.` };
    if (err.code === "LIMIT_UNEXPECTED_FILE") return { status: 400, message: "Unexpected file field." };
    return { status: 400, message: "The upload form was not valid." };
  }

  // The R2 settings are missing in .env
  if (err instanceof StorageConfigError) return { status: 500, message: err.message };

  // R2 answered with an error (the AWS SDK puts the HTTP status in $metadata)
  if (err?.$metadata?.httpStatusCode) {
    const hint = {
      NoSuchBucket: "The R2 bucket does not exist. Check the bucket names in .env.",
      InvalidAccessKeyId: "R2 does not accept the access key. Check R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.",
      SignatureDoesNotMatch: "R2 does not accept the secret key. Check R2_SECRET_ACCESS_KEY.",
      AccessDenied: "R2 refused the request. The API token needs write access to both buckets.",
    }[err.name];
    return { status: 502, message: `Could not save the file to storage (R2 ${err.$metadata.httpStatusCode} ${err.name}). ${hint || "Please try again."}` };
  }
  // No answer from R2 at all
  if (["ENOTFOUND", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT"].includes(err?.code) || err?.name === "TimeoutError")
    return { status: 504, message: "Could not reach the file storage (R2). Please try again." };

  return { status: 500, message: err?.message || "Upload failed" };
};

// Express middleware: reads one file from the "image" field. Problems are answered as JSON here.
export const receiveUpload = (req, res, next) => {
  multerUpload.single("image")(req, res, (err) => {
    if (!err) return next();
    const { status, message } = describeUploadError(err);
    res.status(status).json({ error: message });
  });
};
