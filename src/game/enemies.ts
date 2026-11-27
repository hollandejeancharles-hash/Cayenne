// Bestiaire façon vieux RPG japonais : chaque créature a une attaque lisible,
// toujours annoncée (télégraphe) avant de frapper.

import { TAU } from '../core/rng';
import type { Game } from './game';

export interface Telegraph {
  kind: 'cone' | 'circle' | 'line' | 'charge';
  r: number;
  /** Progression 0 → 1 de l'annonce. */
  p: number;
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
  face: number;
  anim: number;
  z: number;
  flash: number;
  squash: number;
  alpha: number;
  /** > 0 : en train de se matérialiser. */
  spawnT: number;
  burn: number;
  burnDps: number;
  burnTick: number;
  chill: number;
  elite: boolean;
  boss: boolean;
  scale: number;
  tier: number;
  dead: boolean;
  contact: boolean;
  orbitCd: number;
  zoneCd: number;
  tele: Telegraph | null;
  blink: boolean;
}

export interface EnemyDef {
  id: string;
  art: string;
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  r: number;
  cost: number;
  /** Première vague d'apparition. */
  unlock: number;
  /** Sensibilité au recul (0 = inébranlable). */
  kb: number;
  fly?: boolean;
  contact?: boolean;
  boss?: boolean;
  scale?: number;
  light?: string;
  bullet: string;
  update: (e: Enemy, g: Game, dt: number) => void;
}

function aim(e: Enemy, g: Game): [number, number, number] {
  const dx = g.player.x - e.x;
  const dy = g.player.y - e.y;
  const d = Math.hypot(dx, dy) || 0.001;
  return [dx / d, dy / d, d];
}

function steer(e: Enemy, tx: number, ty: number, speed: number, dt: number, accel = 9): void {
  const k = Math.min(1, accel * dt);
  e.vx += (tx * speed - e.vx) * k;
  e.vy += (ty * speed - e.vy) * k;
}

function stop(e: Enemy, dt: number): void {
  const k = Math.min(1, 14 * dt);
  e.vx -= e.vx * k;
  e.vy -= e.vy * k;
}

function ringShot(e: Enemy, g: Game, n: number, speed: number, offset = 0, life = 4): void {
  for (let i = 0; i < n; i++) g.enemyBullet(e.x, e.y - 4, offset + (i / n) * TAU, speed, e.dmg * 0.7, e.def.bullet, life);
}

// ── Créatures ───────────────────────────────────────────────────────────────

function slime(e: Enemy, g: Game, dt: number): void {
  const [dx, dy] = aim(e, g);
  const hurry = e.boss && e.hp < e.maxHp * 0.5 ? 1.8 : 1;
  if (e.state !== 'hop') {
    stop(e, dt);
    e.t -= dt * g.haste * hurry;
    if (e.t <= 0) {
      e.state = 'hop';
      e.t = 0.42;
      const a = Math.atan2(dy, dx) + g.rng.range(-0.35, 0.35);
      e.ax = Math.cos(a);
      e.ay = Math.sin(a);
      e.squash = -0.25;
    }
  } else {
    e.t -= dt;
    const k = 1 - Math.max(0, e.t) / 0.42;
    e.z = Math.sin(k * Math.PI) * 8 * Math.min(2, e.scale);
    e.vx = e.ax * e.speed * 2.4;
    e.vy = e.ay * e.speed * 2.4;
    if (e.t <= 0) {
      e.state = 'idle';
      e.t = g.rng.range(0.3, 0.65);
      e.z = 0;
      e.squash = 0.32;
      if (e.boss) kingLanding(e, g);
    }
  }
}

function kingLanding(e: Enemy, g: Game): void {
  e.n++;
  g.shake(5);
  g.ring(e.x, e.y, 6, 44, '#f3b0ff', 0.35);
  g.audio.sfx('boom');
  const count = Math.min(20, 9 + g.director.act * 2);
  ringShot(e, g, count, 62, e.n % 2 ? 0 : Math.PI / count);
  if (e.n % 3 === 0 && g.enemies.length < 14) {
    for (let i = 0; i < 2; i++) {
      const a = g.rng.angle();
      g.spawnEnemy('slime', e.x + Math.cos(a) * 26, e.y + Math.sin(a) * 26);
    }
  }
}

