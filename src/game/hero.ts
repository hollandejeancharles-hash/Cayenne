// Cayenne, personnage à huit directions. Cinq vues dessinées (face, trois-quarts face, profil,
// trois-quarts dos, dos) — les trois autres directions sont leurs miroirs — et dix animations
// image par image : repos, course, deux coups, coup lourd, estocade, ruée, incantation,
// coup reçu, victoire, chute. Chaque image est une pose du squelette (bassin, buste, tête,
// jambes, bras) ; l'épée, tracée sur 32 angles, suit la visée par-dessus.

import { ctxOf, fromMap, makeCanvas, OUTLINE } from '../core/pixel';
import { angDiff, TAU } from '../core/rng';
import { HERO_PAL } from './art';

export type View = 'front' | 'front34' | 'side' | 'back34' | 'back';
type Face = 'normal' | 'blink' | 'fierce';
export type Anim = 'idle' | 'run' | 'slash' | 'heavy' | 'thrust' | 'dash' | 'akimbo' | 'gunrun' | 'hurt' | 'cheer' | 'fall';

// ── Têtes (16 × 11), mèches (16 × 2) et bustes (16 × 7), personnage tourné vers la droite ──

const HEADS: Record<View, string[]> = {
  // Chevelure en bataille : un épi au sommet, une mèche qui tombe entre les yeux.
  front: [
    '......oGGo......',
    '...oooGLLGooo...',
    '..oGGGLLLGGGGo..',
    '.oGGLLGGGGGGGGo.',
    '.oGGGGGgGGGGGGo.',
    '.oGGgGGGgGGgGGo.',
    '.oGgGsGGgGsGgGo.',
    '.oGgseeGseesgGo.',
    '.oGgsrrssrrsgGo.',
    '.oGgssssssssgGo.',
    '.oGGossSSssoGGo.',
  ],
  front34: [
    '.......oGGo.....',
    '...ooooGLLGoo...',
    '..oGGLLLGGGGGo..',
    '.oGGLLGGGGGGGGo.',
    '.oGGGGGGgGGGGGo.',
    '.oGgGGGgGgGgGGo.',
    '.oGggGsGGgsGsGo.',
    '.oGggseeGseesGo.',
    '.oGggsrrssrrsGo.',
    '.oGggsssssssSgo.',
    '.oGGgosssSssoGo.',
  ],
  side: [
    '.......oGGo.....',
    '...ooGLLLGGoo...',
    '..oGGLLLGGGGGo..',
    '.oGGLLGGGGGGGGo.',
    '.oGGGGGgGGGGGGo.',
    '.oGgGGGGgGGGGgo.',
    '.oGggGGGGGssGso.',
    '.oGgggGGGseesso.',
    '.oGgggGGGsrrsso.',
    '.oGgggGGgsssso..',
    '.oGGggGgosssso..',
  ],
  back34: [
    '......oGGo......',
    '...oooGLLGooo...',
    '..oGGGLLLGGGGo..',
    '.oGGLLLGGGGGGGo.',
    '.oGGGLGGgGGGGGo.',
    '.oGGGGGgGGGgGGo.',
    '.oGGgGGGgGGGGso.',
    '.oGgGGGgGGgGgso.',
    '.oGgGGggGGGgGso.',
    '.oGggGgGGgGggo..',
    '.oGggggGgggGgo..',
  ],
  back: [
    '......oGGo......',
    '...oooGLLGooo...',
    '..oGGGLLLGGGGo..',
    '.oGGLLLGGGGGGGo.',
    '.oGGGLGGgGGGGGo.',
    '.oGGGGGgGGGgGGo.',
    '.oGGgGGGgGGGGgo.',
    '.oGgGGGgGGgGggo.',
    '.oGgGGggGGGgGgo.',
    '.oGggGgGGgGgggo.',
    '.oGggggGgggGggo.',
  ],
};

/** Lignes 7 et 8 de la tête : yeux clos, puis sourcils froncés pendant un coup. */
const EYES: Partial<Record<View, Record<'blink' | 'fierce', [string, string]>>> = {
  front: { blink: ['.oGgsssGssssgGo.', '.oGgseesseesgGo.'], fierce: ['.oGgsoeGseosgGo.', '.oGgsrrssrrsgGo.'] },
  front34: { blink: ['.oGggsssGssssGo.', '.oGggseesseesGo.'], fierce: ['.oGggsoeGsoesGo.', '.oGggsrrssrrsGo.'] },
  side: { blink: ['.oGgggGGGssssso.', '.oGgggGGGseesso.'], fierce: ['.oGgggGGGsoesso.', '.oGgggGGGsrrsso.'] },
};

