// Small pure helpers for the artwork price fields (no React), tested in priceLogic.test.js.
// A price value in the forms is { mode: 'default' | 'custom', inr: '20', overrides: { US: '4.50' } }.
// The server does all price arithmetic (backend/pricing.js). The browser only shows what the server suggested and sends
// back the INR price and the regions the admin typed over. It never sends a final amount for an order.

export const DEFAULT_PRICE_VALUE = { mode: 'default', inr: '', overrides: {} };

const PRICE = /^\d+(\.\d{1,2})?$/;
export const isPriceText = (text) => PRICE.test(String(text).trim()) && Number(text) > 0;

// Is this value ready to be sent? 'default' always is. 'custom' needs a good INR price and good override prices.
export const priceValueError = (value) => {
  if (!value || value.mode !== 'custom') return null;
  if (!isPriceText(value.inr)) return 'Enter the custom price in rupees, for example 20 or 19.99.';
  for (const [id, text] of Object.entries(value.overrides || {})) if (!isPriceText(text)) return `The ${id} price must be a number such as 4.42.`;
  return null;
};

// Stored prices of an artwork -> the regions that differ from the suggestion (those are the manual overrides)
export const overridesFrom = (custom, suggested) => {
  const out = {};
  for (const [id, entry] of Object.entries(custom?.regions || {})) {
    const s = suggested?.regions?.[id];
    if (!s || Math.abs(s.price - entry.price) > 0.0049) out[id] = entry.price.toFixed(2);
  }
  return out;
};

// Rows of the suggestion table: [{ id, name, symbol, currency, suggested, shown, edited }]
export const tableRows = (suggestRows, overrides) =>
  suggestRows.filter((r) => r.id !== 'IN' && r.new !== null).map((r) => ({
    id: r.id, name: r.name, symbol: r.symbol, currency: r.currency, suggested: r.new.toFixed(2),
    shown: overrides[r.id] !== undefined ? overrides[r.id] : r.new.toFixed(2), edited: overrides[r.id] !== undefined,
  }));

// Typing a region price: a price equal to the suggestion is not an override
export const setOverride = (overrides, id, text, suggested) => {
  const next = { ...overrides };
  if (text === '' || text === suggested) delete next[id]; else next[id] = text;
  return next;
};
