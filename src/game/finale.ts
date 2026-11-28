// La fin d'une partie : une fois les huit gardiens délivrés, Cayenne descend au Cœur de la Fadeur
// pour le dernier combat. Vaincue, la Fadeur rend la couleur d'un coup et ses saveurs ; viennent
// l'épilogue, le générique de fin, puis le bilan (continuer dans l'Écho, ou revenir au Jardin).
// Les victoires sont gardées d'une visite à l'autre : leur nombre et le meilleur temps.

import { T } from '../core/i18n';
import { TAU } from '../core/rng';
import { BOSSES } from './bosses';
import type { Enemy } from './enemies';
import type { Game } from './game';
import { beatHeat } from './meta';
import { ending, heartIntro, SPICE_COLOR } from './story';
import { biomeForAct, HEART_ACT } from './world';

const WON_KEY = 'cayenne.won.v1';
/** Gardiens à délivrer avant que la Fadeur ne se montre. */
export const GUARDIANS = 8;

/** Victoires enregistrées : leur nombre, et le meilleur temps de partie (secondes, 0 : aucun). */
export interface Wins {
  n: number;
  best: number;
}

export function loadWins(): Wins {
  try {
    const w = JSON.parse(localStorage.getItem(WON_KEY) ?? 'null') as Partial<Wins> | null;
    if (w && typeof w.n === 'number') return { n: w.n, best: typeof w.best === 'number' ? w.best : 0 };
  } catch {
    /* stockage indisponible : aucune victoire connue */
  }
  return { n: 0, best: 0 };
}

function saveWin(time: number): Wins {
  const w = loadWins();
  w.n++;
  w.best = w.best > 0 ? Math.min(w.best, time) : time;
  try {
    localStorage.setItem(WON_KEY, JSON.stringify(w));
  } catch {
    /* sans stockage, la victoire reste en mémoire le temps de la visite */
  }
  return w;
}

