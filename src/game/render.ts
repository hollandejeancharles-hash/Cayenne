// Dessin d'une image : sol, décors et créatures triés en profondeur, effets,
// puis la passe haute résolution (lumières, particules d'ambiance, chiffres de dégâts).

import { drawSprite, makeCanvas, rgba, OUTLINE } from '../core/pixel';
import { TAU } from '../core/rng';
import type { Enemy } from './enemies';
import type { Game, Slash } from './game';
import type { Decor } from './world';

interface Mote {
  x: number;
  y: number;
  z: number;
  ph: number;
  s: number;
}

const motes: Mote[] = [];
for (let i = 0; i < 56; i++) {
  motes.push({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.9, ph: Math.random() * TAU, s: 0.6 + Math.random() * 0.8 });
}

const dots = new Map<string, HTMLCanvasElement>();
function softDot(color: string): HTMLCanvasElement {
  let c = dots.get(color);
  if (!c) {
    c = makeCanvas(32, 32);
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, rgba(color, 1));
    grad.addColorStop(0.3, rgba(color, 0.5));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    dots.set(color, c);
  }
  return c;
}

function pxLine(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w);
  }
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, TAU);
  g.fill();
}

const sorted: { y: number; f: () => void }[] = [];
const decorBuf: Decor[] = [];

