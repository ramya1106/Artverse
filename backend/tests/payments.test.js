// Tests for payments.js. They need no database, no network and no Razorpay account.
// The "Payment" used in the last group is a tiny in-memory stand-in with the same two methods the code calls
// (findOne, findOneAndUpdate). It checks the decisions of the code, it is not a test of MongoDB itself.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  parsePrice, toPaise, razorpayMode, checkoutSignatureValid, webhookSignatureValid, paymentMatchesRecord, recordCapturedPayment, MIN_PAID_RUPEES,
} from "../payments.js";

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");

test("price: not set means Rs 1, a set value is used as given", () => {
  assert.equal(parsePrice(undefined), 1);
  assert.equal(parsePrice(""), 1);
  assert.equal(parsePrice("   "), 1);
  assert.equal(parsePrice("1"), 1);
  assert.equal(parsePrice("100"), 100);
  assert.equal(parsePrice(" 100 "), 100);
  assert.equal(parsePrice("49.50"), 49.5);
  assert.equal(parsePrice("0"), 0); // not for sale
});

test("price: values that could cause a wrong charge are refused", () => {
  for (const bad of ["abc", "-5", "0.5", "0.99", "1.005", "1e2", "NaN", "Infinity", "10,50", "₹100", "100rs"])
    assert.throws(() => parsePrice(bad), /PREMIUM_PRICE_RUPEES/, `"${bad}" should be refused`);
  assert.equal(MIN_PAID_RUPEES, 1);
});

test("paise: exact, with no floating point drift", () => {
  assert.equal(toPaise(1), 100);
  assert.equal(toPaise(100), 10000);
  assert.equal(toPaise(1.1), 110); // 1.1 * 100 is 110.00000000000001 in floating point
  assert.equal(toPaise(49.99), 4999);
  assert.equal(toPaise(parsePrice(undefined)), 100); // the first live price is exactly 100 paise
});

test("mode is read from the key prefix only", () => {
  assert.equal(razorpayMode("rzp_test_abc123"), "test");
  assert.equal(razorpayMode("rzp_live_abc123"), "live");
  assert.equal(razorpayMode("abc"), "unknown");
  assert.equal(razorpayMode(undefined), "unknown");
});

test("checkout signature: only the right secret, order and payment pass", () => {
  const secret = "key_secret_for_tests", order = "order_ABC", pay = "pay_XYZ";
  const good = hmac(secret, `${order}|${pay}`);
  assert.equal(checkoutSignatureValid(secret, order, pay, good), true);
  assert.equal(checkoutSignatureValid("other_secret", order, pay, good), false);
  assert.equal(checkoutSignatureValid(secret, "order_OTHER", pay, good), false);
  assert.equal(checkoutSignatureValid(secret, order, "pay_OTHER", good), false);
  assert.equal(checkoutSignatureValid(secret, order, pay, good.slice(0, -1) + (good.endsWith("0") ? "1" : "0")), false);
  assert.equal(checkoutSignatureValid(secret, order, pay, good.slice(0, 10)), false); // different length must not throw
  assert.equal(checkoutSignatureValid(secret, order, pay, undefined), false);
  assert.equal(checkoutSignatureValid(secret, order, pay, { a: 1 }), false);
  assert.equal(checkoutSignatureValid(undefined, order, pay, good), false); // no secret configured
  assert.equal(checkoutSignatureValid(secret, order, pay, ""), false);
});

test("webhook signature: checked against the exact raw bytes", () => {
  const secret = "whsec_for_tests";
  const raw = Buffer.from('{"event":"payment.captured","payload":{}}');
  const good = hmac(secret, raw);
  assert.equal(webhookSignatureValid(secret, raw, good), true);
  assert.equal(webhookSignatureValid(secret, Buffer.from('{"event": "payment.captured","payload":{}}'), good), false); // one space changed
  assert.equal(webhookSignatureValid("wrong", raw, good), false);
  assert.equal(webhookSignatureValid(secret, raw, "deadbeef"), false);
  assert.equal(webhookSignatureValid(secret, raw, undefined), false);
  assert.equal(webhookSignatureValid(secret, undefined, good), false); // no raw body saved
  assert.equal(webhookSignatureValid(undefined, raw, good), false);   // webhook secret not configured
});

test("a payment must match the order, the amount and the currency", () => {
  const record = { razorpayOrderId: "order_1", amount: 100, currency: "INR" };
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 100, currency: "INR" }, record), true);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 100 }, record), true); // currency missing counts as INR
  assert.equal(paymentMatchesRecord({ order_id: "order_2", amount: 100, currency: "INR" }, record), false);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 1, currency: "INR" }, record), false);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 100, currency: "USD" }, record), false);
  assert.equal(paymentMatchesRecord(null, record), false);
  assert.equal(paymentMatchesRecord({ order_id: "order_1", amount: 100 }, null), false);
});

