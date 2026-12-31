import test from 'node:test';
import assert from 'node:assert/strict';
import { burstVectors, pickType, FIREWORK_TYPES, PALETTES, CONFETTI } from './fireworkShapes.js';

test('a ring is a true circle and a heart is symmetrical and points up', () => {
  const ring = burstVectors('ring', 40);
  ring.forEach(([x, y]) => assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9));
  const heart = burstVectors('heart', 64);
  const top = Math.min(...heart.map((v) => v[1])), bottom = Math.max(...heart.map((v) => v[1]));
  assert.ok(Math.abs(top) < Math.abs(bottom) + 1, 'the point of the heart is at the bottom');
  const left = Math.min(...heart.map((v) => v[0])), right = Math.max(...heart.map((v) => v[0]));
  assert.ok(Math.abs(left + right) < 0.05, 'symmetrical');
  assert.ok(Math.abs(bottom) > Math.abs(top), 'the tip is lower than the lobes are high');
});

test('a sphere shell never goes past full speed', () => {
  burstVectors('sphere', 500).forEach(([x, y]) => assert.ok(Math.hypot(x, y) <= 1 + 1e-9));
});

test('every firework type can be picked and palettes are well formed', () => {
  const seen = new Set();
  for (let i = 0; i <= 1000; i++) seen.add(pickType(i / 1000.0001));
  FIREWORK_TYPES.forEach((t) => assert.ok(seen.has(t), `${t} is reachable`));
  PALETTES.forEach((p) => p.forEach((c) => assert.match(c, /^#[0-9a-f]{6}$/i)));
  CONFETTI.forEach((p) => assert.equal(p.length, 2));
});
