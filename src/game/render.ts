// Dessin d'une image : sol, ombres, décors et créatures triés en profondeur, effets,
// puis la passe haute résolution (lumières, météo du biome, chiffres de dégâts).

import { drawSprite, makeCanvas, OUTLINE, rgba, silhouette, type Sprite } from '../core/pixel';
import { hash2, TAU } from '../core/rng';
import { eliteHue, eliteLabels, eliteOver, eliteUnder } from './elites';
import type { Enemy } from './enemies';
import { HIT_FPS, type Bullet, type Game, type Slash } from './game';
import { Kind, type Decor } from './world';

interface Mote {
  x: number;
  y: number;
  z: number;
  ph: number;
  s: number;
}

const motes: Mote[] = [];
for (let i = 0; i < 64; i++) {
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

let cloudShade: HTMLCanvasElement | null = null;

function pxLine(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w);
  }
}

function oval(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, TAU);
  g.fill();
}

/** Projectiles des motifs ennemis : quatre familles, lisibles d'un coup d'œil. Orbe orange,
 * trait cyan qui file, grosse orbe violette (qui palpite avant d'éclater), mine rose qui
 * clignote puis vise. Tous ont un cœur blanc et un halo. */
/** Éclat d'un projectile ennemi : retenu à sa naissance (un anneau de quinze orbes nées au même
 * point ferait une tache blanche) et tant qu'il est encore un fantôme inoffensif. */
export function shotGlow(q: Bullet): number {
  return Math.min(1, 0.2 + q.age / 0.18) * (q.age < (q.arm ?? 0) ? 0.4 : 1);
}

function drawFam(g: Game, q: Bullet, x: number, y: number): void {
  const r = g.r;
  const s = r.s;
  const col = q.shot.color;
  const k = shotGlow(q);
  if (q.fam === 'bolt') {
    const sp = Math.hypot(q.vx, q.vy) || 1;
    const dx = q.vx / sp;
    const dy = q.vy / sp;
    pxLine(s, q.x - dx * 7, q.y - dy * 7, q.x, q.y, '#1a5a7a', 2);
    pxLine(s, q.x - dx * 6, q.y - dy * 6, q.x, q.y, col);
    s.fillStyle = '#ffffff';
    s.fillRect(x, y, 2, 1);
    r.glow(q.x, q.y, 8, col, 0.7 * k);
    return;
  }
  if (q.fam === 'mine' && q.hold !== undefined && q.hold > 0) {
    const blink = Math.floor(g.clock * (q.hold < 0.35 ? 22 : 8)) % 2 === 0;
    s.fillStyle = OUTLINE;
    oval(s, x, y, 4.5, 4.5);
    s.fillStyle = blink ? '#ffffff' : col;
    oval(s, x, y, 3, 3);
    // Juste avant de partir, elle montre où elle va.
    if (q.hold < 0.35) {
      const a = Math.atan2(g.player.y - 7 - q.y, g.player.x - q.x);
      pxLine(s, q.x + Math.cos(a) * 6, q.y + Math.sin(a) * 6, q.x + Math.cos(a) * 22, q.y + Math.sin(a) * 22, 'rgba(255,59,138,0.7)');
    }
    r.glow(q.x, q.y, 10, col, (blink ? 0.75 : 0.4) * k);
    return;
  }
  const big = q.fam === 'big';
  const rad = big ? 5.5 + (q.split !== undefined && q.split < 0.4 ? Math.sin(g.clock * 40) : 0) : 3.2;
  s.fillStyle = OUTLINE;
  oval(s, x, y, rad + 1, rad + 1);
  s.fillStyle = col;
  oval(s, x, y, rad, rad);
  s.fillStyle = big ? '#e8c0ff' : '#ffe08a';
  oval(s, x - 0.5, y - 0.5, rad * 0.55, rad * 0.55);
  s.fillStyle = '#ffffff';
  s.fillRect(x - 1, y - 1, big ? 2 : 1, big ? 2 : 1);
  r.glow(q.x, q.y, big ? 14 : 10, col, 0.7 * k);
  if (big) r.light(q.x, q.y, 30, col, 0.45 * k);
}

/** Dessine un sprite centré, éventuellement tourné (projectiles, effets). */
/** Arc en pointillés dont les tirets défilent avec `phase` : le contour d'une zone annoncée. */
function dashArc(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, a0: number, a1: number, phase: number, color: string, squash: number): void {
  const n = Math.max(4, Math.round(((a1 - a0) * rad) / 7));
  const step = (a1 - a0) / n;
  const off = ((phase % 1) + 1) % 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = -1; i < n; i++) {
    const s0 = Math.max(a0, a0 + step * (i + off));
    const s1 = Math.min(a1, a0 + step * (i + off + 0.55));
    if (s1 <= s0) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * squash, 0, s0, s1);
    ctx.stroke();
  }
}

/** Zone circulaire annoncée au sol : elle se remplit, son contour tourne, puis elle clignote. */
function warnDisc(g: Game, x: number, y: number, rad: number, k: number): void {
  const s = g.r.s;
  s.fillStyle = `rgba(255,59,92,${0.1 + 0.12 * k})`;
  s.beginPath();
  s.arc(x, y, rad, 0, TAU);
  s.fill();
  s.fillStyle = `rgba(255,90,110,${0.2 + 0.3 * k})`;
  s.beginPath();
  s.arc(x, y, rad * k, 0, TAU);
  s.fill();
  dashArc(s, x, y, rad, 0, TAU, g.clock * 2.2, `rgba(255,196,204,${0.55 + 0.45 * k})`, 1);
  // Juste avant l'impact, le contour se ferme et clignote.
  if (k > 0.72 && Math.floor(g.clock * 16) % 2) {
    s.strokeStyle = '#ffffff';
    s.lineWidth = 1;
    s.beginPath();
    s.arc(x, y, rad, 0, TAU);
    s.stroke();
  }
}

function centered(g: CanvasRenderingContext2D, spr: Sprite, x: number, y: number, rot = 0, scale = 1): void {
  if (!rot && scale === 1) {
    g.drawImage(spr.img, Math.round(x - spr.w / 2), Math.round(y - spr.h / 2));
    return;
  }
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (rot) g.rotate(rot);
  g.drawImage(spr.img, (-spr.w * scale) / 2, (-spr.h * scale) / 2, spr.w * scale, spr.h * scale);
  g.restore();
}

const sorted: { y: number; f: () => void }[] = [];
const decorBuf: Decor[] = [];

