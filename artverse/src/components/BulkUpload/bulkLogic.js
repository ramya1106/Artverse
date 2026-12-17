// The rules and the state of the bulk upload screen, without any React or browser code, so they can be tested.
// (Imports end in .js on purpose so Node can run the tests.)

import { KEYWORD_GROUPS, MAX_KEYWORDS, MAX_KEYWORD_LENGTH } from '../../data/keywords.js';
import { MAX_IMAGE_BYTES, MAX_IMAGE_MB, formatFileSize } from '../../data/uploadLimits.js';

export const BULK_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const BULK_CATEGORIES = ['Top', 'Premium'];
export const UPLOAD_CONCURRENCY = 3;
export const AI_CONCURRENCY = 3;
export const MAX_UPLOAD_ATTEMPTS = 3;

// The same file picked twice (same name, size and last change) is one file
export const fingerprintOf = (file) => `${file.name}|${file.size}|${file.lastModified}`;

// Returns a message when the file cannot be used, otherwise null. The server checks everything again.
export const checkFile = (file) => {
  if ((file.type || '').startsWith('video/')) return 'Videos are not part of bulk upload. Use the Upload Post tab for videos.';
  if (!BULK_IMAGE_TYPES.includes(file.type)) return 'Only JPG, PNG and WEBP images are supported.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_IMAGE_BYTES) return `This image is ${formatFileSize(file.size)}. Images can be up to ${MAX_IMAGE_MB} MB.`;
  return null;
};

// Keywords

const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'&+\-/]*$/u;
const known = KEYWORD_GROUPS.flatMap((g) => g.keywords);
const canonical = (word) => known.find((k) => same(k, word)) || word;

// Adds one typed keyword. Returns { list } or { list (unchanged), error }.
export const addKeyword = (list, raw) => {
  const word = tidy(String(raw));
  if (!word) return { list };
  if (word.length > MAX_KEYWORD_LENGTH) return { list, error: `A keyword can have at most ${MAX_KEYWORD_LENGTH} characters.` };
  if (!PATTERN.test(word)) return { list, error: 'Use letters, numbers, spaces and . \' & + - / only.' };
  if (list.some((k) => same(k.text, word))) return { list, error: `"${canonical(word)}" is already added.` };
  if (list.length >= MAX_KEYWORDS) return { list, error: `At most ${MAX_KEYWORDS} keywords.` };
  return { list: [...list, { text: canonical(word), uncertain: false }] };
};

// Adds several keywords typed or pasted as "a, b, c". Valid ones are added, the first problem is reported.
export const addKeywordsFromText = (list, text) => {
  let next = list, error;
  for (const part of String(text).split(/[,\n;]/)) {
    const result = addKeyword(next, part);
    next = result.list;
    if (result.error && !error) error = result.error;
  }
  return { list: next, error };
};

export const removeKeyword = (list, text) => list.filter((k) => !same(k.text, text));
// The admin looked at a name the AI was not sure about and kept it
export const confirmKeyword = (list, text) => list.map((k) => (same(k.text, text) ? { ...k, uncertain: false } : k));
// What goes up with the artwork
export const keywordTexts = (item) => item.keywords.map((k) => k.text);

// Status

export const STATUS_LABEL = {
  analyzing: 'AI analysis', pending: 'Pending review', approved: 'Approved', uploading: 'Uploading', uploaded: 'Uploaded', failed: 'Failed',
};
export const STATUS_ORDER = ['analyzing', 'pending', 'approved', 'uploading', 'uploaded', 'failed'];

// One status for the badge. Upload states come first, then the AI, then the review.
export const displayStatus = (item) => {
  if (item.upload === 'uploaded') return 'uploaded';
  if (item.upload === 'uploading') return 'uploading';
  if (item.upload === 'failed') return 'failed';
  if (item.ai === 'queued' || item.ai === 'running') return 'analyzing';
  return item.approved ? 'approved' : 'pending';
};

