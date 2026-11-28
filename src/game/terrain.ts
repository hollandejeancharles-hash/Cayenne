// Sol procédural d'un « chunk » : trois matières (terre du biome, chemin, bassin), chacune avec
// sa texture en pixel art, et des berges en relief. Tout se déduit des coordonnées et de la graine.
//
// Chemins et bassins sont décrits par une distance signée à leur bord, en pixels (positive à
// l'intérieur) : un chemin suit une ligne de niveau d'un bruit lent, à largeur à peu près
// constante ; un bassin est ce qui dépasse d'un seuil dans un autre bruit. Les bruits lents sont
// échantillonnés tous les quatre pixels puis interpolés : seize fois moins de calcul par chunk.

import { ctxOf, hexToRgb, makeCanvas } from '../core/pixel';
import { fbm2, hash2, valueNoise } from '../core/rng';

export type GroundStyle = 'grass' | 'earth' | 'ash' | 'stone' | 'snow' | 'void';
export type PathStyle = 'dirt' | 'paved';
export type PoolStyle = 'water' | 'ice' | 'embers' | 'crystal' | 'rift' | 'court';

export interface Look {
  ground: GroundStyle;
  path: PathStyle;
  pool: PoolStyle;
  /** Seuil du bruit des bassins : plus il est bas, plus ils couvrent de terrain. */
  wet: number;
  /** Nénuphars sur l'eau (sinon : pétales ou éclats de la couleur d'accent). */
  lily?: boolean;
}

export interface Palette {
  ground: string[];
  path: string[];
  pool: string[];
  edge: string;
  /** Couleur des veines lumineuses (braises, cristal, failles) et des petits éclats. */
  glow: string;
  accent: string;
}

/** Lieu à paver : le chemin s'y élargit en placette, les bassins s'en écartent. */
export interface Spot {
  x: number;
  y: number;
  r: number;
}

export interface Ground {
  canvas: HTMLCanvasElement;
  /** Calque lumineux (veines de braise, de cristal…), ou rien. */
  glow: HTMLCanvasElement | null;
  /** Distances signées au bord du chemin et du bassin, pour semer les décors. */
  path: Float32Array;
  pool: Float32Array;
  /** Côté et marge des deux tableaux ci-dessus. */
  n: number;
  m: number;
  /** Matière de chaque pixel du chunk : 0 terre, 1 chemin, 2 bassin. */
  mat: Uint8Array;
  /** Points d'un bassin lumineux d'où part de la lumière (x, y, x, y… dans le chunk). */
  lights: number[];
}

type RGB = number[];

const STEP = 4;
const M = 4;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PATH_SCALE = 210;
const POOL_SCALE = 150;

// Résultat du dernier appel à `plates` (évite d'allouer à chaque pixel).
let vEdge = 0;
let vId = 0;

/** Dallage irrégulier (cellules de Voronoï) : `vEdge` vaut 0 sur un joint et grandit vers le
 * cœur de la dalle ; `vId` identifie la dalle. */
function plates(wx: number, wy: number, s: number, seed: number): void {
  const gx = Math.floor(wx / s);
  const gy = Math.floor(wy / s);
  let d1 = 1e9;
  let d2 = 1e9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i;
      const cy = gy + j;
      const dx = (cx + 0.15 + hash2(cx, cy, seed) * 0.7) * s - wx;
      const dy = (cy + 0.15 + hash2(cx, cy, seed + 1) * 0.7) * s - wy;
      const d = dx * dx + dy * dy;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        vId = hash2(cx, cy, seed + 2);
      } else if (d < d2) d2 = d;
    }
  }
  vEdge = Math.sqrt(d2) - Math.sqrt(d1);
}

export class Terrain {
  private G: RGB[];
  private P: RGB[];
  private W: RGB[];
  private E: RGB;
  private glow: RGB;
  private accent: RGB;
  /** Couleur lumineuse du dernier pixel de bassin ombré, ou `null`. */
  private em: RGB | null = null;

