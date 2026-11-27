// Monde infini : le sol et les décors de chaque « chunk » sont déduits de ses
// coordonnées et de la graine de l'acte. Rien n'est stocké, tout se régénère à l'identique.

import { fbm2, hash2, valueNoise } from '../core/rng';
import { ctxOf, hexToRgb, hueShift, makeCanvas, type Sprite } from '../core/pixel';
import type { Art, DecorPalette, DecorSet } from './art';

export interface Biome {
  name: string;
  kanji: string;
  ground: string[]; // 4 teintes, sombre → clair
  alt: string[]; // second matériau (chemins, dalles, braises)
  edge: string;
  tuft: string;
  flowers: string[];
  ambient: string; // couleur multipliée sur la scène
  fog: string;
  mote: string;
  moteKind: 'firefly' | 'petal' | 'ember' | 'dust';
  playerLight: string;
  decor: DecorPalette;
  density: number;
  /** Poids des décors : tree, bush, rock, crystal, pillar, shroom, bones */
  weights: number[];
}

const BASE_BIOMES: Biome[] = [
  {
    name: 'Forêt de Jade',
    kanji: '翠',
    ground: ['#12332c', '#184236', '#1f5443', '#2a6b52'],
    alt: ['#3a2f33', '#4a3b3a', '#5b4942', '#6d584c'],
    edge: '#0d2620',
    tuft: '#4fb86a',
    flowers: ['#ffd6e7', '#ffe9a8', '#bfe9ff'],
    ambient: '#8088c4',
    fog: '#3a6f8a',
    mote: '#d4ff8a',
    moteKind: 'firefly',
    playerLight: '#fff0d0',
    decor: {
      canopy: ['#0f4a3a', '#1c7a55', '#46c47c'],
      bark: ['#2a1c24', '#4a3230'],
      rock: ['#3d4558', '#66708a', '#97a2ba'],
      crystal: ['#1c7a8a', '#3fd0d8', '#b8fff4'],
      bush: ['#145040', '#23875c', '#58d088'],
      flower: '#ffd6e7',
      glow: '#7dffd0',
      deadTrees: false,
    },
    density: 0.2,
    weights: [6, 3, 2, 0, 0, 1.2, 0],
  },
  {
    name: 'Ruines Écarlates',
    kanji: '紅',
    ground: ['#33222a', '#432c30', '#553938', '#684842'],
    alt: ['#3c3a4c', '#4c4a5e', '#5e5c72', '#727088'],
    edge: '#24171e',
    tuft: '#c9783f',
    flowers: ['#ff8a5c', '#ffd27a', '#ff5a7a'],
    ambient: '#b48aa6',
    fog: '#8a3a4a',
    mote: '#ff7a4a',
    moteKind: 'petal',
    playerLight: '#fff0d0',
    decor: {
      canopy: ['#7a1f33', '#c8383c', '#f47a4a'],
      bark: ['#2a1820', '#4a2c2c'],
      rock: ['#45435a', '#6e6c86', '#a09eb8'],
      crystal: ['#8a2a4a', '#f0567a', '#ffc4d0'],
      bush: ['#8a3a2a', '#d0703a', '#f4b060'],
      flower: '#ffe9a8',
      glow: '#ffb347',
      deadTrees: false,
    },
    density: 0.19,
    weights: [4, 2, 2, 0, 3, 0, 0],
  },
  {
    name: 'Désert de Cendre',
    kanji: '灰',
    ground: ['#27232c', '#342f38', '#433d45', '#544c53'],
    alt: ['#3a171a', '#5a221e', '#7c2e22', '#a43f26'],
    edge: '#1a161e',
    tuft: '#7a6f78',
    flowers: ['#ff8a3c', '#ffc457', '#ff5a3c'],
    ambient: '#a47a78',
    fog: '#a04a2a',
    mote: '#ff8a3c',
    moteKind: 'ember',
    playerLight: '#ffe6c0',
    decor: {
      canopy: ['#2a2228', '#3a3036', '#4a4046'],
      bark: ['#1c1418', '#3a2c30'],
      rock: ['#2e2a34', '#4c4652', '#77707c'],
      crystal: ['#a43a1c', '#ff7a3c', '#ffe0a0'],
      bush: ['#3a2c30', '#5a4448', '#7a6468'],
      flower: '#ff8a3c',
      glow: '#ff7a3c',
      deadTrees: true,
    },
    density: 0.16,
    weights: [4, 1, 4, 0.8, 0, 0, 2.5],
  },
  {
    name: 'Cavernes de Cristal',
    kanji: '晶',
    ground: ['#121838', '#19224e', '#222e66', '#2c3b80'],
    alt: ['#1e1436', '#2b1c4c', '#3a2664', '#4a307c'],
    edge: '#0c1028',
    tuft: '#5a7ae0',
    flowers: ['#8af0ff', '#c4a0ff', '#ffffff'],
    ambient: '#6068b4',
    fog: '#2a3a9a',
    mote: '#8af0ff',
    moteKind: 'dust',
    playerLight: '#e0f0ff',
    decor: {
      canopy: ['#1c2a6a', '#3450a8', '#6a8ae8'],
      bark: ['#14122a', '#2a2850'],
      rock: ['#252a52', '#3f477c', '#6a74b0'],
      crystal: ['#1c6a9a', '#4ad8f0', '#d0ffff'],
      bush: ['#2a2a7a', '#4a50b8', '#8a90f0'],
      flower: '#8af0ff',
      glow: '#8af0ff',
      deadTrees: false,
    },
    density: 0.2,
    weights: [0, 1, 4, 5, 0.5, 2, 0],
  },
  {
    name: 'Néant Épicé',
    kanji: '虚',
    ground: ['#140a20', '#1e0f30', '#2a1540', '#371b52'],
    alt: ['#300f28', '#451536', '#5c1b44', '#782254'],
    edge: '#0c0614',
    tuft: '#a04ad0',
    flowers: ['#ff5ad0', '#ffc457', '#8af0ff'],
    ambient: '#7a5aa6',
    fog: '#6a1f6a',
    mote: '#ff7ae0',
    moteKind: 'dust',
    playerLight: '#ffe0f4',
    decor: {
      canopy: ['#3a1050', '#7a2a9a', '#d05af0'],
      bark: ['#180a20', '#34183e'],
      rock: ['#2c1a3e', '#4c2e66', '#7c5a9a'],
      crystal: ['#8a1c6a', '#ff5ad0', '#ffd0f4'],
      bush: ['#4a1460', '#8a2ab0', '#d070f0'],
      flower: '#ffc457',
      glow: '#ff7ae0',
      deadTrees: true,
    },
    density: 0.18,
    weights: [3, 1, 2, 3, 2, 1, 1],
  },
];

