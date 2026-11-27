// Cœur du jeu : Cayenne, le combat, les pouvoirs des épices et le déroulé d'une partie.

import type { AudioSys } from '../core/audio';
import type { Input } from '../core/input';
import type { Renderer } from '../core/renderer';
import { angDiff, Rng, TAU } from '../core/rng';
import type { UI } from '../ui/ui';
import { Art } from './art';
import { Director } from './director';
import { ENEMIES, type Enemy, type Telegraph } from './enemies';
import { renderGame } from './render';
import { rollChoices, type UpgradeDef } from './upgrades';
import { biomeForAct, World } from './world';

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Impulsion passagère (fente, recul). */
  lx: number;
  ly: number;
  face: number;
  aim: number;
  moving: boolean;
  anim: number;
  hp: number;
  maxHp: number;
  dmgMult: number;
  atkSpeed: number;
  speedMult: number;
  crit: number;
  critMult: number;
  rangeMult: number;
  armor: number;
  regen: number;
  dashMax: number;
  dashCharges: number;
  dashCd: number;
  dashT: number;
  dashX: number;
  dashY: number;
  atkT: number;
  combo: number;
  comboT: number;
  swingT: number;
  specT: number;
  specMax: number;
  specCount: number;
  specCdMult: number;
  inv: number;
  hurtT: number;
  powers: Record<string, number>;
  shieldUp: boolean;
  shieldT: number;
  seedT: number;
  orbitA: number;
  ghostT: number;
  trailT: number;
  dead: boolean;
  scarf: { x: number; y: number }[];
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  age: number;
  friendly: boolean;
  pierce: number;
  kind: 'orb' | 'ember' | 'seed' | 'nail';
  color: string;
  hit: Set<number> | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
  glow: boolean;
}

export interface FloatText {
  x: number;
  y: number;
  life: number;
  max: number;
  text: string;
  color: string;
  size: number;
}

export interface Slash {
  x: number;
  y: number;
  follow: boolean;
  a: number;
  r: number;
  half: number;
  t: number;
  dur: number;
  dir: number;
  color: string;
}

export interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  dur: number;
  color: string;
}

export interface Bolt {
  pts: number[];
  t: number;
}

export interface Zone {
  x: number;
  y: number;
  r: number;
  t: number;
  tick: number;
  dmg: number;
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Ghost {
  x: number;
  y: number;
  frame: number;
  flip: boolean;
  t: number;
}

export interface Portal {
  x: number;
  y: number;
  t: number;
  dur: number;
  r: number;
  boss: boolean;
}

interface Blast {
  x: number;
  y: number;
  r: number;
  dmg: number;
  t: number;
}

interface HitOpts {
  melee?: boolean;
  canCrit?: boolean;
  a?: number;
  kb?: number;
  color?: string;
  quiet?: boolean;
}

type State = 'title' | 'play' | 'cards' | 'pause' | 'over';

const BASE_DMG = 12;
const BASE_SPEED = 92;
const DASH_CD = 0.75;
const SPEC_CD = 2.8;
const BEST_KEY = 'cayenne.best.v1';

export class Game {
  art = new Art();
  world: World;
  director = new Director();
  rng = new Rng(Date.now() & 0xffff);
  state: State = 'title';
  time = 0;
  clock = 0;
  player!: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  parts: Particle[] = [];
  texts: FloatText[] = [];
  slashes: Slash[] = [];
  rings: Ring[] = [];
  bolts: Bolt[] = [];
  zones: Zone[] = [];
  pickups: Pickup[] = [];
  ghosts: Ghost[] = [];
  portals: Portal[] = [];
  private blasts: Blast[] = [];
  private timers: { t: number; f: () => void }[] = [];
  boss: Enemy | null = null;
  cam = { x: 0, y: 0 };
  shakeAmt = 0;
  hitstop = 0;
  slowmo = 0;
  kills = 0;
  haste = 1;
  rerolls = 2;
  private nextId = 1;
  private choices: UpgradeDef[] = [];
  best = { wave: 0, kills: 0 };

  constructor(
    public r: Renderer,
    public input: Input,
    public audio: AudioSys,
    public ui: UI,
  ) {
    this.world = new World(this.art);
    this.resetPlayer();
    try {
      const raw = localStorage.getItem(BEST_KEY);
      if (raw) this.best = { ...this.best, ...JSON.parse(raw) };
    } catch {
      /* stockage indisponible : on joue sans record */
    }
  }

  // ── Cycle de partie ───────────────────────────────────────────────────────

  private resetPlayer(): void {
    this.player = {
      x: 0, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, face: 1, aim: 0, moving: false, anim: 0,
      hp: 100, maxHp: 100, dmgMult: 1, atkSpeed: 1, speedMult: 1, crit: 0.05, critMult: 1.8, rangeMult: 1, armor: 0, regen: 0,
      dashMax: 1, dashCharges: 1, dashCd: 0, dashT: 0, dashX: 1, dashY: 0,
      atkT: 0, combo: 0, comboT: 0, swingT: 0, specT: 0, specMax: SPEC_CD, specCount: 3, specCdMult: 1,
      inv: 0, hurtT: 0, powers: {}, shieldUp: false, shieldT: 0, seedT: 1, orbitA: 0, ghostT: 0, trailT: 0, dead: false,
      scarf: Array.from({ length: 7 }, () => ({ x: 0, y: -10 })),
    };
  }

