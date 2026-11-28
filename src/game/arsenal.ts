// Arsenal : les lames et les armes de tir que Cayenne peut porter. Il part avec son épée et ses
// akimbo ; les autres armes se trouvent en chemin, sur des cartes « Arme » (une lame remplace la
// lame, une arme de tir remplace l'arme de tir). Chaque arme garde les épices déjà réunies.

import { T } from '../core/i18n';

/** Image de l'arme dans la planche de Cayenne. */
export type MeleeArt = 'sword' | 'naginata' | 'kanabo';
export type RangedArt = 'gun' | 'tromblon' | 'kunai';

export interface MeleeDef {
  id: 'katana' | 'naginata' | 'kanabo';
  name: string;
  kanji: string;
  blurb: string;
  art: MeleeArt;
  /** De la main à la pointe, en pixels (étincelles, halo de riposte). */
  blade: number;
  /** Coups 1 et 2, puis le troisième (le coup de grâce). */
  range: [number, number];
  half: [number, number];
  /** Temps avant le coup suivant et durée du geste (Cayenne ralentit pendant `slow`). */
  rate: [number, number];
  slow: [number, number];
  dur: [number, number];
  dmg: [number, number];
  kb: [number, number];
  stun: [number, number];
  /** Élan de base du coup (px/s). */
  lunge: number;
  /** Estocade en ruée : portée et multiplicateur de dégâts. */
  thrust: [number, number];
  color: [string, string];
  /** Le troisième coup : large balayage, tour complet, ou frappe au sol qui fend la terre. */
  finisher: 'sweep' | 'spin' | 'slam';
  /** Coup chargé (maintenir Frappe) : son nom et le temps de charge (s). */
  charged: { name: string; time: number };
}

export interface RangedDef {
  id: 'akimbo' | 'tromblon' | 'kunai';
  name: string;
  kanji: string;
  blurb: string;
  art: RangedArt;
  ammo: number;
  /** Cadence (s entre deux tirs), recharge par munition, délai avant que la recharge commence. */
  rate: number;
  reload: number;
  delay: number;
  /** Projectiles par tir, ouverture du cône (rad), vitesse, durée de vie. */
  pellets: number;
  spread: number;
  speed: number;
  life: number;
  /** Dégâts par projectile, en part des dégâts de Cayenne. */
  dmg: number;
  pierce: number;
  kb: number;
  /** Vitesse de Cayenne pendant le tir, et recul qu'il encaisse à chaque coup. */
  move: number;
  recoil: number;
  kind: 'shot' | 'pellet' | 'kunai';
  /** Charge d'Ultime gagnée par projectile qui touche. */
  charge: number;
  /** Tir secondaire : son nom et sa recharge (s). */
  alt: { name: string; kanji: string; cd: number };
}

export const MELEE: Record<MeleeDef['id'], MeleeDef> = {
  katana: {
    id: 'katana', name: T('Lame de Cayenne', "Cayenne's Blade"), kanji: '刀', art: 'sword', blade: 12,
    blurb: T('Trois coups rapides, le dernier balaie large. Estocade en ruée.', 'Three swift cuts, the last one sweeping wide. Lunges mid-dash.'),
    range: [30, 37], half: [1.05, 1.5], rate: [0.27, 0.44], slow: [0.14, 0.2], dur: [0.24, 0.36],
    dmg: [1, 1.7], kb: [130, 210], stun: [0.12, 0.22], lunge: 75, thrust: [50, 1.6],
    color: ['#ff3b5c', '#ffb347'], finisher: 'sweep', charged: { name: T('Iaï', 'Iai Strike'), time: 0.45 },
  },
  naginata: {
    id: 'naginata', name: 'Naginata', kanji: '薙', art: 'naginata', blade: 19,
    blurb: T('Très longue allonge ; le troisième coup tourne tout autour de Cayenne.', 'Huge reach; the third strike spins all the way around Cayenne.'),
    range: [44, 46], half: [0.55, Math.PI], rate: [0.34, 0.56], slow: [0.16, 0.26], dur: [0.26, 0.44],
    dmg: [1.05, 1.5], kb: [170, 240], stun: [0.1, 0.2], lunge: 40, thrust: [66, 1.5],
    color: ['#7ad8ff', '#c8f0ff'], finisher: 'spin', charged: { name: T('Tourbillon', 'Whirlwind'), time: 0.5 },
  },
  kanabo: {
    id: 'kanabo', name: 'Kanabō', kanji: '鬼', art: 'kanabo', blade: 13,
    blurb: T('Lent et terrible : chaque coup assomme, le troisième fend le sol tout autour du point d’impact.', 'Slow and fearsome: every blow stuns, and the third splits the earth all around the point of impact.'),
    range: [32, 36], half: [1.2, 1.3], rate: [0.44, 0.7], slow: [0.22, 0.32], dur: [0.32, 0.46],
    dmg: [1.75, 2.9], kb: [240, 320], stun: [0.26, 0.42], lunge: 60, thrust: [46, 2.2],
    color: ['#ffd23f', '#ff9a4a'], finisher: 'slam', charged: { name: T('Fente du sol', 'Earthsplitter'), time: 0.6 },
  },
};

export const RANGED: Record<RangedDef['id'], RangedDef> = {
  akimbo: {
    id: 'akimbo', name: 'Akimbo', kanji: '銃', art: 'gun', blurb: T('Deux pistolets à braises : tir rapide, chargeur de douze balles.', 'Twin ember pistols: rapid fire, twelve-round magazine.'),
    ammo: 12, rate: 0.085, reload: 0.13, delay: 0.5, pellets: 1, spread: 0.09, speed: 340, life: 0.55,
    dmg: 0.3, pierce: 1, kb: 26, move: 1, recoil: 16, kind: 'shot', charge: 0.1,
    alt: { name: T('Lance de braise', 'Ember Lance'), kanji: '槍', cd: 7 },
  },
  tromblon: {
    id: 'tromblon', name: T('Tromblons', 'Blunderbusses'), kanji: '砲', art: 'tromblon', blurb: T('Une gerbe de six plombs à bout portant, qui repousse tout ; quatre coups par chargeur.', 'A point-blank spray of six pellets that blasts everything back; four shots per load.'),
    ammo: 4, rate: 0.36, reload: 0.45, delay: 0.55, pellets: 6, spread: 0.55, speed: 300, life: 0.3,
    dmg: 0.32, pierce: 0, kb: 95, move: 0.6, recoil: 70, kind: 'pellet', charge: 0.05,
    alt: { name: T('Plomb incendiaire', 'Incendiary Slug'), kanji: '焼', cd: 8 },
  },
  kunai: {
    id: 'kunai', name: T('Kunaï', 'Kunai'), kanji: '苦', art: 'kunai', blurb: T('Lames de jet qui filent loin et traversent trois ennemis ; six en main.', 'Throwing blades that fly far and pierce three enemies; six in hand.'),
    ammo: 6, rate: 0.16, reload: 0.28, delay: 0.35, pellets: 1, spread: 0.03, speed: 430, life: 0.7,
    dmg: 0.75, pierce: 2, kb: 50, move: 0.95, recoil: 6, kind: 'kunai', charge: 0.2,
    alt: { name: T('Éventail', 'Blade Fan'), kanji: '扇', cd: 6 },
  },
};

/** Charge d'Ultime (sur 100) : par coup d'épée qui porte, par ennemi vaincu, par esquive parfaite. */
export const ULT = { melee: 0.45, kill: 0.4, elite: 2, dodge: 4, hurt: 2, parry: 0.5, reload: 1.5, duration: 3.2 };