export function renderGame(g: Game): void {
  const r = g.r;
  if (r.resize()) g.ui.pixel(r.scale, r.dpr);
  const b = g.world.biome;
  const sh = g.shakeAmt;
  const camX = g.cam.x - r.vw / 2 + g.kick.x + (sh ? (Math.random() * 2 - 1) * sh : 0);
  const camY = g.cam.y - r.vh / 2 + g.kick.y + (sh ? (Math.random() * 2 - 1) * sh : 0);
  r.begin(camX, camY, b.ambient);
  const s = r.s;
  const gl = r.g;
  const x0 = r.ox;
  const y0 = r.oy;
  const x1 = x0 + r.vw + 1;
  const y1 = y0 + r.vh + 1;
  const p = g.player;
  const playing = g.state !== 'title';
  const A = g.assets;

  g.world.drawGround(s, x0, y0, x1, y1);
  // Les veines des bassins lumineux respirent, et éclairent leurs abords.
  const pool = g.world.poolStyle;
  const breath = 0.8 + 0.2 * Math.sin(g.clock * 2.1);
  gl.globalAlpha = breath;
  g.world.drawGlow(gl, x0, y0, x1, y1, (lx, ly) => r.light(lx, ly, 58, g.world.poolGlow, 0.42 * breath));
  gl.globalAlpha = 1;
  g.world.prewarm(x0, y0, x1, y1);
  // Eau et glace : des reflets s'allument, glissent un peu et s'éteignent.
  if (pool === 'water' || pool === 'ice') {
    s.fillStyle = pool === 'water' ? 'rgba(206,234,255,0.85)' : '#ffffff';
    for (let cy = Math.floor(y0 / 9); cy <= Math.floor(y1 / 9); cy++) {
      for (let cx = Math.floor(x0 / 15); cx <= Math.floor(x1 / 15); cx++) {
        const h = hash2(cx, cy, 77);
        const ph = (g.clock * (0.35 + h * 0.3) + h * 9) % 1;
        if (ph > 0.42) continue;
        const wx = cx * 15 + Math.floor(hash2(cx, cy, 78) * 12) + ph * 5;
        const wy = cy * 9 + Math.floor(hash2(cx, cy, 79) * 7);
        if (g.world.surface(wx + 1, wy) !== 2 || g.world.surface(wx + 1, wy - 4) !== 2) continue;
        const len = pool === 'water' ? Math.round(1 + 3 * Math.sin((ph / 0.42) * Math.PI)) : 1;
        s.globalAlpha = Math.sin((ph / 0.42) * Math.PI) * 0.8;
        s.fillRect(Math.round(wx), wy, len, 1);
      }
    }
    s.globalAlpha = 1;
  }
  decorBuf.length = 0;
  g.world.decorIn(x0, y0, x1, y1, decorBuf);

  // Ombres de nuages qui glissent sur le paysage (biomes à ciel ouvert).
  if (b.id !== 'caves' && b.id !== 'void') {
    cloudShade ??= silhouette(A.strip('fx', 'cloud').frames[0].img, '#080418');
    const l = r.l;
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 0.2;
    for (let i = 0; i < 5; i++) {
      const wx = ((i * 331 + g.clock * (7 + i)) % 900) - 150;
      const wy = ((i * 197) % 520) - 60;
      const sx = ((((wx - camX * 0.9) % 900) + 900) % 900) - 200;
      const sy = ((((wy - camY * 0.9) % 520) + 520) % 520) - 120;
      l.drawImage(cloudShade, sx / 2, sy / 2, 150 + i * 14, 62 + i * 6);
    }
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'lighter';
  }

  // Traces de pas dans la neige ou la cendre.
  for (const m of g.marks) {
    // Un creux sombre, souligné d'un liseré clair : l'empreinte a du relief.
    const x = Math.round(m.x) - 1;
    const y = Math.round(m.y);
    s.globalAlpha = Math.min(1, m.t / 2.5);
    s.fillStyle = b.edge;
    s.fillRect(x, y, 2, 2);
    s.fillStyle = b.ground[3];
    s.fillRect(x, y + 2, 2, 1);
  }
  s.globalAlpha = 1;

  // ── Au sol : ombres, flammes, portails, annonces d'attaque ──
  s.fillStyle = 'rgba(8,4,18,0.3)';
  for (const d of decorBuf) if (d.shadow) oval(s, d.x, d.y - 1, d.shadow, d.shadow * 0.36);

  for (const z of g.zones) drawFire(g, z.x, z.y, z.r, Math.min(1, z.t / 0.4));

  for (const h of g.hazards) {
    if (h.t < h.warn) {
      warnDisc(g, h.x, h.y, h.r, h.t / h.warn);
    } else drawFire(g, h.x, h.y, h.r, Math.min(1, (h.warn + h.linger - h.t) / 0.3));
  }

  // Ondes de choc : un anneau rouge vif couché sur le sol, avec sa brèche éventuelle.
  for (const w of g.shocks) {
    const fade = Math.min(1, (w.max - w.r) / 24);
    const a0 = w.gap > 0 ? w.gapA + w.gap / 2 : 0;
    const a1 = w.gap > 0 ? w.gapA - w.gap / 2 + TAU : TAU;
    for (const [ctx, col, lw, alpha] of [[gl, '#ff3b5c', w.w * 1.6, 0.9], [s, '#c81e3e', w.w, 0.85], [s, '#ffd0d8', 1.5, 1]] as const) {
      ctx.globalAlpha = alpha * fade;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(Math.round(w.x), Math.round(w.y), w.r, w.r * 0.8, 0, a0, a1);
      ctx.stroke();
    }
    s.globalAlpha = gl.globalAlpha = 1;
  }

  // Ondes couchées sur le sol : rides sur l'eau, souffle d'un impact.
  for (const ri of g.rings) {
    if (!ri.flat) continue;
    const k = ri.t / ri.dur;
    const rad = ri.r0 + (ri.r1 - ri.r0) * (1 - (1 - k) * (1 - k));
    s.globalAlpha = (1 - k) * 0.9;
    s.strokeStyle = ri.color;
    s.lineWidth = 1;
    s.beginPath();
    s.ellipse(Math.round(ri.x), Math.round(ri.y), rad, rad * 0.46, 0, 0, TAU);
    s.stroke();
    s.globalAlpha = 1;
  }

  // Portails : le sol s'ouvre en tourbillon, des filaments s'en élèvent.
  for (const q of g.portals) {
    const k = q.t / q.dur;
    const col = q.boss ? '#ff3b5c' : '#c06bff';
    const rx = q.r * (0.35 + 0.65 * Math.min(1, k * 2.2));
    const ry = rx * 0.5;
    const x = Math.round(q.x);
    const y = Math.round(q.y);
    s.fillStyle = 'rgba(12,4,24,0.6)';
    s.beginPath();
    s.ellipse(x, y, rx, ry, 0, 0, TAU);
    s.fill();
    // Deux anneaux en pointillés tournent en sens contraires.
    s.lineWidth = 1;
    for (const [scale, dir, n] of [[1, 1, 7], [0.62, -1, 5]] as const) {
      s.strokeStyle = scale === 1 ? col : '#ffffff';
      s.globalAlpha = scale === 1 ? 0.95 : 0.7;
      for (let i = 0; i < n; i++) {
        const a = dir * g.clock * 4.5 + (i / n) * TAU;
        s.beginPath();
        s.ellipse(x, y, rx * scale, ry * scale, 0, a, a + (TAU / n) * 0.55);
        s.stroke();
      }
    }
    for (let i = 0; i < 7; i++) {
      const ph = (g.clock * 1.5 + i / 7 + q.x * 0.13) % 1;
      const a = i * 2.4 + q.x;
      s.globalAlpha = 1 - ph;
      s.fillStyle = i & 1 ? '#ffffff' : col;
      s.fillRect(Math.round(x + Math.cos(a) * rx * 0.8), Math.round(y + Math.sin(a) * ry * 0.8 - ph * (8 + 16 * k)), 1, 2 + (i & 1));
    }
    s.globalAlpha = 1;
    r.glow(q.x, q.y - 6, q.r * 2.6, col, 0.25 + 0.6 * k);
    r.light(q.x, q.y - 4, q.r * 4, col, 0.5 * k);
  }

  for (const e of g.enemies) {
    const t = e.tele;
    if (!t || e.dead) continue;
    const a = Math.atan2(e.ay, e.ax);
    const hot = `rgba(255,196,204,${0.5 + 0.5 * t.p})`;
    if (t.kind === 'cone') {
      const half = t.half ?? 0.9;
      const cx = e.x;
      const cy = e.y - 5;
      for (const [rad, col] of [[t.r, `rgba(255,59,92,${0.1 + 0.16 * t.p})`], [t.r * t.p, `rgba(255,120,140,${0.22 + 0.34 * t.p})`]] as const) {
        s.fillStyle = col;
        s.beginPath();
        s.moveTo(cx, cy);
        s.arc(cx, cy, rad, a - half, a + half);
        s.closePath();
        s.fill();
      }
      // Les deux bords du cône, et son arc en pointillés qui défile.
      s.strokeStyle = hot;
      s.lineWidth = 1;
      s.beginPath();
      s.moveTo(cx + Math.cos(a - half) * t.r, cy + Math.sin(a - half) * t.r);
      s.lineTo(cx, cy);
      s.lineTo(cx + Math.cos(a + half) * t.r, cy + Math.sin(a + half) * t.r);
      s.stroke();
      dashArc(s, cx, cy, t.r, a - half, a + half, g.clock * 2.5, hot, 1);
    } else if (t.kind === 'circle') warnDisc(g, e.x, e.y, t.r, t.p);
    else if (t.kind === 'line') {
      s.strokeStyle = `rgba(255,59,92,${0.14 + 0.3 * t.p})`;
      s.lineWidth = Math.max(4, e.r * 1.6);
      s.beginPath();
      s.moveTo(e.x, e.y - 2);
      s.lineTo(e.x + e.ax * t.r, e.y - 2 + e.ay * t.r);
      s.stroke();
      s.strokeStyle = `rgba(255,200,205,${0.3 + 0.6 * t.p})`;
      s.lineWidth = 1;
      s.beginPath();
      s.moveTo(e.x, e.y - 2);
      s.lineTo(e.x + e.ax * t.r * t.p, e.y - 2 + e.ay * t.r * t.p);
      s.stroke();
      // Chevrons qui filent le long du couloir, dans le sens de la charge.
      const w = Math.max(2, e.r * 0.7);
      s.strokeStyle = hot;
      for (let i = 0; i < 4; i++) {
        const d = ((i / 4 + g.clock * 1.4) % 1) * t.r;
        const x = e.x + e.ax * d;
        const y = e.y - 2 + e.ay * d;
        s.beginPath();
        s.moveTo(x - e.ax * 3 - e.ay * w, y - e.ay * 3 + e.ax * w);
        s.lineTo(x, y);
        s.lineTo(x - e.ax * 3 + e.ay * w, y - e.ay * 3 - e.ax * w);
        s.stroke();
      }
    }
  }

  // Gardien en fureur : une lueur rouge bat sous lui.
  if (g.boss && g.fury && !g.boss.dead) {
    const beat = 0.5 + 0.5 * Math.sin(g.clock * 7);
    r.glow(g.boss.x, g.boss.y - 8, 26 + 6 * beat, '#ff3b5c', 0.3 + 0.25 * beat);
    r.light(g.boss.x, g.boss.y - 8, 90, '#ff5a6a', 0.5 + 0.2 * beat);
  }

  s.fillStyle = 'rgba(10,4,20,0.34)';
  for (const e of g.enemies) {
    if (e.dead || e.spawnT > 0 || e.hidden) continue;
    const k = Math.max(0.5, 1 - e.z / 40) * e.alpha;
    oval(s, e.x, e.y, e.r * 1.05 * k, e.r * 0.45 * k);
  }
  if (!p.dead) oval(s, p.x, p.y, 8, 3);
  for (const h of g.pickups) oval(s, h.x, h.y + 7, 3, 1.2);
  for (const l of g.lobs) {
    const k = l.t / l.dur;
    oval(s, l.x0 + (l.tx - l.x0) * k, l.y0 + 8 + (l.ty - l.y0 - 8) * k, 3, 1.4);
  }

  // Rémanences de la ruée
  for (const gh of g.ghosts) {
    const k = gh.t / 0.26;
    for (const ctx of [s, gl]) {
      ctx.save();
      ctx.globalAlpha = k * (ctx === s ? 0.34 : 0.2);
      ctx.translate(Math.round(gh.x), Math.round(gh.y));
      if (gh.flip) ctx.scale(-1, 1);
      ctx.drawImage(gh.img, -g.hero.ax, -g.hero.ay);
      ctx.restore();
    }
  }

  // Repère de visée
  if (playing && !p.dead && g.state === 'play' && !p.swing) {
    const ax = p.x + Math.cos(p.aim) * 22;
    const ay = p.y - 4 + Math.sin(p.aim) * 17;
    s.fillStyle = '#ff3b5c';
    s.fillRect(Math.round(ax), Math.round(ay), 2, 2);
    s.fillStyle = 'rgba(255,255,255,0.8)';
    s.fillRect(Math.round(ax + Math.cos(p.aim) * 2), Math.round(ay + Math.sin(p.aim) * 2), 1, 1);
  }

  // Coup chargé : un arc doré se referme aux pieds de Cayenne ; plein, il clignote en blanc.
  const chg = p.charge ?? 0;
  if (playing && !p.dead && chg > 0) {
    const full = chg >= 1;
    s.strokeStyle = full && Math.floor(g.clock * 16) % 2 ? '#ffffff' : p.melee.color[1];
    s.lineWidth = 1;
    s.beginPath();
    s.ellipse(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5, 13, 6.5, 0, -Math.PI / 2, -Math.PI / 2 + TAU * chg);
    s.stroke();
  }

  // ── Tri en profondeur : décors, ennemis, cœurs, Cayenne ──
  sorted.length = 0;
  for (const d of decorBuf) sorted.push({ y: d.y, f: () => drawDecor(g, d) });
  for (const e of g.enemies) if (!e.dead) sorted.push({ y: e.y, f: () => drawEnemy(g, e) });
  const heart = A.strip('props', 'heart').frames[0];
  for (const h of g.pickups) {
    sorted.push({
      y: h.y + 8,
      f: () => {
        if (h.t < 3 && Math.floor(g.clock * 10) % 2) return;
        drawSprite(s, heart, h.x, h.y + 4 + Math.sin(g.clock * 5 + h.x) * 1.5);
        r.glow(h.x, h.y, 9, '#ff5a7a', 0.7);
      },
    });
  }
  if (!p.dead) sorted.push({ y: p.y, f: () => drawPlayer(g) });
  sorted.sort((a, c) => a.y - c.y);
  for (const it of sorted) it.f();
  drawEmote(g);
  // Tableau sans Cayenne : une lumière de narrateur tient lieu de sa lanterne.
  if (g.cine?.focus && p.dead) r.light(g.cine.focus.x, g.cine.focus.y, 150, b.playerLight, 0.95);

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

  for (const l of g.lobs) {
    const k = l.t / l.dur;
    const x = l.x0 + (l.tx - l.x0) * k;
    const y = l.y0 + (l.ty - l.y0) * k - Math.sin(k * Math.PI) * 46;
    if (l.shot.spr) {
      const st = A.strip('fx', l.shot.spr);
      centered(s, st.frames[Math.floor(l.t * 10) % st.frames.length], x, y);
    } else {
      s.fillStyle = l.shot.color;
      s.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
    }
    r.glow(x, y, 8, l.shot.color, 0.6);
  }

  for (const q of g.bullets) {
    const x = Math.round(q.x);
    const y = Math.round(q.y);
    if (q.fam) {
      // Tout juste née à bout portant, la balle est encore un fantôme : elle ne blesse pas.
      if (!q.friendly && q.age < (q.arm ?? 0)) r.s.globalAlpha = 0.4;
      drawFam(g, q, x, y);
      r.s.globalAlpha = 1;
      continue;
    }
    if (q.kind === 'orb') {
      // Sillage : deux échos qui s'estompent derrière le projectile.
      s.fillStyle = q.shot.color;
      for (let i = 1; i <= 2; i++) {
        s.globalAlpha = 0.5 / i;
        s.fillRect(Math.round(q.x - q.vx * 0.035 * i) - 1, Math.round(q.y - q.vy * 0.035 * i) - 1, 3 - i, 3 - i);
      }
      s.globalAlpha = 1;
      if (q.shot.spr) {
        const st = A.strip('fx', q.shot.spr);
        const rot = q.shot.rot ? Math.atan2(q.vy, q.vx) : q.shot.spin ? q.age * 14 : 0;
        centered(s, st.frames[Math.floor(q.age * 10) % st.frames.length], q.x, q.y, rot);
      } else {
        s.fillStyle = OUTLINE;
        s.fillRect(x - 3, y - 4, 6, 8);
        s.fillRect(x - 4, y - 3, 8, 6);
        s.fillStyle = q.shot.color;
        s.fillRect(x - 2, y - 3, 4, 6);
        s.fillRect(x - 3, y - 2, 6, 4);
        s.fillStyle = '#ffffff';
        s.fillRect(x - 1, y - 1, 2, 2);
      }
      r.glow(q.x, q.y, 11, q.shot.color, 0.9);
      r.light(q.x, q.y, 24, q.shot.color, 0.45);
    } else if (q.kind === 'shot') {
      // Balle traçante : un trait bref, du blanc chaud à l'orange.
      const sp = Math.hypot(q.vx, q.vy) || 1;
      const dx = q.vx / sp;
      const dy = q.vy / sp;
      const cols = ['#fff6c8', '#ffe08a', '#ffc457', '#ff9a3a', '#ff7a2a', '#e8334a'];
      for (let i = 5; i >= 0; i--) {
        s.fillStyle = cols[i];
        s.fillRect(Math.round(q.x - dx * i * 1.6), Math.round(q.y - dy * i * 1.6), i < 2 ? 2 : 1, i < 2 ? 2 : 1);
      }
      r.glow(q.x, q.y, 7, '#ffb347', 0.9);
    } else if (q.kind === 'pellet') {
      // Plomb de tromblon : une grenaille brûlante, plus grosse qu'une balle, qui laisse une traîne courte.
      const sp = Math.hypot(q.vx, q.vy) || 1;
      const dx = q.vx / sp;
      const dy = q.vy / sp;
      s.fillStyle = '#ff9a3a';
      s.fillRect(Math.round(q.x - dx * 3), Math.round(q.y - dy * 3), 1, 1);
      s.fillStyle = '#ffe08a';
      s.fillRect(x - 1, y - 1, 2, 2);
      s.fillStyle = '#fff6c8';
      s.fillRect(x, y, 1, 1);
      r.glow(q.x, q.y, 6, '#ffb347', 0.8);
    } else if (q.kind === 'kunai') {
      // Kunaï : la lame file la pointe en avant, l'anneau derrière, avec un reflet qui la suit.
      const sp = Math.hypot(q.vx, q.vy) || 1;
      const dx = q.vx / sp;
      const dy = q.vy / sp;
      pxLine(s, q.x - dx * 6, q.y - dy * 6, q.x + dx * 1, q.y + dy * 1, OUTLINE);
      pxLine(s, q.x - dx * 2, q.y - dy * 2, q.x + dx * 1, q.y + dy * 1, '#e4e2ea');
      pxLine(s, q.x - dx * 5, q.y - dy * 5, q.x - dx * 3, q.y - dy * 3, '#763e48');
      s.fillStyle = '#787282';
      s.fillRect(Math.round(q.x - dx * 7), Math.round(q.y - dy * 7), 1, 1);
      s.globalAlpha = 0.35;
      pxLine(s, q.x - dx * 14, q.y - dy * 14, q.x - dx * 8, q.y - dy * 8, '#c8d0ff');
      s.globalAlpha = 1;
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
      s.fillStyle = q.shot.color;
      s.fillRect(x - 1, y - 1, 2, 2);
      r.glow(q.x, q.y, 8, q.shot.color, 0.9);
    } else {
      const sp = Math.hypot(q.vx, q.vy) || 1;
      pxLine(s, q.x, q.y, q.x - (q.vx / sp) * 5, q.y - (q.vy / sp) * 5, q.shot.color);
      s.fillStyle = '#ffffff';
      s.fillRect(x, y, 1, 1);
    }
  }

  for (const be of g.beams) {
    if (be.warn > 0) {
      // Annonce : un trait fin qui clignote là où le rayon va brûler.
      if (Math.floor(g.clock * 16) % 2 === 0) pxLine(s, be.x, be.y, be.x + Math.cos(be.a) * be.len, be.y + Math.sin(be.a) * be.len, 'rgba(255,90,122,0.75)');
      continue;
    }
    const k = be.t / be.dur;
    const ex = be.x + Math.cos(be.a) * be.len;
    const ey = be.y + Math.sin(be.a) * be.len;
    for (const [ctx, col, w] of [[gl, '#ff3b5c', be.w * 2.4 * (1 - k * 0.5)], [s, '#ff8a9a', be.w * (1 - k)], [s, '#ffffff', Math.max(1, be.w * 0.45 * (1 - k))]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(be.x, be.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    for (let i = 0; i <= 4; i++) r.light(be.x + (ex - be.x) * (i / 4), be.y + (ey - be.y) * (i / 4), 50, '#ff5a7a', 0.7 * (1 - k));
  }

  for (const sl of g.slashes) drawSlash(g, sl);

  for (const f of g.fxs) {
    const spr = f.strip.frames[Math.min(f.strip.frames.length - 1, Math.floor(f.t * f.fps))];
    centered(s, spr, f.x, f.y, 0, f.scale);
    if (f.glow) {
      centered(gl, spr, f.x, f.y, 0, f.scale);
      r.light(f.x, f.y, 36 * f.scale, f.tint ?? '#fff1d0', 0.5);
    }
    if (f.tint) r.glow(f.x, f.y, 14 * f.scale, f.tint, 0.6);
  }

  for (const q of g.parts) {
    const k = q.life / q.max;
    const x = Math.round(q.x);
    const y = Math.round(q.y);
    if (q.len) {
      // Étincelle : un trait couché sur sa vitesse, qui raccourcit en s'éteignant.
      const sp = Math.hypot(q.vx, q.vy);
      const len = Math.min(q.len, sp * 0.04) * (0.35 + 0.65 * k);
      if (len < 1.2 || sp < 1) {
        s.fillStyle = q.color;
        s.fillRect(x, y, 1, 1);
      } else {
        const ex = q.x - (q.vx / sp) * len;
        const ey = q.y - (q.vy / sp) * len;
        pxLine(s, q.x, q.y, ex, ey, q.color);
        if (q.glow) pxLine(gl, q.x, q.y, ex, ey, q.color);
      }
      if (q.glow) {
        gl.fillStyle = q.color;
        gl.fillRect(x - 1, y - 1, 3, 3);
      }
      continue;
    }
    const sz = q.life < q.max * 0.3 && !q.fade ? 1 : q.size;
    if (q.fade) s.globalAlpha = Math.min(1, k * 1.4);
    s.fillStyle = q.color;
    s.fillRect(x, y, sz, sz);
    if (q.fade) s.globalAlpha = 1;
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
    if (ri.flat) continue;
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

  if (r.hd) drawHd(g);
  g.vfx.look(r, b.id, b.fog, g.clock, r.quality, g.state === 'play' || g.state === 'cards' || g.state === 'event');
  r.compose();

  // ── Passe haute résolution ──
  const d = r.d;
  const W = r.W;
  const H = r.H;
  const sc = r.scale;

  // Rais de lumière obliques
  if (b.rays > 0) {
    const ray = A.strip('fx', 'raylight').frames[0].img;
    d.globalCompositeOperation = 'lighter';
    d.imageSmoothingEnabled = true;
    d.globalAlpha = b.rays * (0.1 + 0.035 * Math.sin(g.clock * 0.5));
    const ox = (((-g.cam.x * sc * 0.3) % (W * 0.5)) + W * 0.5) % (W * 0.5);
    d.drawImage(ray, ox - W * 0.5, -H * 0.05, W * 1.1, H * 0.95);
    d.drawImage(ray, ox + W * 0.45, -H * 0.1, W * 1.1, H * 0.95);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
  }

  const dot = softDot(b.mote);
  const kind = b.moteKind;
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i];
    let x = m.x * W - g.cam.x * sc * m.z * 0.7;
    let y = m.y * H - g.cam.y * sc * m.z * 0.7;
    let alpha = 1;
    let size = sc * (1.6 + m.z * 1.8);
    const t = g.clock;
    if (kind === 'firefly') {
      x += Math.sin(t * 0.5 * m.s + m.ph) * 9 * sc;
      y += Math.cos(t * 0.4 * m.s + m.ph * 2) * 7 * sc;
      alpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.5 * m.s + m.ph));
    } else if (kind === 'ember') {
      y -= t * sc * 16 * m.s;
      x += Math.sin(t * 1.3 + m.ph) * 5 * sc;
      alpha = 0.5 + 0.5 * Math.sin(t * 6 * m.s + m.ph);
      size *= 0.7;
    } else if (kind === 'petal' || kind === 'leaf') {
      x += t * sc * 12 * m.s;
      y += t * sc * 15 * m.s + Math.sin(t * 2 + m.ph) * 4 * sc;
    } else if (kind === 'snow') {
      x += Math.sin(t * 0.8 + m.ph) * 6 * sc + t * sc * 3;
      y += t * sc * 11 * m.s;
    } else if (kind === 'rain') {
      x -= t * sc * 40;
      y += t * sc * 230 * (0.8 + m.s * 0.3);
    } else {
      x += Math.sin(t * 0.3 + m.ph) * 8 * sc;
      y -= t * sc * 3 * m.s;
      alpha = 0.3 + 0.4 * Math.sin(t * m.s + m.ph);
      size *= 0.6;
    }
    x = ((x % (W + 40)) + W + 40) % (W + 40) - 20;
    y = ((y % (H + 40)) + H + 40) % (H + 40) - 20;
    if (kind === 'petal' || kind === 'leaf') {
      d.globalAlpha = 0.85;
      d.fillStyle = i % 3 === 0 ? b.mote : kind === 'petal' ? '#ffd9e8' : '#ffc457';
      const flip = Math.sin(t * 4 * m.s + m.ph) > 0;
      d.fillRect(Math.round(x), Math.round(y), sc * (flip ? 2 : 1), sc * (flip ? 1 : 2));
    } else if (kind === 'snow') {
      d.globalAlpha = 0.55 + 0.4 * m.z * 0.5;
      d.fillStyle = '#ffffff';
      const z = m.z > 1 ? 2 : 1;
      d.fillRect(Math.round(x), Math.round(y), sc * z, sc * z);
      // Les flocons les plus proches passent flous devant l'objectif.
      if (r.hd && m.z > 1.15) r.spriteScreen('glow', x, y, sc * 9 * m.z, sc * 9 * m.z, 0, '#e8f2ff', 0.18);
    } else if (kind === 'rain' && r.hd) {
      r.streak('trace', x - sc * 0.8, y + sc * 4.5, Math.atan2(9, -1.6), sc * 10, sc * 0.45, b.mote, 0.4, true);
    } else if (kind === 'rain') {
      d.globalAlpha = 0.34;
      d.strokeStyle = b.mote;
      d.lineWidth = Math.max(1, sc * 0.5);
      d.beginPath();
      d.moveTo(x, y);
      d.lineTo(x - sc * 1.6, y + sc * 9);
      d.stroke();
    } else if (r.hd) {
      // Lucioles, braises et poussières : de vraies petites lumières, prises dans le bloom.
      // Discrètes : une braise ou une luciole ne doit jamais passer pour un projectile.
      const al = Math.max(0, alpha) * (kind === 'ember' ? 0.55 : 1);
      r.spriteScreen('glow', x, y, size * 4, size * 4, 0, b.mote, al * 0.3);
      r.spriteScreen(kind === 'ember' ? 'glow' : 'flare', x, y, size * 1.8, size * 1.8, 0, '#ffffff', al * 0.45);
    } else {
      d.globalCompositeOperation = 'lighter';
      d.globalAlpha = Math.max(0, alpha) * 0.9;
      d.drawImage(dot, x - size, y - size, size * 2, size * 2);
      d.globalCompositeOperation = 'source-over';
    }
  }
  d.globalAlpha = 1;

  // Hors champ : une flèche au bord de l'écran pour chaque ennemi (plus nette s'il est proche,
  // dorée pour une élite, grande pour un gardien, et qui bat quand il annonce une attaque), et un
  // chevron pour chaque projectile qui fonce sur Cayenne depuis l'extérieur.
  if (g.state === 'play' && !p.dead) {
    const m = 22 * r.dpr;
    // Le zoom de la caméra agrandit le canevas au-delà de la fenêtre : seule sa partie centrale,
    // de la taille de la fenêtre, est visible. Les flèches se rangent sur ses bords à elle.
    const cw = Math.min(W, r.canvas.clientWidth * r.dpr);
    const ch = Math.min(H, r.canvas.clientHeight * r.dpr);
    const x0 = (W - cw) / 2;
    const y0 = (H - ch) / 2;
    const arrow = (ex: number, ey: number, k: number, fill: string, alpha: number, chevron = false): void => {
      const cx = Math.max(x0 + m, Math.min(x0 + cw - m, ex));
      // En haut, sous les plaques du HUD (portrait, vague) pour ne pas s'y cacher.
      const cy = Math.max(y0 + Math.max(m * 2.4, 135 * r.dpr), Math.min(y0 + ch - m, ey));
      const a = Math.atan2(ey - cy, ex - cx);
      d.save();
      d.globalAlpha = alpha;
      d.translate(cx, cy);
      d.rotate(a);
      d.fillStyle = '#1a0f24';
      d.beginPath();
      d.moveTo(sc * 4 * k, 0);
      d.lineTo(-sc * 3 * k, -sc * 3.4 * k);
      d.lineTo((chevron ? -sc * 1 : -sc * 3) * k, 0);
      d.lineTo(-sc * 3 * k, sc * 3.4 * k);
      d.fill();
      d.fillStyle = fill;
      d.beginPath();
      d.moveTo(sc * 2.6 * k, 0);
      d.lineTo(-sc * 2 * k, -sc * 2.2 * k);
      d.lineTo((chevron ? -sc * 0.6 : -sc * 2) * k, 0);
      d.lineTo(-sc * 2 * k, sc * 2.2 * k);
      d.fill();
      d.restore();
    };
    const out = (x: number, y: number): boolean => x < x0 || x > x0 + cw || y < y0 || y > y0 + ch;
    for (const e of g.enemies) {
      if (e.dead || e.hidden || e.spawnT > 0) continue;
      const ex = r.sx(e.x);
      const ey = r.sy(e.y - 8);
      if (!out(ex, ey)) continue;
      const far = Math.hypot(e.x - p.x, e.y - p.y);
      let k = e.boss ? 1.6 : e.elite ? 1.25 : 1;
      if (e.tele) k *= 1 + 0.22 * Math.abs(Math.sin(g.clock * 14));
      const alpha = e.boss || e.tele ? 1 : Math.max(0.35, Math.min(1, 1.7 - far / 240));
      arrow(ex, ey, k, e.boss ? '#ffc857' : e.elite ? '#ffb347' : '#ff3b5c', alpha);
    }
    let n = 0;
    for (const q of g.bullets) {
      if (q.friendly || q.life <= 0 || n >= 10) continue;
      const qx = r.sx(q.x);
      const qy = r.sy(q.y);
      if (!out(qx, qy)) continue;
      // Il vient vers elle, et passerait à moins de 30 px.
      const dx = p.x - q.x;
      const dy = p.y - 7 - q.y;
      const sp = Math.hypot(q.vx, q.vy);
      const dist = Math.hypot(dx, dy);
      if (sp < 1 || dist > 320) continue;
      const along = (dx * q.vx + dy * q.vy) / sp;
      if (along <= 0 || Math.abs(dx * q.vy - dy * q.vx) / sp > 30 || along / sp > 1.6) continue;
      n++;
      arrow(qx, qy, 0.6, q.shot.color, 0.9, true);
    }
    d.globalAlpha = 1;
  }

  // Variantes des élites (kanji et nom), puis chiffres de dégâts
  eliteLabels(g);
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

  // Rechargement : une barre au-dessus de Cayenne, sa zone dorée (parfaite) et le curseur.
  if (p.fullT > 0 && g.state === 'play' && !p.dead) {
    const k = 1 - p.fullT / p.fullDur;
    const w = Math.round(28 * sc);
    const h = Math.max(3, Math.round(2.4 * sc));
    const bx = Math.round(r.sx(p.x) - w / 2);
    const by = Math.round(r.sy(p.y - 36));
    d.globalAlpha = 1;
    d.fillStyle = '#1a0f24';
    d.fillRect(bx - sc, by - sc, w + 2 * sc, h + 2 * sc);
    d.fillStyle = '#3a2a50';
    d.fillRect(bx, by, w, h);
    d.fillStyle = '#7a6a9a';
    d.fillRect(bx, by, Math.round(w * k), h);
    d.fillStyle = p.perfectTried ? '#5a5070' : '#ffd23f';
    const [z0, z1] = g.perfectZone();
    d.fillRect(Math.round(bx + w * z0), by, Math.round(w * (z1 - z0)), h);
    d.fillStyle = '#ffffff';
    d.fillRect(Math.round(bx + w * k - sc / 2), by - sc, sc, h + 2 * sc);
  }

  r.finish(b.fog);
  // Transitions de cinématique, sur l'image entière.
  if (g.mosaic > 0.01) r.mosaic(g.mosaic);
  if (g.iris < 0.999) r.iris(g.irisAt.x, g.irisAt.y, g.iris);
}

