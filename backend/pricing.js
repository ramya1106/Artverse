// Regional pricing. No database and no network, so it can be tested on its own.
//
// The server is the only source of truth for what a visitor pays. The browser may tell us which region it
// would like (only used when the country could not be detected, see geo.js), but it can never send a price.
//
// HOW TO SET PRICES (no code change needed, set these in the environment and restart):
//   India            PREMIUM_PRICE_RUPEES   (the existing variable, unchanged, whole rupees or rupees.paise)
//   United States    PRICE_USD
//   United Kingdom   PRICE_GBP
//   Eurozone         PRICE_EUR
//   Other countries  PRICE_OTHER  and  PRICE_OTHER_CURRENCY (a currency listed in CURRENCIES, default USD)
// A region whose price is not set (it still reads PRICE_TO_BE_CONFIGURED) is NOT offered. Its visitors fall
// back to the default region, which is India (INR). So until prices are chosen, everybody is charged exactly
// what they are charged today.
//
// To add a country: put its code in a region's `countries`. To add a region: add an entry to REGIONS and an
// env variable name in `priceEnv`. To add a currency: add it to CURRENCIES (only 2 decimal currencies for now).

export const PRICE_PLACEHOLDER = "PRICE_TO_BE_CONFIGURED";

// minor = how many of the smallest unit make 1 whole unit (100 paise, 100 cents). Only 2 decimal currencies
// are listed on purpose: zero and three decimal currencies (JPY, KWD) need extra care in Razorpay and are not offered yet.
export const CURRENCIES = {
  INR: { symbol: "₹",   decimals: 2 },
  USD: { symbol: "$",   decimals: 2 },
  GBP: { symbol: "£",   decimals: 2 },
  EUR: { symbol: "€",   decimals: 2 },
  AUD: { symbol: "A$",  decimals: 2 },
  CAD: { symbol: "CA$", decimals: 2 },
  SGD: { symbol: "S$",  decimals: 2 },
  AED: { symbol: "AED", decimals: 2 },
};

export const DEFAULT_REGION = "IN";
export const MAX_PRICE = 100000; // sanity limit in whole currency units, a typo like 1e6 is refused

// Countries that use the euro (Bulgaria joined on 1 January 2026)
const EURO_COUNTRIES = ["AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"];

// `countries: null` means "every country not listed in another region" (the fallback region).
// locale is only used by the browser to format the number.
export const REGIONS = [
  { id: "IN",    name: "India",          currency: "INR", locale: "en-IN", countries: ["IN"],          priceEnv: "PREMIUM_PRICE_RUPEES", placeholder: false },
  { id: "US",    name: "United States",  currency: "USD", locale: "en-US", countries: ["US"],          priceEnv: "PRICE_USD",   placeholder: PRICE_PLACEHOLDER },
  { id: "GB",    name: "United Kingdom", currency: "GBP", locale: "en-GB", countries: ["GB"],          priceEnv: "PRICE_GBP",   placeholder: PRICE_PLACEHOLDER },
  { id: "EU",    name: "Eurozone",       currency: "EUR", locale: "de-DE", countries: EURO_COUNTRIES,  priceEnv: "PRICE_EUR",   placeholder: PRICE_PLACEHOLDER },
  { id: "OTHER", name: "Other countries", currency: "USD", locale: "en-US", countries: null,           priceEnv: "PRICE_OTHER", placeholder: PRICE_PLACEHOLDER, currencyEnv: "PRICE_OTHER_CURRENCY" },
];

const PRICE_FORMAT = /^\d+(\.\d{1,2})?$/;

