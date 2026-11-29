// Bestiaire : 39 créatures (sprites du pack Ninja Adventure) animées par une vingtaine de
// comportements. Chaque attaque est annoncée au sol avant de frapper, et chaque espèce a sa
// signature de tir, dans l'esprit des « bullet hell » (voir patterns.ts) : anneaux, éventails,
// rafales, murs à brèche, spirales, mines, ondes de choc au sol.

import { T } from '../core/i18n';
import { TAU } from '../core/rng';
import type { Affix } from './elites';
import type { Game } from './game';
import { arc, count, mines, ring, shock, shot, spiral, stream, toward, wall } from './patterns';

export interface Telegraph {
  kind: 'cone' | 'circle' | 'line' | 'charge';
  r: number;
  /** Progression 0 → 1 de l'annonce. */
  p: number;
  /** Demi-angle d'un cône. */
  half?: number;
}

/** Apparence d'un projectile ennemi. */
export interface Shot {
  color: string;
  /** Bande d'animation dans la planche d'effets. */
  spr?: string;
  /** Orienté selon sa trajectoire. */
  rot?: boolean;
  spin?: boolean;
}

export interface Enemy {
  id: number;
  def: EnemyDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Recul subi. */
  kx: number;
  ky: number;
  r: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  state: string;
  t: number;
  cd: number;
  n: number;
  /** Compteur de cycle (gardiens). */
  m: number;
  /** Direction verrouillée d'une attaque. */
  ax: number;
  ay: number;
  /** Point visé (bonds, téléportations). */
  tx: number;
  ty: number;
  face: number;
  /** Orientation du sprite : 0 bas, 1 haut, 2 gauche, 3 droite. */
  dir: number;
  anim: number;
  /** > 0 : affiche la pose d'attaque. */
  pose: number;
  z: number;
  flash: number;
  /** Gardien : temps restant de son animation « touché » (négatif : depuis combien de temps elle est finie). */
  hurtT: number;
  /** > 0 : vacille sous un coup (comportement suspendu) ; négatif : depuis combien de temps il a repris pied. */
  stun: number;
  /** Direction du dernier coup reçu (NaN : aucun coup orienté). */
  hitA: number;
  /** Angle courant des spirales et des anneaux tournants (motifs de tir), et minuterie d'un motif. */
  spin: number;
  pt: number;
  squash: number;
  alpha: number;
  /** > 0 : en train de se matérialiser. */
  spawnT: number;
  burn: number;
  burnDps: number;
  burnTick: number;
  chill: number;
  elite: boolean;
  /** Variantes d'une élite (bouclier, écho…) et leur état ; null pour un ennemi ordinaire. */
  affix: Affix | null;
  boss: boolean;
  scale: number;
  tier: number;
  dead: boolean;
  contact: boolean;
  /** Intouchable et invisible (sous terre, téléporté). */
  hidden: boolean;
  /** Multiplicateur de dégâts subis (carapace). */
  armor: number;
  orbitCd: number;
  /** Tour d'attaque : secondes pendant lesquelles il compte parmi ceux qui attaquent (voir
   * `Game.mayAttack`). */
  atk: number;
  tele: Telegraph | null;
  blink: boolean;
  /** Sprite retenu (variante de palier) et rotation de teinte. */
  skin: string;
  hue: number;
  /** Animation courante d'un gardien et son avancement. */
  strip: string;
  ft: number;
  fps: number;
  loop: boolean;
}

export type AI = (e: Enemy, g: Game, dt: number) => void;

export interface EnemyDef {
  id: string;
  name: string;
  /** Variantes de sprite, une par palier (au-delà : teinte décalée). */
  sprites: string[];
  ai: AI;
  hp: number;
  dmg: number;
  speed: number;
  r: number;
  cost: number;
  /** Sensibilité au recul (0 = inébranlable). */
  kb: number;
  fly?: boolean;
  contact?: boolean;
  boss?: boolean;
  scale?: number;
  light?: string;
  shot: Shot;
  /** Paramètres du comportement. */
  p?: Record<string, number>;
  /** Créature invoquée (chamans). */
  minion?: string;
}

// ── Outils communs ──

export function aim(e: Enemy, g: Game): [number, number, number] {
  const dx = g.player.x - e.x;
  const dy = g.player.y - e.y;
  const d = Math.hypot(dx, dy) || 0.001;
  return [dx / d, dy / d, d];
}

export function steer(e: Enemy, tx: number, ty: number, speed: number, dt: number, accel = 9): void {
  const k = Math.min(1, accel * dt);
  e.vx += (tx * speed - e.vx) * k;
  e.vy += (ty * speed - e.vy) * k;
}

export function stop(e: Enemy, dt: number): void {
  const k = Math.min(1, 14 * dt);
  e.vx -= e.vx * k;
  e.vy -= e.vy * k;
}

const P = (e: Enemy, key: string, fallback: number): number => e.def.p?.[key] ?? fallback;

function go(e: Enemy, state: string, t: number): void {
  e.state = state;
  e.t = t;
}

/** Regarde vers un vecteur (met à jour l'orientation du sprite). */
export function look(e: Enemy, dx: number, dy: number): void {
  e.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0;
  if (Math.abs(dx) > 0.2) e.face = dx > 0 ? 1 : -1;
}

/** Éventail de `n` projectiles espacés de `spread` : des traits s'ils sont rapides, des orbes sinon. */
export function fan(e: Enemy, g: Game, n: number, base: number, spread: number, speed: number, dmg = e.dmg, life = 4, y = 7): void {
  const k = count(g, n);
  const fam = speed >= 115 ? 'bolt' : 'orb';
  for (let i = 0; i < k; i++) shot(g, e.x, e.y - y * e.scale, base + (i - (k - 1) / 2) * spread * (n / k), speed, dmg, { fam, life });
}

