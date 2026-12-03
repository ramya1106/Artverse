// Clears the TEST data before the site is handed over: every artwork, its files in R2, and the
// download records that belong to them. Optionally the Razorpay test payments too.
//
// Usage:
//   npm run reset-test-data                       look first, changes nothing
//   npm run reset-test-data -- --apply --confirm-database <database name>
//
// Options:
//   --include-payments   also delete the saved payment records (needed for revenue to show 0)
//   --include-orphans    also delete files in the R2 buckets that no artwork points to
//   --out <folder>       where the safety copy of the deleted records is written (default backups)
//
// What it never does: drop a collection or an index, touch the stats (follower count and views), the
// admin login (that is in .env) or the Razorpay code and keys. It only uses deleteOne and deleteMany.
// It also never deletes anything in Cloudinary. Artworks from before the move to R2 are removed from
// the database, but their files stay in Cloudinary, delete those in the Cloudinary dashboard.
//
// Safety rules built in:
//   - it refuses to run unless RAZORPAY_KEY_ID is a rzp_test_ key, so it can never wipe a live shop
//   - nothing is deleted without --apply and the exact database name in --confirm-database
//   - the records are saved to a JSON file before they are deleted
//   - an artwork is deleted from the database only after its R2 files are gone. If a file
//     cannot be deleted, the artwork is kept so you can run the script again.
//   - payments and downloads of an artwork that was kept are kept too
//
// Run it when nobody is uploading.

import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { parseArgs, connectDb, closeDb, databaseName } from "./lib.js";
import { media, assetsToDestroy } from "../media.js";
import * as r2 from "../r2.js";

const keyOf = (a) => `${a.bucket}:${a.key}`;
// Where the R2 files of artworks live. Anything else under these prefixes is a leftover.
const listAllR2 = async () => [
  ...(await r2.listKeys(r2.originalsBucket(), "originals/")).map((key) => ({ bucket: r2.originalsBucket(), key })),
  ...(await r2.listKeys(r2.publicBucket(), "previews/")).map((key) => ({ bucket: r2.publicBucket(), key })),
  ...(await r2.listKeys(r2.publicBucket(), "videos/")).map((key) => ({ bucket: r2.publicBucket(), key })),
];
const REVENUE_STATUSES = ["paid", "partially_refunded", "refunded"];

