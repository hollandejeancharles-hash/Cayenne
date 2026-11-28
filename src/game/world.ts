// Monde infini : le sol, la végétation et les lieux remarquables de chaque « chunk » sont
// déduits de ses coordonnées et de la graine de l'acte. Rien n'est stocké hormis ce que
// Cayenne a tranché, brisé ou ouvert.

import type { Assets } from '../core/assets';
import { T } from '../core/i18n';
import { ctxOf, hexToRgb, hueShift, makeCanvas, type Sprite } from '../core/pixel';
import { fbm2, hash2, TAU, valueNoise } from '../core/rng';
import type { Art } from './art';
import { Terrain, type Look } from './terrain';

type Tri = [string, string, string];
export type MoteKind = 'firefly' | 'petal' | 'leaf' | 'ember' | 'dust' | 'snow' | 'rain';

export interface Biome {
  id: string;
  name: string;
  kanji: string;
  ground: string[]; // 4 teintes, sombre → clair
  alt: string[]; // second matériau (chemins, dalles, braises, glace)
  edge: string;
  ambient: string; // couleur multipliée sur la scène
  fog: string;
  mote: string;
  moteKind: MoteKind;
  playerLight: string;
  /** Intensité des rais de lumière (0 = aucun). */
  rays: number;
  music: string;
  /** Espèces rencontrées, de la plus simple à la plus retorse. */
  roster: string[];
  /** Gardien du biome, par cycle. */
  boss: string[];
  /** Décors semés au hasard : [nom, poids]. */
  flora: [string, number][];
  /** Petites plantes peintes dans le sol. */
  decals: string[];
  decalDensity: number;
  density: number;
  /** Lieux remarquables possibles. */
  pois: string[];
  /** Rotation de teinte appliquée aux décors du pack, et leur saturation (1 : celle du pack). */
  hue: number;
  sat?: number;
  glow: string;
  crystal: Tri;
  /** Arbre vedette des bosquets. */
  bigTree: string;
}

