// Cayenne. Son corps, son épée, ses pistolets et son fourreau viennent d'une planche de sprites
// fabriquée par `scripts/hero-sprites.py` à partir des dessins d'origine. Ici, on choisit l'image
// du corps selon ce qu'il fait, puis on pose par-dessus ses bras, ses mains et ses armes : le bras
// tourne autour de l'épaule pendant un coup d'épée, les deux se tendent vers la cible quand il tire.

import heroIdx from '../assets/hero/cayenne.json';
import type { MeleeArt, RangedArt } from './arsenal';
import { ctxOf, makeCanvas } from '../core/pixel';
import { TAU, angDiff } from '../core/rng';

export type View = 'front' | 'front34' | 'side' | 'back34' | 'back';
export type Anim = 'idle' | 'run' | 'slash' | 'heavy' | 'thrust' | 'dash' | 'akimbo' | 'gunrun' | 'hurt' | 'cheer' | 'fall';

interface Frame {
  x: number;
  y: number;
  /** Poignets gauche et droit, relatifs à l'ancre (personnage tourné vers la droite). */
  hands: number[][];
  /** Sommet de la chevelure, relatif à l'ancre : il monte et descend avec la foulée. */
  top: number;
  /** Poses dessinées (fente, élan, recul) : de combien le buste s'est déplacé par rapport au
   * dessin debout. Les épaules des bras que le jeu dessine suivent. */
  bust?: number[];
}

type Arm = 'sword' | 'gun' | 'sheath' | MeleeArt | RangedArt;
type Pt = [number, number];

const FRAMES = heroIdx.frames as Record<string, Frame[]>;
const WEAPONS = heroIdx.weapons as Record<Arm, { x: number; y: number }[]>;
const CELL = heroIdx.cell;
const FX = heroIdx.ax;
const FY = heroIdx.ay;
const WCELL = heroIdx.wcell;
const STEPS = heroIdx.angles;
const COL = heroIdx.colors;
const GUN = heroIdx.gun;
/** Bouche (ou pointe) et axe de chaque arme de tir, par rapport au centre de la main. */
const MOUTH = heroIdx.ranged as Record<RangedArt, { len: number; axis: number }>;

interface ViewDef {
  /** Dessins debout et dessins de course utilisés pour cette vue. */
  stand: string;
  run: string;
  /** Les dessins debout ont les bras le long du corps, fondus dans le manteau (profil) : le jeu
   * dessine les siens même au repos. */
  bare?: boolean;
  /** Main qui tient l'épée (0 gauche, 1 droite) ; angle de la lame à l'arrêt, puis en course. */
  hand: number;
  idle: number;
  runAngle: number;
  /** De dos : la lame passe derrière le corps quand elle pointe vers le fond. */
  away: boolean;
  /** Visée « droit devant » dans cette vue (planche de sprites). */
  aim: number;
  /** Épaules gauche et droite : d'où partent les bras que le jeu dessine. */
  shoulders: Pt[];
  /** Mains qui tiennent les pistolets, pour la visée « droit devant » ; `far` : derrière le corps. */
  guns: Pt[];
  far: boolean[];
  /** Pistolets de part et d'autre du corps (face, dos) : main dont l'arme est dessinée en miroir,
   * pour que les deux canons restent à l'extérieur des poings ; −1 : aucune. */
  mirror: number;
  /** Fourreau porté dans le dos en course, pistolets en main (debout, le dessin le porte) : centre,
   * angle, devant ou derrière le corps, et la zone où le pommeau repasse devant (vues de face). */
  sheath: { x: number; y: number; a: number; front: boolean; peek?: number[] };
  /** De combien le buste est plus bas en course que debout, quand l'écart se voit : pistolets en
   * main, épaules, mains et fourreau descendent d'autant (sinon une manche passerait devant le
   * visage). */
  drop?: number;
}

