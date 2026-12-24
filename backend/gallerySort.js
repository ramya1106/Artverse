// The sort orders of the public gallery (GET /artverse/artworks?sort=...).
//
// Every order ends with _id, so two artworks that are equal on everything else never swap places between pages.
// Most viewed and most downloaded fall back to the creation date (newest first) when the counts are equal.
// The counters are never set from the browser (see the schema), they only change with an atomic $inc.
// An older artwork that has no counter field at all is sorted as if it had the lowest count.
export const GALLERY_SORTS = {
  views:     { views: -1, date_created: -1, _id: -1 },
  downloads: { downloads: -1, date_created: -1, _id: -1 },
  latest:    { date_created: -1, _id: -1 },
  oldest:    { date_created: 1, _id: 1 },
};

// What the route uses when the request has no sort. It is the order the gallery always had, so older
// versions of the website (and anything else that calls the route without sort) see no change.
export const DEFAULT_GALLERY_SORT = "latest";

// The sort for a query value, or null when the value is not one of the four
export const gallerySortFor = (value) => {
  if (value === undefined) return GALLERY_SORTS[DEFAULT_GALLERY_SORT];
  return typeof value === "string" && Object.hasOwn(GALLERY_SORTS, value) ? GALLERY_SORTS[value] : null;
};
