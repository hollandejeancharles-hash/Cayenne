// Les améliorations sont des épices : chaque carte porte une épice, un sceau (kanji)
// et soit une statistique, soit un pouvoir. Les pouvoirs sont lus par le combat (game.ts).

import type { IconName } from './art';
import { MELEE, RANGED } from './arsenal';
import type { Game } from './game';

type Tri = [string, string, string];

export interface UpgradeDef {
  id: string;
  /** Nom de l'épice. */
  name: string;
  /** Nom du pouvoir. */
  title: string;
  kanji: string;
  rarity: 0 | 1 | 2 | 3;
  max: number;
  icon: IconName;
  cols: Tri; // sombre, médian, clair
  /** Description au niveau `lvl` (le niveau obtenu en prenant la carte). */
  desc: (lvl: number) => string;
  /** Effet immédiat à l'obtention. */
  apply?: (g: Game, lvl: number) => void;
  /** Carte « Arme » : l'arme qu'elle met en main (elle ne compte pas parmi les épices). */
  weapon?: { slot: 'melee' | 'ranged'; id: string };
}

export const RARITIES = [
  { name: 'Commune', key: 'common' },
  { name: 'Rare', key: 'rare' },
  { name: 'Épique', key: 'epic' },
  { name: 'Légendaire', key: 'legend' },
] as const;

const RED: Tri = ['#a51d3d', '#e8334a', '#ff8a8a'];
const GOLD: Tri = ['#b06a1c', '#f0a83a', '#ffe08a'];
const GREEN: Tri = ['#1c7a4c', '#35c477', '#a8f5b0'];
const BROWN: Tri = ['#6a3a22', '#a8623a', '#e0a070'];
const DARK: Tri = ['#1c1428', '#3a2c4c', '#77688a'];
const ICE: Tri = ['#2a6aa8', '#5ac0f0', '#d0f4ff'];
const VIOLET: Tri = ['#4a1c7a', '#9a4ae0', '#dca8ff'];
const WHITE: Tri = ['#8a8aa8', '#d8d8ec', '#ffffff'];
const ORANGE: Tri = ['#a83a12', '#ff7a2a', '#ffc070'];
const BLOOD: Tri = ['#3a0a18', '#8a1028', '#e8334a'];

