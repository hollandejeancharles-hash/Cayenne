// Boîte à outils pixel art : sprites décrits en texte, contours, silhouettes, couleurs.

export interface Sprite {
  img: HTMLCanvasElement;
  /** Silhouette blanche pour le flash d'impact. */
  white: HTMLCanvasElement;
  w: number;
  h: number;
  /** Ancre (pieds) en pixels depuis le coin haut-gauche. */
  ax: number;
  ay: number;
}

export type Palette = Record<string, string>;

export const OUTLINE = '#1a0f24';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctxOf(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return g;
}

/** Construit un canvas depuis des lignes de caractères ; '.' = transparent. */
export function fromMap(rows: readonly string[], pal: Palette, name = '?'): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const c = makeCanvas(w, h);
  const g = ctxOf(c);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) console.warn(`[art] ${name}: ligne ${y} = ${row.length} colonnes (attendu ${w})`);
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const col = pal[ch];
      if (!col) {
        console.warn(`[art] ${name}: clé inconnue "${ch}"`);
        continue;
      }
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

export function silhouette(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const g = ctxOf(c);
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Ajoute un contour d'un pixel (le canvas grandit de 2 px). */
export function outlined(src: HTMLCanvasElement, color = OUTLINE): HTMLCanvasElement {
  const sil = silhouette(src, color);
  const c = makeCanvas(src.width + 2, src.height + 2);
  const g = ctxOf(c);
  g.drawImage(sil, 0, 1);
  g.drawImage(sil, 2, 1);
  g.drawImage(sil, 1, 0);
  g.drawImage(sil, 1, 2);
  g.drawImage(src, 1, 1);
  return c;
}

/** Seuille l'alpha : supprime l'anticrénelage des tracés canvas. */
export function crisp(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = ctxOf(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 255 : 0;
  g.putImageData(img, 0, 0);
  return c;
}

export function toSprite(img: HTMLCanvasElement, ax?: number, ay?: number): Sprite {
  return {
    img,
    white: silhouette(img, '#ffffff'),
    w: img.width,
    h: img.height,
    ax: ax ?? Math.floor(img.width / 2),
    ay: ay ?? img.height - 1,
  };
}

/** Dessine un sprite ancré aux pieds, avec miroir et écrasement optionnels. */
export function drawSprite(
  g: CanvasRenderingContext2D,
  s: Sprite,
  x: number,
  y: number,
  flip = false,
  sx = 1,
  sy = 1,
  white = false,
): void {
  const img = white ? s.white : s.img;
  const w = Math.max(1, Math.round(s.w * sx));
  const h = Math.max(1, Math.round(s.h * sy));
  const ox = Math.round(s.ax * sx);
  const oy = Math.round(s.ay * sy);
  const px = Math.round(x);
  const py = Math.round(y);
  if (flip) {
    g.save();
    g.translate(px, py);
    g.scale(-1, 1);
    g.drawImage(img, -ox - (s.w % 2 === 0 ? 0 : 0), -oy, w, h);
    g.restore();
  } else {
    g.drawImage(img, px - ox, py - oy, w, h);
  }
}

// ── Couleurs ────────────────────────────────────────────────────────────────

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + ((1 << 24) | (c(r) << 16) | (c(g) << 8) | c(b)).toString(16).slice(1);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/** Décale la teinte (degrés) et module saturation / luminosité. */
export function hueShift(hex: string, deg: number, sat = 1, lum = 1): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const [nr, ng, nb] = hslToRgb(h + deg, Math.min(1, s * sat), Math.min(1, l * lum));
  return rgbToHex(nr, ng, nb);
}

export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