/** Durée lisible : « 12:05 », ou « 1:02:05 » au-delà d'une heure. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export class Finale {
  /** Gardiens d'acte vaincus pendant la partie, dans l'ordre. */
  freed: string[] = [];
  /** Le dernier combat est engagé. */
  fighting = false;
  /** La Fadeur est vaincue (la partie peut continuer dans l'Écho). */
  won = false;
  /** Temps de partie à la victoire, victoires enregistrées, et s'il bat le meilleur temps. */
  time = 0;
  record: Wins = { n: 0, best: 0 };
  newBest = false;
  /** La victoire bat le plus fort piquant vaincu jusque-là (échelle de Scoville). */
  hotter = false;

  reset(): void {
    this.freed = [];
    this.fighting = false;
    this.won = false;
    this.time = 0;
    this.newBest = false;
    this.hotter = false;
  }

  /** Le Cœur de la Fadeur attend-il Cayenne, au lieu de l'acte suivant ? */
  get due(): boolean {
    return this.freed.length >= GUARDIANS && !this.won && !this.fighting;
  }

  /** Un gardien tombe (appelé par `killEnemy`) : on le compte, ou c'est la victoire. */
  bossDown(g: Game, e: Enemy): void {
    if (e.def.id === 'fadeur') this.victory(g, e);
    else this.freed.push(e.def.id);
  }

  /** Descente au Cœur : une courte cinématique, puis l'arène et la Fadeur. */
  enter(g: Game): void {
    this.fighting = true;
    // Le temps de partie ne compte pas la cinématique.
    const time = g.time;
    g.playStory(heartIntro(), () => {
      g.time = time;
      g.state = 'play';
      g.ui.screen('play');
      this.arena(g);
    });
  }

  private arena(g: Game): void {
    const p = g.player;
    const d = g.director;
    d.phase = 'idle';
    d.queue = [];
    g.world.setBiome(biomeForAct(HEART_ACT), g.rng.int(1, 99999), p.x, p.y);
    g.zones = [];
    g.pickups = [];
    g.parts = [];
    g.fxs = [];
    g.zoom = 1.24;
    // Un souffle avant le dernier combat, comme entre deux terres.
    g.heal(p.maxHp * 0.5);
    g.grayTo(0.25, 1.2);
    g.audio.music(null);
    const b = g.world.biome;
    g.ui.banner({ kicker: T('Dernier combat', 'Final battle'), title: b.name, kanji: b.kanji, quote: T('Ici, plus rien n’a de goût. Pas même la peur.', 'Here, nothing tastes of anything. Not even fear.'), lines: [], kind: 'act' });
    g.audio.sfx('start');
    g.after(3.4, () => this.summon(g));
  }

  /** La Fadeur sort de son portail, à bonne distance de Cayenne. */
  private summon(g: Game): void {
    const p = g.player;
    let x = p.x;
    let y = p.y - 100;
    for (let k = 0; k < 12; k++) {
      const a = g.rng.angle();
      x = p.x + Math.cos(a) * 104;
      y = p.y + Math.sin(a) * 80;
      if (!g.world.blocked(x, y, 22)) break;
    }
    const def = BOSSES.fadeur;
    const face = g.assets.strip('bosses', def.sprites[0] + '/Face').frames[0].img;
    g.director.bossCard = { kicker: T('Dernier gardien', 'Last guardian'), title: def.name, face, lines: [], kind: 'boss' };
    const e = g.spawnEnemy('fadeur', x, y);
    // Sa livrée ne change jamais, quel que soit le tour des terres.
    e.skin = def.sprites[0];
    e.hue = 0;
    g.audio.sfx('boss');
  }

  /** Victoire : la couleur revient d'un coup, ses huit saveurs s'échappent, puis l'épilogue. */
  private victory(g: Game, e: Enemy): void {
    this.won = true;
    this.fighting = false;
    this.time = g.time;
    const before = loadWins().best;
    this.record = saveWin(this.time);
    this.newBest = before > 0 && this.time < before;
    this.hotter = beatHeat(g.heat.deg);
    const p = g.player;
    // Plus rien ne peut l'atteindre : ce qui volait encore se dissipe.
    for (const b of g.bullets) if (!b.friendly) b.life = 0;
    g.shocks = [];
    p.inv = 99;
    g.grayTo(0, 12);
    g.vfx.pulse({ flash: 0.3, color: '#ffffff', ca: 0.008, zoom: 0.3, x: e.x, y: e.y });
    g.audio.music(null);
    const cast = this.freed.length ? this.freed : Object.keys(SPICE_COLOR).slice(0, GUARDIANS);
    const n = cast.length;
    const ex = e.x;
    const ey = e.y - 16;
    cast.forEach((id, i) => {
      g.after(0.3 + i * 0.14, () => {
        const col = SPICE_COLOR[id] ?? '#ffc857';
        const a = (i / n) * TAU - Math.PI / 2;
        g.sparks(ex, ey, a, 0.25, 12, 240, col);
        g.ring(ex, ey, 6, 60 + i * 8, col, 0.6);
        g.vfx.sparkle(ex + Math.cos(a) * 30, ey + Math.sin(a) * 20, col, 6);
        g.sfxAt('pick', ex, 0.6);
      });
    });
    g.after(1.9, () => {
      p.cheerT = 3;
      g.ui.banner({ kicker: T('Victoire', 'Victory'), title: T('La Fadeur est vaincue', 'The Blandness is defeated'), lines: [T(`Temps de partie · ${clock(this.time)}`, `Run time · ${clock(this.time)}`)], kind: 'clear' });
      g.audio.sfx('clear');
    });
    g.after(5.2, () => g.playStory(ending(this.freed), () => this.results(g)));
  }

  /** Après le générique : le bilan, et le choix de la suite. */
  private results(g: Game): void {
    g.state = 'won';
    g.player.inv = 0;
    // La victoire rapporte sa récolte au Jardin, avec cent graines de plus.
    g.seedBonus += 100;
    g.bankSeeds();
    // La partie gagnée compte aussi pour le record de vagues.
    g.recordBest();
    g.audio.music('title', true);
    g.ui.showVictory(g, { time: clock(this.time), best: clock(this.record.best), n: this.record.n, newBest: this.newBest });
  }
}
