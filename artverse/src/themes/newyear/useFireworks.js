import { useEffect, useRef } from 'react';

const GOLDS = ['#ffd24a', '#ffe89a', '#ffb52e', '#fff4c8'];

// Draws fireworks on a canvas. Returns a ref to a function that fires a volley on demand.
// Pass `options` as a constant: a new object restarts the animation.
const useFireworks = (canvasRef, options) => {
  const burstRef = useRef(() => {});
  const { every, power: basePower, stars, climb, volley } = options;
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let rockets = [], sparks = [], flashes = [], frame = 0, last = performance.now(), wait = every[0] / 2;
    const rand = (min, max) => min + Math.random() * (max - min);

    const size = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * d;
      canvas.height = canvas.clientHeight * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    // A shell opens like a ball: stars fly at different depths, slow down in the air and fall
    const burst = (x, y, power) => {
      const color = GOLDS[Math.floor(Math.random() * GOLDS.length)];
      const willow = Math.random() < 0.3; // long, slow, drooping tails
      const speed = rand(55, 85) * power;
      for (let i = 0; i < stars; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * Math.sqrt(1 - Math.random() ** 2 * 0.8);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: willow ? rand(0.55, 0.75) : rand(0.85, 1.3), fall: willow ? 34 : 22, color, width: rand(0.8, 1.7) });
      }
      flashes.push({ x, y, life: 1, r: 24 * power });
    };
    const launch = (x, power) => {
      const h = canvas.clientHeight;
      rockets.push({ x, y: h, vx: rand(-12, 12), vy: -climb * rand(0.9, 1.1), top: rand(h * 0.22, h * 0.55), power });
    };
    burstRef.current = () => {
      const w = canvas.clientWidth;
      volley.forEach((p) => launch(w * p, basePower * 1.2));
    };

    const line = (x1, y1, x2, y2, width, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      wait -= dt;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (wait <= 0) {
        // Smaller bursts on phones, so one firework does not fill the screen
        launch(w * rand(0.08, 0.92), w < 640 ? Math.min(basePower, 2) : basePower);
        wait = rand(every[0], every[1]);
      }

      // Fade what is already drawn instead of wiping it, so every spark leaves a tail
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0,0,0,${1 - 0.0008 ** (dt * 0.9)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter'; // overlapping light adds up
      ctx.lineCap = 'round';

      rockets = rockets.filter((r) => {
        const x = r.x, y = r.y;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        line(x, y, r.x, r.y, 1.8, '#ffd98a', 0.9);
        if (r.y > r.top) return true;
        burst(r.x, r.y, r.power);
        return false;
      });

      flashes = flashes.filter((f) => (f.life -= dt * 6) > 0);
      for (const f of flashes) {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g.addColorStop(0, 'rgba(255,240,190,.9)');
        g.addColorStop(1, 'rgba(255,180,40,0)');
        ctx.globalAlpha = f.life;
        ctx.fillStyle = g;
        ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      }

      sparks = sparks.filter((s) => (s.life -= dt * s.fade) > 0);
      const drag = 0.12 ** dt;
      for (const s of sparks) {
        const x = s.x, y = s.y;
        s.vx *= drag;
        s.vy = s.vy * drag + s.fall * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        // White hot at first, then gold, then crackling as it dies
        const crackle = s.life < 0.35;
        if (crackle && Math.random() < 0.5) continue;
        line(x, y, s.x, s.y, crackle ? s.width * 1.3 : s.width, s.life > 0.8 ? '#fffbe8' : s.color, Math.min(1, s.life * 1.8));
      }
      frame = requestAnimationFrame(tick);
    };

    size();
    window.addEventListener('resize', size);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', size); };
  }, [canvasRef, options]);
  return burstRef;
};

export default useFireworks;
