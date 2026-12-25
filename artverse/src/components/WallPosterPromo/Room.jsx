// The room behind the framed artworks: a dark, cosy corner drawn in code (no image file). Illustration only.
const leaf = (cx, cy, rot, s = 1) => (
  <ellipse key={`${cx}-${cy}-${rot}`} cx={cx} cy={cy} rx={9 * s} ry={20 * s} transform={`rotate(${rot} ${cx} ${cy})`} fill="url(#leafG)" />
);

const Room = () => (
  <svg viewBox="0 0 640 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"
       style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
    <defs>
      <linearGradient id="wallG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b2b2d" /><stop offset="1" stopColor="#1a1a1c" /></linearGradient>
      <radialGradient id="glowG" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#ffb25a" stopOpacity="0.38" /><stop offset="1" stopColor="#ffb25a" stopOpacity="0" /></radialGradient>
      <linearGradient id="floorG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a1c12" /><stop offset="1" stopColor="#140d08" /></linearGradient>
      <linearGradient id="leatherG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#b5692f" /><stop offset="1" stopColor="#6e3a17" /></linearGradient>
      <linearGradient id="woodG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a3a22" /><stop offset="1" stopColor="#3a2312" /></linearGradient>
      <linearGradient id="leafG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4f9a4a" /><stop offset="1" stopColor="#1f5a2b" /></linearGradient>
    </defs>

    <rect width="640" height="440" fill="url(#wallG)" />
    <rect y="366" width="640" height="74" fill="url(#floorG)" />
    <rect y="360" width="640" height="8" fill="#0d0d0e" />
    <circle cx="95" cy="300" r="230" fill="url(#glowG)" />

    {/* floor lamp */}
    <line x1="62" y1="250" x2="62" y2="404" stroke="#0e0e0e" strokeWidth="3" />
    <ellipse cx="62" cy="406" rx="30" ry="6" fill="#0e0e0e" />
    <path d="M42 222 L82 222 L94 254 L30 254 Z" fill="#151515" />
    <ellipse cx="62" cy="256" rx="24" ry="7" fill="#ffd9a0" opacity="0.9" />

    {/* armchair */}
    <rect x="124" y="296" width="132" height="76" rx="28" fill="url(#leatherG)" />
    <rect x="112" y="340" width="156" height="42" rx="14" fill="url(#leatherG)" />
    <rect x="104" y="322" width="34" height="62" rx="14" fill="#8a4a1f" />
    <rect x="242" y="322" width="34" height="62" rx="14" fill="#8a4a1f" />
    <rect x="124" y="384" width="8" height="18" fill="#1a110b" />
    <rect x="248" y="384" width="8" height="18" fill="#1a110b" />
    <path d="M214 338 C234 334 252 346 250 392 L220 392 C226 372 212 356 214 338 Z" fill="#cdb894" opacity="0.92" />

    {/* sideboard with things on it */}
    <rect x="304" y="326" width="336" height="48" fill="url(#woodG)" />
    <rect x="300" y="319" width="344" height="9" fill="#6a4529" />
    <line x1="418" y1="328" x2="418" y2="374" stroke="#25160b" strokeWidth="2" />
    <line x1="530" y1="328" x2="530" y2="374" stroke="#25160b" strokeWidth="2" />
    <rect x="408" y="342" width="3" height="14" rx="1.5" fill="#1d1109" />
    <rect x="425" y="342" width="3" height="14" rx="1.5" fill="#1d1109" />
    <rect x="318" y="374" width="8" height="24" fill="#2a1a0e" />
    <rect x="618" y="374" width="8" height="24" fill="#2a1a0e" />

    <rect x="326" y="296" width="52" height="9" fill="#7a2f2a" />
    <rect x="330" y="305" width="48" height="8" fill="#2d4a5a" />
    <rect x="324" y="313" width="54" height="6" fill="#c9b27a" />
    <rect x="428" y="302" width="76" height="17" rx="2" fill="#4a2f1b" />
    <ellipse cx="458" cy="302" rx="26" ry="5" fill="#0c0c0c" />
    <ellipse cx="458" cy="302" rx="8" ry="2" fill="#c9a24a" />

    {/* plant */}
    <path d="M560 319 L566 284 L604 284 L610 319 Z" fill="#c8c0b4" />
    <rect x="564" y="280" width="42" height="7" rx="3" fill="#a9a195" />
    {[[585, 252, -35, 1.1], [585, 248, 0, 1.3], [585, 252, 35, 1.1], [578, 262, -60, 0.9], [593, 262, 60, 0.9], [585, 240, -15, 0.9], [585, 240, 18, 0.9]].map(([x, y, r, s]) => leaf(x, y, r, s))}
  </svg>
);

export default Room;