const BASE_BIOMES: Biome[] = [
  {
    id: 'forest', name: T('Forêt de Jade', 'Jade Forest'), kanji: '翠',
    ground: ['#12332c', '#184236', '#1f5443', '#2a6b52'], alt: ['#3a2f33', '#4a3b3a', '#5b4942', '#6d584c'], edge: '#0d2620',
    ambient: '#8a92cc', fog: '#3a6f8a', mote: '#d4ff8a', moteKind: 'firefly', playerLight: '#fff0d0', rays: 0.5, music: 'foret',
    roster: ['slime', 'larva', 'bat', 'mushroom', 'bamboo'], boss: ['king', 'ancient'],
    flora: [['tree_green', 5], ['tree_pine', 4], ['tree_light', 2], ['grove_green', 0.7], ['grove_pine', 0.7], ['tree_small', 1.2], ['rock_gray', 1.4],
      ['rock_gray_s', 1], ['stump_dark', 0.5], ['log_moss', 0.5], ['bamboo', 1], ['bush_blue', 0.6], ['@shroom', 1.2], ['@grass', 2.4], ['pot', 0.25]],
    decals: ['tuft0', 'tuft1', 'tuft3', 'tuft4', 'tuft5', 'tuft7', 'tuft8', 'clover', 'fern', 'flower_white', 'grass2'], decalDensity: 0.13,
    density: 0.21, pois: ['grove', 'camp', 'shrine', 'field', 'bamboo', 'well', 'garden', 'orchard'], hue: 0, glow: '#7dffd0', crystal: ['#1c7a8a', '#3fd0d8', '#b8fff4'], bigTree: 'big_green',
  },
  {
    id: 'swamp', name: T('Marais des Kappa', 'Kappa Marsh'), kanji: '沼',
    ground: ['#17261f', '#1f3427', '#29452f', '#35573a'], alt: ['#13252e', '#18323c', '#1f414c', '#27525c'], edge: '#0e1a16',
    ambient: '#7088a8', fog: '#2a5a5a', mote: '#9ad0e8', moteKind: 'rain', playerLight: '#e8f4e0', rays: 0, music: 'marais',
    roster: ['kappa', 'snake', 'axolot', 'mollusc', 'octopus'], boss: ['frog', 'frog'],
    flora: [['tree_bonsai', 4], ['tree_dead', 2], ['giant_stump', 0.4], ['stump_dark', 1], ['log_moss', 1.2], ['moss_boulder', 1.6], ['bamboo_s', 1.2],
      ['bamboo', 1], ['bush_blue', 0.8], ['@shroom', 1.6], ['@grass', 2.6], ['moss_frog', 0.15]],
    decals: ['tuft2', 'tuft6', 'tuft9', 'tuft10', 'fern', 'fern2', 'clover', 'grass3'], decalDensity: 0.13,
    density: 0.2, pois: ['ruin', 'graves', 'camp', 'bamboo', 'well'], hue: 0, glow: '#8affc0', crystal: ['#1c7a5a', '#3fd8a0', '#b8ffd8'], bigTree: 'giant_stump',
  },
  {
    id: 'ruins', name: T('Ruines Écarlates', 'Scarlet Ruins'), kanji: '紅',
    ground: ['#33222a', '#432c30', '#553938', '#684842'], alt: ['#3c3a4c', '#4c4a5e', '#5e5c72', '#727088'], edge: '#24171e',
    ambient: '#b890aa', fog: '#8a3a4a', mote: '#ff8a4a', moteKind: 'leaf', playerLight: '#fff0d0', rays: 0.25, music: 'ruines',
    roster: ['skeleton', 'spirit', 'lantern', 'ninja', 'samurai'], boss: ['shogun', 'shogun'],
    flora: [['tree_green~autumn', 4], ['tree_light~autumn', 3], ['tree_dead', 1.5], ['ruin_pillar', 1.3], ['ruin_pillar2', 1.3], ['pillar_g', 0.8],
      ['rock_brown', 1.2], ['rock_brown_s', 1], ['stump_orange', 0.6], ['bush_orange', 0.8], ['statue_monk_g', 0.2], ['@grass', 1.6], ['pot', 0.5], ['crate', 0.2]],
    decals: ['leaves_orange', 'leaves2', 'leaves_green', 'tuft4', 'tuft8', 'flower_red'], decalDensity: 0.12,
    density: 0.2, pois: ['ruin', 'circle', 'graves', 'statues', 'shrine', 'altar', 'well'], hue: 0, glow: '#ffb347', crystal: ['#8a2a4a', '#f0567a', '#ffc4d0'], bigTree: 'big_autumn',
  },
  {
    id: 'sakura', name: T('Jardin des Cerisiers', 'Cherry Blossom Garden'), kanji: '桜',
    ground: ['#1f2440', '#283054', '#333e68', '#3f4e7c'], alt: ['#4a4658', '#5a566a', '#6c687d', '#807c92'], edge: '#161a30',
    ambient: '#a898d0', fog: '#a04a7a', mote: '#ffb0d0', moteKind: 'petal', playerLight: '#fff0f4', rays: 0.4, music: 'jardin',
    roster: ['racoon', 'butterfly', 'monk', 'owl', 'tengu'], boss: ['tanuki', 'tanuki'],
    flora: [['tree_sakura', 6], ['grove_sakura', 0.8], ['big_sakura', 0.5], ['tree_small', 0.8], ['bamboo', 1], ['rock_gray', 1.2], ['rock_gray_s', 0.8],
      ['statue_fox', 0.25], ['bush_blue', 0.5], ['@grass', 2], ['pot', 0.3]],
    decals: ['flower_white', 'flower_red', 'tuft0', 'tuft3', 'tuft5', 'clover', 'sunflower2'], decalDensity: 0.13,
    density: 0.19, pois: ['shrine', 'grove', 'statues', 'field', 'garden', 'altar', 'orchard'], hue: 0, glow: '#ffb0d0', crystal: ['#8a2a6a', '#f070b0', '#ffd0e8'], bigTree: 'big_sakura',
  },
  {
    id: 'ash', name: T('Désert de Cendre', 'Ash Desert'), kanji: '灰',
    ground: ['#27232c', '#342f38', '#433d45', '#544c53'], alt: ['#3a171a', '#5a221e', '#7c2e22', '#a43f26'], edge: '#1a161e',
    ambient: '#a88078', fog: '#a04a2a', mote: '#ff8a3c', moteKind: 'ember', playerLight: '#ffe6c0', rays: 0, music: 'cendre',
    roster: ['flam', 'lizard', 'bomber', 'beast', 'dragon'], boss: ['brasier', 'brasier'],
    flora: [['tree_dead', 4], ['grove_dead', 0.7], ['rock_brown', 3], ['rock_brown_s', 2], ['boulder_brown_m', 1], ['boulder_brown_tall', 0.7],
      ['boulder_brown', 0.4], ['stump_orange', 0.7], ['ore_brown', 0.5], ['crystal_orange', 0.8], ['@bones', 1.6]],
    decals: ['leaves2', 'leaves3'], decalDensity: 0.07,
    density: 0.17, pois: ['graves', 'circle', 'camp', 'altar'], hue: 0, glow: '#ff7a3c', crystal: ['#a43a1c', '#ff7a3c', '#ffe0a0'], bigTree: 'grove_dead',
  },
  {
    id: 'caves', name: T('Cavernes de Cristal', 'Crystal Caverns'), kanji: '晶',
    ground: ['#121838', '#19224e', '#222e66', '#2c3b80'], alt: ['#1e1436', '#2b1c4c', '#3a2664', '#4a307c'], edge: '#0c1028',
    ambient: '#6068b8', fog: '#2a3a9a', mote: '#8af0ff', moteKind: 'dust', playerLight: '#e0f0ff', rays: 0, music: 'cristal',
    roster: ['bat', 'eye', 'mole', 'spider', 'cyclope'], boss: ['cyclop', 'cyclop'],
    flora: [['@crystal', 4], ['boulder_blue', 2.4], ['rock_blue_s', 1.5], ['rock_blue_s2', 1.5], ['boulder_gray_m', 1], ['boulder_gray_tall', 0.7],
      ['ore_gray', 1], ['crystal_blue', 1.2], ['crystal_pink', 0.8], ['crystal_green', 0.6], ['@shroom', 2]],
    decals: [], decalDensity: 0,
    density: 0.2, pois: ['crystals', 'circle', 'crystals', 'garden'], hue: 0, glow: '#8af0ff', crystal: ['#1c6a9a', '#4ad8f0', '#d0ffff'], bigTree: 'boulder_gray',
  },
  {
    id: 'snow', name: T('Pics Enneigés', 'Snowy Peaks'), kanji: '雪',
    ground: ['#33426c', '#40527e', '#506492', '#6278a6'], alt: ['#4a7aa0', '#588cb0', '#6a9ec0', '#80b2d0'], edge: '#28345a',
    ambient: '#9aa6d8', fog: '#7a9ad0', mote: '#ffffff', moteKind: 'snow', playerLight: '#f0f6ff', rays: 0.3, music: 'neige',
    roster: ['mouse', 'bear', 'reptile', 'spirit', 'trex'], boss: ['esprit', 'esprit'],
    flora: [['tree_snowpine', 4], ['tree_snowpine2', 3], ['tree_snow', 2.4], ['grove_snow', 0.6], ['grove_snowpine', 0.6], ['boulder_snow', 2],
      ['rock_snow_s', 1.6], ['snowball', 1], ['ice', 0.8], ['ice2', 0.8]],
    decals: [], decalDensity: 0,
    density: 0.19, pois: ['camp', 'statues', 'grove', 'well', 'altar'], hue: 0, glow: '#b0e0ff', crystal: ['#3a7ab0', '#8ad0f0', '#f0ffff'], bigTree: 'big_white',
  },
  {
    id: 'void', name: T('Néant Épicé', 'Spiced Void'), kanji: '虚',
    ground: ['#140a20', '#1e0f30', '#2a1540', '#371b52'], alt: ['#300f28', '#451536', '#5c1b44', '#782254'], edge: '#0c0614',
    ambient: '#8062ae', fog: '#6a1f6a', mote: '#ff7ae0', moteKind: 'dust', playerLight: '#ffe0f4', rays: 0, music: 'neant',
    roster: ['skull', 'sorcerer', 'vampire', 'shaman', 'demon'], boss: ['daitengu', 'daitengu'],
    flora: [['tree_dead~void', 3], ['grove_dead~void', 0.6], ['@crystal', 2.4], ['pillar_g', 1.6], ['statue_cyclop_g', 0.3], ['boulder_gray_tall~void', 1],
      ['rock_gray~void', 1.6], ['crystal_pink', 1.4], ['@bones', 1]],
    decals: [], decalDensity: 0,
    density: 0.18, pois: ['circle', 'statues', 'graves', 'crystals', 'altar'], hue: 0, glow: '#ff7ae0', crystal: ['#8a1c6a', '#ff5ad0', '#ffd0f4'], bigTree: 'arch',
  },
];

