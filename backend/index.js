// Artverse backend (Express + MongoDB).
//
// What is in this file:
//   - public routes: gallery (with search and paging), latest drops, stats, pricing, artwork views, download links
//   - payment routes: Razorpay order, verify and webhook
//   - admin routes (need a login token): upload, edit category, delete, revenue, per artwork stats
//
// Environment variables are listed in .env.example.

import express from "express";
import dotenv from "dotenv";
import mongoose from "mongoose";
import fs from "fs";
import cors from "cors";
import crypto from "crypto";
import Razorpay from "razorpay";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { media, assetsToDestroy } from "./media.js";
import { receiveUpload, describeUploadError } from "./uploads.js";
import { istDay, visitorKeyFor, viewerKeyFor, tooManyViewsAdded, tooManyLinkRequests, tooManyViewRequests, tooManyArtworkViewRequests, looksLikeBot } from "./visitors.js";
import { InputError, normalizeKeywords, normalizeTitle, buildSearchFilter, MAX_SEARCH_LENGTH } from "./keywords.js";
import { parsePrice, toPaise, razorpayMode, checkoutSignatureValid, webhookSignatureValid, paymentMatchesRecord, recordCapturedPayment } from "./payments.js";
import { decideRegion, publicRegion, regionsFromBook, scaleBook, diffBooks, validateBook, buildArtworkPrice, artworkPrice, bookForArtwork, suggestArtworkBook, CURRENCIES, DEFAULT_REGION, REGIONS } from "./pricing.js";
import { createPricingStore, VersionConflict } from "./pricingStore.js";
import { artworkRef, parseArtworkRef, buildMeta, renderSharePage, fallbackSharePage, siteOrigin } from "./share.js";
import { gallerySortFor } from "./gallerySort.js";
import { canonicalOrigin, buildSitemapXml, buildRobotsTxt, buildListingMeta, parseWallpaperRoute, noscriptList, injectIntoBody } from "./seo.js";
import { detectCountry } from "./geo.js";
import { createKeywordService, imageFacts, AiError } from "./aiKeywords.js";
import { createLimiter } from "./limiter.js";
import { receiveSuggestImage, normalizeForAi } from "./suggestUpload.js";

dotenv.config();

// Razorpay
// RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET decide Test or Live Mode (rzp_test_... or rzp_live_...). The secret
// stays on this server, only the key id is ever sent to the browser.
const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});
const RAZORPAY_MODE = razorpayMode(process.env.RAZORPAY_KEY_ID);
console.log(`Razorpay mode: ${RAZORPAY_MODE.toUpperCase()}`); // only the mode, never the key
if (RAZORPAY_MODE === "unknown") console.warn("RAZORPAY_KEY_ID does not start with rzp_test_ or rzp_live_. Check the key.");
if (process.env.NODE_ENV === "production" && RAZORPAY_MODE === "test") console.warn("NODE_ENV is production but Razorpay is in TEST mode.");
if (!process.env.RAZORPAY_WEBHOOK_SECRET) console.warn("RAZORPAY_WEBHOOK_SECRET is not set, so the webhook is switched off. A payment whose browser never reached /payment/verify will not be recorded, and refunds are only picked up when the admin revenue page is opened.");

// MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Database connected");
    await fillMissingDevices();
    await ensureStatsDocument();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
};
connectDB();

const gallerySchema = new mongoose.Schema(
  {
    imageURL:  String, // what the site shows. For images this is the watermarked preview.
    category:  String,
    mediaType: { type: String, enum: ["image", "video"], default: "image" },
    width:     Number,
    height:    Number,
    date_created: { type: Date, default: Date.now },

    // Mobile or Desktop. Artworks from before this existed get it filled in when the server starts.
    device: { type: String, enum: ["Mobile", "Desktop"] },

    // Always "r2". Everything is stored in Cloudflare R2.
    storage: String,

    // An optional name and optional search words. Older artworks have none, they read as "" and [].
    title:    { type: String, default: "" },
    keywords: { type: [String], default: [] },

    // How many times the artwork was opened in the preview (once per visitor per 10 minutes) and how many
    // downloads were authorised (same rule as the download records). They are only ever changed with an
    // atomic $inc in the routes below, never from a value sent by the browser.
    views:     { type: Number, default: 0 },
    downloads: { type: Number, default: 0 },

    // Where the files are in R2. They are internal and never sent to the browser. The real, full size
    // original of an image is in the private bucket. select:false keeps these out of every query
    // unless a route asks for them on purpose.
    originalKey:    { type: String, select: false },
    previewKey:     { type: String, select: false },
    videoKey:       { type: String, select: false },
    // Premium images only: the full size WATERMARKED file (public bucket) that visitors get without paying
    watermarkedKey: { type: String, select: false },
    // Is the website preview watermarked? Premium artworks: yes. Free artworks: no. Artworks made before
    // this field existed have no value, and all their previews are watermarked (see scripts/rebuild-previews.js).
    previewWatermarked: { type: Boolean, select: false },
    originalProtected: { type: Boolean, default: false },

    // Set by the bulk upload: a random id made by the browser for each file. If the same file is sent again
    // (a retry, or a reply that got lost) the existing artwork is returned and no second one is made.
    // The unique index is sparse, so every artwork without a token (all older ones) is unaffected.
    uploadToken: { type: String, select: false },

    // A custom Premium price, set by the admin for this artwork only. Missing/null = "use the default price", which follows
    // the global price list (Admin > Pricing). When set it holds the artwork's OWN final prices: the INR base and the
    // price of each region, so a change of the global list never touches it. It is never sent to visitors (see toVisitor),
    // visitors only get the one price that applies to them.
    customPrice: {
      type: new mongoose.Schema({ inr: Number, regions: { type: mongoose.Schema.Types.Mixed, default: {} } }, { _id: false }),
      default: undefined,
    },
  },
  { versionKey: false }
);
// Keeps the gallery pages and the filters fast and the order of the pages stable
gallerySchema.index({ device: 1, category: 1, date_created: -1, _id: -1 });
gallerySchema.index({ uploadToken: 1 }, { unique: true, sparse: true });

// Mobile or Desktop, and the subcategories under them. "All" is only a filter, not a real category.
// "Epic" is an older category. It is not offered any more, but artworks that already have it keep it,
// they show under All and can be moved to another category by the admin.
const DEVICES    = ["Mobile", "Desktop"];
const CATEGORIES = ["Top", "Premium", "Live Wallpapers"];

// Prices live here on the server so a user can never choose their own price. Prices are in rupees and
// 0 means free. Only Premium costs money. Change the price with PREMIUM_PRICE_RUPEES in the environment (for
// example 100), no code change is needed. If it is not set the price is Rs 1 (the first live payment test), see
// parsePrice in payments.js. Viewing an artwork is always free, the price is only asked for when the original is downloaded.
const PRICE_MAP = { Epic: 0, Top: 0, Premium: parsePrice(process.env.PREMIUM_PRICE_RUPEES), "Live Wallpapers": 0 };
const getPriceRupees = (category) => PRICE_MAP[category] ?? 0;

// Regional prices (see pricing.js and pricingStore.js). The price list is stored in MongoDB and managed in Admin > Pricing.
// PREMIUM_PRICE_RUPEES, PRICE_USD, PRICE_GBP, PRICE_EUR and PRICE_OTHER are only the FIRST list: when nothing is stored
// yet it is made from them. A region without a price is not offered and its visitors get the India price.
// Categories that are free are free everywhere. Only Premium is for sale.
const PAID_CATEGORIES = Object.fromEntries(Object.keys(PRICE_MAP).map((c) => [c, PRICE_MAP[c] > 0]));
const pricingModel = mongoose.model("PricingConfig", new mongoose.Schema({
  _id: String, inr: Number, regions: mongoose.Schema.Types.Mixed, version: Number, updatedAt: Date, source: String, history: { type: [mongoose.Schema.Types.Mixed], default: [] },
}, { versionKey: false }), "pricingconfig");
export const pricingStore = createPricingStore({ model: pricingModel, env: process.env, indiaPrice: () => (PRICE_MAP.Premium > 0 ? PRICE_MAP.Premium : 1) });

