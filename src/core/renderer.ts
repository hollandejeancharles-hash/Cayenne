// Rendu « HD-2D » : une scène pixel art basse résolution, agrandie au pixel près,
// puis éclairée et auréolée en haute résolution (lumières douces, bloom, brume, vignette).

import { VFX_TEX, type VfxTex } from '../game/vfx-atlas';
import { ctxOf, hexToRgb, makeCanvas, rgba } from './pixel';
import { Post, type PostFrame } from './post';

const LIGHT_DIV = 2; // la carte de lumière est calculée à demi-résolution logique
const BLOOM_DIV = 3;

/** Qualité des effets : 2 maximum, 1 équilibrée (sans traînées, rais ni flou de bascule), 0 légère
 * (l'ancien assemblage Canvas 2D, sans effets haute définition). */
export type FxQuality = 0 | 1 | 2;

const RGB = new Map<string, [number, number, number]>();
/** Couleur « #rrggbb » → [r, g, b] de 0 à 1 (mémorisé). */
export function rgb01(hex: string): [number, number, number] {
  let c = RGB.get(hex);
  if (!c) {
    if (hex.startsWith('#')) {
      const [r, g, b] = hexToRgb(hex);
      c = [r / 255, g / 255, b / 255];
    } else {
      // « rgb(…) » ou « rgba(…) » : on garde la teinte.
      const m = hex.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255];
      c = [(m[0] ?? 255) / 255, (m[1] ?? 255) / 255, (m[2] ?? 255) / 255];
    }
    RGB.set(hex, c);
  }
  return c;
}

/** Réglages neutres d'une image (la partie les ajuste : terre, impacts, ralenti…). */
export function neutralFrame(): PostFrame {
  return {
    hdr: 0.15, glow: 0.55, bloom: 0.85, bloomTint: [1, 1, 1], threshold: 0.85, streak: 0.35, streakTint: [0.7, 0.85, 1.2],
    rays: 0, rayDir: [0.55, 0.85], tilt: 0.45, heat: 0, ca: 0.0015, zoom: 0, zoomC: [0, 0], focus: 0, flash: [1, 1, 1, 0],
    lift: [0, 0, 0], gain: [1, 1, 1], sat: 1.05, contrast: 1.04, fogTop: [0, 0, 0, 0], fogBot: [0, 0, 0, 0],
    vignette: 1, vigCol: [10 / 255, 4 / 255, 20 / 255], grain: 0.018, shocks: [], time: 0,
  };
}

export class Renderer {
  canvas: HTMLCanvasElement;
  d: CanvasRenderingContext2D;
  sceneC = makeCanvas(2, 2);
  s: CanvasRenderingContext2D = ctxOf(this.sceneC);
  glowC = makeCanvas(2, 2);
  g: CanvasRenderingContext2D = ctxOf(this.glowC);
  lightC = makeCanvas(2, 2);
  l: CanvasRenderingContext2D = ctxOf(this.lightC);
  bloomC = makeCanvas(2, 2);
  b: CanvasRenderingContext2D = ctxOf(this.bloomC);
  vignetteC = makeCanvas(2, 2);
  /** Tampon des transitions de cinématique (mosaïque, iris). */
  private wipeC = makeCanvas(2, 2);

  /** Taille logique visible (pixels du monde). */
  vw = 480;
  vh = 270;
  scale = 4;
  W = 0;
  H = 0;
  dpr = 1;
  /** Coin haut-gauche de la caméra (monde, flottant). */
  camX = 0;
  camY = 0;
  /** Partie entière utilisée pour dessiner la scène. */
  ox = 0;
  oy = 0;

  private glowSprites = new Map<string, HTMLCanvasElement>();