export function renderGame(g: Game): void {
  const r = g.r;
  r.resize();
  const b = g.world.biome;
  const sh = g.shakeAmt;
  const camX = g.cam.x - r.vw / 2 + (sh ? (Math.random() * 2 - 1) * sh : 0);
  const camY = g.cam.y - r.vh / 2 + (sh ? (Math.random() * 2 - 1) * sh : 0);
  r.begin(camX, camY, b.ambient);
  const s = r.s;
  const gl = r.g;
  const x0 = r.ox;
  const y0 = r.oy;
  const x1 = x0 + r.vw + 1;
  const y1 = y0 + r.vh + 1;
  const p = g.player;
  const playing = g.state !== 'title';

  g.world.drawGround(s, x0, y0, x1, y1);

  // ── Au sol : flammes, portails, annonces d'attaque, ombres ──
  for (const z of g.zones) {
    const fade = Math.min(1, z.t / 0.4);
    s.fillStyle = `rgba(20,6,10,${0.3 * fade})`;
    shadow(s, z.x, z.y, z.r, z.r * 0.6);
    for (let i = 0; i < 5; i++) {
      s.fillStyle = ['#ff7a2a', '#ffc457', '#fff1b8', '#e8334a'][(Math.random() * 4) | 0];
      const fx = z.x + (Math.random() * 2 - 1) * z.r * 0.8;
      const h = 1 + Math.random() * 5 * fade;
      s.fillRect(Math.round(fx), Math.round(z.y - h), 1, Math.ceil(h));
    }
    r.glow(z.x, z.y - 2, z.r * 1.8, '#ff7a2a', 0.5 * fade);
    r.light(z.x, z.y, 34, '#ff9a4a', 0.45 * fade);
  }

  for (const q of g.portals) {
    const k = q.t / q.dur;
    const col = q.boss ? '#ff3b5c' : '#c06bff';
    const rx = q.r * (0.5 + 0.5 * Math.min(1, k * 2));
    s.strokeStyle = col;
    s.lineWidth = 1;
    s.globalAlpha = 0.9;
    s.beginPath();
    s.ellipse(Math.round(q.x), Math.round(q.y), rx, rx * 0.5, 0, 0, TAU);
    s.stroke();
    s.globalAlpha = 1;
    s.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const a = g.clock * 5 + (i / 4) * TAU;
      s.fillRect(Math.round(q.x + Math.cos(a) * rx), Math.round(q.y + Math.sin(a) * rx * 0.5), 1, 1);
      s.fillRect(Math.round(q.x + Math.cos(a * 1.7) * rx * 0.7), Math.round(q.y - ((k * 30 + i * 6) % 18)), 1, 2);
    }
    r.glow(q.x, q.y - 6, q.r * 2.6, col, 0.25 + 0.6 * k);
    r.light(q.x, q.y - 4, q.r * 4, col, 0.5 * k);
  }

  for (const e of g.enemies) {
    const t = e.tele;
    if (!t || e.dead) continue;
    const a = Math.atan2(e.ay, e.ax);
    if (t.kind === 'cone') {
      s.fillStyle = `rgba(255,59,92,${0.12 + 0.24 * t.p})`;
      s.beginPath();
      s.moveTo(e.x, e.y - 5);
      s.arc(e.x, e.y - 5, t.r, a - 0.9, a + 0.9);
      s.closePath();
      s.fill();
      s.fillStyle = `rgba(255,120,140,${0.3 + 0.5 * t.p})`;
      s.beginPath();
      s.moveTo(e.x, e.y - 5);
      s.arc(e.x, e.y - 5, t.r * t.p, a - 0.9, a + 0.9);
      s.closePath();
      s.fill();
    } else if (t.kind === 'circle') {
      s.fillStyle = `rgba(255,59,92,${0.1 + 0.12 * t.p})`;
      s.beginPath();
      s.arc(e.x, e.y, t.r, 0, TAU);
      s.fill();
      s.fillStyle = `rgba(255,90,110,${0.2 + 0.3 * t.p})`;
      s.beginPath();
      s.arc(e.x, e.y, t.r * t.p, 0, TAU);
      s.fill();
      s.strokeStyle = `rgba(255,150,160,${0.5 + 0.4 * t.p})`;
      s.lineWidth = 1;
      s.beginPath();
      s.arc(e.x, e.y, t.r, 0, TAU);
      s.stroke();
    } else if (t.kind === 'line') {
      s.strokeStyle = `rgba(255,59,92,${0.14 + 0.3 * t.p})`;
      s.lineWidth = e.r * 2;
      s.beginPath();
      s.moveTo(e.x, e.y - 2);
      s.lineTo(e.x + e.ax * t.r, e.y - 2 + e.ay * t.r);
      s.stroke();
    }
  }

  s.fillStyle = 'rgba(10,4,20,0.34)';
  for (const e of g.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const k = Math.max(0.5, 1 - e.z / 30) * e.alpha;
    shadow(s, e.x, e.y, e.r * 1.05 * k, e.r * 0.45 * k);
  }
  if (!p.dead) shadow(s, p.x, p.y, 6, 2.5);
  for (const h of g.pickups) shadow(s, h.x, h.y + 7, 3, 1.2);

  // Rémanences de la ruée
  for (const gh of g.ghosts) {
    const k = gh.t / 0.26;
    const img = g.art.hero.ghostJade[gh.frame];
    for (const ctx of [s, gl]) {
      ctx.save();
      ctx.globalAlpha = k * (ctx === s ? 0.55 : 0.4);
      ctx.translate(Math.round(gh.x), Math.round(gh.y));
      if (gh.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -8, -22);
      ctx.restore();
    }
  }

  // Repère de visée
  if (playing && !p.dead && g.state === 'play') {
    const ax = p.x + Math.cos(p.aim) * 17;
    const ay = p.y - 3 + Math.sin(p.aim) * 13;
    s.fillStyle = '#ff3b5c';
    s.fillRect(Math.round(ax), Math.round(ay), 2, 2);
    s.fillStyle = 'rgba(255,255,255,0.8)';
    s.fillRect(Math.round(ax + Math.cos(p.aim) * 2), Math.round(ay + Math.sin(p.aim) * 2), 1, 1);
  }

  // ── Tri en profondeur : décors, ennemis, cœurs, Cayenne ──
  sorted.length = 0;
  decorBuf.length = 0;
  g.world.decorIn(x0, y0, x1, y1, decorBuf);
  for (const d of decorBuf) {
    sorted.push({
      y: d.y,
      f: () => {
        // Un décor qui masque Cayenne devient translucide.
        const hides = !p.dead && d.spr.h > 20 && p.y < d.y && d.y - p.y < d.spr.h - 4 && Math.abs(p.x - d.x) < d.spr.w * 0.42;
        if (hides) s.globalAlpha = 0.42;
        drawSprite(s, d.spr, d.x, d.y, d.flip);
        s.globalAlpha = 1;
        if (d.light) {
          const fl = 0.86 + 0.14 * Math.sin(g.clock * 9 + d.x);
          r.light(d.x, d.y + d.light.dy, d.light.r, d.light.color, d.light.i * fl);
          r.glow(d.x, d.y + d.light.dy, d.light.r * 0.3, d.light.color, 0.55 * fl);
        }
      },
    });
  }
  for (const e of g.enemies) if (!e.dead) sorted.push({ y: e.y, f: () => drawEnemy(g, e) });
  for (const h of g.pickups) {
    sorted.push({
      y: h.y + 8,
      f: () => {
        if (h.t < 3 && Math.floor(g.clock * 10) % 2) return;
        drawSprite(s, g.art.heart, h.x, h.y + 3 + Math.sin(g.clock * 5 + h.x) * 1.5);
        r.glow(h.x, h.y, 9, '#ff5a7a', 0.7);
      },
    });
  }
  if (!p.dead) sorted.push({ y: p.y, f: () => drawPlayer(g) });
  sorted.sort((a, c) => a.y - c.y);
  for (const it of sorted) it.f();

  // ── Par-dessus : étoiles, projectiles, lames, étincelles ──
  const stars = g.lvl('badiane');
  if (stars && playing && !p.dead) {
    for (let k = 0; k < stars; k++) {
      for (let t = 2; t >= 0; t--) {
        const a = p.orbitA + (k / stars) * TAU - t * 0.16;
        const sx = p.x + Math.cos(a) * 30;
        const sy = p.y - 8 + Math.sin(a) * 24;
        if (t === 0) {
          drawSprite(s, g.art.starBlade, sx, sy);
          r.glow(sx, sy, 10, '#ffc857', 0.9);
        } else {
          s.fillStyle = t === 1 ? '#ffc857' : '#b06a1c';
          s.fillRect(Math.round(sx), Math.round(sy), 1, 1);
        }
      }
    }
  }

  for (const q of g.bullets) {
    const x = Math.round(q.x);
    const y = Math.round(q.y);
    if (q.kind === 'orb') {
      s.fillStyle = OUTLINE;
      s.fillRect(x - 3, y - 4, 6, 8);
      s.fillRect(x - 4, y - 3, 8, 6);
      s.fillStyle = q.color;
      s.fillRect(x - 2, y - 3, 4, 6);
      s.fillRect(x - 3, y - 2, 6, 4);
      s.fillStyle = '#ffffff';
      s.fillRect(x - 1, y - 1, 2, 2);
      r.glow(q.x, q.y, 11, q.color, 0.95);
      r.light(q.x, q.y, 24, q.color, 0.45);
    } else if (q.kind === 'ember') {
      const sp = Math.hypot(q.vx, q.vy) || 1;
      const dx = q.vx / sp;
      const dy = q.vy / sp;
      const cols = ['#e8334a', '#ff7a2a', '#ffc457', '#fff1b8'];
      for (let i = 3; i >= 0; i--) {
        const sz = i === 0 ? 3 : i === 3 ? 1 : 2;
        s.fillStyle = cols[3 - i];
        s.fillRect(Math.round(q.x - dx * i * 3 - sz / 2), Math.round(q.y - dy * i * 3 - sz / 2), sz, sz);
      }
      r.glow(q.x, q.y, 13, '#ff7a2a', 1);
      r.light(q.x, q.y, 34, '#ff9a4a', 0.6);
    } else if (q.kind === 'seed') {
      s.fillStyle = '#3a7a1c';
      s.fillRect(x - 2, y - 2, 4, 4);
      s.fillStyle = q.color;
      s.fillRect(x - 1, y - 1, 2, 2);
      r.glow(q.x, q.y, 8, q.color, 0.9);
    } else {
      const sp = Math.hypot(q.vx, q.vy) || 1;
      pxLine(s, q.x, q.y, q.x - (q.vx / sp) * 5, q.y - (q.vy / sp) * 5, q.color);
      s.fillStyle = '#ffffff';
      s.fillRect(x, y, 1, 1);
    }
  }

  for (const sl of g.slashes) drawSlash(g, sl);

  for (const q of g.parts) {
    const sz = q.life < q.max * 0.3 ? 1 : q.size;
    const x = Math.round(q.x);
    const y = Math.round(q.y);
    s.fillStyle = q.color;
    s.fillRect(x, y, sz, sz);
    if (q.glow) {
      gl.fillStyle = q.color;
      gl.fillRect(x - 1, y - 1, sz + 2, sz + 2);
    }
  }

  for (const bo of g.bolts) {
    for (const [ctx, col, w] of [[gl, '#ffe14a', 3], [s, '#ffffff', 1]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(bo.pts[0], bo.pts[1]);
      for (let i = 2; i < bo.pts.length; i += 2) {
        const ax = bo.pts[i - 2];
        const ay = bo.pts[i - 1];
        const bx = bo.pts[i];
        const by = bo.pts[i + 1];
        for (let k = 1; k <= 4; k++) {
          const t = k / 4;
          const j = k < 4 ? 5 : 0;
          ctx.lineTo(ax + (bx - ax) * t + (Math.random() * 2 - 1) * j, ay + (by - ay) * t + (Math.random() * 2 - 1) * j);
        }
      }
      ctx.stroke();
    }
    for (let i = 0; i < bo.pts.length; i += 2) r.light(bo.pts[i], bo.pts[i + 1], 40, '#ffe14a', 0.6);
  }

  for (const ri of g.rings) {
    const k = ri.t / ri.dur;
    const rad = ri.r0 + (ri.r1 - ri.r0) * (1 - (1 - k) * (1 - k));
    for (const [ctx, w] of [[s, 1 + (1 - k) * 1.5], [gl, 3]] as const) {
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = ri.color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(ri.x, ri.y, rad, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    r.light(ri.x, ri.y, rad * 2, ri.color, 0.5 * (1 - k));
  }

  r.compose();

  // ── Passe haute résolution ──
  const d = r.d;
  const W = r.W;
  const H = r.H;
  const sc = r.scale;
  const dot = softDot(b.mote);
  for (const m of motes) {
    let x = m.x * W - g.cam.x * sc * m.z * 0.7;
    let y = m.y * H - g.cam.y * sc * m.z * 0.7;
    let alpha = 1;
    let size = sc * (1.6 + m.z * 1.8);
    const t = g.clock;
    if (b.moteKind === 'firefly') {
      x += Math.sin(t * 0.5 * m.s + m.ph) * 9 * sc;
      y += Math.cos(t * 0.4 * m.s + m.ph * 2) * 7 * sc;
      alpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.5 * m.s + m.ph));
    } else if (b.moteKind === 'ember') {
      y -= t * sc * 16 * m.s;
      x += Math.sin(t * 1.3 + m.ph) * 5 * sc;
      alpha = 0.5 + 0.5 * Math.sin(t * 6 * m.s + m.ph);
      size *= 0.7;
    } else if (b.moteKind === 'petal') {
      x += t * sc * 12 * m.s;
      y += t * sc * 15 * m.s + Math.sin(t * 2 + m.ph) * 4 * sc;
    } else {
      x += Math.sin(t * 0.3 + m.ph) * 8 * sc;
      y -= t * sc * 3 * m.s;
      alpha = 0.3 + 0.4 * Math.sin(t * m.s + m.ph);
      size *= 0.6;
    }
    x = ((x % (W + 40)) + W + 40) % (W + 40) - 20;
    y = ((y % (H + 40)) + H + 40) % (H + 40) - 20;
    if (b.moteKind === 'petal') {
      d.globalCompositeOperation = 'source-over';
      d.globalAlpha = 0.85;
      d.fillStyle = m.z > 0.9 ? b.mote : b.flowers[1];
      const flip = Math.sin(t * 4 * m.s + m.ph) > 0;
      d.fillRect(Math.round(x), Math.round(y), sc * (flip ? 2 : 1), sc * (flip ? 1 : 2));
    } else {
      d.globalCompositeOperation = 'lighter';
      d.globalAlpha = Math.max(0, alpha) * 0.9;
      d.drawImage(dot, x - size, y - size, size * 2, size * 2);
    }
  }
  d.globalCompositeOperation = 'source-over';
  d.globalAlpha = 1;

  // Flèches vers les derniers ennemis hors champ
  if (g.state === 'play' && g.enemies.length <= 4) {
    for (const e of g.enemies) {
      const ex = r.sx(e.x);
      const ey = r.sy(e.y - 8);
      if (ex > 0 && ex < W && ey > 0 && ey < H) continue;
      const m = 26 * r.dpr;
      const cx = Math.max(m, Math.min(W - m, ex));
      const cy = Math.max(m * 2.4, Math.min(H - m, ey));
      const a = Math.atan2(ey - cy, ex - cx);
      d.save();
      d.translate(cx, cy);
      d.rotate(a);
      d.fillStyle = '#1a0f24';
      d.beginPath();
      d.moveTo(sc * 4, 0);
      d.lineTo(-sc * 3, -sc * 3.4);
      d.lineTo(-sc * 3, sc * 3.4);
      d.fill();
      d.fillStyle = e.boss ? '#ffc857' : '#ff3b5c';
      d.beginPath();
      d.moveTo(sc * 2.6, 0);
      d.lineTo(-sc * 2, -sc * 2.2);
      d.lineTo(-sc * 2, sc * 2.2);
      d.fill();
      d.restore();
    }
  }

  // Chiffres de dégâts
  d.textAlign = 'center';
  d.textBaseline = 'middle';
  d.lineJoin = 'round';
  for (const t of g.texts) {
    const k = t.life / t.max;
    const pop = 1 + Math.max(0, (k - 0.8) / 0.2) * 0.6;
    const px = Math.round(t.size * sc * pop * 1.2);
    d.font = `${px}px "Jersey 25", "DotGothic16", ui-monospace, monospace`;
    d.globalAlpha = Math.min(1, k * 3);
    const x = r.sx(t.x);
    const y = r.sy(t.y);
    d.lineWidth = Math.max(2, sc * 0.9);
    d.strokeStyle = '#1a0f24';
    d.strokeText(t.text, x, y);
    d.fillStyle = t.color;
    d.fillText(t.text, x, y);
  }
  d.globalAlpha = 1;

  r.finish(b.fog);
}

