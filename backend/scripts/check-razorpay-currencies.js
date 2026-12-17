// Finds out which of your configured currencies Razorpay accepts for orders on YOUR account.
//
// Usage:   node scripts/check-razorpay-currencies.js [CURRENCY ...]
//          (no arguments: INR plus every currency of a region that has a price set in the environment)
//
// It only creates unpaid Razorpay ORDERS, no money moves, and it only runs with TEST keys (rzp_test_...). It refuses to
// run with live keys, because nothing in Live Mode may be changed without your approval. It does not touch the database.
// A currency can work in Test Mode and still be refused in Live Mode until international payments are activated on
// the live account (see docs/NEW_FEATURES.md), so a pass here is a good sign, not a promise.

import dotenv from "dotenv";
import Razorpay from "razorpay";
import { razorpayMode } from "../payments.js";
import { buildRegionTable, toMinor } from "../pricing.js";
import { parsePrice } from "../payments.js";

dotenv.config();

if (razorpayMode(process.env.RAZORPAY_KEY_ID) !== "test") {
  console.error("This check only runs with Razorpay TEST keys (rzp_test_...). Nothing was done.");
  process.exit(1);
}

const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
const { regions, problems } = buildRegionTable(process.env, parsePrice(process.env.PREMIUM_PRICE_RUPEES));
problems.forEach((p) => console.warn(`Config problem: ${p}`));

const asked = process.argv.slice(2).map((c) => c.toUpperCase());
const wanted = asked.length
  ? asked.map((currency) => ({ currency, amount: regions.find((r) => r.currency === currency)?.price ?? 5 }))
  : [...new Map(regions.map((r) => [r.currency, { currency: r.currency, amount: r.price }])).values()];

let failed = 0;
for (const { currency, amount } of wanted) {
  try {
    const order = await razorpay.orders.create({ amount: toMinor(amount, currency), currency, receipt: `check_${currency}_${Date.now()}`.slice(0, 40) });
    console.log(`OK    ${currency} ${amount}  (order ${order.id})`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${currency} ${amount}  ${err?.error?.description || err.message}`);
  }
}
console.log(failed ? `\n${failed} currency(ies) refused. Do not set a price for them until Razorpay accepts them.` : "\nAll currencies were accepted for orders.");
process.exit(failed ? 2 : 0);
