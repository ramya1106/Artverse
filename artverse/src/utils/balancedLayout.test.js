// Run with:  npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, layoutSettingsFor, LANDSCAPE_RATIO, PORTRAIT_RATIO } from './balancedLayout.js';

const L = (id) => ({ id, width: 1920, height: 1080 });
const P = (id) => ({ id, width: 1080, height: 1920 });
const O = (id) => ({ id, width: 2340, height: 1000 });
const S = (id) => ({ id, width: 1000, height: 1000 });
const make = (count, pick) => Array.from({ length: count }, (_, i) => pick(i)(i));
const mixes = {
  landscape: (n) => make(n, () => L),
  portrait: (n) => make(n, () => P),
  mixed: (n) => make(n, (i) => [L, O, P, S, L, L, P][i % 7]),
};
const WIDTHS = [320, 390, 539, 540, 768, 959, 960, 1280, 1440, 1920, 2560];
const byRow = (tiles) => { const rows = {}; tiles.forEach((t) => (rows[t.row] ??= []).push(t)); return Object.values(rows); };

test('every artwork is placed exactly once, in upload order, at any width', () => {
  for (const w of WIDTHS) for (const make_ of Object.values(mixes)) for (const n of [1, 2, 3, 5, 8, 23]) {
    const art = make_(n);
    const { tiles } = computeLayout(art, w);
    assert.equal(tiles.length, n);
    assert.deepEqual(tiles.map((t) => t.artwork.id).sort((a, b) => a - b), art.map((a) => a.id).sort((a, b) => a - b));
  }
});

test('tiles stay inside the container and never overlap', () => {
  for (const w of WIDTHS) for (const make_ of Object.values(mixes)) {
    const { tiles, height } = computeLayout(make_(23), w);
    for (const t of tiles) assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.width <= w && t.y + t.height <= height + 1, `outside at ${w}`);
    for (let a = 0; a < tiles.length; a++) for (let b = a + 1; b < tiles.length; b++) {
      const p = tiles[a], q = tiles[b];
      assert.ok(p.x + p.width <= q.x || q.x + q.width <= p.x || p.y + p.height <= q.y || q.y + q.height <= p.y, `overlap at ${w}`);
    }
  }
});

test('no distortion: every tile keeps the shape of its artwork', () => {
  for (const w of WIDTHS) for (const make_ of Object.values(mixes)) {
    for (const t of computeLayout(make_(23), w).tiles) {
      const shape = t.artwork.width / t.artwork.height;
      if (t.height < 40) continue;
      assert.ok(Math.abs(t.width / t.height / shape - 1) < 0.03, `distorted at ${w}`);
    }
  }
});

test('phone: always 2 per row, for landscape and portrait alike', () => {
  for (const w of [320, 390, 539]) for (const make_ of Object.values(mixes)) {
    const { tiles } = computeLayout(make_(23), w);
    const xs = new Set(tiles.map((t) => t.x));
    assert.equal(xs.size, 2, `exactly two columns at ${w}`);
    const colWidth = tiles[0].width;
    assert.ok(tiles.every((t) => t.width === colWidth));
    assert.ok(colWidth >= (w - 12) / 2 - 1, 'pictures use half the width each');
  }
});

test('laptop: 3 or 4 landscapes per full row, up to 6 portraits', () => {
  for (const w of [960, 1280, 1440, 1920, 2560]) {
    const rows = byRow(computeLayout(mixes.landscape(23), w).tiles);
    rows.slice(0, -1).forEach((r) => assert.ok(r.length >= 3 && r.length <= 4, `landscape row of ${r.length} at ${w}`));
    assert.ok(rows.at(-1).length <= 4);
    const prows = byRow(computeLayout(mixes.portrait(23), w).tiles);
    prows.slice(0, -1).forEach((r) => assert.ok(r.length >= 3 && r.length <= 6, `portrait row of ${r.length} at ${w}`));
    assert.ok(prows.some((r) => r.length >= 5), 'portraits use rows of 5 or 6');
    const mrows = byRow(computeLayout(mixes.mixed(40), w).tiles);
    mrows.forEach((r) => { if (r.some((t) => t.artwork.width >= t.artwork.height)) assert.ok(r.length <= 4, `wide row of ${r.length}`); else assert.ok(r.length <= 6); });
  }
});

