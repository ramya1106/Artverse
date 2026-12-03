// Checks, from the outside, that originals cannot be reached without our signed link.
// It only reads. Run it after the test uploads and again before launch.
//
// Usage:   node scripts/verify-protection.js [--id <artworkId>]
//
// For every image stored in R2 it checks that: a signed link gives the file, the same file without a
// signature does not work (directly, or through the public domain), a link with a changed signature
// does not work, an expired link does not work, and the preview loads.
// Artworks from before the move to R2 are listed separately, they are not checked.
// Exit code 1 means a way around the protection was found.

import { pathToFileURL } from "url";
import mongoose from "mongoose";
import { parseArgs, connectDb, httpGet, closeDb } from "./lib.js";
import { checkProtection } from "./checks.js";
import * as r2 from "../r2.js";

// The addresses to try for one stored original
export const linksFor = (originalKey) => ({
  signed:  async () => (await r2.signedGetUrl({ bucket: r2.originalsBucket(), key: originalKey, filename: "check.bin", seconds: 60 })).url,
  expired: async () => (await r2.signedGetUrl({ bucket: r2.originalsBucket(), key: originalKey, filename: "check.bin", seconds: 60, signingDate: new Date(Date.now() - 3600 * 1000) })).url,
  forged:  async () => (await r2.signedGetUrl({ bucket: r2.originalsBucket(), key: originalKey, filename: "check.bin", seconds: 60 })).url.replace(/(X-Amz-Signature=)[0-9a-f]+/i, "$1" + "0".repeat(64)),
  direct:     () => r2.directUrl(r2.originalsBucket(), originalKey),
  viaPublic:  () => r2.publicUrl(originalKey),
});

export const runVerify = async (args, ctx) => {
  const filter = args.id ? { _id: new mongoose.Types.ObjectId(String(args.id)) } : {};
  const docs = await ctx.collection.find({ ...filter, mediaType: { $ne: "video" } }).toArray();
  let bypasses = 0, olderStorage = 0, ok = 0;

  for (const doc of docs) {
    const id = String(doc._id);
    if (doc.storage !== "r2" || !doc.originalKey) { olderStorage++; ctx.log(`NOT CHECKED    ${id}  stored before the move to R2 (Cloudinary)`); continue; }
    const problems = await checkProtection({ http: ctx.http, links: ctx.linksFor(doc.originalKey) }, { previewUrl: doc.imageURL, strict: true });
    if (problems.length) { bypasses++; ctx.log(`BYPASS         ${id}  ${problems.join("; ")}`); } else ok++;
  }
  ctx.log(`Checked ${docs.length} image(s): ${ok} protected, ${olderStorage} older (not checked), ${bypasses} with a problem.`);
  return { ok: bypasses === 0, counts: { ok, olderStorage, bypasses } };
};

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const db = await connectDb();
  const result = await runVerify(parseArgs(), { http: { get: httpGet }, linksFor, collection: db.collection("gallery"), log: console.log });
  await closeDb();
  process.exit(result.ok ? 0 : 1);
}
