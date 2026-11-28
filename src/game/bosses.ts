// Gardiens : un par biome, avec leurs animations d'attaque (bandes du pack Ninja Adventure).
// Chacun alterne quelques motifs lisibles, en trois phases (à deux tiers puis à un tiers de sa
// vie) : chaque phase ajoute un motif et densifie les autres.

import { T } from '../core/i18n';
import { TAU } from '../core/rng';
import { aim, fan, look, ringShot, slam, steer, stop, type AI, type Enemy, type EnemyDef, type Shot } from './enemies';
import type { Game } from './game';
import { mines, ring, shock, shot, spiral, toward, wall } from './patterns';

function play(e: Enemy, strip: string, fps = 8, loop = true): void {
  if (e.strip !== strip) {
    e.strip = strip;
    e.ft = 0;
  }
  e.fps = fps;
  e.loop = loop;
}

/** Phase du combat : 1, puis 2 sous deux tiers de la vie, 3 sous un tiers. */
const phase = (e: Enemy): number => (e.hp < e.maxHp / 3 ? 3 : e.hp < (e.maxHp * 2) / 3 ? 2 : 1);
const fury = (e: Enemy): boolean => phase(e) >= 2;

function go(e: Enemy, state: string, t: number): void {
  e.state = state;
  e.t = t;
}

/** Saut vers un point : renvoie la vitesse à tenir pendant `dur` secondes. */
function leapTo(e: Enemy, g: Game, dur: number, max: number, radius: number): void {
  let dx = g.player.x - e.x;
  let dy = g.player.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
  }
  e.tx = e.x + dx;
  e.ty = e.y + dy;
  e.ax = dx / dur;
  e.ay = dy / dur;
  g.hazard(e.tx, e.ty, radius, dur + 0.2, e.dmg, '#ff5a7a');
}

function minions(e: Enemy, g: Game, id: string, n: number, cap = 12): void {
  if (g.enemies.length >= cap) return;
  for (let i = 0; i < n; i++) {
    const a = g.rng.angle();
    g.spawnEnemy(id, e.x + Math.cos(a) * (e.r + 16), e.y + Math.sin(a) * (e.r + 12), i * 0.1);
  }
}

/** Zones d'impact semées autour de Cayenne, à retardement. */
function rain(e: Enemy, g: Game, n: number, radius: number, spread: number, fx?: string): void {
  for (let i = 0; i < n; i++) {
    const a = g.rng.angle();
    const d = i === 0 ? 0 : g.rng.range(18, spread);
    g.hazard(g.player.x + Math.cos(a) * d, g.player.y + Math.sin(a) * d * 0.8, radius, 0.75 + i * 0.16, e.dmg * 0.8, '#ff5a7a', { fx });
  }
}

// ── Roi Gelée ──
const king: AI = (e, g, dt) => {
  if (e.state === 'jump') {
    e.t -= dt;
    const k = 1 - Math.max(0, e.t) / 0.95;
    const air = k > 0.18 && k < 0.78;
    e.vx = air ? e.ax : 0;
    e.vy = air ? e.ay : 0;
    e.z = air ? Math.sin(((k - 0.18) / 0.6) * Math.PI) * 26 : 0;
    e.contact = !air;
    if (e.t <= 0) {
      e.n++;
      e.z = 0;
      g.shake(6);
      g.sfxAt('boom', e.x);
      const count = Math.min(20, 9 + g.director.act * 2);
      shock(g, e.x, e.y, phase(e) === 1 ? 95 : 120, 150, e.dmg * 0.6, phase(e) === 1 ? 1 : 0);
      ringShot(e, g, count, 62, e.n % 2 ? 0 : Math.PI / count);
      if (fury(e)) ringShot(e, g, count, 40, Math.PI / count, 4, e.dmg * 0.7, e.n % 2 ? 0.6 : -0.6);
      if (phase(e) === 3) mines(g, e, 5, 26, 0.7, 130);
      if (e.n % 3 === 0) minions(e, g, 'slime', 2, 14);
      play(e, 'Idle', 7);
      go(e, 'idle', fury(e) ? 0.4 : 0.85);
    }
    return;
  }
  stop(e, dt);
  e.contact = true;
  play(e, 'Idle', 7);
  e.t -= dt * g.haste;
  if (e.t <= 0) {
    go(e, 'jump', 0.95);
    play(e, 'Jump', 13.7, false);
    leapTo(e, g, 0.95 * 0.6, 130, 26);
  }
};

