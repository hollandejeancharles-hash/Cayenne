// Portrait de Cayenne pour les dialogues : un buste en pixel art peint par couches
// (cheveux, visage, mèches, écharpe, manteau), avec une expression par humeur.

import { OUTLINE, ctxOf, makeCanvas, mix } from '../core/pixel';

export type Mood = 'calm' | 'fierce' | 'smile' | 'surprised' | 'hurt' | 'sad';
export const MOODS: Mood[] = ['calm', 'fierce', 'smile', 'surprised', 'hurt', 'sad'];

export const PORTRAIT_W = 48;
export const PORTRAIT_H = 56;
const W = PORTRAIT_W;
const H = PORTRAIT_H;

type Pt = [number, number];

const C = {
  hairDeep: '#0f5a3a',
  hairDark: '#167a4c',
  hair: '#2fc474',
  hairLight: '#96f5a8',
  skin: '#ffdfc4',
  skinShade: '#e8a686',
  skinDeep: '#c9806a',
  blush: '#f7b09a',
  white: '#fff7ef',
  irisDark: '#7d0f2c',
  iris: '#e8334a',
  irisLight: '#ff8a7a',
  pupil: '#2a0612',
  coatDark: '#231c40',
  coat: '#3b3369',
  coatLight: '#5a50a0',
  gold: '#ffc857',
  scarf: '#e8334a',
  scarfDark: '#a51d3d',
  scarfLight: '#ff7a8a',
};

/** Toile de travail : une couleur et une région par pixel (les frontières de régions sont ombrées). */
class Painter {
  col: (string | null)[] = new Array(W * H).fill(null);
  reg: number[] = new Array(W * H).fill(0);

  at(x: number, y: number): string | null {
    return x < 0 || y < 0 || x >= W || y >= H ? null : this.col[y * W + x];
  }

  region(x: number, y: number): number {
    return x < 0 || y < 0 || x >= W || y >= H ? 0 : this.reg[y * W + x];
  }

  px(x: number, y: number, c: string, region?: number): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.col[y * W + x] = c;
    if (region !== undefined) this.reg[y * W + x] = region;
  }

  /** Ligne horizontale de x0 à x1 inclus. */
  row(x0: number, x1: number, y: number, c: string, region?: number): void {
    for (let x = x0; x <= x1; x++) this.px(x, y, c, region);
  }

  /** Polygone plein ; `only` limite la peinture à une région (ombres, reflets). */
  poly(pts: Pt[], c: string, region: number, only?: number): void {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (only !== undefined && this.reg[y * W + x] !== only) continue;
        let inside = false;
        const px = x + 0.5;
        const py = y + 0.5;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.px(x, y, c, only === undefined ? region : undefined);
      }
    }
  }

  /** Trait d'un pixel (ou `w` pixels de haut), limité à une région. */
  line(a: Pt, b: Pt, c: string, only: number, w: number): void {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(a[0] + ((b[0] - a[0]) * i) / n);
      const y = Math.round(a[1] + ((b[1] - a[1]) * i) / n);
      for (let k = 0; k < w; k++) if (this.region(x, y + k) === only) this.px(x, y + k, c);
    }
  }

  /** Motif en caractères posé tel quel (yeux, bouche) ; `flip` le retourne. */
  stamp(rows: string[], x0: number, y0: number, pal: Record<string, string>, flip = false): void {
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) {
        const ch = r[flip ? r.length - 1 - i : i];
        if (ch !== '.') this.px(x0 + i, y0 + j, pal[ch], 9);
      }
    });
  }

  toCanvas(): HTMLCanvasElement {
    const c = makeCanvas(W, H);
    const g = ctxOf(c);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const col = this.col[y * W + x];
        if (!col) {
          // Contour extérieur
          if (this.at(x - 1, y) || this.at(x + 1, y) || this.at(x, y - 1) || this.at(x, y + 1)) {
            g.fillStyle = OUTLINE;
            g.fillRect(x, y, 1, 1);
          }
          continue;
        }
        // Frontière entre deux régions : un trait sombre du côté le plus bas / le plus à droite.
        const r = this.reg[y * W + x];
        const edge = r !== 9 && ((this.region(x + 1, y) > r && this.region(x + 1, y) !== 9) || (this.region(x, y + 1) > r && this.region(x, y + 1) !== 9) || (this.region(x - 1, y) > r && this.region(x - 1, y) !== 9));
        g.fillStyle = edge ? mix(col, OUTLINE, 0.55) : col;
        g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }
}

const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [W - x, y] as Pt);

// Régions, de l'arrière vers l'avant.
const R = { back: 1, coat: 2, neck: 3, scarf: 4, face: 5, hair: 6 };

const EYE_PAL = { o: OUTLINE, W: C.white, e: C.irisDark, r: C.iris, l: C.irisLight, p: C.pupil, h: '#ffffff', s: C.skinShade, k: C.skin };

