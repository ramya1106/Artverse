import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanParams, searchTermFor, trackEvent, artworkParams } from './analytics.js';

test('only plain, short values are sent', () => {
  assert.deepEqual(cleanParams({ a: 'x', b: 2, c: true, d: '', e: null, f: { nested: 1 }, g: NaN, h: undefined }), { a: 'x', b: 2, c: true });
  assert.equal(cleanParams({ t: 'a'.repeat(300) }).t.length, 100);
});

test('search words are lower case, short, and never an email address', () => {
  assert.equal(searchTermFor('  Dark ANIME  '), 'dark anime');
  assert.equal(searchTermFor('me@example.com'), null);
  assert.equal(searchTermFor('   '), null);
  assert.equal(searchTermFor('x'.repeat(200)).length, 80);
});

test('events go into the dataLayer, and a broken page never throws', () => {
  globalThis.window = { dataLayer: [] };
  trackEvent('view_artwork', artworkParams({ _id: '1', title: 'Sky', category: 'Top', device: 'Mobile', email: 'a@b.c' }));
  assert.deepEqual(window.dataLayer[0], { event: 'view_artwork', item_id: '1', item_name: 'Sky', item_category: 'Top', device: 'Mobile' });
  delete globalThis.window;
  assert.doesNotThrow(() => trackEvent('x'));
});

test('index.html has exactly one GTM container (the new one) and no direct Google tag', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.equal(html.split('GTM-K87X8XLB').length - 1, 2); // the head script and the noscript iframe
  assert.ok(!html.includes('GTM-P2T4N7FR'));
  assert.ok(!/gtag\(|G-4C2P9F7B1Q|googletagmanager\.com\/gtag/.test(html));
  assert.ok(/<body>\s*<!-- Google Tag Manager \(noscript\) -->\s*<noscript><iframe/.test(html));
});