/** Bulle d'émotion au-dessus de Cayenne : elle jaillit, tient, puis s'efface. */
function drawEmote(g: Game): void {
  const e = g.emote;
  if (!e || g.player.dead) return;
  const s = g.r.s;
  const age = e.max - e.t;
  const pop = age < 0.1 ? 3 - Math.round((age / 0.1) * 4) : age < 0.16 ? -1 : 0;
  const x = Math.round(g.player.x) + (g.player.face < 0 ? -15 : 5);
  const y = Math.round(g.player.y) - 49 + pop;
  s.fillStyle = '#1a0f24';
  s.fillRect(x + 1, y, 9, 11);
  s.fillRect(x, y + 1, 11, 9);
  s.fillRect(x + 3, y + 11, 3, 1);
  s.fillRect(x + 4, y + 12, 1, 1);
  s.fillStyle = '#f6ead8';
  s.fillRect(x + 1, y + 1, 9, 9);
  s.fillRect(x + 4, y + 10, 1, 1);
  if (e.kind === '!') {
    s.fillStyle = '#e8334a';
    s.fillRect(x + 5, y + 2, 1, 4);
    s.fillRect(x + 4, y + 2, 3, 2);
    s.fillRect(x + 5, y + 7, 1, 2);
    s.fillRect(x + 4, y + 7, 3, 1);
  } else if (e.kind === '?') {
    s.fillStyle = '#3a4a9a';
    s.fillRect(x + 3, y + 2, 5, 1);
    s.fillRect(x + 7, y + 3, 1, 2);
    s.fillRect(x + 5, y + 5, 2, 1);
    s.fillRect(x + 5, y + 6, 1, 1);
    s.fillRect(x + 5, y + 8, 1, 1);
  } else {
    // « … » : les trois points apparaissent l'un après l'autre
    s.fillStyle = '#3b2e3e';
    const n = Math.min(3, 1 + Math.floor(age / 0.22));
    for (let i = 0; i < n; i++) s.fillRect(x + 2 + i * 3, y + 5, 1, 2);
  }
}