/** Anneau d'orbes autour de l'ennemi. */
export function ringShot(e: Enemy, g: Game, n: number, speed: number, offset = 0, life = 4, dmg = e.dmg * 0.7, curve = 0): void {
  const k = count(g, n);
  for (let i = 0; i < k; i++) shot(g, e.x, e.y - 5 * e.scale, offset + (i / k) * TAU, speed, dmg, { fam: 'orb', life, curve });
}

/** Maintient une distance : fuit de près, approche de loin, tourne autour sinon. */
function kite(e: Enemy, g: Game, dt: number, near: number, far: number): number {
  const [dx, dy, d] = aim(e, g);
  if (e.n === 0) e.n = g.rng.sign();
  if (d < near) steer(e, -dx, -dy, e.speed, dt, 6);
  else if (d > far) steer(e, dx, dy, e.speed, dt, 6);
  else steer(e, -dy * e.n, dx * e.n, e.speed * 0.6, dt, 4);
  return d;
}

// ── Comportements ──

/** Bondit vers Cayenne ; blesse au contact. */
const hopper: AI = (e, g, dt) => {
  const [dx, dy] = aim(e, g);
  if (e.state !== 'hop') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) {
      go(e, 'hop', 0.42);
      const a = Math.atan2(dy, dx) + g.rng.range(-0.35, 0.35);
      e.ax = Math.cos(a);
      e.ay = Math.sin(a);
      e.squash = -0.25;
      look(e, e.ax, e.ay);
    }
  } else {
    e.t -= dt;
    e.z = Math.sin((1 - Math.max(0, e.t) / 0.42) * Math.PI) * 8;
    e.vx = e.ax * e.speed * 2.4;
    e.vy = e.ay * e.speed * 2.4;
    if (e.t <= 0) {
      go(e, 'idle', g.rng.range(0.3, 0.65));
      e.z = 0;
      e.squash = 0.32;
      // Une réception sur trois projette un petit anneau d'orbes lentes.
      if (++e.m % 3 === 0 && g.mayAttack(e, 0.9)) ring(g, e, 4 + Math.min(4, e.tier * 2), 42, g.rng.angle(), { life: 2.4 });
    }
  }
};

/** Fonce en nuée, en zigzag. */
const swarmer: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const w = Math.sin(e.anim * 7 + e.id) * 0.55;
  steer(e, dx - dy * w, dy + dx * w, e.speed, dt, 7);
  // De loin, chacun crache de temps en temps une orbe lente vers Cayenne.
  e.cd -= dt * g.haste;
  if (e.cd <= 0) {
    e.cd = g.rng.range(4, 6.5);
    if (d > 40 && d < 150 && g.mayAttack(e, 0.5)) shot(g, e.x, e.y - 4, toward(g, e), 55, e.dmg * 0.7, { life: 3 });
  }
};

/** Volette puis plonge en piqué. */
const swoop: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'windup') {
    stop(e, dt);
    e.blink = true;
    e.t -= dt * g.haste;
    e.tele = { kind: 'line', r: e.speed * 3.5 * 0.42, p: 1 - Math.max(0, e.t) / 0.5 };
    if (e.t <= 0) go(e, 'swoop', 0.42);
  } else if (e.state === 'swoop') {
    e.vx = e.ax * e.speed * 3.5;
    e.vy = e.ay * e.speed * 3.5;
    e.pose = 0.1;
    e.t -= dt;
    if (e.t <= 0) {
      e.state = 'chase';
      e.cd = g.rng.range(1.8, 3.2);
      if (P(e, 'mines', 0) > 0) mines(g, e, P(e, 'mines', 0), 14, 0.55, 125);
      else arc(g, e, 3, toward(g, e), 0.5, 120, { fam: 'bolt', life: 2 });
    }
  } else {
    const w = Math.sin(e.anim * 5 + e.id) * 0.7;
    steer(e, dx - dy * w, dy + dx * w, e.speed, dt, 5);
    e.cd -= dt * g.haste;
    if (e.cd <= 0 && d < 110 && g.mayAttack(e, 1.3)) {
      go(e, 'windup', 0.5);
      e.ax = dx;
      e.ay = dy;
      look(e, dx, dy);
    }
  }
};

/** Tourne autour de Cayenne et décoche des salves. */
const orbit: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const R = P(e, 'orbit', 74);
  if (e.n === 0) e.n = g.rng.sign();
  const rad = Math.max(-1, Math.min(1, (d - R) / 30));
  // Pendant l'annonce, il ralentit sans cesser de tourner.
  const cast = e.state === 'cast';
  steer(e, -dy * e.n + dx * rad, dx * e.n + dy * rad, e.speed * (cast ? 0.35 : 1), dt, 4);
  if (!cast) {
    e.cd -= dt * g.haste;
    if (e.cd <= 0 && d < R * 1.7 && g.mayAttack(e, 1.2)) go(e, 'cast', 0.45);
    return;
  }
  e.t -= dt * g.haste;
  e.tele = { kind: 'charge', r: 6, p: 1 - Math.max(0, e.t) / 0.45 };
  if (e.t > 0) return;
  e.state = 'fly';
  e.cd = P(e, 'cd', 2.6) * g.rng.range(0.8, 1.2);
  e.pose = 0.3;
  if (P(e, 'pat', 0) === 1) ring(g, e, 6, 44, g.rng.angle(), { curve: e.n * 0.9, life: 3.6 });
  else if (P(e, 'pat', 0) === 2) {
    // Rafale : trois traits en ligne, puis une seconde, décalée.
    stream(g, e, 3, toward(g, e), P(e, 'pspeed', 110), 20, { fam: 'bolt', life: 2.4 });
    g.after(0.22, () => !e.dead && stream(g, e, 3, toward(g, e) + 0.18 * e.n, P(e, 'pspeed', 110), 20, { fam: 'bolt', life: 2.4 }));
  } else fan(e, g, P(e, 'n', 3), Math.atan2(dy, dx), P(e, 'spread', 0.2), P(e, 'pspeed', 100));
  g.sfxAt('shoot', e.x);
};