const ECHO = ['', ' · Écho', ' · Abîme', ' · Zénith', ' · Éternité'];

/** Biome de l'acte n (1, 2, 3…) : les cinq de base, puis des échos recolorés à l'infini. */
export function biomeForAct(act: number): Biome {
  const base = BASE_BIOMES[(act - 1) % BASE_BIOMES.length];
  const cycle = Math.floor((act - 1) / BASE_BIOMES.length);
  if (cycle === 0) return base;
  const deg = cycle * 47;
  const sh = (c: string) => hueShift(c, deg);
  const tri = (t: [string, string, string]): [string, string, string] => [sh(t[0]), sh(t[1]), sh(t[2])];
  return {
    ...base,
    name: base.name + (ECHO[cycle] ?? ` · Écho ${cycle}`),
    ground: base.ground.map(sh),
    alt: base.alt.map(sh),
    edge: sh(base.edge),
    tuft: sh(base.tuft),
    ambient: sh(base.ambient),
    fog: sh(base.fog),
    mote: sh(base.mote),
    decor: {
      ...base.decor,
      canopy: tri(base.decor.canopy),
      rock: tri(base.decor.rock),
      crystal: tri(base.decor.crystal),
      bush: tri(base.decor.bush),
      glow: sh(base.decor.glow),
    },
  };
}

export interface Decor {
  x: number;
  y: number;
  spr: Sprite;
  /** Rayon de collision au pied (0 = traversable). */
  solid: number;
  /** Demi-écart des deux piliers d'un torii. */
  posts?: number;
  light?: { r: number; color: string; dy: number; i: number };
  flip: boolean;
}

interface Chunk {
  canvas: HTMLCanvasElement;
  decor: Decor[];
}

export const CHUNK = 256;
const CELL = 32;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const ALT_T = 0.6;

export class World {
  biome: Biome = BASE_BIOMES[0];
  seed = 1;
  private clearX = 0;
  private clearY = 0;
  private chunks = new Map<string, Chunk>();
  private set!: DecorSet;
  private gRGB: number[][] = [];
  private aRGB: number[][] = [];
  private eRGB: number[] = [0, 0, 0];

  constructor(private art: Art) {
    this.setBiome(BASE_BIOMES[0], 1, 0, 0);
  }

