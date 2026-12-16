// The "A" of the ARTVERSE wordmark, drawn as the brand icon. It is as tall as the capital letters
// beside it (Bebas Neue caps are 0.7em) and sits on the same baseline.
const LogoA = () => (
  <svg
    viewBox="26 14 148 172"
    role="img"
    aria-label="A"
    style={{ display: 'inline-block', height: '0.7em', width: '0.602em', marginRight: '0.1em', verticalAlign: 'baseline' }}
  >
    <mask id="logo-a-cut" maskUnits="userSpaceOnUse" x="-20" y="-20" width="240" height="240">
      <rect x="-20" y="-20" width="240" height="240" fill="#fff" />
      <path d="M38 92 L64 92 L100 146.6 L136 92 L162 92 L100 186 Z" fill="#000" stroke="#000" strokeWidth="8" />
    </mask>
    <path d="M92 14 L108 14 L174 186 L146 186 L100 66 L54 186 L26 186 Z" fill="currentColor" mask="url(#logo-a-cut)" />
    <path d="M38 92 L64 92 L100 146.6 L136 92 L162 92 L100 186 Z" fill="#C0392B" />
  </svg>
);

export default LogoA;
