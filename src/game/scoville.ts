// L'échelle de Scoville : une fois la Fadeur vaincue, des piments à activer au Jardin avant une
// partie, façon « Chaleur » de Hades. Chaque piment a un ou plusieurs rangs ; chaque rang vaut
// des degrés de piquant. Leur total rend la partie plus dure et rapporte plus de graines ; le plus
// fort total avec lequel la Fadeur a été vaincue est gardé (voir meta.ts). Les piments vont du plus
// doux au plus fort, comme sur la vraie échelle. Rien ne s'applique pendant l'entraînement.

import { LANG, T } from '../core/i18n';
import { setPhaseEdge } from './bosses';
import { loadWins } from './finale';
import type { Game } from './game';
import { meta, saveMeta } from './meta';

/** Graines en plus par degré de piquant. */
export const SEEDS_PER_DEG = 0.1;

/** Ce que le piquant change pendant la partie, lu par le jeu là où il compte (voir game.ts). */
export interface Heat {
  /** Degrés de piquant de la partie (0 : aucun piment). */
  deg: number;
  /** Vitesse des ennemis, hors gardiens (multiplicateur). */
  speed: number;
  /** Dégâts des coups reçus (multiplicateur). */
  hurt: number;
  /** Chance d'élite en plus, à chaque apparition. */
  elite: number;
  /** PV des gardiens (multiplicateur). */
  bossHp: number;
  /** Ennemis qui peuvent attaquer en même temps, en plus (hors combat de gardien). */
  attackers: number;
}

export function noHeat(): Heat {
  return { deg: 0, speed: 1, hurt: 1, elite: 0, bossHp: 1, attackers: 0 };
}

export interface Pepper {
  id: string;
  name: string;
  kanji: string;
  /** Piquant réel du piment, en unités Scoville (pour le décor). */
  shu: number;
  /** Rangs possibles, et degrés de piquant par rang. */
  max: number;
  deg: number;
  desc: (rank: number) => string;
  apply: (g: Game, h: Heat, rank: number) => void;
}

/** Les dix piments, du plus doux au plus fort. Au rang maximum, tout reste jouable : c'est le
 * cumul qui fait la difficulté. */
export const PEPPERS: Pepper[] = [
  {
    id: 'jalapeno', name: 'Jalapeño', kanji: '疾', shu: 8000, max: 3, deg: 1,
    desc: (r) => T(`Ennemis ${10 * r} % plus rapides.`, `Enemies ${10 * r}% faster.`),
    apply: (_g, h, r) => (h.speed *= 1 + 0.1 * r),
  },
  {
    id: 'serrano', name: 'Serrano', kanji: '遅', shu: 23000, max: 3, deg: 1,
    desc: (r) => T(`L’Ultime se charge ${15 * r} % moins vite.`, `Ultimate charges ${15 * r}% slower.`),
    apply: (g, _h, r) => (g.player.ultMult *= 1 - 0.15 * r),
  },
  {
    id: 'tabasco', name: 'Tabasco', kanji: '渇', shu: 50000, max: 3, deg: 1,
    desc: (r) => T(`Soins réduits de ${15 * r} %.`, `Healing reduced by ${15 * r}%.`),
    apply: (g, _h, r) => (g.player.healMult *= 1 - 0.15 * r),
  },
  {
    id: 'rocoto', name: 'Rocoto', kanji: '痛', shu: 100000, max: 3, deg: 2,
    desc: (r) => T(`Dégâts reçus +${15 * r} %.`, `Damage taken +${15 * r}%.`),
    apply: (_g, h, r) => (h.hurt *= 1 + 0.15 * r),
  },
  {
    id: 'piripiri', name: 'Piri-piri', kanji: '矢', shu: 175000, max: 3, deg: 1,
    desc: (r) => T(`Tirs ennemis ${10 * r} % plus rapides.`, `Enemy shots ${10 * r}% faster.`),
    apply: (g, _h, r) => (g.enemyShotSpeed *= 1 + 0.1 * r),
  },
  {
    id: 'bonnet', name: 'Scotch Bonnet', kanji: '硬', shu: 350000, max: 3, deg: 1,
    desc: (r) => T(`Ennemis +${15 * r} % de PV.`, `Enemies +${15 * r}% HP.`),
    apply: (g, _h, r) => (g.enemyHpMult *= 1 + 0.15 * r),
  },
  {
    id: 'jolokia', name: 'Bhut Jolokia', kanji: '霊', shu: 1000000, max: 3, deg: 1,
    desc: (r) => T(`+${6 * r} % d’élites, dès la première vague.`, `+${6 * r}% elites, from the very first wave.`),
    apply: (_g, h, r) => (h.elite += 0.06 * r),
  },
  {
    id: 'naga', name: 'Naga Viper', kanji: '蛇', shu: 1400000, max: 2, deg: 2,
    desc: (r) => T(`${r > 1 ? 'Deux ennemis de plus attaquent' : 'Un ennemi de plus attaque'} à la fois (hors gardiens).`, `${r > 1 ? 'Two more enemies attack' : 'One more enemy attacks'} at once (not in guardian fights).`),
    apply: (_g, h, r) => (h.attackers += r),
  },
  {
    id: 'scorpion', name: 'Trinidad Scorpion', kanji: '群', shu: 2000000, max: 2, deg: 2,
    desc: (r) => T(`${r > 1 ? 'Deux ennemis' : 'Un ennemi'} de plus sur le terrain (hors gardiens).`, `${r > 1 ? 'Two more enemies' : 'One more enemy'} on the field (not in guardian waves).`),
    apply: (g, _h, r) => (g.director.capBonus += r),
  },
  {
    id: 'reaper', name: 'Carolina Reaper', kanji: '冥', shu: 2200000, max: 2, deg: 3,
    desc: (r) => T(`Gardiens +${15 * r} % de PV, phase II dès ${Math.round(100 * (2 / 3 + r / 12))} % de vie.`, `Guardians +${15 * r}% HP, Phase II from ${Math.round(100 * (2 / 3 + r / 12))}% health.`),
    apply: (_g, h, r) => {
      h.bossHp *= 1 + 0.15 * r;
      setPhaseEdge(r / 12);
    },
  },
];