  constructor(
    private seed: number,
    private look: Look,
    pal: Palette,
    private size: number,
    /** Point de départ de l'acte : placette, et pas de bassin autour. */
    private start: Spot,
  ) {
    this.G = pal.ground.map(hexToRgb);
    this.P = pal.path.map(hexToRgb);
    this.W = pal.pool.map(hexToRgb);
    this.E = hexToRgb(pal.edge);
    this.glow = hexToRgb(pal.glow);
    this.accent = hexToRgb(pal.accent);
  }

  /** Densité de la végétation au point donné : 0 dans une clairière, 1 au cœur d'un fourré. */
  thick(wx: number, wy: number): number {
    const t = (fbm2(wx / 230, wy / 230, this.seed + 131) - 0.36) / 0.34;
    return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  }

  /** Fabrique le sol du chunk (cx, cy). `spots` : lieux remarquables des environs. */
  build(cx: number, cy: number, spots: Spot[]): Ground {
    const { size, seed, look } = this;
    const n = size + 2 * M;
    const x0 = cx * size - M;
    const y0 = cy * size - M;

    // ── Bruits lents, sur une grille de 4 px (avec une case de marge pour les pentes) ──
    const gn = n / STEP + 3;
    const gridP = new Float32Array(gn * gn);
    const gridQ = new Float32Array(gn * gn);
    const gridT = new Float32Array(gn * gn);
    const gridW = new Float32Array(gn * gn);
    for (let j = 0; j < gn; j++) {
      const wy = y0 + (j - 1) * STEP;
      for (let i = 0; i < gn; i++) {
        const wx = x0 + (i - 1) * STEP;
        const k = j * gn + i;
        gridP[k] = fbm2(wx / PATH_SCALE, wy / PATH_SCALE, seed + 41);
        gridQ[k] = fbm2(wx / POOL_SCALE, wy / POOL_SCALE, seed + 83);
        // Deux bruits tournés l'un par rapport à l'autre : leur grille ne se devine plus.
        gridT[k] = valueNoise((wx * 0.8 - wy * 0.6) / 52, (wx * 0.6 + wy * 0.8) / 52, seed + 7) * 0.62 + valueNoise((wx * 0.47 + wy * 0.88) / 21, (wy * 0.47 - wx * 0.88) / 21, seed + 13) * 0.38;
        gridW[k] = valueNoise(wx / 70, wy / 70, seed + 59);
      }
    }
    const all = [this.start, ...spots];

    // ── Distances signées, pixel par pixel ──
    const dPath = new Float32Array(n * n);
    const dPool = new Float32Array(n * n);
    const tone = new Float32Array(n * n);
    const width = new Float32Array(n * n);
    for (let py = 0; py < n; py++) {
      const gy = py / STEP + 1;
      const j = Math.floor(gy);
      const ty = gy - j;
      const wy = y0 + py;
      for (let px = 0; px < n; px++) {
        const gx = px / STEP + 1;
        const i = Math.floor(gx);
        const tx = gx - i;
        const k = j * gn + i;
        const w00 = (1 - tx) * (1 - ty);
        const w10 = tx * (1 - ty);
        const w01 = (1 - tx) * ty;
        const w11 = tx * ty;
        const k1 = k + 1;
        const k2 = k + gn;
        const k3 = k2 + 1;
        const wx = x0 + px;
        const jit = valueNoise(wx / 6, wy / 6, seed + 5) - 0.5;
        const hw = 6 + 5 * (gridW[k] * w00 + gridW[k1] * w10 + gridW[k2] * w01 + gridW[k3] * w11);
        // Valeur et pente de chaque bruit lent : différences centrées sur la grille, interpolées.
        const p = gridP[k] * w00 + gridP[k1] * w10 + gridP[k2] * w01 + gridP[k3] * w11;
        const px1 = (gridP[k + 1] - gridP[k - 1]) * w00 + (gridP[k1 + 1] - gridP[k1 - 1]) * w10 + (gridP[k2 + 1] - gridP[k2 - 1]) * w01 + (gridP[k3 + 1] - gridP[k3 - 1]) * w11;
        const py1 = (gridP[k + gn] - gridP[k - gn]) * w00 + (gridP[k1 + gn] - gridP[k1 - gn]) * w10 + (gridP[k2 + gn] - gridP[k2 - gn]) * w01 + (gridP[k3 + gn] - gridP[k3 - gn]) * w11;
        let a = hw - Math.abs(p - 0.5) / Math.max(0.0017, Math.hypot(px1, py1) / (2 * STEP)) + jit * 2.6;
        const q = gridQ[k] * w00 + gridQ[k1] * w10 + gridQ[k2] * w01 + gridQ[k3] * w11;
        const qx1 = (gridQ[k + 1] - gridQ[k - 1]) * w00 + (gridQ[k1 + 1] - gridQ[k1 - 1]) * w10 + (gridQ[k2 + 1] - gridQ[k2 - 1]) * w01 + (gridQ[k3 + 1] - gridQ[k3 - 1]) * w11;
        const qy1 = (gridQ[k + gn] - gridQ[k - gn]) * w00 + (gridQ[k1 + gn] - gridQ[k1 - gn]) * w10 + (gridQ[k2 + gn] - gridQ[k2 - gn]) * w01 + (gridQ[k3 + gn] - gridQ[k3 - gn]) * w11;
        let b = (q - look.wet) / Math.max(0.002, Math.hypot(qx1, qy1) / (2 * STEP)) + jit * 3.4;
        // Lieux remarquables : une placette irrégulière, et pas d'eau à leurs pieds.
        for (const s of all) {
          const d = Math.hypot(wx - s.x, (wy - s.y) * 1.25);
          if (d > s.r + 60) continue;
          // (Le point de départ de l'acte écarte l'eau, mais n'a pas de placette.)
          if (s !== this.start) a = Math.max(a, s.r * 0.74 - d + jit * 7);
          b = Math.min(b, d - s.r - 16);
        }
        const o = py * n + px;
        dPath[o] = a;
        dPool[o] = b;
        tone[o] = gridT[k] * w00 + gridT[k1] * w10 + gridT[k2] * w01 + gridT[k3] * w11;
        width[o] = hw;
      }
    }

    // ── Couleur de chaque pixel ──
    const canvas = makeCanvas(size, size);
    const g = ctxOf(canvas);
    const img = g.createImageData(size, size);
    const data = img.data;
    const flush = look.pool === 'ice' || look.pool === 'court';
    const lit = look.pool === 'embers' || look.pool === 'crystal' || look.pool === 'rift';
    let glowImg: ImageData | null = null;
    let glowC: HTMLCanvasElement | null = null;
    if (lit) {
      glowC = makeCanvas(size, size);
      glowImg = ctxOf(glowC).createImageData(size, size);
    }
    const inPool = (o: number): boolean => dPool[o] > 0 && dPath[o] <= 0;
    const mat = new Uint8Array(size * size);
    let any = false;
    let i = 0;
    for (let py = 0; py < size; py++) {
      const wy = y0 + M + py;
      for (let px = 0; px < size; px++, i += 4) {
        const wx = x0 + M + px;
        const o = (py + M) * n + px + M;
        let c: RGB | null = null;
        this.em = null;
        if (dPath[o] > 0) {
          // Là où le chemin traverse un bassin, il devient un pont (matière 3 : des planches).
          const bridge = dPool[o] > 1.5 && !flush;
          mat[i >> 2] = bridge && this.look.path !== 'paved' ? 3 : 1;
          c = this.shadePath(wx, wy, dPath[o], width[o], bridge);
        } else if (dPool[o] > 0) {
          const d = dPool[o];
          mat[i >> 2] = 2;
          if (flush) c = this.shadePool(wx, wy, d, tone[o]);
          // Bassin en creux : la berge du haut se voit de face, celle du bas porte un liseré.
          else if (!inPool(o - n)) c = this.E;
          else if (!inPool(o - 2 * n)) c = this.E;
          else if (!inPool(o - 3 * n)) c = this.W[0];
          else if (!inPool(o - 1) || !inPool(o + 1)) c = this.E;
          else if (!inPool(o + n)) c = look.pool === 'water' ? this.W[3] : this.W[0];
          else c = this.shadePool(wx, wy, d, tone[o]);
        }
        if (!c) {
          // Lèvre claire au bord supérieur d'un bassin en creux, ombre au bord d'un chemin pavé.
          if (!flush && inPool(o + n) && dPath[o] <= 0) c = this.G[3];
          else c = this.shadeGround(wx, wy, tone[o]);
        }
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = 255;
        if (glowImg && this.em) {
          const e = this.em;
          glowImg.data[i] = e[0];
          glowImg.data[i + 1] = e[1];
          glowImg.data[i + 2] = e[2];
          glowImg.data[i + 3] = 150;
          any = true;
        }
      }
    }
    g.putImageData(img, 0, 0);
    if (glowC && glowImg && any) ctxOf(glowC).putImageData(glowImg, 0, 0);
    // Un bassin lumineux éclaire ses abords : un point de lumière tous les 40 pixels.
    const lights: number[] = [];
    if (lit) {
      for (let py = 20; py < size; py += 40) {
        for (let px = 20; px < size; px += 40) if (mat[py * size + px] === 2) lights.push(px, py);
      }
    }
    return { canvas, glow: any ? glowC : null, path: dPath, pool: dPool, n, m: M, mat, lights };
  }

