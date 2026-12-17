// Tests the persistent price list against an in-memory STAND-IN for the MongoDB model. This proves the store's own
// logic (seeding, versioning, history, validation, fallback). It does NOT prove behaviour on a real MongoDB.
import test from "node:test";
import assert from "node:assert/strict";
import { createPricingStore, VersionConflict } from "../pricingStore.js";

const fakeModel = () => {
  let doc = null;
  const lean = (v) => ({ lean: async () => (v === null ? null : structuredClone(v)) });
  return {
    get doc() { return doc; },
    set doc(v) { doc = v; },
    findOne: () => lean(doc),
    updateOne: async (_f, update) => { if (!doc) doc = { _id: "global", ...structuredClone(update.$setOnInsert) }; },
    findOneAndUpdate: (filter, update) => {
      if (!doc || doc.version !== filter.version) return lean(null);
      doc.inr = update.$set.inr; doc.regions = update.$set.regions; doc.updatedAt = update.$set.updatedAt; doc.source = update.$set.source;
      doc.version += update.$inc.version;
      doc.history = [...doc.history, ...update.$push.history.$each].slice(update.$push.history.$slice);
      return lean(doc);
    },
  };
};
const quiet = { warn() {}, log() {}, error() {} };
const mk = (model, env = { PRICE_USD: "1.99", PRICE_GBP: "1.99", PRICE_EUR: "1.99" }, inr = 9) =>
  createPricingStore({ model, env, indiaPrice: () => inr, log: quiet });

test("first start seeds the stored list from the environment", async () => {
  const model = fakeModel();
  const book = await mk(model).get();
  assert.equal(book.inr, 9);
  assert.deepEqual(book.regions.US, { price: 1.99, currency: "USD" });
  assert.equal(model.doc.source, "environment");
});

test("after seeding the stored list wins over the environment", async () => {
  const model = fakeModel();
  await mk(model).get();
  const later = mk(model, { PRICE_USD: "9.99" }, 99); // a redeploy with different env values
  const book = await later.get();
  assert.equal(book.inr, 9);
  assert.equal(book.regions.US.price, 1.99);
});

test("save stores the reviewed prices, bumps the version and writes history", async () => {
  const model = fakeModel();
  const store = mk(model);
  const { version } = await store.getFull();
  const saved = await store.save({ inr: 10, regions: { US: { price: 2.21, currency: "USD" } } }, { expectedVersion: version, mode: "proportional" });
  assert.equal(saved.version, version + 1);
  assert.equal((await store.get()).inr, 10);
  assert.equal((await store.get()).regions.GB, undefined); // a region left out is switched off
  const full = await store.getFull();
  assert.equal(full.history.length, 1);
  assert.equal(full.history[0].mode, "proportional");
  assert.equal(full.history[0].from.inr, 9);
});

test("a stale version is refused and nothing changes", async () => {
  const model = fakeModel();
  const store = mk(model);
  const { version } = await store.getFull();
  await store.save({ inr: 10, regions: {} }, { expectedVersion: version });
  await assert.rejects(store.save({ inr: 50, regions: {} }, { expectedVersion: version }), VersionConflict);
  assert.equal((await store.get()).inr, 10);
});

test("invalid prices are refused before anything is stored", async () => {
  const model = fakeModel();
  const store = mk(model);
  const { version } = await store.getFull();
  for (const bad of [{ inr: 0, regions: {} }, { inr: "abc", regions: {} }, { inr: 10, regions: { US: { price: -1, currency: "USD" } } }, { inr: 10, regions: { XX: 5 } }, { inr: 10, regions: { OTHER: { price: 5, currency: "JPY" } } }]) {
    await assert.rejects(store.save(bad, { expectedVersion: version }), (e) => e.code === "INVALID");
  }
  assert.equal(model.doc.version, version);
});

test("a corrupted stored list falls back to the environment instead of charging a wrong amount", async () => {
  const model = fakeModel();
  const store = mk(model);
  await store.get();
  model.doc.inr = -5;
  store.invalidate();
  assert.equal((await store.get()).inr, 9);
});
