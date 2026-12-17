import test from "node:test";
import assert from "node:assert/strict";
import { aiConfig, imageFacts, autoKeywords, parseModelJson, sanitizeSuggestions, createKeywordService, AiError } from "../aiKeywords.js";
import { buildSearchFilter, normalizeKeywords, MAX_KEYWORDS } from "../keywords.js";
import { createLimiter, createRateWindow } from "../limiter.js";

const portrait4k = imageFacts({ width: 2160, height: 3840 });
const landscape = imageFacts({ width: 1600, height: 900 });

test("AI is off unless a provider and its key are set, and a bad provider is reported", () => {
  assert.equal(aiConfig({}).available, false);
  assert.equal(aiConfig({ AI_PROVIDER: "gemini" }).available, false);
  assert.match(aiConfig({ AI_PROVIDER: "gemini" }).reason, /GEMINI_API_KEY/);
  assert.match(aiConfig({ AI_PROVIDER: "nope", GEMINI_API_KEY: "k" }).reason, /not supported/);
  const ok = aiConfig({ AI_PROVIDER: "Gemini", GEMINI_API_KEY: "k" });
  assert.equal(ok.available, true);
  assert.equal(ok.provider, "gemini");
  assert.equal(aiConfig({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k", AI_MODEL: "m" }).model, "m");
});

test("4K is only claimed when the real size supports it", () => {
  assert.equal(imageFacts({ width: 2160, height: 3840 }).resolution, "4K");
  assert.equal(imageFacts({ width: 3840, height: 2160 }).resolution, "4K");
  assert.equal(imageFacts({ width: 1080, height: 1920 }).resolution, "Full HD");
  assert.equal(imageFacts({ width: 1600, height: 900 }).resolution, null);
  assert.equal(imageFacts({ width: 7680, height: 4320 }).resolution, "8K");
  assert.equal(imageFacts({}).known, false);
  assert.ok(autoKeywords(portrait4k).includes("4K Wallpaper"));
  assert.ok(autoKeywords(portrait4k).includes("Mobile Wallpaper"));
  assert.ok(!autoKeywords(landscape).some((k) => /4k|hd/i.test(k)));
  assert.ok(autoKeywords(landscape).includes("Desktop Wallpaper"));
  assert.deepEqual(autoKeywords({ known: false }), []);
});

test("model answers are read from plain JSON, fenced JSON, or JSON with text around it", () => {
  const obj = { keywords: [{ text: "Gojo", group: "subject", confidence: "high" }] };
  assert.deepEqual(parseModelJson(JSON.stringify(obj)), obj);
  assert.deepEqual(parseModelJson("```json\n" + JSON.stringify(obj) + "\n```"), obj);
  assert.deepEqual(parseModelJson("Here you go: " + JSON.stringify(obj) + " Hope it helps"), obj);
  assert.throws(() => parseModelJson("no json here"), AiError);
  assert.throws(() => parseModelJson("{broken"), AiError);
  assert.throws(() => parseModelJson(undefined), AiError);
});

const gojo = {
  title: "Gojo Satoru",
  keywords: [
    { text: "Gojo Satoru", group: "subject", confidence: "high" },
    { text: "gojo", group: "alias", confidence: "high" },
    { text: "Satoru Gojo", group: "alias", confidence: "high" },
    { text: "Jujutsu Kaisen", group: "franchise", confidence: "high" },
    { text: "JJK", group: "alias", confidence: "high" },
    { text: "Anime wallpaper", group: "search", confidence: "high" },
    { text: "White hair", group: "detail", confidence: "high" },
    { text: "white-haired anime character", group: "search", confidence: "high" },
    { text: "Blindfold", group: "detail", confidence: "high" },
    { text: "Dark anime aesthetic", group: "search", confidence: "medium" },
  ],
};

test("a good answer keeps the useful keywords and adds the facts from the file", () => {
  const out = sanitizeSuggestions(gojo, portrait4k);
  const texts = out.map((k) => k.text);
  for (const wanted of ["Gojo Satoru", "Jujutsu Kaisen", "JJK", "White hair", "Anime wallpaper"]) assert.ok(texts.includes(wanted), wanted);
  assert.ok(texts.includes("Mobile Wallpaper"));
  assert.ok(texts.includes("4K Wallpaper"));
  assert.equal(texts.indexOf("Gojo Satoru"), 0); // names first
  assert.ok(out.length <= MAX_KEYWORDS);
});

test("duplicates, filler, resolution claims, long phrases and bad characters are removed", () => {
  const raw = { keywords: [
    { text: "Spider-Man", group: "subject", confidence: "high" },
    { text: "spiderman", group: "alias", confidence: "high" },   // same word without the dash
    { text: "SPIDER-MAN", group: "alias", confidence: "high" },
    { text: "art", group: "search" }, { text: "Trending", group: "search" }, { text: "best wallpaper", group: "search" },
    { text: "4K", group: "search" }, { text: "Ultra HD", group: "search" }, { text: "1920x1080", group: "search" }, { text: "1080p", group: "search" },
    { text: "a very long phrase with far too many words", group: "search" },
    { text: "x".repeat(41), group: "detail" },
    { text: "#red suit!", group: "detail", confidence: "high" },
    { text: "", group: "detail" }, { text: 42 }, null,
  ] };
  const texts = sanitizeSuggestions(raw, landscape).map((k) => k.text);
  assert.equal(texts.filter((t) => /spider/i.test(t)).length, 1);
  for (const bad of ["art", "Trending", "4K", "Ultra HD", "1920x1080", "1080p"]) assert.ok(!texts.includes(bad), bad);
  assert.ok(!texts.some((t) => t.length > 40 || t.split(" ").length > 5));
  assert.ok(texts.includes("red suit"));
});

test("a character the model is not sure about is not named, and a fairly sure one is marked to check", () => {
  const raw = { keywords: [
    { text: "Totally Real Hero", group: "subject", confidence: "low" },
    { text: "Maybe Franchise", group: "franchise", confidence: "low" },
    { text: "Probably Naruto", group: "subject", confidence: "medium" },
    { text: "Orange jacket", group: "detail", confidence: "low" },
  ] };
  const out = sanitizeSuggestions(raw, landscape);
  const texts = out.map((k) => k.text);
  assert.ok(!texts.includes("Totally Real Hero") && !texts.includes("Maybe Franchise"));
  assert.equal(out.find((k) => k.text === "Probably Naruto").uncertain, true);
  assert.equal(out.find((k) => k.text === "Orange jacket").uncertain, false); // a visible detail is not a guess about identity
});

test("never more than the limit, and the facts keep their place when the model sends too many", () => {
  const raw = { keywords: Array.from({ length: 80 }, (_, i) => ({ text: `detail number ${i}`, group: "detail", confidence: "high" })) };
  const out = sanitizeSuggestions(raw, portrait4k);
  assert.equal(out.length, MAX_KEYWORDS);
  assert.ok(out.some((k) => k.text === "Mobile Wallpaper"));
  assert.doesNotThrow(() => normalizeKeywords(out.map((k) => k.text))); // what is suggested always passes the save check
});

// The sanitised keywords must be findable with the real search. A tiny evaluator for the filter buildSearchFilter makes.
const matches = (doc, cond) => {
  if (cond.$and) return cond.$and.every((c) => matches(doc, c));
  if (cond.$or) return cond.$or.some((c) => matches(doc, c));
  return Object.entries(cond).every(([field, rule]) => {
    const re = new RegExp(rule.$regex, rule.$options || "");
    const value = doc[field];
    return Array.isArray(value) ? value.some((v) => re.test(v)) : re.test(value || "");
  });
};

test("the approved keywords make the artwork findable with the existing search", () => {
  const keywords = sanitizeSuggestions(gojo, portrait4k).map((k) => k.text);
  const doc = { title: "", device: "Mobile", category: "Top", keywords: normalizeKeywords(keywords) };
  for (const q of ["Gojo", "Satoru Gojo", "JJK", "Jujutsu Kaisen", "Anime wallpaper", "white-haired anime character", "blindfold", "mobile wallpaper"])
    assert.ok(matches(doc, buildSearchFilter(q)), `search "${q}" should find it`);
  assert.ok(!matches(doc, buildSearchFilter("naruto")));
});

const fakeFetch = (responses, calls = []) => async (url, options) => {
  calls.push({ url, options });
  const next = responses.shift();
  if (next instanceof Error) throw next;
  return { ok: next.status === 200, status: next.status, headers: { get: (h) => (next.headers || {})[h.toLowerCase()] ?? null }, json: async () => next.body };
};
const geminiBody = (obj) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });
const image = { buffer: Buffer.from("fake image bytes"), mime: "image/jpeg" };
const env = { AI_PROVIDER: "gemini", GEMINI_API_KEY: "secret-key-123" };

test("the Gemini call has the right shape, keeps the key in a header and gives clean suggestions", async () => {
  const calls = [];
  const service = createKeywordService({ env, fetchImpl: fakeFetch([{ status: 200, body: geminiBody(gojo) }], calls) });
  const out = await service.suggest({ image, facts: portrait4k });
  assert.equal(out.cached, false);
  assert.equal(out.title, "Gojo Satoru");
  assert.ok(out.keywords.some((k) => k.text === "JJK"));
  const { url, options } = calls[0];
  assert.ok(!url.includes("secret-key-123"));
  assert.equal(options.headers["x-goog-api-key"], "secret-key-123");
  const body = JSON.parse(options.body);
  assert.equal(body.contents[0].parts[1].inline_data.mime_type, "image/jpeg");
  assert.equal(body.generationConfig.responseMimeType, "application/json");
});

test("the Claude call has the right shape", async () => {
  const calls = [];
  const reply = { status: 200, body: { content: [{ type: "text", text: JSON.stringify(gojo) }] } };
  const service = createKeywordService({ env: { AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "ak" }, fetchImpl: fakeFetch([reply], calls) });
  const out = await service.suggest({ image, facts: landscape });
  assert.ok(out.keywords.length > 5);
  assert.equal(calls[0].options.headers["x-api-key"], "ak");
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.messages[0].content[0].type, "image");
  assert.equal(body.messages[0].content[0].source.media_type, "image/jpeg");
});

