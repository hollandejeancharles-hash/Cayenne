// Metteur en scène : compose chaque vague à partir d'un budget, fait évoluer les ennemis
// (une mutation cumulative par vague) et place un gardien toutes les cinq vagues.

import { T } from '../core/i18n';
import { BOSSES } from './bosses';
import { ENEMIES, type EnemyDef } from './enemies';
import { LORE } from './story';
import type { BannerOpts } from '../ui/ui';
import { cycleOf } from './world';
import type { Game } from './game';

export interface MutationDef {
  id: string;
  name: string;
  text: (l: number) => string;
  max: number;
  /** Vague minimale avant de pouvoir apparaître. */
  from: number;
}

export const MUTATIONS: MutationDef[] = [
  { id: 'armored', name: 'Carapace', text: (l) => T(`PV ennemis +${18 * l} %`, `Enemy HP +${18 * l}%`), max: 99, from: 2 },
  { id: 'swift', name: T('Vélocité', 'Velocity'), text: (l) => T(`Vitesse ennemie +${8 * l} %`, `Enemy speed +${8 * l}%`), max: 6, from: 2 },
  { id: 'fierce', name: T('Férocité', 'Ferocity'), text: (l) => T(`Dégâts ennemis +${12 * l} %`, `Enemy damage +${12 * l}%`), max: 99, from: 2 },
  { id: 'swarm', name: T('Essaim', 'Swarm'), text: (l) => T(`Ennemis ${15 * l} % plus nombreux`, `${15 * l}% more enemies`), max: 8, from: 2 },
  { id: 'haste', name: T('Frénésie', 'Frenzy'), text: (l) => T(`Les ennemis attaquent ${10 * l} % plus souvent`, `Enemies attack ${10 * l}% more often`), max: 5, from: 3 },
  { id: 'elite', name: 'Champions', text: (l) => T(`${8 * l} % des ennemis deviennent des élites`, `${8 * l}% of enemies become elites`), max: 5, from: 4 },
  { id: 'volatile', name: T('Instabilité', 'Volatility'), text: (l) => T(`Les ennemis vaincus libèrent ${2 + l} projectiles`, `Defeated enemies release ${2 + l} projectiles`), max: 4, from: 5 },
  { id: 'regen', name: T('Régénération', 'Regeneration'), text: (l) => T(`Les ennemis régénèrent ${l} % de PV par seconde`, `Enemies regenerate ${l}% HP per second`), max: 4, from: 6 },
];

export function roman(n: number): string {
  const t: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
  return s;
}

type Phase = 'idle' | 'intro' | 'rest' | 'spawn' | 'clear';

export class Director {
  wave = 0;
  act = 1;
  phase: Phase = 'idle';
  t = 0;
  private groupT = 0;
  queue: string[] = [];
  /** Bannière du gardien, affichée par le jeu une fois son entrée en scène terminée. */
  bossCard: BannerOpts | null = null;
  mut: Record<string, number> = {};
  /** Dernière mutation tirée, pour l'affichage. */
  last: { name: string; text: string } | null = null;
  private lastId = '';
  /** Gardien imposé (épreuve rejouée depuis le Carnet). */
  forceBoss: string | null = null;

  reset(): void {
    this.forceBoss = null;
    this.wave = 0;
    this.act = 1;
    this.phase = 'idle';
    this.queue = [];
    this.bossCard = null;
    this.mut = {};
    this.last = null;
    this.lastId = '';
  }

  level(id: string): number {
    return this.mut[id] ?? 0;
  }

  /** Palier visuel des ennemis : leurs couleurs changent à chaque tour complet des biomes. */
  tier(): number {
    return cycleOf(this.act);
  }

  hpMul(): number {
    const w = this.wave - 1;
    return (1 + 0.09 * w + 0.004 * w * w) * (1 + 0.18 * this.level('armored'));
  }
  dmgMul(): number {
    return (1 + 0.045 * (this.wave - 1)) * (1 + 0.12 * this.level('fierce'));
  }
  speedMul(): number {
    return 1 + 0.08 * this.level('swift');
  }