const VIEWS: Record<View, ViewDef> = {
  front: {
    stand: 'front', run: 'front', hand: 0, idle: 3.55, runAngle: 2.2, away: false, aim: Math.PI / 2,
    shoulders: [[-5, -14.5], [4, -14.5]], guns: [[-7.5, -11.5], [6.5, -11.5]], far: [false, false], mirror: 0,
    sheath: { x: 3, y: -12.5, a: 2.2, front: false, peek: [6, -23, 7, 6] }, drop: 3,
  },
  front34: {
    stand: 'front34', run: 'front34', hand: 1, idle: 0.32, runAngle: 2.6, away: false, aim: 0.6,
    shoulders: [[-4.5, -13.5], [4.5, -14.5]], guns: [[2, -6.5], [8.5, -12.5]], far: [false, true], mirror: -1,
    sheath: { x: 2.5, y: -11.5, a: 2.2, front: false, peek: [5.5, -22, 7, 6] },
  },
  side: {
    stand: 'side', run: 'side', bare: true, hand: 1, idle: 0.32, runAngle: 2.75, away: false, aim: 0,
    shoulders: [[0, -13], [3, -14.5]], guns: [[6.5, -7.5], [8.5, -13.5]], far: [false, true], mirror: -1,
    sheath: { x: -4.5, y: -12, a: 1.95, front: false },
  },
  back34: {
    stand: 'back34', run: 'back34', hand: 1, idle: -0.38, runAngle: 0.9, away: true, aim: -0.6,
    shoulders: [[-4, -14], [5, -15]], guns: [[7, -13.5], [9.5, -9.5]], far: [true, false], mirror: -1,
    sheath: { x: -2, y: -11.5, a: 2.2, front: true }, drop: 5,
  },
  back: {
    stand: 'back', run: 'back', hand: 1, idle: -0.38, runAngle: 0.9, away: true, aim: -Math.PI / 2,
    shoulders: [[-4.5, -14.5], [5, -14.5]], guns: [[-8.5, -13], [9, -13]], far: [true, true], mirror: 1,
    sheath: { x: 0.5, y: -12, a: 2.2, front: true }, drop: 2,
  },
};

/** Chute et bond de joie : les mêmes dessins dans toutes les vues. Le bond s'attarde au sommet
 * et à la réception. */
const FALL = FRAMES['fall'];
const CHEER = FRAMES['cheer'];
const HOP = [0, 1, 2, 2, 3, 4, 4];
/** Images de course par seconde (huit par foulée complète, dans toutes les vues). */
const RUN_RATE = 13;

/** Nombre d'images de chaque animation (planche de sprites, cinématique). */
const COUNTS: Record<Anim, number> = { idle: 4, run: 8, slash: 6, heavy: 8, thrust: 3, dash: 2, akimbo: 4, gunrun: 8, hurt: 3, cheer: 5, fall: 6 };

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
  /** Pistolet qui vient de tirer : 0 ou 1. */
  gunSide: number;
  /** > 0 : recul du dernier tir (part de `HeroRig.KICK`). */
  gunKick: number;
  /** > 0 : épée levée après une vague vaincue. */
  cheerT: number;
  /** Coup chargé en préparation (0 → 1) : la lame reste armée en arrière. */
  charge?: number;
  hurtT: number;
  /** 0 → 1 : chute de Cayenne. */
  fall: number;
}

const SIZE = 64;
const CX = 32;
const CY = 46;
/** De la main à la pointe de la lame. */
const BLADE = 12;
/** Durée du recul d'un coup de feu. */
const KICK = 0.08;
/** Longueur d'un bras, de l'épaule au poignet : plus près, le coude plie. */
const ARM = 7;
/** Hauteur moyenne de la tête sur un cycle de course : la foulée s'en écarte de un ou deux pixels. */
const STRIDE: Record<string, number> = {};
for (const key of Object.keys(FRAMES)) {
  if (key.endsWith('/grun')) STRIDE[key.split('/')[0]] = FRAMES[key].reduce((sum, f) => sum + f.top, 0) / FRAMES[key].length;
}