/** Flammes au sol (sillage de Cayenne, zones ennemies persistantes). */
function drawFire(g: Game, x: number, y: number, rad: number, fade: number): void {
  const s = g.r.s;
  s.fillStyle = `rgba(20,6,10,${0.3 * fade})`;
  oval(s, x, y, rad, rad * 0.6);
  for (let i = 0; i < 5; i++) {
    s.fillStyle = ['#ff7a2a', '#ffc457', '#fff1b8', '#e8334a'][(Math.random() * 4) | 0];
    const fx = x + (Math.random() * 2 - 1) * rad * 0.8;
    const h = 1 + Math.random() * 5 * fade;
    s.fillRect(Math.round(fx), Math.round(y - h), 1, Math.ceil(h));
  }
  g.r.glow(x, y - 2, rad * 1.8, '#ff7a2a', 0.5 * fade);
  g.r.light(x, y, 34, '#ff9a4a', 0.45 * fade);
}

function drawDecor(g: Game, d: Decor): void {
  const r = g.r;
  const s = r.s;
  const p = g.player;
  // Un grand décor qui masque Cayenne devient translucide.
  const hides = !p.dead && d.spr.h > 22 && p.y < d.y && d.y - p.y < d.spr.h - 6 && Math.abs(p.x - d.x) < d.spr.w * 0.42;
  if (hides) s.globalAlpha = 0.42;
  if (d.kind === Kind.Grass) {
    // L'herbe haute se couche au passage.
    const near = Math.abs(p.x - d.x) < 8 && Math.abs(p.y - d.y) < 6;
    drawSprite(s, d.spr, d.x, d.y, d.flip, 1, near ? 0.7 : 1);
  } else {
    // Un feuillage frôlé par la lame frissonne un instant.
    const dx = d.shake ? Math.round(Math.sin(d.shake * 70) * 2 * Math.min(1, d.shake / 0.2)) : 0;
    drawSprite(s, d.spr, d.x + dx, d.y, d.flip);
  }
  s.globalAlpha = 1;
  if (d.kind === Kind.Fire) {
    const fire = g.assets.strip('fx', 'pt_fire');
    const f = fire.frames[Math.floor(g.clock * 12 + Math.abs(d.x)) % fire.frames.length];
    s.drawImage(f.img, Math.round(d.x - 9), Math.round(d.y - 22), 18, 18);
    r.glow(d.x, d.y - 12, 16, '#ff9a4a', 0.8);
  }
  if (d.light) {
    const fl = 0.86 + 0.14 * Math.sin(g.clock * 9 + d.x);
    r.light(d.x, d.y + d.light.dy, d.light.r, d.light.color, d.light.i * fl);
    r.glow(d.x, d.y + d.light.dy, d.light.r * 0.3, d.light.color, 0.55 * fl);
    if (r.hd) {
      r.sprite('glow', d.x, d.y + d.light.dy, d.light.r * 0.9, d.light.r * 0.9, 0, d.light.color, 0.22 * fl);
      r.sprite('flare', d.x, d.y + d.light.dy, d.light.r * 0.5, d.light.r * 0.5, 0, '#ffffff', 0.35 * fl * d.light.i);
    }
  }
  if (d.kind === Kind.Fire && r.hd) {
    const t = g.clock * 3 + d.x;
    r.sprite('glow', d.x, d.y - 12, 44, 44, 0, '#ff7a2a', 0.35 + 0.08 * Math.sin(t * 3));
    r.sprite(Math.sin(t) > 0 ? 'flameA' : 'flameB', d.x, d.y - 16, 12, 16, Math.sin(t * 1.7) * 0.15, '#ffb050', 0.55);
  }
}

