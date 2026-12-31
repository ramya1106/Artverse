import { useTheme } from 'styled-components';
import './newyear.css';
import SparklerCursor from './SparklerCursor.jsx';
import NavParty from './NavParty.jsx';
import PageFireworks from './PageFireworks.jsx';

// New Year. Fireworks over the navbar and the page. Every layer ignores clicks, except the year in the navbar.
// Two strings of identical U-shaped loops, the second offset by half a loop. Each loop has a coloured bulb at its lowest point.
const COLORS = ['#ff4d6d', '#ffc83d', '#3ddc97', '#4cc9f0', '#b388ff', '#ff8fab', '#ff9f1c'];
const LOOPS = Array.from({ length: 28 }, (_, i) => ({ i, c: COLORS[i % COLORS.length], c2: COLORS[(i + 3) % COLORS.length], delay: ((i * 0.37) % 2.4).toFixed(2) }));
const Lights = () => (
  <div className="ny-lights">
    {['a', 'b'].map((row) => (
      <div key={row} className={`ny-row ny-row-${row}`}>
        {LOOPS.map((l) => (
          <span key={l.i} className="ny-loop">
            <svg viewBox="0 0 96 14" preserveAspectRatio="none"><path d="M0 0 Q48 24 96 0" /></svg>
            <span className="ny-bulb" style={{ '--c': row === 'a' ? l.c : l.c2, '--delay': `${l.delay}s` }} />
          </span>
        ))}
      </div>
    ))}
  </div>
);

const NewYearTheme = () => {
  const { navHeight } = useTheme();

  return (
    <div className="ny" style={{ '--ny-nav': navHeight }}>
      <SparklerCursor />
      {/* Hanging lights are switched off: <Lights /> */}
      <NavParty />
      <PageFireworks />

      {/* Automatic corner fireworks are switched off
      <div className="ny-fireworks-layer" aria-hidden="true">
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((p) => (
          <div key={p} className={`ny-firework ${p}`}>{Array.from({ length: 8 }, (_, i) => <span key={i} />)}</div>
        ))}
      </div>
      */}
    </div>
  );
};

export default NewYearTheme;
