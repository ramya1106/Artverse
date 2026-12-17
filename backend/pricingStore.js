// The persistent global price list. It lives in ONE MongoDB document (collection "pricingconfig", _id "global"), so it
// survives restarts and deployments. The environment variables (PREMIUM_PRICE_RUPEES, PRICE_USD ...) are only the
// FIRST value: when the document does not exist yet it is created from them, after that the document wins and the
// variables are ignored (the server says so at start). Nothing here deletes or edits payments: a payment stores its own
// amount and currency when the order is made.
//
// The store only needs a small model interface (findOne / findOneAndUpdate / updateOne with .lean()), so it is
// tested with an in-memory stand-in and runs on a Mongoose model in index.js.

import { bookFromEnv, validateBook } from "./pricing.js";

export const GLOBAL_ID = "global";
const HISTORY_LIMIT = 100;
const CACHE_MS = 10_000; // other server instances see a change within this time

export class VersionConflict extends Error {
  constructor() { super("The prices were changed by someone else in the meantime. Reload and review them again."); this.code = "VERSION_CONFLICT"; }
}

export const createPricingStore = ({ model, env, indiaPrice, now = () => Date.now(), log = console }) => {
  let cache = null; // { at, doc }

  const fromEnv = () => {
    const { book, problems } = bookFromEnv(env, indiaPrice());
    problems.forEach((p) => log.warn(`Regional pricing: ${p}`));
    return book;
  };

  // Creates the document from the environment the first time. $setOnInsert + upsert makes two servers starting at the
  // same moment safe: only one insert wins, the other changes nothing.
  const load = async () => {
    let doc = await model.findOne({ _id: GLOBAL_ID }).lean();
    if (!doc) {
      const book = fromEnv();
      await model.updateOne(
        { _id: GLOBAL_ID },
        { $setOnInsert: { inr: book.inr, regions: book.regions, version: 1, updatedAt: new Date(now()), history: [], source: "environment" } },
        { upsert: true },
      );
      doc = await model.findOne({ _id: GLOBAL_ID }).lean();
      log.log("Regional pricing: saved the first price list from the environment variables. From now on it is managed in Admin > Pricing.");
    }
    return doc;
  };

  const clean = (doc) => {
    // A stored list that no longer validates (hand edited) must never charge a wrong amount: fall back to the environment.
    const checked = validateBook({ inr: doc.inr, regions: doc.regions });
    if (checked.errors) { log.error(`Stored price list is invalid (${checked.errors.join(" ")}). Using the environment defaults until it is fixed.`); return fromEnv(); }
    return checked.book;
  };

  const get = async () => {
    if (!cache || now() - cache.at > CACHE_MS) cache = { at: now(), doc: await load() };
    return clean(cache.doc);
  };

  // For the admin screen: the book plus what is needed to save a change safely
  const getFull = async () => {
    cache = { at: now(), doc: await load() };
    return { book: clean(cache.doc), version: cache.doc.version, updatedAt: cache.doc.updatedAt, history: (cache.doc.history || []).slice(-20).reverse() };
  };

  // Saves a reviewed book. `expectedVersion` is the version the admin reviewed: if the stored one is newer the save is
  // refused (VersionConflict), so two admins (or two tabs) can never overwrite each other unseen. Returns the new state.
  const save = async (book, { expectedVersion, by = "admin", mode = "manual" }) => {
    const checked = validateBook(book);
    if (checked.errors) throw Object.assign(new Error(checked.errors.join(" ")), { code: "INVALID", errors: checked.errors });
    const current = await load();
    const entry = { at: new Date(now()), by, mode, from: { inr: current.inr, regions: current.regions }, to: checked.book };
    const updated = await model.findOneAndUpdate(
      { _id: GLOBAL_ID, version: expectedVersion },
      { $set: { inr: checked.book.inr, regions: checked.book.regions, updatedAt: new Date(now()), source: "admin" }, $inc: { version: 1 }, $push: { history: { $each: [entry], $slice: -HISTORY_LIMIT } } },
      { new: true },
    ).lean();
    if (!updated) throw new VersionConflict();
    cache = { at: now(), doc: updated };
    return { book: clean(updated), version: updated.version };
  };

  return { get, getFull, save, invalidate: () => { cache = null; } };
};
