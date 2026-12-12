// Run with:  npm test   (node's built in test runner, no extra packages)
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, layoutSettingsFor, LANDSCAPE_RATIO, PORTRAIT_RATIO } from './balancedLayout.js';

const L = (id) => ({ _id: `L${id}`, width: 1920, height: 1080 });
const P = (id) => ({ _id: `P${id}`, width: 1080, height: 1920 });

// Deterministic pseudo random mix so the tests do not change between runs
const mix = (count, seed) => {
  let s = seed;
  return Array.from({ length: count }, (_, i) => { s = (s * 1664525 + 1013904223) % 4294967296; return s % 100 < 50 ? L(i) : P(i); });
};

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const WIDTHS = [320, 375, 430, 600, 768, 820, 1024, 1280, 1440, 1920, 2560];

test('every artwork is placed exactly once, for any count and mix, at any width', () => {
  for (const width of WIDTHS) for (let count = 0; count <= 40; count++) for (const seed of [1, 7, 99]) {
    const items = mix(count, seed);
    const { tiles } = computeLayout(items, width);
    assert.equal(tiles.length, count, `count ${count} width ${width}`);
    assert.deepEqual(new Set(tiles.map((t) => t.artwork._id)), new Set(items.map((a) => a._id)));
  }
});

test('tiles stay inside the container and never overlap', () => {
  for (const width of WIDTHS) for (const count of [1, 2, 3, 5, 6, 7, 9, 11, 12, 13, 24]) for (const seed of [1, 7, 99]) {
    const { tiles, height } = computeLayout(mix(count, seed), width);
    for (const t of tiles) {
      assert.ok(t.x >= 0 && t.x + t.width <= width, `x out of range (${t.x}+${t.width} > ${width})`);
      assert.ok(t.y >= 0 && t.y + t.height <= height, 'y out of range');
      assert.ok(t.width > 0 && t.height > 0);
    }
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++)
      assert.ok(!overlaps(tiles[i], tiles[j]), `tiles ${i} and ${j} overlap`);
  }
});

test('no distortion: every tile keeps the shape of its artwork', () => {
  for (const width of [375, 768, 1440]) for (const count of [1, 4, 7, 12]) {
    const { tiles } = computeLayout(mix(count, 5), width);
    for (const t of tiles) {
      const want = t.artwork.width / t.artwork.height;
      assert.ok(Math.abs(t.width / t.height / want - 1) < 0.03, `${t.artwork._id} ${t.width}x${t.height}`);
    }
  }
  // An artwork that is neither 16:9 nor 9:16 keeps its own shape too
  const odd = { _id: 'odd', width: 1000, height: 1500 };
  const [tile] = computeLayout([odd], 1200).tiles;
  assert.ok(Math.abs(tile.width / tile.height - 1000 / 1500) < 0.01);
});

test('two landscapes are stacked and together are as tall as a portrait beside them', () => {
  const items = [P(1), L(1), L(2), P(2)];
  const { tiles } = computeLayout(items, 1440);
  const byId = Object.fromEntries(tiles.map((t) => [t.artwork._id, t]));
  const { gap } = layoutSettingsFor(1440);
  assert.equal(byId.L1.x, byId.L2.x, 'stacked tiles share a column');
  assert.equal(byId.L1.width, byId.L2.width);
  assert.equal(byId.L2.y, byId.L1.y + byId.L1.height + gap);
  const stackHeight = byId.L2.y + byId.L2.height - byId.L1.y;
  assert.ok(Math.abs(stackHeight - byId.P1.height) <= 1, `stack ${stackHeight} vs portrait ${byId.P1.height}`);
  assert.equal(byId.P1.y, byId.L1.y);
});

test('an even number of landscapes is fully paired, an odd number leaves exactly one on its own', () => {
  const stacked = (n) => {
    const { tiles } = computeLayout(Array.from({ length: n }, (_, i) => L(i)), 1280);
    const columns = new Map();
    tiles.forEach((t) => columns.set(`${t.x}:${t.y - (t.height + 16) * 0}`, 1));
    const sameColumn = new Map();
    for (const t of tiles) sameColumn.set(t.x, (sameColumn.get(t.x) || 0) + 1);
    return [...sameColumn.values()].filter((c) => c === 2).length;
  };
  assert.equal(stacked(4), 2);
  assert.equal(stacked(6), 3);
  assert.equal(stacked(7), 3); // 3 stacks and one single landscape
  assert.equal(stacked(1), 0);
});

test('full rows fill the width exactly and every row is centred, never pushed to the right', () => {
  for (const width of WIDTHS) for (const count of [3, 5, 7, 9, 12, 13, 17, 25]) for (const seed of [2, 11, 42]) {
    const { rows } = computeLayout(mix(count, seed), width);
    rows.forEach((row, index) => {
      assert.ok(Math.abs(row.left - row.right) <= 2, `row ${index} off centre: left ${row.left}, right ${row.right} (width ${width}, count ${count})`);
      if (index < rows.length - 1) assert.ok(row.left + row.right <= 1, `row ${index} does not fill the width: ${row.left}/${row.right}`);
    });
  }
});

test('rows stay close to the target height, so the layout is balanced', () => {
  for (const width of [768, 1024, 1440, 1920]) for (const count of [12, 13, 24]) for (const seed of [3, 8, 21]) {
    const { targetHeight } = layoutSettingsFor(width);
    const { rows } = computeLayout(mix(count, seed), width);
    rows.slice(0, -1).forEach((row) => assert.ok(row.height >= targetHeight * 0.6 && row.height <= targetHeight * 1.5, `row height ${row.height} at width ${width}`));
  }
});

test('a short last row is centred and not blown up', () => {
  const { tiles } = computeLayout([P(1)], 1440);
  const [t] = tiles;
  assert.ok(t.height <= 360 * 1.1);
  assert.ok(Math.abs(t.x - (1440 - t.width - t.x)) <= 1);
});

test('empty input, bad input and an unmeasured container are safe', () => {
  assert.deepEqual(computeLayout([], 1000), { height: 0, tiles: [], rows: [] });
  assert.deepEqual(computeLayout(null, 1000), { height: 0, tiles: [], rows: [] });
  assert.deepEqual(computeLayout([L(1)], 0), { height: 0, tiles: [], rows: [] });
  const noSize = computeLayout([{ _id: 'x' }], 800).tiles[0]; // size missing: the old 3:4 default
  assert.ok(Math.abs(noSize.width / noSize.height - 0.75) < 0.01);
});

test('the ratios used are the promised ones', () => {
  assert.equal(LANDSCAPE_RATIO, 16 / 9);
  assert.equal(PORTRAIT_RATIO, 9 / 16);
});