// Reads one price from a text. Returns { price } (a number), { unset: true } for nothing or the placeholder, or
// { error } for anything that could cause a wrong charge. Never throws.
export const parseRegionPrice = (value) => {
  if (value === undefined || value === null) return { unset: true };
  const text = String(value).trim();
  if (text === "" || text === PRICE_PLACEHOLDER) return { unset: true };
  if (!PRICE_FORMAT.test(text)) return { error: `"${text}" is not a price. Use a number with at most 2 decimals.` };
  const price = Number(text);
  if (price <= 0) return { error: "A price must be more than 0. Leave it unset to not offer the region." };
  if (price > MAX_PRICE) return { error: `A price above ${MAX_PRICE} is refused as a likely typo.` };
  return { price };
};

// Smallest unit (paise, cents) without floating point surprises
export const toMinor = (amount, currency) => {
  const decimals = CURRENCIES[currency]?.decimals;
  if (decimals === undefined) throw new Error(`Unsupported currency ${currency}`);
  return Math.round(amount * 10 ** decimals);
};

// Builds the table of regions that can actually be sold in, from an environment. Returns
// { regions, problems }. India is always present: its price is the existing PREMIUM_PRICE_RUPEES rule,
// which is passed in already parsed (index.js uses parsePrice from payments.js, so that rule is not duplicated).
export const buildRegionTable = (env, indiaPrice) => {
  const problems = [];
  const regions = [];
  for (const def of REGIONS) {
    if (def.id === DEFAULT_REGION) {
      regions.push({ ...def, price: indiaPrice, minor: toMinor(indiaPrice, "INR"), configured: true });
      continue;
    }
    let currency = def.currency;
    if (def.currencyEnv && env[def.currencyEnv]) {
      currency = String(env[def.currencyEnv]).trim().toUpperCase();
      if (!CURRENCIES[currency]) {
        problems.push(`${def.currencyEnv}=${currency} is not supported. Supported: ${Object.keys(CURRENCIES).join(", ")}. ${def.name} is not offered.`);
        continue;
      }
    }
    const parsed = parseRegionPrice(env[def.priceEnv]);
    if (parsed.error) { problems.push(`${def.priceEnv}: ${parsed.error} ${def.name} is not offered.`); continue; }
    if (parsed.unset) continue; // placeholder: the region falls back to the default
    regions.push({ ...def, currency, price: parsed.price, minor: toMinor(parsed.price, currency), configured: true });
  }
  return { regions, problems };
};

// Which region sells to this country? Unknown or unlisted countries use the fallback region when it is
// configured, otherwise the default region.
export const regionForCountry = (regions, country) => {
  const code = typeof country === "string" ? country.toUpperCase() : null;
  if (code) {
    const exact = regions.find((r) => r.countries && r.countries.includes(code));
    if (exact) return exact;
  }
  return regions.find((r) => r.countries === null) || regions.find((r) => r.id === DEFAULT_REGION);
};

// Decides the region of one request. `country` is what geo.js detected (null if it could not).
//   detected country  -> that country's region. A manual choice is IGNORED, otherwise anyone could pick the cheapest region.
//   no country        -> the manual choice if it is a configured region, else the default region.
// Returns { region, detected, country }.
export const decideRegion = (regions, { country, manualRegion }) => {
  if (country) return { region: regionForCountry(regions, country), detected: true, country };
  const chosen = typeof manualRegion === "string" ? regions.find((r) => r.id === manualRegion.toUpperCase()) : null;
  return { region: chosen || regions.find((r) => r.id === DEFAULT_REGION), detected: false, country: null };
};

// What the browser may know about a region (never anything secret)
export const publicRegion = (region) => ({
  id: region.id, name: region.name, currency: region.currency, symbol: CURRENCIES[region.currency].symbol, locale: region.locale,
});

// The price of one category in one region, or null when the category is free. `paidCategories` maps a category to
// true when it is for sale (only Premium today). Free categories are free in every region.
export const priceFor = (region, category, paidCategories) =>
  paidCategories[category] ? { amount: region.price, minor: region.minor, currency: region.currency } : null;

