import test from "node:test";
import assert from "node:assert/strict";
import { bookFromEnv, scaleBook, diffBooks, validateBook, regionsFromBook, buildArtworkPrice, artworkPrice, bookForArtwork, round2 } from "../pricing.js";

const env = { PRICE_USD: "1.99", PRICE_GBP: "1.99", PRICE_EUR: "1.99" };
const base = () => bookFromEnv(env, 9).book;

test("env defaults make the first book; unset regions are not offered", () => {
  const { book } = bookFromEnv({ PRICE_USD: "1.99" }, 9);
  assert.deepEqual(Object.keys(book.regions), ["US"]);
  const placeholder = bookFromEnv({ PRICE_USD: "PRICE_TO_BE_CONFIGURED" }, 9).book;
  assert.deepEqual(placeholder.regions, {});
});

test("spec example: Rs 9 -> Rs 10 turns 1.99 into 2.21 in every region (proportional, not converted)", () => {
  const n = scaleBook(base(), 10);
  assert.equal(n.inr, 10);
  for (const id of ["US", "GB", "EU"]) assert.equal(n.regions[id].price, 2.21);
  assert.equal(n.regions.US.currency, "USD");
});

test("decrease works and rounds to 2 decimals", () => {
  const n = scaleBook(base(), 7);
  assert.equal(n.regions.US.price, round2(1.99 * 7 / 9)); // 1.55
  assert.equal(n.regions.US.price, 1.55);
});

test("preview rows show old, new and percentage", () => {
  const rows = diffBooks(base(), scaleBook(base(), 10));
  const us = rows.find((r) => r.id === "US");
  assert.deepEqual([us.old, us.new, us.changePct, us.symbol], [1.99, 2.21, 11.06, "$"]);
  assert.equal(rows.find((r) => r.id === "IN").changePct, 11.11);
});

test("a region added or switched off appears with a null side and no percentage", () => {
  const a = base(); const b = { inr: 9, regions: { US: a.regions.US, OTHER: { price: 3, currency: "USD" } } };
  const rows = diffBooks(a, b);
  assert.equal(rows.find((r) => r.id === "GB").new, null);
  assert.equal(rows.find((r) => r.id === "OTHER").old, null);
  assert.equal(rows.find((r) => r.id === "OTHER").changePct, null);
});

test("validation refuses bad prices, unknown regions and unsupported currencies", () => {
  assert.ok(validateBook({ inr: 10, regions: {} }).book);
  for (const bad of [null, { inr: "", regions: {} }, { inr: 0, regions: {} }, { inr: 1.999, regions: {} }, { inr: 10, regions: { ZZ: 3 } }, { inr: 10, regions: { US: -2 } }, { inr: 10, regions: { US: "1e3" } }, { inr: 10, regions: { OTHER: { price: 3, currency: "JPY" } } }, { inr: 999999999, regions: {} }])
    assert.ok(validateBook(bad).errors, JSON.stringify(bad));
  assert.deepEqual(validateBook({ inr: 10, regions: { US: "", GB: null } }).book.regions, {}); // empty = not offered
  assert.equal(validateBook({ inr: 10, regions: { OTHER: { price: 3, currency: "aud" } } }).book.regions.OTHER.currency, "AUD");
});

test("manual regional prices are kept exactly", () => {
  const b = validateBook({ inr: 10, regions: { US: 2.99, GB: 2.49, EU: 2.79 } }).book;
  assert.deepEqual(regionsFromBook(b).map((r) => [r.id, r.minor]), [["IN", 1000], ["US", 299], ["GB", 249], ["EU", 279]]);
});

test("custom artwork price: Rs 20 on a Rs 10 base suggests 4.42 (multiplier 2)", () => {
  const global = scaleBook(base(), 10);
  const { custom } = buildArtworkPrice(global, { mode: "custom", inr: "20" });
  assert.equal(custom.inr, 20);
  for (const id of ["US", "GB", "EU"]) assert.equal(custom.regions[id].price, 4.42);
});

test("artwork-specific regional override is kept; the rest stay suggested", () => {
  const global = scaleBook(base(), 10);
  const { custom } = buildArtworkPrice(global, { mode: "custom", inr: 20, regions: { US: "5.00" } });
  assert.equal(custom.regions.US.price, 5);
  assert.equal(custom.regions.GB.price, 4.42);
});

test("custom price rules: default mode stores nothing, bad input and unknown regions are refused", () => {
  const global = scaleBook(base(), 10);
  assert.equal(buildArtworkPrice(global, { mode: "default" }).custom, null);
  assert.equal(buildArtworkPrice(global, {}).custom, null);
  assert.ok(buildArtworkPrice(global, { mode: "custom", inr: "-3" }).errors);
  assert.ok(buildArtworkPrice(global, { mode: "custom", inr: 20, regions: { US: "abc" } }).errors);
  assert.ok(buildArtworkPrice(global, { mode: "bogus" }).errors);
  const noUS = { inr: 10, regions: { GB: { price: 2, currency: "GBP" } } };
  assert.ok(buildArtworkPrice(noUS, { mode: "custom", inr: 20, regions: { US: 3 } }).errors); // a region the shop does not sell in
});

test("default artworks follow the global book NOW; custom ones ignore later global changes", () => {
  const g1 = scaleBook(base(), 10);
  const { custom } = buildArtworkPrice(g1, { mode: "custom", inr: 20 });
  const g2 = scaleBook(g1, 15); // the global price changes later
  const us = { country: "US" };
  assert.equal(artworkPrice(g2, null, us, true).amount, scaleBook(g1, 15).regions.US.price); // default follows
  assert.equal(artworkPrice(g2, custom, us, true).amount, 4.42); // custom unchanged
  assert.equal(artworkPrice(g2, custom, { country: "IN" }, true).minor, 2000);
  assert.deepEqual(bookForArtwork(g2, null), g2);
});

test("free artworks stay free whatever is stored", () => {
  const g = scaleBook(base(), 10);
  assert.equal(artworkPrice(g, { inr: 20, regions: {} }, { country: "IN" }, false), null);
});

test("a custom price not covering a region falls back to India for that region", () => {
  const custom = { inr: 20, regions: { US: { price: 4.42, currency: "USD" } } };
  const p = artworkPrice(scaleBook(base(), 10), custom, { country: "GB" }, true);
  assert.deepEqual([p.currency, p.minor], ["INR", 2000]);
});

test("detected country beats a manual region (security)", () => {
  const g = scaleBook(base(), 10);
  const p = artworkPrice(g, null, { country: "US", manualRegion: "IN" }, true);
  assert.equal(p.currency, "USD");
  assert.equal(artworkPrice(g, null, { country: null, manualRegion: "GB" }, true).currency, "GBP"); // used only when detection failed
});