/** S'approche, arme son coup (cône rouge), frappe, souffle. */
const striker: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const reach = P(e, 'reach', 30) * e.scale;
  const windup = P(e, 'windup', 0.5);
  if (e.state === 'windup') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'cone', r: reach, p: 1 - Math.max(0, e.t) / windup };
    if (e.t <= 0) {
      go(e, 'strike', 0.14);
      e.pose = 0.3;
      g.sfxAt('slash', e.x);
      g.arcFx(e.x, e.y - 6, Math.atan2(e.ay, e.ax), reach, '#ff5a7a');
      const pdx = g.player.x - e.x;
      const pdy = g.player.y - e.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd < reach + 5 && (pd < 8 || (pdx * e.ax + pdy * e.ay) / pd > 0.5)) g.hurtPlayer(e.dmg, e.x, e.y);
      // Le geste projette sa signature : un éventail d'orbes, un mur à brèche (rōnin), ou une
      // onde de choc au sol (moine).
      const a = Math.atan2(e.ay, e.ax);
      const pat = P(e, 'pat', 0);
      if (pat === 1) wall(g, e, a, 7, 2, 62, { life: 2.6 });
      else if (pat === 2) shock(g, e.x, e.y, 120, 96, e.dmg * 0.6);
      else arc(g, e, 5, a, 1.3, 68, { life: 2.2 });
    }
  } else if (e.state === 'strike') {
    e.vx = e.ax * P(e, 'lunge', 150);
    e.vy = e.ay * P(e, 'lunge', 150);
    e.t -= dt;
    if (e.t <= 0) {
      e.m++;
      // Enchaînement : certains frappent deux fois avant de souffler.
      if (e.m < P(e, 'combo', 1)) {
        go(e, 'windup', windup * 0.55);
        e.ax = dx;
        e.ay = dy;
        look(e, dx, dy);
      } else {
        e.m = 0;
        go(e, 'recover', P(e, 'recover', 0.55));
      }
    }
  } else if (e.state === 'recover') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) {
      e.state = 'chase';
      // Il laisse passer un temps avant de reprendre son tour : les autres peuvent frapper.
      e.cd = g.rng.range(0.5, 1.1);
    }
  } else {
    e.cd -= dt;
    if (e.n === 0) e.n = g.rng.sign();
    if (d < reach + 22 && e.cd > 0) steer(e, -dy * e.n - dx * 0.4, dx * e.n - dy * 0.4, e.speed * 0.7, dt, 5);
    else steer(e, dx, dy, e.speed, dt);
    if (d < reach - 4 && e.cd <= 0 && g.mayAttack(e, windup * P(e, 'combo', 1) + 0.6)) {
      go(e, 'windup', windup);
      e.ax = dx;
      e.ay = dy;
      look(e, dx, dy);
    }
  }
};

/** Se place à mi-distance puis traverse Cayenne d'un trait. */
const dasher: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  e.contact = false;
  if (e.state === 'aim') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'line', r: 96, p: 1 - Math.max(0, e.t) / 0.5 };
    if (e.t <= 0) {
      go(e, 'dash', 0.3);
      g.sfxAt('dash', e.x);
    }
  } else if (e.state === 'dash') {
    e.vx = e.ax * 320;
    e.vy = e.ay * 320;
    e.contact = true;
    e.pose = 0.1;
    e.t -= dt;
    // Sillage : des orbes semées le long du trait, qui s'en écartent de part et d'autre.
    e.pt -= dt;
    if (e.pt <= 0) {
      e.pt = 0.07 / Math.min(1.5, g.density);
      const a = Math.atan2(e.ay, e.ax) + (e.m++ % 2 ? Math.PI / 2 : -Math.PI / 2);
      shot(g, e.x, e.y - 4, a, 8, e.dmg * 0.6, { acc: 80, max: 70, life: 2.2 });
    }
    if (e.t <= 0) go(e, 'recover', 0.65);
  } else if (e.state === 'recover') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) e.state = 'chase';
  } else {
    const w = Math.sin(e.anim * 6 + e.id) * 0.8;
    steer(e, dx - dy * w, dy + dx * w, e.speed, dt, 6);
    e.cd -= dt * g.haste;
    if (d < 84 && e.cd <= 0 && g.mayAttack(e, 1.3)) {
      go(e, 'aim', 0.5);
      e.cd = g.rng.range(1.2, 2.2);
      e.ax = dx;
      e.ay = dy;
      look(e, dx, dy);
    }
  }
};

/** Charge en ligne droite ; s'assomme contre un obstacle. */
const charger: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const windup = P(e, 'windup', 0.8);
  e.contact = false;
  switch (e.state) {
    case 'aim':
      stop(e, dt);
      e.t -= dt * g.haste;
      // La visée suit Cayenne jusqu'au dernier tiers de l'annonce.
      if (e.t > windup * 0.33) {
        e.ax = dx;
        e.ay = dy;
        look(e, dx, dy);
      }
      e.blink = e.t < windup * 0.33;
      e.tele = { kind: 'line', r: 170, p: 1 - Math.max(0, e.t) / windup };
      if (e.t <= 0) {
        go(e, 'charge', 0.75);
        g.sfxAt('dash', e.x);
      }
      break;
    case 'charge':
      e.vx = e.ax * P(e, 'charge', 250);
      e.vy = e.ay * P(e, 'charge', 250);
      e.contact = true;
      e.pose = 0.1;
      e.t -= dt;
      if (!e.def.fly && g.world.blocked(e.x + e.ax * (e.r + 3), e.y + e.ay * (e.r + 3), 2)) {
        go(e, 'recover', 1.5);
        e.squash = 0.3;
        g.shake(3);
        g.burst(e.x, e.y - 6, '#fff1b8', 8, 70);
        g.text(e.x, e.y - 22 * e.scale, '★', '#ffe14a', 9);
        chargeEnd(e, g);
      } else if (e.t <= 0) {
        go(e, 'recover', 0.8);
        chargeEnd(e, g);
      }
      break;
    case 'recover':
      stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0) e.state = 'walk';
      break;
    default:
      steer(e, dx, dy, e.speed, dt, 4);
      e.cd -= dt * g.haste;
      if (e.cd <= 0 && d < 150 && g.mayAttack(e, windup + 1.2)) {
        go(e, 'aim', windup);
        e.cd = g.rng.range(2, 3.2);
      }
  }
};

