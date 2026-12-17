import test from "node:test";
import assert from "node:assert/strict";
import { parseRegionPrice, buildRegionTable, regionForCountry, decideRegion, priceFor, toMinor, publicRegion } from "../pricing.js";
import { detectCountry, isPublicIp } from "../geo.js";
import { paymentMatchesRecord } from "../payments.js";

const PAID = { Premium: true, Top: false };
const table = (env = {}) => buildRegionTable(env, 100);

test("nothing configured: only India is offered and everybody falls back to it", () => {
  const { regions, problems } = table({ PRICE_USD: "PRICE_TO_BE_CONFIGURED", PRICE_GBP: "", PRICE_EUR: undefined });
  assert.deepEqual(regions.map((r) => r.id), ["IN"]);
  assert.deepEqual(problems, []);
  for (const country of ["IN", "US", "GB", "DE", "BR", null, undefined])
    assert.equal(regionForCountry(regions, country).id, "IN");
});

test("configured regions are used for their countries, unlisted countries use OTHER then India", () => {
  const { regions } = table({ PRICE_USD: "4.99", PRICE_GBP: "3.99", PRICE_EUR: "4.49" });
  assert.equal(regionForCountry(regions, "US").currency, "USD");
  assert.equal(regionForCountry(regions, "GB").currency, "GBP");
  for (const c of ["DE", "FR", "BG", "HR", "IE"]) assert.equal(regionForCountry(regions, c).currency, "EUR", c);
  assert.equal(regionForCountry(regions, "BR").id, "IN"); // no OTHER price yet
  const withOther = table({ PRICE_USD: "4.99", PRICE_OTHER: "3", PRICE_OTHER_CURRENCY: "usd" }).regions;
  assert.equal(regionForCountry(withOther, "BR").id, "OTHER");
  assert.equal(regionForCountry(withOther, "BR").currency, "USD");
  assert.equal(regionForCountry(withOther, "in").id, "IN"); // lower case country code
});

test("bad prices and currencies are refused and the region is not offered", () => {
  for (const bad of ["abc", "-1", "0", "0.00", "1e3", "5,50", "$5", "4.999", "1000000"])
    assert.ok(parseRegionPrice(bad).error, `${bad} should be refused`);
  const { regions, problems } = table({ PRICE_USD: "abc", PRICE_OTHER: "5", PRICE_OTHER_CURRENCY: "JPY" });
  assert.deepEqual(regions.map((r) => r.id), ["IN"]);
  assert.equal(problems.length, 2);
  assert.equal(parseRegionPrice(" 4.5 ").price, 4.5);
});

test("amounts are exact in the smallest unit", () => {
  assert.equal(toMinor(4.99, "USD"), 499);
  assert.equal(toMinor(1.1, "GBP"), 110);
  assert.equal(toMinor(100, "INR"), 10000);
  assert.throws(() => toMinor(1, "JPY"));
  const usd = table({ PRICE_USD: "4.99" }).regions.find((r) => r.id === "US");
  assert.deepEqual(priceFor(usd, "Premium", PAID), { amount: 4.99, minor: 499, currency: "USD" });
  assert.equal(priceFor(usd, "Top", PAID), null); // free stays free everywhere
});

test("a detected country always wins, the browser's choice only counts when detection failed", () => {
  const { regions } = table({ PRICE_USD: "4.99", PRICE_GBP: "3.99" });
  const detectedUs = decideRegion(regions, { country: "US", manualRegion: "IN" });
  assert.equal(detectedUs.region.id, "US"); // cannot pick the cheaper region
  assert.equal(detectedUs.detected, true);
  const unknown = decideRegion(regions, { country: null, manualRegion: "gb" });
  assert.equal(unknown.region.id, "GB");
  assert.equal(unknown.detected, false);
  assert.equal(decideRegion(regions, { country: null, manualRegion: "EU" }).region.id, "IN"); // EU not configured
  assert.equal(decideRegion(regions, { country: null, manualRegion: { $ne: 1 } }).region.id, "IN");
  assert.equal(decideRegion(regions, { country: null }).region.id, "IN");
});

test("the browser only learns public things about a region", () => {
  const info = publicRegion(table({ PRICE_USD: "4.99" }).regions[1]);
  assert.deepEqual(Object.keys(info).sort(), ["currency", "id", "locale", "name", "symbol"]);
});

test("country detection: public IPs are found, private ones and junk are not, nothing throws", () => {
  const req = (ip, headers = {}) => ({ ip, headers });
  assert.equal(detectCountry(req("8.8.8.8"), {}), "US");
  assert.equal(detectCountry(req("::ffff:8.8.8.8"), {}), "US");
  assert.equal(detectCountry(req("49.36.0.1"), {}), "IN");
  assert.equal(detectCountry(req("10.1.2.3"), {}), null);
  assert.equal(detectCountry(req("127.0.0.1"), {}), null);
  assert.equal(detectCountry(req("::1"), {}), null);
  assert.equal(detectCountry(req(undefined), {}), null);
  assert.equal(detectCountry(req("not an ip"), {}), null);
  assert.equal(isPublicIp("192.168.1.5"), false);
  assert.equal(isPublicIp("172.20.0.1"), false);
  assert.equal(isPublicIp("100.64.0.1"), false);
  assert.equal(isPublicIp("fd00::1"), false);
});

test("country headers are ignored unless GEO_COUNTRY_HEADER is set, and a spoofed header cannot beat a bad value", () => {
  const spoofed = { ip: "8.8.8.8", headers: { "cf-ipcountry": "IN" } };
  assert.equal(detectCountry(spoofed, {}), "US"); // header ignored by default
  assert.equal(detectCountry(spoofed, { GEO_COUNTRY_HEADER: "CF-IPCountry" }), "IN");
  assert.equal(detectCountry({ ip: "8.8.8.8", headers: { "cf-ipcountry": "XX" } }, { GEO_COUNTRY_HEADER: "cf-ipcountry" }), "US");
  assert.equal(detectCountry({ ip: "8.8.8.8", headers: { "cf-ipcountry": "India" } }, { GEO_COUNTRY_HEADER: "cf-ipcountry" }), "US");
});

test("development country only works outside production and only for private addresses", () => {
  assert.equal(detectCountry({ ip: "127.0.0.1", headers: {} }, { GEO_DEV_COUNTRY: "gb" }), "GB");
  assert.equal(detectCountry({ ip: "127.0.0.1", headers: {} }, { GEO_DEV_COUNTRY: "GB", NODE_ENV: "production" }), null);
  assert.equal(detectCountry({ ip: "8.8.8.8", headers: {} }, { GEO_DEV_COUNTRY: "GB" }), "US");
});

test("payments in other currencies are matched against the saved order, so a cheaper or wrong currency payment is refused", () => {
  const record = { razorpayOrderId: "order_1", amount: 499, currency: "USD" };
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 499, currency: "USD" }, record), true);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 499, currency: "INR" }, record), false);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 49, currency: "USD" }, record), false);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 499 }, record), false); // missing currency means INR
});
