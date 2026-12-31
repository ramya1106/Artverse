// Colours and shapes for the celebration. Pure data and maths, no browser code.

// Fireworks: pairs of [main, accent]. Gold, champagne, silver, purple, pink and friends.
export const PALETTES = [
  ['#ffd86b', '#ffb347'], // gold
  ['#fff0c9', '#f5d9a0'], // champagne
  ['#ffffff', '#cfd8ff'], // silver
  ['#b78aff', '#7c5cff'], // purple
  ['#ff6fa8', '#ff9bc6'], // pink
  ['#6fe3ff', '#b6f3ff'], // ice blue
  ['#6bffc8', '#b6ffe6'], // mint
  ['#ff9a4d', '#ffd36b'], // amber
  ['#ff4d5e', '#ffb3b9'], // ruby
];

// Paper confetti: [front, back]. The back side is a little darker, so pieces flash as they flip in the air.
export const CONFETTI = [
  ['#f5c76a', '#c9993a'], ['#ffe08a', '#d6ad4d'], ['#f7e7c3', '#cbb78c'], ['#e8e5f2', '#a9a4c0'], ['#ffffff', '#bdb8cf'],
  ['#b78aff', '#7d55d6'], ['#d9b8ff', '#9a70d6'], ['#ff6fa8', '#c8447a'], ['#ff9bc6', '#cf6a98'], ['#55e6c1', '#2fae8e'],
  ['#79c7ff', '#4a93cc'], ['#ff9f43', '#cc7416'], ['#ff5d73', '#c93049'],
];

// Unit vectors for the way the stars of a firework fly out. Lengths are between 0 and 1 (1 = full speed).
export const burstVectors = (type, n) => {
  const out = [];
  if (type === 'ring') {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a), Math.sin(a)]); }
  } else if (type === 'heart') {
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); // up is negative on screen
      out.push([x / 17, y / 17]);
    }
  } else { // 'sphere': a ball of stars seen from the side, so most of them end up near the edge, like a real shell
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z);
      out.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  return out;
};

// Which kind of firework next. Weights make the common ones common.
export const FIREWORK_TYPES = ['peony', 'chrysanthemum', 'willow', 'ring', 'heart', 'double', 'crackle'];
const WEIGHTS = [3, 3, 2, 2, 1, 2, 2];
export const pickType = (r = Math.random()) => {
  let t = r * WEIGHTS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < WEIGHTS.length; i++) { t -= WEIGHTS[i]; if (t <= 0) return FIREWORK_TYPES[i]; }
  return FIREWORK_TYPES[0];
};
