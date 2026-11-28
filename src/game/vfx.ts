// Effets haute définition : des particules teintées tirées de l'atlas (Particle Pack de Kenney,
// CC0), dessinées en pleine résolution par-dessus le pixel art et prises dans le bloom. Chaque
// moment du combat a sa signature : arcs de lame, gerbes d'étincelles, éclairs de bouche,
// explosions (feu, fumée, onde), âmes qui s'envolent, cercles de l'Ultime… Et l'image entière
// réagit : éclair blanc, aberration chromatique, flou radial, ondes de choc qui déforment l'écran,
// ralenti froid de l'esquive parfaite, étalonnage propre à chaque terre.

import type { PostFrame } from '../core/post';
import { neutralFrame, rgb01, type Renderer } from '../core/renderer';
import type { VfxTex } from './vfx-atlas';

interface Particle {
  tex: VfxTex;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Frottement (par seconde) et pesanteur. */
  drag: number;
  grav: number;
  t: number;
  life: number;
  /** Taille (pixels du monde) au début et à la fin, rapport largeur / hauteur. */
  s0: number;
  s1: number;
  aspect: number;
  rot: number;
  vr: number;
  color: string;
  /** Couleur de fin (fondu de teinte), ou la même. */
  color2: string;
  alpha: number;
  add: number;
  /** Étirée dans le sens de la vitesse (étincelles). */
  stretch: number;
  /** Part de la vie passée à apparaître. */
  fadeIn: number;
  /** Suit un point mobile (l'Ultime autour de Cayenne). */
  follow?: { x: number; y: number };
  ox: number;
  oy: number;
  /** Écrasée en ellipse au sol (ondes, cercles). */
  ground: number;
  /** Éclaire le décor autour d'elle : rayon (pixels du monde) et intensité, qui s'éteignent avec elle. */
  lamp: number;
  lampI: number;
}

interface Shock {
  x: number;
  y: number;
  t: number;
  life: number;
  r0: number;
  r1: number;
  k: number;
}

/** Couleur intermédiaire entre deux « #rrggbb ». */
function mix(a: string, b: string, k: number): string {
  if (a === b || k <= 0) return a;
  if (k >= 1) return b;
  const A = rgb01(a);
  const B = rgb01(b);
  const h = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  return '#' + h(A[0] + (B[0] - A[0]) * k) + h(A[1] + (B[1] - A[1]) * k) + h(A[2] + (B[2] - A[2]) * k);
}

/** Étalonnage et ambiance d'image de chaque terre. */
const LOOKS: Record<string, Partial<PostFrame>> = {
  forest: { lift: [0, 0.012, 0.022], gain: [1.02, 1.01, 0.95], sat: 1.08, bloom: 0.75, bloomTint: [1, 1.08, 0.88], rays: 0.2, streakTint: [0.8, 1.05, 0.9] },
  swamp: { lift: [0, 0.03, 0.035], gain: [0.95, 1.01, 0.98], sat: 0.94, bloom: 0.75, bloomTint: [0.8, 1.05, 1], streak: 0.18, streakTint: [0.6, 1, 1] },
  ruins: { lift: [0.035, 0, 0.02], gain: [1.05, 0.97, 0.93], sat: 1.06, bloom: 0.8, bloomTint: [1.15, 0.85, 0.8], rays: 0.12, streakTint: [1.2, 0.8, 0.7] },
  sakura: { lift: [0.035, 0, 0.03], gain: [1.04, 0.98, 1.02], sat: 1.1, bloom: 0.85, bloomTint: [1.12, 0.9, 1.02], rays: 0.18, streakTint: [1.15, 0.85, 1.05] },
  ash: { lift: [0.05, 0.012, 0], gain: [1.08, 0.96, 0.86], sat: 1.08, bloom: 0.9, bloomTint: [1.25, 0.82, 0.55], heat: 0.22, streak: 0.28, streakTint: [1.3, 0.75, 0.45] },
  caves: { lift: [0, 0.012, 0.05], gain: [0.94, 1, 1.08], sat: 1.12, bloom: 0.95, bloomTint: [0.78, 0.95, 1.3], streak: 0.32, streakTint: [0.55, 0.9, 1.35] },
  snow: { lift: [0.02, 0.03, 0.06], gain: [0.98, 1, 1.06], sat: 0.9, bloom: 0.8, bloomTint: [0.9, 0.96, 1.12], rays: 0.14, streakTint: [0.8, 0.95, 1.25] },
  void: { lift: [0.045, 0, 0.065], gain: [1.05, 0.92, 1.1], sat: 1.16, bloom: 1.0, bloomTint: [1.2, 0.78, 1.25], ca: 0.0015, streak: 0.32, streakTint: [1.2, 0.6, 1.3] },
  // Le Cœur de la Fadeur : une lumière blanche et froide, sans teinte (la couleur qui reste est celle des combattants).
  heart: { lift: [0.03, 0.03, 0.04], gain: [0.98, 0.98, 1.02], sat: 0.86, bloom: 0.7, bloomTint: [1, 1, 1.06], streak: 0.12, streakTint: [1, 1, 1.1] },
};

