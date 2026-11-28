// Chargement des planches de sprites (pack Ninja Adventure, CC0) et accès par nom.
// Les images sont intégrées au bundle ; l'audio reste en fichiers chargés à la demande.

import bossesIdx from '../assets/atlas/bosses.json';
import bossesUrl from '../assets/atlas/bosses.png?inline';
import charsIdx from '../assets/atlas/chars.json';
import charsUrl from '../assets/atlas/chars.png?inline';
import foesIdx from '../assets/atlas/foes.json';
import foesUrl from '../assets/atlas/foes.png?inline';
import fxIdx from '../assets/atlas/fx.json';
import heroUrl from '../assets/hero/cayenne.png?inline';
import fxUrl from '../assets/atlas/fx.png?inline';
import monstersIdx from '../assets/atlas/monsters.json';
import monstersUrl from '../assets/atlas/monsters.png?inline';
import propsIdx from '../assets/atlas/props.json';
import propsUrl from '../assets/atlas/props.png?inline';
import vfxUrl from '../assets/vfx/atlas.png?inline';
import { ctxOf, hueShift, makeCanvas, rgbToHex, toSprite, type Sprite } from './pixel';

interface Entry {
  x: number;
  y: number;
  w: number;
  h: number;
  n?: number;
  /** Feuille de monstre redessinée : côté d'une case et ancre (pieds) dans la case. */
  cell?: number;
  ax?: number;
  ay?: number;
}
type Index = Record<string, Entry>;
export type AtlasName = 'monsters' | 'chars' | 'bosses' | 'props' | 'fx';

/** Créatures redessinées (`scripts/foe-sprites.py`) : « bosses/<bande> » et « walker/<nom> ».
 * Quand une entrée existe ici, elle remplace celle du pack. */
const FOES = foesIdx as unknown as Index;

/** Livrées tirées d'un gardien du pack : un autre nom de sprite, les mêmes bandes, recolorées.
 * La Fadeur emprunte l'Esprit géant, vidé de sa couleur. */
const LIVERIES: Record<string, { from: string; sat: number; lum: number }> = {
  Fadeur: { from: 'GiantSpirit', sat: 0.05, lum: 0.84 },
};

/** Nom réel d'une bande de gardien (« Fadeur/Idle » → « GiantSpirit/Idle »), et sa livrée. */
function livery(atlas: AtlasName, name: string): [string, { sat: number; lum: number } | undefined] {
  if (atlas !== 'bosses') return [name, undefined];
  const cut = name.indexOf('/');
  const l = LIVERIES[name.slice(0, cut)];
  return l ? [l.from + name.slice(cut), l] : [name, undefined];
}

const SOURCES: Record<AtlasName, [string, Index]> = {
  monsters: [monstersUrl, monstersIdx as Index],
  chars: [charsUrl, charsIdx as Index],
  bosses: [bossesUrl, bossesIdx as Index],
  props: [propsUrl, propsIdx as Index],
  fx: [fxUrl, fxIdx as Index],
};

const musicFiles = import.meta.glob('../assets/music/*.ogg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const sfxFiles = import.meta.glob('../assets/sfx/*.wav', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const byName = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(files).map(([p, url]) => [p.split('/').pop()!.replace(/\.\w+$/, ''), url]));

export const MUSIC_URLS = byName(musicFiles);
export const SFX_URLS = byName(sfxFiles);
/** Sons fabriqués par scripts/sfx.py : combat, pas, ambiances et leurs bruits ponctuels. */
const soundFiles = import.meta.glob('../assets/sound/*.ogg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const SOUND_URLS = byName(soundFiles);

/** Une créature à quatre directions : frames[direction][image]. 0 bas, 1 haut, 2 gauche, 3 droite. */
export interface Walker {
  walk: Sprite[][];
  attack?: Sprite[];
  idle?: Sprite[];
}

/** Animation en bande (gardiens, effets). `base` = ligne des pieds dans la frame. */
export interface Strip {
  frames: Sprite[];
  fw: number;
  fh: number;
  base: number;
}

function loadImage(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = makeCanvas(img.width, img.height);
      ctxOf(c).drawImage(img, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error('image illisible'));
    img.src = url;
  });
}

