// "Use default premium price" / "Set custom premium price (INR)" for ONE artwork, used by the upload form and by the
// artwork edit window. The server calculates the suggested regional prices (custom INR / default INR, applied to the default
// regional prices), this component only shows them. The admin can accept them or type a different price for any region.
// Nothing is saved here: the parent sends the value with the upload or with its own Save button.
import { useEffect, useState } from 'react';
import { suggestArtworkPrices } from '../../api';
import { isPriceText, overridesFrom, tableRows, setOverride, priceValueError } from './priceLogic';
import { Box, Choice, Field, Row, Prefix, Link, Note, ErrorNote } from './styledComponents';

const PriceFields = ({ value, onChange, disabled = false, idPrefix = 'price' }) => {
  const [rows, setRows] = useState(null);       // the server's suggestion for value.inr
  const [multiplier, setMultiplier] = useState(null);
  const [error, setError] = useState(null);
  const custom = value.mode === 'custom';

  // Ask the server for the suggestion whenever a valid INR price is typed (after a short pause)
  useEffect(() => {
    if (!custom || !isPriceText(value.inr)) { setRows(null); setMultiplier(null); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      suggestArtworkPrices(value.inr.trim(), { signal: controller.signal })
        .then((answer) => { setRows(answer.rows); setMultiplier(answer.multiplier); setError(null); })
        .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [custom, value.inr]);

  const table = rows ? tableRows(rows, value.overrides) : [];
  const problem = custom ? priceValueError(value) : null;

  return (
    <Box disabled={disabled}>
      <legend>Premium price</legend>
      <Choice>
        <input type="radio" name={`${idPrefix}-mode`} checked={!custom} onChange={() => onChange({ ...value, mode: 'default' })} />
        Use default premium price
      </Choice>
      <Choice>
        <input type="radio" name={`${idPrefix}-mode`} checked={custom} onChange={() => onChange({ ...value, mode: 'custom' })} />
        Set custom premium price
      </Choice>

      {custom && (
        <>
          <Prefix>
            ₹
            <Field
              id={`${idPrefix}-inr`} inputMode="decimal" placeholder="Price in INR, e.g. 20" aria-label="Custom price in rupees"
              value={value.inr} onChange={(e) => onChange({ ...value, inr: e.target.value })} disabled={disabled}
            />
          </Prefix>
          {problem && value.inr !== '' && <ErrorNote role="alert">{problem}</ErrorNote>}
          {multiplier && <Note>Multiplier {multiplier.toFixed(2)}× the default price. Suggested regional prices below, change any of them if you like.</Note>}
          {table.map((r) => (
            <Row key={r.id}>
              <span>{r.name}</span>
              <Prefix>
                {r.symbol}
                <Field
                  aria-label={`${r.name} price in ${r.currency}`} inputMode="decimal" value={r.shown} disabled={disabled}
                  onChange={(e) => onChange({ ...value, overrides: setOverride(value.overrides, r.id, e.target.value, r.suggested) })}
                />
              </Prefix>
              {r.edited ? <Link type="button" onClick={() => onChange({ ...value, overrides: setOverride(value.overrides, r.id, '', r.suggested) })}>Use {r.suggested}</Link> : <span />}
            </Row>
          ))}
          {error && <ErrorNote role="alert">{error}</ErrorNote>}
        </>
      )}
      {!custom && <Note>This artwork follows the global prices (Admin → Pricing), now and after any later change.</Note>}
    </Box>
  );
};

export { overridesFrom };
export default PriceFields;
