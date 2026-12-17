// AI keyword suggestions for the bulk upload review screen.
//
// What this file does:
//   - sends ONE small picture to a vision model (Gemini or Claude, chosen in the environment) and gets suggestions back
//   - cleans the answer: no duplicates, no filler tags, no resolution claims, no guessed identities
//   - adds the facts that do not need AI (portrait or landscape, 4K only if the real pixel size supports it)
// It never saves anything. The admin reviews the suggestions and only approved keywords go up with the artwork.
//
// Off by default. It is on only when AI_PROVIDER (gemini or anthropic) and the matching key are set:
//   AI_PROVIDER=gemini     GEMINI_API_KEY=...     AI_MODEL=gemini-2.5-flash (default)
//   AI_PROVIDER=anthropic  ANTHROPIC_API_KEY=...  AI_MODEL=claude-haiku-5-5 (default)
// Keys are read here on the server only and are never sent to the browser or put in an error message.

import crypto from "crypto";
import { normalizeKeywords, MAX_KEYWORDS, MAX_KEYWORD_LENGTH } from "./keywords.js";
import { createLimiter, createRateWindow } from "./limiter.js";

export const PROMPT_VERSION = 1;
const DEFAULT_MODELS = { gemini: "gemini-2.5-flash", anthropic: "claude-haiku-5-5" };
const TIMEOUT_MS = 45_000;
const MAX_RETRIES = 2;

