import test from "node:test";
import assert from "node:assert/strict";
import { resolveMaxPixels, SHARP_PIXEL_CEILING, DEFAULT_MAX_MEGAPIXELS } from "../preview.js";

test("default is 200 MP", () => { for (const v of [undefined, "", "abc", "0", "-5", NaN]) assert.equal(resolveMaxPixels(v), DEFAULT_MAX_MEGAPIXELS * 1e6); });
test("a configured value is used, in megapixels", () => { assert.equal(resolveMaxPixels("100"), 100_000_000); assert.equal(resolveMaxPixels("150.5"), 150_500_000); });
test("it can never exceed Sharp's own ceiling", () => { assert.equal(resolveMaxPixels("5000"), SHARP_PIXEL_CEILING); assert.equal(resolveMaxPixels("268.4"), 268_400_000); assert.ok(resolveMaxPixels("269") <= SHARP_PIXEL_CEILING); });
