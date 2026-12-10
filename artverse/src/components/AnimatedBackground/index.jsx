// Animated background behind the whole site. Floating dots are joined by thin lines when they
// are close to each other. It is drawn on a plain canvas, so no extra library is needed.
//
// The number of dots and how far they connect scale with the screen size, so phones get fewer,
// more spread out dots instead of a dense web.

import { useEffect, useRef } from 'react';
import styled from 'styled-components';

const Canvas = styled.canvas`
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
  opacity: 0.55;
`;

const CONFIG = {
  PARTICLE_SPEED:   0.28,
  MIN_RADIUS:       1.2,
  MAX_RADIUS:       3.2,

  // Laptop / desktop (same look as before)
  DESKTOP_COUNT:    88,
  DESKTOP_DIST:     160,   // dots closer than this (in px) get a line between them

  // Phones: fewer dots, shorter lines
  MOBILE_COUNT:     28,
  MOBILE_DIST:      110,
  MOBILE_MAX_WIDTH: 768,   // same as the theme's md breakpoint
};

class Particle {
  constructor(w, h, mobile) {
    this.reset(w, h, mobile);
  }

  reset(w, h, mobile) {
    this.x  = Math.random() * w;
    this.y  = Math.random() * h;
    this.vx = (Math.random() - 0.5) * CONFIG.PARTICLE_SPEED * 2;
    this.vy = (Math.random() - 0.5) * CONFIG.PARTICLE_SPEED * 2;
    // Slightly smaller dots on phones
    const scale = mobile ? 0.8 : 1;
    this.r  = (CONFIG.MIN_RADIUS + Math.random() * (CONFIG.MAX_RADIUS - CONFIG.MIN_RADIUS)) * scale;
    // 1 in 5 dots is red, the rest are dim white
    this.isRed = Math.random() < 0.2;
    // Each dot pulses at its own pace
    this.phase = Math.random() * Math.PI * 2;
    this.pulseSpeed = 0.012 + Math.random() * 0.018;
  }

  update(w, h) {
    this.x += this.vx;
    this.y += this.vy;
    this.phase += this.pulseSpeed;

    // Bounce off the screen edges
    if (this.x < 0 || this.x > w) this.vx *= -1;
    if (this.y < 0 || this.y > h) this.vy *= -1;

    // Keep it on screen after a bounce
    this.x = Math.max(0, Math.min(w, this.x));
    this.y = Math.max(0, Math.min(h, this.y));
  }

  draw(ctx) {
    const pulse = 0.6 + 0.4 * Math.sin(this.phase); // between 0.6 and 1
    const radius = this.r * (0.85 + 0.15 * pulse);

    if (this.isRed) {
      // Red dot with a soft glow
      const grd = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, radius * 4);
      grd.addColorStop(0,   `rgba(192, 57, 43, ${0.9 * pulse})`);
      grd.addColorStop(0.4, `rgba(122, 26, 16, ${0.5 * pulse})`);
      grd.addColorStop(1,   'rgba(0,0,0,0)');
      ctx.beginPath();
      ctx.arc(this.x, this.y, radius * 4, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(220, 80, 60, ${pulse})`;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * pulse})`;
      ctx.fill();
    }
  }
}

const AnimatedBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let w, h, particles, raf;
    let mobile = false;
    let connectionDist = CONFIG.DESKTOP_DIST;
    let lastWidth = 0;

    const init = () => {
      w = canvas.width  = window.innerWidth;
      h = canvas.height = window.innerHeight;
      mobile = w <= CONFIG.MOBILE_MAX_WIDTH;
      connectionDist = mobile ? CONFIG.MOBILE_DIST : CONFIG.DESKTOP_DIST;
      const count = mobile ? CONFIG.MOBILE_COUNT : CONFIG.DESKTOP_COUNT;
      particles = Array.from({ length: count }, () => new Particle(w, h, mobile));
      lastWidth = w;
    };

    // Phone address bars hide and show while scrolling, which fires resize with only the height
    // changing. Rebuilding the dots every time would make them jump, so only react to width changes.
    const onResize = () => {
      if (window.innerWidth !== lastWidth) init();
    };

    const drawConnections = () => {
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < connectionDist) {
            // Lines are a bit fainter on phones so they don't look like webs
            const opacity = (1 - dist / connectionDist) * (mobile ? 0.3 : 0.45);
            const isRedConn = a.isRed || b.isRed;

            if (isRedConn) {
              // Lines touching a red dot are a bit brighter
              const grd = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
              grd.addColorStop(0, `rgba(192, 57, 43, ${opacity * 1.4})`);
              grd.addColorStop(1, `rgba(122, 26, 16, ${opacity * 0.6})`);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = grd;
              ctx.lineWidth = mobile ? 0.6 : 0.8;
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.5})`;
              ctx.lineWidth = mobile ? 0.4 : 0.5;
              ctx.stroke();
            }
          }
        }
      }
    };

    const draw = () => {
      // A see-through black fill instead of clearing, which leaves a faint trail behind the dots
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(0, 0, w, h);

      drawConnections();
      particles.forEach(p => { p.update(w, h); p.draw(ctx); });

      raf = requestAnimationFrame(draw);
    };

    init();
    draw();
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <Canvas ref={canvasRef} aria-hidden="true" />;
};

export default AnimatedBackground;