/** Fin d'une charge : les grosses bêtes soulèvent une onde de choc (le tyran y ajoute un anneau
 * d'orbes), les crânes volants crachent une gerbe de traits. */
function chargeEnd(e: Enemy, g: Game): void {
  if (e.def.fly) {
    arc(g, e, 3, toward(g, e), 0.45, 125, { fam: 'bolt', life: 2 });
    return;
  }
  shock(g, e.x, e.y, 115, 70 + 22 * e.scale, e.dmg * 0.6, e.scale < 1.4 ? 0.9 : 0);
  if (e.scale >= 1.4) ring(g, e, 10, 56, g.rng.angle(), { life: 3 });
}

/** Garde ses distances et tire ; `snipe` annonce un tir tendu par une ligne. */
const shooter: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const windup = Math.max(0.5, P(e, 'windup', 0.6));
  const snipe = P(e, 'snipe', 0) > 0;
  if (e.state === 'cast') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (snipe && e.t > 0.25) {
      e.ax = dx;
      e.ay = dy;
    }
    look(e, snipe ? e.ax : dx, snipe ? e.ay : dy);
    e.tele = snipe ? { kind: 'line', r: 190, p: 1 - Math.max(0, e.t) / windup } : { kind: 'charge', r: 6, p: 1 - Math.max(0, e.t) / windup };
    if (e.t <= 0) {
      e.m = P(e, 'burst', 1);
      go(e, 'fire', 0);
    }
    return;
  }
  if (e.state === 'fire') {
    stop(e, dt);
    e.t -= dt;
    if (e.t <= 0) {
      const base = snipe ? Math.atan2(e.ay, e.ax) : Math.atan2(dy, dx);
      const n = P(e, 'n', 1) + (P(e, 'grow', 0) > 0 ? Math.min(2, e.tier) * 2 : 0);
      const sp = P(e, 'pspeed', 85) * Math.min(1.4, g.haste);
      switch (P(e, 'pat', 0)) {
        case 1: // mur avec une brèche (bambou)
          wall(g, e, base, 7 + Math.min(3, e.tier), 2, sp * 0.65, { life: 3.2 });
          break;
        case 2: // anneau qui tourne (tanuki)
          ring(g, e, 8, sp * 0.55, g.rng.angle(), { curve: (e.m % 2 ? 1 : -1) * 0.9, life: 3.4 });
          break;
        case 3: // grosse orbe qui éclate en anneau (sorcier)
          shot(g, e.x, e.y - 8, base, 42, e.dmg * 0.9, { fam: 'big', split: 1.1, splitN: 8 + n, life: 2 });
          break;
        default:
          fan(e, g, n, base, P(e, 'spread', 0.24), sp);
      }
      e.pose = 0.25;
      g.sfxAt('shoot', e.x);
      e.m--;
      e.t = 0.16;
      if (e.m <= 0) {
        e.state = 'kite';
        e.cd = P(e, 'cd', 2.4) * g.rng.range(0.85, 1.2);
      }
    }
    return;
  }
  const range = P(e, 'range', 100);
  kite(e, g, dt, range - 30, range + 30);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && d < range + 90 && g.mayAttack(e, windup + 0.16 * P(e, 'burst', 1) + 0.6)) {
    go(e, 'cast', windup);
    e.ax = dx;
    e.ay = dy;
  }
};

/** Lance des projectiles en cloche : la zone d'impact est marquée au sol. */
const mortar: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'cast') {
    stop(e, dt);
    look(e, dx, dy);
    e.t -= dt * g.haste;
    e.tele = { kind: 'charge', r: 6, p: 1 - Math.max(0, e.t) / 0.6 };
    if (e.t <= 0) {
      const n = P(e, 'n', 1);
      for (let i = 0; i < n; i++) {
        const a = g.rng.angle();
        const off = i === 0 ? 0 : g.rng.range(20, 44);
        g.lob(e.x, e.y - 8, g.player.x + Math.cos(a) * off, g.player.y + Math.sin(a) * off, 1 + i * 0.12, 20, e.dmg, e.def.shot, P(e, 'shock', 0) > 0 ? { shock: 64 } : { burst: 6 });
      }
      e.pose = 0.3;
      g.sfxAt('shoot', e.x);
      e.state = 'kite';
      e.cd = P(e, 'cd', 3) * g.rng.range(0.85, 1.2);
    }
    return;
  }
  kite(e, g, dt, 80, 140);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && d < 190 && g.mayAttack(e, 1.8)) go(e, 'cast', 0.6);
};

/** Avance lentement et libère un anneau de spores. */
const ringer: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'puff') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.squash = 0.25 * Math.sin((1 - e.t / 0.55) * Math.PI * 3);
    e.blink = e.t < 0.2;
    if (e.t <= 0) {
      // Une fleur : deux anneaux de spores qui s'enroulent en sens contraires.
      const n = Math.min(14, 8 + e.tier * 2);
      ringShot(e, g, n, 44, e.anim, 2.6, e.dmg * 0.8, 0.7);
      g.after(0.28, () => !e.dead && ringShot(e, g, n, 44, e.anim + Math.PI / n, 2.6, e.dmg * 0.8, -0.7));
      g.burst(e.x, e.y - 8, e.def.shot.color, 10, 40);
      g.sfxAt('shoot', e.x);
      e.state = 'walk';
      e.cd = g.rng.range(3, 4.2);
      e.squash = -0.3;
    }
    return;
  }
  steer(e, dx, dy, e.speed, dt);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && d < 120 && g.mayAttack(e, 1.4)) go(e, 'puff', 0.55);
};