function drawEnemy(g: Game, e: Enemy): void {
  const r = g.r;
  const s = r.s;
  const frames = g.art.enemy(e.def.art, e.tier);
  const f = frames[Math.floor(e.anim * (e.def.fly ? 9 : 4)) % frames.length];
  if (e.spawnT > 0) {
    const k = 1 - e.spawnT / 0.75;
    if (k > 0.5) {
      const u = (k - 0.5) / 0.5;
      s.globalAlpha = u;
      drawSprite(s, f, e.x, e.y, e.face < 0, e.scale, e.scale * u, true);
      s.globalAlpha = 1;
    }
    return;
  }
  const hover = e.def.fly ? 9 + Math.sin(e.anim * 4) * 1.5 : 0;
  const wob = e.def.art === 'slime' && e.state !== 'hop' ? Math.sin(e.anim * 5) * 0.06 : 0;
  const sx = e.scale * (1 + e.squash + wob);
  const sy = e.scale * (1 - e.squash - wob);
  const white = e.flash > 0 || (e.blink && Math.floor(g.clock * 20) % 2 === 0);
  const y = e.y - e.z - hover;
  if (e.alpha < 1) s.globalAlpha = Math.max(0, e.alpha);
  drawSprite(s, f, e.x, y, e.face < 0, sx, sy, white);
  s.globalAlpha = 1;
  const top = y - f.h * sy;

  if (e.elite) {
    r.glow(e.x, y - 8 * e.scale, 17 * e.scale, '#ffc857', 0.4 + 0.1 * Math.sin(g.clock * 6));
    const cx = Math.round(e.x);
    const cy = Math.round(top - 7);
    s.fillStyle = OUTLINE;
    s.fillRect(cx - 3, cy - 1, 7, 5);
    s.fillStyle = '#ffc857';
    s.fillRect(cx - 2, cy + 2, 5, 1);
    s.fillRect(cx - 2, cy + 1, 1, 1);
    s.fillRect(cx, cy, 1, 2);
    s.fillRect(cx + 2, cy + 1, 1, 1);
  }
  if (!e.boss && e.hp < e.maxHp) {
    const w = e.elite ? 16 : 12;
    const bx = Math.round(e.x - w / 2);
    const by = Math.round(top - 3);
    s.fillStyle = OUTLINE;
    s.fillRect(bx - 1, by - 1, w + 2, 3);
    s.fillStyle = e.elite ? '#ffc857' : '#ff3b5c';
    s.fillRect(bx, by, Math.max(1, Math.round((w * e.hp) / e.maxHp)), 1);
  }
  if (e.def.light) {
    r.light(e.x, y - 8, 42 * e.scale, e.def.light, 0.7 * e.alpha);
    r.glow(e.x, y - 6 * e.scale, 12 * e.scale, e.def.light, 0.7 * e.alpha);
  }
  if (e.tele?.kind === 'charge') {
    const cx = e.x + e.face * 5 * e.scale;
    const cy = y - 15 * e.scale;
    r.glow(cx, cy, 5 + 9 * e.tele.p, '#ff5a7a', 0.95);
    r.light(cx, cy, 34, '#ff5a7a', 0.6 * e.tele.p);
    s.fillStyle = '#ffffff';
    s.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2);
  }
  if (e.burn > 0) r.glow(e.x, y - 6, 12, '#ff7a2a', 0.4);
  if (e.boss) r.glow(e.x, y - 10 * e.scale, 20 * e.scale, '#ff3b5c', 0.18 + 0.08 * Math.sin(g.clock * 3));
}