// The country of one request: detected by the server (geo.js). The browser's own choice (X-Pricing-Region) is only
// a hint and is only used when no country could be found, see decideRegion in pricing.js.
const hintsOfRequest = (req) => ({ country: detectCountry(req), manualRegion: req.headers["x-pricing-region"] });
// The region of one request in the GLOBAL list
const regionOfRequest = async (req) => {
  const book = await pricingStore.get();
  const hints = hintsOfRequest(req);
  return { book, ...decideRegion(regionsFromBook(book), hints), hints };
};
// What this visitor pays for this artwork ({ amount, minor, currency, symbol, locale, region }) or null if it is free.
// The ONE place that decides an artwork's price: the gallery, the single artwork page and the order route all use it.
const priceOfArtwork = (book, artwork, hints) => artworkPrice(book, artwork.customPrice, hints, PAID_CATEGORIES[artwork.category]);
// Live Wallpapers are always free. (A video that should be sold is uploaded as Premium.)
console.log(`Premium price: Rs ${PRICE_MAP.Premium}${process.env.PREMIUM_PRICE_RUPEES === undefined || process.env.PREMIUM_PRICE_RUPEES === "" ? " (PREMIUM_PRICE_RUPEES is not set, using the default)" : ""}`);
if (PRICE_MAP["Live Wallpapers"] > 0) console.warn("Live Wallpapers has a price, but free videos cannot be sold. Upload the video as Premium.");

const downloadSchema = new mongoose.Schema(
  {
    artworkId: String,
    paymentId: { type: String, default: null }, // only set for paid downloads
    date_time: { type: Date, default: Date.now },

    // The same visitor is counted once per artwork per day (India time) for free downloads.
    // dedupeKey is "artworkId:visitorKey:day" for free downloads and "payment:<id>" for paid ones.
    // It is unique and sparse, so the older records, which do not have it, are not affected.
    day:       String,
    dedupeKey: { type: String, unique: true, sparse: true },
  },
  { versionKey: false }
);

const statsSchema = new mongoose.Schema(
  { instagramFollowers: Number, totalViews: { type: Number, default: 0 } },
  { versionKey: false }
);

// One document per Razorpay order. Money is stored in paise (100 paise = 1 rupee).
// Status meanings:
//   created            order made but not paid yet (not counted in revenue)
//   paid               signature verified and payment captured
//   partially_refunded paid, but refundedAmount is less than amount
//   refunded           fully refunded
//   failed             payment failed (not counted in revenue)
const paymentSchema = new mongoose.Schema(
  {
    razorpayOrderId:   { type: String, required: true, unique: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    artworkId:         { type: String, required: true, index: true },
    amount:            { type: Number, required: true },
    refundedAmount:    { type: Number, default: 0 },
    currency:          { type: String, default: "INR" },
    // Which price region and detected country the order was made for. Older payments have neither (they were INR).
    region:            String,
    country:           String,
    status: {
      type: String,
      enum: ["created", "paid", "partially_refunded", "refunded", "failed"],
      default: "created",
      index: true,
    },
    downloadCounted: { type: Boolean, default: false }, // one paid download is counted per payment
    verifiedAt:      Date,
    createdAt:       { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// One row per artwork per visitor: when that visitor's last counted view was. The key is a hash (see
// visitors.js), never the IP. Rows older than a day are removed (see the view route), they only matter for 10 minutes.
const artworkViewSchema = new mongoose.Schema(
  { key: { type: String, required: true, unique: true }, viewedAt: { type: Date, default: Date.now } },
  { versionKey: false }
);

const Gallery  = mongoose.model("Gallery",  gallerySchema,  "gallery");
const ArtworkView = mongoose.model("ArtworkView", artworkViewSchema, "artworkviews");
const Download = mongoose.model("Download", downloadSchema, "download");
const Stats    = mongoose.model("Stats",    statsSchema,    "stats");
const Payment  = mongoose.model("Payment",  paymentSchema,  "payments");

// Refunded payments stay in the revenue query because we subtract refundedAmount from the total.
const REVENUE_STATUSES = ["paid", "partially_refunded", "refunded"];
const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// Adds 1 to a counter of an artwork (views or downloads) in ONE atomic database step and returns the new
// number. $inc cannot lose a count when many requests arrive together, and it creates the field for
// older artworks that do not have it yet. Counters are only ever changed here, never from a number sent by
// the browser. The driver's own call is used so the hidden storage fields are not part of this update.
const incrementCounter = async (id, field) => {
  const updated = await Gallery.collection.findOneAndUpdate({ _id: new mongoose.Types.ObjectId(id) }, { $inc: { [field]: 1 } }, { returnDocument: "after" });
  return updated?.[field];
};

// The storage keys are internal, so they are removed before an artwork is sent to the browser.
const INTERNAL_FIELDS = ["originalKey", "previewKey", "videoKey", "watermarkedKey", "previewWatermarked", "uploadToken"];
const toPublic = (doc) => {
  const obj = doc.toObject();
  INTERNAL_FIELDS.forEach((field) => delete obj[field]);
  return obj;
};

// What a VISITOR gets: the artwork without internal fields and without the artwork's price list (which holds the prices of
// every region), plus the ONE price that applies to this visitor (or null if it is free). Only the visitor's own region is
// ever worked out, so the prices of other regions are never sent.
const toVisitor = (doc, book, hints) => {
  const obj = toPublic(doc);
  const price = priceOfArtwork(book, doc, hints);
  delete obj.customPrice;
  obj.customPriced = !!doc.customPrice?.inr;
  obj.ref = artworkRef(doc);
  obj.price = price && { amount: price.amount, minor: price.minor, currency: price.currency, symbol: price.symbol, locale: price.locale };
  return obj;
};
const toVisitors = async (req, docs) => {
  const book = await pricingStore.get();
  const hints = hintsOfRequest(req);
  return docs.map((doc) => toVisitor(doc, book, hints));
};

// A video is a Live Wallpaper (free) or Premium (watermarked until bought). Images can never be Live Wallpapers.
// Returns an error text or null.
const mediaCategoryError = (isVideo, category) => {
  if (isVideo && category !== "Live Wallpapers" && category !== "Premium") return "Videos must be Live Wallpapers or Premium";
  if (!isVideo && category === "Live Wallpapers") return "Only videos can be Live Wallpapers";
  return null;
};

// Premium images get the ARTVERSE watermark on their preview and their free download. Free ones never do.
// Which download a visitor may have is decided by this (Premium or not) and a verified payment, never by the price.
// The price only sets the amount of the Razorpay order.
const isPremiumCategory = (category) => category === "Premium";

// Artworks from before Mobile and Desktop existed have no device. They get one from their shape: taller
// than wide is Mobile, anything else is Desktop. It only fills in what is missing, so it is safe to
// run at every start, and the admin can change it later.
export const fillMissingDevices = async () => {
  try {
    const missing = await Gallery.collection.find({ device: { $exists: false } }, { projection: { width: 1, height: 1 } }).toArray();
    if (!missing.length) return;
    await Gallery.collection.bulkWrite(missing.map((doc) => ({
      updateOne: { filter: { _id: doc._id }, update: { $set: { device: doc.height > doc.width ? "Mobile" : "Desktop" } } },
    })));
    console.log(`Set Mobile or Desktop on ${missing.length} older artwork(s)`);
  } catch (err) {
    console.error("Could not fill in Mobile or Desktop for older artworks:", err.message);
  }
};

// There is one stats record, it holds the follower count and the number of website views. It is created
// here at start, so visitors arriving at the same moment on a brand new database can never each create
// their own copy.
export const ensureStatsDocument = async () => {
  try {
    if (!(await Stats.exists({}))) await Stats.create({ instagramFollowers: 0, totalViews: 0 });
  } catch (err) {
    console.error("Could not create the stats record:", err.message);
  }
};

// Express
const app = express();

// Behind a hosting proxy or load balancer every request seems to come from the proxy's IP.
// Set TRUST_PROXY to the number of proxies in front of the server (usually 1) so req.ip is the
// visitor's real address. The login lockout and the download counting both rely on it.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
else if (process.env.NODE_ENV === "production")
  console.warn("TRUST_PROXY is not set. If this server is behind a proxy, all visitors will look the same.");
// The raw body is saved because the Razorpay webhook signature is checked against the exact bytes.
app.use(express.json({ verify: (req, res, buf) => { req.rawBody = buf; } }));
// Set CLIENT_ORIGIN to the real website URL when deploying.
// CLIENT_ORIGIN may hold one address or several separated by commas. The two custom domain addresses are always allowed too.
const allowedOrigins = [...new Set([
  ...(process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean),
  "https://artversestore.in", "https://www.artversestore.in",
])];
app.use(cors({ origin: allowedOrigins }));

// Admin auth
// Login details come from .env (ADMIN_USERNAME and ADMIN_PASSWORD_HASH).
// Make the hash with: node scripts/hash-password.js "your-password"

// timingSafeEqual stops attackers from guessing a value by measuring how long the check takes.
// It throws if the lengths are different, so the length is compared first.
const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

// Simple brute force guard: 5 failed logins per 15 minutes for each IP.
// It lives in memory, so it resets when the server restarts.
const loginFails = new Map();
const LOGIN_WINDOW = 15 * 60 * 1000;
const isLockedOut = (ip) => {
  const rec = loginFails.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.first > LOGIN_WINDOW) { loginFails.delete(ip); return false; }
  return rec.count >= 5;
};
const recordFail = (ip) => {
  const rec = loginFails.get(ip);
  if (!rec || Date.now() - rec.first > LOGIN_WINDOW) loginFails.set(ip, { count: 1, first: Date.now() });
  else rec.count += 1;
};

app.post("/artverse/admin/login", async (req, res) => {
  const { username, password } = req.body || {};
  const ip = req.ip;

  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH || !process.env.JWT_SECRET)
    return res.status(500).json({ error: "Admin login is not configured on the server" });
  if (isLockedOut(ip))
    return res.status(429).json({ error: "Too many failed attempts. Try again in 15 minutes." });
  if (typeof username !== "string" || typeof password !== "string")
    return res.status(400).json({ error: "Username and password are required" });

  // Both checks always run, so the response time does not show which one was wrong.
  const userOk = safeEqual(username, process.env.ADMIN_USERNAME);
  const passOk = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
  if (!userOk || !passOk) {
    recordFail(ip);
    return res.status(401).json({ error: "Invalid credentials" });
  }

  loginFails.delete(ip);
  const token = jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "8h" });
  res.json({ token });
});

