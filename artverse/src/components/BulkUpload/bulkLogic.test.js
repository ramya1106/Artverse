import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFile, addKeyword, addKeywordsFromText, removeKeyword, confirmKeyword, displayStatus, countByStatus, canApprove, canUpload,
  createItem, bulkReducer, runPool, isRetryable, backoffMs, shapeWarning, fingerprintOf,
} from './bulkLogic.js';

const file = (over = {}) => ({ name: 'a.jpg', type: 'image/jpeg', size: 1000, lastModified: 1, ...over });
const item = (id, over = {}) => ({ ...createItem({ id, file: file({ name: id }), fingerprint: id }), ...over });

test('files: only JPG, PNG and WEBP within the size limit, videos are sent to the single upload', () => {
  assert.equal(checkFile(file()), null);
  assert.equal(checkFile(file({ type: 'image/png' })), null);
  assert.equal(checkFile(file({ type: 'image/webp' })), null);
  assert.match(checkFile(file({ type: 'video/mp4' })), /Upload Post/);
  assert.match(checkFile(file({ type: 'application/pdf' })), /Only JPG/);
  assert.match(checkFile(file({ type: 'image/gif' })), /Only JPG/);
  assert.match(checkFile(file({ size: 0 })), /empty/);
  assert.match(checkFile(file({ size: 100 * 1024 * 1024 + 1 })), /up to 100 MB/);
  assert.equal(checkFile(file({ size: 100 * 1024 * 1024 })), null);
  assert.equal(fingerprintOf(file()), fingerprintOf(file()));
  assert.notEqual(fingerprintOf(file()), fingerprintOf(file({ lastModified: 2 })));
});

test('keywords: validation matches the server, duplicates ignore case, the limit is 30', () => {
  let list = [];
  list = addKeyword(list, '  iron   man ').list;
  assert.equal(list[0].text, 'Iron Man'); // the casing of the known keyword wins
  assert.equal(addKeyword(list, 'IRON MAN').error, '"Iron Man" is already added.');
  assert.ok(addKeyword(list, 'bad!word').error);
  assert.ok(addKeyword(list, 'x'.repeat(41)).error);
  assert.equal(addKeyword(list, '   ').list, list);
  const full = Array.from({ length: 30 }, (_, i) => ({ text: `k${i}`, uncertain: false }));
  assert.match(addKeyword(full, 'one more').error, /At most 30/);
  const many = addKeywordsFromText([], 'white hair, Blue eyes;blindfold\nbad!, white hair');
  assert.deepEqual(many.list.map((k) => k.text), ['white hair', 'Blue eyes', 'blindfold']);
  assert.ok(many.error);
  assert.deepEqual(removeKeyword(many.list, 'WHITE HAIR').map((k) => k.text), ['Blue eyes', 'blindfold']);
  const flagged = [{ text: 'Gojo', uncertain: true }];
  assert.equal(confirmKeyword(flagged, 'gojo')[0].uncertain, false);
});

test('one clear status per artwork, upload states win over AI and review', () => {
  assert.equal(displayStatus(item('a')), 'pending');
  assert.equal(displayStatus(item('a', { approved: true })), 'approved');
  assert.equal(displayStatus(item('a', { ai: 'queued' })), 'analyzing');
  assert.equal(displayStatus(item('a', { ai: 'running', approved: true })), 'analyzing');
  assert.equal(displayStatus(item('a', { ai: 'error' })), 'pending'); // can still be reviewed by hand
  assert.equal(displayStatus(item('a', { approved: true, upload: 'uploading' })), 'uploading');
  assert.equal(displayStatus(item('a', { approved: true, upload: 'uploaded' })), 'uploaded');
  assert.equal(displayStatus(item('a', { approved: true, upload: 'failed' })), 'failed');
  const counts = countByStatus([item('a'), item('b', { approved: true }), item('c', { upload: 'failed', approved: true })]);
  assert.deepEqual([counts.all, counts.pending, counts.approved, counts.failed], [3, 1, 1, 1]);
});