/** Œil gauche à l'image (le coin externe est à gauche) ; l'autre est son miroir. */
const EYES: Record<string, string[]> = {
  open: ['.oooooo.', 'oWeeeeW.', 'oWhhreW.', '.WhpprW.', '.WrpprW.', '.WlrlhW.', '..ssss..'],
  narrow: ['........', '.oooooo.', 'oWeeeeW.', '.WhrprW.', '.WlrrlW.', '..ssss..', '........'],
  wide: ['.oooooo.', 'oWWWWWW.', 'oWWerWW.', '.WWhpWW.', '.WWrrWW.', '.WWWWWW.', '..ssss..'],
  low: ['........', '.oooooo.', 'oWeeeeW.', '.WerreW.', '.WhpprW.', '.WlpprW.', '..ssss..'],
  happy: ['........', '........', '........', '..oooo..', '.o....o.', '........', '........'],
  wince: ['........', '.oo.....', '...oo...', '.....oo.', '...oo...', '.oo.....', '........'],
};

interface Look {
  eyes: [string, string];
  /** Sourcils : extrémité externe puis interne (hauteur relative). */
  brow: [number, number];
  mouth: string[];
  blush?: boolean;
  sweat?: boolean;
}

const MOUTH_PAL = { m: C.skinDeep, d: '#7a2a35', t: C.white, o: OUTLINE };

const LOOKS: Record<Mood, Look> = {
  calm: { eyes: ['open', 'open'], brow: [0, 0], mouth: ['.mmm.'] },
  fierce: { eyes: ['narrow', 'narrow'], brow: [-1, 2], mouth: ['.mmmm', 'm....'] },
  smile: { eyes: ['happy', 'happy'], brow: [0, -1], mouth: ['m...m', '.mmm.'], blush: true },
  surprised: { eyes: ['wide', 'wide'], brow: [-2, -2], mouth: ['.dd.', '.dd.'] },
  hurt: { eyes: ['wince', 'narrow'], brow: [-1, 1], mouth: ['ooooo', 'ottto', '.ooo.'], sweat: true },
  sad: { eyes: ['low', 'low'], brow: [1, -1], mouth: ['.mmm.', 'm...m'] },
};