/** Ce que Cayenne montre à l'écran pour un état donné : son corps, et où sont ses mains. */
interface Pose {
  frame: Frame;
  /** Décalage du corps (bond de joie). */
  oy: number;
  /** Les mains sont dessinées par le jeu (poses debout) ou déjà dans le dessin (course, chute). */
  drawn: boolean;
  /** Les bras aussi : le dessin du corps n'en a pas (gestes, pistolets). */
  arms: boolean;
  /** Position des deux mains, relative à l'ancre. */
  hands: Pt[];
  /** Angle de la lame et main qui la tient ; `null` : pas d'épée en main. */
  sword: { angle: number; hand: number; snap: boolean } | null;
  /** Pistolets en main : angle de chacun (le recul relève le canon). */
  guns: number[] | null;
  /** Fourreau à ajouter sur le dessin (pistolets en main, quand le dessin ne le porte pas). */
  sheath: boolean;
  /** Décalage vertical des épaules et du fourreau : le buste monte et descend avec la foulée. */
  lift: number;
  /** Décalage des épaules vers l'avant : le buste part avec la fente. */
  lean: number;
}

export class HeroRig {
  readonly canvas = makeCanvas(SIZE, SIZE);
  private g = ctxOf(this.canvas);
  private white = makeCanvas(SIZE, SIZE);
  /** Armes en main (arsenal) : la lame et l'arme de tir, et la longueur de la lame. */
  melee: MeleeArt = 'sword';
  ranged: RangedArt = 'gun';
  blade = BLADE;
  /** Angle de la lame, lissé d'une image à l'autre. */
  private sword = 0.6;
  private tipX = 12;
  private tipY = -8;
  /** Ancre du héros (pieds) dans `canvas`. */
  readonly ax = CX;
  readonly ay = CY;

  /** Animations et nombre d'images, pour la planche de sprites. */
  static readonly SHEET: [Anim, number][] = (Object.keys(COUNTS) as Anim[]).map((a) => [a, COUNTS[a]]);
  static readonly VIEWS: View[] = ['front', 'front34', 'side', 'back34', 'back'];
  static readonly SIZE = SIZE;
  static readonly KICK = KICK;

  /** `sheet` : la planche de sprites de Cayenne (chargée avec les autres). */
  constructor(private sheet: HTMLCanvasElement) {
    this.g.imageSmoothingEnabled = false;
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
    const sweep = k < 0.14 ? -0.18 * (1 - k / 0.14) : k < 0.56 ? 1 - Math.pow(1 - (k - 0.14) / 0.42, 2.2) : 1 + 0.05 * Math.sin((k - 0.56) * 7);
    return a - dir * sw.half + dir * 2 * sw.half * sweep;
  }

  /** Recul du dernier coup de feu : 1 à la détonation, 0 une fois l'arme revenue en ligne. */
  private kick(h: HeroState): number {
    const k = Math.max(0, Math.min(1, h.gunKick / KICK));
    return k * k;
  }

  /** Mains et angle des deux pistolets : les bras se tendent vers la cible, celui qui vient de tirer recule. */
  private aimGuns(h: HeroState, v: ViewDef, aim: number): { hands: Pt[]; angles: number[] } {
    const e = this.kick(h);
    const dx = Math.cos(aim) - Math.cos(v.aim);
    const dy = Math.sin(aim) - Math.sin(v.aim);
    const hands: Pt[] = [];
    const angles: number[] = [];
    for (let i = 0; i < 2; i++) {
      const back = (h.gunSide & 1) === i ? e : 0;
      hands.push([v.guns[i][0] + dx * 3 - Math.cos(aim) * 2.4 * back, v.guns[i][1] + dy * 2.5 - Math.sin(aim) * 1.8 * back]);
      // De profil, le recul relève le canon ; face à nous ou de dos, on ne voit que l'arme reculer.
      angles.push(aim - (v.mirror < 0 ? 0.42 * back : 0));
    }
    return { hands, angles };
  }

