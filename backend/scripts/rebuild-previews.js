// Brings artworks that were uploaded BEFORE this update in line with the new rules, without re-uploading
// anything. Run it once after deploying.
//
//   - Free images: until now every preview was watermarked. They get a clean preview, made again from the
//     private original.
//   - Premium images: they get the full size watermarked download (the preview already has the watermark).
//     This is also made on demand the first time someone asks for it, so running the script is optional for
//     these, but it avoids a wait for the first visitor.
//   - Download counters: the new per-artwork "downloads" number starts from the download records the
//     artwork already has, so the numbers on the cards are not 0 for artworks that were downloaded before.
//
// Usage:
//   npm run rebuild-previews                  look first, changes nothing
//   npm run rebuild-previews -- --apply       do it
//   npm run rebuild-previews -- --apply --id <artwork id>     only one artwork
//
// Safe to run again: an artwork that is already correct is skipped. The private originals are only read.
// New files get new names, and the old public files are deleted only after the database points at the new ones.
// If something fails for an artwork, its new files are removed again and the artwork is left as it was.

import { pathToFileURL } from "url";
import { parseArgs, connectDb, closeDb } from "./lib.js";
import { media, assetsToDestroy } from "../media.js";

const isPremium = (doc) => doc.category === "Premium";

// What an artwork needs, as a short word
export const planFor = (doc) => {
  if (doc.mediaType === "video" || !doc.originalKey) return null;
  if (isPremium(doc)) {
    if (doc.previewWatermarked === false) return "premium-full";   // should never happen, but fix it if it does
    return doc.watermarkedKey ? null : "premium-download";
  }
  return doc.previewWatermarked === false ? null : "free-clean-preview";
};

export const runRebuild = async (args, ctx) => {
  const apply = !!args.apply;
  const filter = args.id ? { _id: ctx.toId(String(args.id)) } : {};
  const projection = { category: 1, mediaType: 1, originalKey: 1, previewKey: 1, watermarkedKey: 1, previewWatermarked: 1, downloads: 1 };
  const docs = await ctx.gallery.find(filter, { projection }).toArray();

  const todo = docs.map((doc) => ({ doc, plan: planFor(doc) })).filter((x) => x.plan);
  const needCounter = docs.filter((d) => d.downloads === undefined || d.downloads === null);

  ctx.log(`Artworks: ${docs.length}`);
  ctx.log(`Need a clean preview (free, still watermarked): ${todo.filter((x) => x.plan === "free-clean-preview").length}`);
  ctx.log(`Need a watermarked download (premium):          ${todo.filter((x) => x.plan.startsWith("premium")).length}`);
  ctx.log(`Need their download counter filled in:          ${needCounter.length}`);
  if (!apply) {
    ctx.log("\nDry run, nothing was changed. To do it, run again with --apply");
    return { ok: true, dryRun: true, planned: todo.length, counters: needCounter.length };
  }

  const summary = { rebuilt: 0, failed: 0, counters: 0 };
  for (const { doc, plan } of todo) {
    let made;
    try {
      if (plan === "premium-download") {
        made = await ctx.media.buildWatermarkedDownload(doc);
        // only if nobody made one in the meantime
        const saved = await ctx.gallery.updateOne({ _id: doc._id, watermarkedKey: { $exists: false } }, { $set: { watermarkedKey: made.watermarkedKey } });
        if (!saved.modifiedCount) { await ctx.media.destroyAssets(made.assets); }
      } else {
        const premium = plan === "premium-full";
        made = await ctx.media.rebuildImage(doc, { premium });
        const update = { $set: { imageURL: made.previewUrl, previewKey: made.previewKey, previewWatermarked: made.previewWatermarked } };
        if (made.watermarkedKey) update.$set.watermarkedKey = made.watermarkedKey; else update.$unset = { watermarkedKey: "" };
        // only if the artwork was not changed meanwhile (for example moved to another category)
        const saved = await ctx.gallery.updateOne({ _id: doc._id, previewKey: doc.previewKey, category: doc.category }, update);
        if (!saved.modifiedCount) throw new Error("the artwork changed while it was being rebuilt");
        const failed = await ctx.media.destroyAssets(assetsToDestroy({ previewKey: doc.previewKey, watermarkedKey: doc.watermarkedKey }));
        if (failed.length) ctx.log(`note ${doc._id}: old files could not be deleted: ${JSON.stringify(failed)}`);
      }
      summary.rebuilt++;
      ctx.log(`done   ${doc._id}  ${plan}`);
    } catch (err) {
      summary.failed++;
      if (made?.assets) await ctx.media.destroyAssets(made.assets).catch(() => {});
      ctx.log(`FAILED ${doc._id}  ${plan}: ${err.message}`);
    }
  }

  // The counter starts from the records that already exist. $exists is checked again so a number that was
  // counted since the first look is never overwritten.
  for (const doc of needCounter) {
    const total = await ctx.download.countDocuments({ artworkId: String(doc._id) });
    const saved = await ctx.gallery.updateOne({ _id: doc._id, downloads: null }, { $set: { downloads: total } });
    if (saved.modifiedCount) summary.counters++;
  }

  ctx.log(`\nRebuilt ${summary.rebuilt}, failed ${summary.failed}, counters filled in ${summary.counters}.`);
  return { ok: summary.failed === 0, summary };
};

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const db = await connectDb();
  const { default: mongoose } = await import("mongoose");
  const result = await runRebuild(parseArgs(), {
    gallery: db.collection("gallery"), download: db.collection("download"), media, log: console.log,
    toId: (id) => new mongoose.Types.ObjectId(id),
  });
  await closeDb();
  process.exit(result.ok ? 0 : 1);
}