  /** Terre du biome : de grandes plages de trois ou quatre tons, puis sa texture propre. */
  private shadeGround(wx: number, wy: number, t: number): RGB {
    const { G, seed } = this;
    // Deux tons dominent ; le plus sombre et le plus clair restent rares. La frontière entre
    // deux plages est tramée sur quelques pixels, pas davantage.
    const tt = t + (BAYER[((wy & 3) << 2) | (wx & 3)] / 16 - 0.5) * 0.075;
    const idx = tt < 0.27 ? 0 : tt < 0.54 ? 1 : tt < 0.83 ? 2 : 3;
    const up = G[idx < 3 ? idx + 1 : 3];
    const down = G[idx > 0 ? idx - 1 : 0];
    switch (this.look.ground) {
      case 'grass': {
        // Brins d'herbe : petits traits clairs, pied sombre, plus serrés là où l'herbe est claire.
        const bx = Math.floor(wx / 5);
        const by = Math.floor(wy / 4);
        const h = hash2(bx, by, seed + 202);
        if (h < 0.12 + t * 0.26) {
          const lx = wx - bx * 5 - Math.floor(hash2(bx, by, seed + 203) * 4);
          const ly = wy - by * 4;
          if (lx === 0 && ly < 2) return up;
          if (lx === 1 && ly === 0 && h < 0.09) return up;
          if (lx === 0 && ly === 2) return down;
        }
        break;
      }
      case 'earth': {
        // Cailloux : deux pixels clairs, leur ombre dessous.
        const bx = Math.floor(wx / 9);
        const by = Math.floor(wy / 7);
        const h = hash2(bx, by, seed + 202);
        if (h < 0.2) {
          const lx = wx - bx * 9 - Math.floor(hash2(bx, by, seed + 203) * 6);
          const ly = wy - by * 7 - Math.floor(hash2(bx, by, seed + 204) * 4);
          if (ly === 0 && (lx === 0 || lx === 1)) return up;
          if (ly === 1 && (lx === 0 || lx === 1)) return down;
        }
        break;
      }
      case 'ash': {
        // Terre craquelée par plaques, flocons de cendre ailleurs.
        if (t > 0.46 && t < 0.74) {
          plates(wx, wy, 14, seed + 210);
          if (vEdge < 0.8) return G[0];
        } else if (hash2(wx, wy, seed + 205) < 0.018) return up;
        break;
      }
      case 'stone': {
        // Dalles de roche : joints sombres, chaque dalle a son ton, poussière de cristal.
        plates(wx, wy, 24, seed + 210);
        if (vEdge < 0.8) return down;
        if (hash2(wx, wy, seed + 205) < 0.004) return this.accent;
        return vId > 0.84 ? up : G[idx];
      }
      case 'snow': {
        // Congères : de longues traînées claires couchées par le vent, et des paillettes.
        if (hash2(wx, wy, seed + 205) < 0.005) return this.accent;
        if (valueNoise((wx + wy * 0.45) / 30, (wy - wx * 0.45) / 7, seed + 9) > 0.74) return up;
        break;
      }
      case 'void': {
        // Poussière d'étoiles, et par endroits de fines veines.
        if (hash2(wx, wy, seed + 205) < 0.005) return this.accent;
        if (t > 0.56) {
          plates(wx, wy, 23, seed + 210);
          if (vEdge < 0.75) return up;
        }
        break;
      }
    }
    return G[idx];
  }