/** Degrés de piquant au maximum de l'échelle. */
export const MAX_DEG = PEPPERS.reduce((a, p) => a + p.max * p.deg, 0);

/** L'échelle s'ouvre après la première victoire sur la Fadeur. */
export function heatUnlocked(): boolean {
  return loadWins().n > 0;
}

export function heatRank(id: string): number {
  const p = PEPPERS.find((x) => x.id === id);
  const r = meta().heat?.[id] ?? 0;
  return p ? Math.max(0, Math.min(p.max, Math.floor(r))) : 0;
}

/** Règle le rang d'un piment (borné à ses rangs) et l'enregistre. */
export function setHeat(id: string, rank: number): void {
  const p = PEPPERS.find((x) => x.id === id);
  if (!p) return;
  const m = meta();
  m.heat = { ...(m.heat ?? {}) };
  const r = Math.max(0, Math.min(p.max, rank));
  if (r) m.heat[id] = r;
  else delete m.heat[id];
  saveMeta();
}

/** Éteint tous les piments. */
export function clearHeat(): void {
  meta().heat = {};
  saveMeta();
}

/** Degrés de piquant choisis pour la prochaine partie (0 tant que l'échelle est fermée). */
export function chosenHeat(): number {
  if (!heatUnlocked()) return 0;
  return PEPPERS.reduce((a, p) => a + heatRank(p.id) * p.deg, 0);
}

/** Plus fort piquant avec lequel la Fadeur a été vaincue (0 : aucun). */
export function bestHeat(): number {
  return meta().heatBest ?? 0;
}

/** Multiplicateur de graines pour `deg` degrés. */
export function seedFactor(deg: number): number {
  return 1 + SEEDS_PER_DEG * deg;
}

/** « ×2,2 » (ou « ×2.2 » en anglais). */
export function seedFactorText(deg: number): string {
  const s = seedFactor(deg).toFixed(1);
  return '×' + (LANG === 'fr' ? s.replace('.', ',') : s);
}

/** « 8 000 » ou « 2,2 M » : le piquant réel, lisible. */
export function shuText(shu: number): string {
  if (shu >= 1e6) {
    const s = String(Math.round(shu / 1e5) / 10);
    return (LANG === 'fr' ? s.replace('.', ',') : s) + ' M';
  }
  return String(shu).replace(/\B(?=(\d{3})+(?!\d))/g, LANG === 'fr' ? '\u00a0' : ',');
}

/** Au départ d'une partie, après les racines : les piments choisis s'appliquent (`on` faux pour
 * l'entraînement, où rien ne pique). Le jeu repart toujours d'un piquant neutre. */
export function applyHeat(g: Game, on = true): void {
  const h = (g.heat = noHeat());
  g.director.capBonus = 0;
  setPhaseEdge(0);
  if (!on || !heatUnlocked()) return;
  for (const p of PEPPERS) {
    const r = heatRank(p.id);
    if (!r) continue;
    p.apply(g, h, r);
    h.deg += r * p.deg;
  }
  g.seedMult *= seedFactor(h.deg);
}
