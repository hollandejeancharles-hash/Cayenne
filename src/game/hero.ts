// Cayenne articulé. Plutôt qu'une poignée d'images figées, le héros est assemblé à chaque
// image à partir de pièces (jambes, buste, bras, tête, mèches, épée) pilotées par des poses :
// course en six temps, épée toujours en main, coups qui suivent réellement la visée,
// ruée, incantation, coup reçu, chute. Vue de face et vue de dos.

import { ctxOf, fromMap, makeCanvas, OUTLINE } from '../core/pixel';
import { angDiff, TAU } from '../core/rng';
import { HERO_PAL } from './art';

// ── Pièces dessinées en texte (16 colonnes, personnage tourné vers la droite) ──

const HEAD_FRONT = [
  '.....oooooo.....',
  '...ooGLLLGGoo...',
  '..oGGLLGGGGGGo..',
  '.oGGLGGGGGGGGGo.',
  '.oGGGGGGGGGGGGo.',
  '.oGgGGGgGGGgGGo.',
  '.oGggGsGGssGsGo.',
  '.oGggseesseesGo.',
  '.oGggsrrssrrsGo.',
  '.oGggsssssssSgo.',
  '.oGGgosssSssoGo.',
];
/** Lignes 7 et 8 de la tête quand Cayenne cligne des yeux. */
const BLINK = ['.oGggssssssssGo.', '.oGggseesseesGo.'];
/** Lignes 7 et 8 : regard déterminé pendant un coup (sourcils froncés). */
const FIERCE = ['.oGggsoessoesGo.', '.oGggsrrssrrsGo.'];

const HEAD_BACK = [
  '.....oooooo.....',
  '...ooGGLLGGoo...',
  '..oGGGLLLGGGGo..',
  '.oGGGLLGGGGGGGo.',
  '.oGGGLGGGGGGGGo.',
  '.oGGGGGGGGGGGGo.',
  '.oGGGGGGgGGGGgo.',
  '.oGgGGGgGGGGggo.',
  '.oGgGGggGGGgGgo.',
  '.oGggGgGGgGgggo.',
  '.oGggggGgggGggo.',
];

const TIPS_FRONT = ['.oGgGg......Ggo.', '..ogGo......ogo.'];
const TIPS_BACK = ['.oGgGgggGggGggo.', '..ogogGgogGgoo..'];

const TORSO_FRONT = [
  '......oRRRRo....',
  '.....oCRRRRdo...',
  '....oCCCyCCCo...',
  '....oDCCyCCco...',
  '....oCCCyCCco...',
  '....oCCCyCcco...',
];
const TORSO_BACK = [
  '......oRRRRo....',
  '.....oCRRRdCo...',
  '....oCCCCCCCo...',
  '....oDCCcCCco...',
  '....oCCCcCCco...',
  '....oCCCcCcco...',
];
const HEM_SPLIT = ['....oCCcoCCco...'];
const HEM_JOINED = ['....oCCCCCCco...'];

// ── Poses ──

/** Balayage d'épée en cours (angles en repère monde). */
export interface Swing {
  /** Angle de visée au centre du balayage. */
  a: number;
  half: number;
  dir: number;
  t: number;
  dur: number;
  kind: 'slash' | 'heavy' | 'thrust';
}

export interface HeroState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  back: boolean;
  aim: number;
  moving: boolean;
  dashing: boolean;
  dashX: number;
  dashY: number;
  anim: number;
  swing: Swing | null;
  /** > 0 : incantation de la salve. */
  castT: number;
  hurtT: number;
  /** > 0 : épée levée après une vague vaincue. */
  cheerT: number;
  /** 0 → 1 : chute de Cayenne. */
  fall: number;
}

const SIZE = 56;
const CX = 28;
const CY = 42;
const SWORD_STEPS = 32;
const BLADE = 13;

interface LegPose {
  dx: number;
  lift: number;
}
/** Course en six temps : appui, amorti, passage, puis l'autre jambe. [jambe arrière, jambe avant, hauteur du corps] */
const RUN: [LegPose, LegPose, number][] = [
  [{ dx: -2, lift: 0 }, { dx: 2, lift: 0 }, 0],
  [{ dx: -1, lift: 1 }, { dx: 1, lift: 0 }, 1],
  [{ dx: 1, lift: 1 }, { dx: 0, lift: 0 }, -1],
  [{ dx: 2, lift: 0 }, { dx: -2, lift: 0 }, 0],
  [{ dx: 1, lift: 0 }, { dx: -1, lift: 1 }, 1],
  [{ dx: 0, lift: 0 }, { dx: 1, lift: 1 }, -1],
];

