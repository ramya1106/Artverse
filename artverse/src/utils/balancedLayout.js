// Balanced, editorial layout for the gallery and the Latest section.
//
// The artist uploads only two shapes: Landscape 16:9 and Portrait 9:16. The browser's CSS columns cannot
// balance those (a lone landscape leaves a gap, an odd count leaves the last column short), so the
// positions are worked out here, from the artworks themselves. Nothing is hardcoded to a count or a place.
//
// How it works
//   1. Landscapes are put together two at a time into a "stack" (one above the other). A stack has the
//      same height as a portrait next to it, because both sit in a row of one height.
//   2. A portrait, an odd landscape left over, or any artwork with another shape is a "single" unit, shown
//      at its own shape.
//   3. The units are cut into rows. Every row has ONE height and is stretched so the row fills the width
//      exactly. The cut points are chosen by dynamic programming, so that all rows end up close to the
//      target height (no row too tall, no row too short, no row left with one lonely tile).
//   4. The last row can be short. It is centred (never pushed to the right edge) and not stretched much.
//
// Every tile has exactly the shape of its artwork (16:9, 9:16, or the artwork's own shape), so a picture is
// never stretched. The function is pure: same input, same output, which is what the tests rely on.

export const LANDSCAPE_RATIO = 16 / 9; // width / height
export const PORTRAIT_RATIO  = 9 / 16;
const SHAPE_TOLERANCE = 0.03;          // an artwork within 3% of 16:9 or 9:16 counts as that shape
const UNKNOWN_RATIO   = 3 / 4;         // same default the cards always used when the size is missing
const LAST_ROW_MAX_GROWTH = 1.1;       // a short last row may grow to 110% of the target height, no more

// Target row height and gap for a container width. Phones get smaller tiles so two or three fit a row.
export const layoutSettingsFor = (containerWidth) => {
  if (containerWidth < 540) return { targetHeight: 230, gap: 12 };
  if (containerWidth < 960) return { targetHeight: 290, gap: 14 };
  return { targetHeight: 360, gap: 16 };
};

// 'landscape' and 'portrait' are the two promised shapes (snapped to exactly 16:9 / 9:16). Anything else keeps
// its own width/height as 'other', so it is still shown without distortion.
const shapeOf = (artwork) => {
  const w = Number(artwork.width), h = Number(artwork.height);
  if (!(w > 0 && h > 0)) return { kind: 'other', ratio: UNKNOWN_RATIO };
  const ratio = w / h;
  if (Math.abs(ratio / LANDSCAPE_RATIO - 1) <= SHAPE_TOLERANCE) return { kind: 'landscape', ratio: LANDSCAPE_RATIO };
  if (Math.abs(ratio / PORTRAIT_RATIO  - 1) <= SHAPE_TOLERANCE) return { kind: 'portrait',  ratio: PORTRAIT_RATIO };
  return { kind: 'other', ratio };
};

// Units. Width of a unit in a row of height h is  a*h + b  (b depends on the gap, only for stacks).
//   single: width = ratio * h
//   stack:  two tiles of height (h - gap) / 2 and width 16/9 of that:  width = 8/9 * (h - gap)
const buildUnits = (artworks) => {
  const units = [];
  let pending = null; // the stack still waiting for its second landscape
  for (const artwork of artworks) {
    const shape = shapeOf(artwork);
    if (shape.kind === 'landscape') {
      if (pending) { pending.items.push(artwork); pending = null; }
      else { pending = { type: 'stack', items: [artwork] }; units.push(pending); }
    } else {
      units.push({ type: 'single', items: [artwork], ratio: shape.ratio });
    }
  }
  // An odd landscape stays alone at its own shape
  for (const unit of units) {
    if (unit.type === 'stack' && unit.items.length === 1) { unit.type = 'single'; unit.ratio = LANDSCAPE_RATIO; }
  }
  return units;
};

const unitA = (unit) => (unit.type === 'stack' ? 8 / 9 : unit.ratio);
const unitB = (unit, gap) => (unit.type === 'stack' ? (-8 / 9) * gap : 0);

