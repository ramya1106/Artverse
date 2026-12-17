import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeAiKeywords, addUnsure, wordsToAvoid } from './aiMerge.js';
import { MAX_KEYWORDS } from '../../data/keywords.js';

const sug = (...texts) => texts.map((t) => ({ text: t, uncertain: false }));

test('AI words are added after the manual ones, which are untouched', () => {
  const r = mergeAiKeywords({ current: ['Naruto', 'Dark'], suggestions: sug('Sunset', 'Neon') });
  assert.deepEqual(r.keywords, ['Naruto', 'Dark', 'Sunset', 'Neon']);
  assert.deepEqual(r.aiWords, ['Sunset', 'Neon']);
});

test('a word already there (any case) is not added twice and does not become an AI word', () => {
  const r = mergeAiKeywords({ current: ['dark'], suggestions: sug('Dark', 'Neon') });
  assert.deepEqual(r.keywords, ['dark', 'Neon']);
  assert.deepEqual(r.aiWords, ['Neon']);
});

test('regenerate replaces only the earlier AI words and keeps manual ones', () => {
  const first = mergeAiKeywords({ current: ['Naruto'], suggestions: sug('Sunset', 'Hills') });
  const again = mergeAiKeywords({ current: first.keywords, aiWords: first.aiWords, suggestions: sug('Ocean', 'Hills2'), regenerate: true });
  assert.deepEqual(again.keywords, ['Naruto', 'Ocean', 'Hills2']);
  assert.deepEqual(again.aiWords, ['Ocean', 'Hills2']);
});

test('an AI word the admin removed is not brought back by a plain merge, and regenerate never touches words typed later', () => {
  const first = mergeAiKeywords({ current: [], suggestions: sug('A', 'B', 'C') });
  const afterEdit = first.keywords.filter((k) => k !== 'B').concat('Mine');
  const again = mergeAiKeywords({ current: afterEdit, aiWords: first.aiWords, suggestions: sug('D'), regenerate: true });
  assert.deepEqual(again.keywords, ['Mine', 'D']);
});

test('the 30 keyword limit is kept and the overflow is counted', () => {
  const current = Array.from({ length: MAX_KEYWORDS - 2 }, (_, i) => `k${i}`);
  const r = mergeAiKeywords({ current, suggestions: sug('a', 'b', 'c', 'd') });
  assert.equal(r.keywords.length, MAX_KEYWORDS);
  assert.equal(r.skipped, 2);
});

test('unsure names are offered, not added; adding one respects duplicates and the limit', () => {
  const r = mergeAiKeywords({ current: ['X'], suggestions: [{ text: 'Maybe', uncertain: true }, { text: 'Sure', uncertain: false }, { text: 'maybe', uncertain: true }] });
  assert.deepEqual(r.keywords, ['X', 'Sure']);
  assert.deepEqual(r.unsure, ['Maybe']);
  const kept = addUnsure({ current: r.keywords, aiWords: r.aiWords, word: 'Maybe' });
  assert.deepEqual(kept.keywords, ['X', 'Sure', 'Maybe']);
  assert.deepEqual(addUnsure({ current: kept.keywords, aiWords: kept.aiWords, word: 'MAYBE' }).keywords, kept.keywords);
  const full = Array.from({ length: MAX_KEYWORDS }, (_, i) => `k${i}`);
  assert.equal(addUnsure({ current: full, aiWords: [], word: 'New' }).keywords.length, MAX_KEYWORDS);
});

test('junk suggestions are ignored', () => {
  assert.deepEqual(mergeAiKeywords({ current: [], suggestions: [null, { text: '' }, { text: 5 }, { text: 'ok' }] }).keywords, ['ok']);
});

test('wordsToAvoid lists only AI words still in the form', () => {
  assert.deepEqual(wordsToAvoid(['A', 'Mine'], ['A', 'B']), ['A']);
});