// ---------------------------------------------------------------------------------------------------------------
// PRICE BOOKS (Ver 6)
//
// A "price book" is the whole price list of ONE sellable thing: the global default list, or the list of one artwork
// that has a custom price. It is plain data, so it can be stored in the database and tested without one:
//   { inr: 10, regions: { US: { price: 2.21, currency: "USD" }, GB: {...}, EU: {...}, OTHER: {...} } }
// A region missing from `regions` is not offered (its visitors fall back to India), exactly as in Ver 5.
// Every price calculation (proportional change, artwork suggestions, what a visitor pays) lives in this section,
// nothing else in the app does price arithmetic.
// ---------------------------------------------------------------------------------------------------------------

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const REGION_IDS = REGIONS.map((r) => r.id);
const regionDef = (id) => REGIONS.find((r) => r.id === id);

// The first book, made from the environment variables (the initial defaults). Same rules as buildRegionTable.
export const bookFromEnv = (env, indiaPrice) => {
  const { regions, problems } = buildRegionTable(env, indiaPrice);
  const book = { inr: indiaPrice, regions: {} };
  for (const r of regions) if (r.id !== DEFAULT_REGION) book.regions[r.id] = { price: r.price, currency: r.currency };
  return { book, problems };
};

// Checks a book that came from outside (the admin screen, the database). Returns { book } (cleaned, safe to use) or
// { errors: [text] }. Unknown regions, unsupported currencies, prices that are not numbers with at most 2 decimals,
// zero, negative or absurd prices are all refused. `null`/"" for a region means "not offered".
export const validateBook = (input) => {
  const errors = [];
  const parse = (value, label) => {
    const text = typeof value === "number" ? String(value) : value;
    const parsed = parseRegionPrice(text);
    if (parsed.error) { errors.push(`${label}: ${parsed.error}`); return null; }
    if (parsed.unset) return null;
    return parsed.price;
  };
  if (!input || typeof input !== "object") return { errors: ["The price list is missing."] };
  const inr = parse(input.inr, "India (INR)");
  if (inr === null && !errors.length) errors.push("India (INR): the base price is required.");
  const regions = {};
  const given = input.regions && typeof input.regions === "object" ? input.regions : {};
  for (const id of Object.keys(given)) {
    if (id === DEFAULT_REGION) continue; // India is the base price
    const def = regionDef(id);
    if (!def) { errors.push(`Unknown region ${id}.`); continue; }
    const entry = given[id];
    if (entry === null || entry === undefined || entry === "") continue;
    const rawPrice = typeof entry === "object" ? entry.price : entry;
    const currency = (typeof entry === "object" && def.currencyEnv && entry.currency ? String(entry.currency).toUpperCase() : def.currency);
    if (!CURRENCIES[currency]) { errors.push(`${def.name}: currency ${currency} is not supported. Supported: ${Object.keys(CURRENCIES).join(", ")}.`); continue; }
    const price = parse(rawPrice, `${def.name} (${currency})`);
    if (price !== null) regions[id] = { price, currency };
  }
  return errors.length ? { errors } : { book: { inr, regions } };
};

// The sellable regions of a book, in the shape the rest of the code already uses (see buildRegionTable).
export const regionsFromBook = (book) => {
  const out = [{ ...regionDef(DEFAULT_REGION), price: book.inr, minor: toMinor(book.inr, "INR"), configured: true }];
  for (const def of REGIONS) {
    const entry = book.regions?.[def.id];
    if (def.id === DEFAULT_REGION || !entry) continue;
    out.push({ ...def, currency: entry.currency, price: entry.price, minor: toMinor(entry.price, entry.currency), configured: true });
  }
  return out;
};

// PROPORTIONAL change (not a currency conversion): new = old regional price x (new INR / old INR), 2 decimals.
// Used for the global price change (option A) and for the suggestion for a custom artwork price.
export const scaleBook = (book, newInr) => {
  const factor = newInr / book.inr;
  const regions = {};
  for (const [id, entry] of Object.entries(book.regions || {})) regions[id] = { ...entry, price: round2(entry.price * factor) };
  return { inr: newInr, regions };
};