// ── Crapaud Géant ──
const frog: AI = (e, g, dt) => {
  const [dx, dy] = aim(e, g);
  switch (e.state) {
    case 'jump': {
      e.t -= dt;
      const k = 1 - Math.max(0, e.t) / 0.6;
      e.vx = e.ax;
      e.vy = e.ay;
      e.z = Math.sin(k * Math.PI) * 22;
      e.contact = false;
      if (e.t <= 0) {
        e.z = 0;
        e.vx = e.vy = 0;
        g.shake(4);
        g.sfxAt('boom', e.x);
        ringShot(e, g, 8, 56, e.m * 0.4, 2.4);
        if (phase(e) === 3) wall(g, e, toward(g, e), 11, 3, 58, { life: 3.6 });
        go(e, 'idle', fury(e) ? 0.3 : 0.6);
      }
      break;
    }
    case 'charge':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'charge', r: 12, p: 1 - Math.max(0, e.t) / 0.9 };
      if (e.t <= 0) {
        play(e, 'Attack', 8, false);
        go(e, e.n ? 'croak' : 'spit', 0.9);
        e.cd = 0;
      }
      break;
    case 'spit':
      stop(e, dt);
      e.t -= dt;
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.36;
        fan(e, g, fury(e) ? 11 : 9, Math.atan2(dy, dx), 0.2, 96, e.dmg * 0.8, 3.4, 10);
        g.sfxAt('shoot', e.x);
      }
      if (e.t <= 0) go(e, 'idle', 0.8);
      break;
    case 'croak':
      stop(e, dt);
      e.t -= dt;
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.3;
        ringShot(e, g, 18, 54, e.t * 3, 3.6, e.dmg * 0.7, fury(e) ? (e.m % 2 ? 0.5 : -0.5) : 0);
        g.ring(e.x, e.y - 8, 10, 60, '#a8ffb8', 0.4);
        g.sfxAt('zap', e.x);
      }
      if (e.t <= 0) go(e, 'idle', 0.9);
      break;
    default:
      stop(e, dt);
      e.contact = true;
      play(e, 'Idle', 7);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const step = e.m++ % 4;
        if (step < 2) {
          go(e, 'jump', 0.6);
          play(e, 'Jump', 10, false);
          leapTo(e, g, 0.6, 120, 22);
        } else {
          e.n = step === 3 ? 1 : 0;
          go(e, 'charge', 0.9);
          play(e, 'Charge', 8, false);
        }
      }
  }
};

