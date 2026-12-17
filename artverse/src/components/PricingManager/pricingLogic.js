// Pure helpers for the Pricing screen (no React), tested in pricingLogic.test.js. Money arithmetic that matters (the
// proportional calculation, validation, what is stored) is done by the SERVER. These only help to show and edit a draft.

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const PRICE = /^\d+(\.\d{1,2})?$/;
export const isPrice = (t) => PRICE.test(String(t).trim()) && Number(t) > 0;

// % change between two prices, 2 decimals, null when there is nothing to compare
export const percentChange = (oldPrice, newPrice) => (oldPrice > 0 && newPrice !== null && newPrice !== undefined ? round2(((newPrice - oldPrice) / oldPrice) * 100) : null);

export const formatPercent = (pct) => (pct === null ? '' : `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`);

// A draft is { US: { price: '2.21', currency: 'USD' }, ... } of strings, filled from the server's proposed list.
export const draftFrom = (proposed, defs) => {
  const draft = {};
  for (const d of defs) {
    if (d.id === 'IN') continue;
    const entry = proposed.regions?.[d.id];
    draft[d.id] = { price: entry ? entry.price.toFixed(2) : '', currency: entry ? entry.currency : d.currency };
  }
  return draft;
};

// What goes to the server for the draft. An empty box means "not offered".
export const draftToRegions = (draft) => {
  const out = {};
  for (const [id, e] of Object.entries(draft)) out[id] = e.price.trim() === '' ? '' : { price: e.price.trim(), currency: e.currency };
  return out;
};

// The first problem in a draft (shown before asking the server), or null
export const draftProblem = (inr, draft) => {
  if (!isPrice(inr)) return 'The India (INR) price must be a number above 0 with at most 2 decimals.';
  for (const [id, e] of Object.entries(draft)) if (e.price.trim() !== '' && !isPrice(e.price)) return `The ${id} price must be a number above 0 with at most 2 decimals, or empty to switch the region off.`;
  return null;
};

// Review rows for the screen: old price (from the stored book), new price from the draft, % change
export const reviewRows = (book, inr, draft, defs) => defs.map((d) => {
  const isIndia = d.id === 'IN';
  const oldEntry = isIndia ? { price: book.inr, currency: 'INR' } : book.regions?.[d.id] || null;
  const text = isIndia ? String(inr) : draft[d.id]?.price ?? '';
  const newPrice = text !== '' && isPrice(text) ? Number(text) : null;
  const currency = isIndia ? 'INR' : draft[d.id]?.currency || d.currency;
  return { id: d.id, name: d.name, symbol: d.symbol, currency, old: oldEntry ? oldEntry.price : null, oldCurrency: oldEntry?.currency || null, newText: text, newPrice, pct: oldEntry && oldEntry.currency === currency ? percentChange(oldEntry.price, newPrice) : null, isIndia };
});