// A small stand-in for the Payment model. One record per order, a unique payment id like the real index.
const fakePayment = (records) => {
  const calls = { updates: 0 };
  return {
    calls, records,
    async findOne({ razorpayOrderId }) { return records.find((r) => r.razorpayOrderId === razorpayOrderId) || null; },
    async findOneAndUpdate(filter, update) {
      const record = records.find((r) => r.razorpayOrderId === filter.razorpayOrderId && filter.status.$in.includes(r.status));
      if (!record) return null;
      if (records.some((r) => r !== record && r.razorpayPaymentId === update.razorpayPaymentId)) { const e = new Error("dup"); e.code = 11000; throw e; }
      calls.updates += 1;
      Object.assign(record, update);
      return record;
    },
  };
};
const captured = (over = {}) => ({ id: "pay_1", order_id: "order_1", amount: 100, currency: "INR", status: "captured", amount_refunded: 0, ...over });
const fresh = (over = {}) => ({ razorpayOrderId: "order_1", amount: 100, currency: "INR", status: "created", ...over });

test("webhook: a captured payment whose browser never verified becomes paid", async () => {
  const model = fakePayment([fresh()]);
  assert.equal(await recordCapturedPayment(model, captured()), "recorded");
  assert.equal(model.records[0].status, "paid");
  assert.equal(model.records[0].razorpayPaymentId, "pay_1");
  assert.ok(model.records[0].verifiedAt instanceof Date);
});

test("webhook: a failed earlier attempt does not stop a later successful payment", async () => {
  const model = fakePayment([fresh({ status: "failed" })]);
  assert.equal(await recordCapturedPayment(model, captured()), "recorded");
  assert.equal(model.records[0].status, "paid");
});

test("webhook: receiving the same event again changes nothing", async () => {
  const model = fakePayment([fresh()]);
  assert.equal(await recordCapturedPayment(model, captured()), "recorded");
  const firstVerifiedAt = model.records[0].verifiedAt;
  assert.equal(await recordCapturedPayment(model, captured()), "already-recorded");
  assert.equal(model.calls.updates, 1);
  assert.equal(model.records[0].verifiedAt, firstVerifiedAt); // the 30 day clock is not restarted
});

test("webhook: a payment already recorded by /payment/verify is left alone, even a refunded one", async () => {
  for (const status of ["paid", "partially_refunded", "refunded"]) {
    const model = fakePayment([fresh({ status, razorpayPaymentId: "pay_1" })]);
    assert.equal(await recordCapturedPayment(model, captured()), "already-recorded");
    assert.equal(model.calls.updates, 0);
    assert.equal(model.records[0].status, status);
  }
});

test("webhook: a different payment can never replace the one recorded for an order", async () => {
  const model = fakePayment([fresh({ status: "paid", razorpayPaymentId: "pay_1" })]);
  assert.equal(await recordCapturedPayment(model, captured({ id: "pay_OTHER" })), "already-recorded");
  assert.equal(model.records[0].razorpayPaymentId, "pay_1");
});

test("webhook: wrong amount, wrong currency, unknown order and uncaptured payments are not recorded", async () => {
  const cases = [
    [captured({ amount: 1 }), "mismatch"],
    [captured({ currency: "USD" }), "mismatch"],
    [captured({ order_id: "order_unknown" }), "unknown-order"],
    [captured({ status: "authorized" }), "not-captured"],
    [captured({ status: "failed" }), "not-captured"],
    [captured({ order_id: undefined }), "not-captured"],
    [null, "not-captured"],
  ];
  for (const [rp, expected] of cases) {
    const model = fakePayment([fresh()]);
    assert.equal(await recordCapturedPayment(model, rp), expected);
    assert.equal(model.records[0].status, "created", `status must stay created for ${expected}`);
    assert.equal(model.calls.updates, 0);
  }
});

test("webhook: a payment id that is already saved on another order is not saved twice", async () => {
  const model = fakePayment([fresh(), fresh({ razorpayOrderId: "order_2", status: "paid", razorpayPaymentId: "pay_1" })]);
  assert.equal(await recordCapturedPayment(model, captured()), "already-recorded");
  assert.equal(model.records[0].status, "created");
});

test("webhook: other database errors are passed on so Razorpay retries the event", async () => {
  const model = fakePayment([fresh()]);
  model.findOneAndUpdate = async () => { throw new Error("database down"); };
  await assert.rejects(() => recordCapturedPayment(model, captured()), /database down/);
});
