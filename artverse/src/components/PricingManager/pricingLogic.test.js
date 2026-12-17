import test from 'node:test';
import assert from 'node:assert/strict';
import { percentChange, formatPercent, draftFrom, draftToRegions, draftProblem, reviewRows, isPrice } from './pricingLogic.js';

const defs = [{ id: 'IN', name: 'India', symbol: '₹', currency: 'INR' }, { id: 'US', name: 'United States', symbol: '$', currency: 'USD' }, { id: 'OTHER', name: 'Other', symbol: '$', currency: 'USD' }];
const book = { inr: 9, regions: { US: { price: 1.99, currency: 'USD' } } };

test('percent change rounds to 2 decimals and signs the text', () => {
  assert.equal(percentChange(9, 10), 11.11);
  assert.equal(percentChange(1.99, 2.21), 11.06);
  assert.equal(percentChange(10, 7), -30);
  assert.equal(percentChange(0, 5), null);
  assert.equal(formatPercent(11.11), '+11.11%');
  assert.equal(formatPercent(-30), '-30.00%');
  assert.equal(formatPercent(null), '');
});

test('draft is made from the proposed list; regions that are not offered start empty', () => {
  const draft = draftFrom({ regions: { US: { price: 2.21, currency: 'USD' } } }, defs);
  assert.deepEqual(draft, { US: { price: '2.21', currency: 'USD' }, OTHER: { price: '', currency: 'USD' } });
});

test('draft goes to the server as typed; an emptied box means off', () => {
  assert.deepEqual(draftToRegions({ US: { price: ' 2.5 ', currency: 'USD' }, OTHER: { price: '', currency: 'USD' } }), { US: { price: '2.5', currency: 'USD' }, OTHER: '' });
});

test('draft problems are caught before asking the server', () => {
  assert.equal(draftProblem('10', { US: { price: '2.21', currency: 'USD' } }), null);
  assert.match(draftProblem('abc', {}), /India/);
  assert.match(draftProblem('10', { US: { price: '-2', currency: 'USD' } }), /US/);
  assert.equal(draftProblem('10', { US: { price: '', currency: 'USD' } }), null);
  assert.equal(isPrice('1.999'), false);
});

test('review rows show old, new and the % for each region', () => {
  const draft = { US: { price: '2.21', currency: 'USD' }, OTHER: { price: '', currency: 'USD' } };
  const rows = reviewRows(book, '10', draft, defs);
  const india = rows.find((r) => r.id === 'IN'), us = rows.find((r) => r.id === 'US'), other = rows.find((r) => r.id === 'OTHER');
  assert.deepEqual([india.old, india.newPrice, india.pct], [9, 10, 11.11]);
  assert.deepEqual([us.old, us.newPrice, us.pct], [1.99, 2.21, 11.06]);
  assert.deepEqual([other.old, other.newPrice, other.pct], [null, null, null]);
});

test('a currency change shows no misleading percentage', () => {
  const rows = reviewRows(book, '9', { US: { price: '2', currency: 'AUD' }, OTHER: { price: '', currency: 'USD' } }, defs);
  assert.equal(rows.find((r) => r.id === 'US').pct, null);
});