test("the same picture is not sent twice, but regenerate always asks again", async () => {
  const calls = [];
  const service = createKeywordService({ env, fetchImpl: fakeFetch([{ status: 200, body: geminiBody(gojo) }, { status: 200, body: geminiBody(gojo) }], calls) });
  await service.suggest({ image, facts: landscape });
  const again = await service.suggest({ image, facts: landscape });
  assert.equal(again.cached, true);
  assert.equal(calls.length, 1);
  const fresh = await service.suggest({ image, facts: landscape, regenerate: true, avoid: ["Wrong guess"] });
  assert.equal(fresh.cached, false);
  assert.equal(calls.length, 2);
  assert.match(JSON.parse(calls[1].options.body).contents[0].parts[0].text, /Wrong guess/);
});

test("failures give clear errors: no key, bad key, wrong model, bad answer, rate limit with retry", async () => {
  await assert.rejects(() => createKeywordService({ env: {}, fetchImpl: fakeFetch([]) }).suggest({ image, facts: landscape }), (e) => e.code === "not_configured" && e.status === 503);
  const run = (responses) => createKeywordService({ env, fetchImpl: fakeFetch(responses) }).suggest({ image, facts: landscape });
  await assert.rejects(() => run([{ status: 403 }]), (e) => e.code === "auth" && !/secret-key/.test(e.message));
  await assert.rejects(() => run([{ status: 404 }]), (e) => e.code === "model");
  await assert.rejects(() => run([{ status: 200, body: { candidates: [{ content: { parts: [{ text: "not json" }] } }] } }]), (e) => e.code === "bad_response");
  await assert.rejects(() => run([{ status: 200, body: { candidates: [], promptFeedback: { blockReason: "SAFETY" } } }]), (e) => e.code === "bad_response");
  // a temporary 503 is retried and then works
  const ok = await run([{ status: 503 }, { status: 200, body: geminiBody(gojo) }]);
  assert.ok(ok.keywords.length > 0);
});

