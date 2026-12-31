import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePreview, pickTheme } from './previewLogic.js';
import { ACTIVE_THEME } from './themeConfig.js';

test('the live theme is New Year', () => assert.equal(ACTIVE_THEME, 'newyear'));

test('in production the preview never applies, whatever the address or storage say', () => {
  assert.deepEqual(resolvePreview({ isDev: false, search: '?theme=newyear', stored: 'newyear' }), { theme: null, store: undefined });
  assert.equal(pickTheme(null, ACTIVE_THEME), 'newyear');
});

test('in development ?theme= picks a theme and remembers it', () => {
  for (const id of ['default', 'christmas', 'newyear']) {
    assert.deepEqual(resolvePreview({ isDev: true, search: `?theme=${id}` }), { theme: id, store: id });
  }
});

test('the remembered theme is used when the address has none; reset clears it; junk is ignored', () => {
  assert.deepEqual(resolvePreview({ isDev: true, search: '', stored: 'newyear' }), { theme: 'newyear', store: undefined });
  assert.deepEqual(resolvePreview({ isDev: true, search: '?theme=reset', stored: 'newyear' }), { theme: null, store: null });
  assert.deepEqual(resolvePreview({ isDev: true, search: '?theme=hacker', stored: null }), { theme: null, store: undefined });
  assert.deepEqual(resolvePreview({ isDev: true, search: '', stored: 'bogus' }), { theme: null, store: undefined });
});

test('default can be previewed (it shows no decorations at all)', () => {
  assert.equal(pickTheme('default', 'christmas'), 'default');
  assert.equal(pickTheme(null, 'christmas'), 'christmas');
});
