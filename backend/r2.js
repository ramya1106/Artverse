// Cloudflare R2 (S3 compatible storage). Only the low level calls live here.
//
// Two buckets are used:
//   - the PRIVATE bucket (R2_BUCKET_ORIGINALS, "artverse-originals") keeps the full size originals.
//     It has no public access at all, an original can only be reached with a link signed by this server.
//   - the PUBLIC bucket (R2_BUCKET_PUBLIC) keeps the watermarked previews and the videos. It is served
//     to visitors through a custom domain (R2_PUBLIC_URL).
// Nothing is hardcoded, everything comes from the environment (see .env.example).

import fs from "fs";
import { pipeline } from "stream/promises";
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Big files go up in parts of 10 MB, two at a time, so a 100 MB upload never needs more than about
// 20 MB of memory. R2 wants every part the same size (except the last) and at least 5 MB.
const PART_BYTES = 10 * 1024 * 1024;
const PARALLEL_PARTS = 2;

export class StorageConfigError extends Error {}

export const originalsBucket = () => process.env.R2_BUCKET_ORIGINALS || "artverse-originals";
export const publicBucket = () => process.env.R2_BUCKET_PUBLIC;

// The public address of a file in the public bucket
export const publicUrl = (key) => {
  const base = process.env.R2_PUBLIC_URL;
  if (!base) throw new StorageConfigError("R2_PUBLIC_URL is not set");
  return `${base.replace(/\/+$/, "")}/${key}`;
};

// Created on first use, because the .env file is read after this file is loaded
let client;
const getClient = () => {
  if (client) return client;
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT } = process.env;
  const missing = [["R2_ACCESS_KEY_ID", R2_ACCESS_KEY_ID], ["R2_SECRET_ACCESS_KEY", R2_SECRET_ACCESS_KEY], ["R2_BUCKET_PUBLIC", publicBucket()], ["R2_PUBLIC_URL", process.env.R2_PUBLIC_URL], [R2_ENDPOINT ? "R2_ENDPOINT" : "R2_ACCOUNT_ID", R2_ENDPOINT || R2_ACCOUNT_ID]]
    .filter(([, value]) => !value).map(([name]) => name);
  if (missing.length) throw new StorageConfigError(`File storage is not configured. Missing: ${missing.join(", ")}`);

  client = new S3Client({
    region: "auto",
    // R2_ENDPOINT is only for tests against a local S3 server, leave it empty for the real R2
    endpoint: R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: !!R2_ENDPOINT,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    // Newer AWS SDK versions add extra checksums that R2 does not accept for every request,
    // so they are only added when a request needs them.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
};

// Uploads a file from disk by streaming it. A failed upload stops and removes its parts.
export const putFile = async ({ bucket, key, filePath, contentType }) => {
  const upload = new Upload({
    client: getClient(),
    params: { Bucket: bucket, Key: key, Body: fs.createReadStream(filePath), ContentType: contentType },
    partSize: PART_BYTES,
    queueSize: PARALLEL_PARTS,
    leavePartsOnError: false,
  });
  await upload.done();
};

// Uploads something that is already in memory, such as a preview
export const putBuffer = ({ bucket, key, body, contentType, cacheControl }) =>
  getClient().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));

// Saves a file from R2 to a local file by streaming it. Used to rebuild previews from a private original.
export const getFile = async ({ bucket, key, filePath }) => {
  const out = await getClient().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  await pipeline(out.Body, fs.createWriteStream(filePath));
};

// Deletes files and never throws. Returns the ones that could not be deleted. Deleting a file that
// is already gone counts as done.
export const deleteObjects = async (objects) => {
  const results = await Promise.allSettled(
    objects.map(({ bucket, key }) => getClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key })))
  );
  const failed = [];
  results.forEach((r, i) => { if (r.status === "rejected") failed.push({ ...objects[i], reason: r.reason?.message || "delete failed" }); });
  return failed;
};

// A link to a private file that stops working after a few minutes. It is signed here with our secret
// key, nothing is sent to R2 to make it. The browser saves the file under filename.
export const signedGetUrl = async ({ bucket, key, filename, seconds, signingDate }) => {
  const url = await getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: `attachment; filename="${filename}"` }),
    { expiresIn: seconds, ...(signingDate ? { signingDate } : {}) }
  );
  return { url, expiresAt: Math.floor((signingDate ? signingDate.getTime() : Date.now()) / 1000) + seconds };
};

// The plain address of a file with NO signature. For the private bucket it must never work, the check
// scripts use this to prove it.
export const directUrl = (bucket, key) => {
  const { R2_ACCOUNT_ID, R2_ENDPOINT } = process.env;
  const host = R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return `${host}/${bucket}/${key}`;
};

// Every key in a bucket under a prefix (used by the cleanup and check scripts)
export const listKeys = async (bucket, prefix) => {
  const keys = [];
  let token;
  do {
    const page = await getClient().send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
    for (const item of page.Contents || []) keys.push(item.Key);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
};
