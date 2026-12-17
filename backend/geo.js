// Finds the visitor's country from their IP address. Nothing is sent to any other website: the lookup uses the
// database bundled in the geoip-country package, so it is fast, free and private.
//
// Why not a country header from a CDN? A header is only trustworthy when ALL traffic comes through that CDN. The
// backend address on Render can be called directly, and then anybody could send "CF-IPCountry: IN" and get the
// cheapest price. A header is therefore OFF unless GEO_COUNTRY_HEADER is set (for example cf-ipcountry), and
// should only be set once the backend accepts traffic from the CDN alone.
//
// req.ip is the real visitor address only when TRUST_PROXY is set correctly (see index.js).

import net from "net";
import geoip from "geoip-country";

const COUNTRY_CODE = /^[A-Za-z]{2}$/;
// "XX" and "T1" (Tor) are not countries
const NOT_A_COUNTRY = new Set(["XX", "T1", "ZZ"]);

// Private, loopback and link local addresses have no country
export const isPublicIp = (ip) => {
  if (typeof ip !== "string") return false;
  const clean = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const kind = net.isIP(clean);
  if (kind === 4) {
    const [a, b] = clean.split(".").map(Number);
    return !(a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224);
  }
  if (kind === 6) return !(clean === "::1" || clean === "::" || /^f[cd]/i.test(clean) || /^fe[89ab]/i.test(clean));
  return false;
};

// Returns an upper case 2 letter country code, or null when it cannot be found. Never throws.
export const detectCountry = (req, env = process.env) => {
  try {
    const headerName = env.GEO_COUNTRY_HEADER;
    if (headerName) {
      const value = req.headers[headerName.toLowerCase()];
      if (typeof value === "string" && COUNTRY_CODE.test(value) && !NOT_A_COUNTRY.has(value.toUpperCase())) return value.toUpperCase();
    }
    const ip = req.ip;
    if (!isPublicIp(ip)) {
      // Only for trying the site on your own computer. It is never used in production.
      if (env.NODE_ENV !== "production" && COUNTRY_CODE.test(env.GEO_DEV_COUNTRY || "")) return env.GEO_DEV_COUNTRY.toUpperCase();
      return null;
    }
    const found = geoip.lookup(ip.startsWith("::ffff:") ? ip.slice(7) : ip);
    return found?.country && !NOT_A_COUNTRY.has(found.country) ? found.country : null;
  } catch {
    return null;
  }
};