const TIPS: Record<View, string[]> = {
  front: ['.oGgGo....oGgGo.', '..ogo......ogo..'],
  front34: ['.oGgGg......Ggo.', '..ogGo......ogo.'],
  side: ['.oGgggGo........', '..oggGo.........'],
  back34: ['.oGgGgggGggGgo..', '..ogogGgogGoo...'],
  back: ['.oGgGgggGggGggo.', '..ogogGgogGgoo..'],
};

// Manteau nuit à col doré ; une sangle de cuir barre le buste, un oiseau d'or épinglé dessus.
const TORSO_FRONT = ['.....oRRRRRo....', '....oyRRRRRyo...', '....oCtCCCCCo...', '....oDCyCCCco...', '....oCCCtCCco...', '....oCCCCtcco...', '....oCCcoCtco...'];
const TORSO_BACK = ['......oRRRRo....', '.....oyRRRdyo...', '....oCCCCtCCo...', '....oDCCtCCco...', '....oCCtcCCco...', '....oCtCcCcco...', '....oCCCcCcco...'];
const TORSOS: Record<View, string[]> = {
  front: TORSO_FRONT,
  front34: ['......oRRRRo....', '.....oyRRRRdo...', '....oCtCCCCCo...', '....oDCyCCCco...', '....oCCCtCCco...', '....oCCCCtcco...', '....oCCcoCtco...'],
  side: ['......oRRRo.....', '.....oRRRRdo....', '.....oCtCCyo....', '.....oDCyCyo....', '.....oCCCtyo....', '.....oCCCcco....', '.....oCCccco....'],
  back34: TORSO_BACK,
  back: TORSO_BACK,
};

/** Cayenne à terre (dernières images de la chute). */
const FALLEN = [
  '...oooo...............',
  '..oGGLGooooooooooo....',
  '.oGGGGGsoCCCCCCCppoo..',
  '.oGGgGsroCyCCCCCppbbo.',
  '..oGgssooCCCCCCcpooo..',
  '...oooo.ooooooooo.....',
];

// ── Poses ──

/** Une image d'animation, décrite de profil : `a`/`b` = pied arrière / avant [avancée, levée]. */
interface Pose {
  hip: number;
  lean: number;
  hd: [number, number];
  a: [number, number];
  b: [number, number];
  arm: [number, number];
  tail: number;
  tips: number;
  hop: number;
  face?: Face;
  lie?: boolean;
}

const P = (hip: number, lean: number, hd: [number, number], a: [number, number], b: [number, number], arm: [number, number], o: Partial<Pose> = {}): Pose => ({
  hip, lean, hd, a, b, arm, tail: 0, tips: 0, hop: 0, ...o,
});

