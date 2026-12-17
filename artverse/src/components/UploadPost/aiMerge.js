// How AI suggestions are combined with the keywords already in the single upload form. No React in here, so it is
// tested on its own (aiMerge.test.js). The keyword list in this form is a plain list of words, same as before.
//
// Rules:
//  - words the admin typed or picked are never removed or reordered by the AI
//  - "Regenerate" replaces only the words the AI added earlier (and the admin has not removed), manual words stay
//  - a word already in the list (any upper/lower case) is not added twice
//  - the list never goes over MAX_KEYWORDS, extra suggestions are counted in `skipped`
//  - names the AI was not sure about are NOT added: they come back as `unsure` for the admin to click in
import { MAX_KEYWORDS } from '../../data/keywords.js';

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const has = (list, word) => list.some((k) => same(k, word));

export const mergeAiKeywords = ({ current, aiWords = [], suggestions, regenerate = false }) => {
  const keywords = regenerate ? current.filter((k) => !has(aiWords, k)) : [...current];
  const added = [], unsure = [];
  let skipped = 0;
  for (const s of suggestions) {
    if (!s || typeof s.text !== 'string' || !s.text.trim()) continue;
    if (has(keywords, s.text) || has(unsure, s.text)) continue;
    if (s.uncertain) { unsure.push(s.text); continue; }
    if (keywords.length >= MAX_KEYWORDS) { skipped += 1; continue; }
    keywords.push(s.text);
    added.push(s.text);
  }
  const kept = regenerate ? [] : aiWords.filter((w) => has(current, w));
  return { keywords, aiWords: [...kept, ...added], unsure, added, skipped };
};

// An unsure name the admin chose to keep. Returns { keywords, aiWords } (unchanged when it is already there or the list is full).
export const addUnsure = ({ current, aiWords, word }) => {
  if (has(current, word) || current.length >= MAX_KEYWORDS) return { keywords: current, aiWords };
  return { keywords: [...current, word], aiWords: [...aiWords, word] };
};

// Words to tell the AI to avoid when the admin asks for a different list
export const wordsToAvoid = (current, aiWords) => aiWords.filter((w) => has(current, w));
