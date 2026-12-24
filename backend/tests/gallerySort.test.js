import test from "node:test";
import assert from "node:assert/strict";
import { GALLERY_SORTS, DEFAULT_GALLERY_SORT, gallerySortFor } from "../gallerySort.js";

test("the four sort orders, each ending with _id so pages never reshuffle", () => {
  assert.deepEqual(Object.keys(GALLERY_SORTS).sort(), ["downloads", "latest", "oldest", "views"]);
  assert.deepEqual(GALLERY_SORTS.views, { views: -1, date_created: -1, _id: -1 });
  assert.deepEqual(GALLERY_SORTS.downloads, { downloads: -1, date_created: -1, _id: -1 });
  assert.deepEqual(GALLERY_SORTS.latest, { date_created: -1, _id: -1 });
  assert.deepEqual(GALLERY_SORTS.oldest, { date_created: 1, _id: 1 });
  for (const spec of Object.values(GALLERY_SORTS)) assert.equal(Object.keys(spec).at(-1), "_id");
});

test("no sort means the order the gallery always had; unknown values are refused", () => {
  assert.equal(DEFAULT_GALLERY_SORT, "latest");
  assert.equal(gallerySortFor(undefined), GALLERY_SORTS.latest);
  assert.equal(gallerySortFor("views"), GALLERY_SORTS.views);
  for (const bad of ["", "VIEWS", "constructor", "__proto__", "views,latest", ["views"], { views: 1 }, 1, null]) assert.equal(gallerySortFor(bad), null, String(bad));
});
