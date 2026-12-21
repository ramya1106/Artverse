// The hero background: a dark base picture (the upper picture), a second picture that is revealed in a soft
// trail under the cursor on the right half, and slow embers and smoke.
// It is drawn on one canvas that sits behind the hero content and never receives clicks.
//
// Laptops and desktops get all of it, exactly as before. Phones (width up to MOBILE_MAX_WIDTH) get the same base
// picture with a darker scrim so the text stays readable, and a lighter set of embers and smoke across the whole width.
// They never load or draw the cursor picture and ignore the pointer, because a phone has no cursor.
// It also stops drawing when the hero is scrolled out of view or the tab is hidden, and uses a lower pixel density.

import { useEffect, useRef } from 'react';
import { useTheme } from 'styled-components';
import { BackgroundLayer, BackgroundCanvas } from './styledComponents';

const BASE_IMAGE_URL   = 'https://res.cloudinary.com/bjcqidcr/image/upload/v1797057521/artverse-6b1c3815f9ba8d5773cfa76d.png';
const REVEAL_IMAGE_URL = 'https://res.cloudinary.com/bjcqidcr/image/upload/v1797878818/Artverse_Shikamaru_Nara_lying_relaxed_on_his_back_in_a_vast_dan_08abc1d0-96ce-482f-bb70-3c1994971e23.png';

const MOBILE_MAX_WIDTH = 768;   // same as the theme's md breakpoint
const MAX_DPR          = 1.5;
const TRAIL_LENGTH     = 20;
const OVERLAY          = 'rgba(0,0,0,0.35)';
const SPARK_COUNT      = 60;
const SMOKE_COUNT      = 18;
const EMBER_GLOW       = 0.16;
const PUSH_RADIUS      = 170;
const MOBILE_SPARKS    = 24;    // phones: fewer embers and smoke clouds, spread over the whole width
const MOBILE_SMOKE     = 7;
const MOBILE_SCRIM     = 'rgba(0,0,0,0.3)'; // extra darkening on phones, the text sits over the whole picture

const hexToRgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// 0 = left side behaviour, 1 = right side behaviour (the picture reveal), smooth in between.
const rightness = (x, width) => {
  const t = Math.min(1, Math.max(0, (x / width - 0.25) / 0.4));
  return t * t * (3 - 2 * t);
};

// Fit a picture to the canvas without stretching it, cropping the overflow (like object-fit: cover)
const cover = (img, width, height) => {
  const imageRatio = img.width / img.height;
  const canvasRatio = width / height;
  if (imageRatio > canvasRatio) {
    const drawWidth = height * imageRatio;
    return [(width - drawWidth) / 2, 0, drawWidth, height];
  }
  const drawHeight = width / imageRatio;
  return [0, (height - drawHeight) / 2, width, drawHeight];
};