export class AiError extends Error {
  constructor(status, code, message, retryAfterSeconds) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const aiConfig = (env = process.env) => {
  const provider = String(env.AI_PROVIDER || "").trim().toLowerCase();
  if (!provider) return { available: false, reason: "AI keyword suggestions are switched off (AI_PROVIDER is not set)." };
  if (!DEFAULT_MODELS[provider]) return { available: false, reason: `AI_PROVIDER "${provider}" is not supported. Use gemini or anthropic.` };
  const key = provider === "gemini" ? env.GEMINI_API_KEY : env.ANTHROPIC_API_KEY;
  if (!key) return { available: false, reason: `${provider === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"} is not set.` };
  return { available: true, provider, key, model: env.AI_MODEL || DEFAULT_MODELS[provider] };
};

// Facts that come from the file and not from the model
export const imageFacts = ({ width, height }) => {
  const w = Number(width), h = Number(height);
  if (!(w > 0 && h > 0)) return { known: false };
  const long = Math.max(w, h), short = Math.min(w, h);
  const orientation = Math.abs(w - h) / Math.max(w, h) < 0.05 ? "square" : h > w ? "portrait" : "landscape";
  let resolution = null;
  if (long >= 7680 && short >= 4320) resolution = "8K";
  else if (long >= 3840 && short >= 2160) resolution = "4K";
  else if (long >= 1920 && short >= 1080) resolution = "Full HD";
  return { known: true, width: w, height: h, orientation, resolution };
};

// Keywords the server can be sure about
export const autoKeywords = (facts) => {
  const list = [];
  if (!facts.known) return list;
  if (facts.orientation === "portrait") list.push("Mobile Wallpaper", "Phone Wallpaper", "Portrait", "Vertical Wallpaper");
  if (facts.orientation === "landscape") list.push("Desktop Wallpaper", "PC Wallpaper", "Landscape", "Wide Wallpaper");
  if (facts.resolution === "4K") list.push("4K", "4K Wallpaper");
  if (facts.resolution === "8K") list.push("8K Wallpaper", "4K");
  if (facts.resolution === "Full HD") list.push("Full HD Wallpaper");
  return list;
};

const SYSTEM_PROMPT = `You write search keywords for a digital art wallpaper gallery. You are given one artwork image. Visitors find artworks by typing words into a search box, so the keywords must be things a real person would type.

Return ONLY a JSON object, no other text:
{"title": "a short natural title, at most 6 words, or empty", "keywords": [{"text": "...", "group": "...", "confidence": "high|medium|low"}]}

group is one of: subject (character, person, creature or object name), alias (other names, spellings, abbreviations of a named subject), franchise (anime, movie, game or series name), style (art style), color, detail (clothing, accessories, pose, visible features), mood (mood, atmosphere, theme), search (other realistic search phrases, for example "white haired anime character", "dark anime aesthetic", "anime wallpaper").

Give 18 to 30 keywords when the image supports them, fewer when it does not. Cover: names and aliases, franchise, art style, dominant colours, clothing and visible details, mood and themes, and realistic search phrases. Keywords are 1 to 4 words, each at most 40 characters.

Rules, these matter more than quantity:
- Only describe what is visible or clearly identifiable. Never invent.
- Name a fictional character or franchise only if you recognise it with confidence (distinctive design, or visible text or logo). Use confidence "high" only when you are sure. If you are not sure, do NOT name it. Describe it instead, for example "anime character with white hair".
- Never identify a real person from their face. Describe what is visible instead. Name a real person only if their name is written in the image.
- Do not mention resolution, pixel size, 4K, 8K or HD. The server adds those from the real file size.
- Do not repeat a keyword or give two spellings of the same thing that differ only by punctuation or case.
- No filler such as art, image, picture, trending, viral, best, free, download, beautiful, cool.
- Do not add unrelated popular tags.`;

const buildUserText = (facts, { avoid } = {}) => {
  const lines = ["Suggest search keywords for this artwork."];
  if (facts.known) lines.push(`Fact: the picture is ${facts.orientation}${facts.orientation === "portrait" ? " (a phone wallpaper)" : facts.orientation === "landscape" ? " (a desktop wallpaper)" : ""}. Do not repeat orientation words, the server adds them.`);
  if (avoid?.length) lines.push(`An earlier attempt was judged poor by the admin: ${avoid.slice(0, 40).join(", ")}. Look again carefully. Do not repeat guesses you cannot support, and give better, more accurate keywords.`);
  return lines.join("\n");
};

// The text of the model's answer to a JSON value. Accepts a ```json fence or text around the object.
export const parseModelJson = (text) => {
  if (typeof text !== "string") throw new AiError(502, "bad_response", "The AI answered with something that is not text.");
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new AiError(502, "bad_response", "The AI did not answer with the expected format. Try again.");
  try { return JSON.parse(cleaned.slice(start, end + 1)); }
  catch { throw new AiError(502, "bad_response", "The AI answer could not be read. Try again."); }
};

const FILLER = new Set(["art", "artwork", "image", "picture", "photo", "digital", "digital art", "wallpaper", "trending", "viral", "best", "free", "download", "popular", "beautiful", "cool", "awesome", "nice", "amazing", "high quality", "quality", "hd", "background", "backgrounds", "design", "illustration", "pic", "pics", "images"]);
const RESOLUTION = /(^|\s)(\d{3,4}\s?p|[248]\s?k|uhd|qhd|fhd|full\s?hd|ultra\s?hd|hd|\d{3,4}\s?x\s?\d{3,4}|megapixels?|resolution)(\s|$)/i;
const GROUPS = new Set(["subject", "alias", "franchise", "style", "color", "detail", "mood", "search"]);
const IDENTITY_GROUPS = new Set(["subject", "alias", "franchise"]);
const GROUP_ORDER = ["subject", "alias", "franchise", "style", "detail", "color", "mood", "search"];
const sameKey = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Turns the model's keyword list into the list shown to the admin:
// [{ text, group, uncertain }]. `uncertain` marks a name the model was only fairly sure about.
export const sanitizeSuggestions = (raw, facts, { max = MAX_KEYWORDS } = {}) => {
  const items = Array.isArray(raw?.keywords) ? raw.keywords : Array.isArray(raw) ? raw : [];
  const auto = autoKeywords(facts);
  const room = Math.max(0, max - auto.length);

  const seen = new Set();
  const kept = [];
  for (const item of items) {
    const entry = typeof item === "string" ? { text: item } : item;
    if (!entry || typeof entry.text !== "string") continue;
    const group = GROUPS.has(entry.group) ? entry.group : "search";
    const confidence = ["high", "medium", "low"].includes(entry.confidence) ? entry.confidence : "medium";
    if (IDENTITY_GROUPS.has(group) && confidence === "low") continue; // a guess about who or what it is
    let text = entry.text.replace(/[^\p{L}\p{N} .'&+\-/]/gu, " ").replace(/^[\s.\-/&+']+/, "").replace(/\s+/g, " ").trim();
    if (!text || text.length > MAX_KEYWORD_LENGTH || text.split(" ").length > 5) continue;
    if (FILLER.has(text.toLowerCase()) || RESOLUTION.test(text)) continue;
    try { text = normalizeKeywords([text])[0]; } catch { continue; }
    if (!text) continue;
    const key = sameKey(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push({ text, group, uncertain: IDENTITY_GROUPS.has(group) && confidence !== "high" });
  }
  kept.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group)); // stable, keeps the model's order inside a group
  const result = kept.slice(0, room);
  for (const text of auto) {
    const key = sameKey(text);
    if (seen.has(key)) { const i = result.findIndex((k) => sameKey(k.text) === key); if (i >= 0) result[i] = { text, group: "auto", uncertain: false }; continue; }
    seen.add(key);
    result.push({ text, group: "auto", uncertain: false });
  }
  return result.slice(0, max);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callProvider = async (cfg, { base64, mime, facts, avoid }, fetchImpl) => {
  const userText = buildUserText(facts, { avoid });
  let url, headers, body;
  if (cfg.provider === "gemini") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    headers = { "Content-Type": "application/json", "x-goog-api-key": cfg.key };
    body = {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userText }, { inline_data: { mime_type: mime, data: base64 } }] }],
      generationConfig: {
        responseMimeType: "application/json", temperature: avoid?.length ? 0.7 : 0.3, maxOutputTokens: 4096,
        // 2.5 models "think" first and the thinking uses the output budget. It is not needed for keywords.
        ...(/^gemini-2\.5-flash/.test(cfg.model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    };
  } else {
    url = "https://api.anthropic.com/v1/messages";
    headers = { "Content-Type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01" };
    body = {
      model: cfg.model, max_tokens: 2048, temperature: avoid?.length ? 0.7 : 0.3, system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mime, data: base64 } }, { type: "text", text: userText }] }],
    };
  }

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetchImpl(url, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        const text = cfg.provider === "gemini"
          ? data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("")
          : data?.content?.filter((c) => c.type === "text").map((c) => c.text).join("");
        if (!text) throw new AiError(502, "bad_response", data?.promptFeedback?.blockReason ? "The AI refused to look at this image." : "The AI sent an empty answer. Try again.");
        return parseModelJson(text);
      }
      const retryAfter = Number(res.headers?.get?.("retry-after"));
      if (res.status === 401 || res.status === 403) throw new AiError(502, "auth", "The AI provider rejected the API key. Check the key and that the model is enabled for it.");
      if (res.status === 404) throw new AiError(502, "model", `The AI model "${cfg.model}" was not found. Check AI_MODEL.`);
      if (res.status === 400) throw new AiError(502, "bad_request", "The AI provider rejected the request (400). Check AI_MODEL.");
      if (res.status === 429 || res.status >= 500) {
        lastError = new AiError(res.status === 429 ? 429 : 502, res.status === 429 ? "rate_limited" : "provider_error",
          res.status === 429 ? "The AI provider is rate limiting. Wait a moment and try again." : "The AI provider had a problem. Try again.", Number.isFinite(retryAfter) ? retryAfter : undefined);
        if (attempt < MAX_RETRIES) { await sleep(Math.min(10_000, (Number.isFinite(retryAfter) ? retryAfter * 1000 : 1000 * 2 ** attempt))); continue; }
        throw lastError;
      }
      throw new AiError(502, "provider_error", `The AI provider answered ${res.status}.`);
    } catch (err) {
      if (err instanceof AiError) throw err;
      lastError = err.name === "AbortError"
        ? new AiError(504, "timeout", "The AI took too long. Try again.")
        : new AiError(502, "network", "Could not reach the AI provider. Try again.");
      if (attempt < MAX_RETRIES) { await sleep(1000 * 2 ** attempt); continue; }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
};

