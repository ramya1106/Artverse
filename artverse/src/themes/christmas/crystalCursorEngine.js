// Snowflake Crystal cursor: the pointer is a detailed six-fold snow crystal, and a trail of tiny snowflakes, icy
// sparkles, frost dust and now and then a crystal glint follows it.
//
// The pointer itself is a real CSS cursor image (SVG), so it moves with the mouse without any delay. Only the trail is
// drawn on a transparent canvas, which never takes clicks. The trail sleeps when the mouse is still and when the page
// is hidden, and is left out when the visitor asked for reduced motion.

// ---- the crystal ----------------------------------------------------------------------------------------------
// One arm of the crystal in a 32 x 32 box, centre at 16,16: a long stem, two pairs of side branches and a forked tip.
const ARM = 'M16 16V3.2 M16 12.4L12.5 8.8 M16 12.4L19.5 8.8 M16 8.9L13.5 6.3 M16 8.9L18.5 6.3 M16 5.6L14.3 3.4 M16 5.6L17.7 3.4';
const ANGLES = [0, 60, 120, 180, 240, 300];
// Rotates the numbers of an absolute path (M/L/V only) around 16,16
const rotatePath = (path, deg) => {
  const rad = (deg * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad);
  const out = [];
  let x = 16, y = 16;
  const tokens = path.match(/[MLV]|-?\d+\.?\d*/g);
  for (let i = 0; i < tokens.length;) {
    const cmd = tokens[i++];
    if (cmd === 'V') { y = +tokens[i++]; } else { x = +tokens[i++]; y = +tokens[i++]; }
    const dx = x - 16, dy = y - 16;
    const rx = 16 + dx * c - dy * s, ry = 16 + dx * s + dy * c;
    out.push(`${cmd === 'V' ? 'L' : cmd}${rx.toFixed(2)} ${ry.toFixed(2)}`);
  }
  return out.join(' ');
};
const FULL_PATH = ANGLES.map((a) => rotatePath(ARM, a)).join(' ');
export const crystalPath = () => FULL_PATH;

const HEX = (r) => ANGLES.map((a) => { const t = ((a + 30) * Math.PI) / 180; return `${(16 + r * Math.cos(t)).toFixed(2)},${(16 + r * Math.sin(t)).toFixed(2)}`; }).join(' ');

// The cursor image. `bright` is the version used over links and buttons.
export const cursorSvg = (bright = false) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
<defs>
<radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#cfeaff" stop-opacity="${bright ? 0.75 : 0.5}"/><stop offset="0.6" stop-color="#9fd3ff" stop-opacity="${bright ? 0.28 : 0.16}"/><stop offset="1" stop-color="#9fd3ff" stop-opacity="0"/></radialGradient>
<linearGradient id="i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#cfe9ff"/><stop offset="1" stop-color="#9ccdf2"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#8fc4ee" stop-opacity="0.55"/></linearGradient>
</defs>
<circle cx="16" cy="16" r="15.5" fill="url(#g)"/>
${bright ? '<circle cx="16" cy="16" r="14" fill="none" stroke="#e6f3ff" stroke-opacity="0.55" stroke-width="0.7"/>' : ''}
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="${FULL_PATH}" stroke="#2f6fa8" stroke-opacity="0.5" stroke-width="2.3"/>
<polygon points="${HEX(3.5)}" stroke="#2f6fa8" stroke-opacity="0.5" stroke-width="1.9"/>
<path d="${FULL_PATH}" stroke="url(#i)" stroke-width="1.35"/>
<path d="${FULL_PATH}" stroke="#ffffff" stroke-opacity="0.9" stroke-width="0.45"/>
</g>
<polygon points="${HEX(3.5)}" fill="url(#f)" stroke="#ffffff" stroke-width="0.7"/>
<polygon points="${HEX(1.7)}" fill="#ffffff" fill-opacity="0.85" stroke="#bfe0fa" stroke-width="0.4"/>
<g stroke="#bfe0fa" stroke-width="0.4" stroke-opacity="0.9">${ANGLES.map((a) => { const t = ((a + 30) * Math.PI) / 180; return `<line x1="16" y1="16" x2="${(16 + 3.5 * Math.cos(t)).toFixed(2)}" y2="${(16 + 3.5 * Math.sin(t)).toFixed(2)}"/>`; }).join('')}</g>
<g fill="#e8f1fa" stroke="#7fb6e6" stroke-width="0.25">${ANGLES.map((a) => { const t = ((a - 90) * Math.PI) / 180; return `<circle cx="${(16 + 12.8 * Math.cos(t)).toFixed(2)}" cy="${(16 + 12.8 * Math.sin(t)).toFixed(2)}" r="0.85"/>`; }).join('')}</g>
</svg>`;

const dataUri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\n/g, ''))}")`;

// The style rules. The snowflake replaces the arrow and the hand; text fields keep their text cursor.
export const cursorCss = () => {
  const normal = `${dataUri(cursorSvg(false))} 16 16, auto`;
  const link = `${dataUri(cursorSvg(true))} 16 16, pointer`;
  const clickable = 'a, button, [role="button"], [role="link"], summary, label, select, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="submit"], input[type="button"]';
  return `html.sf-cursor, html.sf-cursor *:not(input):not(textarea):not(select):not([contenteditable="true"]) { cursor: ${normal} !important; }
html.sf-cursor.sf-cursor :is(${clickable}), html.sf-cursor.sf-cursor :is(${clickable}) * { cursor: ${link} !important; }`;
};