  isBossWave(): boolean {
    return this.wave > 0 && this.wave % 5 === 0;
  }

  /** Annonce l'acte puis lance la première vague. */
  beginAct(g: Game): void {
    this.phase = 'intro';
    this.t = 3.4;
    g.zoom = 1.24; // plan d'ensemble : la caméra recule sur la nouvelle terre
    const b = g.world.biome;
    g.ui.banner({ kicker: T(`ACTE ${roman(this.act)}`, `ACT ${roman(this.act)}`), title: b.name, kanji: b.kanji, quote: LORE[b.id], lines: [], kind: 'act' });
    g.audio.sfx('start');
  }

  rest(t: number): void {
    this.phase = 'rest';
    this.t = t;
  }

  private startWave(g: Game): void {
    this.wave++;
    const w = this.wave;
    const boss = this.isBossWave();
    const lines: string[] = [];

    // Évolution : une mutation de plus à chaque vague.
    this.last = null;
    if (w >= 2) {
      // Jamais deux fois de suite la même, et les moins avancées sont favorisées.
      const pool = MUTATIONS.filter((m) => w >= m.from && this.level(m.id) < m.max && m.id !== this.lastId);
      const weights = pool.map((m) => 1 / (1 + this.level(m.id)));
      let t = g.rng.next() * weights.reduce((a, b) => a + b, 0);
      let k = 0;
      while (k < pool.length - 1 && t > weights[k]) t -= weights[k++];
      const m = pool[k];
      this.lastId = m.id;
      const l = (this.mut[m.id] = this.level(m.id) + 1);
      this.last = { name: `${m.name} ${roman(l)}`, text: m.text(l) };
      lines.push(T(`Évolution · ${this.last.name} — ${this.last.text}`, `Evolution · ${this.last.name} — ${this.last.text}`));
    }
    g.haste = 1 + 0.1 * this.level('haste');

    // Le bestiaire dépend du biome : chaque vague de l'acte dévoile une espèce de plus.
    const biome = g.world.biome;
    const step = (w - 1) % 5;
    const cycle = cycleOf(this.act);
    const count = cycle > 0 ? biome.roster.length : Math.min(biome.roster.length, step + 2);
    const allowed: EnemyDef[] = biome.roster.slice(0, count).map((id) => ENEMIES[id]);
    const fresh = cycle === 0 ? (step === 0 ? allowed : step + 1 < biome.roster.length ? [allowed[count - 1]] : []) : [];
    if (fresh.length) lines.push(`${fresh.length > 1 ? T('Nouveaux ennemis', 'New enemies') : T('Nouvel ennemi', 'New enemy')} · ${fresh.map((d) => d.name).join(', ')}`);

    // Deux ou trois espèces en vedette, la plus récente toujours présente.
    const shuffled = allowed.slice(0, -1).sort(() => g.rng.next() - 0.5);
    const featured: EnemyDef[] = [allowed[count - 1], ...shuffled.slice(0, w > 3 ? 2 : 1)];

    // Des vagues plus courtes en nombre : on y apprend chaque espèce au lieu de s'y noyer.
    let budget = (8 + 3 * w + 0.06 * w * w) * (1 + 0.15 * this.level('swarm'));
    if (boss) budget *= 0.35;
    const cheapest = featured.reduce((a, b) => (a.cost < b.cost ? a : b));
    this.queue = [];
    while (budget > 0.4 && this.queue.length < 110) {
      let d = g.rng.pick(featured);
      if (d.cost > budget + 0.5) d = cheapest;
      this.queue.push(d.id);
      budget -= d.cost;
    }

    let bossName = '';
    let face: HTMLCanvasElement | undefined;
    if (boss) {
      const id = this.forceBoss ?? biome.boss[Math.min(cycle, biome.boss.length - 1)];
      this.queue.unshift(id);
      const def = BOSSES[id];
      bossName = def.name;
      face = g.assets.strip('bosses', def.sprites[cycle % def.sprites.length] + '/Face').frames[0].img;
    }
    this.phase = 'spawn';
    this.groupT = 1.1;
    // Le gardien se présente lui-même : sa bannière tombe après son entrée en scène.
    if (boss) this.bossCard = { kicker: T(`Gardien · Vague ${w}`, `Guardian · Wave ${w}`), title: bossName, face, lines, kind: 'boss' };
    else g.ui.banner({ kicker: g.world.biome.name, title: T(`Vague ${w}`, `Wave ${w}`), lines, kind: 'wave' });
    g.audio.sfx(boss ? 'boss' : 'wave');
  }

