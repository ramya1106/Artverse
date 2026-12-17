import test from 'node:test';
import assert from 'node:assert/strict';
import { isPriceText, priceValueError, overridesFrom, tableRows, setOverride } from './priceLogic.js';

test('price text: positive numbers with at most 2 decimals', () => {
  for (const ok of ['20', '19.99', '0.5', ' 7 ']) assert.equal(isPriceText(ok), true, ok);
  for (const bad of ['', '0', '-1', '1.999', 'abc', '1e3', '1,5']) assert.equal(isPriceText(bad), false, bad);
});

test('default mode is always valid; custom needs a good INR and good overrides', () => {
  assert.equal(priceValueError({ mode: 'default', inr: 'junk' }), null);
  assert.match(priceValueError({ mode: 'custom', inr: '' }), /rupees/);
  assert.equal(priceValueError({ mode: 'custom', inr: '20', overrides: { US: '4.42' } }), null);
  assert.match(priceValueError({ mode: 'custom', inr: '20', overrides: { US: 'x' } }), /US/);
});

test('stored prices that differ from the suggestion become overrides', () => {
  const suggested = { regions: { US: { price: 4.42 }, GB: { price: 4.42 } } };
  const custom = { regions: { US: { price: 4.42 }, GB: { price: 5 } } };
  assert.deepEqual(overridesFrom(custom, suggested), { GB: '5.00' });
});

test('table rows skip India and switched-off regions and mark edited rows', () => {
  const rows = [{ id: 'IN', new: 20 }, { id: 'US', name: 'United States', symbol: '$', currency: 'USD', new: 4.42 }, { id: 'GB', new: null }];
  const t = tableRows(rows, { US: '5.00' });
  assert.equal(t.length, 1);
  assert.deepEqual([t[0].shown, t[0].suggested, t[0].edited], ['5.00', '4.42', true]);
});

test('typing the suggested price again, or clearing the box, removes the override', () => {
  assert.deepEqual(setOverride({}, 'US', '5.00', '4.42'), { US: '5.00' });
  assert.deepEqual(setOverride({ US: '5.00' }, 'US', '4.42', '4.42'), {});
  assert.deepEqual(setOverride({ US: '5.00' }, 'US', '', '4.42'), {});
});