function bat(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'windup') {
    stop(e, dt);
    e.blink = true;
    e.t -= dt * g.haste;
    if (e.t <= 0) {
      e.state = 'swoop';
      e.t = 0.42;
    }
  } else if (e.state === 'swoop') {
    e.vx = e.ax * e.speed * 3.5;
    e.vy = e.ay * e.speed * 3.5;
    e.t -= dt;
    if (e.t <= 0) {
      e.state = 'chase';
      e.cd = g.rng.range(1.8, 3.2);
    }
  } else {
    const w = Math.sin(e.anim * 5 + e.id) * 0.7;
    steer(e, dx - dy * w, dy + dx * w, e.speed, dt, 5);
    e.cd -= dt * g.haste;
    if (e.cd <= 0 && d < 110) {
      e.state = 'windup';
      e.t = 0.4;
      e.ax = dx;
      e.ay = dy;
    }
  }
}

function skeleton(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  const reach = 30 * e.scale;
  if (e.state === 'windup') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'cone', r: reach, p: 1 - Math.max(0, e.t) / 0.5 };
    if (e.t <= 0) {
      e.state = 'strike';
      e.t = 0.14;
      g.audio.sfx('slash');
      g.arcFx(e.x, e.y - 6, Math.atan2(e.ay, e.ax), reach, '#ff5a7a');
      const pdx = g.player.x - e.x;
      const pdy = g.player.y - e.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd < reach + 5 && (pd < 8 || (pdx * e.ax + pdy * e.ay) / pd > 0.5)) g.hurtPlayer(e.dmg, e.x, e.y);
    }
  } else if (e.state === 'strike') {
    e.vx = e.ax * 150;
    e.vy = e.ay * 150;
    e.t -= dt;
    if (e.t <= 0) {
      e.state = 'recover';
      e.t = 0.55;
    }
  } else if (e.state === 'recover') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) e.state = 'chase';
  } else {
    steer(e, dx, dy, e.speed, dt);
    if (d < reach - 4) {
      e.state = 'windup';
      e.t = 0.5;
      e.ax = dx;
      e.ay = dy;
    }
  }
}

function mage(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'cast') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'charge', r: 6, p: 1 - Math.max(0, e.t) / 0.65 };
    if (e.t <= 0) {
      const n = e.tier >= 3 ? 5 : e.tier >= 1 ? 3 : 1;
      const base = Math.atan2(dy, dx);
      for (let i = 0; i < n; i++) g.enemyBullet(e.x + e.face * 5, e.y - 12, base + (i - (n - 1) / 2) * 0.24, 82 * Math.min(1.5, g.haste), e.dmg, e.def.bullet);
      g.audio.sfx('shoot');
      e.state = 'kite';
      e.cd = g.rng.range(2, 3);
    }
    return;
  }
  if (e.n === 0) e.n = g.rng.sign();
  if (d < 70) steer(e, -dx, -dy, e.speed, dt, 6);
  else if (d > 130) steer(e, dx, dy, e.speed, dt, 6);
  else steer(e, -dy * e.n, dx * e.n, e.speed * 0.6, dt, 4);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && d < 200) {
    e.state = 'cast';
    e.t = 0.65;
  }
}

function shroom(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'puff') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.squash = 0.25 * Math.sin((1 - e.t / 0.55) * Math.PI * 3);
    e.blink = e.t < 0.2;
    if (e.t <= 0) {
      const n = Math.min(14, 8 + e.tier * 2);
      for (let i = 0; i < n; i++) g.enemyBullet(e.x, e.y - 8, (i / n) * TAU + e.anim, 44, e.dmg, e.def.bullet, 2.1);
      g.burst(e.x, e.y - 8, '#ff9ac0', 10, 40);
      g.audio.sfx('shoot');
      e.state = 'walk';
      e.cd = g.rng.range(3, 4.2);
      e.squash = -0.3;
    }
    return;
  }
  steer(e, dx, dy, e.speed, dt);
  e.cd -= dt * g.haste;
  if (e.cd <= 0 && d < 120) {
    e.state = 'puff';
    e.t = 0.55;
  }
}

function wisp(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  if (e.state === 'fuse') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.blink = Math.floor(e.t * 18) % 2 === 0;
    e.tele = { kind: 'circle', r: 30, p: 1 - Math.max(0, e.t) / 0.55 };
    if (e.t <= 0) {
      if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < 34) g.hurtPlayer(e.dmg, e.x, e.y);
      g.explodeFx(e.x, e.y - 4, 30, '#ff7a3c');
      g.killEnemy(e, true);
    }
    return;
  }
  steer(e, dx, dy, e.speed, dt, 2.6);
  if (d < 20) {
    e.state = 'fuse';
    e.t = 0.55;
  }
}