const ANIMS: Record<Anim, Pose[]> = {
  // Respiration : le bassin descend, la tête puis les mèches suivent avec un temps de retard.
  idle: [
    P(0, 0, [0, 0], [-1, 0], [1, 0], [0, 3]),
    P(1, 0, [0, -1], [-1, 0], [1, 0], [0, 3]),
    P(1, 0, [0, 0], [-1, 0], [1, 0], [0, 3], { tips: -1 }),
    P(1, 0, [0, 0], [-1, 0], [1, 0], [0, 2]),
    P(0, 0, [0, 1], [-1, 0], [1, 0], [0, 2]),
    P(0, 0, [0, 0], [-1, 0], [1, 0], [0, 3], { tips: 1 }),
  ],
  // Course en huit temps : appui, amorti, passage, poussée — puis l'autre jambe.
  run: [
    P(0, 1, [0, 0], [-4, 0], [4, 0], [2, 2], { tail: 2 }),
    P(1, 1, [0, -1], [-3, 1], [2, 0], [1, 3], { tail: 3 }),
    P(0, 1, [0, 0], [-1, 2], [0, 0], [0, 3], { tail: 3, tips: -1 }),
    P(-1, 1, [0, 1], [2, 2], [-2, 0], [-1, 3], { tail: 2 }),
    P(0, 1, [0, 0], [4, 0], [-4, 0], [-2, 2], { tail: 2 }),
    P(1, 1, [0, -1], [2, 0], [-3, 1], [-1, 3], { tail: 3 }),
    P(0, 1, [0, 0], [0, 0], [-1, 2], [0, 3], { tail: 3, tips: -1 }),
    P(-1, 1, [0, 1], [-2, 0], [2, 2], [1, 3], { tail: 2 }),
  ],
  // Coup : armé en arrière, fente, plein appui, retour.
  slash: [
    P(0, -1, [-1, 0], [-2, 0], [1, 0], [-2, 2], { face: 'fierce' }),
    P(1, 1, [0, 0], [-3, 0], [3, 0], [-3, 1], { face: 'fierce', tail: 1 }),
    P(1, 2, [1, 0], [-4, 0], [4, 0], [-3, 0], { face: 'fierce', tail: 2 }),
    P(1, 1, [0, 0], [-3, 0], [3, 0], [-2, 1], { face: 'fierce', tail: 1 }),
    P(0, 0, [0, 0], [-2, 0], [2, 0], [-1, 2]),
  ],
  // Coup lourd : Cayenne se ramasse, bondit et abat sa lame.
  heavy: [
    P(2, -1, [-1, 1], [-2, 0], [2, 0], [-2, 2], { face: 'fierce' }),
    P(0, 0, [0, 0], [-2, 2], [2, 2], [-3, 0], { face: 'fierce', hop: 3, tail: 1 }),
    P(0, 1, [0, 0], [-3, 3], [1, 3], [-3, -1], { face: 'fierce', hop: 5, tail: 3, tips: -1 }),
    P(0, 2, [1, 0], [-4, 1], [4, 0], [-3, 0], { face: 'fierce', hop: 2, tail: 3 }),
    P(2, 3, [1, 1], [-5, 0], [5, 0], [-3, 1], { face: 'fierce', tail: 2, tips: 1 }),
    P(2, 2, [1, 0], [-4, 0], [4, 0], [-2, 2], { face: 'fierce', tail: 1 }),
    P(1, 1, [0, 0], [-3, 0], [3, 0], [-1, 2]),
  ],
  thrust: [
    P(1, 3, [1, 1], [-5, 0], [5, 0], [-3, 1], { face: 'fierce', tail: 4, tips: -1 }),
    P(1, 3, [1, 1], [-5, 0], [6, 0], [-3, 1], { face: 'fierce', tail: 4 }),
    P(1, 2, [1, 0], [-4, 0], [4, 0], [-2, 2], { face: 'fierce', tail: 2 }),
  ],
  dash: [
    P(1, 3, [1, 1], [-5, 0], [5, 1], [-3, 1], { tail: 5, tips: -1 }),
    P(1, 3, [1, 1], [-5, 1], [5, 0], [-3, 1], { tail: 4, tips: -1 }),
  ],
  // Akimbo : jambes ancrées, un pistolet après l'autre ; le buste encaisse chaque recul.
  akimbo: [
    P(1, -1, [-1, 0], [-3, 0], [3, 0], [0, 0], { face: 'fierce', tail: 1 }),
    P(1, 0, [0, 0], [-3, 0], [3, 0], [0, 0], { face: 'fierce' }),
    P(1, -1, [-1, 0], [-3, 0], [3, 0], [0, 0], { face: 'fierce', tail: 2, tips: -1 }),
    P(1, 0, [0, 0], [-3, 0], [3, 0], [0, 0], { face: 'fierce' }),
  ],
  // Tir en course : les jambes de la course, le regard dur ; les bras visent (voir `compose`).
  gunrun: [],
  hurt: [
    P(0, -2, [-1, -1], [-3, 0], [-1, 1], [-3, -2], { face: 'blink', tips: 1 }),
    P(1, -2, [-1, 0], [-3, 0], [0, 0], [-3, 0], { face: 'blink' }),
    P(0, -1, [0, 0], [-2, 0], [1, 0], [-1, 2], { face: 'blink' }),
  ],
  cheer: [
    P(1, 0, [0, 0], [-1, 0], [1, 0], [0, 3], { face: 'blink' }),
    P(0, 0, [0, 0], [-1, 1], [1, 1], [-2, -3], { face: 'blink', hop: 2, tips: -1 }),
    P(0, 0, [0, -1], [-2, 2], [2, 2], [-2, -4], { face: 'blink', hop: 3 }),
    P(0, 0, [0, 0], [-1, 1], [1, 1], [-2, -3], { face: 'blink', hop: 1, tips: 1 }),
  ],
  // Chute : Cayenne chancelle, plie les genoux, s'effondre.
  fall: [
    P(0, -1, [-1, 0], [-2, 0], [1, 0], [-2, 1], { face: 'blink' }),
    P(1, -2, [-1, 0], [-3, 0], [0, 0], [-3, 1], { face: 'blink' }),
    P(2, -1, [0, 0], [-2, 0], [2, 0], [-2, 2], { face: 'blink' }),
    P(3, 0, [0, 1], [-2, 0], [2, 0], [-1, 2], { face: 'blink' }),
    P(4, 2, [1, 2], [-3, 0], [2, 0], [0, 2], { face: 'blink', tips: 1 }),
    P(5, 4, [2, 3], [-3, 0], [2, 0], [1, 2], { face: 'blink', tips: 1 }),
    P(0, 0, [0, 0], [0, 0], [0, 0], [0, 0], { lie: true }),
    P(0, 0, [0, 0], [0, 0], [0, 0], [0, 0], { lie: true }),
  ],
};