function swordSprite(angle: number, bare = false): HTMLCanvasElement {
  const raw = makeCanvas(40, 40);
  const g = ctxOf(raw);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const put = (t: number, side: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(Math.round(19 + c * t - s * side), Math.round(19 + s * t + c * side), 1, 1);
  };
  // Pommeau, poignée rouge, garde dorée, lame d'acier à la pointe blanche.
  put(-3, 0, '#ffc857');
  for (let t = -2.5; t <= 0; t += 0.5) put(t, 0, '#a51d3d');
  for (const side of [-1.4, -0.7, 0, 0.7, 1.4]) put(1, side, '#ffc857');
  for (let t = 2; t <= BLADE + 2; t += 0.5) put(t, 0, t > BLADE ? '#ffffff' : t > 7 ? '#eef3ff' : '#c4d0ea');
  if (bare) return raw;
  // Contour sombre
  const out = makeCanvas(40, 40);
  const o = ctxOf(out);
  o.drawImage(raw, -1, 0);
  o.drawImage(raw, 1, 0);
  o.drawImage(raw, 0, -1);
  o.drawImage(raw, 0, 1);
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = OUTLINE;
  o.fillRect(0, 0, 40, 40);
  o.globalCompositeOperation = 'source-over';
  o.drawImage(raw, 0, 0);
  return out;
}

export class HeroRig {
  /** Image assemblée du héros, tournée vers la droite (le miroir se fait à l'affichage). */
  canvas = makeCanvas(SIZE, SIZE);
  private g = ctxOf(this.canvas);
  private white = makeCanvas(SIZE, SIZE);
  private parts: Record<string, HTMLCanvasElement>;
  private swords: HTMLCanvasElement[] = [];
  private blades: HTMLCanvasElement[] = [];
  /** Angle courant de l'épée (repère local, héros tourné vers la droite). */
  private sword = 0.5;
  private handX = 5;
  private handY = -4;
  private tipsLag = 0;
  private lean = 0;
  private blinkT = 2;
  /** Angles récents de la lame, pour sa traînée. */
  private trail: number[] = [];
  /** Ancre du héros (pieds) dans `canvas`. */
  readonly ax = CX;
  readonly ay = CY;

  constructor() {
    const mk = (rows: string[], name: string) => fromMap(rows, HERO_PAL, name);
    const head = (rows: string[], eyes?: string[]) => mk(eyes ? [...rows.slice(0, 7), ...eyes, ...rows.slice(9)] : rows, 'head');
    this.parts = {
      headFront: head(HEAD_FRONT),
      headBlink: head(HEAD_FRONT, BLINK),
      headFierce: head(HEAD_FRONT, FIERCE),
      headBack: head(HEAD_BACK),
      tipsFront: mk(TIPS_FRONT, 'tips'),
      tipsBack: mk(TIPS_BACK, 'tips'),
      torsoFront: mk(TORSO_FRONT, 'torso'),
      torsoBack: mk(TORSO_BACK, 'torso'),
      hemSplit: mk(HEM_SPLIT, 'hem'),
      hemJoined: mk(HEM_JOINED, 'hem'),
    };
    for (let i = 0; i < SWORD_STEPS; i++) {
      this.swords.push(swordSprite((i / SWORD_STEPS) * TAU));
      this.blades.push(swordSprite((i / SWORD_STEPS) * TAU, true));
    }
  }

  /** Angle de visée ramené dans le repère local (héros tourné vers la droite). */
  private local(a: number, face: number): number {
    return face >= 0 ? a : Math.PI - a;
  }

  /** Progression du balayage : élan bref, coupe rapide, tenue en fin de geste. */
  private swingAngle(sw: Swing, face: number): number {
    const k = Math.min(1, sw.t / sw.dur);
    const a = this.local(sw.a, face);
    const dir = face >= 0 ? sw.dir : -sw.dir;
    if (sw.kind === 'thrust') return a;
    const sweep = k < 0.12 ? -0.15 * (1 - k / 0.12) : k < 0.55 ? 1 - Math.pow(1 - (k - 0.12) / 0.43, 2.2) : 1 + 0.06 * Math.sin((k - 0.55) * 7);
    return a - dir * sw.half + dir * 2 * sw.half * sweep;
  }