export class Vfx {
  private ps: Particle[] = [];
  private shocks: Shock[] = [];
  /** Impulsions de l'image : éclair, aberration, flou radial (retombent d'elles-mêmes). */
  private flash = 0;
  private flashColor = '#ffffff';
  private ca = 0;
  private zoom = 0;
  private zoomX = 0;
  private zoomY = 0;
  /** Ralenti de l'esquive parfaite (0 à 1), et le temps qu'il doit encore tenir. */
  focus = 0;
  focusT = 0;
  /** Densité des effets : 1 au maximum, réduite en qualité équilibrée. */
  density = 1;
  /** Menace proche de Cayenne (0 à 1) : les lueurs s'effacent d'autant, pour que les
   * projectiles et les annonces ressortent au corps à corps. */
  calm = 0;
  /** Impacts déjà dessinés pendant cette image : au-delà de deux, ils ne s'empilent plus. */
  private impacts = 0;
  private frame: PostFrame = neutralFrame();
  /** Ondes du moment, ajoutées image par image (ondes de choc des gardiens). */
  private live: [number, number, number, number][] = [];

  /** Une onde qui déforme l'image pour cette image seulement (pixels du monde). */
  ripple(x: number, y: number, r: number, k: number): void {
    if (this.live.length < 4) this.live.push([x, y, r, k]);
  }

  get count(): number {
    return this.ps.length;
  }

  clear(): void {
    this.ps.length = 0;
    this.shocks.length = 0;
    this.flash = this.ca = this.zoom = this.focus = this.focusT = 0;
  }

  // ── Primitives ──────────────────────────────────────────────────────────────

  add(p: Partial<Particle> & { tex: VfxTex; x: number; y: number; life: number; s0: number }): Particle | null {
    if (this.ps.length > 2600) return null;
    const q: Particle = {
      vx: 0,
      vy: 0,
      drag: 0,
      grav: 0,
      t: 0,
      s1: p.s0,
      aspect: 1,
      rot: 0,
      vr: 0,
      color: '#ffffff',
      color2: p.color ?? '#ffffff',
      alpha: 1,
      add: 1,
      stretch: 0,
      fadeIn: 0,
      ox: 0,
      oy: 0,
      ground: 0,
      lamp: 0,
      lampI: 0.8,
      ...p,
    };
    if (p.color2 === undefined) q.color2 = q.color;
    this.ps.push(q);
    return q;
  }

  /** Une gerbe d'étincelles étirées dans le sens de leur course. */
  sparks(x: number, y: number, a: number, spread: number, n: number, speed: number, color: string, hot = '#ffffff', size = 1): void {
    n = Math.max(1, Math.round(n * this.density));
    for (let i = 0; i < n; i++) {
      const ang = a + (Math.random() * 2 - 1) * spread;
      const v = speed * (0.45 + Math.random() * 0.75);
      this.add({
        tex: 'trace',
        x,
        y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        drag: 5.5,
        grav: 60,
        life: 0.22 + Math.random() * 0.28,
        s0: (5 + Math.random() * 4) * size,
        s1: 1.5 * size,
        stretch: 0.055,
        color: hot,
        color2: color,
      });
    }
  }