  newRun(): void {
    this.rng = new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    this.resetPlayer();
    this.enemies = [];
    this.bullets = [];
    this.parts = [];
    this.texts = [];
    this.slashes = [];
    this.rings = [];
    this.bolts = [];
    this.zones = [];
    this.pickups = [];
    this.ghosts = [];
    this.portals = [];
    this.blasts = [];
    this.timers = [];
    this.boss = null;
    this.kills = 0;
    this.haste = 1;
    this.rerolls = 2;
    this.time = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.director.reset();
    this.world.setBiome(biomeForAct(1), this.rng.int(1, 99999), 0, 0);
    this.cam.x = 0;
    this.cam.y = -8;
    this.audio.newMelody(this.rng.int(1, 9999));
    this.audio.setMode('battle');
    this.state = 'play';
    this.ui.screen('play');
    this.ui.powers(this);
    this.director.beginAct(this);
  }

  togglePause(): void {
    if (this.state === 'play') {
      this.state = 'pause';
      this.audio.setMode('calm');
      this.ui.showPause(this);
    } else if (this.state === 'pause') {
      this.state = 'play';
      this.audio.setMode(this.boss ? 'boss' : 'battle');
      this.ui.screen('play');
    }
  }

  toTitle(): void {
    this.state = 'title';
    this.enemies = [];
    this.bullets = [];
    this.portals = [];
    this.zones = [];
    this.boss = null;
    this.resetPlayer();
    this.director.reset();
    this.world.setBiome(biomeForAct(1), 1, 0, 0);
    this.audio.setMode('calm');
    this.ui.showTitle(this.best);
  }