export const UPGRADES: UpgradeDef[] = [
  // ── Communes : statistiques ──
  {
    id: 'piment', name: 'Piment Rouge', title: 'Force', kanji: '力', rarity: 0, max: 99, icon: 'pepper', cols: RED,
    desc: () => '+20 % de dégâts.',
    apply: (g) => (g.player.dmgMult += 0.2),
  },
  {
    id: 'gingembre', name: 'Gingembre', title: 'Célérité', kanji: '速', rarity: 0, max: 5, icon: 'root', cols: GOLD,
    desc: () => '+10 % de vitesse de déplacement.',
    apply: (g) => (g.player.speedMult += 0.1),
  },
  {
    id: 'cannelle', name: 'Cannelle', title: 'Vitalité', kanji: '命', rarity: 0, max: 99, icon: 'stick', cols: BROWN,
    desc: () => '+25 PV max et soigne 25 PV.',
    apply: (g) => {
      g.player.maxHp += 25;
      g.heal(25);
    },
  },
  {
    id: 'citronnelle', name: 'Citronnelle', title: 'Cadence', kanji: '迅', rarity: 0, max: 6, icon: 'leaf', cols: ['#6a8a1c', '#b8d83a', '#f0ffa0'],
    desc: () => "+14 % de vitesse d'attaque.",
    apply: (g) => (g.player.atkSpeed += 0.14),
  },
  {
    id: 'poivre', name: 'Poivre Noir', title: 'Précision', kanji: '鋭', rarity: 0, max: 6, icon: 'seeds', cols: DARK,
    desc: () => '+8 % de chances de coup critique.',
    apply: (g) => (g.player.crit += 0.08),
  },
  {
    id: 'anis', name: 'Anis Vert', title: 'Allonge', kanji: '伸', rarity: 0, max: 4, icon: 'flower', cols: GREEN,
    desc: () => "+15 % de portée d'attaque.",
    apply: (g) => (g.player.rangeMult += 0.15),
  },
  {
    id: 'sel', name: 'Fleur de Sel', title: 'Carapace', kanji: '盾', rarity: 0, max: 5, icon: 'crystal', cols: WHITE,
    desc: () => '−10 % de dégâts subis.',
    apply: (g) => (g.player.armor = 1 - (1 - g.player.armor) * 0.9),
  },
  {
    id: 'miel', name: 'Miel Sauvage', title: 'Baume', kanji: '癒', rarity: 0, max: 4, icon: 'drop', cols: GOLD,
    desc: () => 'Soigne 40 % des PV max. +0,4 PV/s de régénération.',
    apply: (g) => {
      g.heal(g.player.maxHp * 0.4);
      g.player.regen += 0.4;
    },
  },
  {
    id: 'shiso', name: 'Shiso', title: 'Récolte', kanji: '集', rarity: 0, max: 3, icon: 'leaf', cols: VIOLET,
    desc: () => 'Les cœurs vous rejoignent de plus loin et soignent 4 PV de plus.',
  },
  // ── Rares ──
  {
    id: 'safran', name: 'Safran', title: 'Coup fatal', kanji: '極', rarity: 1, max: 4, icon: 'flower', cols: ORANGE,
    desc: () => '+40 % de dégâts critiques, +4 % de chances de critique.',
    apply: (g) => {
      g.player.critMult += 0.4;
      g.player.crit += 0.04;
    },
  },
  {
    id: 'menthe', name: 'Menthe Poivrée', title: 'Double ruée', kanji: '風', rarity: 1, max: 2, icon: 'leaf', cols: GREEN,
    desc: () => '+1 charge de ruée.',
    apply: (g) => {
      g.player.dashMax += 1;
      g.player.dashCharges += 1;
    },
  },
  {
    id: 'moutarde', name: 'Graine de Moutarde', title: 'Chargeurs', kanji: '弾', rarity: 1, max: 3, icon: 'guns', cols: GOLD,
    desc: () => "Un tiers de munitions en plus (4 balles aux akimbo) et rechargement 15 % plus rapide.",
    apply: (g) => {
      g.player.reloadMult *= 0.85;
      g.equip();
    },
  },
  {
    id: 'oiseau', name: 'Piment Oiseau', title: 'Balles ardentes', kanji: '焔', rarity: 1, max: 3, icon: 'pepper', cols: ORANGE,
    desc: (l) => `Les balles des akimbo enflamment leur cible (${18 * l} % de vos dégâts par seconde).`,
  },
  {
    id: 'timut', name: 'Baie de Timut', title: 'Ricochet', kanji: '跳', rarity: 2, max: 2, icon: 'guns', cols: VIOLET,
    desc: (l) => `Chaque balle rebondit vers ${l > 1 ? 'deux autres ennemis' : 'un autre ennemi'}.`,
  },
  {
    id: 'sumac', name: 'Sumac', title: 'Moisson', kanji: '吸', rarity: 1, max: 3, icon: 'seeds', cols: BLOOD,
    desc: (l) => `Chaque ennemi vaincu vous rend ${l} PV.`,
  },
  {
    id: 'fantome', name: 'Piment Fantôme', title: 'Brûlure', kanji: '火', rarity: 1, max: 4, icon: 'pepper', cols: ORANGE,
    desc: (l) => `Vos coups enflamment : ${25 * l} % de vos dégâts par seconde pendant 3 s.`,
  },
  {
    id: 'givre', name: 'Menthe Glaciale', title: 'Engelure', kanji: '氷', rarity: 1, max: 3, icon: 'leaf', cols: ICE,
    desc: (l) => `Vos coups ralentissent de ${20 + 10 * l} % pendant 2 s. Les ennemis engourdis subissent +${10 * l} % de dégâts.`,
  },
  {
    id: 'girofle', name: 'Clou de Girofle', title: 'Épines', kanji: '棘', rarity: 1, max: 3, icon: 'stick', cols: DARK,
    desc: (l) => `Quand vous êtes touché, 8 clous jaillissent (${60 * l} % de vos dégâts chacun).`,
  },
  {
    id: 'sesame', name: 'Sésame Noir', title: 'Écho', kanji: '双', rarity: 1, max: 3, icon: 'seeds', cols: WHITE,
    desc: (l) => `${20 * l} % de chances que chaque coup frappe une seconde fois.`,
  },
  {
    id: 'yuzu', name: 'Yuzu', title: 'Estocade', kanji: '突', rarity: 1, max: 3, icon: 'drop', cols: ['#b08a1c', '#ffd23f', '#fff6b0'],
    desc: (l) => `Frapper pendant la ruée porte une estocade ${50 * l} % plus forte.`,
  },
  // ── Épiques : pouvoirs ──
  {
    id: 'sichuan', name: 'Poivre de Sichuan', title: "Chaîne d'éclairs", kanji: '雷', rarity: 2, max: 4, icon: 'seeds', cols: ['#b08a1c', '#ffe14a', '#ffffd0'],
    desc: (l) => `Vos coups libèrent un arc électrique qui rebondit sur ${1 + l} ennemis.`,
  },
  {
    id: 'badiane', name: 'Badiane', title: 'Étoiles gardiennes', kanji: '星', rarity: 2, max: 4, icon: 'star', cols: GOLD,
    desc: (l) => (l === 1 ? 'Une étoile tranchante orbite autour de vous.' : `${l} étoiles tranchantes orbitent autour de vous.`),
  },
  {
    id: 'wasabi', name: 'Wasabi', title: 'Onde verte', kanji: '波', rarity: 2, max: 3, icon: 'root', cols: GREEN,
    desc: (l) => `Votre ruée s'achève par une onde de choc : ${120 * l} % de vos dégâts.`,
  },
  {
    id: 'paprika', name: 'Paprika Fumé', title: 'Sillage ardent', kanji: '炎', rarity: 2, max: 3, icon: 'pepper', cols: ['#7a1c12', '#d0401c', '#ff9a4a'],
    desc: (l) => `Votre ruée laisse un sillage de flammes : ${40 * l} % de vos dégâts par brûlure.`,
  },
  {
    id: 'curcuma', name: 'Curcuma', title: 'Éclat doré', kanji: '光', rarity: 2, max: 3, icon: 'root', cols: ORANGE,
    desc: (l) => `Le 3ᵉ coup de votre enchaînement libère une nova : ${150 * l} % de vos dégâts.`,
  },
  {
    id: 'cardamome', name: 'Cardamome', title: 'Graines chercheuses', kanji: '追', rarity: 2, max: 4, icon: 'seeds', cols: GREEN,
    desc: (l) => `Tire une graine à tête chercheuse toutes les ${(2.4 - 0.4 * l).toFixed(1).replace('.', ',')} s.`,
  },
  {
    id: 'muscade', name: 'Noix de Muscade', title: 'Détonation', kanji: '爆', rarity: 2, max: 3, icon: 'seeds', cols: BROWN,
    desc: (l) => `Les ennemis vaincus explosent : ${50 * l} % de vos dégâts en zone.`,
  },
  {
    id: 'vanille', name: 'Vanille Noire', title: 'Voile', kanji: '幻', rarity: 2, max: 3, icon: 'stick', cols: VIOLET,
    desc: (l) => `Un voile absorbe un coup toutes les ${16 - 3 * l} s.`,
    apply: (g) => {
      g.player.shieldUp = true;
      g.player.shieldT = 0;
    },
  },
  {
    id: 'sansho', name: 'Sanshō', title: 'Foudre', kanji: '電', rarity: 2, max: 3, icon: 'seeds', cols: ['#3a7a1c', '#a8f560', '#f0ffb0'],
    desc: (l) => `La foudre frappe un ennemi proche toutes les ${(3.4 - 0.6 * l).toFixed(1).replace('.', ',')} s : 160 % de vos dégâts.`,
  },
  {
    id: 'shichimi', name: 'Shichimi', title: 'Sept saveurs', kanji: '七', rarity: 2, max: 3, icon: 'flower', cols: RED,
    desc: () => '+7 % de dégâts, de cadence, de vitesse et de critique, +7 PV max.',
    apply: (g) => {
      const p = g.player;
      p.dmgMult += 0.07;
      p.atkSpeed += 0.07;
      p.speedMult += 0.07;
      p.crit += 0.07;
      p.maxHp += 7;
      g.heal(7);
    },
  },
  // ── Légendaires ──
  {
    id: 'habanero', name: 'Habanero', title: 'Rage', kanji: '怒', rarity: 3, max: 2, icon: 'pepper', cols: ORANGE,
    desc: (l) => `Moins vous avez de PV, plus vous frappez fort : jusqu'à +${80 * l} % de dégâts.`,
  },
  {
    id: 'faucheuse', name: 'Piment Faucheur', title: 'Exécution', kanji: '死', rarity: 3, max: 2, icon: 'pepper', cols: BLOOD,
    desc: (l) => `Vos coups achèvent instantanément les ennemis sous ${12 * l} % de PV (hors gardiens).`,
  },
  {
    id: 'cayenne', name: 'Poivre de Cayenne', title: 'Éveil', kanji: '覚', rarity: 3, max: 3, icon: 'pepper', cols: ['#a51d3d', '#ff2848', '#ffc857'],
    desc: () => "L'épice qui porte votre nom : +25 % de dégâts, +10 % de cadence, +8 % de vitesse, +25 PV max.",
    apply: (g) => {
      const p = g.player;
      p.dmgMult += 0.25;
      p.atkSpeed += 0.1;
      p.speedMult += 0.08;
      p.maxHp += 25;
      g.heal(25);
    },
  },
];