  /** Chemin : terre battue semée de cailloux, ou dalles disjointes. `null` : le sol y affleure. */
  private shadePath(wx: number, wy: number, d: number, hw: number, bridge: boolean): RGB | null {
    const { P, seed } = this;
    if (bridge && this.look.path !== 'paved') {
      // Pont de planches : lisses sombres sur les bords, joints entre les planches.
      if (d < 1.6) return PLANK[0];
      if (d < 2.6) return PLANK[3];
      const row = Math.floor(wy / 4);
      if (wy - row * 4 === 0) return PLANK[0];
      const h = hash2(row, Math.floor(wx / 23), seed + 26);
      if (hash2(wx, row, seed + 27) < 0.06) return PLANK[0];
      return PLANK[h < 0.35 ? 1 : 2];
    }
    if (this.look.path === 'paved') {
      const row = Math.floor(wy / 7);
      const off = (row & 1) * 5 + Math.floor(hash2(row, 7, seed + 21) * 3);
      const col = Math.floor((wx + off) / 11);
      const lx = wx + off - col * 11;
      const ly = wy - row * 7;
      const h = hash2(col, row, seed + 22);
      // Au bord, des dalles manquent : la route est ancienne (sauf sur un pont).
      if (d < 4.5 && h < 0.42 && !bridge) return null;
      if (lx === 0 || ly === 0) return P[0];
      const tone = 1 + Math.floor(h * 2.4);
      if (h > 0.92 && (lx === ly + 2 || lx === ly + 3)) return P[0];
      if (ly === 1 && tone < 3) return P[tone + 1];
      return P[tone];
    }
    if (d < 1.2) return P[0];
    const bx = Math.floor(wx / 8);
    const by = Math.floor(wy / 6);
    const h = hash2(bx, by, seed + 23);
    if (h < 0.2 && d > 2.5) {
      const lx = wx - bx * 8 - Math.floor(hash2(bx, by, seed + 24) * 5);
      const ly = wy - by * 6 - Math.floor(hash2(bx, by, seed + 25) * 3);
      if (ly === 0 && (lx === 0 || lx === 1)) return P[3];
      if (ly === 1 && (lx === 0 || lx === 1)) return P[0];
    }
    // Plus clair au milieu, là où l'on marche ; des plaques plus claires encore çà et là.
    const c = d / hw;
    const patch = valueNoise(wx / 9, wy / 9, seed + 11);
    if (c > 0.45 && patch > 0.7) return P[3];
    if (c < 0.3 || patch < 0.24) return P[1];
    return P[2];
  }