  /** Un éclair bref : étoile, halo, lumière. */
  burst(x: number, y: number, size: number, color: string, star: VfxTex = 'flash', life = 0.2): void {
    this.add({ tex: 'glow', x, y, life: life * 1.3, s0: size * 1.6, s1: size * 2.4, color, alpha: 0.55, lamp: size * 3.5, lampI: 0.6 });
    this.add({ tex: star, x, y, life, s0: size * 0.6, s1: size * 1.25, rot: Math.random() * Math.PI, color: '#ffffff', color2: color });
  }

  /** Onde qui déforme l'image (pixels du monde). */
  shock(x: number, y: number, r1: number, life = 0.45, k = 1, r0 = 4): void {
    if (this.shocks.length >= 8) this.shocks.shift();
    this.shocks.push({ x, y, t: 0, life, r0, r1, k });
  }

  pulse(o: { flash?: number; color?: string; ca?: number; zoom?: number; x?: number; y?: number }): void {
    if (o.flash && o.flash > this.flash) {
      this.flash = o.flash;
      this.flashColor = o.color ?? '#ffffff';
    }
    if (o.ca) this.ca = Math.max(this.ca, o.ca);
    if (o.zoom && o.zoom > this.zoom) {
      this.zoom = o.zoom;
      this.zoomX = o.x ?? 0;
      this.zoomY = o.y ?? 0;
    }
  }

  // ── Catalogue ───────────────────────────────────────────────────────────────

  /** Coup de lame : un croissant lumineux qui balaie l'arc autour de Cayenne (`follow`), son cœur
   * blanc ; le troisième coup ajoute un souffle. La texture « slashA » est un arc de cercle centré
   * sur la case, de rayon 0,285 × sa taille, ouvert vers le bas : on l'oriente vers le coup. */
  slash(follow: { x: number; y: number }, a: number, reach: number, dir: number, color: string, heavy = false): void {
    const S = (reach / 0.285) * (heavy ? 1.08 : 1);
    const life = heavy ? 0.24 : 0.17;
    const rot = a - Math.PI / 2 - dir * 0.45;
    const vr = (dir * 0.9) / life;
    this.add({ tex: 'slashA', x: 0, y: 0, follow, oy: -7, life, s0: S * 0.92, s1: S * 1.04, rot, vr, color, alpha: 0.6 });
    this.add({ tex: 'slashA', x: 0, y: 0, follow, oy: -7, life: life * 0.65, s0: S * 0.86, s1: S * 0.95, rot: rot + dir * 0.1, vr, color: '#ffffff', alpha: 0.45 });
    if (heavy) {
      this.add({ tex: 'slashA', x: 0, y: 0, follow, oy: -7, life: life * 1.2, s0: S * 1.1, s1: S * 1.3, rot, vr: vr * 0.8, color, alpha: 0.26 });
      this.add({ tex: 'wispB', x: 0, y: 0, follow, ox: Math.cos(a) * reach * 0.6, oy: -7 + Math.sin(a) * reach * 0.6, life: 0.28, s0: reach * 1.1, s1: reach * 1.8, rot: a, vr: dir * 3, color, alpha: 0.22 });
    }
  }