/** Le Cœur de la Fadeur : l'arène du dernier combat, hors du cycle des huit terres. Un pays
 * vidé de tout ce qui a du goût : cendre grise, failles blanches, statues de pierre des gardiens
 * qu'elle avait avalés. Les tableaux de cinématique l'empruntent avec l'acte `HEART_ACT`. */
export const HEART_ACT = 0;
const HEART: Biome = {
  id: 'heart', name: T('Cœur de la Fadeur', 'Heart of the Blandness'), kanji: '無',
  ground: ['#26262c', '#303037', '#3b3b43', '#494951'], alt: ['#24242a', '#2e2e35', '#3a3a42', '#46464f'], edge: '#1a1a1f',
  ambient: '#8c8c9a', fog: '#6a6a78', mote: '#d8dce4', moteKind: 'dust', playerLight: '#f4f4f8', rays: 0, music: 'gardien',
  roster: [], boss: ['fadeur'],
  flora: [['tree_dead', 2], ['statue_cyclop_g', 0.4], ['statue_monk_g', 0.4], ['statue_warrior_g', 0.4], ['pillar_g', 1.2],
    ['rock_gray', 1.4], ['rock_gray_s', 1.2], ['boulder_gray_tall', 0.6], ['@bones', 0.8]],
  decals: [], decalDensity: 0,
  // Aucun lieu remarquable : des clairières nues, rien à ouvrir ni à piller.
  density: 0.09, pois: [], hue: 0, sat: 0.1, glow: '#e4e8f0', crystal: ['#5a5a66', '#c8ccd8', '#f4f6fa'], bigTree: 'tree_dead',
};

/** Matières du sol de chaque biome : texture de la terre, du chemin et des bassins, et les
 * couleurs de celle des deux que la palette `alt` du biome ne donne pas. */
const LOOKS: Record<string, Look & { alt: 'path' | 'pool'; other: string[]; accent: string }> = {
  forest: { ground: 'grass', path: 'dirt', pool: 'water', wet: 0.7, lily: true, alt: 'path', other: ['#123a4a', '#1a4d5f', '#256678', '#5aa3ad'], accent: '#d4ff8a' },
  swamp: { ground: 'grass', path: 'dirt', pool: 'water', wet: 0.57, lily: true, alt: 'pool', other: ['#272820', '#34342a', '#444236', '#575344'], accent: '#9ad0e8' },
  ruins: { ground: 'earth', path: 'paved', pool: 'court', wet: 0.7, alt: 'path', other: ['#3f2c33', '#5e4040', '#7d5848', '#a37b5c'], accent: '#ff8a4a' },
  sakura: { ground: 'grass', path: 'paved', pool: 'water', wet: 0.7, alt: 'path', other: ['#22407a', '#2d5594', '#3d70b0', '#86b4dc'], accent: '#ffb0d0' },
  ash: { ground: 'ash', path: 'dirt', pool: 'embers', wet: 0.7, alt: 'pool', other: ['#39333a', '#4a4247', '#5d5356', '#746864'], accent: '#ff8a3c' },
  caves: { ground: 'stone', path: 'dirt', pool: 'crystal', wet: 0.72, alt: 'pool', other: ['#272d50', '#343c66', '#434d7e', '#566396'], accent: '#d0ffff' },
  snow: { ground: 'snow', path: 'dirt', pool: 'ice', wet: 0.68, alt: 'pool', other: ['#2c3760', '#374471', '#445485', '#55689b'], accent: '#ffffff' },
  void: { ground: 'void', path: 'paved', pool: 'rift', wet: 0.72, alt: 'pool', other: ['#1f1a33', '#2b2446', '#3a315b', '#4d4174'], accent: '#ff9ae8' },
  heart: { ground: 'ash', path: 'paved', pool: 'rift', wet: 0.78, alt: 'pool', other: ['#2c2c33', '#393940', '#46464e', '#55555e'], accent: '#f0f2f6' },
};

/** Ce qui pousse ou traîne sur la berge d'un bassin, selon sa nature. */
const SHORE: Record<string, string> = { water: 'tallgrass', crystal: '@shroom', rift: 'crystal_pink', embers: 'rock_brown_s', ice: 'rock_snow_s' };

/** Couleurs des feuilles qu'une lame fait tomber d'un arbre, par biome. */
export const LEAVES: Record<string, string[]> = {
  forest: ['#8ac84a', '#b8e86a', '#5a9a3a'],
  swamp: ['#7aa04a', '#a8c860', '#4a7a3a'],
  ruins: ['#d8782a', '#f0a040', '#b8502a'],
  sakura: ['#ffb0d0', '#ffd9e8', '#f48ab8'],
  ash: ['#6a5a50', '#8a7460', '#4a3e3a'],
  caves: ['#8ad8ff', '#d0ffff', '#4a90c0'],
  snow: ['#ffffff', '#d8e8ff', '#b8cff0'],
  void: ['#b06ad8', '#ff9ae8', '#7a3a9a'],
  heart: ['#8a8a94', '#b8b8c2', '#5c5c66'],
};

const ECHO = ['', T(' · Écho', ' · Echo'), T(' · Abîme', ' · Abyss'), T(' · Zénith', ' · Zenith'), T(' · Éternité', ' · Eternity')];

/** Biome de l'acte n : les huit de base, puis des échos recolorés à l'infini (l'acte
 * `HEART_ACT` désigne le Cœur de la Fadeur). */