test('tablet: at most 3 per row with a landscape, 4 portraits', () => {
  for (const w of [540, 768, 959]) {
    byRow(computeLayout(mixes.landscape(23), w).tiles).forEach((r) => assert.ok(r.length <= 3));
    byRow(computeLayout(mixes.portrait(23), w).tiles).forEach((r) => assert.ok(r.length <= 4));
  }
});

test('full rows fill the width and no picture is tiny or huge on laptop', () => {
  for (const w of [1280, 1440, 1920]) for (const make_ of Object.values(mixes)) {
    const rows = byRow(computeLayout(make_(40), w).tiles);
    rows.slice(0, -1).forEach((r) => {
      const right = Math.max(...r.map((t) => t.x + t.width));
      assert.equal(right, w, 'row ends flush');
      assert.equal(Math.min(...r.map((t) => t.x)), 0);
    });
    for (const t of computeLayout(make_(40), w).tiles) {
      assert.ok(t.width >= w * 0.08, `tile too small at ${w}`);
      assert.ok(t.width <= w * 0.52, `tile too big at ${w}`);
    }
  }
});

test('a wide 2.3:1 picture never takes most of the row and no neighbour is squeezed', () => {
  const art = [O(1), L(2), L(3), L(4), O(5), L(6), L(7), L(8)];
  for (const w of [1280, 1920]) for (const t of computeLayout(art, w).tiles) {
    assert.ok(t.width / w < 0.5 && t.width / w > 0.15, `tile share ${(t.width / w).toFixed(2)} at ${w}`);
  }
});

test('a short last row is centred and not blown up', () => {
  for (const w of [1280, 1920]) {
    const { tiles, rows } = computeLayout(mixes.landscape(10), w);
    const last = rows.at(-1), settings = layoutSettingsFor(w);
    assert.ok(last.height <= settings.wideHeight * 1.1 + 1);
    assert.ok(Math.abs(last.left - last.right) <= 1);
    assert.equal(tiles.length, 10);
  }
});

test('empty input, bad input and an unmeasured container are safe', () => {
  assert.deepEqual(computeLayout([], 1000), { height: 0, tiles: [], rows: [] });
  assert.deepEqual(computeLayout(null, 1000), { height: 0, tiles: [], rows: [] });
  assert.equal(computeLayout([L(1)], 0).tiles.length, 0);
  const odd = computeLayout([{ id: 1 }, { id: 2, width: 0, height: 0 }, null], 800);
  assert.equal(odd.tiles.length, 2);
  assert.ok(odd.tiles.every((t) => Number.isFinite(t.width) && t.width > 0 && t.height > 0));
});

test('the ratios used are the promised ones', () => {
  assert.equal(LANDSCAPE_RATIO, 16 / 9);
  assert.equal(PORTRAIT_RATIO, 9 / 16);
});

test('exactPerRow (Mobile filter on laptop): every full row has exactly 6, whatever the shapes', () => {
  for (const w of [960, 1280, 1440, 1920]) for (const make_ of Object.values(mixes)) for (const n of [5, 12, 23, 40]) {
    const rows = byRow(computeLayout(make_(n), w, { ...layoutSettingsFor(w), exactPerRow: 6 }).tiles);
    rows.slice(0, -1).forEach((r) => assert.equal(r.length, 6));
    assert.ok(rows.at(-1).length <= 6);
    rows.slice(0, -1).forEach((r) => assert.equal(Math.max(...r.map((t) => t.x + t.width)), w));
  }
});