// ── Shogun ──
const shogun: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  const side = () => (e.face >= 0 ? 'Right' : 'Left');
  e.contact = false;
  switch (e.state) {
    case 'charge':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'cone', r: 54, p: 1 - Math.max(0, e.t) / 0.55, half: 1.15 };
      if (e.t <= 0) {
        play(e, 'Attack' + side(), 11, false);
        go(e, 'attack', 0.4);
        g.sfxAt('slash3', e.x);
        g.arcFx(e.x, e.y - 12, Math.atan2(e.ay, e.ax), 54, '#ffd0d8');
        const pdx = g.player.x - e.x;
        const pdy = g.player.y - e.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd < 60 && (pd < 14 || (pdx * e.ax + pdy * e.ay) / pd > 0.4)) g.hurtPlayer(e.dmg, e.x, e.y);
        fan(e, g, fury(e) ? 7 : 5, Math.atan2(e.ay, e.ax), 0.24, 110, e.dmg * 0.7, 2.2, 10);
        // La lame projette un croissant : un mur d'orbes avec une brèche.
        if (fury(e)) wall(g, e, Math.atan2(e.ay, e.ax), 9, 2, 64, { life: 3 });
      }
      break;
    case 'attack':
      e.vx = e.ax * 60;
      e.vy = e.ay * 60;
      e.t -= dt;
      if (e.t <= 0) go(e, 'idle', fury(e) ? 0.3 : 0.6);
      break;
    case 'aim':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'line', r: 200, p: 1 - Math.max(0, e.t) / 0.6 };
      if (e.t <= 0) {
        go(e, 'dash', 0.36);
        play(e, 'Attack' + side(), 10, false);
        g.sfxAt('dash', e.x);
      }
      break;
    case 'dash':
      e.vx = e.ax * 330;
      e.vy = e.ay * 330;
      e.contact = true;
      e.t -= dt;
      // En dernière phase, sa ruée sème des orbes qui s'écartent de sa trajectoire.
      if (phase(e) === 3) {
        e.pt -= dt;
        if (e.pt <= 0) {
          e.pt = 0.05;
          const a = Math.atan2(e.ay, e.ax) + (e.spin++ % 2 ? Math.PI / 2 : -Math.PI / 2);
          shot(g, e.x, e.y - 8, a, 8, e.dmg * 0.6, { acc: 90, max: 80, life: 2.2 });
        }
      }
      if (e.t <= 0) {
        e.n++;
        if (fury(e) && e.n < 3) {
          e.ax = dx;
          e.ay = dy;
          look(e, dx, dy);
          go(e, 'aim', 0.4);
        } else {
          e.n = 0;
          go(e, 'idle', 0.7);
        }
      }
      break;
    default:
      play(e, d > 40 ? 'Walk' : 'Idle', 9);
      look(e, dx, dy);
      if (d > 40) steer(e, dx, dy, e.speed, dt, 5);
      else stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0 || d < 44) {
        e.ax = dx;
        e.ay = dy;
        const far = d > 90;
        if (far || e.m++ % 3 === 2) {
          go(e, 'aim', 0.6);
          play(e, 'Charge' + side(), 6, false);
        } else {
          go(e, 'charge', 0.55);
          play(e, 'Charge' + side(), 6, false);
        }
      }
  }
};

// ── Grand Tanuki ──
const tanuki: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'jump': {
      e.t -= dt;
      const k = 1 - Math.max(0, e.t) / 0.75;
      e.vx = e.ax;
      e.vy = e.ay;
      e.z = Math.sin(k * Math.PI) * 30;
      if (e.t <= 0) {
        e.z = 0;
        e.vx = e.vy = 0;
        g.shake(8);
        g.sfxAt('boom', e.x);
        g.fx('rock', e.x, e.y - 4, { fps: 20 });
        ringShot(e, g, fury(e) ? 16 : 12, 66, e.m);
        shock(g, e.x, e.y, 125, 160, e.dmg * 0.6, phase(e) === 1 ? 1 : 0);
        go(e, 'idle', 0.8);
      }
      break;
    }
    case 'drum':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'charge', r: 12, p: 1 - Math.max(0, e.t) / 1 };
      if (phase(e) === 3) {
        e.pt -= dt;
        if (e.pt <= 0) {
          e.pt = 0.11;
          spiral(g, e, 4, 0.27, 62, { life: 3.4 });
        }
      }
      if (e.t <= 0) {
        rain(e, g, fury(e) ? 9 : 6, 16, 60);
        if (fury(e)) ring(g, e, 12, 50, g.rng.angle(), { curve: e.m % 2 ? 0.7 : -0.7, life: 3.6 });
        g.sfxAt('spawn', e.x);
        go(e, 'idle', 1.2);
      }
      break;
    case 'windup':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'cone', r: 46, p: 1 - Math.max(0, e.t) / 0.5, half: 1.1 };
      if (e.t <= 0) {
        play(e, 'Attack', 10, false);
        g.sfxAt('slash3', e.x);
        g.arcFx(e.x, e.y - 10, Math.atan2(e.ay, e.ax), 46, '#ffd0a0');
        const pdx = g.player.x - e.x;
        const pdy = g.player.y - e.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd < 52 && (pd < 14 || (pdx * e.ax + pdy * e.ay) / pd > 0.4)) g.hurtPlayer(e.dmg, e.x, e.y);
        fan(e, g, 3, Math.atan2(e.ay, e.ax), 0.4, 90, e.dmg * 0.7, 3, 8);
        go(e, 'idle', 0.7);
      }
      break;
    default:
      if (e.strip !== 'Attack' || e.ft * e.fps >= 4) play(e, 'Idle', 7);
      look(e, dx, dy);
      if (d > 50) steer(e, dx, dy, e.speed, dt, 4);
      else stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const step = e.m++ % 3;
        if (step === 0 || d > 100) {
          go(e, 'jump', 0.75);
          play(e, 'Jump', 7, false);
          leapTo(e, g, 0.75, 140, 30);
        } else if (step === 1) {
          go(e, 'drum', 1);
          play(e, 'Charge', 7);
        } else {
          go(e, 'windup', 0.5);
          e.ax = dx;
          e.ay = dy;
        }
      }
  }
};

