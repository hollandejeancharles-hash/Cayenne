// Écran d'accueil : Cayenne traverse les terres en courant, poursuivi par les yōkai du lieu. De
// temps en temps il se retourne pour leur tirer dessus, laisse le plus pressé approcher et le
// tranche, ou file d'une ruée ; puis il reprend sa route. Toutes les vingt secondes environ,
// l'image se brouille en mosaïque et il court déjà sur la terre suivante.

import { ENEMIES, look, type Enemy } from './enemies';
import type { Game } from './game';
import { biomeForAct } from './world';

const SPEED = 84;
/** Durée passée sur chaque terre, en secondes. */
const LAND = 21;
/** Huit terres, dans l'ordre du jeu. */
const LANDS = 8;

type Mode = 'run' | 'shoot' | 'slash' | 'dash';

export class Attract {
  private act = 1;
  private t = 0;
  /** Direction de course, et celle vers laquelle il tourne pour éviter les obstacles. */
  private heading = 0;
  private goal = 0;
  /** Cap général de la traversée sur cette terre (il s'en écarte pour contourner). */
  private base = 0;
  private probeT = 0;
  private mode: Mode = 'run';
  private modeT = 0;
  private actT = 2.5;
  private fireT = 0;
  private spawnT = 1;
  /** Changement de terre : -1 au repos, sinon temps écoulé dans le fondu. */
  private fade = -1;
  private swapped = false;
  private n = 0;

  start(g: Game): void {
    this.act = 1 + Math.floor(g.rng.next() * LANDS);
    this.t = 0;
    this.fade = -1;
    this.mode = 'run';
    this.actT = 2.5;
    this.enter(g);
  }

  /** Nouvelle terre : le sol change sous ses pieds, une nouvelle meute le prend en chasse. */
  private enter(g: Game): void {
    const p = g.player;
    g.titleLand(this.act, g.rng.int(1, 99999));
    this.base = (g.rng.chance(0.5) ? 0 : Math.PI) + g.rng.range(-0.35, 0.35);
    this.heading = this.goal = this.base;
    this.mode = 'run';
    for (let i = 0; i < 3; i++) this.spawn(g, 60 + i * 22);
    const b = biomeForAct(this.act);
    g.ui.titleLand(b.name, b.kanji);
    p.dead = false;
  }

  /** Un poursuivant de la terre, derrière Cayenne. */
  private spawn(g: Game, dist: number): void {
    const p = g.player;
    const roster = biomeForAct(this.act).roster.filter((id) => ENEMIES[id]);
    const id = roster[Math.floor(g.rng.next() * roster.length)];
    const a = this.heading + Math.PI + g.rng.range(-0.7, 0.7);
    const e = g.actor(id, p.x + Math.cos(a) * dist, p.y + Math.sin(a) * dist * 0.8);
    e.n = g.rng.range(0.85, 1.0); // allure propre : un peu moins vite que lui
  }