test('approve all skips what is still being analysed and what is already on its way', () => {
  const items = [item('a'), item('b', { ai: 'running' }), item('c', { upload: 'uploaded' }), item('d', { ai: 'done' }), item('e', { ai: 'error' })];
  const next = bulkReducer(items, { type: 'approve', ids: items.map((i) => i.id) });
  assert.deepEqual(next.map((i) => i.approved), [true, false, false, true, true]);
  assert.equal(canApprove(items[1]), false);
  // approving never reaches an upload that is running
  const unapproved = bulkReducer([item('u', { approved: true, upload: 'uploading' }), item('v', { approved: true })], { type: 'unapprove', ids: ['u', 'v'] });
  assert.deepEqual(unapproved.map((i) => i.approved), [true, false]);
});

test('only approved artworks are uploaded, failed ones can be retried, uploaded ones never', () => {
  assert.equal(canUpload(item('a')), false);
  assert.equal(canUpload(item('a', { approved: true })), true);
  assert.equal(canUpload(item('a', { approved: true, upload: 'failed' })), true);
  assert.equal(canUpload(item('a', { approved: true, upload: 'uploaded' })), false);
  assert.equal(canUpload(item('a', { approved: true, upload: 'uploading' })), false);
});

test('AI answers fill keywords and ask for review, and never overwrite what was approved or uploaded', () => {
  const kw = [{ text: 'Gojo', uncertain: false }];
  let state = [item('a', { ai: 'running' }), item('b', { ai: 'running', approved: true, keywords: [{ text: 'mine', uncertain: false }] }), item('c', { ai: 'running', upload: 'uploaded' })];
  for (const id of ['a', 'b', 'c']) state = bulkReducer(state, { type: 'aiDone', id, keywords: kw, title: 'Gojo' });
  assert.deepEqual(state[0].keywords, kw);
  assert.equal(state[0].title, 'Gojo');
  assert.equal(state[0].approved, false);
  assert.equal(state[1].keywords[0].text, 'mine'); // approved by the admin meanwhile: kept
  assert.equal(state[1].approved, true);
  assert.deepEqual(state[2].keywords, []);
  // regenerate replaces the list and needs a new look
  state = bulkReducer(state, { type: 'aiDone', id: 'b', keywords: kw, title: '', regenerate: true });
  assert.equal(state[1].keywords[0].text, 'Gojo');
  assert.equal(state[1].approved, false);
  // an existing title is never replaced
  const titled = bulkReducer([item('t', { title: 'My title' })], { type: 'aiDone', id: 't', keywords: kw, title: 'Other' });
  assert.equal(titled[0].title, 'My title');
});

test('removing an artwork never removes one that is uploading', () => {
  const state = [item('a'), item('b', { upload: 'uploading' }), item('c')];
  assert.deepEqual(bulkReducer(state, { type: 'remove', ids: ['a', 'b'] }).map((i) => i.id), ['b', 'c']);
});

test('the pool never runs more than the limit at once, does all the work and can be stopped', async () => {
  let running = 0, peak = 0;
  const done = [];
  await runPool(Array.from({ length: 10 }, (_, i) => i), async (n) => {
    running += 1; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 5));
    running -= 1; done.push(n);
  }, 3);
  assert.equal(peak, 3);
  assert.equal(done.length, 10);
  const started = [];
  let stop = false;
  await runPool([1, 2, 3, 4, 5, 6], async (n) => { started.push(n); if (n === 2) stop = true; await new Promise((r) => setTimeout(r, 5)); }, 1, () => stop);
  assert.deepEqual(started, [1, 2]);
  await runPool([], async () => assert.fail('nothing to do'), 3);
});

test('retry rules: network and server trouble are retried, a refusal is not', () => {
  for (const status of [0, 408, 429, 500, 502, 503, 504]) assert.equal(isRetryable({ status }), true, String(status));
  for (const status of [400, 401, 413, 415, 422]) assert.equal(isRetryable({ status }), false, String(status));
  assert.equal(isRetryable({ status: 0, aborted: true }), false);
  assert.ok(backoffMs(1) < backoffMs(2) && backoffMs(10) <= 15000);
});

test('unusual shapes get a warning, 16:9 and 9:16 do not', () => {
  assert.equal(shapeWarning(3840, 2160), null);
  assert.equal(shapeWarning(1080, 1920), null);
  assert.equal(shapeWarning(1600, 1200), 'Not 16:9 or 9:16');
  assert.equal(shapeWarning(0, 0), null);
});
