import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLatestLayout } from './latestLayout.js';

const mixes = [
  (i) => ({ id: i, width: 1920, height: 1080 }),
  (i) => ({ id: i, width: 1080, height: 1920 }),
  (i) => [{ id: i, width: 1920, height: 1080 }, { id: i, width: 1080, height: 1920 }, { id: i, width: 1000, height: 1000 }][i % 3],
];
test('Latest layout places every artwork once, inside the box, without overlap or distortion', () => {
  for (const w of [320, 390, 768, 1280, 1920]) for (const pick of mixes) for (const n of [1, 2, 3, 7, 12]) {
    const art = Array.from({ length: n }, (_, i) => pick(i));
    const { tiles, height } = computeLatestLayout(art, w);
    assert.equal(tiles.length, n);
    for (const t of tiles) {
      assert.ok(t.x >= 0 && t.x + t.width <= w && t.y + t.height <= height + 1);
      assert.ok(Math.abs(t.width / t.height / (t.artwork.width / t.artwork.height) - 1) < 0.04);
    }
    for (let a = 0; a < tiles.length; a++) for (let b = a + 1; b < tiles.length; b++) {
      const p = tiles[a], q = tiles[b];
      assert.ok(p.x + p.width <= q.x || q.x + q.width <= p.x || p.y + p.height <= q.y || q.y + q.height <= p.y);
    }
  }
});
test('Latest layout is tight: gaps of 8px or less', () => {
  const art = Array.from({ length: 6 }, (_, i) => ({ id: i, width: 1920, height: 1080 }));
  const { tiles } = computeLatestLayout(art, 1280);
  const row = tiles.filter((t) => t.row === 0 && t.y === 0).sort((a, b) => a.x - b.x);
  for (let k = 1; k < row.length; k++) assert.ok(row[k].x - (row[k - 1].x + row[k - 1].width) <= 8);
});
test('empty input is safe', () => {
  assert.deepEqual(computeLatestLayout([], 900), { height: 0, tiles: [], rows: [] });
});

test('laptop: every full row has exactly 6 columns, the last row at most 6', () => {
  const L = (id) => ({ id, width: 1920, height: 1080 }), P = (id) => ({ id, width: 1080, height: 1920 });
  for (const w of [1024, 1280, 1440, 1920]) for (const pick of [L, P, (i) => (i % 3 === 2 ? P(i) : L(i))]) for (const n of [5, 12, 20, 31]) {
    const { tiles } = computeLatestLayout(Array.from({ length: n }, (_, i) => pick(i)), w);
    const rows = {};
    tiles.forEach((t) => (rows[t.row] ??= new Set()).add(t.x));
    const counts = Object.values(rows).map((s) => s.size);
    counts.slice(0, -1).forEach((c) => assert.equal(c, 6));
    assert.ok(counts.at(-1) <= 6);
  }
});