  /** Coup qui porte : éclat, étincelles dans le sens du coup ; critique : étoile, anneau, onde. */
  impact(x: number, y: number, a: number, color: string, crit: boolean, armored = false): void {
    // Un coup qui en touche plusieurs au même endroit : les éclats s'additionneraient en tache
    // blanche ; à partir du troisième, seules les étincelles restent.
    if (++this.impacts > 2) {
      this.sparks(x, y, a, 0.5, crit ? 4 : 2, 180, color);
      return;
    }
    if (armored) {
      this.burst(x, y, 10, '#a8b8e0', 'starB', 0.16);
      this.sparks(x, y, a + Math.PI, 0.9, 6, 170, '#c8d8ff', '#ffffff', 0.8);
      return;
    }
    this.burst(x, y, crit ? 14 : 9, color, crit ? 'starBig' : 'flash', crit ? 0.2 : 0.13);
    this.sparks(x, y, a, crit ? 0.7 : 0.5, crit ? 9 : 4, crit ? 240 : 180, color);
    this.add({ tex: 'scratch', x, y, life: 0.12, s0: crit ? 20 : 14, s1: crit ? 26 : 18, rot: a + Math.PI / 4, color: '#ffffff', color2: color, alpha: 0.55 });
    if (crit) {
      this.add({ tex: 'ring', x, y, life: 0.26, s0: 6, s1: 40, color: '#ffe08a', alpha: 0.7, lamp: 60, lampI: 0.6 });
      this.add({ tex: 'cross', x, y, life: 0.22, s0: 20, s1: 38, rot: 0, color: '#fff3c0', alpha: 0.6 });
    }
  }

  /** Ennemi vaincu : flash, gerbe, fumée d'âme et une âme qui monte. */
  kill(x: number, y: number, color: string, big = false): void {
    const k = big ? 1.8 : 1;
    this.burst(x, y, 11 * k, color, 'starC', 0.2);
    this.sparks(x, y, -Math.PI / 2, Math.PI, 6 * k, 190 * k, color);
    for (let i = 0; i < (big ? 4 : 2); i++) {
      this.add({ tex: 'smokeB', x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 30, vy: -14 - Math.random() * 16, drag: 1.5, life: 0.5 + Math.random() * 0.3, s0: 12 * k, s1: 24 * k, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2, color: '#2a1838', alpha: 0.24, add: 0 });
    }
    this.add({ tex: 'wispA', x, y: y - 4, vy: -34, drag: 0.8, life: 0.8, s0: 10 * k, s1: 18 * k, fadeIn: 0.15, color: '#ffffff', color2: color, alpha: 0.5 });
    this.add({ tex: 'ringSoft', x, y: y + 4, life: 0.35, s0: 8, s1: 34 * k, ground: 0.45, color, alpha: 0.55 });
    if (big) this.shock(x, y, 60, 0.45, 0.45);
  }

  /** Éclair de bouche : la flamme du tir, un halo, une bouffée de fumée. */
  muzzle(x: number, y: number, a: number, color: string, big = false): void {
    const k = big ? 1.6 : 1;
    const tex: VfxTex = big ? 'muzzleB' : Math.random() < 0.5 ? 'muzzleA' : 'muzzleC';
    // Les flammes du pack pointent vers le haut.
    this.add({ tex, x: x + Math.cos(a) * 6 * k, y: y + Math.sin(a) * 6 * k, life: 0.07, s0: 15 * k, s1: 19 * k, aspect: 0.8, rot: a + Math.PI / 2, color: '#fff2c0', color2: color });
    this.add({ tex: 'glow', x, y, life: 0.08, s0: 14 * k, s1: 18 * k, color, alpha: 0.5, lamp: 46 * k, lampI: 0.8 });
    if (big || Math.random() < 0.4) this.add({ tex: 'smokeA', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 10, drag: 3, life: 0.4, s0: 6 * k, s1: 14 * k, rot: Math.random() * 6, vr: 1, color: '#d8c8c0', alpha: 0.12, add: 0 });
  }

