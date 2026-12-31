// The confetti pile on the floor of the screen, as columns of stacked pieces.
//
// Every column is a stack. A piece that lands goes on top of the stack under it (and rolls down to a lower neighbour
// when the heap would be too steep, so the pile forms a natural mound). Sweeping takes pieces off the TOP of the stacks,
// so nothing can ever float in the air. The pile can never grow past columns x maxLayers, so memory stays bounded.
//
// No browser code in here: it can be tested on its own.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const createPile = ({ width, columnWidth = 8, layerHeight = 3.5, maxLayers = 24 }) => {
  const cols = Math.max(1, Math.ceil(width / columnWidth));
  return { width, columnWidth, layerHeight, maxLayers, cols, stacks: Array.from({ length: cols }, () => []), count: 0 };
};

export const columnAt = (pile, x) => clamp(Math.floor(x / pile.columnWidth), 0, pile.cols - 1);

// Height of the pile (in pixels above the floor) in the column under x
export const heightAt = (pile, x) => pile.stacks[columnAt(pile, x)].length * pile.layerHeight;

// Puts a landed piece on the pile. Returns the column it ended up in.
export const addPiece = (pile, x, piece) => {
  piece.fx = x / pile.width; // remembered so the pile can be rebuilt after the window is resized
  let c = columnAt(pile, x);
  for (let i = 0; i < 10; i++) { // angle of repose: roll down while a neighbour is more than 2 layers lower
    const here = pile.stacks[c].length;
    const left = c > 0 ? pile.stacks[c - 1].length : Infinity;
    const right = c < pile.cols - 1 ? pile.stacks[c + 1].length : Infinity;
    if (here - left > 2 && left <= right) c--;
    else if (here - right > 2) c++;
    else break;
  }
  const stack = pile.stacks[c];
  if (stack.length >= pile.maxLayers) {
    stack[Math.floor(Math.random() * stack.length)] = piece; // full: the new piece replaces an old one
  } else {
    stack.push(piece);
    pile.count++;
  }
  return c;
};

// Takes up to n pieces off the top of a column
export const removeTop = (pile, col, n) => {
  const stack = pile.stacks[col], out = [];
  while (n-- > 0 && stack.length) { out.push(stack.pop()); pile.count--; }
  return out;
};

// Sweeping at (px, py) with the given radius. The nearer a column is to the pointer the more it loses. Returns the
// pieces that were swept up: [{ piece, x, y, dx, influence }] (positions on screen, floorY is the bottom edge).
export const sweepPile = (pile, px, py, radius, floorY, strength = 2) => {
  const out = [];
  const first = columnAt(pile, px - radius), last = columnAt(pile, px + radius);
  for (let c = first; c <= last; c++) {
    const stack = pile.stacks[c];
    if (!stack.length) continue;
    const cx = (c + 0.5) * pile.columnWidth, dx = cx - px, influence = 1 - Math.abs(dx) / radius;
    if (influence <= 0) continue;
    const surfaceY = floorY - stack.length * pile.layerHeight;
    if (py < surfaceY - radius * 0.7) continue; // the pointer is too far above this part of the pile
    const n = Math.min(stack.length, Math.ceil(influence * strength));
    for (const piece of removeTop(pile, c, n)) {
      const layer = stack.length; // its old position in the stack
      out.push({ piece, x: cx + (piece.jx || 0), y: floorY - (layer + 0.5) * pile.layerHeight + (piece.jy || 0), dx, influence });
    }
  }
  return out;
};

// A new pile for a new window width, keeping every piece where it was (as a share of the width)
export const rebuildPile = (old, { width, columnWidth, layerHeight, maxLayers }) => {
  const next = createPile({ width, columnWidth, layerHeight, maxLayers });
  for (const stack of old.stacks) for (const piece of stack) addPiece(next, (piece.fx ?? 0.5) * width, piece);
  return next;
};
