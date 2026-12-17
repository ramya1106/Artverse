
const LogoA = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="-4 -19.5 208 208"
    role="img"
    aria-label="A"
    style={{
      display: 'inline-block',
      height: '0.8em',
      width: '0.8em',
      marginRight: '0.1em',
      verticalAlign: 'baseline',
    }}
  >
    <style>{`
      .logo-a-main {
        fill: #0A0A0A;
      }
      .logo-a-white {
        fill: #FFFFFF;
        stroke: #0A0A0A;
        stroke-width: 4;
      }
      @media (prefers-color-scheme: dark) {
        .logo-a-main {
          fill: #EFE9E1;
        }
        .logo-a-white {
          stroke: none;
        }
      }
    `}</style>

    <mask
      id="logo-a-cut"
      maskUnits="userSpaceOnUse"
      x="-60"
      y="-60"
      width="320"
      height="320"
    >
      <rect x="-60" y="-60" width="320" height="320" fill="#fff" />
      <path
        d="M38 92 L64 92 L100 146.6 L136 92 L162 92 L100 186 Z"
        fill="#000"
        stroke="#000"
        strokeWidth="8"
      />
      <g
        transform="rotate(8 100 40)"
        fill="#000"
        stroke="#000"
        strokeWidth="9"
        strokeLinejoin="round"
      >
        <path d="M72 36 C72 10 86 -14 108 -18 C126 -21 142 -10 148 6 L140 10 C134 -2 124 -4 118 6 C114 14 120 26 128 36 Z" />
        <rect x="66" y="31.5" width="68" height="19" rx="9.5" />
        <circle cx="146" cy="13" r="11" />
      </g>
    </mask>

    <path
      d="M92 14 L108 14 L174 186 L146 186 L100 66 L54 186 L26 186 Z"
      className="logo-a-main"
      mask="url(#logo-a-cut)"
    />

    <path
      d="M38 92 L64 92 L100 146.6 L136 92 L162 92 L100 186 Z"
      fill="#C0392B"
    />

    <g transform="rotate(8 100 40)">
      <path
        d="M72 36 C72 10 86 -14 108 -18 C126 -21 142 -10 148 6 L140 10 C134 -2 124 -4 118 6 C114 14 120 26 128 36 Z"
        fill="#D23A2A"
      />
      <g className="logo-a-white">
        <rect x="66" y="31.5" width="68" height="19" rx="9.5" />
        <circle cx="146" cy="13" r="11" />
      </g>
    </g>
  </svg>
);

export default LogoA;
