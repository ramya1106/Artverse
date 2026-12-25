// Gallery layout for the gallery and the Latest section. The positions are worked out here, from the artworks
// themselves, and every picture keeps its own shape (never stretched, cropped or distorted).
//
// Rules
//   Laptop / desktop: a row holds 3 or 4 pictures when it has a landscape in it, and up to 6 when it is all portraits.
//   Tablet:           2 or 3 pictures when it has a landscape in it, up to 4 for portraits.
//   Phone:            always 2 per row (two equal columns, each picture at its own shape), for landscape and portrait alike.
// Pictures stay in upload order. On laptop and tablet each row has ONE height and fills the width exactly; the cut
// points are chosen so every row stays close to a comfortable height. The last row may be short: it is centred and
// not blown up.
//
// The function is pure: same input, same output, which is what the tests rely on.

export const LANDSCAPE_RATIO = 16 / 9; // width / height
export const PORTRAIT_RATIO  = 9 / 16;
const UNKNOWN_RATIO = 3 / 4;           // same default the cards always used when the size is missing
const LAST_ROW_MAX_GROWTH = 1.1;       // a short last row may grow to 110% of the ideal height, no more
const MIN_ROW_RATIO = 0.7;             // a row shorter / taller than this share of the ideal height is almost never chosen
const MAX_ROW_RATIO = 1.45;
const MIN_SHARE_OF_FAIR = 0.6;         // a picture should get at least 60% of an equal share (1 / most per row) of the row
const MAX_SHARE = 0.5;                 // and never more than half of it

// gap, how many pictures a row may hold with / without a landscape in it, and the fewest per full row.
export const layoutSettingsFor = (containerWidth) => {
  if (containerWidth < 540) return { mode: 'columns', gap: 12, columns: 2 };
  const [gap, maxWide, maxPortrait, minPerRow] = containerWidth < 960 ? [14, 3, 4, 2] : [16, 4, 6, 3];
  // The ideal row height is the height of a row with the average number of pictures, one for each kind of row.
  const rowHeight = (count, ratio) => (containerWidth - gap * (count - 1)) / (count * ratio);
  const avgWide = (maxWide + minPerRow) / 2, avgPortrait = maxPortrait - 0.5;
  return {
    mode: 'rows', gap, maxWide, maxPortrait, minPerRow,
    wideHeight: rowHeight(avgWide, LANDSCAPE_RATIO),
    portraitHeight: rowHeight(avgPortrait, PORTRAIT_RATIO),
  };
};

const ratioOf = (artwork) => {
  const w = Number(artwork.width), h = Number(artwork.height);
  return w > 0 && h > 0 ? w / h : UNKNOWN_RATIO;
};

// Phone: two equal columns, each picture at its own shape, the next one goes under the shorter column.
const columnLayout = (items, containerWidth, { gap, columns }) => {
  const colWidth = Math.floor((containerWidth - gap * (columns - 1)) / columns);
  const heights = new Array(columns).fill(0);
  const tiles = [];
  items.forEach((artwork) => {
    let col = 0;
    for (let c = 1; c < columns; c++) if (heights[c] < heights[col] - 1e-9) col = c;
    const height = Math.max(1, Math.round(colWidth / ratioOf(artwork)));
    tiles.push({ artwork, x: col * (colWidth + gap), y: heights[col], width: colWidth, height, row: Math.floor(tiles.length / columns) });
    heights[col] += height + gap;
  });
  return { height: Math.max(0, Math.max(...heights) - gap), tiles, rows: [] };
};

