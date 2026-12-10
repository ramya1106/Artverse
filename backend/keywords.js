// Keywords and search for the gallery.
//
// Keywords are saved on each artwork as an array of strings. The admin picks them from the groups in
// the upload form (artverse/src/data/keywords.js has the same groups, keep them equal) or types
// their own. Nothing here is a hard list: any keyword that passes the checks is accepted.
//
// Search: the words typed by the visitor are all needed (AND), and each word can match the title, the
// device (main category), the category (subcategory), a keyword, or a keyword's alias or group.
// So "tony stark" finds Iron Man, "mcqueen" finds Cars, and "marvel" finds every Marvel keyword.

export const MAX_KEYWORDS = 20;
export const MAX_KEYWORD_LENGTH = 40;
export const MAX_TITLE_LENGTH = 100;
export const MAX_SEARCH_LENGTH = 80;
const MAX_SEARCH_WORDS = 8;

export class InputError extends Error {}

// Letters and numbers of any language, spaces and a few marks used in names (Spider-Man, Ben 10, 4K, R&D)
const KEYWORD_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'&+\-/]*$/u;

const clean = (value) => String(value).replace(/\s+/g, " ").trim();

// The groups of the upload form, with what else a visitor might type to find them.
// `terms` are extra words that find the keyword: other names, and the group or brand it belongs to.
export const KEYWORD_GROUPS = [
  { name: "Anime", keywords: {
    "Naruto": ["Uzumaki"], "Attack on Titan": ["AOT", "Shingeki no Kyojin"], "Black Clover": [],
    "Demon Slayer": ["Kimetsu no Yaiba"], "One Piece": ["Luffy"], "Jujutsu Kaisen": ["JJK"] } },
  { name: "Cartoons", keywords: {
    "Ben 10": [], "Cars": ["McQueen", "Lightning McQueen"], "McQueen": ["Cars", "Lightning McQueen"], "Tom and Jerry": [] } },
  { name: "Marvel / DC", keywords: {
    "Iron Man": ["Tony Stark", "Marvel"], "Avengers": ["Marvel"], "Spider-Man": ["Spiderman", "Peter Parker", "Marvel"],
    "Batman": ["Bruce Wayne", "DC"], "Superman": ["Clark Kent", "DC"] } },
  { name: "Gaming", keywords: { "Minecraft": [], "GTA": ["Grand Theft Auto"], "Valorant": [] } },
  { name: "Aesthetic", keywords: { "Dark": [], "Minimal": [], "Neon": [], "Nature": [], "Abstract": [] } },
  { name: "General", keywords: { "4K": [], "AMOLED": [], "Mobile Wallpaper": ["Phone"], "Desktop Wallpaper": ["PC"] } },
];

// keyword -> every extra word that should find it: its own aliases, and the name of its group.
// "Marvel / DC" is two brands in one group, so it is not used as a name (it would make "marvel" find Batman).
// Those keywords have the brand as an alias instead, plus "superhero".
const SEARCH_TERMS = KEYWORD_GROUPS.flatMap((group) =>
  Object.entries(group.keywords).map(([keyword, aliases]) => ({
    keyword, terms: group.name.includes("/") ? [...aliases, "Superhero"] : [...aliases, group.name],
  })));

// Checks and cleans a list of keywords from the upload form. Accepts an array, or a JSON text of an
// array (a multipart form can only send text). Spaces are tidied, a keyword that is the same as an
// earlier one ignoring upper and lower case is dropped, and the casing of the group's keyword is used
// when there is one ("iron man" is saved as "Iron Man"). Empty or missing input gives an empty list.
// Throws InputError with a message that can be shown to the admin.
export const normalizeKeywords = (input) => {
  if (input === undefined || input === null || input === "") return [];
  let list = input;
  if (typeof input === "string") {
    try { list = JSON.parse(input); } catch { throw new InputError("Keywords must be a list."); }
  }
  if (!Array.isArray(list)) throw new InputError("Keywords must be a list.");

  const known = new Map(SEARCH_TERMS.map(({ keyword }) => [keyword.toLowerCase(), keyword]));
  const seen = new Set();
  const result = [];
  for (const raw of list) {
    if (typeof raw !== "string") throw new InputError("Every keyword must be text.");
    const word = clean(raw);
    if (!word) continue;
    if (word.length > MAX_KEYWORD_LENGTH) throw new InputError(`A keyword can have at most ${MAX_KEYWORD_LENGTH} characters.`);
    if (!KEYWORD_PATTERN.test(word)) throw new InputError(`"${word}" has characters that a keyword cannot have.`);
    const lower = word.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(known.get(lower) || word);
  }
  if (result.length > MAX_KEYWORDS) throw new InputError(`An artwork can have at most ${MAX_KEYWORDS} keywords.`);
  return result;
};

// An optional title. Returns "" when there is none.
export const normalizeTitle = (input) => {
  if (input === undefined || input === null) return "";
  if (typeof input !== "string") throw new InputError("The title must be text.");
  const title = clean(input);
  if (title.length > MAX_TITLE_LENGTH) throw new InputError(`The title can have at most ${MAX_TITLE_LENGTH} characters.`);
  return title;
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The search words from what the visitor typed. Punctuation on its own is ignored.
export const searchWords = (input) => {
  if (typeof input !== "string") return [];
  return clean(input).slice(0, MAX_SEARCH_LENGTH).split(" ")
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).slice(0, MAX_SEARCH_WORDS);
};

// The MongoDB condition for one search word. The text is always escaped, so nothing the visitor types can
// act as a pattern. Title and keywords match anywhere inside, the device and the category match at the
// start of a word (so "top" finds the Top category but not every "Desktop" artwork).
const wordCondition = (word) => {
  const lower = word.toLowerCase();
  const escaped = escapeRegex(word);
  // Group keywords that this word points to (by name, alias or group), saved with any casing
  const keywords = SEARCH_TERMS
    .filter(({ keyword, terms }) => [keyword, ...terms].some((term) => term.toLowerCase().includes(lower)))
    .map(({ keyword }) => escapeRegex(keyword));
  const or = [
    { title: { $regex: escaped, $options: "i" } },
    { device: { $regex: `^${escaped}`, $options: "i" } },
    { category: { $regex: `(?:^|\\s)${escaped}`, $options: "i" } },
    { keywords: { $regex: escaped, $options: "i" } },
  ];
  if (keywords.length) or.push({ keywords: { $regex: `^(?:${keywords.join("|")})$`, $options: "i" } });
  return { $or: or };
};

// Returns the MongoDB condition for a search text, or null when there is nothing to search for
export const buildSearchFilter = (input) => {
  const words = searchWords(input);
  if (!words.length) return null;
  return { $and: words.map(wordCondition) };
};