  private gameOver(): void {
    const p = this.player;
    p.dead = true;
    this.state = 'over';
    this.burst(p.x, p.y - 8, '#2fc474', 26, 120);
    this.burst(p.x, p.y - 8, '#e8334a', 20, 90);
    this.ring(p.x, p.y - 6, 4, 60, '#e8334a', 0.6);
    this.audio.setMode('off');
    this.audio.sfx('over');
    const wave = this.director.wave;
    const record = wave > this.best.wave;
    if (record || (wave === this.best.wave && this.kills > this.best.kills)) {
      this.best = { wave, kills: this.kills };
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(this.best));
      } catch {
        /* sans stockage, le record reste en mémoire */
      }
    }
    window.setTimeout(() => this.ui.showOver(this, record), 900);
  }

  waveCleared(): void {
    this.slowmo = 0.5;
    for (const b of this.bullets) {
      if (!b.friendly) {
        this.burst(b.x, b.y, b.color, 2, 30);
        b.life = 0;
      }
    }
    this.audio.sfx('clear');
    this.heal(this.player.maxHp * 0.1, true); // un souffle entre deux vagues
    this.ui.banner({ kicker: `Vague ${this.director.wave}`, title: 'Terminée', lines: ['Choisissez une épice'], kind: 'clear' });
  }

  openCards(): void {
    if (this.state !== 'play') return;
    this.state = 'cards';
    this.audio.setMode('calm');
    this.choices = rollChoices(this, 3, this.director.isBossWave() ? 2 : 0);
    this.ui.showCards(this, this.choices);
  }

  reroll(): void {
    if (this.state !== 'cards' || this.rerolls <= 0) return;
    this.rerolls--;
    this.audio.sfx('reroll');
    this.choices = rollChoices(this, 3);
    this.ui.showCards(this, this.choices);
  }

  pick(i: number): void {
    const def = this.choices[i];
    if (this.state !== 'cards' || !def) return;
    const p = this.player;
    const lvl = (p.powers[def.id] = (p.powers[def.id] ?? 0) + 1);
    def.apply?.(this, lvl);
    this.audio.sfx('pick');
    this.choices = [];
    this.ui.powers(this);
    this.ui.closeCards(i, () => {
      this.state = 'play';
      this.audio.setMode('battle');
      this.ui.screen('play');
      this.ring(p.x, p.y - 6, 4, 46, '#ffc857', 0.45);
      this.burst(p.x, p.y - 8, '#ffc857', 14, 80);
      if (this.director.isBossWave()) this.nextAct();
      else this.director.rest(0.7);
    });
  }

  private nextAct(): void {
    const d = this.director;
    d.act++;
    this.rerolls++;
    this.heal(this.player.maxHp * 0.3);
    d.phase = 'idle';
    this.ui.fade(() => {
      const p = this.player;
      this.world.setBiome(biomeForAct(d.act), this.rng.int(1, 99999), p.x, p.y);
      this.zones = [];
      this.pickups = [];
      this.parts = [];
      this.audio.newMelody(this.rng.int(1, 9999));
      d.beginAct(this);
    });
  }

  // ── Boucle ────────────────────────────────────────────────────────────────

  frame(rdt: number): void {
    this.clock += rdt;
    this.input.poll();
    const inp = this.input;
    if (inp.hit('KeyM')) this.ui.setMuted(this.audio.toggleMute());
    if (inp.hit('Escape', 'KeyP')) this.togglePause();
    if (this.state === 'title' && inp.hit('Enter', 'Space')) this.ui.start();
    if (this.state === 'over' && inp.hit('Enter', 'Space')) this.ui.start();
    if (this.state === 'cards') {
      if (inp.hit('Digit1', 'Numpad1')) this.pick(0);
      else if (inp.hit('Digit2', 'Numpad2')) this.pick(1);
      else if (inp.hit('Digit3', 'Numpad3')) this.pick(2);
      else if (inp.hit('KeyR')) this.reroll();
    }

    if (this.state === 'play') {
      let dt = rdt;
      if (this.hitstop > 0) {
        this.hitstop -= rdt;
        dt = 0;
      } else if (this.slowmo > 0) {
        this.slowmo -= rdt;
        dt *= 0.3;
      }
      if (dt > 0) this.step(dt);
      this.director.update(this, dt, rdt);
    } else if (this.state === 'title') {
      this.player.anim += rdt;
      this.updateScarf(rdt);
    } else if (this.state === 'over') {
      this.updateFx(rdt * 0.5);
    }
    this.updateTexts(rdt);
    this.updateCamera(rdt);
    renderGame(this);
    this.ui.sync(this);
    inp.endFrame();
  }

  private step(dt: number): void {
    this.time += dt;
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updatePowers(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.f();
      }
    }
    this.updateFx(dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.boss?.dead) this.boss = null;
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    let tx = p.x;
    let ty = p.y - 10;
    if (this.state === 'play' && this.input.usingMouse && !this.input.usingTouch) {
      tx += Math.cos(p.aim) * 14;
      ty += Math.sin(p.aim) * 10;
    }
    if (this.state === 'title') {
      tx += Math.sin(this.clock * 0.25) * 10;
      ty += Math.cos(this.clock * 0.2) * 4 - 8;
    }
    const k = 1 - Math.exp(-7 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.shakeAmt *= Math.exp(-11 * dt);
    if (this.shakeAmt < 0.05) this.shakeAmt = 0;
  }

  // ── Cayenne ───────────────────────────────────────────────────────────────

  lvl(id: string): number {
    return this.player.powers[id] ?? 0;
  }

  playerDamage(): number {
    const p = this.player;
    let m = p.dmgMult;
    const rage = this.lvl('habanero');
    if (rage) m *= 1 + (1 - p.hp / p.maxHp) * 0.8 * rage;
    return BASE_DMG * m;
  }

  private nearest(x: number, y: number, range: number, skip?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bd = range * range;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0 || skip?.has(e.id)) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const inp = this.input;
    const [mx, my] = inp.move();
    p.moving = mx !== 0 || my !== 0;

    // Visée : souris, stick droit, sinon l'ennemi le plus proche.
    if (inp.usingMouse && !inp.usingTouch) {
      const wx = this.r.camX + (inp.mouseX * this.r.dpr) / this.r.scale;
      const wy = this.r.camY + (inp.mouseY * this.r.dpr) / this.r.scale;
      p.aim = Math.atan2(wy - (p.y - 8), wx - p.x);
    } else if (inp.padAimX || inp.padAimY) {
      p.aim = Math.atan2(inp.padAimY, inp.padAimX);
    } else {
      const t = this.nearest(p.x, p.y, 150);
      if (t) p.aim = Math.atan2(t.y - 5 - (p.y - 8), t.x - p.x);
      else if (p.moving) p.aim = Math.atan2(my, mx);
    }

    p.atkT -= dt;
    p.comboT -= dt;
    p.specT -= dt;
    p.inv -= dt;
    p.swingT -= dt;
    p.hurtT -= dt;
    p.anim += dt;
    if (p.dashCharges < p.dashMax) {
      p.dashCd -= dt;
      if (p.dashCd <= 0) {
        p.dashCharges++;
        p.dashCd = DASH_CD;
      }
    }
    if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    const veil = this.lvl('vanille');
    if (veil && !p.shieldUp) {
      p.shieldT -= dt;
      if (p.shieldT <= 0) {
        p.shieldUp = true;
        this.ring(p.x, p.y - 8, 22, 12, '#c06bff', 0.3);
      }
    }

    // Ruée : brève, invulnérable, rechargée vite.
    if (inp.dashPressed() && p.dashCharges > 0 && p.dashT <= 0) {
      let dx = mx;
      let dy = my;
      if (!p.moving) {
        dx = Math.cos(p.aim);
        dy = Math.sin(p.aim);
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashX = dx / len;
      p.dashY = dy / len;
      p.dashT = 0.17;
      if (p.dashCharges === p.dashMax) p.dashCd = DASH_CD;
      p.dashCharges--;
      p.inv = Math.max(p.inv, 0.26);
      p.swingT = 0;
      if (p.dashX) p.face = p.dashX > 0 ? 1 : -1;
      this.audio.sfx('dash');
      this.burst(p.x, p.y - 4, '#96f5a8', 6, 50);
    }

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashX * 340 * dt;
      p.y += p.dashY * 340 * dt;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.022;
        this.ghosts.push({ x: p.x, y: p.y, frame: Math.floor(p.anim * 12) % 4, flip: p.face < 0, t: 0.26 });
      }
      const trail = this.lvl('paprika');
      if (trail) {
        p.trailT -= dt;
        if (p.trailT <= 0) {
          p.trailT = 0.035;
          this.zones.push({ x: p.x, y: p.y, r: 11, t: 2.2, tick: 0.1, dmg: this.playerDamage() * 0.4 * trail });
        }
      }
      if (p.dashT <= 0) {
        p.vx = p.dashX * BASE_SPEED * 0.6;
        p.vy = p.dashY * BASE_SPEED * 0.6;
        const wave = this.lvl('wasabi');
        if (wave) {
          const rad = 34 + wave * 6;
          this.ring(p.x, p.y - 4, 6, rad, '#7dff9a', 0.32);
          this.burst(p.x, p.y - 4, '#7dff9a', 14, 110);
          this.audio.sfx('boom');
          this.shake(4);
          this.areaDamage(p.x, p.y, rad, this.playerDamage() * 1.2 * wave, 200, '#a8ffb8');
        }
      }
    } else {
      const sp = BASE_SPEED * p.speedMult * (p.swingT > 0 ? 0.5 : 1);
      const k = Math.min(1, 18 * dt);
      p.vx += (mx * sp - p.vx) * k;
      p.vy += (my * sp - p.vy) * k;
      p.x += (p.vx + p.lx) * dt;
      p.y += (p.vy + p.ly) * dt;
      const decay = Math.min(1, 12 * dt);
      p.lx -= p.lx * decay;
      p.ly -= p.ly * decay;
      if (p.swingT > 0) p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
      else if (Math.abs(mx) > 0.2) p.face = mx > 0 ? 1 : -1;
      else if (!p.moving && inp.usingMouse && !inp.usingTouch) p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
    }
    this.world.resolve(p, 4);

    if (inp.attackHeld() && p.atkT <= 0 && p.dashT <= 0) this.attack();
    if (inp.specialHeld() && p.specT <= 0) this.special();
    this.updateScarf(dt);
  }

  private updateScarf(dt: number): void {
    const p = this.player;
    const s = p.scarf;
    const bob = !p.moving && Math.floor(p.anim * 2) % 2 ? 1 : 0;
    s[0].x = p.x - p.face * 3;
    s[0].y = p.y - 10 + bob;
    const k = Math.min(1, 26 * dt);
    for (let i = 1; i < s.length; i++) {
      const tx = s[i - 1].x - p.face * 2.3 + Math.sin(this.clock * 5 + i * 0.9) * 0.5;
      const ty = s[i - 1].y + 0.5 + Math.sin(this.clock * 7 + i * 1.3) * 0.7;
      s[i].x += (tx - s[i].x) * k;
      s[i].y += (ty - s[i].y) * k;
      const dx = s[i].x - s[i - 1].x;
      const dy = s[i].y - s[i - 1].y;
      const d = Math.hypot(dx, dy);
      if (d > 3.2) {
        s[i].x = s[i - 1].x + (dx / d) * 3.2;
        s[i].y = s[i - 1].y + (dy / d) * 3.2;
      }
    }
  }

  /** Enchaînement de trois coups ; le troisième balaie large et frappe fort. */
  private attack(): void {
    const p = this.player;
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    p.comboT = 0.7;
    const third = p.combo === 2;
    p.atkT = (third ? 0.44 : 0.27) / p.atkSpeed;
    p.swingT = third ? 0.2 : 0.14;
    p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
    const range = (third ? 37 : 30) * p.rangeMult;
    const half = third ? 1.5 : 1.05;
    const ca = Math.cos(p.aim);
    const sa = Math.sin(p.aim);
    p.lx += ca * 75;
    p.ly += sa * 75;
    const color = third ? '#ffb347' : '#ff3b5c';
    const dur = p.swingT * 1.5;
    this.slashes.push({ x: 0, y: 0, follow: true, a: p.aim, r: range, half, t: dur * 0.3, dur, dir: p.combo === 1 ? -1 : 1, color });
    this.audio.sfx(third ? 'slash3' : 'slash');
    const dmg = this.playerDamage() * (third ? 1.7 : 1);
    this.strike(p.x, p.y - 7, p.aim, range, half, dmg, third);

    const echo = this.lvl('sesame');
    if (echo && this.rng.chance(0.2 * echo)) {
      const a = p.aim;
      this.timers.push({
        t: 0.12,
        f: () => {
          this.slashes.push({ x: 0, y: 0, follow: true, a, r: range * 1.08, half, t: 0.06, dur: 0.2, dir: p.combo === 1 ? 1 : -1, color: '#e8e8ff' });
          this.audio.sfx('slash');
          this.strike(p.x, p.y - 7, a, range * 1.08, half, dmg * 0.6, false);
        },
      });
    }
    const nova = this.lvl('curcuma');
    if (third && nova) {
      const rad = 44 + nova * 6;
      this.ring(p.x, p.y - 6, 8, rad, '#ffd23f', 0.36);
      this.burst(p.x, p.y - 6, '#ffd23f', 16, 120);
      this.areaDamage(p.x, p.y, rad, this.playerDamage() * 1.5 * nova, 160, '#ffe9a8');
    }
  }

  private strike(x: number, y: number, a: number, range: number, half: number, dmg: number, heavy: boolean): void {
    let hits = 0;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const ex = e.x - x;
      const ey = e.y - 5 - e.z - y;
      const d = Math.hypot(ex, ey);
      if (d - e.r > range) continue;
      const ang = Math.atan2(ey, ex);
      if (d > e.r + 7 && Math.abs(angDiff(a, ang)) > half) continue;
      this.damageEnemy(e, dmg, { melee: true, a: ang, kb: heavy ? 210 : 130 });
      hits++;
    }
    // La lame tranche aussi les projectiles ennemis.
    let parried = 0;
    for (const b of this.bullets) {
      if (b.friendly || b.life <= 0) continue;
      const bx = b.x - x;
      const by = b.y - y;
      const d = Math.hypot(bx, by);
      if (d > range + 3 || Math.abs(angDiff(a, Math.atan2(by, bx))) > half) continue;
      b.life = 0;
      parried++;
      this.burst(b.x, b.y, b.color, 4, 60);
    }
    if (parried) this.audio.sfx('parry');
    if (hits) {
      this.stop(heavy ? 0.07 : 0.035);
      this.shake(heavy ? 4.5 : 2);
    }
  }

  /** Salve de braises perforantes. */
  private special(): void {
    const p = this.player;
    const n = p.specCount;
    for (let i = 0; i < n; i++) {
      const a = p.aim + (i - (n - 1) / 2) * 0.17;
      this.bullets.push({
        x: p.x + Math.cos(a) * 6, y: p.y - 8 + Math.sin(a) * 6, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250,
        r: 4, dmg: this.playerDamage() * 0.75, life: 0.72, age: 0, friendly: true, pierce: 3, kind: 'ember', color: '#ff7a2a', hit: new Set(),
      });
    }
    p.specMax = SPEC_CD * p.specCdMult;
    p.specT = p.specMax;
    p.lx -= Math.cos(p.aim) * 60;
    p.ly -= Math.sin(p.aim) * 60;
    p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
    this.audio.sfx('special');
    this.shake(2.5);
  }

  private updatePowers(dt: number): void {
    const p = this.player;
    // Badiane : étoiles en orbite
    const stars = this.lvl('badiane');
    if (stars) {
      p.orbitA += 3.4 * dt;
      for (let k = 0; k < stars; k++) {
        const a = p.orbitA + (k / stars) * TAU;
        const sx = p.x + Math.cos(a) * 30;
        const sy = p.y - 8 + Math.sin(a) * 24;
        for (const e of this.enemies) {
          if (e.dead || e.spawnT > 0 || e.orbitCd > 0) continue;
          if (Math.hypot(e.x - sx, e.y - 5 - sy) < e.r + 5) {
            e.orbitCd = 0.4;
            this.damageEnemy(e, this.playerDamage() * 0.45, { a, kb: 60, color: '#ffe08a', canCrit: true });
          }
        }
      }
    }
    // Cardamome : graines chercheuses
    const seeds = this.lvl('cardamome');
    if (seeds) {
      p.seedT -= dt;
      if (p.seedT <= 0) {
        const t = this.nearest(p.x, p.y, 180);
        if (t) {
          p.seedT = 2.4 - 0.4 * seeds;
          const a = Math.atan2(t.y - p.y, t.x - p.x) + this.rng.range(-0.7, 0.7);
          this.bullets.push({
            x: p.x, y: p.y - 12, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 3, dmg: this.playerDamage() * 0.7,
            life: 2.2, age: 0, friendly: true, pierce: 0, kind: 'seed', color: '#a8f560', hit: new Set(),
          });
          this.audio.sfx('shoot');
        }
      }
    }
    // Sillages ardents
    for (const z of this.zones) {
      z.t -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.3;
        for (const e of this.enemies) {
          if (e.dead || e.spawnT > 0 || e.def.fly) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) this.damageEnemy(e, z.dmg, { color: '#ffb060', quiet: true });
        }
      }
    }
    if (this.zones.length && this.zones[0].t <= 0) this.zones = this.zones.filter((z) => z.t > 0);
    // Détonations en attente (Muscade)
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t -= dt;
      if (b.t <= 0) {
        this.blasts.splice(i, 1);
        this.explodeFx(b.x, b.y, b.r, '#ffb060');
        this.areaDamage(b.x, b.y, b.r, b.dmg, 120, '#ffd0a0');
      }
    }
    // Cœurs : aimantés à courte portée
    for (const h of this.pickups) {
      h.t -= dt;
      const dx = p.x - h.x;
      const dy = p.y - 6 - h.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 52) {
        h.vx += (dx / d) * 600 * dt;
        h.vy += (dy / d) * 600 * dt;
      }
      h.vx -= h.vx * Math.min(1, 5 * dt);
      h.vy -= h.vy * Math.min(1, 5 * dt);
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (d < 9) {
        h.t = 0;
        this.heal(12);
      }
    }
    if (this.pickups.some((h) => h.t <= 0)) this.pickups = this.pickups.filter((h) => h.t > 0);
  }

  private areaDamage(x: number, y: number, r: number, dmg: number, kb: number, color: string): void {
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (Math.hypot(dx, dy) < r + e.r) this.damageEnemy(e, dmg, { a: Math.atan2(dy, dx), kb, color });
    }
    for (const b of this.bullets) {
      if (!b.friendly && Math.hypot(b.x - x, b.y - y) < r) b.life = 0;
    }
  }

  // ── Dégâts ────────────────────────────────────────────────────────────────

  damageEnemy(e: Enemy, amount: number, o: HitOpts = {}): void {
    if (e.dead || e.spawnT > 0) return;
    const p = this.player;
    let dmg = amount;
    let crit = false;
    if (o.melee || o.canCrit) {
      crit = this.rng.chance(p.crit);
      if (crit) dmg *= p.critMult;
    }
    const frost = this.lvl('givre');
    if (frost && e.chill > 0) dmg *= 1 + 0.1 * frost;
    e.hp -= dmg;
    if (!o.quiet) e.flash = e.boss ? 0.05 : 0.1;
    if (o.kb && o.a !== undefined && e.def.kb > 0) {
      e.kx += Math.cos(o.a) * o.kb * e.def.kb;
      e.ky += Math.sin(o.a) * o.kb * e.def.kb;
    }
    const top = e.y - e.z - 14 * e.scale - 6;
    this.text(e.x + this.rng.range(-5, 5), top, String(Math.max(1, Math.round(dmg))), crit ? '#ffd23f' : (o.color ?? '#ffffff'), crit ? 11 : o.quiet ? 6 : 8);
    if (!o.quiet) {
      this.burst(e.x, e.y - 6 - e.z, crit ? '#ffd23f' : '#ffffff', crit ? 7 : 3, 70);
      this.audio.sfx(crit ? 'crit' : 'hit');
    }
    if (o.melee) {
      const fire = this.lvl('fantome');
      if (fire) {
        e.burn = 3;
        e.burnDps = Math.max(e.burnDps, this.playerDamage() * 0.25 * fire);
      }
      if (frost) e.chill = 2;
      const arcs = this.lvl('sichuan');
      if (arcs) this.chain(e, 1 + arcs, amount * 0.5);
      const reap = this.lvl('faucheuse');
      if (reap && !e.boss && e.hp > 0 && e.hp < e.maxHp * 0.12 * reap) {
        e.hp = 0;
        this.text(e.x, top - 8, '死', '#ff3b5c', 13);
        this.ring(e.x, e.y - 6, 3, 22, '#ff3b5c', 0.25);
      }
    }
    if (e.hp <= 0) this.killEnemy(e);
  }

  private chain(from: Enemy, jumps: number, dmg: number): void {
    const seen = new Set<number>([from.id]);
    const pts = [from.x, from.y - 6];
    let cur = from;
    for (let j = 0; j < jumps; j++) {
      const n = this.nearest(cur.x, cur.y, 72, seen);
      if (!n) break;
      seen.add(n.id);
      pts.push(n.x, n.y - 6);
      this.damageEnemy(n, dmg, { color: '#ffe14a', quiet: true });
      cur = n;
    }
    if (pts.length > 2) {
      this.bolts.push({ pts, t: 0.16 });
      this.audio.sfx('zap');
    }
  }

  killEnemy(e: Enemy, silent = false): void {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    const cols = this.art.enemyColors(e.def.art, e.tier);
    const n = e.boss ? 60 : e.elite ? 22 : 12;
    for (let i = 0; i < n; i++) {
      const a = this.rng.angle();
      const sp = this.rng.range(20, e.boss ? 190 : 110);
      this.parts.push({
        x: e.x + this.rng.range(-e.r, e.r), y: e.y - 6 - e.z + this.rng.range(-e.r, e.r), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: this.rng.range(0.3, 0.7), max: 0.7, color: this.rng.pick(cols), size: this.rng.chance(0.4) ? 2 : 1, grav: 220, glow: false,
      });
    }
    this.ring(e.x, e.y - 6, 2, e.r * 2.4, '#ffffff', 0.22);
    if (!silent) {
      this.audio.sfx('kill');
      this.stop(0.03);
    }
    const drain = this.lvl('sumac');
    if (drain) this.heal(drain, true);
    const boom = this.lvl('muscade');
    if (boom) this.blasts.push({ x: e.x, y: e.y - 4, r: 28 + boom * 4, dmg: this.playerDamage() * 0.5 * boom, t: 0.09 });
    const vol = this.director.level('volatile');
    if (vol && !silent && !e.boss) {
      const k = 2 + vol;
      const off = this.rng.angle();
      for (let i = 0; i < k; i++) this.enemyBullet(e.x, e.y - 5, off + (i / k) * TAU, 58, e.dmg * 0.5, e.def.bullet, 2.2);
    }
    if (e.boss) {
      this.slowmo = 1.1;
      this.shake(14);
      this.stop(0.12);
      this.audio.sfx('boom');
      this.ring(e.x, e.y - 8, 6, 90, '#ffc857', 0.7);
      for (let i = 0; i < 3; i++) this.dropHeart(e.x, e.y);
      for (const o of this.enemies) if (o !== e && !o.dead) this.killEnemy(o, true);
      this.director.queue = [];
      this.audio.setMode('battle');
    } else if (e.elite || this.rng.chance(0.045)) {
      this.dropHeart(e.x, e.y);
    }
  }

  private dropHeart(x: number, y: number): void {
    const a = this.rng.angle();
    this.pickups.push({ x, y: y - 6, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, t: 18 });
  }

  hurtPlayer(amount: number, fx: number, fy: number): void {
    const p = this.player;
    if (p.dead || p.inv > 0 || this.state !== 'play') return;
    if (p.shieldUp) {
      p.shieldUp = false;
      p.shieldT = 16 - 3 * this.lvl('vanille');
      p.inv = 0.5;
      this.ring(p.x, p.y - 8, 10, 30, '#c06bff', 0.3);
      this.burst(p.x, p.y - 8, '#dca8ff', 12, 90);
      this.text(p.x, p.y - 30, 'Voile', '#dca8ff', 8);
      this.audio.sfx('shield');
      return;
    }
    const dmg = Math.max(1, Math.round(amount * (1 - p.armor)));
    p.hp -= dmg;
    p.inv = 0.8;
    p.hurtT = 0.8;
    const a = Math.atan2(p.y - fy, p.x - fx);
    p.lx += Math.cos(a) * 170;
    p.ly += Math.sin(a) * 170;
    this.text(p.x, p.y - 30, `-${dmg}`, '#ff5a6a', 10);
    this.burst(p.x, p.y - 8, '#e8334a', 10, 90);
    this.shake(8);
    this.stop(0.09);
    this.ui.flash('hurt');
    this.audio.sfx('hurt');
    const nails = this.lvl('girofle');
    if (nails) {
      for (let i = 0; i < 8; i++) {
        const na = (i / 8) * TAU;
        this.bullets.push({
          x: p.x, y: p.y - 8, vx: Math.cos(na) * 210, vy: Math.sin(na) * 210, r: 3, dmg: this.playerDamage() * 0.6 * nails,
          life: 0.5, age: 0, friendly: true, pierce: 2, kind: 'nail', color: '#d8d8ec', hit: new Set(),
        });
      }
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.gameOver();
    }
  }

  heal(n: number, quiet = false): void {
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + n);
    const got = Math.round(p.hp - before);
    if (got <= 0) return;
    if (!quiet || got >= 3) this.text(p.x + this.rng.range(-6, 6), p.y - 28, `+${got}`, '#7dff9a', quiet ? 6 : 9);
    if (!quiet) {
      this.audio.sfx('heal');
      this.ui.flash('heal');
    }
  }

  // ── Ennemis et projectiles ────────────────────────────────────────────────

  spawnEnemy(id: string, x: number, y: number, delay = 0): Enemy {
    const def = ENEMIES[id];
    const d = this.director;
    const elite = !def.boss && this.rng.chance(0.08 * d.level('elite'));
    const hp = def.hp * d.hpMul() * (elite ? 2.6 : 1);
    const e: Enemy = {
      id: this.nextId++, def, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: def.r * (elite ? 1.25 : 1), hp, maxHp: hp,
      dmg: def.dmg * d.dmgMul() * (elite ? 1.2 : 1), speed: def.speed * d.speedMul(), state: 'idle', t: this.rng.range(0.2, 0.6),
      cd: this.rng.range(1, 2.4), n: 0, m: 0, ax: 1, ay: 0, face: x < this.player.x ? 1 : -1, anim: this.rng.range(0, 3), z: 0, flash: 0, squash: 0,
      alpha: 1, spawnT: 0.75 + delay, burn: 0, burnDps: 0, burnTick: 0, chill: 0, elite, boss: !!def.boss,
      scale: (def.scale ?? 1) * (elite ? 1.3 : 1), tier: d.tier(), dead: false, contact: !!def.contact, orbitCd: 0, zoneCd: 0, tele: null, blink: false,
    };
    this.enemies.push(e);
    this.portals.push({ x, y, t: 0, dur: e.spawnT, r: e.r + (def.boss ? 10 : 4), boss: !!def.boss });
    if (def.boss) {
      this.boss = e;
      this.audio.setMode('boss');
    }
    return e;
  }

  enemyBullet(x: number, y: number, a: number, speed: number, dmg: number, color: string, life = 4): void {
    if (this.bullets.length > 420) return;
    this.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 3, dmg, life, age: 0, friendly: false, pierce: 0, kind: 'orb', color, hit: null });
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const frost = this.lvl('givre');
    const regen = this.director.level('regen');
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        if (e.spawnT <= 0) this.burst(e.x, e.y - 6, e.boss ? '#ff3b5c' : '#c06bff', e.boss ? 30 : 8, 80);
        continue;
      }
      e.anim += dt;
      e.flash -= dt;
      e.orbitCd -= dt;
      e.tele = null;
      e.blink = false;
      e.squash -= e.squash * Math.min(1, 9 * dt);
      e.def.update(e, this, dt);
      if (e.dead) continue;

      if (e.burn > 0) {
        e.burn -= dt;
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.5;
          this.damageEnemy(e, e.burnDps * 0.5, { color: '#ff9a4a', quiet: true });
          if (e.dead) continue;
        }
        if (this.rng.chance(dt * 14)) this.spark(e.x + this.rng.range(-e.r, e.r), e.y - 6 - this.rng.range(0, 10), '#ff9a4a', -40);
      }
      if (e.chill > 0) {
        e.chill -= dt;
        if (this.rng.chance(dt * 8)) this.spark(e.x + this.rng.range(-e.r, e.r), e.y - 4 - this.rng.range(0, 10), '#9adfff', 20);
      }
      if (regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * regen * dt);

      const slow = e.chill > 0 ? 1 - (0.2 + 0.1 * frost) : 1;
      e.x += (e.vx * slow + e.kx) * dt;
      e.y += (e.vy * slow + e.ky) * dt;
      const kd = Math.min(1, 9 * dt);
      e.kx -= e.kx * kd;
      e.ky -= e.ky * kd;
      if (!e.def.fly) this.world.resolve(e, e.r * 0.7);
      const tele = e.tele as Telegraph | null; // renseigné par l'IA juste au-dessus
      if (tele) e.face = (tele.kind === 'cone' || tele.kind === 'line' ? e.ax : p.x - e.x) >= 0 ? 1 : -1;
      else if (Math.abs(e.vx) > 5) e.face = e.vx > 0 ? 1 : -1;

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d2 = dx * dx + dy * dy;
      if (e.contact && e.z < 5 && d2 < (e.r * 0.75 + 3) ** 2) this.hurtPlayer(e.dmg, e.x, e.y);
      // Laisse : un ennemi semé revient par un portail.
      if (d2 > 460 * 460 && !e.boss) {
        const a = this.rng.angle();
        e.x = p.x + Math.cos(a) * 130;
        e.y = p.y + Math.sin(a) * 100;
        e.spawnT = 0.6;
        this.portals.push({ x: e.x, y: e.y, t: 0, dur: 0.6, r: e.r + 4, boss: false });
      }
    }
    // Séparation douce
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.spawnT > 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.spawnT > 0 || !!a.def.fly !== !!b.def.fly) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.r + b.r) * 0.9;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const wa = a.boss ? 0 : b.boss ? 1 : 0.5;
        a.x -= (dx / d) * push * wa * 2;
        a.y -= (dy / d) * push * wa * 2;
        b.x += (dx / d) * push * (1 - wa) * 2;
        b.y += (dy / d) * push * (1 - wa) * 2;
      }
    }
  }

  private updateBullets(dt: number): void {
    const p = this.player;
    for (const b of this.bullets) {
      if (b.life <= 0) continue;
      b.age += dt;
      b.life -= dt;
      if (b.kind === 'seed') {
        const t = this.nearest(b.x, b.y, 170);
        if (t) {
          const want = Math.atan2(t.y - 5 - b.y, t.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          const na = cur + Math.max(-7 * dt, Math.min(7 * dt, angDiff(cur, want)));
          const sp = Math.min(230, Math.hypot(b.vx, b.vy) + 160 * dt);
          b.vx = Math.cos(na) * sp;
          b.vy = Math.sin(na) * sp;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.friendly) {
        for (const e of this.enemies) {
          if (e.dead || e.spawnT > 0 || b.hit!.has(e.id)) continue;
          if (Math.hypot(e.x - b.x, e.y - 5 - e.z - b.y) < b.r + e.r) {
            b.hit!.add(e.id);
            this.damageEnemy(e, b.dmg, { a: Math.atan2(b.vy, b.vx), kb: 70, canCrit: true, color: b.kind === 'ember' ? '#ffc070' : '#ffffff' });
            if (--b.pierce < 0) {
              b.life = 0;
              break;
            }
          }
        }
      } else if (p.dashT <= 0 && p.inv <= 0 && Math.hypot(p.x - b.x, p.y - 7 - b.y) < b.r + 3.5) {
        this.hurtPlayer(b.dmg, b.x, b.y);
        b.life = 0;
      }
      if (b.life > 0 && b.age > 0.12 && this.world.blocked(b.x, b.y + 6, 1)) {
        b.life = 0;
        this.burst(b.x, b.y, b.color, 3, 40);
      }
      if (b.kind === 'ember' && this.rng.chance(dt * 40)) this.spark(b.x, b.y, '#ff9a4a', 0);
    }
    if (this.bullets.some((b) => b.life <= 0)) this.bullets = this.bullets.filter((b) => b.life > 0);
  }

  // ── Effets ────────────────────────────────────────────────────────────────

  private updateFx(dt: number): void {
    for (const q of this.parts) {
      q.life -= dt;
      q.vy += q.grav * dt;
      q.vx -= q.vx * Math.min(1, 3 * dt);
      q.vy -= q.vy * Math.min(1, 3 * dt);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    for (const s of this.slashes) s.t += dt;
    for (const r of this.rings) r.t += dt;
    for (const b of this.bolts) b.t -= dt;
    for (const g of this.ghosts) g.t -= dt;
    for (const q of this.portals) q.t += dt;
    this.parts = this.parts.filter((q) => q.life > 0);
    this.slashes = this.slashes.filter((s) => s.t < s.dur);
    this.rings = this.rings.filter((r) => r.t < r.dur);
    this.bolts = this.bolts.filter((b) => b.t > 0);
    this.ghosts = this.ghosts.filter((g) => g.t > 0);
    this.portals = this.portals.filter((q) => q.t < q.dur);
  }

  private updateTexts(dt: number): void {
    if (this.state === 'pause' || this.state === 'cards') return;
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= dt * 22 * (t.life / t.max);
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  text(x: number, y: number, text: string, color: string, size: number): void {
    if (this.texts.length > 90) this.texts.shift();
    this.texts.push({ x, y, life: 0.75, max: 0.75, text, color, size });
  }

  burst(x: number, y: number, color: string, n: number, speed: number): void {
    if (this.parts.length > 700) return;
    for (let i = 0; i < n; i++) {
      const a = this.rng.angle();
      const sp = this.rng.range(speed * 0.3, speed);
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: this.rng.range(0.18, 0.45), max: 0.45,
        color, size: this.rng.chance(0.3) ? 2 : 1, grav: 0, glow: true,
      });
    }
  }

  private spark(x: number, y: number, color: string, vy: number): void {
    if (this.parts.length > 700) return;
    this.parts.push({ x, y, vx: this.rng.range(-10, 10), vy: vy + this.rng.range(-10, 10), life: 0.35, max: 0.35, color, size: 1, grav: 0, glow: true });
  }

  ring(x: number, y: number, r0: number, r1: number, color: string, dur: number): void {
    this.rings.push({ x, y, r0, r1, t: 0, dur, color });
  }

  /** Arc d'attaque ennemi (purement visuel). */
  arcFx(x: number, y: number, a: number, r: number, color: string): void {
    this.slashes.push({ x, y, follow: false, a, r, half: 0.9, t: 0.05, dur: 0.18, dir: 1, color });
  }

  explodeFx(x: number, y: number, r: number, color: string): void {
    this.ring(x, y, 4, r, color, 0.3);
    this.burst(x, y, color, 16, 130);
    this.burst(x, y, '#fff1b8', 6, 60);
    this.shake(3.5);
    this.audio.sfx('boom');
  }

  shake(n: number): void {
    this.shakeAmt = Math.min(16, Math.max(this.shakeAmt, n));
  }

  stop(t: number): void {
    this.hitstop = Math.max(this.hitstop, t);
  }
}
