import { useEffect, useRef, useState } from 'react';
import { cursorCss, cursorSupported, createSnowflakeTrail } from './crystalCursorEngine.js';

// The snowflake cursor and its trail. Mouse only: phones, tablets and touch screens keep their normal behaviour.
// Switching the theme off removes the cursor style, the trail and every listener again.
const CrystalCursor = () => {
  const canvasRef = useRef(null);
  const [on] = useState(cursorSupported);

  useEffect(() => {
    if (!on) return undefined;
    const style = document.createElement('style');
    style.setAttribute('data-snowflake-cursor', '');
    style.textContent = cursorCss();
    document.head.appendChild(style);
    document.documentElement.classList.add('sf-cursor');

    // With "reduce motion" the crystal cursor stays, the moving trail does not
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const trail = !reduced && canvasRef.current ? createSnowflakeTrail(canvasRef.current) : null;

    return () => {
      trail?.stop();
      document.documentElement.classList.remove('sf-cursor');
      style.remove();
    };
  }, [on]);

  if (!on) return null;
  // Above everything, including the artwork preview window, but it never takes a click
  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 2147483600, pointerEvents: 'none' }} />;
};

export default CrystalCursor;
