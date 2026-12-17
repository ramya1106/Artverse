// A small "at most N at the same time" gate. Extra callers wait in line (first come, first served).
// Used so a bulk upload cannot make the server process more big pictures at once than its memory allows,
// and so AI requests stay within a sensible number.

export const createLimiter = (max) => {
  let active = 0;
  const waiting = [];
  const next = () => {
    if (active >= max || !waiting.length) return;
    active += 1;
    waiting.shift()();
  };
  // Runs fn when a place is free and always frees the place afterwards, even if fn throws
  const run = (fn) =>
    new Promise((resolve, reject) => {
      waiting.push(() => {
        Promise.resolve().then(fn).then(resolve, reject).finally(() => { active -= 1; next(); });
      });
      next();
    });
  return { run, stats: () => ({ active, waiting: waiting.length, max }) };
};

// Allows `max` calls in any `windowMs`. Returns { ok: true } or { ok: false, retryAfterSeconds }.
export const createRateWindow = ({ max, windowMs }) => {
  const stamps = [];
  return {
    take(now = Date.now()) {
      while (stamps.length && now - stamps[0] >= windowMs) stamps.shift();
      if (stamps.length >= max) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - stamps[0])) / 1000)) };
      stamps.push(now);
      return { ok: true };
    },
  };
};
