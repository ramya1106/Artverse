// The price the visitor pays, shared by every card, the preview and the checkout.
//
// The region comes from the server (GET /artverse/pricing/region) once when the website loads. The server finds the
// visitor's country from their IP. Only when it cannot (needsChoice), the website shows ONE country prompt before the
// gallery (components/CountryGate), and the choice is remembered in this browser (localStorage). The choice is only a
// hint: the server ignores it whenever it detected a country, and works the price out again for every order.
//
// usePricing() gives:
//   loaded      false until the first answer arrived (nothing is shown with an amount before that)
//   failed      the server could not be reached
//   needsChoice true while the visitor has to pick a country (nothing about prices is shown until then)
//   region      { id, name, currency, symbol, locale } or null
//   detected    true when the server found the country itself
//   selectable  the regions to choose from, names only (empty when the country was detected)
//   priceFor(category) -> { amount, minor, currency, formatted } or null for a free category
//   priceOf(artwork)   -> the same for one artwork. The server puts the price of THIS visitor on every artwork
//                         (artwork.price), including artworks with their own custom price.
//   chooseRegion(id)   only has an effect while detected is false
//   applyServerPrice(answer) used when checkout finds the price changed

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { fetchRegionalPricing, setRegionHint } from '../api';

const KEY = 'artverse_region';
const readChoice = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const saveChoice = (id) => { try { localStorage.setItem(KEY, id); } catch { /* storage blocked, ignore */ } };
const forgetChoice = () => { try { localStorage.removeItem(KEY); } catch { /* storage blocked, ignore */ } };

export const formatMoney = (amount, currency, locale) => {
  try {
    const whole = Number.isInteger(amount);
    return new Intl.NumberFormat(locale || undefined, { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
};

const PricingContext = createContext(null);

export const PricingProvider = ({ children }) => {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setRegionHint(readChoice());
    return fetchRegionalPricing()
      .then((answer) => {
        // A remembered choice the server no longer accepts (that region was switched off) is dropped, so the visitor is asked again
        if (answer.needsChoice && readChoice()) { forgetChoice(); setRegionHint(null); }
        setData(answer); setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  const chooseRegion = useCallback((id) => {
    saveChoice(id);
    setRegionHint(id);
    return load();
  }, [load]);

  // Checkout was told the price is different now. Show the new one everywhere.
  const applyServerPrice = useCallback((answer) => {
    if (!answer?.price || !answer?.region) return;
    setData((prev) => (prev ? { ...prev, region: answer.region, prices: { ...prev.prices, Premium: answer.price } } : prev));
  }, []);

  const value = useMemo(() => {
    const region = data?.region || null;
    return {
      loaded: !!data,
      failed,
      needsChoice: !!data?.needsChoice,
      region,
      detected: !!data?.detected,
      selectable: data?.selectable || [],
      priceFor: (category) => {
        const price = data?.prices?.[category];
        if (!price || !region) return null;
        return { ...price, formatted: formatMoney(price.amount, price.currency, region.locale) };
      },
      priceOf: (artwork) => {
        if (artwork && artwork.price) return { ...artwork.price, formatted: formatMoney(artwork.price.amount, artwork.price.currency, artwork.price.locale) };
        if (artwork && artwork.price === null) return null; // free
        return artwork ? ((category) => { const p = data?.prices?.[category]; return p && region ? { ...p, formatted: formatMoney(p.amount, p.currency, region.locale) } : null; })(artwork.category) : null;
      },
      chooseRegion,
      applyServerPrice,
    };
  }, [data, failed, chooseRegion, applyServerPrice]);

  return <PricingContext.Provider value={value}>{children}</PricingContext.Provider>;
};

export const usePricing = () => {
  const ctx = useContext(PricingContext);
  if (!ctx) throw new Error('usePricing must be used inside PricingProvider');
  return ctx;
};