  /** Ennemis en plus à la fois, hors vagues de gardien : le piquant (Trinidad Scorpion) le règle
   * au départ de la partie (voir scoville.ts). */
  capBonus = 0;

  /** Combien d'ennemis vivants à la fois : peu, façon Returnal, pour lire chaque annonce. */
  cap(): number {
    if (this.isBossWave()) return 3;
    return Math.min(12, 4 + Math.ceil(this.wave / 2) + Math.floor(this.level('swarm') / 2)) + this.capBonus;
  }

  /** Les petites bêtes (larves, rats) ne comptent que pour moitié. */
  private weight(g: Game): number {
    let n = 0;
    for (const e of g.enemies) if (!e.dead && !e.boss) n += e.def.cost < 1 ? 0.5 : 1;
    return n;
  }

  /** Ennemis restants (en file ou vivants). */
  remaining(g: Game): number {
    return this.queue.length + g.enemies.length;
  }

  update(g: Game, dt: number, rdt: number): void {
    switch (this.phase) {
      case 'intro':
      case 'rest':
        this.t -= rdt;
        if (this.t <= 0) this.startWave(g);
        break;
      case 'spawn': {
        const alive = g.enemies.length;
        const load = this.weight(g);
        this.groupT -= dt;
        const cap = this.cap();
        // Un groupe arrive quand le précédent est presque défait, ou après un temps : jamais un flot.
        if (this.queue.length && load < cap && (load <= Math.max(1, cap * 0.4) || this.groupT <= 0)) {
          const n = Math.min(this.queue.length, 3 + Math.floor(this.wave / 6), 5, Math.ceil(cap - load));
          // D'un seul côté, pour qu'on les voie venir ; parfois de deux, plus tard dans la partie.
          const base = g.rng.angle();
          const split = this.wave >= 6 && g.rng.chance(0.2);
          for (let i = 0; i < n; i++) {
            const id = this.queue.shift()!;
            const def = ENEMIES[id] ?? BOSSES[id];
            let x = g.player.x;
            let y = g.player.y;
            for (let k = 0; k < 10; k++) {
              const a = base + (split && i % 2 ? Math.PI : 0) + g.rng.range(-0.55, 0.55);
              const dist = def.boss ? 100 : g.rng.range(96, 136);
              x = g.player.x + Math.cos(a) * dist;
              y = g.player.y + Math.sin(a) * dist * 0.7;
              if (!g.world.blocked(x, y, def.r + 3)) break;
            }
            g.spawnEnemy(id, x, y, i * 0.12);
          }
          this.groupT = Math.max(3.5, 7 - this.wave * 0.15);
          g.audio.sfx('spawn');
        }
        if (!this.queue.length && alive === 0) {
          this.phase = 'clear';
          this.t = 1.5;
          g.waveCleared();
        }
        break;
      }
      case 'clear':
        this.t -= rdt;
        if (this.t <= 0) {
          this.phase = 'idle';
          g.openCards();
        }
        break;
      default:
    }
  }
}