// Old and new side by side for the admin preview: [{ id, name, currency, symbol, old, new, changePct }].
// `old` is null for a region that is newly offered, `new` is null for one that is switched off.
export const diffBooks = (oldBook, newBook) => {
  const rows = [];
  for (const def of REGIONS) {
    const oldEntry = def.id === DEFAULT_REGION ? { price: oldBook.inr, currency: "INR" } : oldBook.regions?.[def.id];
    const newEntry = def.id === DEFAULT_REGION ? { price: newBook.inr, currency: "INR" } : newBook.regions?.[def.id];
    if (!oldEntry && !newEntry) continue;
    const currency = (newEntry || oldEntry).currency;
    const changePct = oldEntry && newEntry && oldEntry.price > 0 ? round2(((newEntry.price - oldEntry.price) / oldEntry.price) * 100) : null;
    rows.push({ id: def.id, name: def.name, currency, symbol: CURRENCIES[currency].symbol, old: oldEntry ? oldEntry.price : null, new: newEntry ? newEntry.price : null, changePct });
  }
  return rows;
};

// The book of an artwork. `custom` is what is stored on the artwork ({ inr, regions }) or nothing. An artwork
// without a custom price uses the global book as it is NOW, so a global change reaches it automatically. A custom one
// uses only its own stored prices, so a global change can never overwrite it.
export const bookForArtwork = (globalBook, custom) => (custom && custom.inr > 0 ? { inr: custom.inr, regions: custom.regions || {} } : globalBook);

// The price list suggested for a custom INR price: the global book scaled by (custom INR / global INR).
export const suggestArtworkBook = (globalBook, customInr) => scaleBook(globalBook, customInr);

// What to store on an artwork. mode "default" -> null (follow the global list). mode "custom" -> { inr, regions } where
// `regions` are the creator's per-region prices (anything not given is suggested from the global list). All of it is
// validated. Returns { custom } (null or a cleaned object) or { errors }.
export const buildArtworkPrice = (globalBook, { mode, inr, regions } = {}) => {
  if (mode === undefined || mode === null || mode === "default") return { custom: null };
  if (mode !== "custom") return { errors: ['priceMode must be "default" or "custom".'] };
  const checked = validateBook({ inr, regions: {} });
  if (checked.errors) return { errors: checked.errors };
  const suggested = suggestArtworkBook(globalBook, checked.book.inr);
  const given = regions && typeof regions === "object" ? regions : {};
  const merged = {};
  for (const id of Object.keys(suggested.regions)) merged[id] = given[id] !== undefined && given[id] !== "" ? given[id] : suggested.regions[id];
  for (const id of Object.keys(given)) if (!(id in merged) && given[id] !== "" && given[id] !== null) merged[id] = given[id]; // validateBook reports unknown ones
  const full = validateBook({ inr: checked.book.inr, regions: merged });
  if (full.errors) return { errors: full.errors };
  // Only regions the global list offers may be priced: a region the shop does not sell in cannot be turned on per artwork
  for (const id of Object.keys(full.book.regions)) if (!globalBook.regions[id]) return { errors: [`${regionDef(id).name} is not offered in the global price list.`] };
  return { custom: full.book };
};

// The price a visitor pays for ONE artwork. `paid` is whether the category is for sale. Returns
// { amount, minor, currency, symbol, locale, region } or null when the artwork is free.
// The country/manual-region decision is made on the artwork's own regions, so a custom price that does not
// cover a region falls back to India for that region, like any unconfigured region.
export const artworkPrice = (globalBook, custom, { country, manualRegion }, paid) => {
  if (!paid) return null;
  const regions = regionsFromBook(bookForArtwork(globalBook, custom));
  const { region } = decideRegion(regions, { country, manualRegion });
  return { amount: region.price, minor: region.minor, currency: region.currency, symbol: CURRENCIES[region.currency].symbol, locale: region.locale, region: region.id };
};
export { REGION_IDS };