  private nearest(g: Game, range: number): Enemy | null {
    const p = g.player;
    let best: Enemy | null = null;
    let bd = range;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** Cap libre le plus proche du cap voulu : on sonde devant lui, puis de plus en plus de côté. */
  private freeHeading(g: Game): number {
    const p = g.player;
    // Il revient doucement vers le cap général, avec une légère ondulation.
    const want = this.base + Math.sin(this.t * 0.35 + this.n) * 0.35;
    for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2]) {
      const a = want + off;
      let ok = true;
      for (const d of [18, 34, 50]) {
        if (g.world.blocked(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 7)) {
          ok = false;
          break;
        }
      }
      if (ok) return a;
    }
    return this.heading + Math.PI * 0.5;
  }

  update(g: Game, dt: number): void {
    const p = g.player;
    // Changement de terre, en mosaïque.
    if (this.fade >= 0) {
      this.fade += dt;
      const half = 0.4;
      g.mosaic = this.fade < half ? this.fade / half : Math.max(0, 1 - (this.fade - half) / half);
      if (!this.swapped && this.fade >= half) {
        this.swapped = true;
        this.act = (this.act % LANDS) + 1;
        this.enter(g);
      }
      if (this.fade >= half * 2) {
        this.fade = -1;
        g.mosaic = 0;
      }
    } else {
      this.t += dt;
      if (this.t > LAND && this.mode === 'run') {
        this.t = 0;
        this.fade = 0;
        this.swapped = false;
      }
    }

    // Trajectoire : il contourne arbres et rochers.
    this.probeT -= dt;
    if (this.probeT <= 0) {
      this.probeT = 0.12;
      this.goal = this.freeHeading(g);
    }
    let d = this.goal - this.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.heading += Math.max(-3 * dt, Math.min(3 * dt, d));

    // La meute : chacun fonce vers lui à son allure ; les distancés disparaissent, d'autres arrivent.
    let alive = 0;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > 200) {
        e.dead = true;
        continue;
      }
      alive++;
      const sp = SPEED * e.n * (dist < 22 ? 0.4 : 1);
      const w = Math.sin(e.anim * 5 + e.id) * 0.35;
      e.vx = ((dx - dy * w) / dist) * sp;
      e.vy = ((dy + dx * w) / dist) * sp;
      look(e, e.vx, e.vy);
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive < 5 && this.fade < 0) {
      this.spawn(g, g.rng.range(110, 140));
      this.spawnT = g.rng.range(1.1, 2.4);
    }

    const run = (speed: number): void => {
      p.vx = Math.cos(this.heading) * speed;
      p.vy = Math.sin(this.heading) * speed * 0.9;
      p.moving = speed > 1;
      if (p.gunT <= 0 && !p.swing && p.moving) g.setView(Math.cos(this.heading), Math.sin(this.heading));
    };

    switch (this.mode) {
      case 'run': {
        run(SPEED);
        this.actT -= dt;
        const t = this.nearest(g, 110);
        if (this.actT <= 0 && t && this.fade < 0) {
          const r = g.rng.next();
          this.mode = r < 0.42 ? 'shoot' : r < 0.78 ? 'slash' : 'dash';
          this.modeT = this.mode === 'shoot' ? 0.75 : this.mode === 'slash' ? 1.4 : 0.17;
          this.fireT = 0;
          if (this.mode === 'dash') {
            p.dashT = 0.17;
            g.dust(p.x, p.y, 6, -Math.cos(this.heading) * 40, -Math.sin(this.heading) * 26);
            g.wave(p.x, p.y, 3, 15, 'rgba(255,255,255,0.5)', 0.22);
          }
        }
        break;
      }
      case 'shoot': {
        // Il court toujours, mais se retourne à demi et vide son arme sur le plus proche.
        run(SPEED * 0.82);
        this.fireT -= dt;
        const t = this.nearest(g, 150);
        if (t && this.fireT <= 0) {
          this.fireT = Math.max(0.1, g.player.ranged.rate);
          g.shoot(Math.atan2(t.y - 5 - (p.y - 8), t.x - p.x), 0.2);
        }
        this.modeT -= dt;
        if (this.modeT <= 0 || !t) this.resume(g);
        break;
      }
      case 'slash': {
        // Il pile, fait face, laisse venir le plus pressé et le tranche.
        run(0);
        const t = this.nearest(g, 120);
        if (t && !p.swing) g.setView(t.x - p.x, t.y - p.y);
        if (t && !p.swing && Math.hypot(t.x - p.x, t.y - p.y) < 30) this.strike(g, t);
        this.modeT -= dt;
        if (this.modeT <= 0 && !p.swing) this.resume(g);
        break;
      }
      case 'dash': {
        run(300);
        p.dashing = true;
        this.modeT -= dt;
        if (this.modeT <= 0) {
          p.dashing = false;
          this.resume(g);
        }
        break;
      }
    }
  }

  private resume(g: Game): void {
    this.mode = 'run';
    this.actT = g.rng.range(1.8, 3.6);
    g.player.dashing = false;
  }

  private strike(g: Game, e: Enemy): void {
    const p = g.player;
    const a = Math.atan2(e.y - 5 - (p.y - 7), e.x - p.x);
    const heavy = this.n % 3 === 2;
    const W = p.melee;
    const j = heavy ? 1 : 0;
    p.gunT = 0;
    g.setView(Math.cos(a), Math.sin(a));
    p.swing = { a, half: W.half[j], dir: this.n % 2 ? -1 : 1, t: 0, dur: W.dur[j], kind: heavy ? 'heavy' : 'slash' };
    g.slashes.push({ x: 0, y: 0, follow: true, a, r: W.range[j], half: W.half[j], t: 0.06, dur: W.dur[j] * 0.9, dir: this.n % 2 ? -1 : 1, color: W.color[j] });
    g.fx('cut', e.x, e.y - 7, { fps: 22, glow: true });
    g.killEnemy(e, true);
    g.shake(heavy ? 3 : 1.5);
    // Les autres trop près sont emportés dans le même geste.
    for (const o of g.enemies) if (!o.dead && Math.hypot(o.x - p.x, o.y - p.y) < W.range[j] + 6) g.killEnemy(o, true);
    this.n++;
    this.modeT = Math.min(this.modeT, 0.45);
  }
}