export function biomeForAct(act: number): Biome {
  if (act === HEART_ACT) return HEART;
  return echoOf(BASE_BIOMES[(act - 1) % BASE_BIOMES.length], Math.floor((act - 1) / BASE_BIOMES.length));
}

/** Les huit terres, par identifiant. */
export function landIds(): string[] {
  return BASE_BIOMES.map((b) => b.id);
}

/** Une terre choisie par son identifiant, au cycle donné (0 : premier passage). */
export function biomeFor(id: string, cycle: number): Biome {
  return echoOf(BASE_BIOMES.find((b) => b.id === id) ?? BASE_BIOMES[0], cycle);
}

function echoOf(base: Biome, cycle: number): Biome {
  if (cycle === 0) return base;
  const deg = cycle * 43;
  const sh = (c: string) => hueShift(c, deg);
  return {
    ...base,
    name: base.name + (ECHO[cycle] ?? T(` · Écho ${cycle}`, ` · Echo ${cycle}`)),
    ground: base.ground.map(sh),
    alt: base.alt.map(sh),
    edge: sh(base.edge),
    ambient: sh(base.ambient),
    fog: sh(base.fog),
    mote: sh(base.mote),
    glow: sh(base.glow),
    crystal: [sh(base.crystal[0]), sh(base.crystal[1]), sh(base.crystal[2])],
    hue: deg,
  };
}

/** Numéro de cycle (0 = premier passage) pour un acte. */
export function cycleOf(act: number): number {
  return Math.floor((act - 1) / BASE_BIOMES.length);
}

// ── Propriétés physiques des décors, par préfixe de nom ──

interface Meta {
  solid: number;
  /** Cercles de collision supplémentaires à ± wide. */
  wide: number;
  posts: number;
  shadow: number;
}
const META: [RegExp, Partial<Meta>][] = [
  [/^grove_/, { solid: 7, wide: 16, shadow: 26 }],
  [/^rocks_/, { solid: 9, wide: 14, shadow: 24 }],
  [/^big_/, { solid: 7, shadow: 16 }],
  [/^tree_small/, { solid: 4, shadow: 9 }],
  [/^tree_thin/, { solid: 3, shadow: 5 }],
  [/^tree_/, { solid: 5, shadow: 11 }],
  [/^giant_stump/, { solid: 12, shadow: 20 }],
  [/^stump_s/, { solid: 3, shadow: 5 }],
  [/^stump_/, { solid: 8, shadow: 12 }],
  [/^bamboo_s/, { solid: 2, shadow: 3 }],
  [/^bamboo/, { solid: 3, shadow: 4 }],
  [/^boulder_(brown|gray)$/, { solid: 10, wide: 14, shadow: 28 }],
  [/^boulder_/, { solid: 9, shadow: 13 }],
  [/^rock_\w+_s|^snowball|^ice/, { solid: 4, shadow: 6 }],
  [/^rock_|^ore_|^moss_/, { solid: 8, shadow: 12 }],
  [/^crystal_/, { solid: 4, shadow: 5 }],
  [/^bush_\w+_s/, { solid: 0, shadow: 5 }],
  [/^bush_/, { solid: 7, shadow: 12 }],
  [/^log/, { solid: 4, shadow: 6 }],
  [/^torii/, { posts: 13 }],
  [/^arch/, { posts: 18 }],
  [/^pillar|^ruin_pillar/, { solid: 4, shadow: 6 }],
  [/^statue_fox/, { solid: 4, shadow: 6 }],
  [/^statue_|^ruin_statue/, { solid: 8, shadow: 13 }],
  [/^ruin_house/, { solid: 12, wide: 16, shadow: 30 }],
  [/^banner/, { solid: 2, shadow: 3 }],
  [/^(tomb|grave|sign|scarecrow)/, { solid: 4, shadow: 6 }],
  [/^haystack/, { solid: 5, shadow: 7 }],
  [/^fence/, { solid: 3, wide: 14, shadow: 0 }],
  [/^well/, { solid: 6, shadow: 8 }],
  [/^(pot|crate)$/, { solid: 5, shadow: 7 }],
];

function metaOf(name: string): Meta {
  for (const [re, m] of META) if (re.test(name)) return { solid: 0, wide: 0, posts: 0, shadow: 0, ...m };
  return { solid: 0, wide: 0, posts: 0, shadow: 0 };
}

export enum Kind {
  Plain,
  /** Herbe haute : se tranche. */
  Grass,
  /** Pot ou caisse : se brise. */
  Break,
  /** Coffre : s'ouvre une fois. */
  Chest,
  /** Feu de camp animé. */
  Fire,
}

export interface Decor {
  x: number;
  y: number;
  spr: Sprite;
  solid: number;
  wide: number;
  posts: number;
  shadow: number;
  flip: boolean;
  kind: Kind;
  name: string;
  light?: { r: number; color: string; dy: number; i: number };
  /** Coffre déjà ouvert. */
  open?: boolean;
  /** Temps restant du frisson d'un feuillage qu'une lame vient de frôler. */
  shake?: number;
}

interface Chunk {
  canvas: HTMLCanvasElement;
  /** Calque lumineux du sol (veines de braise, de cristal…), ou rien. */
  glow: HTMLCanvasElement | null;
  /** Matière de chaque pixel : 0 terre, 1 chemin, 2 bassin. */
  mat: Uint8Array;
  /** Points de lumière des bassins lumineux (x, y, x, y… dans le chunk). */
  lights: number[];
  decor: Decor[];
}

interface Poi {
  x: number;
  y: number;
  r: number;
  items: [string, number, number][];
}

export const CHUNK = 256;
const CELL = 32;
const REGION = 416;

export class World {
  biome: Biome = BASE_BIOMES[0];
  seed = 1;
  private clearX = 0;
  private clearY = 0;
  private chunks = new Map<string, Chunk>();
  private pois = new Map<string, Poi | null>();
  /** Décors retirés (tranchés, brisés) ou coffres ouverts pendant cet acte. */
  private gone = new Set<string>();
  private terrain!: Terrain;

