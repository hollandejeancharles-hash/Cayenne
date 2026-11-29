// Progression d'une partie à l'autre : les graines que Cayenne rapporte de chaque partie, même
// perdue, et ce qu'elles font pousser au Jardin. Des racines (bonus permanents), des armes de
// départ, des épices rares à semer dans le tirage, et un carnet des épices et du bestiaire.
// Tout est gardé dans le navigateur.

import { T } from '../core/i18n';
import type { Game } from './game';

const KEY = 'cayenne.meta.v1';

export interface MetaState {
  /** Graines disponibles, et récoltées en tout. */
  seeds: number;
  total: number;
  runs: number;
  /** Rangs des racines achetées. */
  ranks: Record<string, number>;
  /** Armes et épices débloquées (identifiants). */
  unlocked: string[];
  /** Armes en main au départ d'une partie. */
  loadout: { melee: string; ranged: string };
  /** Carnet : épices déjà prises, créatures déjà vaincues, terres foulées, variantes d'élites
   * déjà vaincues. */
  spices: string[];
  foes: string[];
  lands: string[];
  /** Échelle de Scoville (voir scoville.ts) : rangs des piments activés, et plus fort piquant
   * (en degrés) avec lequel la Fadeur a été vaincue, 0 si aucun. */
  heat: Record<string, number>;
  heatBest: number;
  /** Variantes d'élites déjà vaincues (voir elites.ts). */
  elites: string[];
}

function fresh(): MetaState {
  return { seeds: 0, total: 0, runs: 0, ranks: {}, unlocked: [], loadout: { melee: 'katana', ranged: 'akimbo' }, spices: [], foes: [], lands: [], heat: {}, heatBest: 0, elites: [] };
}

let state: MetaState = load();

function load(): MetaState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...(JSON.parse(raw) as Partial<MetaState>) };
  } catch {
    /* stockage indisponible : on repart de zéro */
  }
  return fresh();
}

export function meta(): MetaState {
  return state;
}

export function saveMeta(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sans stockage, le Jardin vit le temps de la session */
  }
}

/** Les racines : des bonus permanents, à plusieurs rangs. */
export interface Root {
  id: string;
  name: string;
  kanji: string;
  desc: (rank: number) => string;
  cost: number[];
  apply: (g: Game, rank: number) => void;
}

export const ROOTS: Root[] = [
  {
    id: 'vigueur', name: T('Vigueur', 'Vigor'), kanji: '命', cost: [20, 45, 80],
    desc: (r) => T(`+${10 * r} PV max au départ.`, `+${10 * r} max HP at the start.`),
    apply: (g, r) => {
      g.player.maxHp += 10 * r;
      g.player.hp = g.player.maxHp;
    },
  },
  {
    id: 'force', name: T('Racines profondes', 'Deep Roots'), kanji: '力', cost: [30, 60, 100],
    desc: (r) => T(`+${5 * r} % de dégâts.`, `+${5 * r}% damage.`),
    apply: (g, r) => (g.player.dmgMult *= 1 + 0.05 * r),
  },
  {
    id: 'flair', name: T('Flair', 'Flair'), kanji: '鼻', cost: [25, 60],
    desc: (r) => T(`+${r} relance${r > 1 ? 's' : ''} par partie.`, `+${r} reroll${r > 1 ? 's' : ''} per run.`),
    apply: (g, r) => (g.rerolls += r),
  },
  {
    id: 'eveil', name: T('Éveil', 'Awakening'), kanji: '覚', cost: [30, 70],
    desc: (r) => T(`Commence avec ${25 * r} % d'Ultime.`, `Start with ${25 * r}% Ultimate.`),
    apply: (g, r) => (g.player.ult = 25 * r),
  },
  {
    id: 'coeur', name: T('Cœur généreux', 'Generous Heart'), kanji: '心', cost: [25, 55],
    desc: (r) => T(`Les cœurs ramassés soignent ${25 * r} % de plus.`, `Hearts heal ${25 * r}% more.`),
    apply: (g, r) => (g.player.heartMult = 1 + 0.25 * r),
  },
];

/** Armes qui se débloquent pour partir avec (la lame de Cayenne et les akimbo sont offerts). */
export const WEAPON_COST: Record<string, number> = { naginata: 40, kanabo: 60, tromblon: 40, kunai: 50 };

export function rank(id: string): number {
  return state.ranks[id] ?? 0;
}

export function isUnlocked(id: string): boolean {
  return state.unlocked.includes(id);
}

/** Dépense des graines : vrai si l'achat a eu lieu. */
export function spend(cost: number): boolean {
  if (state.seeds < cost) return false;
  state.seeds -= cost;
  return true;
}

export function buyRoot(r: Root): boolean {
  const k = rank(r.id);
  if (k >= r.cost.length || !spend(r.cost[k])) return false;
  state.ranks[r.id] = k + 1;
  saveMeta();
  return true;
}

export function unlock(id: string, cost: number): boolean {
  if (isUnlocked(id) || !spend(cost)) return false;
  state.unlocked.push(id);
  saveMeta();
  return true;
}

export function setLoadout(slot: 'melee' | 'ranged', id: string): void {
  state.loadout[slot] = id;
  saveMeta();
}

/** Au départ d'une partie : racines appliquées. (Les armes de départ sont mises en main par le jeu.) */
export function applyRoots(g: Game): void {
  for (const r of ROOTS) {
    const k = rank(r.id);
    if (k) r.apply(g, k);
  }
}

/** Le carnet se remplit au fil des parties. */
export function note(kind: 'spices' | 'foes' | 'lands' | 'elites', id: string): void {
  if (!state[kind].includes(id)) state[kind].push(id);
}

/** La Fadeur vaincue avec `deg` degrés de piquant : vrai si c'est le plus fort à ce jour. */
export function beatHeat(deg: number): boolean {
  if (deg <= state.heatBest) return false;
  state.heatBest = deg;
  saveMeta();
  return true;
}

/** Graines rapportées d'une partie : vagues tenues, gardiens délivrés, ennemis vaincus, moins
 * celles déjà récoltées pendant cette partie (`already` : une victoire, puis l'Écho). */
export function harvest(g: Game, bonus = 0, already = 0): number {
  const total = Math.round((g.director.wave * 2 + g.guardiansBeaten * 12 + g.kills / 15 + bonus) * g.seedMult);
  const n = Math.max(0, total - already);
  state.seeds += n;
  state.total += n;
  if (!already) state.runs++;
  saveMeta();
  return n;
}