// ── Grand Brasier ──
const brasier: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  play(e, 'Idle', 9);
  // Dérive lentement autour de Cayenne.
  if (d > 110) steer(e, dx, dy, e.speed, dt, 2);
  else steer(e, -dy, dx, e.speed * 0.6, dt, 2);
  e.t -= dt * (e.state === 'idle' ? g.haste : 1);
  switch (e.state) {
    case 'spiral':
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = fury(e) ? 0.07 : 0.1;
        e.n += 0.4;
        const arms = phase(e) + 1;
        for (let k = 0; k < arms; k++) shot(g, e.x, e.y - 14, e.n + (k * TAU) / arms, 70, e.dmg * 0.7, { life: 4.2, curve: phase(e) === 3 ? 0.5 : 0 });
      }
      if (e.t <= 0) go(e, 'idle', 1.1);
      break;
    case 'rings':
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.5;
        e.n++;
        ringShot(e, g, 14, 76, e.n % 2 ? 0 : Math.PI / 14, 3.6);
        if (phase(e) === 3 && e.n % 2) wall(g, e, toward(g, e), 11, 2, 60, { life: 3.6 });
        g.sfxAt('shoot', e.x);
      }
      if (e.t <= 0) go(e, 'idle', 1);
      break;
    default:
      if (e.t <= 0) {
        const step = e.m++ % 4;
        if (step === 0) {
          go(e, 'spiral', 2.4);
          e.cd = 0;
        } else if (step === 1) {
          for (let i = 0; i < (fury(e) ? 7 : 5); i++) {
            const a = g.rng.angle();
            const r = i === 0 ? 0 : g.rng.range(16, 56);
            g.hazard(g.player.x + Math.cos(a) * r, g.player.y + Math.sin(a) * r * 0.8, 15, 0.7 + i * 0.14, e.dmg * 0.8, '#ff7a2a', { linger: 1.3, fx: 'flame' });
          }
          go(e, 'idle', 1.6);
        } else if (step === 2) {
          go(e, 'rings', 1.6);
          e.cd = 0;
        } else {
          minions(e, g, 'flam', 3);
          go(e, 'idle', 1.4);
        }
      }
  }
};