const requireAdmin = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token  = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== "admin") throw new Error("not admin");
    next();
  } catch {
    res.status(401).json({ error: "Session expired. Please log in again." });
  }
};

app.get("/artverse/admin/me", requireAdmin, (req, res) => res.json({ ok: true }));

// Gallery routes
// Both can be narrowed to one device with ?device=Mobile or ?device=Desktop
const galleryFilter = (req) => {
  const filter = {};
  const { category } = req.params;
  if (category && category !== "All") filter.category = category;
  if (req.query.device) {
    if (!DEVICES.includes(req.query.device)) return null;
    filter.device = req.query.device;
  }
  return filter;
};

app.get("/artverse/gallery", async (req, res) => {
  const filter = galleryFilter(req);
  if (!filter) return res.status(400).json({ error: "Invalid device" });
  try {
    const gallery = await Gallery.find(filter).sort({ date_created: -1 });
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region").json(await toVisitors(req, gallery));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/artverse/gallery/:category", async (req, res) => {
  const filter = galleryFilter(req);
  if (!filter) return res.status(400).json({ error: "Invalid device" });
  try {
    const gallery = await Gallery.find(filter).sort({ date_created: -1 });
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region").json(await toVisitors(req, gallery));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/artverse/latest", async (req, res) => {
  try {
    const gallery = await Gallery.find().sort({ date_created: -1 }).limit(6);
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region").json(await toVisitors(req, gallery));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// The gallery page the website shows: filters, search and paging all happen here, so the browser only
// ever receives one page. Query: device, category (a subcategory, or All), q (search text), page, limit,
// sort (views, latest, oldest or downloads; without it the newest come first, as before).
// Answers { items, total, page, limit, totalPages }. The older routes above still answer with a plain list.
const PAGE_SIZE_DEFAULT = 12, PAGE_SIZE_MAX = 60;
const positiveInt = (value, fallback, max = Infinity) => {
  if (value === undefined) return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

app.get("/artverse/artworks", async (req, res) => {
  const { device, category, q } = req.query;
  const filter = {};
  if (device !== undefined) {
    if (typeof device !== "string" || !DEVICES.includes(device)) return res.status(400).json({ error: "Invalid device" });
    filter.device = device;
  }
  if (category !== undefined && category !== "All") {
    if (typeof category !== "string" || ![...CATEGORIES, "Epic"].includes(category)) return res.status(400).json({ error: "Invalid category" });
    filter.category = category;
  }
  if (q !== undefined && (typeof q !== "string" || q.length > MAX_SEARCH_LENGTH * 4)) return res.status(400).json({ error: "Invalid search" });
  const page = positiveInt(req.query.page, 1), limit = positiveInt(req.query.limit, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX);
  if (page === null || limit === null) return res.status(400).json({ error: "Invalid page or limit" });
  const sort = gallerySortFor(req.query.sort);
  if (!sort) return res.status(400).json({ error: "Invalid sort. Use views, latest, oldest or downloads" });

  const search = buildSearchFilter(q);
  const query = search ? { $and: [filter, search] } : filter;
  try {
    const total = await Gallery.countDocuments(query);
    // The sort is applied to the whole collection before the page is cut. Every order ends with _id as the tie
    // breaker, so artworks that are equal never switch pages between requests (see gallerySort.js)
    const items = await Gallery.find(query).sort(sort).skip((page - 1) * limit).limit(limit);
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region");
    res.json({ items: await toVisitors(req, items), total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Artwork views. The website calls this when a visitor opens an artwork in the big preview (never for
// thumbnails or page loads). A visitor is a random anonymous id made by the browser (X-Visitor-Id, saved
// only as a hash), or IP and browser if there is none (see viewerKeyFor). The same visitor adds at most
// 1 view per artwork per 10 minutes, so on a shared computer the next person is counted after that. How it
// stays exact:
//   1. a row older than 10 minutes is renewed with one atomic update, only one request can win it
//   2. otherwise a new row is created, and the unique key lets only one request create it
// Only the winner adds 1 to the artwork with $inc, so retries, double clicks and requests at the same
// moment count once. Robots and a logged in admin are not counted. One IP can add only a limited number of
// views to one artwork per 10 minutes, so invented ids cannot inflate the number.
const VIEW_WINDOW_MS = 10 * 60 * 1000;
const VIEW_KEEP_MS = 24 * 60 * 60 * 1000; // rows only matter for 10 minutes, a day is plenty
// Old rows are deleted at most once an hour, by whichever request comes first
let lastViewCleanup = 0;
const cleanOldViews = () => {
  if (Date.now() - lastViewCleanup < 60 * 60 * 1000) return;
  lastViewCleanup = Date.now();
  ArtworkView.deleteMany({ viewedAt: { $lt: new Date(Date.now() - VIEW_KEEP_MS) } }).catch((err) => console.error("View cleanup failed:", err.message));
};
const isAdminRequest = (req) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return false;
  try { return jwt.verify(header.slice(7), process.env.JWT_SECRET).role === "admin"; } catch { return false; }
};

app.post("/artverse/gallery/:id/view", async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: "Invalid artwork id" });
  if (tooManyArtworkViewRequests(req.ip)) return res.status(429).json({ error: "Too many requests" });
  try {
    const artwork = await Gallery.findById(id).select("views");
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });
    if (looksLikeBot(req.headers["user-agent"]) || isAdminRequest(req)) return res.json({ counted: false, views: artwork.views });

    cleanOldViews();
    const key = `${id}:${viewerKeyFor(req)}`;
    const now = new Date();
    let counted = !!(await ArtworkView.findOneAndUpdate({ key, viewedAt: { $lte: new Date(now.getTime() - VIEW_WINDOW_MS) } }, { $set: { viewedAt: now } }));
    if (!counted) {
      try { await ArtworkView.create({ key, viewedAt: now }); counted = true; }
      catch (err) { if (err.code !== 11000) throw err; } // seen within the last 10 minutes, or another request just created it
    }
    if (!counted) return res.json({ counted: false, views: artwork.views });
    if (tooManyViewsAdded(req.ip, id)) return res.json({ counted: false, views: artwork.views });
    res.json({ counted: true, views: await incrementCounter(id, "views") });
  } catch (err) {
    console.error("Could not count an artwork view:", err.message);
    res.status(500).json({ error: "Could not count the view" });
  }
});

// Upload

// At most this many pictures or videos are processed at the same moment (Sharp and ffmpeg need a lot of memory,
// a 36 megapixel Premium picture about 650 MB). More wait in line, so a bulk upload cannot run a small server out
// of memory. Raise UPLOAD_CONCURRENCY on a bigger server.
const uploadSlots = createLimiter(Math.max(1, Number(process.env.UPLOAD_CONCURRENCY) || 2));
const UPLOAD_TOKEN_FORMAT = /^[0-9a-fA-F-]{36}$/;

// Bulk upload: which of these tokens already have an artwork? The review screen asks before it retries failed files,
// so a file that was saved although its answer was lost is not sent again. Answers { uploaded: { token: artwork } }.
app.post("/artverse/admin/upload/check", requireAdmin, async (req, res) => {
  const { tokens } = req.body || {};
  if (!Array.isArray(tokens) || tokens.length > 500 || !tokens.every((t) => typeof t === "string" && UPLOAD_TOKEN_FORMAT.test(t)))
    return res.status(400).json({ error: "tokens must be a list of at most 500 upload tokens" });
  try {
    const found = await Gallery.find({ uploadToken: { $in: tokens } }).select("+uploadToken");
    res.json({ uploaded: Object.fromEntries(found.map((doc) => [doc.uploadToken, toPublic(doc)])) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// AI keyword suggestions
const keywordService = createKeywordService();
console.log(`AI keyword suggestions: ${keywordService.status().available ? `on (${keywordService.status().provider}, ${keywordService.status().model})` : `off (${keywordService.status().reason})`}`);

// Tells the review screen whether AI is on, so it never calls it when it is off
app.get("/artverse/admin/keywords/status", requireAdmin, (req, res) => res.json(keywordService.status()));

// Suggests keywords for ONE picture. Multipart: image (a small copy), width and height (of the real file),
// regenerate ("true" to skip the saved answer), avoid (JSON list of rejected keywords). Nothing is saved.
app.post("/artverse/admin/keywords/suggest", requireAdmin, receiveSuggestImage, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No picture provided" });
  try {
    const image = await normalizeForAi(req.file.buffer);
    let avoid = [];
    try { const parsed = JSON.parse(req.body.avoid || "[]"); if (Array.isArray(parsed)) avoid = parsed.filter((w) => typeof w === "string").slice(0, 40); } catch { /* ignore a broken list */ }
    const result = await keywordService.suggest({
      image, facts: imageFacts({ width: req.body.width, height: req.body.height }),
      regenerate: req.body.regenerate === "true", avoid,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof AiError) {
      if (err.retryAfterSeconds) res.set("Retry-After", String(err.retryAfterSeconds));
      return res.status(err.status).json({ error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds });
    }
    console.error("Keyword suggestion failed:", err.message);
    res.status(422).json({ error: err.message || "Could not analyse this picture" });
  }
});

// The file is received by receiveUpload (uploads.js): images and videos up to 100 MB each.
// It is saved as a temporary file and streamed to R2, and the temporary file is always deleted at
// the end, whether the upload worked or not.
app.post("/artverse/upload", requireAdmin, receiveUpload, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file provided" });

    const isVideo  = req.file.mimetype === "video/mp4";
    const { device } = req.body;
    // A video is a free Live Wallpaper unless the admin picks Premium for it.
    const category = isVideo ? (req.body.category === "Premium" ? "Premium" : "Live Wallpapers") : req.body.category;

    if (!DEVICES.includes(device)) return res.status(400).json({ error: "Choose Mobile or Desktop" });
    if (!category) return res.status(400).json({ error: "Category is required" });
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: "Invalid category" });
    const ruleError = mediaCategoryError(isVideo, category);
    if (ruleError) return res.status(400).json({ error: ruleError });

    // The title and the keywords are optional. They are checked here, before any file goes to R2.
    let title, keywords;
    try {
      title = normalizeTitle(req.body.title);
      keywords = normalizeKeywords(req.body.keywords);
    } catch (err) {
      if (err instanceof InputError) return res.status(400).json({ error: err.message });
      throw err;
    }

    // Optional custom Premium price (Ver 6): priceMode "custom" with customInr and customRegions (JSON text). It is
    // checked here, before any file goes to R2. The prices come from pricing.js, never from the amount the browser shows.
    let customPrice = null;
    if (req.body.priceMode === "custom") {
      if (!PAID_CATEGORIES[category]) return res.status(400).json({ error: "Only Premium artworks have a price. Free artworks stay free." });
      let regionsInput = {};
      try { regionsInput = req.body.customRegions ? JSON.parse(req.body.customRegions) : {}; } catch { return res.status(400).json({ error: "customRegions is not valid" }); }
      const { book } = await pricingStore.getFull();
      const built = buildArtworkPrice(book, { mode: "custom", inr: req.body.customInr, regions: regionsInput });
      if (built.errors) return res.status(400).json({ error: built.errors.join(" ") });
      customPrice = built.custom;
    } else if (req.body.priceMode !== undefined && req.body.priceMode !== "default" && req.body.priceMode !== "") {
      return res.status(400).json({ error: 'priceMode must be "default" or "custom"' });
    }

    // Bulk upload: a file that was already saved under this token is answered with the saved artwork, so a
    // retry can never make a second one. Nothing is sent to R2 in that case.
    const uploadToken = typeof req.body.uploadToken === "string" && req.body.uploadToken !== "" ? req.body.uploadToken : undefined;
    if (req.body.uploadToken !== undefined && req.body.uploadToken !== "" && (!uploadToken || !UPLOAD_TOKEN_FORMAT.test(uploadToken)))
      return res.status(400).json({ error: "Invalid upload token" });
    if (uploadToken) {
      const existing = await Gallery.findOne({ uploadToken });
      if (existing) return res.json({ ...toPublic(existing), duplicate: true });
    }
    // Another request with the same token may save it first. Then the files made here are removed again
    // and that artwork is returned.
    const answerDuplicate = async (err) => {
      if (err?.code !== 11000 || !uploadToken) return false;
      const existing = await Gallery.findOne({ uploadToken });
      if (!existing) return false;
      res.json({ ...toPublic(existing), duplicate: true });
      return true;
    };

    // Free videos stay public and unchanged. A Premium video has a private original and a public watermarked
    // copy (see media.uploadPremiumVideo). The browser measures the video and sends its size, which only
    // decides the shape of its card in the gallery.
    if (isVideo) {
      const premium = isPremiumCategory(category);
      const video = await uploadSlots.run(() => (premium ? media.uploadPremiumVideo(req.file.path) : media.uploadVideo(req.file.path)));
      try {
        const size = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 20000 ? Number(value) : undefined);
        const saved = await Gallery.create({
          imageURL: video.url, category, device, mediaType: "video", storage: "r2", videoKey: video.videoKey, title, keywords, ...(uploadToken ? { uploadToken } : {}), ...(customPrice ? { customPrice } : {}),
          width: size(req.body.width), height: size(req.body.height),
          ...(premium ? { originalKey: video.originalKey, previewWatermarked: true, originalProtected: true } : {}),
        });
        return res.json(toPublic(saved));
      } catch (err) {
        const failed = await media.destroyAssets(video.assets);
        if (failed.length) console.error("Cleanup after failed upload did not finish:", failed);
        if (await answerDuplicate(err)) return;
        throw err;
      }
    }

    // Images: the untouched original goes to the private bucket. The public bucket gets the preview, which
    // is watermarked for Premium and clean for free artworks, and for Premium also a full size watermarked download.
    const image = await uploadSlots.run(() => media.uploadImage(req.file.path, { premium: isPremiumCategory(category) }));
    try {
      const saved = await Gallery.create({
        imageURL: image.previewUrl, category, device, mediaType: "image", storage: "r2", title, keywords, ...(uploadToken ? { uploadToken } : {}), ...(customPrice ? { customPrice } : {}),
        // The preview has the same shape as the original, so the original's size is fine for the layout
        width: image.width, height: image.height,
        originalKey: image.originalKey, previewKey: image.previewKey, watermarkedKey: image.watermarkedKey,
        previewWatermarked: image.previewWatermarked, originalProtected: true,
      });
      res.json(toPublic(saved));
    } catch (err) {
      // The files are already in R2, so remove them or they would be left behind with no artwork
      const failed = await media.destroyAssets(image.assets);
      if (failed.length) console.error("Cleanup after failed upload did not finish:", failed);
      if (await answerDuplicate(err)) return;
      throw err;
    }
  } catch (err) {
    const { status, message } = describeUploadError(err);
    res.status(status).json({ error: message });
  } finally {
    if (req.file) fs.promises.unlink(req.file.path).catch(() => {});
  }
});

// Download links
//
// This is the only way to get a download. The route works out what the visitor is allowed to have, counts
// the download and answers with a link that stops working after a few minutes.
//
//   Free artwork:     anyone gets a link to the clean original (private bucket; a free video is public).
//   Premium artwork:  - with a verified payment for THIS artwork (checked here every time, the browser's word
//                       is never enough): a link to the clean original. The payment can ask for a fresh link
//                       as often as needed for 30 days without paying again, but it counts only once.
//                     - without a payment: a link to the full size WATERMARKED file (public bucket). The
//                       original is never reachable this way.
//   Videos:           the same rules. A Premium video's public file is the watermarked one, its original is private.
//
// Counting: the artwork's own `downloads` counter goes up by one (atomic $inc) for EVERY request that is
// authorised and got a link. Refused or failed requests (402, 403, 404, 429, 500) never count. It is a
// request for a file, not proof that the file was saved. The downloads collection is separate: it keeps
// the site-wide "unique downloads" total (once per visitor per artwork per day, once per payment).

const REDOWNLOAD_DAYS = 30;

// Adds 1 to the artwork's download counter in one atomic step. A failure here is logged and never makes
// the visitor's download fail. Returns the new number.
const countArtworkDownload = async (id) => {
  try {
    return await incrementCounter(id, "downloads");
  } catch (err) {
    console.error("Could not add to the artwork download count:", err.message);
  }
};

// One record per visitor per artwork per day. Returns true if this download is new.
const recordVisitorDownload = async (req, id) => {
  const day = istDay();
  try {
    await Download.create({ artworkId: id, day, dedupeKey: `${id}:${visitorKeyFor(req)}:${day}` });
    return true;
  } catch (err) {
    if (err.code !== 11000) throw err; // 11000 = same visitor, same artwork, same day
    return false;
  }
};

// Premium artworks from before watermarked downloads existed have no watermarked file yet. It is made the
// first time it is asked for, from the private original. Requests at the same moment share one job, and
// if two servers race, only one file is kept.
const watermarkJobs = new Map();
const ensureWatermarkedKey = (artwork) => {
  if (artwork.watermarkedKey) return Promise.resolve(artwork.watermarkedKey);
  const id = String(artwork._id);
  if (!watermarkJobs.has(id)) {
    const job = (async () => {
      const built = await media.buildWatermarkedDownload(artwork);
      const saved = await Gallery.updateOne({ _id: artwork._id, watermarkedKey: { $exists: false } }, { $set: { watermarkedKey: built.watermarkedKey } });
      if (saved.modifiedCount) return built.watermarkedKey;
      await media.destroyAssets(built.assets); // somebody else saved theirs first
      return (await Gallery.findById(id).select("+watermarkedKey"))?.watermarkedKey;
    })().finally(() => watermarkJobs.delete(id));
    watermarkJobs.set(id, job);
  }
  return watermarkJobs.get(id);
};

app.post("/artverse/download/:id", async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: "Invalid artwork id" });
  if (tooManyLinkRequests(req.ip))
    return res.status(429).json({ error: "Too many download requests. Please wait a few minutes." });

  try {
    const artwork = await Gallery.findById(id).select("+originalKey +watermarkedKey +videoKey");
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });

    // What the visitor may have depends on the KIND of artwork (Premium or not) and on a verified payment
    // for this artwork. The price is not part of this decision, so a Premium artwork can never be handed
    // out clean because its price is 0 or was changed.
    const premium = isPremiumCategory(artwork.category);

    // Every authorised request that got a link is counted on the artwork (see countAuthorizedDownload). The
    // link is signed here without asking R2 anything, so it cannot fail after the count.
    if (!premium) {
      const link = await media.downloadLink(artwork);
      const counted = await recordVisitorDownload(req, id);
      const downloads = await countArtworkDownload(id);
      return res.json({ ...link, counted, watermarked: false, downloads });
    }

    const { razorpay_payment_id } = req.body || {};

    // No payment sent: the visitor gets the watermarked copy, never the original
    if (razorpay_payment_id === undefined || razorpay_payment_id === null || razorpay_payment_id === "") {
      if (artwork.mediaType !== "video") artwork.watermarkedKey = await ensureWatermarkedKey(artwork);
      const link = await media.downloadLink(artwork, { watermarked: true });
      const counted = await recordVisitorDownload(req, id);
      const downloads = await countArtworkDownload(id);
      return res.json({ ...link, counted, watermarked: true, downloads });
    }
    if (typeof razorpay_payment_id !== "string")
      return res.status(402).json({ error: "Payment required for this artwork" });

    // The payment is looked up in our own database on every request. It must belong to this
    // artwork and must not be refunded.
    const payment = await Payment.findOne({
      razorpayPaymentId: razorpay_payment_id,
      artworkId: id,
      status: { $in: ["paid", "partially_refunded"] },
    });
    if (!payment) return res.status(402).json({ error: "No verified payment found for this download" });

    const paidAt = payment.verifiedAt || payment.createdAt;
    if (Date.now() - paidAt.getTime() > REDOWNLOAD_DAYS * 24 * 60 * 60 * 1000)
      return res.status(403).json({ error: `Downloads are available for ${REDOWNLOAD_DAYS} days after payment` });

    const link = await media.downloadLink(artwork);

    // The site-wide download record (the "Downloads" total in the admin dashboard) still counts a payment
    // once. The artwork's own counter counts every authorised request.
    let counted = false;
    if (!payment.downloadCounted) {
      try {
        await Download.create({ artworkId: id, paymentId: razorpay_payment_id, dedupeKey: `payment:${razorpay_payment_id}` });
        counted = true;
        await Payment.updateOne({ _id: payment._id }, { downloadCounted: true });
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
    const downloads = await countArtworkDownload(id);
    res.json({ ...link, counted, watermarked: false, downloads });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// The frontend uses this only to show the price. The real amount is always set again in the order route.
app.get("/artverse/pricing", async (req, res) => {
  try { res.json({ ...PRICE_MAP, Premium: (await pricingStore.get()).inr }); } catch (err) { res.status(500).json({ error: err.message }); }
});

// The price THIS visitor pays, by region. The country comes from the visitor's IP on the server. If it cannot be
// found, the browser may send the region it chose (X-Pricing-Region), which is only used then. Answers
//   { region, detected, country, prices: { Premium: { amount, minor, currency } | null, ... }, selectable }
// `selectable` (the regions a visitor may choose from, NAMES ONLY, never a price) is only sent when nothing could be
// detected. `needsChoice` tells the website to ask the visitor for a country before it shows the gallery: nothing could
// be detected and the browser has not sent a valid choice yet. It is for showing the price. The order route works the
// price out again, nothing here is trusted later.
app.get("/artverse/pricing/region", async (req, res) => {
  try {
    const { book, region, detected, country } = await regionOfRequest(req);
    const manual = typeof req.headers["x-pricing-region"] === "string" ? req.headers["x-pricing-region"].toUpperCase() : "";
    const chosen = !detected && regionsFromBook(book).some((r) => r.id === manual);
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region");
    res.json({
      region: publicRegion(region), detected, country, needsChoice: !detected && !chosen,
      // Only the visitor's own region. While a choice is still needed no price is sent at all.
      prices: detected || chosen
        ? Object.fromEntries(Object.keys(PRICE_MAP).map((category) => {
            const price = PAID_CATEGORIES[category] ? { amount: region.price, minor: region.minor, currency: region.currency } : null;
            return [category, price];
          }))
        : Object.fromEntries(Object.keys(PRICE_MAP).map((category) => [category, null])),
      selectable: detected ? [] : regionsFromBook(book).map(publicRegion),
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Stats
app.get("/artverse/stats", async (req, res) => {
  try {
    const totalPosts     = await Gallery.countDocuments();
    const totalDownloads = await Download.countDocuments();
    const statsDoc       = await Stats.findOne();
    res.json({ totalPosts, totalDownloads, instagramFollowers: statsDoc?.instagramFollowers || 0, totalViews: statsDoc?.totalViews || 0 });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Website views. The website calls this once every time a page is loaded or refreshed (see
// artverse/src/utils/trackView.js). It is a separate POST route on purpose: health checks, the admin
// pages and the other API calls never come here, so they are never counted. $inc is one atomic step in
// the database, so many visitors at once cannot lose a count. Nothing is retried, a failed call is
// simply not counted rather than risk counting twice.
app.post("/artverse/views", async (req, res) => {
  if (looksLikeBot(req.headers["user-agent"]) || tooManyViewRequests(req.ip)) return res.status(204).end();
  try {
    await Stats.updateOne({}, { $inc: { totalViews: 1 } }, { upsert: true });
    res.status(204).end();
  } catch (err) {
    console.error("Could not count a view:", err.message);
    res.status(204).end();
  }
});

app.patch("/artverse/stats/followers", requireAdmin, async (req, res) => {
  const { instagramFollowers } = req.body;
  if (typeof instagramFollowers !== "number" || instagramFollowers < 0)
    return res.status(400).json({ error: "instagramFollowers must be a positive number" });
  try {
    const updated = await Stats.findOneAndUpdate({}, { instagramFollowers }, { new: true, upsert: true });
    res.json(updated);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Razorpay: create order
//
// POST /artverse/payment/order
// Body: { artworkId }. No amount is accepted from the client, the server works out the price.
// Returns: { id, amount, currency, key }

app.post("/artverse/payment/order", async (req, res) => {
  const { artworkId } = req.body || {};
  if (!artworkId || !isValidId(artworkId))
    return res.status(400).json({ error: "A valid artworkId is required" });

  try {
    const artwork = await Gallery.findById(artworkId);
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });

    // The region, the amount and the currency are all worked out here. Nothing about them is read from the request,
    // except that the browser may say which price it was shown (expected). That is only used to refuse the order when
    // the price changed, never to set a price.
    if (!PAID_CATEGORIES[artwork.category])
      return res.status(400).json({ error: isPremiumCategory(artwork.category) ? "This artwork is not for sale right now" : "This artwork is free" });
    // The price is the artwork's own custom price list, or the global list when it has none (pricing.js, one place)
    const { book, hints } = await regionOfRequest(req);
    const price = priceOfArtwork(book, artwork, hints);
    if (!price) return res.status(400).json({ error: "This artwork is not for sale right now" });
    const region = { ...REGIONS.find((r) => r.id === price.region), currency: price.currency };
    const country = hints.country;
    const amount = price.minor; // paise, cents or pence
    const expected = req.body?.expected;
    if (expected && (expected.currency !== price.currency || expected.minor !== amount))
      return res.status(409).json({
        error: "The price changed. Please check the new price and try again.", code: "PRICE_CHANGED",
        region: publicRegion(region), price: { amount: price.amount, minor: price.minor, currency: price.currency },
      });

    const order = await razorpay.orders.create({
      amount,
      currency: price.currency,
      receipt:  `av_${String(artworkId).slice(-12)}_${Date.now()}`, // Razorpay allows 40 characters at most
      notes:    { artworkId: String(artworkId), region: region.id },
    });

    await Payment.create({
      razorpayOrderId: order.id,
      artworkId:       String(artworkId),
      amount:          order.amount,
      currency:        order.currency,
      region:          region.id,
      country:         country || undefined,
      status:          "created",
    });

    res.json({ id: order.id, amount: order.amount, currency: order.currency, key: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    console.error("Razorpay order creation error:", err);
    res.status(500).json({ error: err.message || "Payment order creation failed" });
  }
});

// Razorpay: verify payment
//
// Steps:
// 1. Check the signature (order id + payment id) using our secret key.
// 2. Ask Razorpay for the payment and confirm the order, the amount and that it is captured.
// 3. Mark our Payment record as paid. Calling this twice never counts the payment twice.

app.post("/artverse/payment/verify", async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
    return res.status(400).json({ error: "Missing payment verification fields" });

  if (!checkoutSignatureValid(process.env.RAZORPAY_KEY_SECRET, razorpay_order_id, razorpay_payment_id, razorpay_signature))
    return res.status(400).json({ error: "Invalid payment signature" });

  try {
    const record = await Payment.findOne({ razorpayOrderId: razorpay_order_id });
    if (!record) return res.status(404).json({ error: "Unknown order" });

    // Already verified (retry or double click), so just say success again.
    if (record.razorpayPaymentId === razorpay_payment_id && record.status !== "created" && record.status !== "failed")
      return res.json({ success: true, paymentId: razorpay_payment_id });

    let rp = await razorpay.payments.fetch(razorpay_payment_id);
    // The amount is compared with what we saved, so a cheaper payment can't unlock a dearer artwork.
    if (rp.order_id !== razorpay_order_id || !paymentMatchesRecord(rp, record))
      return res.status(400).json({ error: "Payment does not match the order" });

    if (rp.status === "authorized") {
      rp = await razorpay.payments.capture(razorpay_payment_id, record.amount, record.currency);
    }
    if (rp.status !== "captured")
      return res.status(400).json({ error: `Payment not completed (status: ${rp.status})` });

    const updated = await Payment.findOneAndUpdate(
      { razorpayOrderId: razorpay_order_id, status: { $in: ["created", "failed"] } },
      {
        razorpayPaymentId: razorpay_payment_id,
        status:            "paid",
        verifiedAt:        new Date(),
        refundedAmount:    rp.amount_refunded || 0,
      },
      { new: true }
    );
    // If another request saved it first the update finds nothing, but the payment is already recorded.
    if (!updated && !(await Payment.exists({ razorpayPaymentId: razorpay_payment_id })))
      return res.status(409).json({ error: "Could not record payment" });

    res.json({ success: true, paymentId: razorpay_payment_id });
  } catch (err) {
    console.error("Razorpay verify error:", err);
    res.status(500).json({ error: err.message || "Payment verification failed" });
  }
});

// Refund handling
// Works out the status and refunded amount from what Razorpay says.
const statusFromRazorpay = (rp, localAmount) => {
  const refunded = rp.amount_refunded || 0;
  if (refunded >= localAmount) return { status: "refunded", refundedAmount: localAmount };
  if (refunded > 0)            return { status: "partially_refunded", refundedAmount: refunded };
  return { status: "paid", refundedAmount: 0 };
};

// Saves the refund state only when something actually changed.
const applyRefundState = async (local, rp) => {
  const next = statusFromRazorpay(rp, local.amount);
  if (next.status !== local.status || next.refundedAmount !== local.refundedAmount)
    await Payment.updateOne({ _id: local._id }, next);
};

// Refreshes one payment from Razorpay (used by the webhook).
const syncPayment = async (paymentId) => {
  const local = await Payment.findOne({ razorpayPaymentId: paymentId });
  if (!local || !REVENUE_STATUSES.includes(local.status)) return;
  await applyRefundState(local, await razorpay.payments.fetch(paymentId));
};

// Checks refunds for all our open payments. It runs when the admin dashboard loads, so refunds
// show up even if the webhook is not set up. Throttled to once every 30 seconds to avoid
// hitting the Razorpay API on every refresh.
let lastRefundSync = 0;
const syncRefunds = async () => {
  if (Date.now() - lastRefundSync < 30_000) return;
  lastRefundSync = Date.now();

  const open = await Payment.find({ status: { $in: ["paid", "partially_refunded"] } });
  if (!open.length) return;
  const byPaymentId = new Map(open.map((p) => [p.razorpayPaymentId, p]));

  // One list call from the oldest open payment is cheaper than fetching every payment one by one.
  const from = Math.floor(Math.min(...open.map((p) => (p.verifiedAt || p.createdAt).getTime())) / 1000) - 60;

  for (let skip = 0; ; skip += 100) {
    const page  = await razorpay.payments.all({ from, count: 100, skip });
    const items = page.items || [];
    for (const rp of items) {
      const local = byPaymentId.get(rp.id);
      if (local) await applyRefundState(local, rp);
    }
    if (items.length < 100) break;
  }
};

// POST /artverse/payment/webhook
// Set this up in the Razorpay dashboard under Webhooks (Test Mode and Live Mode each have their own), with the
// events payment.captured, payment.failed, refund.created, refund.processed (and refund.failed, refund.speed_changed
// if you like). The webhook secret goes in RAZORPAY_WEBHOOK_SECRET.
//   payment.captured  records the payment as paid if the browser never reached /payment/verify, then checks refunds
//   payment.failed    marks a still unpaid order as failed (a later successful retry can still make it paid)
//   refund.*          refreshes the refund state from Razorpay
// Every event is safe to receive again: each step only moves an order forward, never twice.
app.post("/artverse/payment/webhook", async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: "Webhook not configured" });

  const signature = req.headers["x-razorpay-signature"];
  if (!webhookSignatureValid(secret, req.rawBody, signature))
    return res.status(400).json({ error: "Invalid webhook signature" });

  try {
    const { event, payload } = req.body;
    const paymentId = payload?.payment?.entity?.id || payload?.refund?.entity?.payment_id;
    if (paymentId) {
      if (event === "payment.failed") {
        const orderId = payload.payment.entity.order_id;
        await Payment.updateOne({ razorpayOrderId: orderId, status: "created" }, { status: "failed" });
      } else if (event === "payment.captured") {
        const outcome = await recordCapturedPayment(Payment, payload.payment.entity);
        if (outcome === "mismatch" || outcome === "unknown-order") console.warn(`Webhook payment.captured ${paymentId} was not recorded: ${outcome}`);
        await syncPayment(paymentId);
      } else if (["refund.created", "refund.processed", "refund.failed", "refund.speed_changed"].includes(event)) {
        await syncPayment(paymentId);
      }
    }
    res.json({ received: true });
  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Admin: revenue (net of refunds)
app.get("/artverse/admin/revenue", requireAdmin, async (req, res) => {
  try {
    // If Razorpay can't be reached we still show the numbers we have.
    try { await syncRefunds(); } catch (e) { console.error("Refund sync failed:", e.message); }

    // One row per currency: amounts in different currencies must never be added together
    const rows = await Payment.aggregate([
      { $match: { status: { $in: REVENUE_STATUSES }, razorpayPaymentId: { $ne: null } } },
      { $group: { _id: { $ifNull: ["$currency", "INR"] }, gross: { $sum: "$amount" }, refunded: { $sum: "$refundedAmount" }, count: { $sum: 1 } } },
    ]);
    const unit = (currency) => 10 ** (CURRENCIES[currency]?.decimals ?? 2);
    const byCurrency = rows.map((r) => ({
      currency: r._id, gross: r.gross / unit(r._id), refunded: r.refunded / unit(r._id), net: (r.gross - r.refunded) / unit(r._id), successfulPayments: r.count,
    })).sort((a, b) => (a.currency === "INR" ? -1 : b.currency === "INR" ? 1 : a.currency.localeCompare(b.currency)));
    const inr = byCurrency.find((r) => r.currency === "INR");
    // net, gross, refunded are the INR totals, as before (every older payment is INR). Other currencies are in byCurrency.
    res.json({
      net: inr?.net || 0,
      gross: inr?.gross || 0,
      refunded: inr?.refunded || 0,
      successfulPayments: rows.reduce((sum, r) => sum + r.count, 0),
      byCurrency,
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin: per-artwork stats
app.get("/artverse/admin/artwork-stats/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: "Invalid artwork id" });
  try {
    const [totalPurchases, totalDownloads] = await Promise.all([
      Payment.countDocuments({ artworkId: id, status: { $in: ["paid", "partially_refunded"] } }),
      Download.countDocuments({ artworkId: id }),
    ]);
    res.json({ totalPurchases, totalDownloads });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin: edit category / delete artwork
app.patch("/artverse/admin/gallery/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { category, device } = req.body || {};
  if (!isValidId(id)) return res.status(400).json({ error: "Invalid artwork id" });
  if (category === undefined && device === undefined) return res.status(400).json({ error: "Nothing to change" });
  if (device !== undefined && !DEVICES.includes(device)) return res.status(400).json({ error: "Invalid device" });
  let rebuilt = null, oldAssets = [];
  try {
    const artwork = await Gallery.findById(id).select("+originalKey +previewKey +watermarkedKey +previewWatermarked");
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });

    // An artwork can always keep the category it already has (this matters for the older "Epic")
    if (category !== undefined && category !== artwork.category) {
      if (!CATEGORIES.includes(category)) return res.status(400).json({ error: "Invalid category" });
      const ruleError = mediaCategoryError(artwork.mediaType === "video", category);
      if (ruleError) return res.status(400).json({ error: ruleError });
      // A video's public file is clean (free) or watermarked (Premium), and changing that means making the file
      // again. That is not offered for videos: upload it again in the category you want.
      if (artwork.mediaType === "video" && isPremiumCategory(category) !== isPremiumCategory(artwork.category))
        return res.status(400).json({ error: "A video cannot be moved between free and Premium. Upload it again in the category you want." });

      // Moving an image between free and Premium changes its public files: a Premium preview must be
      // watermarked and has a watermarked download, a free preview must be clean. They are made again from
      // the private original BEFORE the category is saved, so the site never shows a clean Premium preview.
      // If this fails nothing is changed.
      if (artwork.mediaType === "image" && artwork.originalKey && isPremiumCategory(category) !== isPremiumCategory(artwork.category)) {
        try {
          rebuilt = await media.rebuildImage(artwork, { premium: isPremiumCategory(category) });
        } catch (err) {
          console.error("Could not rebuild the files of artwork", id, err);
          return res.status(502).json({ error: "Could not prepare the picture files for this category. Nothing was changed, please try again." });
        }
        oldAssets = assetsToDestroy({ previewKey: artwork.previewKey, watermarkedKey: artwork.watermarkedKey });
        artwork.imageURL = rebuilt.previewUrl;
        artwork.previewKey = rebuilt.previewKey;
        artwork.watermarkedKey = rebuilt.watermarkedKey; // undefined for free: the field is removed
        artwork.previewWatermarked = rebuilt.previewWatermarked;
      }
      artwork.category = category;
    }
    if (device !== undefined) artwork.device = device;
    await artwork.save();
    // The replaced public files are not needed any more. Not awaited, failures are only logged.
    if (oldAssets.length) media.destroyAssets(oldAssets).then((failed) => { if (failed.length) console.error("R2 cleanup did not finish:", failed); });
    res.json(toPublic(artwork));
  } catch (err) {
    // The new files were made but the artwork could not be saved, so they would be left with no artwork
    if (rebuilt) media.destroyAssets(rebuilt.assets).catch(() => {});
    res.status(500).json({ error: err.message });
  }
});

// Payment and download records are kept on purpose when an artwork is deleted, so revenue stays correct.
app.delete("/artverse/admin/gallery/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ error: "Invalid artwork id" });
  try {
    // The storage keys are hidden by default, so they are asked for here on purpose
    const artwork = await Gallery.findById(id).select("+originalKey +previewKey +videoKey +watermarkedKey");
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });
    await artwork.deleteOne();

    // Not awaited on purpose. The artwork is already gone from the database, so a failed cleanup
    // should not make the admin's delete look like it failed. Failures are logged instead.
    media.destroyAssets(assetsToDestroy(artwork)).then((failed) => {
      if (failed.length) console.error("R2 cleanup did not finish:", failed);
    });
    res.json({ deleted: true, id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Admin: pricing (Ver 6)
//
// The global price list is stored in MongoDB (pricingStore.js). Changing it is ALWAYS two steps: /preview shows the old
// and new prices and changes nothing, then PUT saves exactly the list that was reviewed (confirm must be true). The server
// validates every price again, so the browser can never save something the preview rules would refuse. Payments are not
// touched: every payment keeps the amount and currency it was created with.
const pricingView = async () => {
  const full = await pricingStore.getFull();
  return {
    ...full,
    regions: REGIONS.map((r) => ({ id: r.id, name: r.name, currency: r.currency, symbol: CURRENCIES[r.currency].symbol, currencyEditable: !!r.currencyEnv })),
    currencies: Object.entries(CURRENCIES).map(([code, c]) => ({ code, symbol: c.symbol })),
  };
};
const priceError = (res, err) => {
  if (err instanceof VersionConflict) return res.status(409).json({ error: err.message, code: err.code });
  if (err?.code === "INVALID") return res.status(400).json({ error: err.message, errors: err.errors });
  console.error("Pricing error:", err);
  return res.status(500).json({ error: "Could not complete the pricing request" });
};

app.get("/artverse/admin/pricing", requireAdmin, async (req, res) => {
  try { res.set("Cache-Control", "no-store").json(await pricingView()); } catch (err) { priceError(res, err); }
});

// Body: { inr, mode: "proportional" | "manual", regions?: { US: price | { price, currency } | "" } }
//  proportional: every configured region is scaled by (new INR / old INR), then any region the admin typed replaces it
//  manual:       the regions typed by the admin are used, the others keep their current price
app.post("/artverse/admin/pricing/preview", requireAdmin, async (req, res) => {
  try {
    const { inr, mode, regions } = req.body || {};
    if (mode !== "proportional" && mode !== "manual") return res.status(400).json({ error: 'mode must be "proportional" or "manual"' });
    const { book: current } = await pricingStore.getFull();
    const base = validateBook({ inr, regions: {} });
    if (base.errors) return res.status(400).json({ error: base.errors.join(" "), errors: base.errors });
    const start = mode === "proportional" ? scaleBook(current, base.book.inr) : { inr: base.book.inr, regions: current.regions };
    const merged = { ...start.regions };
    for (const [id, entry] of Object.entries(regions && typeof regions === "object" ? regions : {})) {
      if (entry === "" || entry === null) delete merged[id]; // an emptied price switches the region off
      else merged[id] = entry;
    }
    const checked = validateBook({ inr: base.book.inr, regions: merged });
    if (checked.errors) return res.status(400).json({ error: checked.errors.join(" "), errors: checked.errors });
    res.set("Cache-Control", "no-store").json({ proposed: checked.book, rows: diffBooks(current, checked.book), multiplier: base.book.inr / current.inr });
  } catch (err) { priceError(res, err); }
});

// Body: { inr, regions, mode, expectedVersion, confirm: true }
app.put("/artverse/admin/pricing", requireAdmin, async (req, res) => {
  const { inr, regions, mode, expectedVersion, confirm } = req.body || {};
  if (confirm !== true) return res.status(400).json({ error: "The change must be confirmed (confirm: true) after reviewing the preview." });
  if (!Number.isInteger(expectedVersion)) return res.status(400).json({ error: "expectedVersion is required" });
  try {
    await pricingStore.save({ inr, regions }, { expectedVersion, mode: mode === "proportional" ? "proportional" : "manual" });
    res.set("Cache-Control", "no-store").json(await pricingView());
  } catch (err) { priceError(res, err); }
});

// Suggestion for a custom artwork price: the global list scaled by (custom INR / global INR). Changes nothing.
app.post("/artverse/admin/pricing/suggest", requireAdmin, async (req, res) => {
  try {
    const { book } = await pricingStore.getFull();
    const checked = validateBook({ inr: req.body?.inr, regions: {} });
    if (checked.errors) return res.status(400).json({ error: checked.errors.join(" "), errors: checked.errors });
    const suggested = suggestArtworkBook(book, checked.book.inr);
    res.set("Cache-Control", "no-store").json({ global: book, suggested, multiplier: checked.book.inr / book.inr, rows: diffBooks(book, suggested) });
  } catch (err) { priceError(res, err); }
});

// One artwork's price: { mode: "default" | "custom", global, custom } for the edit screen
app.get("/artverse/admin/gallery/:id/price", requireAdmin, async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ error: "Invalid artwork id" });
  try {
    const artwork = await Gallery.findById(req.params.id);
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });
    const { book } = await pricingStore.getFull();
    const custom = artwork.customPrice?.inr ? { inr: artwork.customPrice.inr, regions: artwork.customPrice.regions || {} } : null;
    res.set("Cache-Control", "no-store").json({ category: artwork.category, paid: !!PAID_CATEGORIES[artwork.category], mode: custom ? "custom" : "default", global: book, custom, effective: bookForArtwork(book, custom) });
  } catch (err) { priceError(res, err); }
});

// Body: { priceMode: "default" | "custom", inr, regions }. Free artworks cannot get a price.
app.put("/artverse/admin/gallery/:id/price", requireAdmin, async (req, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ error: "Invalid artwork id" });
  try {
    const artwork = await Gallery.findById(req.params.id);
    if (!artwork) return res.status(404).json({ error: "Artwork not found" });
    const { book } = await pricingStore.getFull();
    const built = buildArtworkPrice(book, { mode: req.body?.priceMode, inr: req.body?.inr, regions: req.body?.regions });
    if (built.errors) return res.status(400).json({ error: built.errors.join(" "), errors: built.errors });
    if (built.custom && !PAID_CATEGORIES[artwork.category]) return res.status(400).json({ error: "Only Premium artworks have a price. Free artworks stay free." });
    artwork.customPrice = built.custom || undefined;
    await artwork.save();
    res.json({ mode: built.custom ? "custom" : "default", custom: built.custom });
  } catch (err) { priceError(res, err); }
});

// Shareable artwork links (Ver 6, see share.js)
//
// GET /artverse/artwork/:ref   the artwork as JSON for the website's /artwork/:ref page (public, no login)
// GET /artwork/:ref            the website's own HTML with this artwork's title, description and image already written
//                              into <head>, which is what WhatsApp, LinkedIn, X and Instagram read. The website's host must
//                              send /artwork/* to this server (see docs/NEW_FEATURES.md, "Share links").
const SHELL_TTL_MS = 5 * 60 * 1000;
let shellCache = { at: 0, origin: "", html: null };
const fetchShell = async (origin) => {
  if (shellCache.html && shellCache.origin === origin && Date.now() - shellCache.at < SHELL_TTL_MS) return shellCache.html;
  // This header stops a loop if the website's host is (wrongly) pointing /  at this server too
  const response = await fetch(`${origin}/`, { headers: { "x-artverse-shell": "1", accept: "text/html" }, signal: AbortSignal.timeout(5000) });
  const html = response.ok ? await response.text() : "";
  if (!/<\/head>/i.test(html)) throw new Error(`The website did not answer with its page (HTTP ${response.status})`);
  shellCache = { at: Date.now(), origin, html };
  return html;
};

app.get("/artverse/artwork/:ref", async (req, res) => {
  const id = parseArtworkRef(req.params.ref);
  if (!id) return res.status(404).json({ error: "This artwork link is not valid" });
  try {
    const artwork = await Gallery.findById(id);
    if (!artwork) return res.status(404).json({ error: "This artwork is no longer available" });
    const book = await pricingStore.get();
    res.set("Cache-Control", "no-store").set("Vary", "X-Pricing-Region").json(toVisitor(artwork, book, hintsOfRequest(req)));
  } catch (err) { res.status(500).json({ error: "Could not load the artwork" }); }
});

app.get("/artwork/:ref", async (req, res) => {
  if (req.headers["x-artverse-shell"]) return res.status(404).type("text/plain").send("Not found");
  // shellOrigin is where the website's files are hosted (fetched below). canonical is the public address that goes into the
  // tags and that visitors on any other address are sent to (artversestore.in, never the old Render address).
  const shellOrigin = siteOrigin(process.env) || `${req.protocol}://${req.get("host")}`;
  const canonical = canonicalOrigin(process.env);
  res.set("Content-Type", "text/html; charset=utf-8");
  let shell = null;
  try { shell = await fetchShell(shellOrigin); } catch (err) { console.warn("Share page: could not fetch the website page:", err.message); }
  try {
    const id = parseArtworkRef(req.params.ref);
    const artwork = id ? await Gallery.findById(id) : null;
    // An invalid or deleted link answers 404 so search engines drop it. The website's own page still opens and shows
    // the friendly "not available" screen.
    if (!artwork) return res.status(404).send(shell || "<!doctype html><title>Artwork not available</title><p>This artwork is not available. <a href=\"/\">Go to Artverse</a></p>");
    const meta = buildMeta(artwork, canonical);
    res.set("Cache-Control", "public, max-age=300");
    res.send(shell ? renderSharePage(shell, meta, { origin: canonical }) : fallbackSharePage(meta, canonical));
  } catch (err) {
    console.error("Share page error:", err.message);
    res.status(500).send(shell || "Could not load this page");
  }
});

// Search engine pages (see seo.js)
//
// GET /sitemap.xml                       every public page and every artwork, made fresh from the database at each request,
//                                        so a new artwork appears and a deleted one disappears without any other step
// GET /robots.txt                        the crawler rules and the sitemap address
// GET /wallpapers/:device[/:category]    the website's own HTML with that listing's title and description (like /artwork/:ref)
// The website's host must send these four paths to this server, because it would otherwise answer them with the React page.
// The gallery has no draft state: everything in the gallery collection is public, and a deleted artwork is deleted.
app.get("/sitemap.xml", async (req, res) => {
  try {
    const artworks = await Gallery.find({}, "title category device mediaType imageURL date_created").sort({ date_created: -1, _id: -1 });
    res.set({ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" });
    res.send(buildSitemapXml({ origin: canonicalOrigin(process.env), artworks }));
  } catch (err) {
    console.error("Sitemap error:", err.message);
    res.status(500).type("text/plain").send("The sitemap could not be made right now");
  }
});

app.get("/robots.txt", (req, res) => {
  res.set({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" });
  res.send(buildRobotsTxt(canonicalOrigin(process.env)));
});

const sendWallpaperPage = async (req, res) => {
  if (req.headers["x-artverse-shell"]) return res.status(404).type("text/plain").send("Not found");
  const shellOrigin = siteOrigin(process.env) || `${req.protocol}://${req.get("host")}`;
  const canonical = canonicalOrigin(process.env);
  res.set("Content-Type", "text/html; charset=utf-8");
  let shell = null;
  try { shell = await fetchShell(shellOrigin); } catch (err) { console.warn("Listing page: could not fetch the website page:", err.message); }
  const route = parseWallpaperRoute(req.params.device, req.params.category);
  if (!route) return res.status(404).send(shell || "Not found");
  try {
    const filter = { device: route.device, ...(route.category ? { category: route.category } : {}) };
    const latest = await Gallery.find(filter, "title keywords category device mediaType imageURL date_created").sort({ date_created: -1, _id: -1 }).limit(24);
    const firstImage = latest.find((a) => a.mediaType !== "video" && a.imageURL)?.imageURL;
    const meta = buildListingMeta(route, canonical, firstImage);
    let html = shell ? renderSharePage(shell, meta, { origin: canonical }) : fallbackSharePage(meta, canonical);
    if (shell) {
      html = injectIntoBody(html, noscriptList(meta.title.replace(/ \| Artverse$/, ""), latest, canonical));
      // A listing with nothing in it should not be indexed
      if (!latest.length) html = html.replace(/<\/head>/i, `<meta name="robots" content="noindex, follow" />\n  </head>`);
    }
    res.set("Cache-Control", "public, max-age=300").send(html);
  } catch (err) {
    console.error("Listing page error:", err.message);
    res.status(500).send(shell || "Could not load this page");
  }
};
app.get("/wallpapers/:device", sendWallpaperPage);
app.get("/wallpapers/:device/:category", sendWallpaperPage);


// Start server
// The server is exported only so the tests can shut it down
export const server = app.listen(process.env.PORT || 8080, () => console.log("Server running"));

// Node gives a request 5 minutes to arrive completely. A 100 MB video from a slow connection can take
// longer than that, so the limit is raised to 15 minutes.
server.requestTimeout = 15 * 60 * 1000;