  /** Choisit l'image du corps et place les mains pour l'état donné. */
  private pose(h: HeroState): Pose {
    const v = VIEWS[h.view];
    const st = (name: string, i = 0): Frame => FRAMES[`${v.stand}/${name}`][i];
    const baked = (frame: Frame, sword: Pose['sword']): Pose => ({ frame, oy: 0, drawn: false, arms: false, hands: frame.hands as Pt[], sword, guns: null, sheath: false, lift: 0, lean: 0 });
    const running = h.moving || h.dashing;
    const aim = this.local(h.aim, h.face);

    // Chute : une seule suite dessinée, de trois quarts face, quelle que soit la vue.
    if (h.fall > 0) return baked(FALL[Math.min(FALL.length - 1, Math.floor(h.fall * FALL.length))], null);

    // L'estocade se porte en pleine ruée : la lame pointe droit devant, au poing de devant
    // (une grande foulée de la course, étirée ; la ruée dessinée a les bras rejetés en arrière).
    if (h.dashing && h.swing) return baked(FRAMES[`${v.run}/rush`][Math.floor(h.anim * 20) % 2], { angle: this.swingAngle(h.swing, h.face), hand: 1, snap: true });

    // Coup chargé en préparation : la pose d'élan, lame tirée loin en arrière, qui tremble une
    // fois la charge pleine.
    const sw = h.swing ?? (h.charge && h.charge > 0 ? { a: h.aim + (h.charge >= 1 ? Math.sin(h.anim * 60) * 0.05 : 0), half: 1.2 + 0.4 * h.charge, dir: 1, t: 0, dur: 1, kind: 'heavy' as const } : null);
    if (sw) {
      const k = sw.t / sw.dur;
      const thrust = sw.kind === 'thrust';
      // Le troisième coup du combo retombe ramassé sur ses appuis, et y reste le temps du coup.
      const heavy = sw.kind === 'heavy';
      const frame = thrust ? st('strike') : k < 0.12 ? st('wind') : heavy && k < 0.78 ? st('smash') : k < 0.5 ? st('strike') : k < 0.78 ? st('follow') : st('recover');
      const a = this.swingAngle(sw, h.face);
      // Le bras tourne autour de l'épaule : la main décrit un arc, la lame la prolonge.
      // (Dans une fente dessinée, l'épaule est partie avec le buste.)
      const sh = v.shoulders[v.hand];
      const [bx, by] = frame.bust ?? [0, 0];
      const reach = thrust ? 3 + 4 * Math.min(1, k * 4) : k < 0.12 ? 4 : 5.5;
      const hands: Pt[] = [
        [frame.hands[0][0], frame.hands[0][1]],
        [frame.hands[1][0], frame.hands[1][1]],
      ];
      hands[v.hand] = [sh[0] * 0.5 + bx + Math.cos(a) * reach, sh[1] + 2.5 + by + Math.sin(a) * reach * 0.8];
      // L'autre bras fait contrepoids.
      const off = 1 - v.hand;
      hands[off] = [frame.hands[off][0] - Math.cos(a) * 1.6, frame.hands[off][1] - Math.sin(a) * 1.2];
      return { frame, oy: 0, drawn: true, arms: true, hands, sword: { angle: a, hand: v.hand, snap: true }, guns: null, sheath: false, lift: Math.round(by), lean: Math.round(bx) };
    }

    if (h.gunT > 0) {
      const { hands, angles } = this.aimGuns(h, v, aim);
      const frame = h.dashing
        ? FRAMES[`${v.run}/gdash`][Math.floor(h.anim * 20) % 2]
        : running
          ? FRAMES[`${v.run}/grun`][this.runIndex(h, v)]
          : this.kick(h) > 0.4
            ? st('kick')
            : st('gun', Math.floor(h.anim * 3.2) % 4);
      // En course, bras et armes suivent le buste, qui monte et descend avec la foulée.
      const lift = running ? Math.round(frame.top - STRIDE[v.run]) + (v.drop ?? 0) : 0;
      for (const hand of hands) hand[1] += lift;
      return { frame, oy: 0, drawn: true, arms: true, hands, sword: null, guns: angles, sheath: running, lift, lean: 0 };
    }

    if (h.dashing) return baked(FRAMES[`${v.run}/dash`][Math.floor(h.anim * 20) % 2], { angle: v.runAngle + 0.2, hand: v.away ? 1 : 0, snap: false });

    if (h.hurtT > 0.5) {
      // Le coup le rejette en arrière, puis il se redresse.
      const frame = st('hurt', h.hurtT > 0.68 ? 0 : 1);
      const hands = frame.hands.map(([x, y]): Pt => [x - 1.5, y - 2.5]);
      const [bx, by] = frame.bust ?? [0, 0];
      return { frame, oy: 0, drawn: true, arms: true, hands, sword: { angle: 1.25, hand: v.hand, snap: false }, guns: null, sheath: false, lift: Math.round(by), lean: Math.round(bx) };
    }

    // Joie : il se tourne vers nous et bondit, l'épée levée (dessins complets, lame comprise).
    if (h.cheerT > 0 && !h.moving) return baked(CHEER[HOP[Math.floor(h.anim * 9) % HOP.length]], null);

    if (running) {
      const i = this.runIndex(h, v);
      const frame = FRAMES[`${v.run}/run`][i];
      // La lame traîne derrière lui et se balance avec la foulée.
      const sway = Math.sin((i / FRAMES[`${v.run}/run`].length) * TAU * 2) * 0.09;
      return baked(frame, { angle: v.runAngle + sway, hand: v.away ? 1 : 0, snap: false });
    }

    // Au repos : il respire, son écharpe ondule, et il cligne des yeux de temps à autre.
    const breath = Math.floor(h.anim * 3.2) % 4;
    const blink = FRAMES[`${v.stand}/blink`];
    const frame = blink && h.anim % 3.7 > 3.58 ? blink[breath] : st('idle', breath);
    return { frame, oy: 0, drawn: true, arms: !!v.bare, hands: frame.hands as Pt[], sword: { angle: v.idle + Math.sin(h.anim * 2.2) * 0.05, hand: v.hand, snap: false }, guns: null, sheath: false, lift: 0, lean: 0 };
  }