const HeroBackground = ({ heroRef, copyRef }) => {
  const canvasRef = useRef(null);
  const theme = useTheme();

  useEffect(() => {
    const hero = heroRef.current;
    const copy = copyRef.current;
    const canvas = canvasRef.current;
    if (!hero || !canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;

    const [bR, bG, bB] = hexToRgb(theme.colors.black);
    const [rR, rG, rB] = hexToRgb(theme.colors.red);
    const [dR, dG, dB] = hexToRgb(theme.colors.redDim);
    const [uR, uG, uB] = hexToRgb(theme.colors.redBright);
    const BLACK = `${bR},${bG},${bB}`;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

    const offscreen = document.createElement('canvas');
    const maskCtx = offscreen.getContext('2d');

    let width = 0, height = 0, headRadius = 100;
    let pointerInside = false;
    let dirty = true;
    let running = false;
    let frame = null;
    let trail = [];
    let sparks = [];
    let smoke = [];
    let flames = [];
    let glowLevel = 0;
    let lastX = 0, lastY = 0;
    let textBox = { left: 0, right: 0, top: 0, bottom: 0 };
    const mouse = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };

    // mobile is true while the hero is phone sized (the same breakpoint as the CSS)
    let mobile = hero.clientWidth > 0 && hero.clientWidth <= MOBILE_MAX_WIDTH;
    const sideOf = (x) => (mobile ? 0 : rightness(x, width)); // phones: the left side (ember) behaviour everywhere

    const base = new Image();
    const reveal = new Image();
    let revealRequested = false;
    base.src = BASE_IMAGE_URL;
    base.onerror = () => console.warn('Hero base background failed to load.');
    reveal.onerror = () => console.warn('Hero reveal background failed to load.');
    // The cursor picture is only requested when it can be used, so phones never download it
    const requestReveal = () => { if (!revealRequested) { revealRequested = true; reveal.src = REVEAL_IMAGE_URL; } };
    if (!mobile) requestReveal();

    // Phones draw the picture, the shading and the scrim once into this layer, then only copy it each frame
    const baseLayer = document.createElement('canvas');
    let baseLayerReady = false;
    const paintBaseLayer = () => {
      baseLayer.width = canvas.width;
      baseLayer.height = canvas.height;
      const g = baseLayer.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = theme.colors.black;
      g.fillRect(0, 0, width, height);
      baseLayerReady = !!(base.complete && base.naturalWidth);
      if (baseLayerReady) g.drawImage(base, ...cover(base, width, height));
      g.fillStyle = OVERLAY;
      g.fillRect(0, 0, width, height);
      g.fillStyle = MOBILE_SCRIM;
      g.fillRect(0, 0, width, height);
    };
    base.onload = () => { baseLayerReady = false; dirty = true; };
    reveal.onload = () => { dirty = true; };

    // One soft smoke cloud sprite per colour, drawn once and reused
    const puffs = [`${dR},${dG},${dB}`, `${rR},${rG},${rB}`, '48,30,42'].map((rgb) => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      for (let i = 0; i < 14; i++) {
        const x = 78 + Math.random() * 100, y = 78 + Math.random() * 100;
        const r = 35 + Math.random() * 40;
        const fill = g.createRadialGradient(x, y, 0, x, y, r);
        fill.addColorStop(0, `rgba(${rgb},0.22)`);
        fill.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = fill;
        g.fillRect(0, 0, 256, 256);
      }
      return c;
    });

    const newSmoke = (i) => ({
      x: Math.pow(Math.random(), 1.5) * width * (mobile ? 0.95 : 0.55),
      y: height * (1 - Math.pow(Math.random(), 1.6) * 0.8),
      r: height * (0.12 + Math.random() * 0.18),
      puff: puffs[i % puffs.length],
      phase: Math.random() * Math.PI * 2,
      ox: 0, oy: 0,
    });

    const newSpark = (anywhere) => ({
      x: Math.pow(Math.random(), 1.7) * width * (mobile ? 1 : 0.7),
      y: anywhere ? Math.random() * height : height + 10,
      vx: 0.05 + Math.random() * 0.2,
      vy: -(0.15 + Math.random() * 0.45),
      ox: 0, oy: 0,
      size: 0.8 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
    });

    // Only run while the hero is on screen and the tab is visible
    let onScreen = true;
    const sync = () => {
      const should = onScreen && !document.hidden && width > 0;
      if (should && !running) { running = true; dirty = true; frame = requestAnimationFrame(draw); }
      else if (!should && running) { running = false; if (frame) cancelAnimationFrame(frame); frame = null; }
    };

    const resize = () => {
      width = hero.clientWidth;
      height = hero.clientHeight;
      if (!width || !height) return;

      mobile = width <= MOBILE_MAX_WIDTH;
      if (!mobile) requestReveal(); // a phone turned into a wide window (or a window made wider) starts using the cursor picture
      if (mobile) { pointerInside = false; trail = []; flames = []; } // no cursor effects on phones
      baseLayerReady = false;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      headRadius = Math.max(65, Math.min(width, height) * 0.12);
      smoke = Array.from({ length: mobile ? MOBILE_SMOKE : SMOKE_COUNT }, (_, i) => newSmoke(i));
      sparks = Array.from({ length: mobile ? MOBILE_SPARKS : SPARK_COUNT }, () => newSpark(true));

      // The area covered by the eyebrow, title, text and buttons. Sparks dim behind it so the text stays clear.
      if (copy && copy.firstElementChild && copy.lastElementChild) {
        const h = hero.getBoundingClientRect();
        const first = copy.firstElementChild.getBoundingClientRect();
        const last = copy.lastElementChild.getBoundingClientRect();
        const title = copy.querySelector('h1')?.getBoundingClientRect() || first;
        textBox = {
          left: first.left - h.left - 16,
          right: Math.min(title.right, first.left + 440) - h.left,
          top: first.top - h.top - 16,
          bottom: last.bottom - h.top + 16,
        };
      }
      dirty = true;
      sync();
    };

    const drawEmbers = (time) => {
      // Darken the picture on the left, fading out gradually towards the right (phones have the scrim in the base layer instead)
      if (!mobile) {
        const shade = ctx.createLinearGradient(0, 0, width * 0.75, 0);
        shade.addColorStop(0, `rgba(${BLACK},0.97)`);
        shade.addColorStop(0.45, `rgba(${BLACK},0.84)`);
        shade.addColorStop(1, `rgba(${BLACK},0)`);
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Smoke drifts on its own, and parts and brightens around the cursor
      for (const m of smoke) {
        const t = still ? 0 : time;
        const x = m.x + Math.sin(t / 4200 + m.phase) * 40;
        const y = m.y + Math.cos(t / 5300 + m.phase) * 26;
        let tx = 0, ty = 0, near = 0;
        if (pointerInside && !still) {
          const dx = x - smooth.x, dy = y - smooth.y;
          const d = Math.hypot(dx, dy) || 1;
          near = Math.max(0, 1 - d / (PUSH_RADIUS * 2));
          tx = (dx / d) * near * 90;
          ty = (dy / d) * near * 90;
        }
        m.ox += (tx - m.ox) * 0.04;
        m.oy += (ty - m.oy) * 0.04;
        ctx.globalAlpha = (0.14 + near * 0.6) * (1 - sideOf(x) * 0.8);
        ctx.drawImage(m.puff, x + m.ox - m.r, y + m.oy - m.r, m.r * 2, m.r * 2);
      }
      ctx.globalAlpha = 1;

      // Soft warm glow that follows the cursor on the left
      const target = pointerInside ? 1 - sideOf(smooth.x) : 0;
      glowLevel += (target - glowLevel) * 0.06;
      if (glowLevel > 0.01) {
        const r = headRadius * 1.9;
        const g = ctx.createRadialGradient(smooth.x, smooth.y, 0, smooth.x, smooth.y, r);
        g.addColorStop(0, `rgba(${rR},${rG},${rB},${EMBER_GLOW * glowLevel})`);
        g.addColorStop(1, `rgba(${rR},${rG},${rB},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(smooth.x - r, smooth.y - r, r * 2, r * 2);
      }

      ctx.lineCap = 'round';

      // Moving the cursor on the left throws off embers
      if (pointerInside && !still) {
        const moved = Math.hypot(mouse.x - lastX, mouse.y - lastY);
        const side = 1 - sideOf(mouse.x);
        if (moved > 3 && Math.random() < side) {
          for (let i = 0; i < 2 && flames.length < 70; i++) {
            flames.push({ x: mouse.x, y: mouse.y, vx: (Math.random() - 0.5) * 2.2, vy: -0.3 - Math.random() * 1.6, life: 1 });
          }
        }
        lastX = mouse.x;
        lastY = mouse.y;
      }
      flames = flames.filter((p) => p.life > 0);
      for (const p of flames) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.98;
        p.life -= 0.018;
        const dim = (p.x > textBox.left && p.x < textBox.right && p.y > textBox.top && p.y < textBox.bottom) ? 0.4 : 1;
        ctx.strokeStyle = `rgba(${uR},${Math.round(uG + 90 * p.life)},${uB},${Math.max(0, p.life) * dim})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 4, p.y - p.vy * 4);
        ctx.stroke();
      }

      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        let near = 0;
        if (!still) {
          s.x += s.vx + Math.sin(time / 900 + s.phase) * 0.12;
          s.y += s.vy;
          let tx = 0, ty = 0;
          if (pointerInside) {
            const dx = s.x - smooth.x, dy = s.y - smooth.y;
            const d = Math.hypot(dx, dy);
            if (d < PUSH_RADIUS && d > 0) {
              near = 1 - d / PUSH_RADIUS;
              tx = (dx / d) * near * 28;
              ty = (dy / d) * near * 28;
            }
          }
          s.ox += (tx - s.ox) * 0.05;
          s.oy += (ty - s.oy) * 0.05;
          if (s.y < -10) sparks[i] = newSpark(false);
        }
        const px = s.x + s.ox, py = s.y + s.oy;
        let alpha = (0.4 + 0.25 * Math.sin(time / 400 + s.phase) + near * 0.35) * (1 - sideOf(px) * 0.85);
        if (px > textBox.left && px < textBox.right && py > textBox.top && py < textBox.bottom) alpha *= 0.3;
        ctx.strokeStyle = `rgba(${uR},${Math.min(255, uG + 70)},${Math.min(255, uB + 50)},${Math.max(0, alpha)})`;
        ctx.lineWidth = s.size;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - s.vx * 6, py - s.vy * 6);
        ctx.stroke();
      }
      ctx.restore();
    };

    function draw(time = 0) {
      frame = null;
      if (!running) return;
      frame = requestAnimationFrame(draw);
      // With reduced motion nothing moves by itself, so only draw when something changed
      if (still && !pointerInside && !dirty && trail.length === 0) return;
      dirty = false;
      if (!width || !height) return;

      ctx.clearRect(0, 0, width, height);
      maskCtx.clearRect(0, 0, width, height);

      if (mobile) {
        if (!baseLayerReady && base.complete && base.naturalWidth) paintBaseLayer();
        if (baseLayerReady) ctx.drawImage(baseLayer, 0, 0, width, height);
        else { ctx.fillStyle = theme.colors.black; ctx.fillRect(0, 0, width, height); }
        drawEmbers(time);
        return; // phones: no cursor picture, no trail
      }

      if (base.complete && base.naturalWidth) {
        ctx.drawImage(base, ...cover(base, width, height));
      } else {
        ctx.fillStyle = theme.colors.black;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.fillStyle = OVERLAY;
      ctx.fillRect(0, 0, width, height);

      if (pointerInside) {
        smooth.x += (mouse.x - smooth.x) * 0.17;
        smooth.y += (mouse.y - smooth.y) * 0.17;
      }

      drawEmbers(time);

      if (pointerInside && reveal.complete && reveal.naturalWidth) {
        trail.unshift({ x: smooth.x, y: smooth.y });
        if (trail.length > TRAIL_LENGTH) trail.length = TRAIL_LENGTH;

        // Only the right half reveals the second picture, so skip the work while the trail is on the left
        if (trail.some((p) => rightness(p.x, width) > 0.01)) {
          maskCtx.globalCompositeOperation = 'source-over';
          for (let i = 0; i < trail.length; i++) {
            const progress = 1 - i / trail.length;
            const point = trail[i];
            const strength = progress * rightness(point.x, width);
            const radius = headRadius * (0.35 + 0.65 * progress);
            const gradient = maskCtx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
            gradient.addColorStop(0, `rgba(255,255,255,${0.96 * strength})`);
            gradient.addColorStop(0.5, `rgba(255,255,255,${0.48 * strength})`);
            gradient.addColorStop(1, 'rgba(255,255,255,0)');
            maskCtx.fillStyle = gradient;
            maskCtx.beginPath();
            maskCtx.arc(point.x, point.y, radius, 0, Math.PI * 2);
            maskCtx.fill();
          }
          // Keep the second picture only inside the mask
          maskCtx.globalCompositeOperation = 'source-in';
          maskCtx.drawImage(reveal, ...cover(reveal, width, height));
          maskCtx.globalCompositeOperation = 'source-atop';
          maskCtx.fillStyle = OVERLAY;
          maskCtx.fillRect(0, 0, width, height);
          ctx.drawImage(offscreen, 0, 0, width, height);

          // A very subtle red glow at the cursor, no hard outline
          const head = trail[0];
          ctx.globalAlpha = rightness(head.x, width);
          const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, headRadius * 1.15);
          glow.addColorStop(0, `rgba(${uR},${uG},${uB},0.10)`);
          glow.addColorStop(0.45, `rgba(${rR},${rG},${rB},0.045)`);
          glow.addColorStop(1, `rgba(${BLACK},0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(head.x, head.y, headRadius * 1.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      } else if (trail.length) {
        trail = [];
      }
    }

    const onMove = (e) => {
      if (mobile) return; // phone sized: no cursor effects
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return; // no cursor effects on touch
      const rect = hero.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      if (!pointerInside) { smooth.x = mouse.x; smooth.y = mouse.y; lastX = mouse.x; lastY = mouse.y; pointerInside = true; }
    };
    const onLeave = () => { flames = []; pointerInside = false; trail = []; dirty = true; };

    hero.addEventListener('pointermove', onMove);
    hero.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', sync);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(hero);
    const visibilityObserver = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); });
    visibilityObserver.observe(hero);
    document.fonts?.ready.then(resize);

    resize();

    return () => {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', sync);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, [heroRef, copyRef, theme]);

  return (
    <BackgroundLayer aria-hidden="true">
      <BackgroundCanvas ref={canvasRef} />
    </BackgroundLayer>
  );
};

export default HeroBackground;