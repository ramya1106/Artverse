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

export const tooManyLinkRequests = (ip) => linkLimiter.tooMany(ip);
export const tooManyViewRequests = (ip) => viewLimiter.tooMany(ip);

// Robots, uptime monitors and health checks are not visitors. A request with no browser name at all is
// not a visitor either.
export const looksLikeBot = (userAgent) =>
  !userAgent || /bot|crawl|spider|slurp|monitor|uptime|health|pingdom|render\/|curl|wget|python-requests|headlesschrome/i.test(userAgent);

// Only for the tests
export const resetLinkLimit = () => { linkLimiter.clear(); viewLimiter.clear(); };