function slam(e: Enemy, g: Game, radius: number, rocks: number): void {
  if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < radius + 4) g.hurtPlayer(e.dmg, e.x, e.y);
  g.shake(e.boss ? 9 : 5);
  g.ring(e.x, e.y, 8, radius, '#c8d0e8', 0.3);
  g.burst(e.x, e.y, '#a9b2c6', 14, 90);
  g.audio.sfx('boom');
  for (let i = 0; i < rocks; i++) g.enemyBullet(e.x, e.y - 4, (i / rocks) * TAU + e.n * 0.26, 70, e.dmg * 0.6, e.def.bullet, 3.2);
}

function golem(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  const radius = 44;
  if (e.state === 'windup') {
    stop(e, dt);
    e.t -= dt * g.haste;
    e.tele = { kind: 'circle', r: radius, p: 1 - Math.max(0, e.t) / 0.85 };
    e.squash = -0.12 * (1 - e.t / 0.85);
    if (e.t <= 0) {
      slam(e, g, radius, 0);
      e.squash = 0.25;
      e.state = 'recover';
      e.t = 1;
    }
  } else if (e.state === 'recover') {
    stop(e, dt);
    e.t -= dt * g.haste;
    if (e.t <= 0) e.state = 'walk';
  } else {
    steer(e, dx, dy, e.speed, dt, 4);
    if (d < radius - 6) {
      e.state = 'windup';
      e.t = 0.85;
    }
  }
}

// ── Gardiens (une vague sur cinq) ───────────────────────────────────────────

function archmage(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  const fury = e.hp < e.maxHp * 0.5;
  const PERIOD = 0.45;
  switch (e.state) {
    case 'volley': {
      stop(e, dt);
      const before = Math.ceil(e.t / PERIOD);
      e.t -= dt * g.haste;
      e.tele = { kind: 'charge', r: 9, p: 1 - (Math.max(0, e.t) % PERIOD) / PERIOD };
      if (Math.ceil(e.t / PERIOD) < before) {
        const base = Math.atan2(dy, dx);
        const n = fury ? 7 : 5;
        for (let i = 0; i < n; i++) g.enemyBullet(e.x, e.y - 14, base + (i - (n - 1) / 2) * 0.2, 96, e.dmg * 0.8, e.def.bullet);
        g.audio.sfx('shoot');
      }
      if (e.t <= 0) next(e, 'idle', 0.9);
      break;
    }
    case 'spiral': {
      stop(e, dt);
      e.t -= dt;
      e.cd -= dt;
      e.tele = { kind: 'charge', r: 9, p: 1 };
      if (e.cd <= 0) {
        e.cd = fury ? 0.07 : 0.1;
        e.n += 0.42;
        g.enemyBullet(e.x, e.y - 12, e.n, 68, e.dmg * 0.7, e.def.bullet, 4.5);
        g.enemyBullet(e.x, e.y - 12, e.n + Math.PI, 68, e.dmg * 0.7, e.def.bullet, 4.5);
      }
      if (e.t <= 0) next(e, 'idle', 1);
      break;
    }
    case 'vanish': {
      stop(e, dt);
      e.t -= dt;
      e.alpha = Math.max(0, e.t / 0.35);
      if (e.t <= 0) {
        for (let i = 0; i < 12; i++) {
          const a = g.rng.angle();
          const nx = g.player.x + Math.cos(a) * 95;
          const ny = g.player.y + Math.sin(a) * 95;
          if (!g.world.blocked(nx, ny, e.r + 2)) {
            e.x = nx;
            e.y = ny;
            break;
          }
        }
        g.burst(e.x, e.y - 10, '#c06bff', 16, 70);
        next(e, 'appear', 0.35);
      }
      break;
    }
    case 'appear': {
      e.t -= dt;
      e.alpha = 1 - Math.max(0, e.t / 0.35);
      if (e.t <= 0) {
        e.alpha = 1;
        ringShot(e, g, fury ? 18 : 12, 74, g.rng.angle());
        g.ring(e.x, e.y, 4, 36, '#c06bff', 0.3);
        g.audio.sfx('zap');
        next(e, 'idle', 0.8);
      }
      break;
    }
    default: {
      if (d < 80) steer(e, -dx, -dy, e.speed, dt, 5);
      else if (d > 140) steer(e, dx, dy, e.speed, dt, 5);
      else steer(e, -dy, dx, e.speed * 0.7, dt, 3);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const pattern = ['volley', 'vanish', 'spiral', 'vanish'][e.m % 4];
        e.m++;
        if (pattern === 'volley') next(e, 'volley', PERIOD * 3 - 0.001);
        else if (pattern === 'spiral') {
          next(e, 'spiral', fury ? 2.4 : 1.8);
          e.cd = 0;
        } else next(e, 'vanish', 0.35);
      }
    }
  }
}