  /** Change d'acte : nouvelle graine, nouvelle palette, clairière autour du joueur. */
  setBiome(b: Biome, seed: number, cx: number, cy: number): void {
    this.biome = b;
    this.seed = seed;
    this.clearX = cx;
    this.clearY = cy;
    this.chunks.clear();
    this.set = this.art.decor(b.decor, seed);
    this.gRGB = b.ground.map(hexToRgb);
    this.aRGB = b.alt.map(hexToRgb);
    this.eRGB = hexToRgb(b.edge);
  }

  private material(wx: number, wy: number): number {
    return fbm2(wx / 120, wy / 120, this.seed);
  }

  private chunk(cx: number, cy: number): Chunk {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (!c) {
      c = this.generate(cx, cy);
      this.chunks.set(key, c);
      if (this.chunks.size > 64) {
        // Purge simple : on oublie les plus anciens (ils se régénèrent à l'identique).
        const it = this.chunks.keys();
        for (let i = 0; i < 16; i++) this.chunks.delete(it.next().value as string);
      }
    }
    return c;
  }

  private generate(cx: number, cy: number): Chunk {
    const { seed, biome } = this;
    const canvas = makeCanvas(CHUNK, CHUNK);
    const g = ctxOf(canvas);
    const img = g.createImageData(CHUNK, CHUNK);
    const data = img.data;
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    let i = 0;
    for (let py = 0; py < CHUNK; py++) {
      const wy = y0 + py;
      for (let px = 0; px < CHUNK; px++) {
        const wx = x0 + px;
        const m = this.material(wx, wy);
        const n = valueNoise(wx / 22, wy / 22, seed + 7) * 0.72 + valueNoise(wx / 5, wy / 5, seed + 13) * 0.28;
        const dith = BAYER[((wy & 3) << 2) | (wx & 3)] / 16 - 0.5;
        let idx = Math.floor(n * 4.4 - 0.2 + dith * 1.1);
        idx = idx < 0 ? 0 : idx > 3 ? 3 : idx;
        let rgb: number[];
        if (m > ALT_T) rgb = this.aRGB[idx];
        else if (m > ALT_T - 0.012) rgb = this.eRGB;
        else rgb = this.gRGB[idx];
        data[i++] = rgb[0];
        data[i++] = rgb[1];
        data[i++] = rgb[2];
        data[i++] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    // Détails peints dans le sol : touffes, fleurs, cailloux.
    for (let ty = 0; ty < CHUNK / 16; ty++) {
      for (let tx = 0; tx < CHUNK / 16; tx++) {
        const gx = cx * 16 + tx;
        const gy = cy * 16 + ty;
        const h = hash2(gx, gy, seed + 31);
        const x = tx * 16 + 2 + Math.floor(hash2(gx, gy, seed + 32) * 11);
        const y = ty * 16 + 3 + Math.floor(hash2(gx, gy, seed + 33) * 11);
        const alt = this.material(x0 + x, y0 + y) > ALT_T - 0.02;
        if (!alt && h < 0.34) {
          g.fillStyle = biome.tuft;
          g.fillRect(x, y - 1, 1, 2);
          g.fillRect(x + 2, y - 1, 1, 2);
          g.fillRect(x + 1, y, 1, 1);
          if (h < 0.12) g.fillRect(x + 4, y, 1, 1);
          g.fillStyle = biome.ground[0];
          g.fillRect(x, y + 1, 3, 1);
        } else if (!alt && h < 0.41) {
          g.fillStyle = biome.flowers[Math.floor(hash2(gx, gy, seed + 34) * biome.flowers.length)];
          g.fillRect(x - 1, y, 3, 1);
          g.fillRect(x, y - 1, 1, 3);
          g.fillStyle = '#ffffff';
          g.fillRect(x, y, 1, 1);
        } else if (h > 0.9) {
          g.fillStyle = alt ? biome.alt[3] : biome.ground[3];
          g.fillRect(x, y, 2, 1);
          g.fillStyle = alt ? biome.alt[0] : biome.ground[0];
          g.fillRect(x, y + 1, 2, 1);
        } else if (alt && h > 0.8) {
          g.fillStyle = biome.alt[0];
          g.fillRect(x, y, 1, 3);
          g.fillRect(x + 1, y + 2, 2, 1);
        }
      }
    }

    // Décors : une cellule de 32 px en porte au plus un.
    const decor: Decor[] = [];
    const w = biome.weights;
    const total = w.reduce((a, b) => a + b, 0);
    const n = CHUNK / CELL;
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        const gx = cx * n + k;
        const gy = cy * n + j;
        const h = hash2(gx, gy, seed + 99);
        const x = gx * CELL + 6 + Math.floor(hash2(gx, gy, seed + 100) * 20);
        const y = gy * CELL + 8 + Math.floor(hash2(gx, gy, seed + 101) * 20);
        if (Math.hypot(x - this.clearX, y - this.clearY) < 64) continue;
        const m = this.material(x, y);
        const pick = hash2(gx, gy, seed + 102);
        const flip = hash2(gx, gy, seed + 103) < 0.5;
        const s = this.set;
        if (m > ALT_T + 0.02) {
          // Sur les chemins : lanternes de pierre et, rarement, un torii.
          if (h < 0.022) decor.push({ x, y, spr: s.torii, solid: 0, posts: 13, flip: false });
          else if (h < 0.075)
            decor.push({ x, y, spr: s.lantern, solid: 4, flip: false, light: { r: 70, color: '#ffb060', dy: -9, i: 0.9 } });
          continue;
        }
        if (m > ALT_T - 0.04 || h > biome.density) continue;
        let t = pick * total;
        let kind = 0;
        while (kind < w.length - 1 && t > w[kind]) t -= w[kind++];
        const v = Math.floor(hash2(gx, gy, seed + 104) * 3);
        switch (kind) {
          case 0:
            decor.push({ x, y, spr: s.trees[v % s.trees.length], solid: 5, flip });
            break;
          case 1:
            decor.push({ x, y, spr: s.bushes[v % s.bushes.length], solid: 0, flip });
            break;
          case 2:
            decor.push({ x, y, spr: s.rocks[v % s.rocks.length], solid: 6, flip });
            break;
          case 3:
            decor.push({ x, y, spr: s.crystals[v % s.crystals.length], solid: 6, flip, light: { r: 46, color: biome.decor.crystal[1], dy: -10, i: 0.7 } });
            break;
          case 4:
            decor.push({ x, y, spr: s.pillars[v % s.pillars.length], solid: 5, flip });
            break;
          case 5:
            decor.push({ x, y, spr: s.shroom, solid: 0, flip, light: { r: 30, color: biome.decor.glow, dy: -4, i: 0.75 } });
            break;
          default:
            decor.push({ x, y, spr: s.bones, solid: 0, flip });
        }
      }
    }
    return { canvas, decor };
  }