/** Fonce sur Cayenne et explose. */
const kamikaze: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'fuse') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.blink = Math.floor(e.t * 18) % 2 === 0;
    e.tele = { kind: 'circle', r: 30, p: 1 - Math.max(0, e.t) / 0.55 };
    if (e.t <= 0) {
      if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < 34) g.hurtPlayer(e.dmg, e.x, e.y);
      g.explodeFx(e.x, e.y - 4, 30, e.def.light ?? '#ff7a3c');
      ring(g, e, 8, 82, g.rng.angle(), { life: 1.6 });
      g.killEnemy(e, true);
    }
    return;
  }
  steer(e, dx, dy, e.speed, dt, 2.6);
  if (d < 20) go(e, 'fuse', 0.55);
};

/** Frappe le sol autour de lui. */
const slammer: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const radius = P(e, 'radius', 44) * Math.min(1.3, e.scale);
  if (e.state === 'windup') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'circle', r: radius, p: 1 - Math.max(0, e.t) / 0.85 };
    e.squash = -0.12 * (1 - e.t / 0.85);
    if (e.t <= 0) {
      slam(e, g, radius, P(e, 'rocks', 0), P(e, 'waves', 1));
      e.squash = 0.25;
      e.pose = 0.3;
      go(e, 'recover', 1);
    }
  } else if (e.state === 'recover') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) e.state = 'walk';
  } else {
    steer(e, dx, dy, e.speed, dt, 4);
    if (d < radius - 6 && g.mayAttack(e, 1.6)) go(e, 'windup', 0.85);
  }
};

export function slam(e: Enemy, g: Game, radius: number, rocks: number, waves = 1): void {
  if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < radius + 4) g.hurtPlayer(e.dmg, e.x, e.y);
  g.shake(e.boss ? 9 : 5);
  g.ring(e.x, e.y, 8, radius, '#c8d0e8', 0.3);
  g.fx('rock', e.x, e.y - 4, { fps: 22 });
  g.sfxAt('boom', e.x);
  // Le sol se soulève : une onde de choc à franchir d'une ruée, puis d'autres, avec une brèche.
  for (let i = 0; i < waves; i++) g.after(i * 0.38, () => shock(g, e.x, e.y, 110, radius + 90, e.dmg * 0.6, i > 0 ? 1 : 0));
  if (rocks) ring(g, e, rocks, 70, e.n * 0.26, { life: 3.2 });
}

/** Disparaît, resurgit près de Cayenne et tire en éventail. */
const teleporter: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'vanish':
      stop(e, dt);
      e.t -= dt;
      e.alpha = Math.max(0, e.t / 0.35);
      if (e.t <= 0) {
        e.hidden = true;
        for (let i = 0; i < 12; i++) {
          const a = g.rng.angle();
          const nx = g.player.x + Math.cos(a) * 80;
          const ny = g.player.y + Math.sin(a) * 66;
          if (!g.world.blocked(nx, ny, e.r + 2)) {
            e.x = nx;
            e.y = ny;
            break;
          }
        }
        go(e, 'appear', 0.4);
        g.fx('circle_white', e.x, e.y - 6, { fps: 12 });
      }
      break;
    case 'appear':
      e.t -= dt;
      e.hidden = e.t > 0.2;
      e.alpha = 1 - Math.max(0, e.t / 0.4);
      if (e.t <= 0) {
        e.alpha = 1;
        e.hidden = false;
        look(e, dx, dy);
        if (P(e, 'n', 3) > 3) fan(e, g, P(e, 'n', 3), Math.atan2(dy, dx), 0.26, 84);
        mines(g, e, P(e, 'mines', 4), 16, 0.6, 120);
        e.pose = 0.3;
        g.sfxAt('shoot', e.x);
        go(e, 'idle', g.rng.range(1.6, 2.4));
      }
      break;
    default:
      if (d < 60) steer(e, -dx, -dy, e.speed, dt, 4);
      else steer(e, -dy, dx, e.speed * 0.6, dt, 3);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        if (g.mayAttack(e, 1.4)) go(e, 'vanish', 0.35);
        else e.t = 0.4;
      }
  }
};

/** Chemine sous terre, jaillit sous Cayenne, reste vulnérable un instant. */
const burrower: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'rise':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'circle', r: 22, p: 1 - Math.max(0, e.t) / 0.6 };
      if (e.t <= 0) {
        e.hidden = false;
        e.squash = -0.35;
        if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < 25) g.hurtPlayer(e.dmg, e.x, e.y);
        g.fx('rock', e.x, e.y - 2, { fps: 24 });
        g.shake(3);
        g.sfxAt('boom', e.x);
        ring(g, e, 6, 64, e.anim, { life: 1.8 });
        shock(g, e.x, e.y, 110, 80, e.dmg * 0.5, 1);
        go(e, 'up', 2.4);
      }
      break;
    case 'up':
      steer(e, dx, dy, e.speed * 0.5, dt, 4);
      e.t -= dt;
      if (e.t <= 0) {
        go(e, 'dig', g.rng.range(1.4, 2.6));
        e.hidden = true;
        g.burst(e.x, e.y - 2, '#8a6a4a', 8, 50);
      }
      break;
    default:
      e.hidden = true;
      steer(e, dx, dy, e.speed * 1.7, dt, 6);
      if (g.rng.chance(dt * 16)) g.burst(e.x, e.y, '#8a6a4a', 1, 26);
      e.t -= dt;
      if ((d < 12 || e.t <= 0) && g.mayAttack(e, 1.3)) go(e, 'rise', 0.6);
      else if (e.t <= 0) e.t = 0.4;
  }
};