export const runReset = async (args, ctx) => {
  const apply = !!args.apply;
  const withPayments = !!args["include-payments"];
  const withOrphans = !!args["include-orphans"];

  if (!String(ctx.razorpayKeyId || "").startsWith("rzp_test_"))
    throw new Error("RAZORPAY_KEY_ID is not a test key (rzp_test_...). This script only clears test data, so it will not run.");

  const docs = await ctx.gallery.find({}).toArray();
  const downloads = await ctx.download.countDocuments();
  const payments = await ctx.payments.find({}).toArray();
  const artworkAssets = docs.flatMap(assetsToDestroy);

  // Files in R2 that no artwork points to (leftovers of failed uploads or deletes)
  let orphans = [], listingFailed = false;
  try {
    const known = new Set(artworkAssets.map(keyOf));
    orphans = (await ctx.listAssets()).filter((a) => !known.has(keyOf(a)));
  } catch (err) {
    listingFailed = true;
    ctx.log(`Could not list the R2 buckets (${err.message}), so leftover files are not included.`);
  }
  const olderArtworks = docs.filter((d) => d.storage !== "r2").length;

  const byStatus = {};
  let paidPaise = 0;
  for (const p of payments) {
    byStatus[p.status] = (byStatus[p.status] || 0) + 1;
    if (REVENUE_STATUSES.includes(p.status)) paidPaise += (p.amount || 0) - (p.refundedAmount || 0);
  }

  ctx.log(`Database: ${ctx.dbName}    R2: ${ctx.bucketNames}    Razorpay: test keys`);
  ctx.log(`Artworks:           ${docs.length}  (${artworkAssets.length} files in R2${olderArtworks ? `, and ${olderArtworks} older artwork(s) still in Cloudinary whose files are NOT deleted` : ""})`);
  ctx.log(`Download records:   ${downloads}  (deleted together with their artworks)`);
  ctx.log(`Payment records:    ${payments.length} ${payments.length ? JSON.stringify(byStatus) : ""}  (test revenue so far: Rs ${(paidPaise / 100).toFixed(2)})  ${withPayments ? "-> WILL be deleted" : "-> kept (add --include-payments to delete)"}`);
  ctx.log(`Other files in the R2 buckets: ${listingFailed ? "unknown" : orphans.length}  ${withOrphans ? "-> WILL be deleted" : "-> kept (add --include-orphans to delete)"}`);
  for (const d of docs.slice(0, 10)) ctx.log(`   ${d._id}  ${d.category}  ${d.mediaType || "image"}`);
  if (docs.length > 10) ctx.log(`   ... and ${docs.length - 10} more`);
  ctx.log("Never touched: collections, indexes, stats (followers and views), admin login, Razorpay code and keys, anything in Cloudinary.");

  if (!apply) {
    ctx.log("\nDry run, nothing was changed. To delete, run again with: --apply --confirm-database " + ctx.dbName);
    return { ok: true, dryRun: true };
  }
  if (args["confirm-database"] !== ctx.dbName)
    throw new Error(`To delete, add --confirm-database ${ctx.dbName} (it must match the database name exactly).`);

  // A copy of what is about to be deleted, in case something was deleted by mistake
  ctx.snapshot("gallery", docs);
  ctx.snapshot("download", await ctx.download.find({}).toArray());
  if (withPayments) ctx.snapshot("payments", payments);

  const summary = { artworksDeleted: 0, artworksKept: 0, orphansDeleted: 0, orphansFailed: 0 };
  for (const doc of docs) {
    const assets = assetsToDestroy(doc);
    if (!assets.length) ctx.log(`note ${doc._id}: no file in R2 (an older artwork), only the record is deleted${doc.storage !== "r2" ? ", its files stay in Cloudinary" : ""}`);
    const failed = assets.length ? await ctx.media.destroyAssets(assets) : [];
    if (failed.length) {
      summary.artworksKept++;
      ctx.log(`KEPT ${doc._id}: ${failed.length} file(s) could not be deleted (${failed[0].reason}). Run the script again later.`);
      continue;
    }
    await ctx.gallery.deleteOne({ _id: doc._id });
    summary.artworksDeleted++;
  }

  // Records of artworks that no longer exist. Records of kept artworks stay.
  const remainingIds = (await ctx.gallery.find({}).toArray()).map((d) => String(d._id));
  const dl = await ctx.download.deleteMany({ artworkId: { $nin: remainingIds } });
  summary.downloadsDeleted = dl.deletedCount;
  if (withPayments) summary.paymentsDeleted = (await ctx.payments.deleteMany({ artworkId: { $nin: remainingIds } })).deletedCount;

  if (withOrphans && !listingFailed) {
    // Listed again now, and anything a remaining artwork uses is left alone
    const remaining = await ctx.gallery.find({}).toArray();
    const inUse = new Set(remaining.flatMap(assetsToDestroy).map(keyOf));
    const leftovers = (await ctx.listAssets()).filter((a) => !inUse.has(keyOf(a)));
    const failed = leftovers.length ? await ctx.media.destroyAssets(leftovers) : [];
    summary.orphansDeleted = leftovers.length - failed.length;
    summary.orphansFailed = failed.length;
  }

  ctx.log(`\nDone: ${JSON.stringify(summary)}`);
  const ok = summary.artworksKept === 0 && summary.orphansFailed === 0;
  if (!ok) ctx.log("Some files could not be deleted. Run the script again.");
  return { ok, summary };
};

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const args = parseArgs();
  const db = await connectDb();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(args.out || "backups", `reset-${stamp}`);
  try {
    const result = await runReset(args, {
      gallery: db.collection("gallery"), download: db.collection("download"), payments: db.collection("payments"),
      media, listAssets: listAllR2,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID, dbName: databaseName(), bucketNames: `${r2.originalsBucket()} + ${r2.publicBucket()}`,
      snapshot: (name, docs) => {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(docs, null, 2));
        console.log(`Saved a copy of ${docs.length} ${name} record(s) to ${path.join(dir, `${name}.json`)}`);
      },
      log: console.log,
    });
    await closeDb();
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.error(`Stopped: ${err.message}`);
    await closeDb();
    process.exit(1);
  }
}