function next(e: Enemy, state: string, t: number): void {
  e.state = state;
  e.t = t;
}

function colossus(e: Enemy, g: Game, dt: number): void {
  const [dx, dy, d] = aim(e, g);
  const radius = 60;
  const fury = e.hp < e.maxHp * 0.5;
  e.contact = false;
  switch (e.state) {
    case 'windup':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'circle', r: radius, p: 1 - Math.max(0, e.t) / 0.8 };
      e.squash = -0.12 * (1 - e.t / 0.8);
      if (e.t <= 0) {
        e.n++;
        slam(e, g, radius, fury ? 16 : 12);
        e.squash = 0.25;
        e.state = 'recover';
        e.t = fury ? 0.6 : 0.9;
      }
      break;
    case 'aim':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.blink = Math.floor(e.t * 14) % 2 === 0;
      e.tele = { kind: 'line', r: 190, p: 1 - Math.max(0, e.t) / 0.7 };
      if (e.t <= 0) {
        e.state = 'charge';
        e.t = 0.6;
        g.audio.sfx('dash');
      }
      break;
    case 'charge':
      e.vx = e.ax * 270;
      e.vy = e.ay * 270;
      e.contact = true;
      e.t -= dt;
      if (Math.floor(e.t * 30) % 2 === 0) g.burst(e.x, e.y, '#a9b2c6', 1, 30);
      if (e.t <= 0) {
        e.state = 'recover';
        e.t = 0.8;
        g.shake(4);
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
      if (d < radius - 12) {
        e.state = 'windup';
        e.t = 0.8;
      } else if (e.cd <= 0 && d > 70) {
        e.state = 'aim';
        e.t = 0.7;
        e.ax = dx;
        e.ay = dy;
        e.cd = fury ? 2.2 : 3.4;
      }
  }
}

export const ENEMIES: Record<string, EnemyDef> = {
  slime: { id: 'slime', art: 'slime', name: 'Gelée', hp: 20, dmg: 8, speed: 34, r: 6, cost: 1, unlock: 1, kb: 1, contact: true, bullet: '#f3b0ff', update: slime },
  bat: { id: 'bat', art: 'bat', name: 'Chauve-braise', hp: 13, dmg: 7, speed: 48, r: 5, cost: 1, unlock: 2, kb: 1.3, fly: true, contact: true, bullet: '#9577dd', update: bat },
  skeleton: { id: 'skeleton', art: 'skeleton', name: 'Squelette', hp: 32, dmg: 12, speed: 44, r: 6, cost: 2, unlock: 3, kb: 0.8, bullet: '#ff5a7a', update: skeleton },
  mage: { id: 'mage', art: 'mage', name: 'Occultiste', hp: 24, dmg: 10, speed: 40, r: 6, cost: 2.5, unlock: 4, kb: 1, bullet: '#ff5a7a', update: mage },
  shroom: { id: 'shroom', art: 'shroom', name: 'Champi', hp: 40, dmg: 8, speed: 24, r: 7, cost: 2.5, unlock: 6, kb: 0.6, bullet: '#ff8ac0', update: shroom },
  wisp: { id: 'wisp', art: 'wisp', name: 'Feu follet', hp: 11, dmg: 16, speed: 92, r: 5, cost: 1.5, unlock: 7, kb: 1.2, fly: true, light: '#ff9a4a', bullet: '#ff9a4a', update: wisp },
  golem: { id: 'golem', art: 'golem', name: 'Golem runique', hp: 120, dmg: 20, speed: 26, r: 10, cost: 6, unlock: 9, kb: 0.15, bullet: '#5ff2e0', update: golem },
  king: { id: 'king', art: 'slime', name: 'Roi Gelée', hp: 380, dmg: 13, speed: 40, r: 15, cost: 0, unlock: 0, kb: 0, contact: true, boss: true, scale: 2.5, bullet: '#f3b0ff', update: slime },
  archmage: { id: 'archmage', art: 'mage', name: 'Archimage du Néant', hp: 330, dmg: 12, speed: 46, r: 9, cost: 0, unlock: 0, kb: 0, boss: true, scale: 1.8, light: '#c06bff', bullet: '#ff5a9a', update: archmage },
  colossus: { id: 'colossus', art: 'golem', name: 'Colosse des Runes', hp: 480, dmg: 18, speed: 34, r: 16, cost: 0, unlock: 0, kb: 0, boss: true, scale: 1.7, bullet: '#5ff2e0', update: colossus },
};

export const BOSS_ORDER = ['king', 'archmage', 'colossus'];
