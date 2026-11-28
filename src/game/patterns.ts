// Motifs de tir des ennemis, dans l'esprit des « bullet hell » d'arcade : des projectiles très
// lisibles, rangés en quatre familles reconnaissables à leur couleur et à leur forme, et des
// motifs qui se lisent d'un coup d'œil (anneaux, spirales, éventails, murs avec une brèche,
// rafales, mines), plus des ondes de choc au sol qu'on franchit d'une ruée.
//
// Le nombre de projectiles suit la densité (réglage du joueur, et montée au fil des vagues).

import { TAU } from '../core/rng';
import type { Enemy, Shot } from './enemies';
import type { Game } from './game';

/** Familles de projectiles : orbe (lente, orange), trait (rapide, cyan), grosse orbe (lente,
 * violette, éclate parfois en anneau), mine (s'arrête, clignote, puis fonce sur Cayenne). */
export type Fam = 'orb' | 'bolt' | 'big' | 'mine';

export const FAM: Record<Fam, Shot> = {
  orb: { color: '#ff8a3a' },
  bolt: { color: '#5ae8ff' },
  big: { color: '#c06bff' },
  mine: { color: '#ff3b8a' },
};

/** Rayon de collision de chaque famille. */
const RADIUS: Record<Fam, number> = { orb: 3, bolt: 2.5, big: 5.5, mine: 3.5 };

export interface ShotOpts {
  fam?: Fam;
  /** Accélération (px/s²), bornée par `min` et `max`. */
  acc?: number;
  min?: number;
  max?: number;
  /** Virage constant (rad/s) : les bras d'une spirale qui s'enroulent. */
  curve?: number;
  /** Mine : reste en place `hold` secondes, puis fonce sur Cayenne à `launch` px/s. */
  hold?: number;
  launch?: number;
  /** Grosse orbe : éclate au bout de `split` secondes en `splitN` orbes. */
  split?: number;
  splitN?: number;
  /** Tête chercheuse douce (rad/s). */
  home?: number;
  life?: number;
}

/** Nombre de projectiles d'un motif, selon la densité du moment (jamais moins d'un). */
export function count(g: Game, n: number): number {
  return Math.max(1, Math.round(n * g.density));
}

/** D'où partent les tirs d'un ennemi : un peu au-dessus de ses pieds, selon sa taille. */
function origin(e: Enemy): [number, number] {
  return [e.x, e.y - (e.boss ? 12 : 6 * e.scale) - e.z];
}

export function shot(g: Game, x: number, y: number, a: number, speed: number, dmg: number, o: ShotOpts = {}): void {
  const fam = o.fam ?? 'orb';
  g.enemyBullet(x, y, a, speed, dmg, FAM[fam], o.life ?? 4.5, { ...o, fam, r: RADIUS[fam] });
}

/** Anneau complet de `n` projectiles (avant densité), décalé de `off`. */
export function ring(g: Game, e: Enemy, n: number, speed: number, off = 0, o: ShotOpts = {}, dmg = e.dmg * 0.7): void {
  const [x, y] = origin(e);
  const k = count(g, n);
  for (let i = 0; i < k; i++) shot(g, x, y, off + (i / k) * TAU, speed, dmg, o);
}

/** Éventail de `n` projectiles centré sur l'angle `a`, ouvert de `spread` en tout. */
export function arc(g: Game, e: Enemy, n: number, a: number, spread: number, speed: number, o: ShotOpts = {}, dmg = e.dmg * 0.7): void {
  const [x, y] = origin(e);
  const k = count(g, n);
  for (let i = 0; i < k; i++) shot(g, x, y, a + (k === 1 ? 0 : (i / (k - 1) - 0.5) * spread), speed, dmg, o);
}

/** Rafale : `n` projectiles dans la même direction, chacun un peu plus rapide — une ligne
 * qui s'étire en volant. */
export function stream(g: Game, e: Enemy, n: number, a: number, speed: number, step: number, o: ShotOpts = {}, dmg = e.dmg * 0.7): void {
  const [x, y] = origin(e);
  const k = count(g, n);
  for (let i = 0; i < k; i++) shot(g, x, y, a, speed + i * step, dmg, o);
}

/** Mur : une ligne de projectiles perpendiculaire à la direction `a`, qui avance d'un bloc,
 * avec une brèche (largeur `gap` en projectiles) placée au hasard — il faut la trouver. */
export function wall(g: Game, e: Enemy, a: number, n: number, gap: number, speed: number, o: ShotOpts = {}, dmg = e.dmg * 0.7): void {
  const [x, y] = origin(e);
  const k = Math.max(gap + 3, count(g, n));
  const hole = Math.floor(g.rng.next() * (k - gap - 1)) + 1;
  const px = -Math.sin(a);
  const py = Math.cos(a);
  const spacing = 9;
  for (let i = 0; i < k; i++) {
    if (i >= hole && i < hole + gap) continue;
    const off = (i - (k - 1) / 2) * spacing;
    shot(g, x + px * off, y + py * off * 0.85, a, speed, dmg, o);
  }
}

/** Mines posées en cercle autour de l'ennemi : elles clignotent, puis foncent sur Cayenne
 * l'une après l'autre. */
export function mines(g: Game, e: Enemy, n: number, radius: number, hold: number, launch: number, dmg = e.dmg * 0.7): void {
  const [x, y] = origin(e);
  const k = count(g, n);
  const off = g.rng.angle();
  for (let i = 0; i < k; i++) {
    const a = off + (i / k) * TAU;
    shot(g, x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.8, a, 0, dmg, { fam: 'mine', hold: hold + i * 0.09, launch, life: hold + 3 });
  }
}

/** Onde de choc au sol, qui s'élargit depuis (x, y) : on la franchit d'une ruée (c'est une
 * esquive parfaite), ou on passe par sa brèche s'il y en a une. */
export function shock(g: Game, x: number, y: number, speed: number, max: number, dmg: number, gap = 0): void {
  g.shockwave(x, y, speed, max, dmg, gap > 0 ? { gap, gapA: Math.atan2(g.player.y - y, g.player.x - x) + Math.PI + g.rng.range(-1.2, 1.2) } : {});
}

/** Un bras de spirale de plus : à appeler à intervalles réguliers ; `e.spin` tourne. */
export function spiral(g: Game, e: Enemy, arms: number, step: number, speed: number, o: ShotOpts = {}, dmg = e.dmg * 0.6): void {
  const [x, y] = origin(e);
  e.spin += step;
  for (let k = 0; k < arms; k++) shot(g, x, y, e.spin + (k * TAU) / arms, speed, dmg, o);
}

/** Angle vers Cayenne depuis le point de tir de l'ennemi. */
export function toward(g: Game, e: Enemy): number {
  const [x, y] = origin(e);
  return Math.atan2(g.player.y - 7 - y, g.player.x - x);
}
