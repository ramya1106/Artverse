// The pointer is the firework stick picture, resized by Cloudinary to cursor size. The sparks are drawn on a canvas.
const BASE = 'https://res.cloudinary.com/bjcqidcr/image/upload/';
export const STICK = `${BASE}e_trim/c_pad,w_48,h_48/v1798737421/pngtree-yellow-firework-stick-star-decoration-png-image_5571881.png`;

// The click point is the middle of the yellow star, found from the picture itself
export const findTip = () => new Promise((resolve) => {
  const fallback = { x: 24, y: 24 };
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onerror = () => resolve(fallback);
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let x = 0, y = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 128 && d[i] > 180 && d[i + 1] > 140 && d[i + 2] < 130) { x += (i / 4) % c.width; y += Math.floor(i / 4 / c.width); n++; }
      }
      resolve(n ? { x: Math.round(x / n), y: Math.round(y / n) } : fallback);
    } catch { resolve(fallback); }
  };
  img.src = STICK;
});

export const sparklerCss = (tip) => {
  const cursor = (fallback) => `url("${STICK}") ${tip.x} ${tip.y}, ${fallback}`;
  const clickable = 'a, button, [role="button"], [role="link"], summary, label, select, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="submit"], input[type="button"]';
  return `html.sk-cursor, html.sk-cursor *:not(input):not(textarea):not(select):not([contenteditable="true"]) { cursor: ${cursor('auto')} !important; }
html.sk-cursor.sk-cursor :is(${clickable}), html.sk-cursor.sk-cursor :is(${clickable}) * { cursor: ${cursor('pointer')} !important; }`;
};

const COLORS = ['#fff6d5', '#ffd45c', '#ff9f1c', '#ff6b35'];
const rand = (a, b) => a + Math.random() * (b - a);
const MAX = 220;

export const createSparkTrail = (canvas) => {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sparks = [];
  let raf = 0, last = 0, prev = null;

  const resize = () => {
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  };
  resize();

  const spawn = (x, y) => {
    if (sparks.length >= MAX) return;
    const a = rand(0, Math.PI * 2), v = rand(25, 130);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rand(0.3, 0.85), color: COLORS[(Math.random() * COLORS.length) | 0] });
  };

  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.lineCap = 'round';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      if (s.life >= s.max) { sparks.splice(i, 1); continue; }
      s.vy += 220 * dt; s.vx *= 0.97;
      s.x += s.vx * dt; s.y += s.vy * dt;
      ctx.globalAlpha = 1 - s.life / s.max;
      ctx.strokeStyle = s.color; ctx.lineWidth = 1.6;
      ctx.shadowColor = '#ff9f1c'; ctx.shadowBlur = 5;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); ctx.stroke();
    }
    if (sparks.length) raf = requestAnimationFrame(frame); // sleeps once the tail has burnt out
  };

  const onMove = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const from = prev || { x: e.clientX, y: e.clientY };
    const n = Math.min(12, Math.ceil(Math.hypot(e.clientX - from.x, e.clientY - from.y) / 6));
    for (let i = 1; i <= n; i++) spawn(from.x + ((e.clientX - from.x) * i) / n, from.y + ((e.clientY - from.y) * i) / n);
    prev = { x: e.clientX, y: e.clientY };
    if (!raf && sparks.length) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };
  const onLeave = () => { prev = null; };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', resize);
  document.addEventListener('pointerleave', onLeave);

  return {
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
      document.removeEventListener('pointerleave', onLeave);
    },
  };
};