function drawPlayer(g: Game): void {
  const r = g.r;
  const s = r.s;
  const p = g.player;
  const b = g.world.biome;

  // Écharpe piment : contour sombre puis ruban
  const sc = p.scarf;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < sc.length - 1; i++) {
      const w = i < 3 ? 2 : 1;
      if (pass === 0) pxLine(s, sc[i].x - 1, sc[i].y - 1, sc[i + 1].x - 1, sc[i + 1].y - 1, OUTLINE, w + 2);
      else pxLine(s, sc[i].x, sc[i].y, sc[i + 1].x, sc[i + 1].y, i < 4 ? '#e8334a' : '#a51d3d', w);
    }
  }

  const dashing = p.dashT > 0;
  const running = p.moving || dashing;
  const frames = running ? g.art.hero.run : g.art.hero.idle;
  const f = frames[Math.floor(p.anim * (running ? 10 : 2)) % frames.length];
  const blink = p.hurtT > 0 && p.hurtT < 0.66 && Math.floor(g.clock * 18) % 2 === 0;
  // Invulnérable après un coup : Cayenne clignote sans jamais disparaître.
  if (blink) s.globalAlpha = 0.35;
  drawSprite(s, f, p.x, p.y, p.face < 0, 1, 1, p.hurtT >= 0.66);
  s.globalAlpha = 1;

  // La lame n'existe que le temps du coup.
  if (p.swingT > 0) {
    const sl = [...g.slashes].reverse().find((q) => q.follow);
    if (sl) {
      const k = Math.min(1, (sl.t / sl.dur) * 1.7);
      const a = sl.a - sl.dir * sl.half + sl.dir * 2 * sl.half * k;
      const hx = p.x + p.face * 3;
      const hy = p.y - 8;
      pxLine(s, hx, hy, hx + Math.cos(a) * 14, hy + Math.sin(a) * 14, '#ffffff');
      pxLine(s, hx, hy, hx + Math.cos(a) * 5, hy + Math.sin(a) * 5, '#ffc857');
    }
  }
  if (p.shieldUp) {
    s.strokeStyle = 'rgba(220,168,255,0.85)';
    s.lineWidth = 1;
    s.beginPath();
    s.arc(p.x, p.y - 9, 13, 0, TAU);
    s.stroke();
    r.glow(p.x, p.y - 9, 22, '#9a4ae0', 0.3 + 0.1 * Math.sin(g.clock * 5));
  }
  r.light(p.x, p.y - 8, 100, b.playerLight, 0.95);
  if (dashing) r.glow(p.x, p.y - 8, 18, '#4dffa0', 0.6);
}