  constructor(
    private art: Art,
    private assets: Assets,
  ) {
    this.setBiome(BASE_BIOMES[0], 1, 0, 0);
  }

  /** Change d'acte : nouvelle graine, nouvelle palette, clairière autour du joueur. */
  setBiome(b: Biome, seed: number, cx: number, cy: number): void {
    this.biome = b;
    this.seed = seed;
    this.clearX = cx;
    this.clearY = cy;
    this.chunks.clear();
    this.pois.clear();
    this.gone.clear();
    const look = LOOKS[b.id] ?? LOOKS.forest;
    // Les biomes « écho » tournent leurs teintes : les couleurs propres au sol suivent.
    const other = look.other.map((c) => (b.hue ? hueShift(c, b.hue) : c));
    this.terrain = new Terrain(
      seed,
      look,
      {
        ground: b.ground,
        path: look.alt === 'path' ? b.alt : other,
        pool: look.alt === 'pool' ? b.alt : other,
        edge: b.edge,
        glow: look.pool === 'crystal' ? b.crystal[1] : b.glow,
        accent: b.hue ? hueShift(look.accent, b.hue) : look.accent,
      },
      CHUNK,
      { x: cx, y: cy, r: 40 },
    );
  }

  /** Sprite d'un décor : « nom~variante » applique une teinte (automne, néant…). */
  private sprite(spec: string): Sprite {
    const [name, variant] = spec.split('~');
    // Automne : seul le feuillage vire à l'orangé ; néant : tout bascule vers le violet.
    // Les décors du pack sont légèrement assombris pour se fondre dans la scène nocturne.
    const sat = this.biome.sat ?? 1;
    if (variant === 'autumn') return this.assets.prop(name, -78, 1.1 * sat, 0.9, true);
    return this.assets.prop(name, this.biome.hue + (variant === 'void' ? 190 : 0), 0.9 * sat, 0.86);
  }

  private make(spec: string, x: number, y: number, flip = false): Decor {
    const b = this.biome;
    const name = spec.split('~')[0];
    const base = { x, y, flip, kind: Kind.Plain, name, wide: 0, posts: 0 };
    switch (name) {
      case '@lantern':
        return { ...base, spr: this.art.lantern, solid: 4, shadow: 5, flip: false, light: { r: 74, color: '#ffb060', dy: -9, i: 0.9 } };
      case '@shroom':
        return { ...base, spr: this.art.shroom(b.glow), solid: 0, shadow: 0, light: { r: 32, color: b.glow, dy: -4, i: 0.75 } };
      case '@crystal':
        return { ...base, spr: this.art.crystal(b.crystal, Math.floor(hash2(x, y, 5) * 3)), solid: 6, shadow: 9, light: { r: 50, color: b.crystal[1], dy: -10, i: 0.7 } };
      case '@bones':
        return { ...base, spr: this.art.bones, solid: 0, shadow: 0 };
      case '@fire':
        return { ...base, spr: this.assets.prop('stump_s1'), solid: 5, shadow: 6, kind: Kind.Fire, light: { r: 96, color: '#ff9a4a', dy: -6, i: 1 } };
      case 'chest':
        return { ...base, spr: this.assets.strip('props', 'chest').frames[0], solid: 5, shadow: 7, kind: Kind.Chest, flip: false };
      case 'tallgrass':
        return { ...base, spr: this.sprite('grass_cut'), solid: 0, shadow: 0, kind: Kind.Grass };
    }
    const m = metaOf(name);
    const d: Decor = { ...base, spr: this.sprite(spec), solid: m.solid, wide: m.wide, posts: m.posts, shadow: m.shadow };
    if (m.wide || m.posts) d.flip = false;
    if (name === 'pot' || name === 'crate') d.kind = Kind.Break;
    if (name.startsWith('crystal_')) d.light = { r: 34, color: name.includes('pink') ? '#ff8ae0' : name.includes('orange') ? '#ff9a4a' : name.includes('green') ? '#8aff9a' : '#8ad8ff', dy: -5, i: 0.6 };
    if (name.startsWith('ice')) d.light = { r: 22, color: '#b0e0ff', dy: -4, i: 0.4 };
    // Une terre vidée de sa couleur n'a que des lueurs blanches.
    if (d.light && (b.sat ?? 1) < 0.5) d.light.color = b.glow;
    return d;
  }

  // ── Lieux remarquables : un par région, au plus ──