// ── Cyclope Démon ──
const cyclop: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'aim':
      stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t > 0.3) {
        e.ax = dx;
        e.ay = dy;
      }
      e.blink = e.t < 0.3;
      e.tele = { kind: 'line', r: 230, p: 1 - Math.max(0, e.t) / 1 };
      if (e.t <= 0) {
        const a0 = Math.atan2(e.ay, e.ax);
        if (phase(e) === 1) g.beam(e.x, e.y - 14, a0, 230, 0.45, e.dmg, 9);
        else {
          // Le rayon balaie : il part d'un côté de Cayenne et passe sur lui ; en dernière phase,
          // deux autres l'encadrent.
          const dir = e.n % 2 ? 1 : -1;
          g.beam(e.x, e.y - 14, a0 - dir * 0.7, 230, 1.1, e.dmg, 9, { spin: dir * 1.3 });
          if (phase(e) === 3) for (const off of [-1.6, 1.6]) g.beam(e.x, e.y - 14, a0 + off - dir * 0.7, 200, 1.1, e.dmg, 7, { spin: dir * 1.3, warn: 0.35 });
        }
        g.sfxAt('zap', e.x);
        g.shake(4);
        e.n++;
        if (fury(e) && e.n < 3) go(e, 'aim', 0.6);
        else {
          e.n = 0;
          go(e, 'idle', 0.9);
        }
      }
      break;
    case 'stomp':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'circle', r: 54, p: 1 - Math.max(0, e.t) / 0.8 };
      e.squash = -0.1 * (1 - e.t / 0.8);
      if (e.t <= 0) {
        slam(e, g, 54, fury(e) ? 16 : 12, phase(e));
        e.squash = 0.2;
        go(e, 'idle', 0.9);
      }
      break;
    default:
      play(e, d > 46 ? 'Walk' : 'Idle', 8);
      look(e, dx, dy);
      if (d > 46) steer(e, dx, dy, e.speed, dt, 4);
      else stop(e, dt);
      e.t -= dt * g.haste;
      if (d < 44 && e.t < 0.4) go(e, 'stomp', 0.8);
      else if (e.t <= 0) {
        const step = e.m++ % 3;
        if (step === 2) {
          minions(e, g, 'eye', 2, 8);
          go(e, 'idle', 1.2);
        } else go(e, step === 0 || d > 70 ? 'aim' : 'stomp', step === 0 || d > 70 ? 1 : 0.8);
      }
  }
};

// ── Esprit des Neiges ──
const esprit: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  play(e, 'Idle', 9);
  switch (e.state) {
    case 'vanish':
      stop(e, dt);
      e.t -= dt;
      e.alpha = Math.max(0, e.t / 0.4);
      if (e.t <= 0) {
        e.hidden = true;
        const a = g.rng.angle();
        e.x = g.player.x + Math.cos(a) * 96;
        e.y = g.player.y + Math.sin(a) * 76;
        go(e, 'appear', 0.45);
      }
      break;
    case 'appear':
      e.t -= dt;
      e.hidden = e.t > 0.2;
      e.alpha = 1 - Math.max(0, e.t / 0.45);
      if (e.t <= 0) {
        e.alpha = 1;
        e.hidden = false;
        fan(e, g, fury(e) ? 9 : 7, Math.atan2(dy, dx), 0.2, 112, e.dmg * 0.8, 3, 12);
        if (phase(e) === 3) mines(g, e, 4, 22, 0.6, 125);
        g.sfxAt('shoot', e.x);
        e.n++;
        if (e.n < (fury(e) ? 3 : 2)) go(e, 'vanish', 0.4);
        else {
          e.n = 0;
          go(e, 'idle', 1);
        }
      }
      break;
    case 'blizzard':
      steer(e, -dy, dx, e.speed * 0.5, dt, 2);
      e.t -= dt;
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.12;
        e.n += 0.21;
        const arms = phase(e) + 2;
        for (let k = 0; k < arms; k++) shot(g, e.x, e.y - 14, e.n + (k * TAU) / arms, 58, e.dmg * 0.6, { fam: k % 2 ? 'bolt' : 'orb', life: 4.6, curve: fury(e) ? 0.4 : 0 });
      }
      if (e.t <= 0) {
        e.n = 0;
        go(e, 'idle', 1);
      }
      break;
    default:
      if (d > 100) steer(e, dx, dy, e.speed, dt, 3);
      else steer(e, -dy, dx, e.speed * 0.6, dt, 2);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const step = e.m++ % 3;
        if (step === 0) go(e, 'vanish', 0.4);
        else if (step === 1) {
          go(e, 'blizzard', fury(e) ? 3.2 : 2.4);
          e.cd = 0;
        } else {
          rain(e, g, fury(e) ? 8 : 5, 17, 58, 'ice');
          go(e, 'idle', 1.5);
        }
      }
  }
};

