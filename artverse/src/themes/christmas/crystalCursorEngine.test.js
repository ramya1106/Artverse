import test from 'node:test';
import assert from 'node:assert/strict';
import { cursorSvg, cursorCss } from './crystalCursorEngine.js';

test('the cursor is a 32px six-armed crystal, not a plain shape', () => {
  const svg = cursorSvg(false);
  assert.ok(svg.includes('width="32"') && svg.includes('height="32"'));
  // six arms, each with a stem, two pairs of side branches and a forked tip: 6 x 7 line segments in the path
  const path = svg.match(/<path d="([^"]+)" stroke="#2f6fa8"/)[1];
  assert.equal((path.match(/M/g) || []).length, 6 * 7);
  assert.equal((svg.match(/<polygon/g) || []).length >= 3, true); // the hexagonal core
  assert.ok(!/NaN|undefined/.test(svg));
});

test('the arms are spread evenly: every arm tip is the same distance from the centre', () => {
  const path = cursorSvg().match(/<path d="([^"]+)" stroke="#2f6fa8"/)[1];
  const tips = [...path.matchAll(/M16\.00 16\.00 L(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Math.hypot(m[1] - 16, m[2] - 16));
  assert.equal(tips.length, 6);
  tips.forEach((d) => assert.ok(Math.abs(d - 12.8) < 0.05, `arm length ${d}`));
});

test('over links the snowflake is brighter, text fields keep their own cursor', () => {
  assert.notEqual(cursorSvg(true), cursorSvg(false));
  const css = cursorCss();
  assert.ok(css.includes(':not(input):not(textarea)'));
  assert.ok(css.includes('a, button'));
  assert.ok(css.includes('!important'));
});