// Mouse and a fine pointer only: phones and tablets keep their normal behaviour
export const cursorSupported = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

// ---- the trail --------------------------------------------------------------------------------------------------
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_PARTICLES = 140;

// A snowflake picture for the trail, drawn once and then stamped
const flakeSprite = (px, dpr, tint) => {
  const size = Math.ceil(px * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.scale(size / 32, size / 32);
  const path = new Path2D(FULL_PATH);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(150, 205, 255, 0.9)'; ctx.shadowBlur = 5;
  ctx.strokeStyle = 'rgba(47, 111, 168, 0.55)'; ctx.lineWidth = 3.4; ctx.stroke(path);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = tint; ctx.lineWidth = 2; ctx.stroke(path);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 0.9; ctx.stroke(path);
  return c;
};

const sparkleSprite = (px, dpr) => {
  const size = Math.ceil(px * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(210,235,255,0.85)'); g.addColorStop(1, 'rgba(160,210,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return c;
};

export const createSnowflakeTrail = (canvas) => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = 0, h = 0;
  const ctx = canvas.getContext('2d');
  const resize = () => {
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const flakes = [[9, 'rgba(207,233,255,1)'], [12, 'rgba(255,255,255,1)'], [15, 'rgba(214,226,240,1)']].map(([px, tint]) => ({ px, img: flakeSprite(px, dpr, tint) }));
  const sparkle = sparkleSprite(14, dpr);
  const particles = [];
  const mouse = { x: 0, y: 0, lastX: null, lastY: null, travelled: 0 };
  let raf = 0, last = 0, sinceGlint = 0;

  const spawn = (x, y, dx, dy) => {
    if (particles.length >= MAX_PARTICLES) return;
    const roll = Math.random();
    const kind = roll < 0.5 ? 'flake' : roll < 0.8 ? 'sparkle' : 'frost';
    // they drift away from the direction of travel and sink slowly, like snow
    particles.push({
      kind, x: x + rand(-4, 4), y: y + rand(-4, 4),
      vx: -dx * rand(4, 14) + rand(-10, 10), vy: -dy * rand(2, 8) + rand(8, 24),
      life: 0, max: kind === 'frost' ? rand(0.5, 0.9) : rand(0.8, 1.6),
      rot: rand(0, 6.28), spin: rand(-1.4, 1.4), size: rand(0.7, 1.15), flake: flakes[Math.floor(Math.random() * flakes.length)],
    });
    sinceGlint++;
    if (sinceGlint > 22 && Math.random() < 0.35) { // an occasional crystal glint
      sinceGlint = 0;
      particles.push({ kind: 'glint', x: x + rand(-14, 14), y: y + rand(-14, 14), vx: 0, vy: 0, life: 0, max: rand(0.3, 0.5), rot: rand(0, 3), spin: 0, size: rand(0.8, 1.3) });
    }
  };

  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.rot += p.spin * dt;
      const k = 1 - p.life / p.max;
      if (p.kind === 'flake') {
        const s = p.flake.px * p.size;
        ctx.globalAlpha = 0.95 * k;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(p.flake.img, -s / 2, -s / 2, s, s); ctx.restore();
      } else if (p.kind === 'sparkle') {
        const s = 14 * p.size * (0.5 + k * 0.5);
        ctx.globalAlpha = 0.9 * k;
        ctx.drawImage(sparkle, p.x - s / 2, p.y - s / 2, s, s);
      } else if (p.kind === 'frost') {
        ctx.globalAlpha = 0.85 * k;
        ctx.fillStyle = '#e4f3ff'; ctx.shadowColor = 'rgba(140,200,255,0.9)'; ctx.shadowBlur = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, 1 + p.size * 0.5, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
      } else { // glint: a four-point flash of light
        const pulse = Math.sin((p.life / p.max) * Math.PI), L = 9 * p.size * pulse;
        ctx.globalAlpha = pulse;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.2);
        ctx.strokeStyle = '#ffffff'; ctx.shadowColor = 'rgba(150,210,255,1)'; ctx.shadowBlur = 6; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.moveTo(0, -L); ctx.lineTo(0, L); ctx.stroke();
        ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-L * 0.45, -L * 0.45); ctx.lineTo(L * 0.45, L * 0.45); ctx.moveTo(-L * 0.45, L * 0.45); ctx.lineTo(L * 0.45, -L * 0.45); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (particles.length && !document.hidden) raf = requestAnimationFrame(frame); // sleeps when the trail has faded
    else if (!particles.length) ctx.clearRect(0, 0, w, h);
  };
  const wake = () => { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  const onMove = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (mouse.lastX !== null) {
      const dx = e.clientX - mouse.lastX, dy = e.clientY - mouse.lastY, d = Math.hypot(dx, dy);
      mouse.travelled += d;
      while (mouse.travelled >= 11) { // one new piece every 11 px of travel
        mouse.travelled -= 11;
        spawn(e.clientX, e.clientY, d ? dx / d : 0, d ? dy / d : 0);
      }
      wake();
    }
    mouse.lastX = e.clientX; mouse.lastY = e.clientY;
  };
  const onLeave = () => { mouse.lastX = mouse.lastY = null; };
  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 150); };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('resize', onResize);

  return {
    stop() {
      cancelAnimationFrame(raf); clearTimeout(resizeTimer);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('resize', onResize);
      particles.length = 0;
    },
  };
};