// ── L'Ultime ──
UPGRADES.push(
  {
    id: 'espelette', name: "Piment d'Espelette", title: 'Ferveur', kanji: '熱', rarity: 1, max: 3, icon: 'pepper', cols: RED,
    desc: () => "L'Ultime se charge 25 % plus vite.",
  },
  {
    id: 'rasel', name: 'Ras el-hanout', title: 'Brasier prolongé', kanji: '永', rarity: 2, max: 2, icon: 'seeds', cols: ORANGE,
    desc: () => "L'Ultime dure 0,8 seconde de plus.",
  },
  {
    id: 'baierose', name: 'Baie Rose', title: 'Renaissance', kanji: '甦', rarity: 2, max: 2, icon: 'seeds', cols: ['#a8325a', '#ff6a9a', '#ffc8dc'],
    desc: () => "Déclencher l'Ultime soigne 12 % des PV max.",
  },
);

// ── Arsenal : une carte par arme ──
const WEAPON_COLS: Record<string, Tri> = { katana: RED, naginata: ICE, kanabo: GOLD, akimbo: VIOLET, tromblon: ORANGE, kunai: WHITE };
export const WEAPONS: UpgradeDef[] = [
  ...Object.values(MELEE).map((m): UpgradeDef => ({
    id: 'arme:' + m.id, name: m.name, title: 'Arme · Lame', kanji: m.kanji, rarity: 2, max: 99, icon: m.id as IconName, cols: WEAPON_COLS[m.id],
    desc: () => `Remplace votre lame. ${m.blurb}`, weapon: { slot: 'melee', id: m.id },
  })),
  ...Object.values(RANGED).map((r): UpgradeDef => ({
    id: 'arme:' + r.id, name: r.name, title: 'Arme · Tir', kanji: r.kanji, rarity: 2, max: 99, icon: r.id === 'akimbo' ? 'guns' : (r.id as IconName), cols: WEAPON_COLS[r.id],
    desc: () => `Remplace votre arme de tir. ${r.blurb}`, weapon: { slot: 'ranged', id: r.id },
  })),
];