// ── Tengu ──
const tengu: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  e.contact = false;
  switch (e.state) {
    case 'intro':
      stop(e, dt);
      play(e, 'Trans', 10, false);
      e.t -= dt;
      if (e.t <= 0) go(e, 'idle', 0.6);
      break;
    case 'storm': {
      stop(e, dt);
      const before = Math.ceil(e.t / 0.3);
      e.t -= dt;
      if (Math.ceil(e.t / 0.3) < before && e.t < 1.05) {
        ringShot(e, g, 12, 72, e.t * 2.4, 3.8);
        fan(e, g, fury(e) ? 7 : 5, Math.atan2(dy, dx), 0.17, 124, e.dmg * 0.8, 3, 16);
        if (phase(e) === 3) wall(g, e, toward(g, e), 10, 2, 66, { life: 3.4 });
        g.sfxAt('shoot', e.x);
      }
      if (e.t <= 0) go(e, 'idle', 0.9);
      break;
    }
    case 'aim':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'line', r: 220, p: 1 - Math.max(0, e.t) / 0.6 };
      if (e.t <= 0) {
        go(e, 'dive', 0.5);
        e.cd = 0;
        g.sfxAt('dash', e.x);
      }
      break;
    case 'dive':
      e.vx = e.ax * 340;
      e.vy = e.ay * 340;
      e.contact = true;
      e.t -= dt;
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.08;
        const a = Math.atan2(e.ay, e.ax);
        shot(g, e.x, e.y - 12, a + Math.PI / 2, 20, e.dmg * 0.6, { fam: 'bolt', acc: 120, max: 110, life: 2.6 });
        shot(g, e.x, e.y - 12, a - Math.PI / 2, 20, e.dmg * 0.6, { fam: 'bolt', acc: 120, max: 110, life: 2.6 });
      }
      if (e.t <= 0) {
        e.n++;
        if (fury(e) && e.n < 2) {
          e.ax = dx;
          e.ay = dy;
          go(e, 'aim', 0.45);
        } else {
          e.n = 0;
          go(e, 'idle', 0.9);
        }
      }
      break;
    default:
      play(e, 'Walk', 10);
      look(e, dx, dy);
      if (d > 100) steer(e, dx, dy, e.speed, dt, 3);
      else steer(e, -dy, dx, e.speed * 0.7, dt, 3);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const step = e.m++ % 4;
        if (step === 0) {
          go(e, 'storm', 1.5);
          play(e, 'Attack', 10, false);
        } else if (step === 1 || step === 3) {
          e.ax = dx;
          e.ay = dy;
          go(e, 'aim', 0.6);
          play(e, 'Idle', 9);
        } else {
          rain(e, g, fury(e) ? 9 : 6, 16, 64, 'thunder');
          if (fury(e)) minions(e, g, 'tengu', 2, 6);
          go(e, 'idle', 1.6);
        }
      }
  }
};

// ── Bambou Ancestral ──
const ancient: AI = (e, g, dt) => {
  const [dx, dy, d] = aim(e, g);
  switch (e.state) {
    case 'spit':
      stop(e, dt);
      e.t -= dt;
      if (e.t <= 0) {
        const n = fury(e) ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = g.rng.angle();
          const r = i === 0 ? 0 : g.rng.range(20, 50);
          g.lob(e.x, e.y - 30, g.player.x + Math.cos(a) * r, g.player.y + Math.sin(a) * r, 1 + i * 0.14, 20, e.dmg * 0.9, e.def.shot, { burst: fury(e) ? 6 : 4 });
        }
        g.sfxAt('shoot', e.x);
        go(e, 'idle', 1);
      }
      break;
    case 'roots':
      stop(e, dt);
      e.t -= dt * g.haste;
      e.tele = { kind: 'line', r: 170, p: 1 - Math.max(0, e.t) / 0.7 };
      if (e.t <= 0) {
        const lines = fury(e) ? [-0.4, 0, 0.4] : [0];
        const base = Math.atan2(e.ay, e.ax);
        for (const off of lines) {
          for (let i = 1; i <= 7; i++) g.hazard(e.x + Math.cos(base + off) * i * 23, e.y + Math.sin(base + off) * i * 23, 13, 0.25 + i * 0.09, e.dmg * 0.8, '#8ad84a', { fx: 'plant' });
        }
        if (fury(e)) shock(g, e.x, e.y, 110, 150, e.dmg * 0.6, phase(e) === 2 ? 1 : 0);
        if (phase(e) === 3) ring(g, e, 14, 48, g.rng.angle(), { curve: 0.6, life: 4 });
        go(e, 'idle', 1.1);
      }
      break;
    default:
      play(e, d > 60 ? 'Walk' : 'Idle', 9);
      look(e, dx, dy);
      if (d > 60) steer(e, dx, dy, e.speed, dt, 4);
      else stop(e, dt);
      e.t -= dt * g.haste;
      if (e.t <= 0) {
        const step = e.m++ % 3;
        if (step === 0) {
          go(e, 'spit', 0.6);
          play(e, 'Attack', 9, false);
        } else if (step === 1) {
          e.ax = dx;
          e.ay = dy;
          go(e, 'roots', 0.7);
          play(e, 'Charge', 5, false);
        } else {
          minions(e, g, 'bamboo', 2, 8);
          go(e, 'idle', 1.2);
        }
      }
  }
};