// The height that makes units[i..j) fill the width exactly
const fillHeight = (units, i, j, width, gap) => {
  let a = 0, b = 0;
  for (let k = i; k < j; k++) { a += unitA(units[k]); b += unitB(units[k], gap); }
  return (width - gap * (j - i - 1) - b) / a;
};

// Cuts the units into rows. cost(row) is how far its filled height is from the target, so the best set of
// cuts keeps every row near the target. The last row is allowed to be short (it is not stretched).
const chooseRows = (units, width, gap, target) => {
  const n = units.length;
  const best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = 0; i < j; i++) {
      if (best[i] === Infinity) continue;
      const h = fillHeight(units, i, j, width, gap);
      if (!(h > 0)) continue; // too many units for one row
      const ratio = h / target;
      let cost;
      if (j === n && ratio > 1) cost = 0.6 * Math.max(0, ratio - LAST_ROW_MAX_GROWTH) ** 2 + 0.02 * (ratio - 1) ** 2; // short last row: fine, but not tiny
      else cost = (ratio - 1) ** 2 + (ratio < 0.6 || ratio > 1.5 ? 25 : 0); // far from the target is almost never chosen
      if (best[i] + cost < best[j]) { best[j] = best[i] + cost; from[j] = i; }
    }
  }
  const cuts = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift([from[j], j]);
  return cuts;
};

// computeLayout(artworks, containerWidth) -> { height, tiles: [{ artwork, x, y, width, height, row }], rows: [{ y, height, left, right }] }
// Positions are in pixels inside a box of containerWidth. Tiles come out in reading order. rows says where each
// row is and how much room is left on its left and right (equal, because a row is centred).
export const computeLayout = (artworks, containerWidth, settings) => {
  const items = (artworks || []).filter(Boolean);
  if (!(containerWidth > 0) || items.length === 0) return { height: 0, tiles: [], rows: [] };

  const { targetHeight, gap } = settings || layoutSettingsFor(containerWidth);
  const units = buildUnits(items);
  const rows = chooseRows(units, containerWidth, gap, targetHeight);

  const tiles = [], rowInfo = [];
  let y = 0;
  rows.forEach(([i, j], rowIndex) => {
    const isLast = rowIndex === rows.length - 1;
    const fill = fillHeight(units, i, j, containerWidth, gap);
    const rowHeight = Math.floor(isLast ? Math.min(fill, targetHeight * LAST_ROW_MAX_GROWTH) : fill);

    // Widths first, so the row can be centred. A full row is measured with the exact (fractional) height, then the
    // few pixels lost to rounding are handed out one by one, so it ends flush with both edges.
    const exact = isLast ? rowHeight : fill;
    const widths = [];
    for (let k = i; k < j; k++) {
      const unit = units[k];
      widths.push(Math.floor(unit.type === 'stack' ? (8 / 9) * (exact - gap) : unit.ratio * exact));
    }
    if (!isLast) {
      let spare = containerWidth - (widths.reduce((sum, w) => sum + w, 0) + gap * (j - i - 1));
      for (let k = 0; spare > 0 && k < widths.length; k++, spare--) widths[k] += 1;
    }
    const rowWidth = widths.reduce((sum, w) => sum + w, 0) + gap * (j - i - 1);
    let x = Math.max(0, Math.floor((containerWidth - rowWidth) / 2));
    rowInfo.push({ y, height: rowHeight, left: x, right: containerWidth - x - rowWidth });

    for (let k = i; k < j; k++) {
      const unit = units[k], width = widths[k - i];
      if (unit.type === 'stack') {
        const top = Math.floor((rowHeight - gap) / 2), bottom = rowHeight - gap - top;
        tiles.push({ artwork: unit.items[0], x, y, width, height: top, row: rowIndex });
        tiles.push({ artwork: unit.items[1], x, y: y + top + gap, width, height: bottom, row: rowIndex });
      } else {
        tiles.push({ artwork: unit.items[0], x, y, width, height: rowHeight, row: rowIndex });
      }
      x += width + gap;
    }
    y += rowHeight + gap;
  });

  return { height: Math.max(0, y - gap), tiles, rows: rowInfo };
};