function paint(mood: Mood): HTMLCanvasElement {
  const p = new Painter();
  const look = LOOKS[mood];

  // ── Chevelure arrière : mi-longue, pointes en épis sous la mâchoire ──
  p.poly(
    [
      [14, 6], [19, 3], [26, 2], [32, 4], [37, 8], [40, 14], [42, 22], [42, 30], [44, 36], [45, 43], [42, 40], [42, 47], [38, 43], [37, 48],
      [31, 46], [17, 46], [12, 47], [11, 43], [8, 46], [7, 40], [4, 42], [5, 34], [6, 28], [6, 22], [8, 14], [10, 9],
    ],
    C.hairDark,
    R.back,
  );
  // Mèches sombres dans la masse
  p.poly([[7, 30], [9, 30], [8, 44], [6, 40]], C.hairDeep, 0, R.back);
  p.poly([[40, 30], [42, 31], [43, 40], [41, 44]], C.hairDeep, 0, R.back);

  // ── Manteau : épaules, revers plus clairs, liseré doré ──
  p.poly([[1, 56], [3, 50], [11, 46], [19, 44], [29, 44], [37, 46], [45, 50], [47, 56]], C.coatDark, R.coat);
  p.poly([[13, 47], [20, 45], [24, 56], [15, 56]], C.coat, 0, R.coat);
  p.poly(mirror([[13, 47], [20, 45], [24, 56], [15, 56]]), C.coat, 0, R.coat);
  p.poly([[3, 51], [10, 47], [11, 49], [5, 53]], C.coatLight, 0, R.coat);
  p.poly(mirror([[3, 51], [10, 47], [11, 49], [5, 53]]), C.coatLight, 0, R.coat);
  for (let i = 0; i <= 9; i++) {
    const x = Math.round(20 + (i * 4) / 9);
    if (p.region(x, 47 + i) === R.coat) p.px(x, 47 + i, C.gold);
    if (p.region(W - 1 - x, 47 + i) === R.coat) p.px(W - 1 - x, 47 + i, C.gold);
  }

  // ── Cou ──
  p.poly([[20, 40], [28, 40], [28, 47], [20, 47]], C.skinShade, R.neck);

  // ── Écharpe piment : un tour de cou, un pan qui file dans le vent ──
  p.poly([[30, 45], [38, 40], [44, 35], [47, 37], [46, 41], [41, 45], [35, 49]], C.scarf, R.scarf);
  p.poly([[33, 46], [39, 42], [45, 38], [46, 41], [41, 45], [35, 49]], C.scarfDark, 0, R.scarf);
  p.poly([[15, 44], [33, 44], [35, 48], [31, 52], [17, 52], [13, 48]], C.scarf, R.scarf);
  p.poly([[13, 49], [35, 49], [31, 52], [17, 52]], C.scarfDark, 0, R.scarf);
  p.row(17, 25, 45, C.scarfLight);
  p.line([27, 46], [30, 49], C.scarfDark, R.scarf, 1);
  p.row(40, 43, 38, C.scarfLight);

  // ── Visage : joues pleines, menton fin ──
  p.poly([[12, 20], [36, 20], [37, 28], [36, 34], [32, 39], [27, 43], [21, 43], [16, 39], [12, 34], [11, 28]], C.skin, R.face);
  // Ombre de la mâchoire et du côté
  p.poly([[11, 28], [13, 28], [14, 35], [18, 40], [22, 43], [21, 43], [16, 39], [12, 34]], C.skinShade, 0, R.face);
  p.px(25, 37, C.skinShade); // nez
  p.px(24, 38, C.skinShade);

  // ── Frange : cinq épis, celui du milieu descend entre les yeux ──
  const fringe: Pt[] = [
    [9, 23], [10, 14], [15, 8], [24, 5], [33, 8], [38, 14], [39, 23],
    [37, 27], [34, 22], [31, 26], [28, 21], [24, 31], [21, 22], [18, 26], [15, 21], [12, 27],
  ];
  p.poly(fringe, C.hair, R.hair);
  // Mèches qui encadrent le visage
  const lock: Pt[] = [[8, 20], [13, 20], [13, 29], [12, 37], [10, 43], [9, 36], [7, 29]];
  p.poly(lock, C.hair, R.hair);
  p.poly(mirror(lock), C.hair, R.hair);

  // Reflet en zigzag sur le dessus, ombre sous les épis
  const zig: Pt[] = [[13, 14], [16, 12], [19, 14], [22, 12], [25, 14], [28, 12], [31, 14], [34, 12]];
  for (let i = 0; i < zig.length - 1; i++) p.line(zig[i], zig[i + 1], C.hairLight, R.hair, 2);
  p.row(20, 27, 6, C.hairLight);
  // Séparation des épis : un trait sombre remonte de chaque creux vers le sommet du crâne
  for (const [a, b] of [[[34, 22], [32, 16]], [[28, 21], [27, 16]], [[21, 22], [22, 16]], [[15, 21], [17, 16]]] as [Pt, Pt][]) p.line(a, b, C.hairDark, R.hair, 1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (p.region(x, y) !== R.hair) continue;
      // Dessous des mèches
      if (p.region(x, y + 1) !== R.hair && p.region(x, y + 1) !== 0) p.px(x, y, C.hairDark);
      else if (p.region(x, y + 2) !== R.hair && p.region(x, y + 2) !== 0 && p.at(x, y) === C.hair && (x + y) % 2 === 0) p.px(x, y, C.hairDark);
    }
  }
  // Ombre portée de la frange sur le front
  for (let y = 1; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (p.region(x, y) === R.face && p.region(x, y - 1) === R.hair) p.px(x, y, C.skinShade);
    }
  }
  // Côté gauche des mèches dans l'ombre
  p.poly([[8, 22], [10, 22], [10, 40], [9, 36], [7, 29]], C.hairDark, 0, R.hair);
  p.poly(mirror([[8, 22], [9, 22], [9, 40], [8, 36], [7, 29]]), C.hairDark, 0, R.hair);

  // ── Yeux, sourcils, bouche ──
  const ey = 28;
  p.stamp(EYES[look.eyes[0]], 14, ey, EYE_PAL);
  p.stamp(EYES[look.eyes[1]], 26, ey, EYE_PAL, true);
  const brow = (x0: number, dir: number) => {
    for (let i = 0; i < 6; i++) {
      const y = ey - 3 + Math.round(look.brow[0] + ((look.brow[1] - look.brow[0]) * i) / 5);
      p.px(x0 + dir * i, y, '#0b3d2a', 9);
    }
  };
  brow(15, 1);
  brow(32, -1);
  p.stamp(look.mouth, 24 - Math.floor(look.mouth[0].length / 2), 40, MOUTH_PAL);
  if (look.blush) {
    p.row(14, 17, 36, C.blush);
    p.row(30, 33, 36, C.blush);
  }
  if (look.sweat) {
    p.px(35, 24, '#bfe9ff', 9);
    p.px(35, 25, '#8ad8ff', 9);
    p.px(36, 25, '#8ad8ff', 9);
    p.px(35, 26, '#8ad8ff', 9);
  }
  return p.toCanvas();
}

const cache = new Map<Mood, HTMLCanvasElement>();

/** Buste de Cayenne (48 × 56) pour l'humeur demandée. */
export function portrait(mood: Mood): HTMLCanvasElement {
  let c = cache.get(mood);
  if (!c) {
    c = paint(mood);
    cache.set(mood, c);
  }
  return c;
}