/** Armes qu'on peut proposer : toutes, sauf celles déjà en main. */
function arsenal(g: Game): UpgradeDef[] {
  const p = g.player;
  return WEAPONS.filter((u) => u.weapon!.id !== p.melee.id && u.weapon!.id !== p.ranged.id);
}

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries([...UPGRADES, ...WEAPONS].map((u) => [u.id, u]));

/** Tire `n` cartes distinctes ; la rareté monte avec les vagues. À partir de la troisième vague,
 * une carte « Arme » s'y glisse parfois ; après un gardien, il y en a toujours une. */
export function rollChoices(g: Game, n: number, minRarity = 0, weapon = false): UpgradeDef[] {
  const out = rollSpices(g, n, minRarity);
  const arms = arsenal(g);
  if (arms.length && (weapon || (g.director.wave >= 3 && g.rng.chance(0.22)))) {
    const card = g.rng.pick(arms);
    if (out.length < n) out.push(card);
    else out[n - 1] = card;
  }
  return out;
}

function rollSpices(g: Game, n: number, minRarity: number): UpgradeDef[] {
  const lvl = (u: UpgradeDef) => g.player.powers[u.id] ?? 0;
  const avail = UPGRADES.filter((u) => lvl(u) < u.max);
  const w = g.director.wave;
  const weights = [Math.max(30, 62 - w * 1.6), 26 + w * 0.5, 9 + w * 0.7, 2.5 + w * 0.35];
  const total = weights.reduce((a, b) => a + b, 0);
  const out: UpgradeDef[] = [];
  for (let i = 0; i < n; i++) {
    let t = g.rng.next() * total;
    let r = 0;
    while (r < 3 && t > weights[r]) t -= weights[r++];
    if (i === 0 && r < minRarity) r = minRarity;
    let pool = avail.filter((u) => u.rarity === r && !out.includes(u));
    for (let d = 1; pool.length === 0 && d < 4; d++) {
      pool = avail.filter((u) => (u.rarity === r - d || u.rarity === r + d) && !out.includes(u));
    }
    if (!pool.length) break;
    out.push(g.rng.pick(pool));
  }
  return out;
}