// The service the route uses. fetchImpl and env can be replaced in tests.
export const createKeywordService = ({ env = process.env, fetchImpl = globalThis.fetch } = {}) => {
  const cfg = aiConfig(env);
  const limiter = createLimiter(Math.max(1, Number(env.AI_CONCURRENCY) || 3));
  const rate = createRateWindow({ max: Math.max(1, Number(env.AI_RATE_PER_MINUTE) || 60), windowMs: 60_000 });
  const cache = new Map(); // same picture, same model, same facts: no second paid call
  const CACHE_MAX = 2000;

  return {
    status: () => (cfg.available ? { available: true, provider: cfg.provider, model: cfg.model, maxKeywords: MAX_KEYWORDS } : { available: false, reason: cfg.reason, maxKeywords: MAX_KEYWORDS }),
    // image: { buffer, mime } already checked and shrunk by the route. facts from imageFacts.
    async suggest({ image, facts, regenerate = false, avoid = [] }) {
      if (!cfg.available) throw new AiError(503, "not_configured", cfg.reason);
      const key = crypto.createHash("sha256").update(image.buffer).update(`|${cfg.provider}|${cfg.model}|${PROMPT_VERSION}|${JSON.stringify(facts)}`).digest("hex");
      if (!regenerate && cache.has(key)) return { ...cache.get(key), cached: true };
      const gate = rate.take();
      if (!gate.ok) throw new AiError(429, "rate_limited", `Too many AI requests. Wait ${gate.retryAfterSeconds} seconds.`, gate.retryAfterSeconds);
      const raw = await limiter.run(() => callProvider(cfg, { base64: image.buffer.toString("base64"), mime: image.mime, facts, avoid: regenerate ? avoid : [] }, fetchImpl));
      const result = {
        keywords: sanitizeSuggestions(raw, facts),
        title: typeof raw.title === "string" ? raw.title.replace(/\s+/g, " ").trim().slice(0, 100) : "",
        model: cfg.model,
      };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
      cache.set(key, result);
      return { ...result, cached: false };
    },
  };
};