export const countByStatus = (items) => {
  const counts = { all: items.length, analyzing: 0, pending: 0, approved: 0, uploading: 0, uploaded: 0, failed: 0 };
  for (const item of items) counts[displayStatus(item)] += 1;
  return counts;
};

// Approve All and Approve Selected only touch artworks that are waiting for review. An artwork whose AI answer has
// not arrived yet is skipped, otherwise its suggestions would be approved before anybody could see them.
export const canApprove = (item) => item.upload === 'idle' && item.ai !== 'queued' && item.ai !== 'running' && !item.approved;
export const canUpload = (item) => item.approved && (item.upload === 'idle' || item.upload === 'failed');
// Keywords and details cannot change once the file is on its way or saved
export const isLocked = (item) => item.upload === 'uploading' || item.upload === 'uploaded';

// State

export const createItem = ({ id, file, fingerprint, draft }) => ({
  id, file, fingerprint, name: file.name, size: file.size,
  width: 0, height: 0, thumbUrl: null, ready: false, warning: null,
  title: draft?.title || '',
  device: draft?.device || 'Mobile',
  category: draft?.category || 'Top',
  keywords: draft?.keywords || [],
  ai: draft?.ai === 'done' ? 'done' : 'idle', // idle, queued, running, done, error
  aiError: null,
  approved: !!draft?.approved,
  upload: 'idle', // idle, uploading, uploaded, failed
  progress: 0, uploadError: null, artworkId: null,
});

export const bulkReducer = (state, action) => {
  switch (action.type) {
    case 'add':
      return [...state, ...action.items];
    case 'remove': {
      const gone = new Set(action.ids);
      return state.filter((item) => !gone.has(item.id) || item.upload === 'uploading');
    }
    case 'patch':
      return state.map((item) => (item.id === action.id ? { ...item, ...(typeof action.patch === 'function' ? action.patch(item) : action.patch) } : item));
    case 'patchMany': {
      const ids = new Set(action.ids);
      return state.map((item) => (ids.has(item.id) ? { ...item, ...(typeof action.patch === 'function' ? action.patch(item) : action.patch) } : item));
    }
    case 'approve': {
      const ids = new Set(action.ids);
      return state.map((item) => (ids.has(item.id) && canApprove(item) ? { ...item, approved: true } : item));
    }
    case 'unapprove': {
      const ids = new Set(action.ids);
      return state.map((item) => (ids.has(item.id) && item.upload !== 'uploading' && item.upload !== 'uploaded' ? { ...item, approved: false } : item));
    }
    // A new AI answer. An artwork that was approved or is being uploaded in the meantime keeps what the admin saw.
    case 'aiDone':
      return state.map((item) => {
        if (item.id !== action.id) return item;
        if (isLocked(item) || (item.approved && !action.regenerate)) return { ...item, ai: 'done' };
        return {
          ...item, ai: 'done', aiError: null, keywords: action.keywords,
          title: item.title || action.title || '',
          approved: false, // new suggestions have to be looked at
        };
      });
    default:
      return state;
  }
};

export const matchesFilter = (item, filter) => filter === 'all' || displayStatus(item) === filter;

// Warns about a shape the gallery does not use (it only shows 16:9 and 9:16). Not a block, the admin decides.
export const shapeWarning = (width, height) => {
  if (!width || !height) return null;
  const ratio = Math.max(width, height) / Math.min(width, height);
  return Math.abs(ratio - 16 / 9) > 0.08 ? 'Not 16:9 or 9:16' : null;
};

// Runs worker on every item with at most `concurrency` at a time. Stops starting new ones when shouldStop() is true.
export const runPool = async (list, worker, concurrency, shouldStop = () => false) => {
  let next = 0;
  const lane = async () => {
    while (!shouldStop()) {
      const index = next++;
      if (index >= list.length) return;
      await worker(list[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, lane));
};

// A failed upload is tried again automatically only when the problem can go away by itself
export const isRetryable = (err) => !err.aborted && [0, 408, 429, 500, 502, 503, 504].includes(err.status);
export const backoffMs = (attempt) => Math.min(15000, 1500 * 2 ** (attempt - 1));