  /** Fait avancer les poses (ressorts) ; à appeler une fois par image, avant `compose`. */
  update(dt: number, h: HeroState): void {
    let target = 0.5 + Math.sin(h.anim * 2.2) * 0.07;
    let hx = 5;
    let hy = -4;
    let snap = false;
    if (h.fall > 0) {
      target = 1.45;
      hx = 6;
      hy = -2;
    } else if (h.swing) {
      target = this.swingAngle(h.swing, h.face);
      const reach = h.swing.kind === 'thrust' ? 6 : 4.5;
      hx = 3 + Math.cos(target) * reach;
      hy = -7 + Math.sin(target) * reach;
      snap = true;
    } else if (h.castT > 0) {
      target = this.local(h.aim, h.face);
      hx = 3 + Math.cos(target) * 5;
      hy = -8 + Math.sin(target) * 4;
      snap = true;
    } else if (h.cheerT > 0 && !h.moving) {
      target = -1.2 + Math.sin(h.anim * 9) * 0.05;
      hx = 6;
      hy = -10;
    } else if (h.dashing) {
      target = 3.0;
      hx = -1;
      hy = -5;
    } else if (h.hurtT > 0.6) {
      target = 1.3;
      hx = 6;
      hy = -3;
    } else if (h.moving) {
      const ph = Math.sin(h.anim * 10.5 * (TAU / 6));
      target = 2.72 + ph * 0.08;
      hx = 1 + ph * 1.2;
      hy = -4;
    }
    const k = snap ? 1 : 1 - Math.exp(-20 * dt);
    this.sword += angDiff(this.sword, target) * k;
    this.handX += (hx - this.handX) * k;
    this.handY += (hy - this.handY) * k;

    // Les mèches et le buste suivent le mouvement avec un temps de retard.
    const vx = h.face >= 0 ? h.vx : -h.vx;
    const want = h.dashing ? -2 : Math.max(-1, Math.min(1, -vx / 60));
    this.tipsLag += (want - this.tipsLag) * (1 - Math.exp(-12 * dt));
    const leanTo = h.swing ? Math.cos(this.local(h.swing.a, h.face)) * (h.swing.kind === 'heavy' ? 2 : 1) : h.dashing ? 2 : h.hurtT > 0.6 ? -1 : 0;
    this.lean += (leanTo - this.lean) * (1 - Math.exp(-24 * dt));

    this.blinkT -= dt;
    if (this.blinkT < -0.12) this.blinkT = 1.8 + Math.random() * 2.6;

    if (h.swing) {
      this.trail.unshift(this.sword);
      if (this.trail.length > 4) this.trail.pop();
    } else if (this.trail.length) this.trail.pop();
  }

  private drawSword(g: CanvasRenderingContext2D, angle: number, x: number, y: number, bare = false): void {
    const i = ((Math.round((angle / TAU) * SWORD_STEPS) % SWORD_STEPS) + SWORD_STEPS) % SWORD_STEPS;
    g.drawImage((bare ? this.blades : this.swords)[i], Math.round(x) - 19, Math.round(y) - 19);
  }