  /** Explosion : boule de feu qui tourne, fumée sombre, étincelles, anneau, onde, éclair. */
  explode(x: number, y: number, r: number, color: string, hot = '#ffcf70'): void {
    const k = r / 30;
    this.add({ tex: 'flash', x, y, life: 0.12, s0: r * 1.2, s1: r * 1.8, color: '#ffffff', color2: hot, alpha: 0.8 });
    this.add({ tex: 'glow', x, y, life: 0.45, s0: r * 1.8, s1: r * 2.6, color, alpha: 0.4, lamp: r * 5, lampI: 0.75 });
    for (let i = 0; i < Math.round(4 * this.density); i++) {
      const ang = Math.random() * Math.PI * 2;
      this.add({
        tex: i % 2 ? 'fireA' : 'fireB',
        x: x + Math.cos(ang) * r * 0.2,
        y: y + Math.sin(ang) * r * 0.2,
        vx: Math.cos(ang) * 40 * k,
        vy: Math.sin(ang) * 40 * k - 12,
        drag: 4,
        life: 0.3 + Math.random() * 0.15,
        s0: r * 0.7,
        s1: r * 1.25,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 4,
        color: hot,
        color2: color,
        alpha: 0.95,
      });
    }
    for (let i = 0; i < Math.round(4 * this.density); i++) {
      const ang = Math.random() * Math.PI * 2;
      this.add({
        tex: i % 3 === 0 ? 'smokeC' : 'smokeA',
        x: x + Math.cos(ang) * r * 0.3,
        y: y + Math.sin(ang) * r * 0.3,
        vx: Math.cos(ang) * 26 * k,
        vy: Math.sin(ang) * 20 * k - 18,
        drag: 1.6,
        life: 0.6 + Math.random() * 0.4,
        s0: r * 0.6,
        s1: r * 1.5,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 1.2,
        fadeIn: 0.12,
        color: '#2a1a24',
        alpha: 0.3,
        add: 0,
      });
    }
    this.sparks(x, y, 0, Math.PI, 10 * Math.min(2, k), 240 * Math.min(1.6, k), color, hot);
    this.add({ tex: 'ringThick', x, y, life: 0.34, s0: r * 0.4, s1: r * 2.3, ground: 0.5, color: hot, color2: color, alpha: 0.55 });
    this.add({ tex: 'scorchB', x, y, life: 0.2, s0: r * 0.7, s1: r * 1.3, rot: Math.random() * 6, color: hot, color2: color, alpha: 0.6 });
    this.shock(x, y, r * 2.6, 0.45, Math.min(0.8, 0.35 + k * 0.2));
    this.pulse({ ca: 0.002 * Math.min(2, k), flash: Math.min(0.08, 0.025 * k), color: hot });
  }

  /** Onde au sol (gardiens, Ultime) : anneau écrasé en ellipse, et l'image qui ondule. */
  groundRing(x: number, y: number, r: number, color: string, life = 0.5): void {
    this.add({ tex: 'ringThick', x, y, life, s0: r * 0.3, s1: r * 2.2, ground: 0.5, color: '#ffffff', color2: color, alpha: 0.6 });
    this.add({ tex: 'smokeRing', x, y, life: life * 1.2, s0: r * 0.5, s1: r * 2.4, ground: 0.5, color: '#3a2840', alpha: 0.18, add: 0 });
    this.shock(x, y, r * 2.2, life, 0.5);
  }

  /** Ruée : un sillage de vent et un peu de poussière au départ. */
  dash(x: number, y: number, a: number, color: string): void {
    this.add({ tex: 'traceB', x: x - Math.cos(a) * 12, y: y - Math.sin(a) * 12, vx: Math.cos(a) * 0.01, vy: Math.sin(a) * 0.01, stretch: 1, life: 0.2, s0: 30, s1: 20, color, alpha: 0.4 });
    for (let i = 0; i < 3; i++) {
      this.add({ tex: 'smokeA', x: x + (Math.random() - 0.5) * 8, y: y + 4, vx: -Math.cos(a) * 30 + (Math.random() - 0.5) * 20, vy: -6, drag: 3, life: 0.4, s0: 6, s1: 12, rot: Math.random() * 6, color: '#cbb8a8', alpha: 0.18, add: 0 });
    }
  }

  /** Esquive parfaite : étoile en croix, anneau qui s'ouvre, l'image se fige. */
  perfect(x: number, y: number): void {
    this.add({ tex: 'cross', x, y, life: 0.4, s0: 24, s1: 60, color: '#e8f4ff', color2: '#7ad8ff', alpha: 0.7 });
    this.add({ tex: 'ring', x, y, life: 0.45, s0: 8, s1: 100, color: '#bfeaff', alpha: 0.6 });
    this.add({ tex: 'halo', x, y, life: 0.5, s0: 20, s1: 60, color: '#7ad8ff', alpha: 0.35, lamp: 90, lampI: 0.7 });
    this.shock(x, y, 100, 0.45, 0.45);
    this.pulse({ ca: 0.004 });
  }