  /** Bassin : eau, glace, braises, cristal, faille ou cour dallée. `d` : distance à la berge. */
  private shadePool(wx: number, wy: number, d: number, t: number): RGB {
    const { W, seed } = this;
    const h = hash2(wx, wy, seed + 31);
    switch (this.look.pool) {
      case 'water': {
        const idx = d < 7 ? 2 : d < 18 ? 1 : 0;
        if (this.look.lily) {
          const bx = Math.floor(wx / 24);
          const by = Math.floor(wy / 18);
          if (hash2(bx, by, seed + 32) < 0.26 && d > 5) {
            const lx = wx - bx * 24 - Math.floor(hash2(bx, by, seed + 33) * 19);
            const ly = wy - by * 18 - Math.floor(hash2(bx, by, seed + 34) * 15);
            if (lx >= 0 && lx < 3 && ly >= 0 && ly < 2) return lx === 1 && ly === 0 ? LILY_HI : LILY;
            if (lx >= 0 && lx < 3 && ly === 2) return W[0];
          }
        } else if (h < 0.006 && d > 3) return this.accent;
        // Rides : de courts traits horizontaux plus clairs.
        const bx = Math.floor(wx / 14);
        const by = Math.floor(wy / 6);
        const r = hash2(bx, by, seed + 35);
        if (r < 0.3 && d > 3.5) {
          const lx = wx - bx * 14 - Math.floor(hash2(bx, by, seed + 36) * 8);
          const ly = wy - by * 6 - Math.floor(hash2(bx, by, seed + 37) * 5);
          if (ly === 0 && lx >= 0 && lx < 3 + r * 10) return W[idx + 1];
        }
        return W[idx];
      }
      case 'ice': {
        if (d < 1.6) return W[3];
        plates(wx, wy, 21, seed + 38);
        if (vEdge < 0.7 && vId < 0.45) return W[0];
        // Reflets en biais.
        const s = (((wx + wy * 0.6 + valueNoise(wx / 40, wy / 40, seed + 39) * 30) % 27) + 27) % 27;
        if (s < 2) return W[3];
        if (s < 5) return W[2];
        return h < 0.004 ? this.accent : W[1];
      }
      case 'embers': {
        // Croûte sombre fendue : les fissures rougeoient, plus chaudes au cœur.
        plates(wx, wy, 11, seed + 38);
        if (vEdge < 1.1) {
          const c = d < 4 ? W[2] : d < 10 ? W[3] : EMBER_HOT;
          this.em = c;
          return c;
        }
        return vId < 0.5 ? W[0] : W[1];
      }
      case 'crystal': {
        plates(wx, wy, 16, seed + 38);
        if (vEdge < 0.9) {
          this.em = this.glow;
          return this.glow;
        }
        if (h < 0.008) {
          this.em = this.accent;
          return this.accent;
        }
        return vId < 0.35 ? W[0] : vId > 0.8 ? W[2] : W[1];
      }
      case 'rift': {
        plates(wx, wy, 19, seed + 38);
        if (vEdge < 0.8) {
          this.em = this.glow;
          return this.glow;
        }
        if (h < 0.007) return this.accent;
        return vId < 0.6 ? W[0] : W[1];
      }
      default: {
        // Cour dallée : bordure de pierres claires, damier usé au centre.
        if (d < 3.2) return Math.floor(wx / 6 + wy / 6) & 1 ? W[3] : W[2];
        if (d < 4.2) return W[0];
        const cx = Math.floor(wx / 8);
        const cy = Math.floor(wy / 8);
        if (wx - cx * 8 === 0 || wy - cy * 8 === 0) return W[0];
        if (t > 0.62 && hash2(cx, cy, seed + 40) < 0.5) return W[0];
        return (cx + cy) & 1 ? W[2] : W[1];
      }
    }
  }
}

const PLANK: RGB[] = [
  [43, 28, 26],
  [88, 60, 44],
  [116, 82, 56],
  [150, 112, 76],
];
const LILY: RGB = [47, 106, 58];
const LILY_HI: RGB = [112, 178, 96];
const EMBER_HOT: RGB = [255, 210, 122];