  /** Image de course : huit de profil, quatre ailleurs, à la même cadence de pas. */
  private runIndex(h: HeroState, v: ViewDef): number {
    const n = FRAMES[`${v.run}/run`].length;
    return Math.floor(h.anim * RUN_RATE) % n;
  }

  /** Fait avancer la lame ; à appeler une fois par image, avant `compose`. */
  update(dt: number, h: HeroState, snap = false): void {
    const p = this.pose(h);
    if (p.sword) {
      const k = p.sword.snap || snap ? 1 : 1 - Math.exp(-24 * dt);
      this.sword += angDiff(this.sword, p.sword.angle) * k;
      const [hx, hy] = p.hands[p.sword.hand];
      this.tipX = hx + Math.cos(this.sword) * this.blade;
      this.tipY = hy + p.oy + Math.sin(this.sword) * this.blade;
    }
  }

  /** Bouche du pistolet de la main `i`, relative à l'ancre (héros tourné vers la droite). */
  private mouth(hand: Pt, angle: number, flipped: boolean): Pt {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const m = MOUTH[this.ranged];
    const len = m.len * Math.hypot(c, GUN.depth * s);
    const side = flipped ? -m.axis : m.axis;
    return [hand[0] + c * len - s * side, hand[1] + s * len + c * side];
  }

  /** D'où part le coup de feu du pistolet qui tire (coordonnées monde). */
  muzzle(h: HeroState): { x: number; y: number } {
    const v = VIEWS[h.view];
    const aim = this.local(h.aim, h.face);
    const i = h.gunSide & 1;
    const { hands } = this.aimGuns({ ...h, gunKick: 0 }, v, aim);
    const [mx, my] = this.mouth(hands[i], aim, v.mirror === i);
    return { x: h.x + (h.face >= 0 ? mx : -mx), y: h.y + my };
  }

  /** Dessine une arme, sa prise posée en (x, y). `mirror` : image retournée (pistolet de la main gauche). */
  private weapon(kind: Arm, angle: number, x: number, y: number, mirror = false): void {
    const a = mirror ? Math.PI - angle : angle;
    const i = ((Math.round((a / TAU) * STEPS) % STEPS) + STEPS) % STEPS;
    const w = WEAPONS[kind][i];
    const px = Math.round(CX + x);
    const py = Math.round(CY + y);
    const g = this.g;
    if (!mirror) {
      g.drawImage(this.sheet, w.x, w.y, WCELL, WCELL, px - WCELL / 2, py - WCELL / 2, WCELL, WCELL);
      return;
    }
    g.save();
    g.translate(px + 1, 0);
    g.scale(-1, 1);
    g.drawImage(this.sheet, w.x, w.y, WCELL, WCELL, -WCELL / 2, py - WCELL / 2, WCELL, WCELL);
    g.restore();
  }