function drawEnemy(g: Game, e: Enemy): void {
  const r = g.r;
  const s = r.s;
  const A = g.assets;
  let f: Sprite;
  if (e.boss) {
    const name = A.has('bosses', `${e.skin}/${e.strip}`) ? e.strip : 'Idle';
    if (e.hurtT > 0 && (name === 'Idle' || name === 'Walk') && A.has('bosses', `${e.skin}/Hit`)) {
      // Touché au repos ou en marche : son animation « touché » (une attaque, elle, va au bout).
      const hit = A.strip('bosses', `${e.skin}/Hit`, e.hue);
      const n = hit.frames.length;
      f = hit.frames[Math.max(0, Math.min(n - 1, n - 1 - Math.floor(e.hurtT * HIT_FPS)))];
    } else {
      const st = A.strip('bosses', `${e.skin}/${name}`, e.hue);
      const i = Math.floor(e.ft * e.fps);
      f = st.frames[e.loop || name !== e.strip ? i % st.frames.length : Math.min(st.frames.length - 1, i)];
    }
  } else {
    const w = A.walker(e.skin, e.hue);
    const moving = Math.abs(e.vx) + Math.abs(e.vy) > 6;
    if (e.pose > 0 && w.attack) f = w.attack[e.dir];
    else if (!moving && w.idle) f = w.idle[e.dir];
    else f = w.walk[e.dir][Math.floor(e.anim * (moving ? 8 : 3.5)) % 4];
  }
  if (e.spawnT > 0) {
    const k = 1 - e.spawnT / 0.75;
    if (k > 0.5) {
      const u = (k - 0.5) / 0.5;
      s.globalAlpha = u;
      drawSprite(s, f, e.x, e.y, false, e.scale, e.scale * u, true);
      s.globalAlpha = 1;
    }
    return;
  }
  if (e.hidden) {
    // Sous terre : seul un monticule trahit la créature.
    if (e.def.id === 'mole') {
      s.fillStyle = OUTLINE;
      oval(s, e.x, e.y - 1, 7, 3.5);
      s.fillStyle = '#7a5a3e';
      oval(s, e.x, e.y - 2, 6, 2.6);
      s.fillStyle = '#a8845e';
      s.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 4, 3, 1);
    }
    return;
  }
  const hover = e.def.fly ? 6 + Math.sin(e.anim * 4) * 1.5 : 0;
  const sx = e.scale * (1 + e.squash);
  const sy = e.scale * (1 - e.squash);
  const white = e.flash > 0 || (e.blink && Math.floor(g.clock * 20) % 2 === 0);
  const y = e.y - e.z - hover;
  const a0 = e.alpha < 1 ? Math.max(0, e.alpha) : 1;
  if (e.affix) eliteUnder(g, e, f, y, sx, sy, a0);
  s.globalAlpha = a0;
  drawSprite(s, f, e.x, y, false, sx, sy, false);
  // L'éclair de coup se pose sur le sprite au lieu de le remplacer : plusieurs ennemis touchés
  // ensemble ne s'allument pas en une seule tache blanche autour de Cayenne.
  if (white) {
    s.globalAlpha = a0 * (e.blink ? 0.85 : 0.65);
    drawSprite(s, f, e.x, y, false, sx, sy, true);
  }
  s.globalAlpha = 1;
  const top = y - (e.boss ? f.ay : f.h * sy);

  if (e.armor < 1) {
    s.strokeStyle = 'rgba(200,220,255,0.9)';
    s.lineWidth = 1;
    s.beginPath();
    s.arc(e.x, y - 7 * e.scale, 10 * e.scale, Math.PI * 1.1, Math.PI * 1.9);
    s.stroke();
  }
  if (e.elite) {
    r.glow(e.x, y - 8 * e.scale, 17 * e.scale, eliteHue(e), 0.4 + 0.1 * Math.sin(g.clock * 6));
    const cx = Math.round(e.x);
    const cy = Math.round(top - 7);
    s.fillStyle = OUTLINE;
    s.fillRect(cx - 3, cy - 1, 7, 5);
    s.fillStyle = '#ffc857';
    s.fillRect(cx - 2, cy + 2, 5, 1);
    s.fillRect(cx - 2, cy + 1, 1, 1);
    s.fillRect(cx, cy, 1, 2);
    s.fillRect(cx + 2, cy + 1, 1, 1);
    if (e.affix) eliteOver(g, e, y, top, a0);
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
    r.light(e.x, y - 8, 42 * e.scale * (e.boss ? 2 : 1), e.def.light, 0.7 * e.alpha);
    r.glow(e.x, y - 6 * e.scale, 12 * e.scale * (e.boss ? 2 : 1), e.def.light, 0.6 * e.alpha);
  }
  if (e.tele?.kind === 'charge') {
    const cy = y - (e.boss ? f.ay * 0.55 : 9 * e.scale);
    r.glow(e.x, cy, 5 + (e.tele.r + 3) * e.tele.p, e.def.shot.color, 0.95);
    r.light(e.x, cy, 34, e.def.shot.color, 0.6 * e.tele.p);
    s.fillStyle = '#ffffff';
    s.fillRect(Math.round(e.x) - 1, Math.round(cy) - 1, 2, 2);
  }
  if (e.burn > 0) r.glow(e.x, y - 6, 12, '#ff7a2a', 0.4);
  if (e.chill > 0) r.glow(e.x, y - 6, 10, '#8ad8ff', 0.3);
  if (e.boss) r.glow(e.x, y - f.ay * 0.4, f.h * 0.6, '#ff3b5c', 0.14 + 0.06 * Math.sin(g.clock * 3));
}