  private arm(sx: number, sy: number, hx: number, hy: number, sleeve: string): void {
    const g = this.g;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(hx - sx), Math.abs(hy - sy))));
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) pts.push([Math.round(CX + sx + ((hx - sx) * i) / n), Math.round(CY + sy + ((hy - sy) * i) / n)]);
    g.fillStyle = OUTLINE;
    for (const [x, y] of pts) g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = sleeve;
    for (const [x, y] of pts) g.fillRect(x, y, 1, 1);
    const [ex, ey] = pts[pts.length - 1];
    g.fillStyle = HERO_PAL.s;
    g.fillRect(ex, ey, 1, 1);
  }

  private leg(cx: number, p: LegPose, far: boolean, sink: number): void {
    const g = this.g;
    const x = CX + cx + p.dx;
    const y = CY - p.lift + sink;
    g.fillStyle = OUTLINE;
    g.fillRect(x - 2, y - 2, 4, 3);
    g.fillStyle = far ? '#231c40' : HERO_PAL.p;
    g.fillRect(x - 1, y - 2, 2, 1);
    g.fillStyle = far ? '#1c1630' : '#2a2140';
    g.fillRect(x - 1, y - 1, 2, 1);
  }

  /** Assemble l'image du héros pour l'état donné. */
  compose(h: HeroState): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SIZE, SIZE);
    const P = this.parts;
    const running = h.moving || h.dashing;
    const frame = Math.floor(h.anim * 10.5) % 6;
    let back: LegPose = { dx: 0, lift: 0 };
    let front: LegPose = { dx: 0, lift: 0 };
    let bob = Math.floor(h.anim * 1.7) % 2;
    if (h.dashing) {
      back = { dx: -3, lift: 1 };
      front = { dx: 3, lift: 0 };
      bob = 1;
    } else if (running) [back, front, bob] = RUN[frame];
    else if (h.swing) {
      const lunge = h.swing.kind === 'slash' ? 1 : 2;
      back = { dx: -lunge, lift: 0 };
      front = { dx: lunge, lift: 0 };
      bob = h.swing.kind === 'heavy' ? 1 : 0;
    }
    // Chute : le corps s'affaisse, la tête tombe.
    const sink = Math.round(h.fall * 5);
    const body = bob + sink;
    const lean = Math.round(this.lean);
    const headDy = body + (h.fall > 0.5 ? 1 : 0);
    const behind = Math.sin(this.sword) < -0.25 || ((h.moving || h.dashing) && !h.swing && h.castT <= 0);
    const hx = CX + this.handX + (h.swing || h.castT > 0 ? lean * 0.5 : 0);
    const hy = CY + this.handY + body;

    // Traînée de la lame pendant un coup
    if (h.swing && this.trail.length > 1) {
      for (let i = this.trail.length - 1; i >= 1; i--) {
        g.globalAlpha = 0.5 - i * 0.11;
        this.drawSword(g, this.trail[i], hx, hy, true);
      }
      g.globalAlpha = 1;
    }
    if (behind) this.drawSword(g, this.sword, hx, hy);

    // Pan du manteau qui vole derrière en course
    if (running) {
      const len = h.dashing ? 5 : 2 + (frame % 2);
      g.fillStyle = OUTLINE;
      g.fillRect(CX - 5 - len, CY - 6 + body, len + 2, 4);
      g.fillStyle = HERO_PAL.c;
      g.fillRect(CX - 4 - len, CY - 5 + body, len + 1, 2);
    }

    // Bras arrière : balancier en course, en garde pendant un coup
    const ph = Math.sin(h.anim * 10.5 * (TAU / 6));
    const bx = h.swing ? -6 : h.castT > 0 ? -5 : running ? -5 - ph * 1.5 : -5;
    const by = h.swing ? -6 : running ? -4 : -4;
    this.arm(-4, -7 + body, bx, by + body, HERO_PAL.c);

    if (!h.back) {
      this.leg(-2, back, true, 0);
      this.leg(2, front, false, 0);
    } else {
      this.leg(2, front, true, 0);
      this.leg(-2, back, false, 0);
    }
    const apart = Math.abs(back.dx - front.dx) > 1 || !running;
    g.drawImage(apart ? P.hemSplit : P.hemJoined, CX - 8, CY - 3 + Math.min(body, 1));
    g.drawImage(h.back ? P.torsoBack : P.torsoFront, CX - 8 + (lean > 1 ? 1 : 0), CY - 9 + body);

    const tips = Math.round(this.tipsLag);
    const hxo = lean > 0 ? 1 : lean < 0 ? -1 : 0;
    g.drawImage(h.back ? P.tipsBack : P.tipsFront, CX - 8 + hxo + tips, CY - 9 + headDy);
    const blink = this.blinkT < 0 || h.hurtT > 0.6 || h.fall > 0.4;
    const head = h.back ? P.headBack : blink ? P.headBlink : h.swing || h.castT > 0 ? P.headFierce : P.headFront;
    g.drawImage(head, CX - 8 + hxo, CY - 20 + headDy);

    // Bras d'épée, puis l'épée si elle passe devant
    this.arm(4 + (lean > 1 ? 1 : 0), -7 + body, hx - CX, hy - CY, HERO_PAL.D);
    if (!behind) this.drawSword(g, this.sword, hx, hy);
  }

  /** Silhouette unie de l'image courante (flash d'impact, rémanences de ruée). */
  silhouette(color: string, into?: HTMLCanvasElement): HTMLCanvasElement {
    const c = into ?? this.white;
    const g = ctxOf(c);
    g.globalCompositeOperation = 'copy';
    g.drawImage(this.canvas, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, SIZE, SIZE);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  /** Pointe de l'épée en coordonnées monde (pour les étincelles et la salve). */
  tip(h: HeroState): { x: number; y: number } {
    const lx = this.handX + Math.cos(this.sword) * (BLADE + 2);
    const ly = this.handY + Math.sin(this.sword) * (BLADE + 2);
    return { x: h.x + (h.face >= 0 ? lx : -lx), y: h.y + ly };
  }

  static readonly SIZE = SIZE;
}