  /** Dessine le sol couvrant le rectangle monde donné. */
  drawGround(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
    const cx0 = Math.floor(x0 / CHUNK);
    const cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK);
    const cy1 = Math.floor(y1 / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) g.drawImage(this.chunk(cx, cy).canvas, cx * CHUNK, cy * CHUNK);
    }
  }

  /** Ajoute à `out` les décors du rectangle (avec marge pour les grands sprites). */
  decorIn(x0: number, y0: number, x1: number, y1: number, out: Decor[]): void {
    const M = 48;
    const cx0 = Math.floor((x0 - M) / CHUNK);
    const cy0 = Math.floor((y0 - M) / CHUNK);
    const cx1 = Math.floor((x1 + M) / CHUNK);
    const cy1 = Math.floor((y1 + M) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const d of this.chunk(cx, cy).decor) {
          if (d.x > x0 - M && d.x < x1 + M && d.y > y0 - 8 && d.y < y1 + M + 8) out.push(d);
        }
      }
    }
  }

  private nearSolids(x: number, y: number, r: number, f: (sx: number, sy: number, sr: number) => boolean | void): boolean {
    const cx0 = Math.floor((x - r - 20) / CHUNK);
    const cy0 = Math.floor((y - r - 20) / CHUNK);
    const cx1 = Math.floor((x + r + 20) / CHUNK);
    const cy1 = Math.floor((y + r + 20) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const d of this.chunk(cx, cy).decor) {
          if (d.posts) {
            if (f(d.x - d.posts, d.y - 1, 3) || f(d.x + d.posts, d.y - 1, 3)) return true;
          } else if (d.solid && f(d.x, d.y - 2, d.solid)) return true;
        }
      }
    }
    return false;
  }

  /** Repousse un cercle hors des obstacles (glissement naturel). */
  resolve(o: { x: number; y: number }, r: number): void {
    this.nearSolids(o.x, o.y, r, (sx, sy, sr) => {
      const dx = o.x - sx;
      const dy = o.y - sy;
      const min = r + sr;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        o.x = sx + (dx / d) * min;
        o.y = sy + (dy / d) * min;
      }
    });
  }

  blocked(x: number, y: number, r: number): boolean {
    return this.nearSolids(x, y, r, (sx, sy, sr) => {
      const dx = x - sx;
      const dy = y - sy;
      const min = r + sr;
      return dx * dx + dy * dy < min * min;
    });
  }
}