function drawPlayer(g: Game): void {
  const r = g.r;
  const s = r.s;
  const p = g.player;
  const rig = g.hero;
  rig.compose(p);
  const flash = p.hurtT >= 0.66;
  const blink = p.hurtT > 0 && !flash && Math.floor(g.clock * 18) % 2 === 0;
  // Touchée, Cayenne vire au rose pâle plutôt qu'au blanc pur : sous le seuil du flou lumineux,
  // elle ne s'allume pas en tache qui masquerait les projectiles autour d'elle.
  const img = flash ? rig.silhouette('#ffb8c4') : rig.canvas;
  s.save();
  if (blink) s.globalAlpha = 0.35;
  s.translate(Math.round(p.x), Math.round(p.y));
  if (p.face < 0) s.scale(-1, 1);
  s.drawImage(img, -rig.ax, -rig.ay);
  s.restore();

  if (p.shieldUp) {
    s.strokeStyle = 'rgba(220,168,255,0.85)';
    s.lineWidth = 1;
    s.beginPath();
    s.arc(p.x, p.y - 9, 13, 0, TAU);
    s.stroke();
    r.glow(p.x, p.y - 9, 22, '#9a4ae0', 0.3 + 0.1 * Math.sin(g.clock * 5));
  }
  r.light(p.x, p.y - 8, 104, g.world.biome.playerLight, 0.95);
  if (p.dashing) r.glow(p.x, p.y - 8, 18, '#4dffa0', 0.6);
  // Mille Piments : Cayenne flamboie, et la lumière qu'il porte vire au feu.
  if (p.ultT > 0) {
    const pulse = 0.75 + 0.25 * Math.sin(g.clock * 14);
    r.glow(p.x, p.y - 9, 24, '#ff7a2a', 0.85 * pulse);
    r.glow(p.x, p.y - 9, 12, '#ffe08a', 0.7);
    r.light(p.x, p.y - 8, 120, '#ff9a4a', 0.9 * pulse);
  } else if (p.ult >= 100 && g.state === 'play') r.glow(p.x, p.y - 9, 14, '#ffc857', 0.25 + 0.15 * Math.sin(g.clock * 6));
  // Éclair de bouche des akimbo
  if (g.muzzle.t > 0) {
    r.glow(g.muzzle.x, g.muzzle.y, 9, '#ffc857', 1);
    r.light(g.muzzle.x, g.muzzle.y, 46, '#ffb347', 0.75);
  }
  // Halo de la lame : rouge pendant un coup, teinté par les épices sinon.
  const tip = rig.tip(p);
  const aura = g.lvl('fantome') ? '#ff8a3c' : g.lvl('givre') ? '#8ad8ff' : g.lvl('sichuan') ? '#ffe14a' : null;
  if (p.swing) r.glow(tip.x, tip.y, 8, aura ?? '#ff5a6a', 0.8);
  else if ((p.charge ?? 0) > 0) {
    const c = p.charge ?? 0;
    r.glow(tip.x, tip.y, 6 + 10 * c, c >= 1 ? '#ffffff' : p.melee.color[1], 0.4 + 0.5 * c);
    r.light(tip.x, tip.y, 20 + 40 * c, p.melee.color[1], 0.6 * c);
    if (r.hd && c >= 1) r.sprite('starB', tip.x, tip.y, 16 + 4 * Math.sin(g.clock * 30), 16, g.clock * 4, '#ffffff', 0.8);
  }
  else if (aura && p.gunT <= 0) r.glow(tip.x, tip.y, 6, aura, 0.45 + 0.15 * Math.sin(g.clock * 6));
}