// Laptop / tablet: cuts the pictures into rows (dynamic programming) so every row is close to its ideal height.
const rowLayout = (items, width, s) => {
  const { gap, maxWide, maxPortrait, minPerRow, wideHeight, portraitHeight, exactPerRow } = s;
  const ideal0 = exactPerRow ? ((width - gap * (exactPerRow - 1)) / exactPerRow) / PORTRAIT_RATIO : null;
  const ratios = items.map(ratioOf);
  const minShare = MIN_SHARE_OF_FAIR / maxWide; // fewest share of the row a picture should get
  const n = items.length;
  const info = (i, j) => { // fill height and ideal height of a row holding items i..j-1
    let sum = 0, wide = false;
    for (let k = i; k < j; k++) { sum += ratios[k]; if (ratios[k] >= 1) wide = true; }
    return { h: (width - gap * (j - i - 1)) / sum, ideal: ideal0 || (wide ? wideHeight : portraitHeight), wide };
  };
  const best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = j - 1; i >= Math.max(0, j - Math.max(maxPortrait, exactPerRow || 0)); i--) {
      if (best[i] === Infinity) continue;
      const count = j - i;
      const { h, ideal, wide } = info(i, j);
      if (exactPerRow) { if (count > exactPerRow || (j < n && count < exactPerRow)) continue; } // every full row has exactly this many
      else if (count > (wide ? maxWide : maxPortrait)) continue;
      let cost;
      if (j === n) {
        const grown = Math.min(h, ideal * LAST_ROW_MAX_GROWTH) / ideal;
        cost = 0.3 * (grown - 1) ** 2 + 0.3 * Math.max(0, minPerRow - count) + (h < ideal * MIN_ROW_RATIO ? 25 : 0);
      } else {
        if (!exactPerRow && count < minPerRow) continue;
        const ratio = h / ideal;
        cost = (ratio - 1) ** 2 + (ratio < MIN_ROW_RATIO || ratio > MAX_ROW_RATIO ? 25 : 0);
      }
      // No picture may be squeezed into a sliver or take most of the row (a portrait beside a very wide picture)
      const used = j === n ? Math.min(h, ideal * LAST_ROW_MAX_GROWTH) : h;
      for (let k = i; !exactPerRow && k < j; k++) {
        const share = (ratios[k] * used) / width;
        if (share < minShare) cost += 40 * (minShare - share) / minShare;
        else if (share > MAX_SHARE) cost += 40 * (share - MAX_SHARE) / MAX_SHARE;
      }
      if (best[i] + cost < best[j]) { best[j] = best[i] + cost; from[j] = i; }
    }
  }
  const cuts = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift([from[j], j]);

  const tiles = [], rowInfo = [];
  let y = 0;
  cuts.forEach(([i, j], rowIndex) => {
    const { h, ideal } = info(i, j);
    const isLast = rowIndex === cuts.length - 1;
    const exact = isLast ? Math.min(h, ideal * LAST_ROW_MAX_GROWTH) : h;
    const rowHeight = Math.floor(exact);
    const widths = [];
    for (let k = i; k < j; k++) widths.push(Math.floor(ratios[k] * exact));
    if (!isLast || exact === h) { // a full row ends flush with both edges: hand out the pixels lost to rounding
      let spare = width - (widths.reduce((a, b) => a + b, 0) + gap * (j - i - 1));
      for (let k = 0; spare > 0 && k < widths.length; k++, spare--) widths[k] += 1;
    }
    const rowWidth = widths.reduce((a, b) => a + b, 0) + gap * (j - i - 1);
    let x = Math.max(0, Math.floor((width - rowWidth) / 2));
    rowInfo.push({ y, height: rowHeight, left: x, right: width - x - rowWidth });
    for (let k = i; k < j; k++) {
      tiles.push({ artwork: items[k], x, y, width: widths[k - i], height: rowHeight, row: rowIndex });
      x += widths[k - i] + gap;
    }
    y += rowHeight + gap;
  });
  return { height: Math.max(0, y - gap), tiles, rows: rowInfo };
};

// computeLayout(artworks, containerWidth) -> { height, tiles: [{ artwork, x, y, width, height, row }], rows: [{ y, height, left, right }] }
// Positions are in pixels inside a box of containerWidth. Tiles come out in upload order.
export const computeLayout = (artworks, containerWidth, settings) => {
  const items = (artworks || []).filter(Boolean);
  if (!(containerWidth > 0) || items.length === 0) return { height: 0, tiles: [], rows: [] };
  const s = settings || layoutSettingsFor(containerWidth);
  return s.mode === 'columns' ? columnLayout(items, containerWidth, s) : rowLayout(items, containerWidth, s);
};