  private poi(rx: number, ry: number): Poi | null {
    const key = rx + ',' + ry;
    let p = this.pois.get(key);
    if (p !== undefined) return p;
    const s = this.seed + 700;
    const b = this.biome;
    p = null;
    if (hash2(rx, ry, s) < 0.62) {
      const x = Math.round((rx + 0.25 + hash2(rx, ry, s + 1) * 0.5) * REGION);
      const y = Math.round((ry + 0.25 + hash2(rx, ry, s + 2) * 0.5) * REGION);
      if (Math.hypot(x - this.clearX, y - this.clearY) > 150) {
        const kind = b.pois[Math.floor(hash2(rx, ry, s + 3) * b.pois.length)];
        const r = (i: number) => hash2(rx * 31 + i, ry * 17 - i, s + 4);
        const items: [string, number, number][] = [];
        const add = (n: string, dx: number, dy: number) => items.push([n, dx, dy]);
        let radius = 58;
        switch (kind) {
          case 'shrine':
            add('torii', 0, 30);
            add(r(1) < 0.5 ? 'statue_fox' : 'statue_monk', 0, -24);
            add('@lantern', -24, 8);
            add('@lantern', 24, 8);
            add('banner' + Math.floor(r(2) * 7), -34, -14);
            add('banner' + Math.floor(r(3) * 7), 34, -14);
            add('chest', 0, -6);
            break;
          case 'graves':
            for (let i = 0; i < 6; i++) {
              if (r(10 + i) < 0.22) continue;
              add(['tomb', 'tomb2', 'grave_cross'][Math.floor(r(20 + i) * 3)], ((i % 3) - 1) * 18 + r(30 + i) * 4, (i < 3 ? -12 : 10) + r(40 + i) * 3);
            }
            add('@lantern', -36, 0);
            add('tree_dead', 34, -16);
            if (r(5) < 0.6) add('chest', 36, 14);
            break;
          case 'ruin':
            add('ruin_house', 0, -8);
            add('ruin_pillar', -40, 6);
            add('ruin_pillar2', 40, 10);
            add('moss_boulder', -24, 28);
            add('pot', 24, 24);
            add('pot', 34, 16);
            add('crate', 14, 30);
            add('chest', 0, 14);
            radius = 66;
            break;
          case 'circle':
            for (let i = 0; i < 6; i++) add(r(50 + i) < 0.3 ? 'ruin_pillar' : 'pillar_g', Math.cos((i / 6) * TAU + 0.5) * 38, Math.sin((i / 6) * TAU + 0.5) * 30);
            add('chest', 0, 0);
            break;
          case 'grove':
            add(b.bigTree, 0, 0);
            for (let i = 0; i < 9; i++) add(['flower_white', 'flower_red', 'sunflower', 'clover'][Math.floor(r(60 + i) * 4)], Math.cos(i * 0.7 + r(70 + i)) * (22 + r(80 + i) * 16), Math.sin(i * 0.7) * (16 + r(90 + i) * 12) + 6);
            add('stump_s1', -30, 14);
            add('log', 32, 8);
            break;
          case 'camp':
            add('@fire', 0, 0);
            add('log', -20, 4);
            add('log_moss', 20, 6);
            add('crate', -14, -18);
            add('pot', -2, -22);
            add('pot', 12, -18);
            add('banner' + Math.floor(r(2) * 7), 28, -16);
            if (r(6) < 0.5) add('chest', -30, -10);
            break;
          case 'statues':
            add('arch', 0, -4);
            add('statue_warrior', -34, 12);
            add('statue_warrior_g', 34, 12);
            add('@lantern', -18, 26);
            add('@lantern', 18, 26);
            add('chest', 0, -18);
            break;
          case 'field':
            add('scarecrow', 0, -8);
            add('haystack', -30, -14);
            add('haystack', 30, -6);
            add('fence', -6, -34);
            for (let i = 0; i < 12; i++) add('tallgrass', ((i % 4) - 1.5) * 13 + r(100 + i) * 4, Math.floor(i / 4) * 11 + 4);
            break;
          case 'crystals':
            for (let i = 0; i < 5; i++) add('@crystal', Math.cos((i / 5) * TAU) * 30, Math.sin((i / 5) * TAU) * 22);
            add('crystal_blue', -10, 10);
            add('crystal_pink', 12, 8);
            add('chest', 0, 0);
            break;
          case 'well':
            // Halte au puits : une clôture, quelques provisions, un écriteau.
            add('well', 0, -2);
            add('fence', -32, -20);
            add('fence', 32, -20);
            add('sign', 26, 2);
            add('pot', -20, 10);
            add('pot', -30, 2);
            add('crate', 18, 16);
            add('@lantern', -34, 20);
            if (r(5) < 0.5) add('chest', 2, 20);
            break;
          case 'garden':
            // Jardin de pierres : un cercle de rochers autour d'une statue, des fleurs devant.
            for (let i = 0; i < 7; i++) add(i === 0 || i === 4 ? 'rock_gray' : 'rock_gray_s', Math.cos((i / 7) * TAU + r(140) * 6) * 46, Math.sin((i / 7) * TAU + r(140) * 6) * 31);
            add(r(141) < 0.5 ? 'statue_orb' : 'statue_fox', 0, -6);
            add('@lantern', -24, 6);
            add('@lantern', 24, 6);
            for (let i = 0; i < 5; i++) add(['flower_white', 'flower_red', 'clover'][Math.floor(r(150 + i) * 3)], (r(160 + i) - 0.5) * 34, 10 + r(170 + i) * 10);
            radius = 64;
            break;
          case 'altar':
            // Autel : une idole entre quatre colonnes, bannières et lanternes, une offrande.
            add(['statue_monk', 'statue_frog', 'statue_cyclop', 'statue_warrior'][Math.floor(r(180) * 4)], 0, -12);
            add('pillar', -30, -18);
            add('pillar', 30, -18);
            add(r(181) < 0.5 ? 'pillar_g' : 'pillar', -30, 16);
            add('pillar', 30, 16);
            add('banner' + Math.floor(r(2) * 7), -15, -26);
            add('banner' + Math.floor(r(3) * 7), 15, -26);
            add('@lantern', -13, 14);
            add('@lantern', 13, 14);
            add('chest', 0, 8);
            radius = 62;
            break;
          case 'orchard':
            // Verger : deux rangs de jeunes arbres, une meule et une caisse au bout.
            for (let i = 0; i < 6; i++) add('tree_small', ((i % 3) - 1) * 30 + r(190 + i) * 4, i < 3 ? -18 : 14);
            add('haystack', -50, 2);
            add('crate', 48, -2);
            add('sign', 0, 30);
            radius = 66;
            break;
          case 'bamboo':
            for (let i = 0; i < 12; i++) add(r(110 + i) < 0.3 ? 'bamboo_s' : 'bamboo', (r(120 + i) - 0.5) * 84, (r(130 + i) - 0.5) * 64);
            break;
        }
        p = { x, y, r: radius, items };
      }
    }
    this.pois.set(key, p);
    return p;
  }

  private poisNear(x0: number, y0: number, x1: number, y1: number): Poi[] {
    const out: Poi[] = [];
    const M = 90;
    for (let ry = Math.floor((y0 - M) / REGION); ry <= Math.floor((y1 + M) / REGION); ry++) {
      for (let rx = Math.floor((x0 - M) / REGION); rx <= Math.floor((x1 + M) / REGION); rx++) {
        const p = this.poi(rx, ry);
        if (p) out.push(p);
      }
    }
    return out;
  }

  // ── Chunks ──

  private chunk(cx: number, cy: number): Chunk {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (!c) {
      c = this.generate(cx, cy);
      this.chunks.set(key, c);
      if (this.chunks.size > 64) {
        // Purge simple : on oublie les plus anciens (ils se régénèrent à l'identique).
        const it = this.chunks.keys();
        for (let i = 0; i < 16; i++) this.chunks.delete(it.next().value as string);
      }
    }
    return c;
  }

