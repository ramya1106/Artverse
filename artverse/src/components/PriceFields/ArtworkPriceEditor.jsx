// The price section of the artwork edit window (admin). Loads the artwork's current price setting, lets the admin switch between
// the default and a custom price, and saves with its own button. Only Premium artworks have a price, free ones stay free.
import { useEffect, useState } from 'react';
import { fetchArtworkPrice, saveArtworkPrice, suggestArtworkPrices } from '../../api';
import PriceFields from './index';
import { DEFAULT_PRICE_VALUE, overridesFrom, priceValueError } from './priceLogic';
import { Save, ErrorNote, Note } from './styledComponents';

const ArtworkPriceEditor = ({ artworkId, onSaved }) => {
  const [loaded, setLoaded] = useState(null);   // what is stored: { mode, custom }
  const [value, setValue] = useState(DEFAULT_PRICE_VALUE);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { text, error }

  useEffect(() => {
    let cancelled = false;
    setLoaded(null); setMessage(null);
    (async () => {
      try {
        const stored = await fetchArtworkPrice(artworkId);
        let next = DEFAULT_PRICE_VALUE;
        if (stored.mode === 'custom') {
          // Regions whose stored price differs from what the server would suggest are this artwork's own overrides
          const suggestion = await suggestArtworkPrices(String(stored.custom.inr));
          next = { mode: 'custom', inr: String(stored.custom.inr), overrides: overridesFrom(stored.custom, suggestion.suggested) };
        }
        if (!cancelled) { setLoaded({ mode: stored.mode, value: next }); setValue(next); }
      } catch (err) {
        if (!cancelled) setMessage({ text: err.message, error: true });
      }
    })();
    return () => { cancelled = true; };
  }, [artworkId]);

  const dirty = loaded && JSON.stringify(loaded.value) !== JSON.stringify(value);
  const problem = priceValueError(value);

  const save = async () => {
    setSaving(true); setMessage(null);
    try {
      await saveArtworkPrice(artworkId, value);
      setLoaded({ mode: value.mode, value });
      setMessage({ text: value.mode === 'custom' ? 'Custom price saved.' : 'This artwork now follows the default price.' });
      onSaved?.();
    } catch (err) {
      setMessage({ text: err.message, error: true });
    } finally { setSaving(false); }
  };

  if (!loaded) return message ? <ErrorNote role="alert">{message.text}</ErrorNote> : <Note>Loading price…</Note>;
  return (
    <>
      <PriceFields value={value} onChange={(v) => { setValue(v); setMessage(null); }} disabled={saving} idPrefix={`edit-${artworkId}`} />
      <Save type="button" onClick={save} disabled={saving || !dirty || !!problem}>{saving ? 'Saving…' : 'Save price'}</Save>
      {message && (message.error ? <ErrorNote role="alert">{message.text}</ErrorNote> : <Note role="status">{message.text}</Note>)}
    </>
  );
};

export default ArtworkPriceEditor;