  /** L'Ultime se déclenche : cercles magiques au sol, colonne de lumière, onde, éclair, flou radial. */
  ultimate(x: number, y: number, color: string): void {
    this.add({ tex: 'magicA', x, y, life: 1, s0: 20, s1: 92, ground: 0.55, vr: 2.2, fadeIn: 0.08, color: '#fff1c0', color2: color, alpha: 0.55 });
    this.add({ tex: 'magicB', x, y, life: 1.1, s0: 40, s1: 120, ground: 0.55, vr: -1.6, fadeIn: 0.08, color, alpha: 0.4 });
    this.add({ tex: 'light', x, y: y - 16, life: 0.6, s0: 24, s1: 80, color: '#fff8e0', color2: color, alpha: 0.5, lamp: 190, lampI: 1 });
    this.add({ tex: 'starBig', x, y: y - 12, life: 0.4, s0: 20, s1: 64, rot: 0.3, color: '#ffffff', color2: color, alpha: 0.8 });
    for (let i = 0; i < 2; i++) this.add({ tex: 'ring', x, y, life: 0.55 + i * 0.15, s0: 10, s1: 110 + i * 40, ground: 0.55, color: '#ffffff', color2: color, alpha: 0.6 });
    this.sparks(x, y - 10, -Math.PI / 2, Math.PI, 26, 300, color);
    this.shock(x, y, 190, 0.7, 0.7);
    this.pulse({ flash: 0.2, color: '#fff4d8', ca: 0.006, zoom: 0.25, x, y });
  }

  /** Pendant l'Ultime : braises qui tourbillonnent autour de Cayenne. */
  ultAura(x: number, y: number, color: string, dt: number): void {
    if (Math.random() > dt * 40 * this.density) return;
    const ang = Math.random() * Math.PI * 2;
    const rr = 10 + Math.random() * 16;
    this.add({ tex: Math.random() < 0.5 ? 'flameA' : 'flameB', x: x + Math.cos(ang) * rr, y: y - 6 + Math.sin(ang) * rr * 0.5, vx: -Math.sin(ang) * 40, vy: -30 - Math.random() * 30, drag: 2, life: 0.45, s0: 8, s1: 3, color: '#fff1c0', color2: color, alpha: 0.9 });
  }

  /** Soin : étincelles qui montent, un halo vert. */
  heal(x: number, y: number): void {
    this.add({ tex: 'halo', x, y: y - 6, life: 0.55, s0: 14, s1: 40, color: '#7aff9a', alpha: 0.4, lamp: 70, lampI: 0.6 });
    for (let i = 0; i < Math.round(7 * this.density); i++) {
      this.add({ tex: i % 3 ? 'twinkle' : 'starB', x: x + (Math.random() - 0.5) * 22, y: y + (Math.random() - 0.5) * 10, vy: -30 - Math.random() * 40, drag: 1.5, life: 0.6 + Math.random() * 0.4, s0: 7, s1: 2, rot: Math.random(), fadeIn: 0.2, color: '#d8ffe0', color2: '#4aff7a' });
    }
  }