test("a persistent rate limit is reported with the wait time", async () => {
  const service = createKeywordService({ env, fetchImpl: fakeFetch([{ status: 429, headers: { "retry-after": "0" } }, { status: 429, headers: { "retry-after": "0" } }, { status: 429, headers: { "retry-after": "7" } }]) });
  await assert.rejects(() => service.suggest({ image, facts: landscape }), (e) => e.code === "rate_limited" && e.status === 429 && e.retryAfterSeconds === 7);
});

test("our own request limit protects the paid API", async () => {
  const service = createKeywordService({ env: { ...env, AI_RATE_PER_MINUTE: "2" }, fetchImpl: fakeFetch([1, 2, 3].map(() => ({ status: 200, body: geminiBody(gojo) }))) });
  await service.suggest({ image: { ...image, buffer: Buffer.from("a") }, facts: landscape });
  await service.suggest({ image: { ...image, buffer: Buffer.from("b") }, facts: landscape });
  await assert.rejects(() => service.suggest({ image: { ...image, buffer: Buffer.from("c") }, facts: landscape }), (e) => e.status === 429 && e.retryAfterSeconds >= 1);
});

test("limiter: never more than N at once, everything finishes, errors free the place", async () => {
  const limiter = createLimiter(2);
  let running = 0, peak = 0;
  const job = (fail) => limiter.run(async () => {
    running += 1; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 10));
    running -= 1;
    if (fail) throw new Error("boom");
    return "done";
  });
  const results = await Promise.allSettled([job(), job(true), job(), job(), job(true), job()]);
  assert.equal(peak, 2);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 4);
  assert.deepEqual(limiter.stats(), { active: 0, waiting: 0, max: 2 });
  const window = createRateWindow({ max: 2, windowMs: 1000 });
  assert.equal(window.take(0).ok, true);
  assert.equal(window.take(1).ok, true);
  assert.equal(window.take(2).ok, false);
  assert.equal(window.take(1001).ok, true);
});