  /** Un bras, de l'épaule au poignet. Quand la main est plus près que la longueur du bras, le coude
   * plie : vers le bas, ou vers l'extérieur (`out` : −1 à gauche, +1 à droite) si le bras est vertical. */
  private sleeve(from: number[], x: number, y: number, lift: number, out: number): void {
    const g = this.g;
    const x0 = CX + from[0];
    const y0 = CY + from[1] + lift;
    const x1 = CX + x;
    const y1 = CY + y;
    const d = Math.hypot(x1 - x0, y1 - y0);
    let ex = (x0 + x1) / 2;
    let ey = (y0 + y1) / 2;
    if (d > 0.5 && d < ARM) {
      const sag = (Math.sqrt(ARM * ARM - d * d) / 2) * 0.8;
      let nx = -(y1 - y0) / d;
      let ny = (x1 - x0) / d;
      if (ny < -0.2 || (Math.abs(ny) <= 0.2 && nx * out < 0)) {
        nx = -nx;
        ny = -ny;
      }
      ex += nx * sag;
      ey += ny * sag;
    }
    const pts: Pt[] = [];
    const line = (ax: number, ay: number, bx: number, by: number): void => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
      for (let i = 0; i <= n; i++) pts.push([Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n)]);
    };
    line(x0, y0, ex, ey);
    line(ex, ey, x1, y1);
    g.fillStyle = COL.outline;
    for (const [px, py] of pts) g.fillRect(px - 2, py - 2, 4, 4);
    g.fillStyle = COL.sleeve;
    for (const [px, py] of pts) g.fillRect(px - 1, py - 1, 2, 2);
    // Un filet plus clair sur le dessus de la manche, pour qu'elle se détache du manteau.
    g.fillStyle = COL.sleeveLight;
    for (const [px, py] of pts) g.fillRect(px - 1, py - 1, 1, 1);
  }

  /** Un poing : trois pixels de côté, cerné de sombre, comme sur les dessins d'origine. */
  private fist(x: number, y: number): void {
    const g = this.g;
    const px = Math.round(CX + x);
    const py = Math.round(CY + y);
    g.fillStyle = COL.outline;
    g.fillRect(px - 2, py - 1, 5, 3);
    g.fillRect(px - 1, py - 2, 3, 5);
    g.fillStyle = COL.skin;
    g.fillRect(px - 1, py - 1, 3, 3);
    g.fillStyle = COL.skinShade;
    g.fillRect(px, py + 1, 2, 1);
  }

  /** Éclair à la bouche d'un pistolet. */
  private flash(m: Pt, a: number): void {
    const g = this.g;
    const fx = Math.round(CX + m[0] + Math.cos(a) * 2.5);
    const fy = Math.round(CY + m[1] + Math.sin(a) * 2.5);
    g.fillStyle = '#ffb347';
    g.fillRect(fx - 2, fy - 1, 5, 3);
    g.fillRect(fx - 1, fy - 2, 3, 5);
    g.fillRect(Math.round(fx + Math.cos(a) * 4), Math.round(fy + Math.sin(a) * 4), 1, 1);
    g.fillStyle = '#fff6c8';
    g.fillRect(fx - 1, fy - 1, 3, 3);
  }

  /** Assemble l'image du héros pour l'état donné. */
  compose(h: HeroState): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SIZE, SIZE);
    const v = VIEWS[h.view];
    const p = this.pose(h);
    const f = p.frame;
    const aim = this.local(h.aim, h.face);
    const fired = p.guns && h.gunKick > KICK * 0.55 ? h.gunSide & 1 : -1;
    // Au repos, la lame accroche la lumière de temps à autre.
    const glint = (h.anim % 4.6) - 4.2;
    const shine = p.sword && !h.swing && !h.moving && !h.dashing && h.fall <= 0 && glint >= 0 ? glint / 0.4 : -1;

    // Une main (et ce qu'elle tient) passe derrière le corps quand elle est du côté du fond :
    // le pistolet du bras caché, ou la lame qui pointe au loin quand Cayenne nous tourne le dos.
    const behind = (i: number): boolean => {
      if (p.guns) return v.far[i];
      if (!p.sword || p.sword.hand !== i) return v.away;
      // (L'estocade reste devant : la lame pointée droit au fond disparaîtrait derrière la chevelure.)
      return v.away && Math.sin(this.sword) < 0.25 && h.swing?.kind !== 'thrust';
    };
    const item = (i: number): void => {
      const [x, y] = p.hands[i];
      const hy = y + p.oy;
      if (p.arms) this.sleeve([v.shoulders[i][0] + p.lean, v.shoulders[i][1]], x, hy, p.oy + p.lift, i ? 1 : -1);
      if (p.sword && p.sword.hand === i) {
        this.weapon(this.melee, this.sword, x, hy);
        if (shine >= 0) {
          // Un reflet glisse le long de la lame, de la garde à la pointe.
          const at = 3.5 + shine * 8;
          g.fillStyle = '#ffffff';
          g.fillRect(Math.round(CX + x + Math.cos(this.sword) * at), Math.round(CY + hy + Math.sin(this.sword) * at), 1, 1);
          g.fillRect(Math.round(CX + x + Math.cos(this.sword) * (at - 1)), Math.round(CY + hy + Math.sin(this.sword) * (at - 1)), 1, 1);
        }
      }
      if (p.drawn) this.fist(x, hy);
      if (p.guns) {
        const flipped = v.mirror === i;
        // Le kunaï qui vient de partir a quitté la main : elle reste vide un instant.
        const thrown = this.ranged === 'kunai' && fired === i;
        if (!thrown) this.weapon(this.ranged, p.guns[i], x, hy, flipped);
        if (fired === i && !thrown) this.flash(this.mouth([x, hy], aim, flipped), aim);
      }
    };

    const sh = v.sheath;
    const shy = sh.y + p.lift;
    const back: Arm = this.melee === 'sword' ? 'sheath' : this.melee;
    if (p.sheath && !sh.front) this.weapon(back, sh.a, sh.x, shy);
    for (const i of [0, 1]) if (behind(i)) item(i);
    g.drawImage(this.sheet, f.x, f.y, CELL, CELL, CX - FX, CY - FY + p.oy, CELL, CELL);
    if (p.sheath && sh.front) this.weapon(back, sh.a, sh.x, shy);
    if (p.sheath && sh.peek) {
      // Vu de face, seul le pommeau dépasse de l'épaule.
      g.save();
      g.beginPath();
      g.rect(CX + sh.peek[0], CY + sh.peek[1] + p.lift, sh.peek[2], sh.peek[3]);
      g.clip();
      this.weapon(back, sh.a, sh.x, shy);
      g.restore();
    }
    for (const i of [0, 1]) if (!behind(i)) item(i);
  }

  /** Dessine une image précise d'une animation (planche de sprites, cinématique). */
  bake(view: View, anim: Anim, index: number): void {
    const n = COUNTS[anim];
    const k = (index + 0.5) / n;
    const v = VIEWS[view];
    const h: HeroState = {
      x: 0, y: 0, vx: 0, vy: 0, face: 1, view, aim: v.aim, moving: false, dashing: false, dashX: 1, dashY: 0, anim: 0,
      swing: null, gunT: 0, gunSide: 0, gunKick: 0, cheerT: 0, hurtT: 0, fall: 0,
    };
    if (anim === 'idle') h.anim = (index + 0.5) / 3.2;
    else if (anim === 'run') {
      h.moving = true;
      h.vx = 90;
      h.anim = (index + 0.5) / RUN_RATE;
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
      h.gunKick = (anim === 'akimbo' ? index % 2 === 0 : index % 4 === 0) ? KICK : 0;
      if (anim === 'gunrun') {
        h.moving = true;
        h.vx = 70;
        h.anim = (index + 0.5) / RUN_RATE;
      }
    } else if (anim === 'hurt') h.hurtT = 0.8 - k * 0.3;
    else if (anim === 'cheer') {
      h.cheerT = 1;
      h.anim = (HOP.indexOf(index) + 0.5) / 9;
    } else h.fall = k;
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
    return { x: h.x + (h.face >= 0 ? this.tipX : -this.tipX), y: h.y + this.tipY };
  }
}