const boss = (d: Omit<EnemyDef, 'boss' | 'cost' | 'kb' | 'shot'> & { shot?: Shot }): EnemyDef => ({ shot: { color: '#ff5a7a', spr: 'p_ball' }, ...d, boss: true, cost: 0, kb: 0 });

export const BOSSES: Record<string, EnemyDef> = Object.fromEntries(
  [
    boss({ id: 'king', name: T('Roi Gelée', 'Jelly King'), sprites: ['GiantSlime', 'GiantSlime2'], ai: king, hp: 480, dmg: 13, speed: 40, r: 16, contact: true, shot: { color: '#8ad8ff', spr: 'p_ball' } }),
    boss({ id: 'frog', name: T('Crapaud Géant', 'Giant Toad'), sprites: ['GiantFrog', 'GiantFrog2'], ai: frog, hp: 520, dmg: 13, speed: 40, r: 14, contact: true, shot: { color: '#a8ffb8', spr: 'p_ball' } }),
    boss({ id: 'shogun', name: T('Shogun Écarlate', 'Scarlet Shogun'), sprites: ['GiantRedSamurai', 'GiantBlueSamurai'], ai: shogun, hp: 580, dmg: 16, speed: 52, r: 14, shot: { color: '#ffd0d8' } }),
    boss({ id: 'tanuki', name: T('Grand Tanuki', 'Great Tanuki'), sprites: ['GiantRacoon', 'GiantRacoonGold'], ai: tanuki, hp: 600, dmg: 15, speed: 44, r: 17, contact: true, shot: { color: '#c8a070', spr: 'p_rock' } }),
    boss({ id: 'brasier', name: T('Grand Brasier', 'Great Blaze'), sprites: ['GiantFlam'], ai: brasier, hp: 550, dmg: 14, speed: 40, r: 14, fly: true, light: '#ff9a4a', shot: { color: '#ff7a2a', spr: 'p_fire' } }),
    boss({ id: 'cyclop', name: T('Cyclope Démon', 'Demon Cyclops'), sprites: ['DemonCyclop', 'DemonCyclop2'], ai: cyclop, hp: 650, dmg: 17, speed: 34, r: 15 }),
    boss({ id: 'esprit', name: T('Esprit des Neiges', 'Snow Spirit'), sprites: ['GiantSpirit'], ai: esprit, hp: 580, dmg: 14, speed: 46, r: 14, fly: true, light: '#b0e0ff', shot: { color: '#b0e0ff', spr: 'p_ice', rot: true } }),
    boss({ id: 'daitengu', name: T('Grand Tengu', 'Great Tengu'), sprites: ['TenguRed', 'TenguBlue'], ai: tengu, hp: 700, dmg: 16, speed: 56, r: 16, fly: true, shot: { color: '#ffd0a0', spr: 'p_kunai', rot: true } }),
    boss({ id: 'ancient', name: T('Bambou Ancestral', 'Ancient Bamboo'), sprites: ['GiantBamboo', 'GiantBamboo2'], ai: ancient, hp: 620, dmg: 15, speed: 30, r: 15, shot: { color: '#8ad84a', spr: 'p_plant', rot: true } }),
  ].map((d) => [d.id, d]),
);
