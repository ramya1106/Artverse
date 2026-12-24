// The two main sections of the gallery
export const DEVICES = ['Mobile', 'Desktop'];

// The subcategories under each one. "All" is a filter only, it is not a real category.
export const FILTER_CATEGORIES = ['All', 'Top', 'Premium', 'Live Wallpapers'];

// What the subcategory dropdown offers for each main category (Mobile or Desktop). Both have the same
// list today. If one ever gets its own subcategories, only this needs to change.
export const SUBCATEGORIES = {
  Mobile:  FILTER_CATEGORIES,
  Desktop: FILTER_CATEGORIES,
};

export const ITEMS_PER_PAGE = 12;

// The "Sort by" choices of the public gallery. The values are what GET /artverse/artworks?sort= accepts (backend/gallerySort.js).
export const SORT_OPTIONS = [
  { value: 'views',     label: 'Most Viewed' },
  { value: 'latest',    label: 'Latest' },
  { value: 'oldest',    label: 'Oldest' },
  { value: 'downloads', label: 'Most Downloaded' },
];
export const DEFAULT_SORT = 'views';
