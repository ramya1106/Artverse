// Flexible, tight layout for the Latest section only (the Gallery uses balancedLayout.js).
// Landscapes are paired into stacks (one above the other, as tall as a portrait beside them); portraits and other
// shapes stand alone at their own shape. Units keep upload order and are cut into rows of one height that fill the
// width exactly (dynamic programming, rows close to a target height). No limit on pictures per row, small gaps.
// A short last row is centred and not blown up. Every tile keeps the shape of its artwork.

const LANDSCAPE = 16 / 9, PORTRAIT = 9 / 16, TOLERANCE = 0.03, UNKNOWN = 3 / 4;
const LAST_GROWTH = 1.1, MIN_RATIO = 0.75, MAX_RATIO = 1.5;

// On a laptop / desktop every full row has exactly 6 columns (a stack of two landscapes is one column), and its target
// height is the average of a full row of 6 stacks and a full row of 6 portraits, so the last row is not blown up.
export const latestSettingsFor = (w) => {
  if (w < 540) return { targetHeight: 230, gap: 6 };
  if (w < 960) return { targetHeight: 290, gap: 8 };
  const gap = 8, column = (w - gap * 5) / 6;
  return { targetHeight: Math.round((column * (9 / 8) + gap + column * (16 / 9)) / 2), gap, perRow: 6 };
};

const kindOf = (a) => {
  const w = Number(a.width), h = Number(a.height);
  if (!(w > 0 && h > 0)) return { kind: 'other', ratio: UNKNOWN };
  const r = w / h;
  if (Math.abs(r / LANDSCAPE - 1) <= TOLERANCE) return { kind: 'landscape', ratio: LANDSCAPE };
  if (Math.abs(r / PORTRAIT - 1) <= TOLERANCE) return { kind: 'portrait', ratio: PORTRAIT };
  return { kind: 'other', ratio: r };
};

const buildUnits = (items) => {
  const units = [];
  let pending = null;
  for (const a of items) {
    const s = kindOf(a);
    if (s.kind === 'landscape') {
      if (pending) { pending.items.push(a); pending = null; }
      else { pending = { type: 'stack', items: [a] }; units.push(pending); }
    } else units.push({ type: 'single', items: [a], ratio: s.ratio });
  }
  for (const u of units) if (u.type === 'stack' && u.items.length === 1) { u.type = 'single'; u.ratio = LANDSCAPE; }
  return units;
};

const A = (u) => (u.type === 'stack' ? 8 / 9 : u.ratio);
const B = (u, gap) => (u.type === 'stack' ? (-8 / 9) * gap : 0);
const fillHeight = (units, i, j, width, gap) => {
  let a = 0, b = 0;
  for (let k = i; k < j; k++) { a += A(units[k]); b += B(units[k], gap); }
  return (width - gap * (j - i - 1) - b) / a;
};

const chooseRows = (units, width, gap, target, perRow) => {
  const n = units.length, best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) for (let i = j - 1; i >= 0; i--) {
    if (perRow && (j - i > perRow || (j < n && j - i < perRow))) { if (j - i > perRow) break; continue; } // laptop: full rows have exactly perRow columns
    const h = fillHeight(units, i, j, width, gap);
    if (!(h > 0)) continue;
    if (!perRow && h < target * MIN_RATIO * 0.5) break; // too many units for one row; going further left only makes it shorter
    const ratio = h / target;
    const cost = j === n && ratio > 1
      ? 0.6 * Math.max(0, ratio - LAST_GROWTH) ** 2 + 0.02 * (ratio - 1) ** 2
      : (ratio - 1) ** 2 + (ratio < MIN_RATIO || ratio > MAX_RATIO ? 25 : 0);
    if (best[i] + cost < best[j]) { best[j] = best[i] + cost; from[j] = i; }
  }
  const cuts = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift([from[j], j]);
  return cuts;
};

export const computeLatestLayout = (artworks, containerWidth) => {
  const items = (artworks || []).filter(Boolean);
  if (!(containerWidth > 0) || items.length === 0) return { height: 0, tiles: [], rows: [] };
  const { targetHeight, gap, perRow } = latestSettingsFor(containerWidth);
  const units = buildUnits(items);
  const cuts = chooseRows(units, containerWidth, gap, targetHeight, perRow);
  const tiles = [], rows = [];
  let y = 0;
  cuts.forEach(([i, j], r) => {
    const isLast = r === cuts.length - 1;
    const fill = fillHeight(units, i, j, containerWidth, gap);
    const capped = isLast && fill > targetHeight * LAST_GROWTH;
    const exact = capped ? targetHeight * LAST_GROWTH : fill;
    const rowHeight = Math.floor(exact);
    const widths = [];
    for (let k = i; k < j; k++) widths.push(Math.floor(units[k].type === 'stack' ? (8 / 9) * (exact - gap) : units[k].ratio * exact));
    if (!capped) {
      let spare = containerWidth - (widths.reduce((a, b) => a + b, 0) + gap * (j - i - 1));
      for (let k = 0; spare > 0 && k < widths.length; k++, spare--) widths[k] += 1;
    }
    const rowWidth = widths.reduce((a, b) => a + b, 0) + gap * (j - i - 1);
    let x = Math.max(0, Math.floor((containerWidth - rowWidth) / 2));
    rows.push({ y, height: rowHeight, left: x, right: containerWidth - x - rowWidth });
    for (let k = i; k < j; k++) {
      const u = units[k], width = widths[k - i];
      if (u.type === 'stack') {
        const top = Math.floor((rowHeight - gap) / 2);
        tiles.push({ artwork: u.items[0], x, y, width, height: top, row: r });
        tiles.push({ artwork: u.items[1], x, y: y + top + gap, width, height: rowHeight - gap - top, row: r });
      } else tiles.push({ artwork: u.items[0], x, y, width, height: rowHeight, row: r });
      x += width + gap;
    }
    y += rowHeight + gap;
  });
  return { height: Math.max(0, y - gap), tiles, rows };
};