/** Décale la teinte de tous les pixels colorés d'un canvas (variantes de palier, biomes). */
export function recolor(src: HTMLCanvasElement, deg: number, sat = 1, lum = 1, greensOnly = false): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const g = ctxOf(c);
  g.drawImage(src, 0, 0);
  if (!deg && sat === 1 && lum === 1) return c;
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const memo = new Map<number, number>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let out = memo.get(key);
    if (out === undefined) {
      const max = Math.max(d[i], d[i + 1], d[i + 2]);
      const min = Math.min(d[i], d[i + 1], d[i + 2]);
      // Les gris et le contour sombre gardent leur teinte.
      // `greensOnly` : seul le feuillage change (le vert domine), troncs et pierres restent tels quels.
      const leaf = d[i + 1] > d[i] * 1.06 && d[i + 1] > d[i + 2] * 1.15;
      out = max - min < 24 || max < 60 || (greensOnly && !leaf) ? key : parseInt(hueShift(rgbToHex(d[i], d[i + 1], d[i + 2]), deg, sat, lum).slice(1), 16);
      memo.set(key, out);
    }
    d[i] = (out >> 16) & 255;
    d[i + 1] = (out >> 8) & 255;
    d[i + 2] = out & 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class Assets {
  private img = {} as Record<AtlasName, HTMLCanvasElement>;
  /** Planche de sprites de Cayenne (voir `game/hero.ts`). */
  hero!: HTMLCanvasElement;
  /** Atlas des effets haute définition (Particle Pack de Kenney, en niveaux de gris). */
  vfx!: HTMLCanvasElement;
  private foes!: HTMLCanvasElement;
  private cache = new Map<string, unknown>();

  static async load(): Promise<Assets> {
    const a = new Assets();
    const names = Object.keys(SOURCES) as AtlasName[];
    const imgs = await Promise.all(names.map((n) => loadImage(SOURCES[n][0])));
    names.forEach((n, i) => (a.img[n] = imgs[i]));
    a.hero = await loadImage(heroUrl);
    a.foes = await loadImage(foesUrl);
    a.vfx = await loadImage(vfxUrl);
    return a;
  }

  private entry(atlas: AtlasName, name: string): Entry {
    const e = SOURCES[atlas][1][name];
    if (!e) throw new Error(`sprite inconnu : ${atlas}/${name}`);
    return e;
  }

  has(atlas: AtlasName, name: string): boolean {
    return livery(atlas, name)[0] in SOURCES[atlas][1];
  }

  private cut(atlas: AtlasName | 'foes', x: number, y: number, w: number, h: number): HTMLCanvasElement {
    const c = makeCanvas(w, h);
    ctxOf(c).drawImage(atlas === 'foes' ? this.foes : this.img[atlas], x, y, w, h, 0, 0, w, h);
    return c;
  }

  private memo<T>(key: string, make: () => T): T {
    let v = this.cache.get(key) as T | undefined;
    if (v === undefined) {
      v = make();
      this.cache.set(key, v);
    }
    return v;
  }

  /** Monstre du pack (feuille 64×64) ou personnage (bloc 64×96), avec teinte optionnelle. */
  walker(name: string, hue = 0): Walker {
    return this.memo(`w:${name}:${hue}`, () => {
      const hd = FOES['walker/' + name];
      if (hd?.cell) {
        // Feuille redessinée : cases plus grandes, mêmes rangées (marche, puis attaque et attente).
        const size = hd.cell;
        const sheet = recolor(this.cut('foes', hd.x, hd.y, hd.w, hd.h), hue, 1.05);
        const cell = (col: number, row: number): Sprite => {
          const c = makeCanvas(size, size);
          ctxOf(c).drawImage(sheet, col * size, row * size, size, size, 0, 0, size, size);
          return toSprite(c, hd.ax ?? size >> 1, hd.ay ?? size - 1);
        };
        const walk = [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((f) => cell(d, f)));
        if (hd.h < size * 6) return { walk };
        return { walk, attack: [0, 1, 2, 3].map((d) => cell(d, 4)), idle: [0, 1, 2, 3].map((d) => cell(d, 5)) };
      }
      const isChar = this.has('chars', name);
      const atlas: AtlasName = isChar ? 'chars' : 'monsters';
      const e = this.entry(atlas, name);
      const sheet = recolor(this.cut(atlas, e.x, e.y, e.w, e.h), hue, 1.05);
      const cell = (col: number, row: number): Sprite => {
        const c = makeCanvas(16, 16);
        ctxOf(c).drawImage(sheet, col * 16, row * 16, 16, 16, 0, 0, 16, 16);
        return toSprite(c, 8, 15);
      };
      const walk = [0, 1, 2, 3].map((d) => [0, 1, 2, 3].map((f) => cell(d, f)));
      if (!isChar) return { walk };
      return { walk, attack: [0, 1, 2, 3].map((d) => cell(d, 4)), idle: [0, 1, 2, 3].map((d) => cell(d, 5)) };
    });
  }

  /** Bande d'animation : gardiens (`bosses`), effets et projectiles (`fx`), objets animés (`props`). */
  strip(atlas: AtlasName, name: string, hue = 0): Strip {
    return this.memo(`s:${atlas}:${name}:${hue}`, () => {
      const [real, tint] = livery(atlas, name);
      const hd = atlas === 'bosses' ? FOES['bosses/' + real] : undefined;
      const e = hd ?? this.entry(atlas, real);
      const n = e.n ?? 1;
      const fw = Math.floor(e.w / n);
      const sheet = recolor(this.cut(hd ? 'foes' : atlas, e.x, e.y, e.w, e.h), hue, tint?.sat, tint?.lum);
      // Ligne des pieds : dernière ligne opaque de la première frame.
      const data = ctxOf(sheet).getImageData(0, 0, fw, e.h).data;
      let base = e.h - 1;
      scan: for (let y = e.h - 1; y >= 0; y--) {
        for (let x = 0; x < fw; x++) {
          if (data[(y * fw + x) * 4 + 3] > 0) {
            base = y;
            break scan;
          }
        }
      }
      const frames: Sprite[] = [];
      for (let i = 0; i < n; i++) {
        const c = makeCanvas(fw, e.h);
        ctxOf(c).drawImage(sheet, i * fw, 0, fw, e.h, 0, 0, fw, e.h);
        frames.push(toSprite(c, Math.floor(fw / 2), base));
      }
      return { frames, fw, fh: e.h, base };
    });
  }

  /** Décor fixe, ancré en bas au centre. */
  prop(name: string, hue = 0, sat = 1, lum = 1, greensOnly = false): Sprite {
    return this.memo(`p:${name}:${hue}:${sat}:${lum}:${greensOnly}`, () => {
      const e = this.entry('props', name);
      const c = recolor(this.cut('props', e.x, e.y, e.w, e.h), hue, sat, lum, greensOnly);
      return toSprite(c, Math.floor(e.w / 2), e.h - 1);
    });
  }
}
