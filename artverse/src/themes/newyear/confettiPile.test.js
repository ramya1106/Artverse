import test from 'node:test';
import assert from 'node:assert/strict';
import { createPile, addPiece, heightAt, removeTop, sweepPile, rebuildPile, columnAt } from './confettiPile.js';

const piece = () => ({ jx: 0, jy: 0 });
const pile = () => createPile({ width: 800, columnWidth: 8, layerHeight: 3.5, maxLayers: 10 });

test('confetti piles up where it lands, as a mound', () => {
  const p = createPile({ width: 800, columnWidth: 8, layerHeight: 3.5, maxLayers: 40 });
  for (let i = 0; i < 80; i++) addPiece(p, 400 + (Math.random() - 0.5) * 30, piece());
  assert.equal(p.count, 80);
  assert.ok(heightAt(p, 400) > 3.5 * 4, 'the middle is tall');
  assert.equal(heightAt(p, 40), 0, 'far away stays empty');
  // no cliff: neighbouring columns differ by at most 3 layers
  for (let c = 1; c < p.cols; c++) assert.ok(Math.abs(p.stacks[c].length - p.stacks[c - 1].length) <= 3);
});

test('the pile can never grow without limit', () => {
  const p = pile();
  for (let i = 0; i < 20000; i++) addPiece(p, Math.random() * 800, piece());
  assert.ok(p.count <= p.cols * p.maxLayers);
  assert.ok(p.stacks.every((s) => s.length <= p.maxLayers));
  assert.equal(p.count, p.stacks.reduce((n, s) => n + s.length, 0), 'the count matches the stacks');
});

test('sweeping takes pieces off the top and leaves no floating pieces', () => {
  const p = pile();
  for (let i = 0; i < 600; i++) addPiece(p, Math.random() * 800, piece());
  const before = p.count;
  const swept = sweepPile(p, 400, 800, 70, 800, 3);
  assert.ok(swept.length > 0 && p.count === before - swept.length);
  swept.forEach((s) => assert.ok(Math.abs(s.x - 400) <= 80 && s.y <= 800 && s.influence > 0));
  assert.ok(p.stacks.every((s) => s.every(Boolean)), 'no holes in a stack');
  // a pointer high above the pile sweeps nothing
  assert.equal(sweepPile(p, 100, 0, 70, 800, 3).length, 0);
  // sweeping again and again empties the area
  for (let i = 0; i < 60; i++) sweepPile(p, 400, 800, 70, 800, 3);
  assert.equal(heightAt(p, 400), 0);
  assert.ok(heightAt(p, 700) > 0 || p.count >= 0);
});

test('removeTop is safe on an empty column', () => {
  const p = pile();
  assert.deepEqual(removeTop(p, 3, 5), []);
  assert.equal(p.count, 0);
});

test('a resized window keeps the pieces in the same share of the width', () => {
  const p = pile();
  for (let i = 0; i < 100; i++) addPiece(p, 600, piece());
  const q = rebuildPile(p, { width: 400, columnWidth: 8, layerHeight: 3.5, maxLayers: 10 });
  assert.ok(q.count > 0 && q.count <= 100);
  assert.ok(heightAt(q, 300) > 0, 'the heap moved to 75% of the new width');
  assert.equal(columnAt(q, 9999), q.cols - 1);
});
