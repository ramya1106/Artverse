import { useEffect, useRef, useState } from 'react';
import { sparklerCss, findTip, createSparkTrail } from './sparklerEngine.js';

// Firecracker stick (sparkler) cursor with a tail of sparks. Mouse only; touch devices are unchanged.
const SparklerCursor = () => {
  const canvasRef = useRef(null);
  const [on] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  useEffect(() => {
    if (!on) return undefined;
    const style = document.createElement('style');
    let gone = false;
    findTip().then((tip) => { if (!gone) style.textContent = sparklerCss(tip); });
    document.head.appendChild(style);
    document.documentElement.classList.add('sk-cursor');
    // With "reduce motion" the stick stays, the moving tail does not
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const trail = reduced ? null : createSparkTrail(canvasRef.current);
    return () => {
      gone = true;
      trail?.stop();
      document.documentElement.classList.remove('sk-cursor');
      style.remove();
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 2147483600, pointerEvents: 'none' }} />;
};

export default SparklerCursor;
