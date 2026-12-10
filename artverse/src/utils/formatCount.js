// Shortens a number for display, for example 120000 becomes { value: "120", suffix: "K" }.
// The suffix is separate so the UI can color it differently.
const formatCount = (n) => {
  if (!n && n !== 0) return { value: '—', suffix: '' }; // no data yet
  if (n >= 1_000_000) return { value: (n / 1_000_000).toFixed(1), suffix: 'M' };
  if (n >= 1_000) {
    const k = n / 1_000;
    return { value: Number.isInteger(k) ? k.toString() : k.toFixed(1), suffix: 'K' };
  }
  return { value: n.toString(), suffix: '' };
};

// A short text for the numbers on the artwork cards: 950, 1.2k, 35k, 1.4m
export const formatCompact = (n) => {
  const value = Number(n);
  if (!Number.isFinite(value) || value < 0) return '0';
  const short = (divided) => (divided >= 10 ? String(Math.floor(divided)) : String(Math.floor(divided * 10) / 10));
  if (value >= 1_000_000) return `${short(value / 1_000_000)}m`;
  if (value >= 1_000)     return `${short(value / 1_000)}k`;
  return String(Math.floor(value));
};

export default formatCount;