ANIMS.gunrun = ANIMS.run.map((q) => ({ ...q, face: 'fierce' as Face }));

interface ViewDef {
  /** Projection à l'écran d'une avancée d'un pixel vue de profil. */
  fwd: [number, number];
  /** Demi-écart des hanches. */
  hip: number;
  /** Abscisse de l'épaule qui tient l'épée (l'autre est symétrique). */
  shoulder: number;
  /** De dos, les bras passent derrière le buste. */
  armsBehind: boolean;
  /** Angles de l'épée : au repos, en course, en ruée. */
  idle: number;
  run: number;
  dash: number;
  /** En course, l'épée traîne derrière le corps. */
  trail: boolean;
  /** Visée « droit devant » dans cette vue (planche de sprites). */
  aim: number;
}

const VIEWS: Record<View, ViewDef> = {
  front: { fwd: [0, 0.5], hip: 2, shoulder: 4, armsBehind: false, idle: 1.05, run: 0.95, dash: 0.8, trail: false, aim: Math.PI / 2 },
  front34: { fwd: [0.72, 0.36], hip: 2, shoulder: 4, armsBehind: false, idle: 0.5, run: 2.72, dash: 3.0, trail: true, aim: 0.6 },
  side: { fwd: [1, 0], hip: 0, shoulder: 1, armsBehind: false, idle: 0.5, run: 2.72, dash: 3.0, trail: true, aim: 0 },
  back34: { fwd: [0.72, -0.36], hip: 2, shoulder: 4, armsBehind: true, idle: -0.3, run: 2.5, dash: 2.8, trail: true, aim: -0.6 },
  back: { fwd: [0, -0.5], hip: 2, shoulder: 4, armsBehind: true, idle: 0.75, run: 1.0, dash: 1.1, trail: false, aim: -Math.PI / 2 },
};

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
  view: View;
  aim: number;
  moving: boolean;
  dashing: boolean;
  dashX: number;
  dashY: number;
  anim: number;
  swing: Swing | null;
  /** > 0 : pistolets en main (l'épée est rengainée dans le dos). */
  gunT: number;
  /** Pistolet qui vient de tirer : 0 côté lame, 1 côté cœur. */
  gunSide: number;
  /** > 0 : recul du dernier tir. */
  gunKick: number;
  /** > 0 : épée levée après une vague vaincue. */
  cheerT: number;
  hurtT: number;
  /** 0 → 1 : chute de Cayenne. */
  fall: number;
}

const SIZE = 64;
const CX = 32;
const CY = 46;
const SWORD_STEPS = 32;
const BLADE = 13;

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

interface Parts {
  head: Record<Face, HTMLCanvasElement>;
  tips: HTMLCanvasElement;
  torso: HTMLCanvasElement;
}

export class HeroRig {
  /** Image assemblée du héros, tournée vers la droite (le miroir se fait à l'affichage). */
  canvas = makeCanvas(SIZE, SIZE);
  private g = ctxOf(this.canvas);
  private white = makeCanvas(SIZE, SIZE);
  private parts = {} as Record<View, Parts>;
  private fallen: HTMLCanvasElement;
  private swords: HTMLCanvasElement[] = [];
  private blades: HTMLCanvasElement[] = [];
  /** Angle courant de l'épée et position de la main (repère local, héros tourné vers la droite). */
  private sword = 0.5;
  private handX = 5;
  private handY = -4;
  private tipsLag = 0;
  private blinkT = 2;
  /** Angles récents de la lame, pour sa traînée. */
  private trail: number[] = [];
  /** Ancre du héros (pieds) dans `canvas`. */
  readonly ax = CX;
  readonly ay = CY;

