// Admin > Pricing. The global premium price list, stored in the database (not in Render's environment variables).
//
//   1. Change the India (INR) price. If it differs from the current one the screen asks:
//      "Would you like to apply the proportional price increase to all regions, or customize regional prices manually?"
//   2. Either choice leads to the same REVIEW table: old price, new price (every box editable) and % change.
//   3. Nothing is saved until "Confirm and apply" is pressed. The server checks every price again and refuses stale screens.
// New prices apply to new orders only. Payments already made keep the amount and currency they were made with.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchPricingAdmin, previewPricing, savePricing } from '../../api';
import { formatMoney } from '../../context/PricingContext';
import { draftFrom, draftToRegions, draftProblem, reviewRows, formatPercent, isPrice } from './pricingLogic';
import { Wrap, H, P, Err, Ok, TableWrap, Table, Change, Field, CurrencySelect, Row, Btn, Question, History } from './styledComponents';
import { Spinner } from '../../styles/shared';

const PricingManager = () => {
  const [view, setView] = useState(null);       // what the server has: { book, version, regions, currencies, history }
  const [loadError, setLoadError] = useState(null);
  const [inr, setInr] = useState('');
  const [step, setStep] = useState('edit');     // edit | choose | review
  const [mode, setMode] = useState(null);       // proportional | manual
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  const load = useCallback(() => {
    setLoadError(null);
    return fetchPricingAdmin()
      .then((v) => { setView(v); setInr(String(v.book.inr)); })
      .catch((e) => setLoadError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const defs = view?.regions || [];
  const changed = view && isPrice(inr) && Number(inr) !== view.book.inr;

  const startReview = async (chosen) => {
    setBusy(true); setError(null);
    try {
      const answer = await previewPricing({ inr, mode: chosen });
      setMode(chosen);
      setDraft(draftFrom(answer.proposed, defs));
      setStep('review');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const cancel = () => { setStep('edit'); setMode(null); setError(null); if (view) setInr(String(view.book.inr)); };

  const confirm = async () => {
    const problem = draftProblem(inr, draft);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      // The server validates the exact list that was reviewed and answers with the cleaned version, which is what is saved
      const checked = await previewPricing({ inr, mode, regions: draftToRegions(draft) });
      const saved = await savePricing({ inr: checked.proposed.inr, regions: checked.proposed.regions, mode, expectedVersion: view.version });
      setView(saved); setInr(String(saved.book.inr));
      setStep('edit'); setMode(null);
      setDone('The new prices are saved. They apply to new orders from now on.');
    } catch (e) {
      setError(e.code === 'VERSION_CONFLICT' || e.status === 409 ? `${e.message} Your changes were not saved.` : e.message);
      if (e.status === 409) await load();
    } finally { setBusy(false); }
  };

  const rows = useMemo(() => (view && step === 'review' ? reviewRows(view.book, inr, draft, defs) : []), [view, step, inr, draft, defs]);

  if (loadError) return <Wrap><Err role="alert">{loadError}</Err><Row><Btn onClick={load}>Try again</Btn></Row></Wrap>;
  if (!view) return <Wrap><Row><Spinner /><P>Loading prices…</P></Row></Wrap>;

  const money = (amount, currency) => (amount === null || amount === undefined ? '—' : formatMoney(amount, currency));

  return (
    <Wrap>
      <div>
        <H>Premium prices</H>
        <P>These are the default prices of Premium artworks. An artwork can have its own price instead (set it when uploading or in the artwork's edit window). Prices here apply to new orders only. Past payments keep their original amount and currency.</P>
      </div>

      {step !== 'review' && (
        <>
          <TableWrap>
            <Table>
              <thead><tr><th>Region</th><th>Currency</th><th className="num">Price now</th></tr></thead>
              <tbody>
                {defs.map((d) => {
                  const entry = d.id === 'IN' ? { price: view.book.inr, currency: 'INR' } : view.book.regions[d.id];
                  return (
                    <tr key={d.id}>
                      <td>{d.name}</td>
                      <td>{entry ? entry.currency : '—'}</td>
                      <td className="num">{entry ? money(entry.price, entry.currency) : <P as="span">Not offered (visitors pay the India price)</P>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>

          <div>
            <H>Change the India price</H>
            <Row style={{ marginTop: '0.6rem' }}>
              <span aria-hidden="true">₹</span>
              <Field aria-label="India base price in rupees" inputMode="decimal" value={inr} onChange={(e) => { setInr(e.target.value); setDone(null); setError(null); setStep('edit'); }} disabled={busy} />
              <Btn onClick={() => { setError(null); setDone(null); setStep('choose'); }} disabled={!changed || busy}>Continue</Btn>
              <Btn onClick={() => startReview('manual')} disabled={busy || !isPrice(inr)}>Edit regional prices only</Btn>
            </Row>
            {inr !== '' && !isPrice(inr) && <Err role="alert">Enter a price above 0 with at most 2 decimals.</Err>}
          </div>
        </>
      )}

      {step === 'choose' && (
        <Question role="group" aria-label="How should the other regions change?">
          <strong>Would you like to apply the proportional price increase to all regions, or customize regional prices manually?</strong>
          <P>India changes from {money(view.book.inr, 'INR')} to {money(Number(inr), 'INR')}. Proportional means each regional price is multiplied by {(Number(inr) / view.book.inr).toFixed(4)} (new INR ÷ old INR). It is not a currency conversion. You can still edit any price before confirming.</P>
          <Row>
            <Btn $primary onClick={() => startReview('proportional')} disabled={busy}>{busy ? <Spinner /> : 'Automatically calculate proportional prices'}</Btn>
            <Btn onClick={() => startReview('manual')} disabled={busy}>Manually customize regional prices</Btn>
            <Btn onClick={cancel} disabled={busy}>Cancel</Btn>
          </Row>
        </Question>
      )}

      {step === 'review' && (
        <div>
          <H>Review the new prices ({mode === 'proportional' ? 'proportional' : 'manual'})</H>
          <P>Nothing is saved yet. Change any price in the "New price" column. Empty a regional box to stop offering that region (its visitors then pay the India price).</P>
          <TableWrap style={{ marginTop: '0.7rem' }}>
            <Table>
              <thead><tr><th>Region</th><th className="num">Old price</th><th>New price</th><th className="num">Change</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td className="num">{money(r.old, r.oldCurrency)}</td>
                    <td>
                      <Row style={{ flexWrap: 'nowrap', gap: '0.4rem' }}>
                        <span aria-hidden="true">{r.symbol}</span>
                        {r.isIndia
                          ? <strong>{r.newText}</strong>
                          : <Field aria-label={`New ${r.name} price`} inputMode="decimal" value={r.newText} disabled={busy} placeholder="Not offered"
                              onChange={(e) => setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], price: e.target.value } }))} />}
                        {!r.isIndia && defs.find((d) => d.id === r.id)?.currencyEditable && (
                          <CurrencySelect aria-label={`${r.name} currency`} value={r.currency} disabled={busy}
                            onChange={(e) => setDraft((d) => ({ ...d, [r.id]: { ...d[r.id], currency: e.target.value } }))}>
                            {view.currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                          </CurrencySelect>
                        )}
                      </Row>
                    </td>
                    <td className="num"><Change $dir={r.pct}>{r.pct === null ? (r.newPrice === null ? 'Not offered' : 'New') : formatPercent(r.pct)}</Change></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
          <Row style={{ marginTop: '1rem' }}>
            <Btn $primary onClick={confirm} disabled={busy}>{busy ? <Spinner /> : 'Confirm and apply'}</Btn>
            <Btn onClick={cancel} disabled={busy}>Cancel, change nothing</Btn>
          </Row>
        </div>
      )}

      {error && <Err role="alert">{error}</Err>}
      {done && <Ok role="status">{done}</Ok>}

      {view.history?.length > 0 && (
        <div>
          <H>Recent changes</H>
          <History>
            {view.history.map((h, i) => (
              <li key={i}>{new Date(h.at).toLocaleString()} · India {money(h.from.inr, 'INR')} → {money(h.to.inr, 'INR')} · {h.mode}</li>
            ))}
          </History>
        </div>
      )}
    </Wrap>
  );
};

export default PricingManager;
