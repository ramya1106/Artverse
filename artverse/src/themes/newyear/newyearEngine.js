// New Year celebration engine. Three transparent canvases that never take a click:
//   fire  : real fireworks. Rockets climb with glowing trails, then burst into shells (peony, chrysanthemum, willow,
//           ring, heart, double ring, crackle). Drawn additively so overlapping light glows.
//   conf  : paper confetti in the air. Pieces flip, flutter, bounce and land.
//   pile  : the confetti that has landed, drawn again only when it changes.
// One animation loop drives all three. It sleeps when nothing is moving and when the page is hidden.
// Sweeping: move the mouse (or drag a finger) through the pile and the pieces fly up, scatter and bounce.
import { createPile, columnAt, addPiece, sweepPile, rebuildPile } from './confettiPile.js';
import { PALETTES, CONFETTI, burstVectors, pickType } from './fireworkShapes.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const GRAVITY = 560;      // px/s² for paper
const SHAPES = [0, 0, 0, 1, 2, 3, 3, 4, 5, 6]; // rectangle, square, circle, ribbon, triangle, star, streamer (weighted)

const STAR = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.22 : 0.55, a = (i / 10) * TAU - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; });

export const createCelebration = ({ fireCanvas, confCanvas, pileCanvas }) => {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = mq.matches;
  const onMotionChange = () => { reduced = mq.matches; };
  mq.addEventListener?.('change', onMotionChange);

  const fctx = fireCanvas.getContext('2d'), cctx = confCanvas.getContext('2d'), pctx = pileCanvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, fdpr = 1, compact = false, pile = null;
  const sparks = [], rockets = [], flashes = [], flying = [], pending = [];
  const sparkPool = [];
  let raf = 0, last = 0, lastPile = 0, pileDirty = true, alive = true, ambientTimer = 0, resizeTimer = 0;

  // ---- size -------------------------------------------------------------------------------------------------------
  const size = () => {
    W = window.innerWidth; H = window.innerHeight;
    compact = W < 768;
    dpr = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
    fdpr = Math.min(dpr, compact ? 1 : 1.5); // the fireworks fill the whole screen, so they are drawn a little lighter
    for (const [canvas, d] of [[fireCanvas, fdpr], [confCanvas, dpr], [pileCanvas, dpr]]) {
      canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    }
    const options = { width: W, columnWidth: compact ? 7 : 8, layerHeight: compact ? 3.2 : 3.5, maxLayers: compact ? 16 : 24 };
    pile = pile ? rebuildPile(pile, options) : createPile(options);
    pileDirty = true;
  };
  size();

  // Fixed-length limits keep memory and work bounded
  const maxFlying = () => (compact ? 1300 : 2600);
  const maxSparks = () => (compact ? 1000 : 1800);

  // ---- glow sprites (one soft dot per colour, drawn once) ----------------------------------------------------------
  const glows = new Map();
  const glowFor = (hex) => {
    let g = glows.get(hex);
    if (!g) {
      g = document.createElement('canvas'); g.width = g.height = 48;
      const x = g.getContext('2d'), grad = x.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, '#fff'); grad.addColorStop(0.18, hex); grad.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = grad; x.fillRect(0, 0, 48, 48);
      glows.set(hex, g);
    }
    return g;
  };

  // ---- fireworks --------------------------------------------------------------------------------------------------
  const emit = (x, y, vx, vy, life, col, sz, kind, drag, grav) => {
    if (sparks.length >= maxSparks()) return null;
    const s = sparkPool.pop() || {};
    s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.t = 0; s.max = life; s.col = col; s.size = sz; s.kind = kind; s.drag = drag; s.grav = grav;
    s.trail = 0; s.tt = 0; s.glit = false; s.crackled = false;
    sparks.push(s);
    return s;
  };

  const explode = (x, y, type, pal, scale) => {
    const dens = compact ? 0.62 : 1;
    const [a, b] = pal;
    flashes.push({ x, y, t: 0, max: 0.26, r: 190 * scale, col: a });
    const shell = (vecs, speed, o) => {
      for (const [ux, uy] of vecs) {
        const sp = speed * (o.jitter ? 1 - o.jitter * Math.random() : 1);
        const s = emit(x, y, ux * sp, uy * sp, rand(o.life[0], o.life[1]), Math.random() < (o.mix ?? 0.25) ? b : a, o.size ?? rand(1.6, 2.6), 0, o.drag, o.grav);
        if (s) { s.trail = o.trail || 0; s.tt = Math.random() * 0.05; s.glit = !!o.glit; s.crackle = !!o.crackle; }
      }
    };
    switch (type) {
      case 'chrysanthemum':
        shell(burstVectors('sphere', Math.round(95 * dens)), 270 * scale, { life: [1.9, 2.6], drag: 1.5, grav: 80, trail: 0.05, jitter: 0.12 }); break;
      case 'willow':
        shell(burstVectors('sphere', Math.round(70 * dens)), 215 * scale, { life: [3, 3.8], drag: 1.05, grav: 130, trail: 0.045, jitter: 0.25, mix: 0.1 }); break;
      case 'ring':
        shell(burstVectors('ring', Math.round(52 * dens)), 270 * scale, { life: [1.6, 2], drag: 1.9, grav: 60, size: 2.4 });
        shell(burstVectors('sphere', Math.round(26 * dens)), 100 * scale, { life: [1.2, 1.7], drag: 1.9, grav: 60, jitter: 0.3, mix: 1 }); break;
      case 'heart':
        shell(burstVectors('heart', Math.round(70 * dens)), 250 * scale, { life: [1.8, 2.2], drag: 1.9, grav: 55, size: 2.5 }); break;
      case 'double':
        shell(burstVectors('sphere', Math.round(80 * dens)), 285 * scale, { life: [1.6, 2.1], drag: 1.75, grav: 70, jitter: 0.15, mix: 0 });
        shell(burstVectors('ring', Math.round(36 * dens)), 150 * scale, { life: [1.4, 1.8], drag: 1.75, grav: 70, size: 2.2, mix: 1 }); break;
      case 'crackle':
        shell(burstVectors('sphere', Math.round(70 * dens)), 255 * scale, { life: [1.5, 2], drag: 1.7, grav: 85, jitter: 0.15, glit: true, crackle: true }); break;
      default: // peony
        shell(burstVectors('sphere', Math.round(105 * dens)), 250 * scale, { life: [1.5, 2.1], drag: 1.7, grav: 75, jitter: 0.14, glit: Math.random() < 0.4 });
    }
  };

  const launchRocket = ({ x, tx, ty, type = pickType(), pal = pick(PALETTES), scale }) => {
    const y0 = H + 8, accel = 330, vy = -Math.sqrt(2 * accel * Math.max(60, y0 - ty)), flight = -vy / accel;
    rockets.push({ x, y: y0, vx: (tx - x) / flight, vy, accel, ty, type, pal, scale: scale ?? clamp01(Math.min(W, H) / 800, 0.65, 1.2), tr: 0 });
  };
  const clamp01 = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // A place for a firework. Often near the extreme corners, the rest spread over the sky.
  const sky = () => {
    const corner = Math.random() < 0.4;
    const tx = corner ? (Math.random() < 0.5 ? rand(0.03, 0.14) : rand(0.86, 0.97)) * W : rand(0.12, 0.88) * W;
    const ty = corner ? rand(0.07, 0.34) * H : rand(0.13, 0.5) * H;
    const x = clamp01(tx + rand(-120, 120), 8, W - 8);
    return { x, tx, ty };
  };

  // ---- confetti -----------------------------------------------------------------------------------------------------
  const makePiece = (x, y, vx, vy) => ({
    x, y, vx, vy,
    rot: rand(0, TAU), spin: rand(-12, 12), flip: rand(0, TAU), flipV: rand(5, 14), phase: rand(0, TAU), swayF: rand(2, 5), sway: rand(14, 48),
    size: rand(5.5, 11.5), c: (Math.random() * CONFETTI.length) | 0, shape: pick(SHAPES), bounces: 0, drag: rand(1.4, 2.6),
    jx: rand(-4, 4), jy: rand(-1.4, 1.4), fl: 0, fx: 0,
  });

  // A confetti popper: a cone (or a full ring) of pieces from one spot, plus a little flash and a few sparks
  const popper = (x, y, angleDeg, spreadDeg, count, vmin, vmax) => {
    const room = maxFlying() - flying.length;
    const n = Math.max(0, Math.min(count, room));
    for (let i = 0; i < n; i++) {
      const ang = ((angleDeg + rand(-spreadDeg / 2, spreadDeg / 2)) * Math.PI) / 180;
      const sp = vmin + (vmax - vmin) * Math.pow(Math.random(), 1.5);
      flying.push(makePiece(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp));
    }
    flashes.push({ x, y, t: 0, max: 0.18, r: 70, col: '#fff0c9' });
    for (let i = 0; i < 10; i++) { const a = rand(0, TAU), s = rand(60, 220); emit(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.6), '#fff0c9', 1.6, 1, 2.6, 40); }
  };

  const later = (ms, fn) => pending.push({ at: ms / 1000, fn });

  // ---- the Google-style show: rockets, bursts and glittering "2027" --------------------------------------------------
  // The shape of "2027" as offsets from the burst point, on a 360 x 140 drawing
  const yearPoints = [];
  {
    const c = document.createElement('canvas');
    c.width = 360; c.height = 140;
    const y = c.getContext('2d');
    y.font = '900 120px Arial, sans-serif'; y.textAlign = 'center'; y.textBaseline = 'middle';
    y.fillText('2027', 180, 74);
    const data = y.getImageData(0, 0, 360, 140).data;
    for (let py = 0; py < 140; py += 7) {
      for (let px = 0; px < 360; px += 7) if (data[(py * 360 + px) * 4 + 3] > 128) yearPoints.push([px - 180, py - 70]);
    }
  }
  const explodeYear = (x, y) => {
    const scale = Math.min(1.4, (W * 0.8) / 360), drag = 3.5;
    flashes.push({ x, y, t: 0, max: 0.3, r: 200, col: '#ffd86b' });
    for (const [dx, dy] of yearPoints) { // each spark flies out and settles at its place in the number
      const s = emit(x, y, dx * scale * drag, dy * scale * drag, rand(2.6, 3.2), pick(['#ffe35c', '#ffc83d', '#fff3a6']), compact ? 2.2 : 3, 0, drag, 14);
      if (s) s.glit = true;
    }
  };

  const show = () => {
    if (!alive) return;
    clearShow(); // a second click starts again, so there is only ever one "2027"
    const count = reduced ? 0 : compact ? 5 : 8;
    for (let i = 0; i < count; i++) later(i * 380, () => launchRocket(sky()));
    later(reduced ? 0 : 900, () => launchRocket({ x: W / 2, tx: W / 2, ty: H * 0.36, type: 'year' }));
    wake();
  };
  const clearShow = () => {
    sparks.length = rockets.length = flashes.length = pending.length = 0;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, fireCanvas.width, fireCanvas.height);
  };

  // The earlier confetti celebration, kept but not wired to the button
  const celebrate = () => {
    if (!alive) return;
    if (reduced) { // calm version: one soft firework and a gentle fall of confetti
      launchRocket({ x: W / 2, tx: W / 2, ty: H * 0.3, type: 'peony' });
      const room = Math.min(60, maxFlying() - flying.length);
      for (let i = 0; i < room; i++) { const p = makePiece(rand(0, W), rand(-60, -10), 0, rand(20, 60)); p.spin = rand(-1, 1); p.flipV = 0; p.sway = 10; flying.push(p); }
      wake(); return;
    }
    const k = compact ? 0.55 : 1;
    const n = (v) => Math.round(v * k);
    // Cannons from both bottom corners, firing up and across the screen
    popper(W * 0.03, H * 0.98, -62, 38, n(120), 900, 1750);
    popper(W * 0.97, H * 0.98, -118, 38, n(120), 900, 1750);
    // More poppers a moment later, bursting in the air and at the upper corners
    const spots = [[0.1, 0.16], [0.9, 0.16], [0.5, 0.3], [0.27, 0.42], [0.73, 0.42], [0.18, 0.62], [0.82, 0.62]];
    (compact ? spots.slice(0, 4) : spots).forEach(([fx, fy], i) => {
      later(130 + i * 120, () => popper(fx * W + rand(-30, 30), fy * H + rand(-20, 20), -90, 360, n(105), 260, 860));
    });
    later(900, () => { popper(W * 0.03, H * 0.98, -70, 34, n(80), 800, 1500); popper(W * 0.97, H * 0.98, -110, 34, n(80), 800, 1500); });
    // Fireworks: a volley that includes the corners, and a big finale
    const rocketCount = compact ? 4 : 7;
    for (let i = 0; i < rocketCount; i++) {
      later(80 + i * 190 + rand(0, 90), () => {
        const s = sky();
        if (i === 0) { s.tx = W * rand(0.04, 0.1); s.ty = H * rand(0.08, 0.2); }
        if (i === 1) { s.tx = W * rand(0.9, 0.96); s.ty = H * rand(0.08, 0.2); }
        launchRocket({ x: s.x, tx: s.tx, ty: s.ty });
      });
    }
    later(1650, () => launchRocket({ x: W / 2, tx: W / 2, ty: H * 0.26, type: 'chrysanthemum', pal: PALETTES[0], scale: 1.3 * clamp01(Math.min(W, H) / 800, 0.65, 1.1) }));
    wake();
  };

  // ---- ambient fireworks (no click needed) --------------------------------------------------------------------------
  const scheduleAmbient = () => {
    clearTimeout(ambientTimer);
    ambientTimer = setTimeout(() => {
      if (alive && !document.hidden && !reduced) {
        const s = sky(); launchRocket({ x: s.x, tx: s.tx, ty: s.ty });
        if (!compact && Math.random() < 0.3) { const t = sky(); setTimeout(() => alive && launchRocket({ x: t.x, tx: t.tx, ty: t.ty }), 350); }
        wake();
      }
      scheduleAmbient();
    }, (compact ? rand(3800, 6500) : rand(2400, 4800)));
  };

  // ---- drawing a piece of confetti ------------------------------------------------------------------------------------
  const drawPiece = (ctx, d, p, x, y, rot, fl) => {
    const s = p.size, a = Math.max(0.14, Math.abs(fl)), col = CONFETTI[p.c], cos = Math.cos(rot) * d, sin = Math.sin(rot) * d;
    ctx.setTransform(cos, sin, -sin, cos, x * d, y * d);
    ctx.fillStyle = fl >= 0 ? col[0] : col[1];
    switch (p.shape) {
      case 0: ctx.fillRect(-s / 2, -s * 0.3 * a, s, s * 0.6 * a); break;
      case 1: ctx.fillRect(-s * 0.35, -s * 0.35 * a, s * 0.7, s * 0.7 * a); break;
      case 2: ctx.beginPath(); ctx.ellipse(0, 0, s * 0.4, s * 0.4 * a, 0, 0, TAU); ctx.fill(); break;
      case 3: ctx.fillRect(-s * 1.2, -s * 0.16 * a, s * 2.4, s * 0.32 * a); break;
      case 4: ctx.beginPath(); ctx.moveTo(0, -s * 0.55 * a); ctx.lineTo(s * 0.5, s * 0.4 * a); ctx.lineTo(-s * 0.5, s * 0.4 * a); ctx.closePath(); ctx.fill(); break;
      case 5: ctx.beginPath(); STAR.forEach(([px, py], i) => (i ? ctx.lineTo(px * s * 1.6, py * s * 1.6 * a) : ctx.moveTo(px * s * 1.6, py * s * 1.6 * a))); ctx.closePath(); ctx.fill(); break;
      default: // a curly streamer
        ctx.strokeStyle = col[0]; ctx.lineWidth = 1.7; ctx.beginPath();
        for (let i = 0; i <= 8; i++) { const px = (i - 4) * s * 0.55, py = Math.sin(i * 1.15 + p.phase) * s * 0.4 * a; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.stroke();
    }
  };

  const drawPile = () => {
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, W, H);
    const { stacks, columnWidth: cw, layerHeight: lh } = pile;
    for (let c = 0; c < stacks.length; c++) {
      const stack = stacks[c], top = stack.length;
      for (let k = 0; k < top; k++) {
        const p = stack[k];
        pctx.globalAlpha = k < top - 7 ? 0.8 : 1; // the buried pieces are a little dimmer, which gives the heap depth
        drawPiece(pctx, dpr, p, (c + 0.5) * cw + p.jx, H - (k + 0.5) * lh + p.jy, p.rot, p.fl);
      }
    }
    pctx.globalAlpha = 1;
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pileDirty = false;
  };

  // ---- one frame ------------------------------------------------------------------------------------------------------
  const frame = (now) => {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;

    // timeline of the celebration (poppers and rockets that start a little later)
    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i].at -= dt;
      if (pending[i].at <= 0) { const job = pending[i]; pending.splice(i, 1); job.fn(); }
    }

    // rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.vy += r.accel * dt; r.x += r.vx * dt; r.y += r.vy * dt;
      r.tr -= dt;
      if (r.tr <= 0) { // sparks falling off the rocket's tail
        r.tr = 0.012;
        emit(r.x + rand(-1.5, 1.5), r.y, r.vx * 0.05 + rand(-18, 18), 45 + rand(0, 50), rand(0.35, 0.7), Math.random() < 0.6 ? '#ffd9a0' : '#ff9a4d', rand(1, 1.8), 1, 2.2, 30);
      }
      if (r.vy > -45 || r.y <= r.ty) { rockets.splice(i, 1); if (r.type === 'year') explodeYear(r.x, r.y); else explode(r.x, r.y, r.type, r.pal, r.scale); }
    }

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt;
      if (s.t >= s.max) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); sparkPool.push(s); continue; }
      const f = Math.exp(-s.drag * dt);
      s.vx *= f; s.vy = s.vy * f + s.grav * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.trail && (s.tt -= dt) <= 0) { s.tt = s.trail; emit(s.x, s.y, s.vx * 0.04 + rand(-12, 12), s.vy * 0.04 + rand(6, 26), rand(0.45, 0.95), s.col, 1.1, 1, 2, 40); }
      if (s.crackle && !s.crackled && s.t > s.max * 0.8) { // crackle: the star pops into tiny white sparks at the end
        s.crackled = true;
        for (let j = 0; j < 4; j++) { const a = rand(0, TAU), v = rand(40, 130); emit(s.x, s.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.25, 0.55), '#ffffff', 1.3, 1, 2.5, 60); }
      }
    }

    // flying confetti
    const surfaceAt = (x) => H - pile.stacks[columnAt(pile, x)].length * pile.layerHeight;
    for (let i = flying.length - 1; i >= 0; i--) {
      const p = flying[i];
      p.vy += GRAVITY * dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f; p.vy *= f;
      p.phase += p.swayF * dt;
      p.x += (p.vx + Math.sin(p.phase) * p.sway) * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt; p.spin *= Math.exp(-0.5 * dt); p.flip += p.flipV * dt;
      if (p.x < 3) { p.x = 3; p.vx = Math.abs(p.vx) * 0.5; } else if (p.x > W - 3) { p.x = W - 3; p.vx = -Math.abs(p.vx) * 0.5; }
      const surface = surfaceAt(p.x);
      if (p.vy > 0 && p.y >= surface - 1) {
        if (p.bounces < 2 && p.vy > 150) { // a bounce, a bit livelier the harder it fell
          p.y = surface - 1; p.vy = -p.vy * rand(0.28, 0.48); p.vx = p.vx * 0.7 + rand(-45, 45); p.spin *= 0.7; p.bounces++;
        } else { // it lands
          p.fl = Math.cos(p.flip) * 0.9; p.rot = p.rot % TAU;
          addPiece(pile, p.x, p);
          flying[i] = flying[flying.length - 1]; flying.pop();
          pileDirty = true;
        }
      }
    }

    // ---- fireworks canvas ----
    fctx.setTransform(fdpr, 0, 0, fdpr, 0, 0);
    fctx.clearRect(0, 0, W, H);
    if (sparks.length || rockets.length || flashes.length) {
      fctx.globalCompositeOperation = 'lighter';
      fctx.lineCap = 'round';
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        fl.t += dt;
        if (fl.t >= fl.max) { flashes.splice(i, 1); continue; }
        const k = 1 - fl.t / fl.max, r = fl.r * (0.5 + (1 - k) * 0.8);
        fctx.globalAlpha = 0.42 * k * k;
        fctx.drawImage(glowFor(fl.col), fl.x - r, fl.y - r, r * 2, r * 2);
      }
      const glowOn = sparks.length < 900; // soft glow on every star while the sky is not crowded
      for (const s of sparks) {
        const k = 1 - s.t / s.max;
        let a = s.kind ? k * 0.85 : Math.min(1, k * 1.7);
        if (s.glit && k < 0.4) a *= 0.45 + 0.55 * Math.random(); // glitter twinkles as it dies
        fctx.globalAlpha = a;
        fctx.strokeStyle = s.col; fctx.lineWidth = s.size * (s.kind ? 1 : 0.6 + k * 0.5);
        const tail = s.kind ? 0.035 : 0.05;
        fctx.beginPath(); fctx.moveTo(s.x - s.vx * tail, s.y - s.vy * tail); fctx.lineTo(s.x, s.y); fctx.stroke();
        if (!s.kind && glowOn) { fctx.globalAlpha = a * 0.5; fctx.drawImage(glowFor(s.col), s.x - 9, s.y - 9, 18, 18); }
      }
      for (const r of rockets) {
        fctx.globalAlpha = 1; fctx.strokeStyle = '#fff3d6'; fctx.lineWidth = 2.2;
        fctx.beginPath(); fctx.moveTo(r.x - r.vx * 0.05, r.y - r.vy * 0.05); fctx.lineTo(r.x, r.y); fctx.stroke();
        fctx.globalAlpha = 0.9; fctx.drawImage(glowFor('#ffd9a0'), r.x - 11, r.y - 11, 22, 22);
      }
      fctx.globalCompositeOperation = 'source-over';
      fctx.globalAlpha = 1;
    }

    // ---- confetti canvas ----
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cctx.clearRect(0, 0, W, H);
    for (const p of flying) drawPiece(cctx, dpr, p, p.x, p.y, p.rot, Math.cos(p.flip));
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (pileDirty && now - lastPile > 50) { lastPile = now; drawPile(); } // the heap is redrawn at most ~20 times a second

    // keep going only while something is moving
    if (sparks.length || rockets.length || flashes.length || flying.length || pending.length || pileDirty) {
      if (!document.hidden) raf = requestAnimationFrame(frame);
    }
  };

  function wake() {
    if (alive && !raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  // ---- sweeping the pile ----------------------------------------------------------------------------------------------
  let lastPoint = null;
  const sweepAt = (x, y, t) => {
    const prev = lastPoint;
    lastPoint = { x, y, t };
    if (!prev || !pile.count || t <= prev.t) return;
    const dt = (t - prev.t) / 1000;
    const vx = Math.max(-2600, Math.min(2600, (x - prev.x) / dt)), vy = Math.max(-2600, Math.min(2600, (y - prev.y) / dt));
    const speed = Math.hypot(vx, vy);
    if (speed < 60) return; // resting the pointer on the pile does nothing, it has to be a sweep
    const radius = compact ? 58 : 74;
    const swept = sweepPile(pile, x, y, radius, H, 1.2 + Math.min(3.2, speed / 450));
    if (!swept.length) return;
    pileDirty = true;
    for (const s of swept) {
      if (flying.length >= maxFlying()) break;
      const p = s.piece, side = s.dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(s.dx);
      p.x = s.x; p.y = s.y;
      p.vx = vx * 0.35 + side * rand(90, 420) * s.influence + rand(-90, 90);
      p.vy = Math.min(0, vy * 0.2) - rand(180, 600) * (0.35 + s.influence);
      p.spin = rand(-16, 16); p.flipV = rand(6, 15); p.flip = rand(0, TAU); p.bounces = 0; p.drag = rand(1.3, 2.2);
      flying.push(p);
    }
    wake();
  };
  const onPointerMove = (e) => { if (e.pointerType !== 'touch') sweepAt(e.clientX, e.clientY, e.timeStamp); };
  const onTouch = (e) => { const t = e.touches[0]; if (t) sweepAt(t.clientX, t.clientY, e.timeStamp); };
  const onTouchEnd = () => { lastPoint = null; };
  const onLeave = () => { lastPoint = null; };

  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { size(); wake(); }, 160); };
  const onVisible = () => { if (!document.hidden) wake(); };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('touchstart', onTouch, { passive: true });
  window.addEventListener('touchmove', onTouch, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisible);
  // scheduleAmbient(); // automatic fireworks are switched off

  return {
    celebrate,
    show,
    clearShow,
    stats: () => ({ pile: pile.count, flying: flying.length, sparks: sparks.length, rockets: rockets.length }),
    stop() {
      alive = false;
      cancelAnimationFrame(raf); clearTimeout(ambientTimer); clearTimeout(resizeTimer);
      mq.removeEventListener?.('change', onMotionChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchmove', onTouch);
      window.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisible);
      sparks.length = rockets.length = flashes.length = flying.length = pending.length = 0; sparkPool.length = 0; glows.clear();
      for (const c of [fireCanvas, confCanvas, pileCanvas]) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    },
  };
};
