import { useRef } from 'react';
import useFireworks from './useFireworks.js';

// An occasional larger firework anywhere over the page. It never takes a click.
const PAGE = { every: [1.4, 2.6], power: 3, stars: 80, climb: 520, volley: [] };

const PageFireworks = () => {
  const canvasRef = useRef(null);
  useFireworks(canvasRef, PAGE);
  return <canvas ref={canvasRef} className="ny-canvas ny-fire" aria-hidden="true" />;
};

export default PageFireworks;
