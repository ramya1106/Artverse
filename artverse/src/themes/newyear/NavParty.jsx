import { useRef, useState } from 'react';
import useFireworks from './useFireworks.js';

// The navbar party: small fireworks across the bar, and balloon numbers in the middle that turn 2026 into 2027.
const SHAPES = {
  2: 'M7 11C8 4 23 3 23 12C23 18 13 23 7 32H24',
  0: 'M15.5 5C4 5 4 32 15.5 32S27 5 15.5 5Z',
  6: 'M22 6C11 8 7 17 7 23C7 35 24 35 24 23C24 13 10 14 8 21',
  7: 'M7 6H24C17 15 13 23 12 32',
};

const Balloon = ({ digit, id }) => (
  <svg viewBox="0 0 31 38" aria-hidden="true">
    {/* userSpaceOnUse: a straight stroke has no box of its own for a gradient to fill */}
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="27" y2="36">
      <stop offset="0" stopColor="#fff3b8" />
      <stop offset=".35" stopColor="#ffc93c" />
      <stop offset=".62" stopColor="#b9790f" />
      <stop offset=".82" stopColor="#ffd966" />
      <stop offset="1" stopColor="#a86b0a" />
    </linearGradient>
    <path d={SHAPES[digit]} stroke={`url(#${id})`} strokeWidth="9" />
    <path d={SHAPES[digit]} stroke="#fff" strokeOpacity=".65" strokeWidth="2" transform="translate(-1.6 -1.6)" strokeDasharray="9 30" />
  </svg>
);

// Navbar: a small rocket about once a second
const NAV = { every: [0.6, 1.2], power: 1, stars: 40, climb: 108, volley: [0.2, 0.38, 0.62, 0.8] };

const NavParty = () => {
  const canvasRef = useRef(null);
  const burstRef = useFireworks(canvasRef, NAV);
  const [year, setYear] = useState('2026');
  const change = () => { setYear('2027'); burstRef.current(); };

  return (
    <div className="ny-nav-party">
      <canvas ref={canvasRef} aria-hidden="true" />
      <button type="button" className="ny-year" onClick={change} aria-label={year === '2026' ? '2026. Change to 2027' : '2027'}>
        {[...year].map((digit, i) => (
          // The key includes the digit, so a new balloon inflates when the digit changes
          <span key={`${i}-${digit}`} className="ny-balloon" style={{ '--i': i }}>
            <Balloon digit={digit} id={`ny-gold-${i}`} />
          </span>
        ))}
      </button>
    </div>
  );
};

export default NavParty;