  /** Animations et nombre d'images, pour la planche de sprites. */
  static readonly SHEET: [Anim, number][] = (Object.keys(ANIMS) as Anim[]).map((a) => [a, ANIMS[a].length]);
  static readonly VIEWS: View[] = ['front', 'front34', 'side', 'back34', 'back'];
  static readonly SIZE = SIZE;

  constructor() {
    const mk = (rows: string[], name: string) => fromMap(rows, HERO_PAL, name);
    for (const v of HeroRig.VIEWS) {
      const rows = HEADS[v];
      const eyes = EYES[v];
      const variant = (e?: [string, string]) => mk(e ? [...rows.slice(0, 7), ...e, ...rows.slice(9)] : rows, 'head-' + v);
      this.parts[v] = {
        head: { normal: variant(), blink: variant(eyes?.blink), fierce: variant(eyes?.fierce) },
        tips: mk(TIPS[v], 'tips-' + v),
        torso: mk(TORSOS[v], 'torso-' + v),
      };
    }
    this.fallen = mk(FALLEN, 'fallen');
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

  /** Image d'animation correspondant à l'état du héros. */
  private pick(h: HeroState): Pose {
    const A = ANIMS;
    const at = (list: Pose[], k: number) => list[Math.max(0, Math.min(list.length - 1, Math.floor(k * list.length)))];
    if (h.fall > 0) return at(A.fall, h.fall * 0.999);
    if (h.swing) return at(A[h.swing.kind], h.swing.t / h.swing.dur);
    if (h.dashing) return A.dash[Math.floor(h.anim * 20) % 2];
    if (h.gunT > 0) return h.moving ? A.gunrun[Math.floor(h.anim * 12) % 8] : A.akimbo[(h.gunSide & 1) * 2 + (h.gunKick > 0 ? 0 : 1)];
    if (h.hurtT > 0.5) return at(A.hurt, (0.8 - h.hurtT) / 0.3);
    if (h.cheerT > 0 && !h.moving) return A.cheer[Math.floor(h.anim * 7) % 4];
    if (h.moving) return A.run[Math.floor(h.anim * 12) % 8];
    return A.idle[Math.floor(h.anim * 5) % 6];
  }

  /** Pose visée par l'épée pour l'état donné : [angle, main x, main y, immédiat]. */
  private swordTarget(h: HeroState): [number, number, number, boolean] {
    const v = VIEWS[h.view];
    const sx = v.shoulder;
    if (h.fall > 0) return [1.45, sx + 2, -2, false];
    if (h.swing) {
      const a = this.swingAngle(h.swing, h.face);
      const reach = h.swing.kind === 'thrust' ? 6 : 4.5;
      return [a, sx - 1 + Math.cos(a) * reach, -7 + Math.sin(a) * reach, true];
    }
    if (h.dashing) return [v.dash, sx - (v.trail ? 5 : 0), -5, false];
    // Pistolets en main : la lame attend dans le dos, garde à l'épaule, pointe vers la hanche.
    if (h.gunT > 0) return [2.2, Math.abs(v.fwd[0]) > 0.3 ? 0 : 3, -10, true];
    if (h.hurtT > 0.5) return [1.3, sx + 2, -3, false];
    if (h.cheerT > 0 && !h.moving) return [-1.2 + Math.sin(h.anim * 9) * 0.05, sx + 2, -10, false];
    if (h.moving) {
      const ph = Math.sin(h.anim * 12 * (TAU / 8));
      return [v.run + ph * 0.08, v.trail ? sx - 3 + ph * 1.2 : sx + 1, -4 + (v.trail ? 0 : Math.abs(ph)), false];
    }
    return [v.idle + Math.sin(h.anim * 2.2) * 0.07, sx + 1, -4, false];
  }

  /** Fait avancer l'épée et les mèches ; à appeler une fois par image, avant `compose`. */
  update(dt: number, h: HeroState, snap = false): void {
    const [target, hx, hy, now] = this.swordTarget(h);
    const k = now || snap ? 1 : 1 - Math.exp(-20 * dt);
    this.sword += angDiff(this.sword, target) * k;
    this.handX += (hx - this.handX) * k;
    this.handY += (hy - this.handY) * k;

    // Les mèches suivent le mouvement avec un temps de retard.
    const vx = h.face >= 0 ? h.vx : -h.vx;
    const want = h.dashing ? -2 : Math.max(-1, Math.min(1, -vx / 60));
    this.tipsLag += (want - this.tipsLag) * (snap ? 1 : 1 - Math.exp(-12 * dt));

    this.blinkT -= dt;
    if (this.blinkT < -0.12) this.blinkT = 1.8 + Math.random() * 2.6;

    if (h.swing && !snap) {
      this.trail.unshift(this.sword);
      if (this.trail.length > 4) this.trail.pop();
    } else if (this.trail.length) this.trail.pop();
  }

  private drawSword(g: CanvasRenderingContext2D, angle: number, x: number, y: number, bare = false): void {
    const i = ((Math.round((angle / TAU) * SWORD_STEPS) % SWORD_STEPS) + SWORD_STEPS) % SWORD_STEPS;
    g.drawImage((bare ? this.blades : this.swords)[i], Math.round(x) - 19, Math.round(y) - 19);
  }

  /** Membre : trait contouré de l'attache à l'extrémité ; `tip` colore les derniers pixels. */
  private limb(x0: number, y0: number, x1: number, y1: number, w: number, col: string, tip: string, tipLen: number, toe = 0): void {
    const g = this.g;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) pts.push([Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)]);
    const half = Math.floor(w / 2);
    const [ex, ey] = pts[pts.length - 1];
    g.fillStyle = OUTLINE;
    for (const [x, y] of pts) g.fillRect(x - half - 1, y - 1, w + 2, 3);
    if (toe) g.fillRect(ex - half - 1 + (toe > 0 ? 1 : -1), ey - 1, w + 2, 3);
    for (let i = 0; i < pts.length; i++) {
      g.fillStyle = i >= pts.length - tipLen ? tip : col;
      g.fillRect(pts[i][0] - half, pts[i][1], w, 1);
    }
    if (toe) {
      g.fillStyle = tip;
      g.fillRect(toe > 0 ? ex - half + w : ex - half - 1, ey, 1, 1);
    }
  }

  /** Assemble l'image du héros pour l'état donné. */
  compose(h: HeroState): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SIZE, SIZE);
    const pose = this.pick(h);
    if (pose.lie) {
      g.drawImage(this.fallen, CX - 11, CY - 5);
      return;
    }
    const v = VIEWS[h.view];
    const parts = this.parts[h.view];
    const [fx, fy] = v.fwd;
    const oy = CY - pose.hop;
    const hip = pose.hip;
    // Le buste se penche le long de la direction du regard ; vers la caméra ou au loin, il se tasse.
    const leanX = pose.lean * fx;
    const leanY = Math.round(Math.abs(pose.lean * fy) * 0.8);
    const shift = (row: number) => Math.round((leanX * (5 - Math.min(row, 5))) / 5);
    const running = h.moving || h.dashing;
    const guns = h.gunT > 0 && !h.swing && !h.dashing;
    const swordBehind = guns ? !v.armsBehind : Math.sin(this.sword) < -0.25 || (v.trail && running && !h.swing);
    const hx = CX + this.handX + shift(2);
    const hy = oy + this.handY + hip + leanY;

    // Traînée de la lame pendant un coup
    if (h.swing && this.trail.length > 1) {
      for (let i = this.trail.length - 1; i >= 1; i--) {
        g.globalAlpha = 0.5 - i * 0.11;
        this.drawSword(g, this.trail[i], hx, hy, true);
      }
      g.globalAlpha = 1;
    }
    if (swordBehind) this.drawSword(g, this.sword, hx, hy);

    // Pan du manteau qui vole derrière (vues où l'on avance de côté)
    if (pose.tail > 0 && Math.abs(fx) > 0.3) {
      const edge = h.view === 'side' ? -3 : -4;
      g.fillStyle = OUTLINE;
      g.fillRect(CX + edge - pose.tail - 1, oy - 7 + hip, pose.tail + 2, 4);
      g.fillStyle = HERO_PAL.c;
      g.fillRect(CX + edge - pose.tail, oy - 6 + hip, pose.tail + 1, 2);
    }

    const shoulderY = oy - 7 + hip + leanY;
    const offArm = () => {
      const sx = CX - v.shoulder + shift(2);
      this.limb(sx, shoulderY, sx + Math.round(pose.arm[0] * (fx || 0.4)) - (v.hip ? 1 : 0), shoulderY + pose.arm[1] + Math.round(pose.arm[0] * fy), 1, HERO_PAL.c, HERO_PAL.s, 1);
    };
    const swordArm = () => this.limb(CX + v.shoulder + shift(2), shoulderY, hx, hy, 1, HERO_PAL.D, HERO_PAL.s, 1);
    // Akimbo : chaque bras se tend vers la visée, un pistolet au poing ; celui qui vient de tirer recule.
    const aim = this.local(h.aim, h.face);
    const profile = h.view === 'side';
    const frontal = Math.abs(fx) < 0.3;
    const gunArm = (side: number) => {
      const fired = h.gunKick > 0 && (h.gunSide & 1) === (side > 0 ? 0 : 1);
      const sx = CX + side * v.shoulder + shift(2);
      const sy = shoulderY + (profile ? side : 0);
      // De face ou de dos, les deux canons s'écartent en V pour rester lisibles.
      const a = frontal ? aim - side * 0.5 * (Math.sin(aim) < 0 ? -1 : 1) : aim;
      const reach = (fired ? 3.6 : 5) * (frontal ? 0.7 : 1);
      const gx = sx + Math.cos(a) * reach + (frontal ? side * 1.5 : 0);
      const gy = sy + 1 + Math.sin(a) * reach * 0.85;
      this.limb(sx, sy, gx, gy, 1, side > 0 ? HERO_PAL.D : HERO_PAL.c, HERO_PAL.s, 1);
      this.gun(gx, gy, a + (fired && !frontal ? -0.35 : 0), fired);
    };
    // De profil et de dos, le bras du côté opposé passe derrière le buste.
    if (!guns) {
      offArm();
      if (v.armsBehind) swordArm();
    } else if (v.armsBehind) {
      gunArm(-1);
      gunArm(1);
    } else if (profile) gunArm(-1);

    // Jambes : celle qui est la plus loin de la caméra d'abord, en plus sombre.
    const foot = (lat: number, p: [number, number]): [number, number, number, number] => [
      CX + lat,
      oy - 3 + Math.min(hip, 2),
      CX + lat + p[0] * fx,
      oy - 1 - p[1] + p[0] * fy,
    ];
    const legs: [[number, number, number, number], boolean][] = [
      [foot(-v.hip, pose.a), true],
      [foot(v.hip, pose.b), false],
    ];
    if (v.hip && legs[0][0][3] > legs[1][0][3]) legs.reverse();
    const toe = Math.abs(fx) > 0.3 ? 1 : 0;
    for (const [[x0, y0, x1, y1], far] of legs) {
      // À genoux, la jambe se couche au sol.
      const y1c = Math.max(y1, y0);
      // Bottes lie-de-vin, assorties à l'écharpe : le mouvement des pieds se lit mieux.
      this.limb(x0, Math.min(y0, oy - 1), x1, y1c, 2, far && !v.hip ? '#231c40' : HERO_PAL.p, far && !v.hip ? '#4f1730' : '#7c2440', 1, toe);
    }

    // Buste, ligne par ligne pour l'incliner
    for (let row = 0; row < 7; row++) {
      g.drawImage(parts.torso, 0, row, 16, 1, CX - 8 + shift(row), oy - 9 + hip + row + (row < 2 ? leanY : 0), 16, 1);
    }

    // De dos, la lame rengainée barre le manteau.
    if (guns && v.armsBehind) this.drawSword(g, this.sword, hx, hy);

    const headX = CX - 8 + Math.round(leanX) + Math.round(pose.hd[0] * fx);
    const headY = oy - 20 + hip + leanY + pose.hd[1] + Math.round(Math.abs(pose.hd[0] * fy));
    const lag = Math.abs(fx) > 0.3 ? Math.round(this.tipsLag) : 0;
    g.drawImage(parts.tips, headX + lag, headY + 11 + pose.tips);
    const face: Face = pose.face ?? (this.blinkT < 0 ? 'blink' : 'normal');
    g.drawImage(parts.head[face], headX, headY);

    if (guns) {
      // De face, les deux pistolets passent devant le buste.
      if (!v.armsBehind) {
        if (!profile) gunArm(-1);
        gunArm(1);
      }
      return;
    }
    if (!v.armsBehind) swordArm();
    if (!swordBehind) this.drawSword(g, this.sword, hx, hy);
  }

  /** Pistolet à braises : crosse laquée, culasse dorée, canon d'acier ; `flash` allume la bouche. */
  private gun(x: number, y: number, a: number, flash: boolean): void {
    const g = this.g;
    const c = Math.cos(a);
    const s = Math.sin(a) * 0.85;
    const pts: [number, number][] = [];
    for (let t = 0; t <= 4; t++) pts.push([Math.round(x + c * t), Math.round(y + s * t)]);
    const grip: [number, number] = [Math.round(x - s * 1.2), Math.round(y + c * 1.2)];
    g.fillStyle = OUTLINE;
    for (const [px, py] of [...pts, grip]) g.fillRect(px - 1, py - 1, 3, 3);
    const cols = ['#a51d3d', '#ffc857', '#c4d0ea', '#eef3ff', '#eef3ff'];
    pts.forEach(([px, py], i) => {
      g.fillStyle = cols[i];
      g.fillRect(px, py, 1, 1);
    });
    g.fillStyle = '#7c2440';
    g.fillRect(grip[0], grip[1], 1, 1);
    if (flash) {
      const fx = Math.round(x + c * 7);
      const fy = Math.round(y + s * 7);
      g.fillStyle = '#ffb347';
      g.fillRect(fx - 1, fy - 1, 3, 3);
      g.fillRect(Math.round(x + c * 9), Math.round(y + s * 9), 1, 1);
      g.fillStyle = '#fff6c8';
      g.fillRect(fx, fy - 1, 1, 3);
      g.fillRect(fx - 1, fy, 3, 1);
    }
  }

  /** Dessine une image précise d'une animation (planche de sprites, portrait). */
  bake(view: View, anim: Anim, index: number): void {
    const n = ANIMS[anim].length;
    const k = (index + 0.5) / n;
    const v = VIEWS[view];
    const h: HeroState = {
      x: 0, y: 0, vx: 0, vy: 0, face: 1, view, aim: v.aim, moving: false, dashing: false, dashX: 1, dashY: 0, anim: 0,
      swing: null, gunT: 0, gunSide: 0, gunKick: 0, cheerT: 0, hurtT: 0, fall: 0,
    };
    if (anim === 'idle') h.anim = (index + 0.5) / 5;
    else if (anim === 'run') {
      h.moving = true;
      h.vx = 90;
      h.anim = (index + 0.5) / 12;
    } else if (anim === 'slash' || anim === 'heavy' || anim === 'thrust') {
      const dur = anim === 'heavy' ? 0.36 : anim === 'thrust' ? 0.3 : 0.24;
      h.swing = { a: v.aim, half: anim === 'heavy' ? 1.5 : anim === 'thrust' ? 0.3 : 1.05, dir: 1, t: k * dur, dur, kind: anim };
      h.dashing = anim === 'thrust';
    } else if (anim === 'dash') {
      h.dashing = true;
      h.anim = (index + 0.5) / 20;
    } else if (anim === 'akimbo' || anim === 'gunrun') {
      h.gunT = 1;
      h.gunSide = anim === 'akimbo' ? index >> 1 : index >> 2;
      h.gunKick = (anim === 'akimbo' ? index % 2 === 0 : index % 4 === 0) ? 0.05 : 0;
      if (anim === 'gunrun') {
        h.moving = true;
        h.vx = 70;
        h.anim = (index + 0.5) / 12;
      }
    }
    else if (anim === 'hurt') h.hurtT = 0.8 - k * 0.3;
    else if (anim === 'cheer') {
      h.cheerT = 1;
      h.anim = (index + 0.5) / 7;
    } else h.fall = k;
    this.blinkT = 1;
    this.trail.length = 0;
    this.update(0, h, true);
    this.compose(h);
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

  /** Pointe de l'épée en coordonnées monde (étincelles, halo). */
  tip(h: HeroState): { x: number; y: number } {
    const lx = this.handX + Math.cos(this.sword) * (BLADE + 2);
    const ly = this.handY + Math.sin(this.sword) * (BLADE + 2);
    return { x: h.x + (h.face >= 0 ? lx : -lx), y: h.y + ly };
  }
}