  /** Post-traitement WebGL2 (null : navigateur sans WebGL2, ou contexte perdu). */
  post: Post | null = null;
  quality: FxQuality = 2;
  /** Réglages de l'image en cours (remis à jour à chaque image par la partie). */
  fx: PostFrame = neutralFrame();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.d = canvas.getContext('2d', { alpha: false })!;
    this.post = Post.create();
    this.resize();
  }

  /** Le rendu passe par WebGL2 (effets haute définition, bloom, étalonnage…). */
  get hd(): boolean {
    return !!this.post && !this.post.lost && this.quality > 0;
  }

  setAtlas(img: HTMLCanvasElement): void {
    this.post?.setAtlas(img);
  }

  /** Effet haute définition : une case de l'atlas en coordonnées monde (taille en pixels du monde),
   * teinte « #rrggbb », opacité, `add` = 1 additif (lumière), 0 en fondu (fumée). */
  sprite(tex: VfxTex, wx: number, wy: number, w: number, h: number, rot: number, color: string, alpha: number, add = 1): void {
    if (!this.post || alpha <= 0.003) return;
    const sc = this.scale;
    const x = (wx - this.camX) * sc;
    const y = (wy - this.camY) * sc;
    const ext = Math.max(w, h) * sc;
    if (x < -ext || y < -ext || x > this.W + ext || y > this.H + ext) return;
    const [r, g, b] = rgb01(color);
    this.post.sprite(VFX_TEX[tex], x, y, w * sc, h * sc, rot, r, g, b, alpha, add);
  }

  /** Traînée lumineuse (« trace » fine, « traceB » plus large) de longueur `len` et d'épaisseur `w`
   * visibles (pixels du monde), orientée selon l'angle `a` : le trait n'occupe qu'une bande de sa
   * texture, on agrandit la case en conséquence. `screen` : coordonnées et tailles en pixels écran. */
  streak(tex: 'trace' | 'traceB', x: number, y: number, a: number, len: number, w: number, color: string, alpha: number, screen = false): void {
    const [kw, kh] = tex === 'trace' ? [0.035, 0.32] : [0.084, 0.44];
    if (screen) this.spriteScreen(tex, x, y, w / kw, len / kh, a + Math.PI / 2, color, alpha);
    else this.sprite(tex, x, y, w / kw, len / kh, a + Math.PI / 2, color, alpha);
  }

  /** Même chose en pixels écran (effets qui ne suivent pas le monde : poussières, lucioles). */
  spriteScreen(tex: VfxTex, x: number, y: number, w: number, h: number, rot: number, color: string, alpha: number, add = 1): void {
    if (!this.post || alpha <= 0.003) return;
    const [r, g, b] = rgb01(color);
    this.post.sprite(VFX_TEX[tex], x, y, w, h, rot, r, g, b, alpha, add);
  }

  resize(): boolean {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = Math.max(2, Math.round(rect.width * dpr));
    const H = Math.max(2, Math.round(rect.height * dpr));
    if (W === this.W && H === this.H) return false;
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = W;
    this.canvas.height = H;
    // Échelle entière visant ~110 000 pixels logiques visibles (≈ 440 × 250) ;
    // sur un petit écran on zoome davantage pour que Cayenne reste lisible.
    const target = Math.min(rect.width, rect.height) < 520 ? 72000 : 110000;
    this.scale = Math.max(1, Math.round(Math.sqrt((W * H) / target)));
    this.vw = Math.ceil(W / this.scale);
    this.vh = Math.ceil(H / this.scale);
    for (const c of [this.sceneC, this.glowC]) {
      c.width = this.vw + 1;
      c.height = this.vh + 1;
    }
    this.lightC.width = Math.ceil(this.vw / LIGHT_DIV) + 1;
    this.lightC.height = Math.ceil(this.vh / LIGHT_DIV) + 1;
    this.bloomC.width = Math.ceil((this.vw + 1) / BLOOM_DIV);
    this.bloomC.height = Math.ceil((this.vh + 1) / BLOOM_DIV);
    this.s.imageSmoothingEnabled = false;
    this.g.imageSmoothingEnabled = false;
    this.buildVignette();
    return true;
  }

  private buildVignette(): void {
    const c = this.vignetteC;
    c.width = Math.max(2, Math.round(this.W / 4));
    c.height = Math.max(2, Math.round(this.H / 4));
    const g = c.getContext('2d')!;
    const cx = c.width / 2;
    const cy = c.height / 2;
    const r = Math.hypot(cx, cy);
    const grad = g.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    grad.addColorStop(0, 'rgba(10,4,20,0)');
    grad.addColorStop(0.7, 'rgba(10,4,20,0.28)');
    grad.addColorStop(1, 'rgba(10,4,20,0.72)');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
  }

  private glowSprite(color: string): HTMLCanvasElement {
    let c = this.glowSprites.get(color);
    if (c) return c;
    c = makeCanvas(64, 64);
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, rgba(color, 1));
    grad.addColorStop(0.25, rgba(color, 0.62));
    grad.addColorStop(0.6, rgba(color, 0.2));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.glowSprites.set(color, c);
    return c;
  }

  /** Prépare une image : fixe la caméra et vide les calques. */
  begin(camX: number, camY: number, ambient: string): void {
    this.camX = camX;
    this.camY = camY;
    this.ox = Math.floor(camX);
    this.oy = Math.floor(camY);
    const { s, g, l } = this;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalAlpha = 1;
    s.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.glowC.width, this.glowC.height);
    g.globalCompositeOperation = 'lighter';
    s.setTransform(1, 0, 0, 1, -this.ox, -this.oy);
    g.setTransform(1, 0, 0, 1, -this.ox, -this.oy);
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.fillStyle = ambient;
    l.fillRect(0, 0, this.lightC.width, this.lightC.height);
    l.globalCompositeOperation = 'lighter';
  }

  /** Lumière douce (coordonnées monde) : rend sa couleur à la scène assombrie. */
  light(wx: number, wy: number, radius: number, color: string, intensity = 1): void {
    const x = (wx - this.camX) / LIGHT_DIV;
    const y = (wy - this.camY) / LIGHT_DIV;
    const r = radius / LIGHT_DIV;
    if (x + r < 0 || y + r < 0 || x - r > this.lightC.width || y - r > this.lightC.height) return;
    this.l.globalAlpha = Math.min(1, intensity);
    this.l.drawImage(this.glowSprite(color), x - r, y - r, r * 2, r * 2);
  }

  /** Halo additif (coordonnées monde) : c'est lui qui déborde en bloom. */
  glow(wx: number, wy: number, radius: number, color: string, intensity = 1): void {
    this.g.globalAlpha = Math.min(1, intensity);
    this.g.drawImage(this.glowSprite(color), wx - radius, wy - radius, radius * 2, radius * 2);
    this.g.globalAlpha = 1;
  }

  /** Assemble la scène, la lumière et le bloom sur le canvas d'affichage. */
  compose(): void {
    const { d, scale } = this;
    const fx = Math.round((this.camX - this.ox) * scale);
    const fy = Math.round((this.camY - this.oy) * scale);
    if (this.hd && this.post) {
      try {
        this.post.resize(this.W, this.H);
        this.post.render(this.sceneC, this.lightC, this.glowC, { scale, lightDiv: LIGHT_DIV, fracX: fx, fracY: fy }, this.fx);
        d.setTransform(1, 0, 0, 1, 0, 0);
        d.globalAlpha = 1;
        d.globalCompositeOperation = 'copy';
        d.drawImage(this.post.canvas, 0, 0);
        d.globalCompositeOperation = 'source-over';
        return;
      } catch (err) {
        console.error('[post] échec du rendu WebGL2, retour au Canvas 2D', err);
        this.post = null;
      }
    }
    const sw = this.sceneC.width * scale;
    const sh = this.sceneC.height * scale;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
    d.imageSmoothingEnabled = false;
    d.drawImage(this.sceneC, -fx, -fy, sw, sh);

    d.imageSmoothingEnabled = true;
    d.imageSmoothingQuality = 'high';
    d.globalCompositeOperation = 'multiply';
    d.drawImage(this.lightC, 0, 0, this.lightC.width * LIGHT_DIV * scale, this.lightC.height * LIGHT_DIV * scale);

    const b = this.b;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'copy';
    b.imageSmoothingEnabled = true;
    b.drawImage(this.glowC, 0, 0, this.bloomC.width, this.bloomC.height);

    d.globalCompositeOperation = 'lighter';
    d.globalAlpha = 0.5;
    d.drawImage(this.glowC, -fx, -fy, sw, sh);
    d.globalAlpha = 0.8;
    d.drawImage(this.bloomC, -fx, -fy, sw, sh);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
  }

  /** Brume d'horizon + vignette, par-dessus tout le reste (en WebGL2, la passe finale s'en charge). */
  finish(fog: string): void {
    if (this.hd) return;
    const { d, W, H } = this;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    const grad = d.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, rgba(fog, 0.3));
    grad.addColorStop(0.3, rgba(fog, 0));
    grad.addColorStop(0.78, rgba(fog, 0));
    grad.addColorStop(1, rgba(fog, 0.16));
    d.fillStyle = grad;
    d.fillRect(0, 0, W, H);
    d.imageSmoothingEnabled = true;
    d.drawImage(this.vignetteC, 0, 0, W, H);
  }

  /** Mosaïque sur l'image finale, comme sur une console de poche : `k` de 0 (nette) à 1 (gros carreaux). */
  mosaic(k: number): void {
    const { d, W, H } = this;
    const block = Math.max(2, Math.round(this.scale * (1 + k * 13)));
    const w = Math.max(1, Math.ceil(W / block));
    const h = Math.max(1, Math.ceil(H / block));
    const m = this.wipeC;
    if (m.width !== w || m.height !== h) {
      m.width = w;
      m.height = h;
    }
    const mc = ctxOf(m);
    mc.imageSmoothingEnabled = true;
    mc.drawImage(this.canvas, 0, 0, w, h);
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.imageSmoothingEnabled = false;
    d.drawImage(m, 0, 0, w, h, 0, 0, w * block, h * block);
  }

  /** Iris noir refermé sur le point (wx, wy) du monde : `open` de 0 (fermé) à 1 (grand ouvert).
   * Le cache est dessiné à la taille des pixels du jeu, pour un bord en escalier. */
  iris(wx: number, wy: number, open: number): void {
    const { d, W, H } = this;
    const m = this.wipeC;
    if (m.width !== this.vw || m.height !== this.vh) {
      m.width = this.vw;
      m.height = this.vh;
    }
    const mc = ctxOf(m);
    mc.globalCompositeOperation = 'source-over';
    mc.fillStyle = '#120b1c';
    mc.fillRect(0, 0, m.width, m.height);
    const cx = wx - this.camX;
    const cy = wy - this.camY;
    const far = Math.hypot(Math.max(cx, m.width - cx), Math.max(cy, m.height - cy));
    const rad = Math.round(far * open * open);
    if (rad > 0) {
      mc.globalCompositeOperation = 'destination-out';
      mc.beginPath();
      mc.arc(Math.round(cx), Math.round(cy), rad, 0, Math.PI * 2);
      mc.fill();
      mc.globalCompositeOperation = 'source-over';
    }
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.imageSmoothingEnabled = false;
    d.drawImage(m, 0, 0, m.width, m.height, 0, 0, W, H);
  }

  /** Monde → pixels écran. */
  sx(wx: number): number {
    return (wx - this.camX) * this.scale;
  }
  sy(wy: number): number {
    return (wy - this.camY) * this.scale;
  }
}