/** Bondit sur la position de Cayenne : l'impact est marqué au sol. */
const leaper: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  e.contact = false;
  switch (e.state) {
    case 'crouch':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.squash = 0.3 * (1 - e.t / 0.45);
      if (e.t <= 0) {
        go(e, 'leap', 0.5);
        e.squash = -0.3;
        e.ax = (e.tx - e.x) / 0.5;
        e.ay = (e.ty - e.y) / 0.5;
      }
      break;
    case 'leap':
      e.vx = e.ax;
      e.vy = e.ay;
      e.t -= dt;
      e.z = Math.sin((1 - Math.max(0, e.t) / 0.5) * Math.PI) * 22;
      if (e.t <= 0) {
        e.z = 0;
        e.squash = 0.35;
        e.vx = e.vy = 0;
        g.shake(3);
        // Une toile : des orbes qui s'éloignent en s'enroulant.
        ring(g, e, 8, 40, g.rng.angle(), { curve: 0.8, life: 3 });
        go(e, 'recover', 0.8);
      }
      break;
    case 'recover':
      stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0) e.state = 'chase';
      break;
    default:
      steer(e, dx, dy, e.speed, dt, 5);
      e.cd -= dt * g.haste;
      if (d < 110 && e.cd <= 0 && g.mayAttack(e, 1.5)) {
        go(e, 'crouch', 0.45);
        e.cd = g.rng.range(1.6, 2.6);
        e.tx = g.player.x;
        e.ty = g.player.y;
        look(e, dx, dy);
        g.hazard(e.tx, e.ty, 20, 0.95, e.dmg, '#ff5a7a');
      }
  }
};

/** Reste en retrait et soigne ses alliés par vagues. */
const healer: AI = (e, g, dt) => {
  kite(e, g, dt, 110, 160);
  e.cd -= dt * g.haste;
  if (e.cd <= 0) {
    e.cd = 4.5;
    e.pose = 0.4;
    let healed = false;
    for (const o of g.enemies) {
      if (o === e || o.dead || o.boss || o.hp >= o.maxHp || Math.hypot(o.x - e.x, o.y - e.y) > 80) continue;
      o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.18);
      g.fx('aura_white', o.x, o.y - 8, { fps: 10, tint: '#7dff9a' });
      healed = true;
    }
    g.ring(e.x, e.y - 6, 6, 80, '#7dff9a', 0.5);
    if (g.mayAttack(e, 0.8)) ring(g, e, 6, 36, g.rng.angle(), { life: 3 }, 7 * g.director.dmgMul());
    if (healed) g.sfxAt('heal', e.x);
  }
};

/** Crache un jet de flammes qui balaie un cône. */
const breather: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'inhale':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'cone', r: 84, p: 1 - Math.max(0, e.t) / 0.6, half: 0.5 };
      if (e.t <= 0) {
        go(e, 'breath', 0.9);
        e.cd = 0;
      }
      break;
    case 'breath': {
      stop(e, dt);
      e.t -= dt;
      e.cd -= dt;
      e.pose = 0.1;
      if (e.cd <= 0) {
        e.cd = 0.07;
        const sweep = (1 - e.t / 0.9 - 0.5) * 0.9 * e.n;
        shot(g, e.x + e.ax * 6, e.y - 7 + e.ay * 6, Math.atan2(e.ay, e.ax) + sweep, 124, e.dmg * 0.6, { life: 0.8 });
        g.sfxAt('shoot', e.x);
      }
      if (e.t <= 0) {
        ring(g, e, 10, 50, g.rng.angle(), { life: 3 });
        go(e, 'recover', 0.9);
      }
      break;
    }
    case 'recover':
      stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0) e.state = 'walk';
      break;
    default:
      if (d > 74) steer(e, dx, dy, e.speed, dt, 4);
      else stop(e, dt);
      e.cd -= dt * g.haste;
      if (d < 92 && e.cd <= 0 && g.mayAttack(e, 1.9)) {
        go(e, 'inhale', 0.6);
        e.ax = dx;
        e.ay = dy;
        e.n = g.rng.sign();
        look(e, dx, dy);
      }
  }
};

/** Se replie dans sa coquille (presque invulnérable) puis riposte. */
const sheller: AI = (e, g, dt) => {
  const [dx, dy] = aim(e, g);
  e.t -= dt * g.haste;
  if (e.state === 'shell') {
    stop(e, dt);
    e.armor = 0.12;
    e.squash = 0.22;
    if (e.t <= 0 && !g.mayAttack(e, 1.1)) e.t = 0.3;
    if (e.t <= 0) {
      e.armor = 1;
      e.squash = -0.25;
      fan(e, g, 5, Math.atan2(dy, dx), 0.3, 80);
      for (let i = 1; i <= 5; i++) g.after(i * 0.1, () => !e.dead && spiral(g, e, 3, 0.32, 58, { life: 3 }));
      e.pose = 0.3;
      g.sfxAt('shoot', e.x);
      go(e, 'walk', g.rng.range(2.4, 3.4));
    }
  } else {
    steer(e, dx, dy, e.speed, dt, 4);
    if (e.t <= 0) go(e, 'shell', 1.8);
  }
};

/** Fuit et invoque des renforts. */
const summoner: AI = (e, g, dt) => {
  if (e.state === 'cast') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'charge', r: 7, p: 1 - Math.max(0, e.t) / 0.8 };
    if (e.t <= 0) {
      e.pose = 0.4;
      if (g.enemies.length < 12) {
        for (let i = 0; i < 2; i++) {
          const a = g.rng.angle();
          g.spawnEnemy(e.def.minion ?? 'larva', e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 18, i * 0.1);
        }
      }
      g.sfxAt('spawn', e.x);
      wall(g, e, toward(g, e), 8, 2, 52, { life: 3.4 });
      e.state = 'kite';
      e.cd = 5.5;
    }
    return;
  }
  kite(e, g, dt, 120, 170);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && g.mayAttack(e, 1.4)) go(e, 'cast', 0.8);
};

// ── Espèces ──