function drawSlash(g: Game, sl: Slash): void {
  const r = g.r;
  const p = g.player;
  const cx = sl.follow ? p.x : sl.x;
  const cy = sl.follow ? p.y - 7 : sl.y;
  const k = sl.t / sl.dur;
  const sweep = Math.min(1, k * 1.7);
  const a0 = sl.a - sl.dir * sl.half;
  const a1 = a0 + sl.dir * 2 * sl.half * sweep;
  const fade = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
  const R = sl.r;
  const N = 12;
  const path = (ctx: CanvasRenderingContext2D, inner: number, outer = 1) => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const a = a0 + ((a1 - a0) * i) / N;
      ctx.lineTo(cx + Math.cos(a) * R * outer, cy + Math.sin(a) * R * outer);
    }
    for (let i = N; i >= 0; i--) {
      const u = i / N;
      const a = a0 + (a1 - a0) * u;
      const rr = R * outer * (1 - inner * u);
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  const s = r.s;
  s.globalAlpha = fade;
  s.fillStyle = sl.color;
  path(s, 0.45);
  s.fillStyle = '#ffffff';
  path(s, 0.2, 0.97);
  s.globalAlpha = 1;
  const gl = r.g;
  gl.globalAlpha = fade;
  gl.fillStyle = sl.color;
  path(gl, 0.55);
  gl.globalAlpha = 1;
  r.light(cx + Math.cos(sl.a) * R * 0.6, cy + Math.sin(sl.a) * R * 0.6, R * 2.4, sl.color, 0.5 * fade);
}