function drawSlash(g: Game, sl: Slash): void {
  const r = g.r;
  const p = g.player;
  const cx = sl.follow ? p.x : sl.x;
  const cy = sl.follow ? p.y - 7 : sl.y;
  const k = sl.t / sl.dur;
  // La lame balaie l'arc ; le coup porté, la traînée se résorbe de la queue vers la pointe.
  const head = Math.min(1, k * 1.9);
  const tail = k < 0.38 ? 0 : ((k - 0.38) / 0.62) * head * 0.96;
  const fade = k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
  const a0 = sl.a - sl.dir * sl.half;
  const span = sl.dir * 2 * sl.half;
  const R = sl.r;
  const N = 14;
  // Croissant effilé à la queue, épais au dernier tiers, pointu en tête.
  const crescent = (ctx: CanvasRenderingContext2D, thick: number, out: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const a = a0 + span * (tail + ((head - tail) * i) / N);
      ctx.lineTo(cx + Math.cos(a) * R * out, cy + Math.sin(a) * R * out);
    }
    for (let i = N; i >= 0; i--) {
      const v = i / N;
      const a = a0 + span * (tail + (head - tail) * v);
      const rr = R * out * (1 - thick * Math.sin(Math.PI * Math.pow(v, 1.7)));
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  const s = r.s;
  const gl = r.g;
  // Halo, corps coloré, cœur blanc : trois croissants emboîtés.
  s.globalAlpha = 0.34 * fade;
  s.fillStyle = sl.color;
  crescent(s, 0.66, 1.05);
  s.globalAlpha = fade;
  crescent(s, 0.46, 1);
  s.fillStyle = '#ffffff';
  crescent(s, 0.2, 0.975);
  s.globalAlpha = 1;
  gl.globalAlpha = fade;
  gl.fillStyle = sl.color;
  crescent(gl, 0.58, 1.03);
  gl.globalAlpha = 1;
  // Éclat à la pointe de la lame tant qu'elle avance.
  if (k < 0.55) {
    const a = a0 + span * head;
    r.glow(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96, 7, '#ffffff', 0.9);
  }
  r.light(cx + Math.cos(sl.a) * R * 0.6, cy + Math.sin(sl.a) * R * 0.6, R * 2.4, sl.color, 0.5 * fade);
}

/** Effets haute définition tenus image par image : projectiles, rayons, ondes, menaces, soins,
 * portails, aura des gardiens et de Cayenne ; puis les particules de `g.vfx`. */
function drawHd(g: Game): void {
  const r = g.r;
  const t = g.clock;
  // Projectiles : un halo discret et un cœur net ; jamais au point de noyer une salve dans le blanc.
  for (const q of g.bullets) {
    const sp = Math.hypot(q.vx, q.vy) || 1;
    const ang = Math.atan2(q.vy, q.vx) + Math.PI / 2;
    const col = q.shot.color;
    const k = q.friendly ? 1 : shotGlow(q);
    if (q.fam === 'bolt') {
      r.streak('trace', q.x - (q.vx / sp) * 4, q.y - (q.vy / sp) * 4, ang - Math.PI / 2, 10, 1.6, col, 0.7 * k);
      r.sprite('glow', q.x, q.y, 12, 12, 0, col, 0.22 * k);
    } else if (q.fam === 'mine') {
      const blink = Math.floor(t * (q.hold !== undefined && q.hold < 0.35 ? 22 : 8)) % 2 === 0;
      r.sprite('glow', q.x, q.y, 16, 16, 0, col, (blink ? 0.35 : 0.15) * k);
      r.sprite('starB', q.x, q.y, 12, 12, t * 3, col, (blink ? 0.5 : 0.15) * k);
    } else if (q.fam === 'big') {
      const pulse = 0.85 + 0.15 * Math.sin(t * 9 + q.x);
      r.sprite('glow', q.x, q.y, 26 * pulse, 26 * pulse, 0, col, 0.18 * k);
      r.sprite('halo', q.x, q.y, 18, 18, t * 2, col, 0.18 * k);
    } else if (q.fam) {
      r.sprite('glow', q.x, q.y, 14, 14, 0, col, 0.22 * k);
    } else if (q.kind === 'shot') {
      r.streak('trace', q.x - (q.vx / sp) * 5, q.y - (q.vy / sp) * 5, ang - Math.PI / 2, 12, 1.4, '#ffb347', 0.8);
      r.sprite('glow', q.x, q.y, 10, 10, 0, '#ff9a3a', 0.3);
      r.light(q.x, q.y, 26, '#ffb347', 0.35);
    } else if (q.kind === 'pellet') {
      r.streak('trace', q.x - (q.vx / sp) * 3, q.y - (q.vy / sp) * 3, ang - Math.PI / 2, 7, 1.6, '#ffc457', 0.75);
    } else if (q.kind === 'kunai') {
      r.streak('traceB', q.x - (q.vx / sp) * 9, q.y - (q.vy / sp) * 9, ang - Math.PI / 2, 12, 1.2, '#c8d8ff', 0.4);
    } else if (q.kind === 'ember') {
      r.sprite('flameA', q.x - (q.vx / sp) * 3, q.y - (q.vy / sp) * 3, 10, 18, ang + Math.PI, '#ffb050', 0.75);
      r.sprite('glow', q.x, q.y, 20, 20, 0, '#ff7a2a', 0.35);
    } else {
      r.sprite('glow', q.x, q.y, 12, 12, 0, col, 0.25);
    }
  }
  for (const be of g.beams) {
    const ex = be.x + Math.cos(be.a) * be.len;
    const ey = be.y + Math.sin(be.a) * be.len;
    const mx = (be.x + ex) / 2;
    const my = (be.y + ey) / 2;
    const rot = be.a + Math.PI / 2;
    if (be.warn > 0) {
      r.sprite('traceB', mx, my, be.w * 3, be.len / 0.44, rot, '#ff5a7a', 0.18 + 0.12 * Math.sin(t * 30));
      continue;
    }
    const k = 1 - be.t / be.dur;
    r.sprite('traceB', mx, my, be.w * 14 * k, be.len / 0.42, rot, '#ff3b5c', 0.5 * k);
    r.sprite('traceB', mx, my, be.w * 4 * k, be.len / 0.44, rot, '#ffe0e8', 0.55 * k);
    r.sprite('arc', mx, my, be.len * 1.05, be.w * 6, be.a, '#ff9ab0', 0.3 * k * (0.6 + 0.4 * Math.sin(t * 40)));
    r.sprite('starBig', be.x, be.y, 34 * k + 10, 34 * k + 10, t * 5, '#ffd0d8', 0.8 * k);
    r.sprite('flash', ex, ey, 26 * k + 8, 26 * k + 8, -t * 4, '#ff8a9a', 0.7 * k);
  }
  for (const w of g.shocks) {
    const fade = Math.min(1, (w.max - w.r) / 24);
    r.sprite('ringThick', w.x, w.y, w.r * 2.25, w.r * 1.8, 0, '#ff5a7a', 0.55 * fade);
    g.vfx.ripple(w.x, w.y, w.r * 1.05, 0.18 * fade);
  }
  for (const e of g.enemies) {
    if (e.dead) continue;
    if (e.tele && e.def.shot) {
      const cy = e.y - 8 * e.scale - e.z;
      r.sprite('flare', e.x, cy, 10 + 26 * e.tele.p, 10 + 26 * e.tele.p, t * 4, e.def.shot.color, 0.5 + 0.4 * e.tele.p);
    }
    if (e.boss && g.bossFury) {
      const beat = 0.5 + 0.5 * Math.sin(t * 7);
      r.sprite('halo', e.x, e.y - 12, 70 + 14 * beat, 70 + 14 * beat, t, '#ff3b5c', 0.12 + 0.1 * beat);
    }
  }
  for (const h of g.pickups) r.sprite('glow', h.x, h.y + 2, 26, 26, 0, '#ff5a7a', 0.4 + 0.15 * Math.sin(t * 5 + h.x));
  for (const po of g.portals) {
    const k = Math.min(1, po.t / Math.max(0.01, po.dur));
    const col = po.boss ? '#ff3b5c' : '#b06bff';
    r.sprite('twirlA', po.x, po.y - 2, po.r * 3.2, po.r * 1.6, t * 6, col, 0.6 * (1 - k * 0.5));
    r.sprite('glow', po.x, po.y - 4, po.r * 4, po.r * 4, 0, col, 0.35);
  }
  const p = g.player;
  if (!p.dead && g.state !== 'title') {
    if (p.ultT > 0) {
      const pulse = 0.8 + 0.2 * Math.sin(t * 14);
      r.sprite('magicA', p.x, p.y, 60, 32, t * 1.8, '#ff9a4a', 0.32 * pulse);
      r.sprite('ringSoft', p.x, p.y, 44 * pulse, 22 * pulse, 0, '#ff7a2a', 0.35);
    } else if (p.ult >= 100 && g.state === 'play') {
      r.sprite('halo', p.x, p.y - 9, 30, 30, t * 2, '#ffc857', 0.25 + 0.15 * Math.sin(t * 6));
    }
    if (p.surgeT > 0) r.sprite('halo', p.x, p.y - 9, 30, 30, t * 3, '#ffd23f', 0.3 * Math.min(1, p.surgeT));
    if (p.adr >= 3) r.sprite('ringSoft', p.x, p.y, 26 + p.adr * 3, 12 + p.adr * 1.5, 0, '#7dffd8', 0.12 * p.adr * (0.7 + 0.3 * Math.sin(t * 5)));
    if (g.muzzle.t > 0) r.sprite('glow', g.muzzle.x, g.muzzle.y, 40, 40, 0, '#ffb347', 0.5);
  }
  g.vfx.draw(r);
  // Les projectiles ennemis passent par-dessus tous les effets, sur un liseré sombre : quoi qu'il
  // explose autour, une menace reste lisible.
  for (const q of g.bullets) {
    if (q.friendly) continue;
    const big = q.fam === 'big';
    const k = big ? 1.7 : 1;
    const ghost = q.age < (q.arm ?? 0) ? 0.35 : 1;
    const lit = shotGlow(q);
    r.sprite('glow', q.x, q.y, 11 * k, 11 * k, 0, '#140a1e', 0.55 * ghost, 0);
    r.sprite('glow', q.x, q.y, 6.5 * k, 6.5 * k, 0, q.shot.color, 0.9 * lit);
    r.sprite('glow', q.x, q.y, 2.6 * k, 2.6 * k, 0, '#ffffff', 0.85 * lit);
  }
}