  /** Objet ramassé, coffre, carte : une étincelle dorée. */
  sparkle(x: number, y: number, color = '#ffd860', n = 8): void {
    this.add({ tex: 'starC', x, y, life: 0.35, s0: 10, s1: 30, rot: Math.random(), color: '#ffffff', color2: color });
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      this.add({ tex: 'twinkle', x, y, vx: Math.cos(ang) * 60, vy: Math.sin(ang) * 60 - 20, drag: 3, life: 0.5, s0: 6, s1: 1, color });
    }
  }

  /** Coup reçu par Cayenne : éclair rouge sur l'image, aberration. */
  hurt(x: number, y: number): void {
    this.burst(x, y - 8, 10, '#ff3b5c', 'flash', 0.15);
    this.pulse({ flash: 0.07, color: '#ff2040', ca: 0.006 });
  }

  /** Gardien : changement de phase (éclair, onde, flou radial) et chute. */
  bossPhase(x: number, y: number, color: string): void {
    this.add({ tex: 'starBig', x, y: y - 14, life: 0.5, s0: 30, s1: 110, color: '#ffffff', color2: color, alpha: 0.75 });
    this.add({ tex: 'light', x, y: y - 14, life: 0.6, s0: 40, s1: 140, color, alpha: 0.35, lamp: 220, lampI: 0.9 });
    this.groundRing(x, y, 90, color, 0.7);
    this.pulse({ flash: 0.18, color: '#ffffff', ca: 0.008, zoom: 0.3, x, y });
  }

  bossDeath(x: number, y: number, color: string): void {
    this.explode(x, y - 10, 46, color);
    this.bossPhase(x, y, color);
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      this.add({ tex: 'wispA', x: x + Math.cos(ang) * 10, y: y - 10, vx: Math.cos(ang) * 40, vy: -60, drag: 1, life: 1.3, s0: 16, s1: 40, fadeIn: 0.1, color: '#ffffff', color2: color, alpha: 0.8 });
    }
  }

  /** Lance de braise (tir secondaire des akimbo) : un trait de feu qui traverse l'écran. */
  lance(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const a = Math.atan2(y1 - y0, x1 - x0);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    this.add({ tex: 'traceB', x: mx, y: my, vx: Math.cos(a) * 0.01, vy: Math.sin(a) * 0.01, stretch: 1, life: 0.28, s0: len, s1: len, aspect: 0.06, color: '#fff0c0', color2: color, alpha: 0.85 });
    this.add({ tex: 'arc', x: mx, y: my, life: 0.2, s0: len * 1.05, aspect: 5, rot: a, color: '#ffe0a0', color2: color, alpha: 0.6, lamp: 110, lampI: 0.8 });
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      this.add({ tex: 'glow', x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, life: 0.3, s0: 14, s1: 6, color, alpha: 0.45, lamp: 50, lampI: 0.5 });
    }
    this.sparks(x1, y1, a, 0.6, 6, 220, color);
    this.shock(x0, y0, 50, 0.3, 0.35);
  }

  /** Iaï (coup chargé du katana) : une coupe nette, blanche puis rouge, tout le long de la ligne. */
  iai(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const a = Math.atan2(y1 - y0, x1 - x0);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const v = { vx: Math.cos(a) * 0.01, vy: Math.sin(a) * 0.01, stretch: 1 };
    this.add({ tex: 'traceB', x: mx, y: my, ...v, life: 0.28, s0: len * 1.05, s1: len * 1.1, aspect: 0.05, color: '#ffffff', color2: color, alpha: 0.8 });
    this.add({ tex: 'traceB', x: mx, y: my, ...v, life: 0.35, s0: len, s1: len * 1.15, aspect: 0.12, color, alpha: 0.32 });
    this.add({ tex: 'starC', x: x1, y: y1, life: 0.25, s0: 14, s1: 34, color: '#ffffff', color2: color, lamp: 70, lampI: 0.7 });
    this.sparks(x1, y1, a, 0.5, 8, 260, color);
    this.shock(mx, my, len * 0.6, 0.35, 0.4);
  }

  /** Éclair (Sichuan, Sanshō) entre deux points. */
  bolt(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    this.add({ tex: 'arc', x: (x0 + x1) / 2, y: (y0 + y1) / 2, life: 0.16, s0: len * 1.1, aspect: 4, rot: a, color: '#ffffff', color2: color, lamp: Math.min(120, len * 0.8), lampI: 0.9 });
    this.burst(x1, y1, 9, color, 'flash', 0.14);
  }

  // ── Une image ───────────────────────────────────────────────────────────────

  update(dt: number): void {
    const ps = this.ps;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      if (p.drag) {
        const f = Math.exp(-p.drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      p.vy += p.grav * dt;
      p.ox += p.vx * dt;
      p.oy += p.vy * dt;
      p.rot += p.vr * dt;
      ps[w++] = p;
    }
    ps.length = w;
    let s = 0;
    for (const k of this.shocks) {
      k.t += dt;
      if (k.t < k.life) this.shocks[s++] = k;
    }
    this.shocks.length = s;
  }

  /** Les impulsions de l'image retombent en temps réel, même pendant un arrêt sur impact. */
  tick(rdt: number): void {
    this.impacts = 0;
    if (this.focusT > 0) {
      this.focusT -= rdt;
      this.focus = Math.min(1, this.focus + rdt * 10);
    } else this.focus = Math.max(0, this.focus - rdt * 2.5);
    this.flash *= Math.exp(-rdt * 9);
    this.ca *= Math.exp(-rdt * 8);
    this.zoom *= Math.exp(-rdt * 7);
  }

  draw(r: Renderer): void {
    for (const p of this.ps) {
      const k = p.t / p.life;
      const size = p.s0 + (p.s1 - p.s0) * k;
      const fadeIn = p.fadeIn > 0 ? Math.min(1, k / p.fadeIn) : 1;
      const fadeOut = 1 - Math.pow(k, 1.6);
      // Les effets lumineux restent en retrait : l'action (ennemis, projectiles, Cayenne) d'abord.
      const a = p.alpha * fadeIn * fadeOut * (p.add ? 0.78 * (1 - 0.5 * this.calm) : 1 - 0.25 * this.calm);
      const x = (p.follow ? p.follow.x : p.x) + p.ox;
      const y = (p.follow ? p.follow.y : p.y) + p.oy;
      const color = mix(p.color, p.color2, Math.min(1, k * 1.4));
      if (p.lamp) r.light(x, y, p.lamp * (0.7 + 0.3 * (1 - k)), color, p.lampI * (1 - k) * fadeIn);
      if (p.stretch && (p.tex === 'trace' || p.tex === 'traceB')) {
        const v = Math.hypot(p.vx, p.vy);
        r.streak(p.tex, x, y, Math.atan2(p.vy, p.vx), size + v * p.stretch, Math.max(0.8, size * 0.22 * p.aspect), color, a);
      } else if (p.ground) {
        r.sprite(p.tex, x, y, size, size * p.ground, p.rot, color, a, p.add);
      } else {
        r.sprite(p.tex, x, y, size * p.aspect, size, p.rot, color, a, p.add);
      }
    }
  }

  /** Réglages de l'image : la terre, puis les impulsions du moment. */
  look(r: Renderer, biome: string, fog: string, time: number, quality: number, playing = true): void {
    const f = this.frame;
    Object.assign(f, neutralFrame(), LOOKS[biome] ?? {});
    const fc = rgb01(fog);
    f.fogTop = [fc[0], fc[1], fc[2], 0.3];
    f.fogBot = [fc[0], fc[1], fc[2], 0.16];
    // En plein combat, rien ne floute le terrain : le flou de bascule est réservé aux cinématiques.
    if (playing) f.tilt = 0;
    if (quality < 2) {
      f.streak = 0;
      f.rays = 0;
      f.tilt = 0;
    }
    f.time = time;
    f.flash = [...rgb01(this.flashColor), Math.min(0.85, this.flash) * (1 - 0.6 * this.calm)] as [number, number, number, number];
    f.ca += this.ca;
    f.focus = Math.max(f.focus, this.focus);
    if (this.zoom > 0.01) {
      f.zoom = this.zoom;
      f.zoomC = [(this.zoomX - r.camX) * r.scale, (this.zoomY - r.camY) * r.scale];
    }
    f.shocks = this.shocks.map((s) => {
      const k = s.t / s.life;
      const e = 1 - Math.pow(1 - k, 2.2);
      return [(s.x - r.camX) * r.scale, (s.y - r.camY) * r.scale, (s.r0 + (s.r1 - s.r0) * e) * r.scale, s.k * (1 - k) * 0.9] as [number, number, number, number];
    });
    for (const [x, y, rad, k] of this.live) f.shocks.push([(x - r.camX) * r.scale, (y - r.camY) * r.scale, rad * r.scale, k]);
    this.live.length = 0;
    r.fx = f;
  }
}
