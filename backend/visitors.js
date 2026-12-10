// Small helpers for counting free downloads without a login.

import crypto from "crypto";

// A visitor has no login, so they are recognised by a hash of their IP and browser. Only the hash
// is saved, never the IP. It is not perfect: people on the same network look like one visitor,
// and someone using many IPs looks like many.
export const visitorKeyFor = (req) =>
  crypto
    .createHmac("sha256", process.env.VISITOR_HASH_SECRET || process.env.JWT_SECRET || "")
    .update(`${req.ip}|${req.headers["user-agent"] || ""}`)
    .digest("hex");

// Artwork views use a better identity than IP and browser. The website makes a random anonymous id once
// per browser profile (see artverse/src/utils/visitorId.js) and sends it in the X-Visitor-Id header. It
// holds no personal data and is only ever saved here as a hash. Two Chrome profiles, Chrome and Opera, or
// a normal and a private window each have their own id, even on the same computer and network.
// Without a valid id (old page, storage blocked, a script) it falls back to IP and browser like before.
const VISITOR_ID_FORMAT = /^[A-Za-z0-9-]{16,64}$/;
export const viewerKeyFor = (req) => {
  const secret = process.env.VISITOR_HASH_SECRET || process.env.JWT_SECRET || "";
  const sent = req.headers["x-visitor-id"];
  if (typeof sent === "string" && VISITOR_ID_FORMAT.test(sent))
    return crypto.createHmac("sha256", secret).update(`id|${sent}`).digest("hex");
  return visitorKeyFor(req);
};

// The day for the counting starts at midnight in India (UTC+5:30), as the artist asked.
// India has no daylight saving, so adding a fixed 5 hours 30 minutes is always correct.
export const istDay = (date = new Date()) =>
  new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);

// Simple in memory limits per IP. They only stop scripts hammering a route. A whole college sharing
// one IP should never hit them. They reset when the server restarts.
const makeLimiter = ({ max, windowMs }) => {
  const hits = new Map();
  const tooMany = (ip) => {
    const now = Date.now();
    const rec = hits.get(ip);
    if (!rec || now - rec.first > windowMs) {
      hits.set(ip, { count: 1, first: now });
      return false;
    }
    rec.count += 1;
    return rec.count > max;
  };
  // Forget old IPs so the map does not grow forever. unref() lets the program exit normally.
  setInterval(() => {
    const now = Date.now();
    for (const [ip, rec] of hits) if (now - rec.first > windowMs) hits.delete(ip);
  }, windowMs).unref();
  return { tooMany, clear: () => hits.clear() };
};

const linkLimiter = makeLimiter({ max: 60, windowMs: 10 * 60 * 1000 });  // download links
const viewLimiter = makeLimiter({ max: 120, windowMs: 60 * 1000 });      // website views
const artworkViewLimiter = makeLimiter({ max: 90, windowMs: 60 * 1000 }); // artwork views

export const tooManyLinkRequests = (ip) => linkLimiter.tooMany(ip);
export const tooManyViewRequests = (ip) => viewLimiter.tooMany(ip);
export const tooManyArtworkViewRequests = (ip) => artworkViewLimiter.tooMany(ip);

// A random id is free to invent, so ids alone could be used to inflate a count. This caps how many views
// one IP address can ADD to one artwork in 10 minutes. It is generous so a whole class on one network is
// fine, but a script making up ids is stopped. Dedupe and this cap are both needed.
const viewAddLimiter = makeLimiter({ max: 40, windowMs: 10 * 60 * 1000 });
export const tooManyViewsAdded = (ip, artworkId) => viewAddLimiter.tooMany(`${ip}|${artworkId}`);

// Robots, uptime monitors and health checks are not visitors. A request with no browser name at all is
// not a visitor either.
export const looksLikeBot = (userAgent) =>
  !userAgent || /bot|crawl|spider|slurp|monitor|uptime|health|pingdom|render\/|curl|wget|python-requests|headlesschrome/i.test(userAgent);

// Only for the tests
export const resetLinkLimit = () => { linkLimiter.clear(); viewLimiter.clear(); artworkViewLimiter.clear(); viewAddLimiter.clear(); };
