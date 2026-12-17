import test from 'node:test';
import assert from 'node:assert/strict';
import { artworkPath, artworkUrl, shareArtwork, copyText } from './shareLink.js';

const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const ART = { _id: 'a'.repeat(24), ref: `sunset-${'a'.repeat(24)}`, title: 'Sunset' };

test('the link is the one permanent /artwork/<ref> address, id as fallback', () => {
  assert.equal(artworkPath(ART), `/artwork/sunset-${'a'.repeat(24)}`);
  assert.equal(artworkPath({ _id: 'b'.repeat(24) }), `/artwork/${'b'.repeat(24)}`);
  assert.equal(artworkUrl(ART, 'https://artverse.example'), `https://artverse.example/artwork/sunset-${'a'.repeat(24)}`);
});

test('native share is used when the browser has it', async () => {
  const calls = [];
  set('navigator', { share: async (d) => { calls.push(d); } });
  const r = await shareArtwork(ART, 'https://x.test');
  assert.equal(r.status, 'shared');
  assert.equal(calls[0].url, `https://x.test/artwork/${ART.ref}`);
  assert.match(calls[0].title, /Sunset/);
});

test('closing the share sheet is not an error and does not copy', async () => {
  let copied = false;
  set('navigator', { share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }, clipboard: { writeText: async () => { copied = true; } } });
  assert.equal((await shareArtwork(ART, 'https://x.test')).status, 'cancelled');
  assert.equal(copied, false);
});

test('without native share the link is copied', async () => {
  let text;
  set('navigator', { clipboard: { writeText: async (t) => { text = t; } } });
  const r = await shareArtwork(ART, 'https://x.test');
  assert.equal(r.status, 'copied');
  assert.equal(text, `https://x.test/artwork/${ART.ref}`);
});

test('a share sheet that fails for another reason falls back to copying', async () => {
  let text;
  set('navigator', { share: async () => { throw Object.assign(new Error('nope'), { name: 'NotAllowedError' }); }, clipboard: { writeText: async (t) => { text = t; } } });
  assert.equal((await shareArtwork(ART, 'https://x.test')).status, 'copied');
  assert.ok(text);
});

test('if even copying is refused the caller gets the link to show', async () => {
  set('navigator', { clipboard: { writeText: async () => { throw new Error('denied'); } } });
  set('document', { createElement: () => { throw new Error('no dom'); } });
  const r = await shareArtwork(ART, 'https://x.test');
  assert.equal(r.status, 'manual');
  assert.equal(r.url, `https://x.test/artwork/${ART.ref}`);
  assert.equal(await copyText('x'), false);
});
