// Payment helpers that do not need the database or the network, so they can be tested on their own.
// index.js uses them in the Razorpay routes. Nothing here reads a secret by itself, secrets are passed in.

import crypto from "crypto";

// Razorpay does not accept an order below Rs 1 (100 paise)
export const MIN_PAID_RUPEES = 1;

// PREMIUM_PRICE_RUPEES: a number of rupees. Not set (or empty) means Rs 1, the first live price. 0 means the
// artwork is not for sale. Anything between 0 and 1, a negative number or text is refused at start, so a typo in
// the environment can never turn into a wrong charge. Prices are whole rupees or rupees and paise (at most 2 decimals).
export const parsePrice = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") return 1;
  const text = String(value).trim();
  const price = Number(text);
  const problem = `PREMIUM_PRICE_RUPEES must be 0 or a number of rupees of at least ${MIN_PAID_RUPEES}, with at most 2 decimals. It is "${value}".`;
  if (!/^\d+(\.\d{1,2})?$/.test(text) || !Number.isFinite(price)) throw new Error(problem);
  if (price > 0 && price < MIN_PAID_RUPEES) throw new Error(problem);
  return price;
};

// Rupees to paise without floating point surprises (for example 1.1 * 100 is 110.00000000000001)
export const toPaise = (rupees) => Math.round(rupees * 100);

// Razorpay keys start with rzp_test_ or rzp_live_. Only the prefix is looked at, the key is never printed.
export const razorpayMode = (keyId) => {
  const id = String(keyId || "");
  if (id.startsWith("rzp_live_")) return "live";
  if (id.startsWith("rzp_test_")) return "test";
  return "unknown";
};

const hexEqual = (a, b) => {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

// The signature Razorpay Checkout returns: HMAC-SHA256 of "order_id|payment_id" with the key secret
export const checkoutSignatureValid = (keySecret, orderId, paymentId, signature) => {
  if (!keySecret || !orderId || !paymentId || typeof signature !== "string") return false;
  const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return hexEqual(expected, signature);
};

// The webhook signature: HMAC-SHA256 of the exact raw request body with the webhook secret
export const webhookSignatureValid = (webhookSecret, rawBody, signature) => {
  if (!webhookSecret || !rawBody || typeof signature !== "string") return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return hexEqual(expected, signature);
};

// Does a Razorpay payment belong to our order record and pay exactly what we asked for?
export const paymentMatchesRecord = (rp, record) =>
  !!rp && !!record && rp.order_id === record.razorpayOrderId && rp.amount === record.amount && (rp.currency || "INR") === record.currency;

// A captured payment arrives by webhook. If the visitor's browser never called /payment/verify (closed tab, lost
// connection), the order would stay "created" although the money was taken. This records it as paid with the same
// checks as /payment/verify (the order is ours, the amount and currency match, Razorpay says captured), and with the
// same guard (only a "created" or "failed" order can become paid), so it can run any number of times and can never
// overwrite a payment that is already recorded. `rp` is the payment entity of a signature-checked webhook.
// Returns what happened: "recorded", "already-recorded", "unknown-order", "mismatch" or "not-captured".
export const recordCapturedPayment = async (Payment, rp) => {
  if (!rp || rp.status !== "captured" || !rp.id || !rp.order_id) return "not-captured";
  const record = await Payment.findOne({ razorpayOrderId: rp.order_id });
  if (!record) return "unknown-order";
  if (!paymentMatchesRecord(rp, record)) return "mismatch";
  if (record.status !== "created" && record.status !== "failed") return "already-recorded";
  try {
    const updated = await Payment.findOneAndUpdate(
      { razorpayOrderId: rp.order_id, status: { $in: ["created", "failed"] } },
      { razorpayPaymentId: rp.id, status: "paid", verifiedAt: new Date(), refundedAmount: rp.amount_refunded || 0 },
      { new: true }
    );
    return updated ? "recorded" : "already-recorded";
  } catch (err) {
    if (err.code === 11000) return "already-recorded"; // this payment id is already saved
    throw err;
  }
};