const ORB: Shot = { color: '#ff5a7a', spr: 'p_ball' };
const def = (d: Omit<EnemyDef, 'shot'> & { shot?: Shot }): EnemyDef => ({ shot: ORB, ...d });

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(
  [
    // Forêt de Jade
    def({ id: 'slime', name: T('Gelée', 'Jelly'), sprites: ['Slime', 'Slime2', 'Slime3', 'Slime4'], ai: hopper, hp: 20, dmg: 8, speed: 34, r: 6, cost: 1, kb: 1, contact: true }),
    def({ id: 'larva', name: T('Larve', 'Grub'), sprites: ['Larva', 'Larva2'], ai: swarmer, hp: 9, dmg: 6, speed: 60, r: 4, cost: 0.5, kb: 1.3, contact: true }),
    def({ id: 'bat', name: T('Chauve-souris', 'Bat'), sprites: ['BlueBat', 'YellowsBat'], ai: swoop, hp: 13, dmg: 7, speed: 48, r: 5, cost: 1, kb: 1.3, fly: true, contact: true }),
    def({ id: 'mushroom', name: T('Champi', 'Shroom'), sprites: ['Mushroom', 'Mushroom2'], ai: ringer, hp: 38, dmg: 8, speed: 24, r: 6, cost: 2.5, kb: 0.6, shot: { color: '#ff8ac0' } }),
    def({ id: 'bamboo', name: T('Bambou vivant', 'Living Bamboo'), sprites: ['Bamboo', 'BambooYellow'], ai: shooter, hp: 30, dmg: 9, speed: 30, r: 6, cost: 2.5, kb: 0.7, shot: { color: '#a8d84a', spr: 'p_plant', rot: true }, p: { n: 3, spread: 0.3, range: 110, cd: 2.8, pspeed: 96, pat: 1 } }),
    // Marais des Kappa
    def({ id: 'kappa', name: 'Kappa', sprites: ['KappaGreen', 'KappaRed'], ai: striker, hp: 34, dmg: 11, speed: 46, r: 6, cost: 2, kb: 0.8 }),
    def({ id: 'snake', name: 'Serpent', sprites: ['Snake', 'Snake2', 'Snake3', 'Snake4'], ai: dasher, hp: 20, dmg: 10, speed: 54, r: 5, cost: 1.5, kb: 1 }),
    def({ id: 'axolot', name: 'Axolotl', sprites: ['Axolot', 'AxolotBlue'], ai: shooter, hp: 24, dmg: 8, speed: 40, r: 6, cost: 2, kb: 1, shot: { color: '#5ac8ff', spr: 'p_ball' }, p: { burst: 3, range: 96, cd: 2.6, windup: 0.45, pspeed: 92 } }),
    def({ id: 'mollusc', name: T('Bernard-l\'ermite', 'Hermit Crab'), sprites: ['Mollusc', 'Mollusc2'], ai: sheller, hp: 46, dmg: 10, speed: 24, r: 7, cost: 2.5, kb: 0.3, shot: { color: '#ffb0a0' } }),
    def({ id: 'octopus', name: T('Poulpe', 'Octopus'), sprites: ['Octopus', 'Octopus2', 'RedOctopus', 'GreenOctopus'], ai: mortar, hp: 28, dmg: 12, speed: 34, r: 6, cost: 3, kb: 0.9, shot: { color: '#5a4a8a', spr: 'p_bomb' } }),
    // Ruines Écarlates
    def({ id: 'skeleton', name: T('Squelette', 'Skeleton'), sprites: ['Skeleton', 'SkeletonDemon'], ai: striker, hp: 34, dmg: 12, speed: 44, r: 6, cost: 2, kb: 0.8 }),
    def({ id: 'spirit', name: T('Esprit', 'Spirit'), sprites: ['Spirit', 'Spirit2'], ai: teleporter, hp: 22, dmg: 10, speed: 40, r: 6, cost: 2.5, kb: 1, fly: true, light: '#b0e0ff', shot: { color: '#b0e0ff', spr: 'p_ball' } }),
    def({ id: 'lantern', name: T('Lanterne hantée', 'Haunted Lantern'), sprites: ['LanternRed', 'LanternGreen'], ai: healer, hp: 26, dmg: 0, speed: 38, r: 6, cost: 3, kb: 1, light: '#ffb060' }),
    def({ id: 'ninja', name: 'Ninja', sprites: ['NinjaDark', 'NinjaRed', 'NinjaGray'], ai: shooter, hp: 22, dmg: 9, speed: 58, r: 5, cost: 2.5, kb: 1.1, shot: { color: '#d8d8ec', spr: 'p_shuriken', spin: true }, p: { n: 3, spread: 0.2, range: 88, cd: 2, windup: 0.35, pspeed: 150 } }),
    def({ id: 'samurai', name: 'Rōnin', sprites: ['Samurai', 'SamuraiRed', 'SamuraiBlue'], ai: striker, hp: 48, dmg: 14, speed: 50, r: 6, cost: 3.5, kb: 0.6, p: { combo: 2, windup: 0.42, reach: 32, pat: 1 } }),
    // Jardin des Cerisiers
    def({ id: 'racoon', name: 'Tanuki', sprites: ['Racoon', 'GoldRacoon'], ai: shooter, hp: 26, dmg: 9, speed: 46, r: 6, cost: 2, kb: 1, shot: { color: '#8ad84a', spr: 'p_plant', rot: true }, p: { n: 2, spread: 0.36, range: 92, cd: 2.2, pspeed: 104, pat: 2 } }),
    def({ id: 'butterfly', name: T('Papillon', 'Butterfly'), sprites: ['Butterfly', 'ButterflyBlue'], ai: orbit, hp: 12, dmg: 7, speed: 54, r: 5, cost: 1.5, kb: 1.4, fly: true, shot: { color: '#ffd76a' }, p: { n: 2, spread: 0.5, pspeed: 60, cd: 2.4, orbit: 64, pat: 1 } }),
    def({ id: 'monk', name: T('Moine', 'Monk'), sprites: ['Monk', 'Monk2'], ai: striker, hp: 40, dmg: 12, speed: 46, r: 6, cost: 2.5, kb: 0.7, p: { windup: 0.45, reach: 28, pat: 2 } }),
    def({ id: 'owl', name: T('Hibou', 'Owl'), sprites: ['Owl', 'Owl2'], ai: orbit, hp: 22, dmg: 9, speed: 56, r: 6, cost: 2.5, kb: 1.2, fly: true, shot: { color: '#e8d0a0', spr: 'p_kunai', rot: true }, p: { n: 3, spread: 0.18, pspeed: 130, cd: 2.8, orbit: 80, pat: 2 } }),
    def({ id: 'tengu', name: T('Petit tengu', 'Lesser Tengu'), sprites: ['Tengu', 'Tengu2'], ai: swoop, hp: 28, dmg: 11, speed: 54, r: 6, cost: 3, kb: 1, fly: true, contact: true, p: { mines: 3 } }),
    // Désert de Cendre
    def({ id: 'flam', name: T('Feu follet', 'Will-o\'-Wisp'), sprites: ['Flam', 'Flam2'], ai: kamikaze, hp: 11, dmg: 16, speed: 90, r: 5, cost: 1.5, kb: 1.2, fly: true, light: '#ff9a4a' }),
    def({ id: 'lizard', name: T('Lézard', 'Lizard'), sprites: ['Lizard', 'Lizard2'], ai: dasher, hp: 24, dmg: 11, speed: 58, r: 5, cost: 2, kb: 1 }),
    def({ id: 'bomber', name: T('Artificier', 'Bombardier'), sprites: ['NinjaBomb'], ai: mortar, hp: 24, dmg: 13, speed: 42, r: 6, cost: 3, kb: 1, shot: { color: '#3a3448', spr: 'p_bomb' }, p: { n: 2, cd: 3.2, shock: 1 } }),
    def({ id: 'beast', name: T('Bête cornue', 'Horned Beast'), sprites: ['Beast', 'Beast2'], ai: charger, hp: 60, dmg: 16, speed: 36, r: 8, cost: 4, kb: 0.4, scale: 1.2 }),
    def({ id: 'dragon', name: T('Dragonnet', 'Drakeling'), sprites: ['Dragon', 'DragonYellow'], ai: breather, hp: 52, dmg: 12, speed: 38, r: 7, cost: 5, kb: 0.5, scale: 1.2, light: '#ff9a4a', shot: { color: '#ff7a2a', spr: 'p_fire' } }),
    // Cavernes de Cristal
    def({ id: 'eye', name: T('Œil errant', 'Wandering Eye'), sprites: ['Eye', 'Eye2'], ai: shooter, hp: 20, dmg: 12, speed: 36, r: 6, cost: 3, kb: 1, fly: true, shot: { color: '#8af0ff', spr: 'p_ball' }, p: { snipe: 1, windup: 0.8, pspeed: 230, range: 120, cd: 2.6 } }),
    def({ id: 'mole', name: T('Taupe', 'Mole'), sprites: ['Mole', 'Mole2'], ai: burrower, hp: 36, dmg: 12, speed: 40, r: 6, cost: 3, kb: 0.6 }),
    def({ id: 'spider', name: T('Araignée', 'Spider'), sprites: ['SpiderRed', 'SpiderYellow'], ai: leaper, hp: 26, dmg: 13, speed: 50, r: 6, cost: 3, kb: 1 }),
    def({ id: 'cyclope', name: T('Cyclope', 'Cyclops'), sprites: ['Cyclope', 'Cyclope2'], ai: slammer, hp: 110, dmg: 20, speed: 26, r: 8, cost: 6, kb: 0.15, scale: 1.4 }),
    // Pics Enneigés
    def({ id: 'mouse', name: T('Rat des neiges', 'Snow Rat'), sprites: ['Mouse', 'MouseBlack'], ai: swarmer, hp: 8, dmg: 5, speed: 70, r: 4, cost: 0.4, kb: 1.4, contact: true }),
    def({ id: 'bear', name: T('Ours', 'Bear'), sprites: ['Bear'], ai: charger, hp: 72, dmg: 17, speed: 34, r: 8, cost: 4.5, kb: 0.3, scale: 1.3 }),
    def({ id: 'reptile', name: T('Homme-lézard', 'Lizardman'), sprites: ['Reptile', 'Reptile2'], ai: striker, hp: 50, dmg: 14, speed: 44, r: 7, cost: 3, kb: 0.6, scale: 1.1, p: { reach: 30, windup: 0.5 } }),
    def({ id: 'trex', name: T('Tyran', 'Tyrant'), sprites: ['GreyTrex', 'TRex'], ai: charger, hp: 130, dmg: 20, speed: 40, r: 9, cost: 7, kb: 0.1, scale: 1.5, p: { windup: 0.7, charge: 270 } }),
    // Néant Épicé
    def({ id: 'skull', name: T('Crâne maudit', 'Cursed Skull'), sprites: ['Skull', 'SkullBlue'], ai: charger, hp: 20, dmg: 12, speed: 44, r: 6, cost: 2, kb: 1, fly: true, p: { windup: 0.55, charge: 230 } }),
    def({ id: 'sorcerer', name: T('Sorcier', 'Sorcerer'), sprites: ['SorcererBlack', 'SorcererOrange', 'NinjaMageBlack'], ai: shooter, hp: 28, dmg: 13, speed: 38, r: 6, cost: 3.5, kb: 1, shot: { color: '#c06bff', spr: 'p_bigball' }, p: { n: 1, grow: 1, spread: 0.28, range: 110, cd: 2.8, pspeed: 78, pat: 3 } }),
    def({ id: 'vampire', name: 'Vampire', sprites: ['Vampire'], ai: teleporter, hp: 44, dmg: 13, speed: 50, r: 6, cost: 4, kb: 0.8, shot: { color: '#ff3b5c', spr: 'p_ball' }, p: { n: 5 } }),
    def({ id: 'shaman', name: T('Chaman', 'Shaman'), sprites: ['Shaman'], ai: summoner, hp: 30, dmg: 0, speed: 42, r: 6, cost: 4, kb: 1, minion: 'skull' }),
    def({ id: 'demon', name: 'Oni', sprites: ['DemonRed', 'DemonGreen'], ai: slammer, hp: 90, dmg: 18, speed: 40, r: 8, cost: 5.5, kb: 0.3, scale: 1.3, p: { radius: 40, rocks: 6, waves: 2 } }),
  ].map((d) => [d.id, d]),
);