  private generate(cx: number, cy: number): Chunk {
    const { seed, biome, terrain } = this;
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    const pois = this.poisNear(x0, y0, x0 + CHUNK, y0 + CHUNK);
    const ground = terrain.build(cx, cy, pois);
    const { canvas } = ground;
    const g = ctxOf(canvas);
    // Distance au bord du chemin et du bassin en un point du chunk (positive à l'intérieur).
    const at = (f: Float32Array, wx: number, wy: number): number => {
      const px = Math.max(0, Math.min(ground.n - 1, Math.round(wx - x0) + ground.m));
      const py = Math.max(0, Math.min(ground.n - 1, Math.round(wy - y0) + ground.m));
      return f[py * ground.n + px];
    };

    // Touffes et fleurs du pack, fondues dans la terre : elles poussent par plaques.
    if (biome.decals.length) {
      for (let ty = 0; ty < CHUNK / 16; ty++) {
        for (let tx = 0; tx < CHUNK / 16; tx++) {
          const gx = cx * 16 + tx;
          const gy = cy * 16 + ty;
          const x = tx * 16 + 3 + Math.floor(hash2(gx, gy, seed + 32) * 10);
          const y = ty * 16 + 4 + Math.floor(hash2(gx, gy, seed + 33) * 10);
          if (at(ground.path, x0 + x, y0 + y) > -3 || at(ground.pool, x0 + x, y0 + y) > -3) continue;
          const patch = valueNoise((x0 + x) / 90, (y0 + y) / 90, seed + 35);
          if (hash2(gx, gy, seed + 31) > biome.decalDensity * (0.35 + 3 * patch * patch)) continue;
          const s = this.assets.prop(biome.decals[Math.floor(hash2(gx, gy, seed + 34) * biome.decals.length)], biome.hue, 0.8, 0.66);
          g.globalAlpha = 0.9;
          g.drawImage(s.img, x - s.ax, y - s.ay + 6);
          g.globalAlpha = 1;
        }
      }
    }

    const decor: Decor[] = [];
    const push = (d: Decor) => {
      const key = d.x + ',' + d.y;
      if (this.gone.has(key)) {
        if (d.kind !== Kind.Chest) return;
        d.open = true;
        d.spr = this.assets.strip('props', 'chest').frames[1];
      }
      decor.push(d);
    };
    for (const p of pois) {
      for (const [name, dx, dy] of p.items) {
        const x = Math.round(p.x + dx);
        const y = Math.round(p.y + dy);
        if (x >= x0 && x < x0 + CHUNK && y >= y0 && y < y0 + CHUNK) push(this.make(name, x, y));
      }
    }

    // Végétation : une cellule de 32 px porte au plus un décor. Elle se serre en fourrés et
    // s'éclaircit en clairières ; les grands arbres préfèrent les fourrés.
    const w = biome.flora;
    const n = CHUNK / CELL;
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        const gx = cx * n + k;
        const gy = cy * n + j;
        const h = hash2(gx, gy, seed + 99);
        const x = gx * CELL + 6 + Math.floor(hash2(gx, gy, seed + 100) * 20);
        const y = gy * CELL + 8 + Math.floor(hash2(gx, gy, seed + 101) * 20);
        if (Math.hypot(x - this.clearX, y - this.clearY) < 64) continue;
        if (pois.some((p) => Math.hypot(x - p.x, (y - p.y) * 1.2) < p.r)) continue;
        const path = at(ground.path, x, y);
        const pool = at(ground.pool, x, y);
        const flip = hash2(gx, gy, seed + 103) < 0.5;
        if (path > -9) {
          // Les lanternes de pierre bordent les chemins ; rarement, un torii les enjambe.
          if (path > 4 && h < 0.014 && pool < -8) push(this.make('torii', x, y));
          else if (path < -3 && pool < -4 && h < 0.16) push(this.make('@lantern', x, y));
          continue;
        }
        if (pool > -3) continue;
        if (pool > -12) {
          // Sur la berge : des roseaux au bord de l'eau, des champignons près du cristal…
          const shore = SHORE[this.poolStyle];
          if (shore && h < 0.5) {
            if (shore === 'tallgrass') {
              for (let q = 0; q < 4; q++) push(this.make('tallgrass', x + Math.round((hash2(gx + q, gy, seed + 106) - 0.5) * 22), y + Math.round((hash2(gx, gy + q, seed + 107) - 0.5) * 14), q % 2 === 0));
            } else push(this.make(shore, x, y, flip));
          }
          continue;
        }
        const thick = terrain.thick(x, y);
        if (h > biome.density * (0.3 + 1.7 * thick)) continue;
        let total = 0;
        const weight = (f: [string, number]): number => {
          const m = f[0][0] === '@' ? 0 : metaOf(f[0].split('~')[0]).solid;
          return f[1] * (m >= 5 ? 0.35 + 1.5 * thick : 1.25 - 0.7 * thick);
        };
        for (const f of w) total += weight(f);
        let t = hash2(gx, gy, seed + 102) * total;
        let kind = 0;
        while (kind < w.length - 1 && t > weight(w[kind])) t -= weight(w[kind++]);
        const name = w[kind][0];
        if (name === '@grass') {
          // Touffe d'herbes hautes à trancher
          const count = 3 + Math.floor(hash2(gx, gy, seed + 105) * 4);
          for (let q = 0; q < count; q++) push(this.make('tallgrass', x + Math.round((hash2(gx + q, gy, seed + 106) - 0.5) * 26), y + Math.round((hash2(gx, gy + q, seed + 107) - 0.5) * 20), q % 2 === 0));
        } else push(this.make(name, x, y, flip));
      }
    }
    return { canvas, glow: ground.glow, mat: ground.mat, lights: ground.lights, decor };
  }

  /** Dessine le sol couvrant le rectangle monde donné. */
  drawGround(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
    const cx0 = Math.floor(x0 / CHUNK);
    const cy0 = Math.floor(y0 / CHUNK);
    const cx1 = Math.floor(x1 / CHUNK);
    const cy1 = Math.floor(y1 / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) g.drawImage(this.chunk(cx, cy).canvas, cx * CHUNK, cy * CHUNK);
    }
  }

  /** Nature des bassins du biome (eau, glace, braises…) et couleur de leurs lueurs. */
  get poolStyle(): string {
    return (LOOKS[this.biome.id] ?? LOOKS.forest).pool;
  }

  /** Nature de la terre du biome (herbe, neige, cendre…). */
  get groundStyle(): string {
    return (LOOKS[this.biome.id] ?? LOOKS.forest).ground;
  }

  /** Nature des chemins du biome (terre battue ou dalles). */
  get pathStyle(): string {
    return (LOOKS[this.biome.id] ?? LOOKS.forest).path;
  }

  get poolGlow(): string {
    return this.poolStyle === 'crystal' ? this.biome.crystal[1] : this.biome.glow;
  }

  /** Matière sous le point donné : 0 terre, 1 chemin, 2 bassin, 3 pont de planches (0 hors des
   * chunks déjà fabriqués). */
  surface(x: number, y: number): number {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const c = this.chunks.get(cx + ',' + cy);
    return c ? c.mat[(Math.floor(y) - cy * CHUNK) * CHUNK + Math.floor(x) - cx * CHUNK] : 0;
  }

  /** Dessine le calque lumineux du sol (à additionner à la scène), et appelle `light` pour chaque
   * point d'où un bassin lumineux éclaire ses abords. */
  drawGlow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, light: (x: number, y: number) => void): void {
    for (let cy = Math.floor((y0 - 40) / CHUNK); cy <= Math.floor((y1 + 40) / CHUNK); cy++) {
      for (let cx = Math.floor((x0 - 40) / CHUNK); cx <= Math.floor((x1 + 40) / CHUNK); cx++) {
        const c = this.chunk(cx, cy);
        if (c.glow) g.drawImage(c.glow, cx * CHUNK, cy * CHUNK);
        for (let i = 0; i < c.lights.length; i += 2) light(cx * CHUNK + c.lights[i], cy * CHUNK + c.lights[i + 1]);
      }
    }
  }

  /** Prépare d'avance, un par appel, les chunks qui bordent la vue : pas d'à-coup en marchant. */
  prewarm(x0: number, y0: number, x1: number, y1: number): void {
    const M = 96;
    for (let cy = Math.floor((y0 - M) / CHUNK); cy <= Math.floor((y1 + M) / CHUNK); cy++) {
      for (let cx = Math.floor((x0 - M) / CHUNK); cx <= Math.floor((x1 + M) / CHUNK); cx++) {
        if (this.chunks.has(cx + ',' + cy)) continue;
        this.chunk(cx, cy);
        return;
      }
    }
  }

  /** Ajoute à `out` les décors du rectangle (avec marge pour les grands sprites). */
  decorIn(x0: number, y0: number, x1: number, y1: number, out: Decor[]): void {
    const M = 56;
    const cx0 = Math.floor((x0 - M) / CHUNK);
    const cy0 = Math.floor((y0 - M) / CHUNK);
    const cx1 = Math.floor((x1 + M) / CHUNK);
    const cy1 = Math.floor((y1 + M) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const d of this.chunk(cx, cy).decor) {
          if (d.x > x0 - M && d.x < x1 + M && d.y > y0 - 8 && d.y < y1 + M + 8) out.push(d);
        }
      }
    }
  }

  /** Retire un décor (herbe tranchée, pot brisé) ou marque un coffre comme ouvert. */
  remove(d: Decor): void {
    this.gone.add(d.x + ',' + d.y);
    if (d.kind === Kind.Chest) {
      d.open = true;
      d.spr = this.assets.strip('props', 'chest').frames[1];
      return;
    }
    const c = this.chunks.get(Math.floor(d.x / CHUNK) + ',' + Math.floor(d.y / CHUNK));
    if (c) c.decor = c.decor.filter((o) => o !== d);
  }

  /** Décors interactifs (herbe, pots, coffres fermés) dans un rayon. */
  interactive(x: number, y: number, r: number, out: Decor[]): void {
    for (let cy = Math.floor((y - r) / CHUNK); cy <= Math.floor((y + r) / CHUNK); cy++) {
      for (let cx = Math.floor((x - r) / CHUNK); cx <= Math.floor((x + r) / CHUNK); cx++) {
        for (const d of this.chunk(cx, cy).decor) {
          if (d.kind === Kind.Plain || d.kind === Kind.Fire || d.open) continue;
          if ((d.x - x) ** 2 + (d.y - 4 - y) ** 2 < r * r) out.push(d);
        }
      }
    }
  }

  private nearSolids(x: number, y: number, r: number, f: (sx: number, sy: number, sr: number) => boolean | void): boolean {
    const cx0 = Math.floor((x - r - 30) / CHUNK);
    const cy0 = Math.floor((y - r - 30) / CHUNK);
    const cx1 = Math.floor((x + r + 30) / CHUNK);
    const cy1 = Math.floor((y + r + 30) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const d of this.chunk(cx, cy).decor) {
          if (d.posts) {
            if (f(d.x - d.posts, d.y - 1, 3) || f(d.x + d.posts, d.y - 1, 3)) return true;
          } else if (d.solid) {
            if (f(d.x, d.y - 2, d.solid)) return true;
            if (d.wide && (f(d.x - d.wide, d.y - 2, d.solid) || f(d.x + d.wide, d.y - 2, d.solid))) return true;
          }
        }
      }
    }
    return false;
  }

  /** Repousse un cercle hors des obstacles (glissement naturel). */
  resolve(o: { x: number; y: number }, r: number): void {
    this.nearSolids(o.x, o.y, r, (sx, sy, sr) => {
      const dx = o.x - sx;
      const dy = o.y - sy;
      const min = r + sr;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        o.x = sx + (dx / d) * min;
        o.y = sy + (dy / d) * min;
      }
    });
  }

  blocked(x: number, y: number, r: number): boolean {
    return this.nearSolids(x, y, r, (sx, sy, sr) => {
      const dx = x - sx;
      const dy = y - sy;
      const min = r + sr;
      return dx * dx + dy * dy < min * min;
    });
  }
}
