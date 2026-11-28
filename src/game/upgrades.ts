// Les améliorations sont des épices : chaque carte porte une épice, un sceau (kanji)
// et soit une statistique, soit un pouvoir. Les pouvoirs sont lus par le combat (game.ts).

import { T } from '../core/i18n';
import type { IconName } from './art';
import { MELEE, RANGED } from './arsenal';
import type { Game } from './game';
import { isUnlocked } from './meta';

type Tri = [string, string, string];

export interface UpgradeDef {
  id: string;
  /** Nom de l'épice. */
  name: string;
  /** Nom du pouvoir. */
  title: string;
  kanji: string;
  /** 0 commune, 1 rare, 2 épique, 3 légendaire, 4 maudite (un défaut avec), 5 accord. */
  rarity: 0 | 1 | 2 | 3 | 4 | 5;
  max: number;
  icon: IconName;
  cols: Tri; // sombre, médian, clair
  /** Description au niveau `lvl` (le niveau obtenu en prenant la carte). */
  desc: (lvl: number) => string;
  /** Effet immédiat à l'obtention. */
  apply?: (g: Game, lvl: number) => void;
  /** Carte « Arme » : l'arme qu'elle met en main (elle ne compte pas parmi les épices). */
  weapon?: { slot: 'melee' | 'ranged'; id: string };
  /** Accord : les deux épices à réunir pour qu'il paraisse. */
  needs?: [string, string];
  /** Épice à faire pousser au Jardin (graines) avant qu'elle n'entre dans le tirage. */
  cost?: number;
}

export const RARITIES = [
  { name: T('Commune', 'Common'), key: 'common' },
  { name: 'Rare', key: 'rare' },
  { name: T('Épique', 'Epic'), key: 'epic' },
  { name: T('Légendaire', 'Legendary'), key: 'legend' },
  { name: T('Maudite', 'Cursed'), key: 'cursed' },
  { name: T('Accord', 'Pairing'), key: 'accord' },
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
    id: 'piment', name: T('Piment Rouge', 'Red Chili'), title: T('Force', 'Might'), kanji: '力', rarity: 0, max: 99, icon: 'pepper', cols: RED,
    desc: () => T('+20 % de dégâts.', '+20% damage.'),
    apply: (g) => (g.player.dmgMult += 0.2),
  },
  {
    id: 'gingembre', name: T('Gingembre', 'Ginger'), title: T('Célérité', 'Swiftness'), kanji: '速', rarity: 0, max: 5, icon: 'root', cols: GOLD,
    desc: () => T('+10 % de vitesse de déplacement.', '+10% movement speed.'),
    apply: (g) => (g.player.speedMult += 0.1),
  },
  {
    id: 'cannelle', name: T('Cannelle', 'Cinnamon'), title: T('Vitalité', 'Vitality'), kanji: '命', rarity: 0, max: 99, icon: 'stick', cols: BROWN,
    desc: () => T('+25 PV max et soigne 25 PV.', '+25 max HP and heals 25 HP.'),
    apply: (g) => {
      g.player.maxHp += 25;
      g.heal(25);
    },
  },
  {
    id: 'citronnelle', name: T('Citronnelle', 'Lemongrass'), title: T('Cadence', 'Tempo'), kanji: '迅', rarity: 0, max: 6, icon: 'leaf', cols: ['#6a8a1c', '#b8d83a', '#f0ffa0'],
    desc: () => T("+14 % de vitesse d'attaque.", '+14% attack speed.'),
    apply: (g) => (g.player.atkSpeed += 0.14),
  },
  {
    id: 'poivre', name: T('Poivre Noir', 'Black Pepper'), title: T('Précision', 'Precision'), kanji: '鋭', rarity: 0, max: 6, icon: 'seeds', cols: DARK,
    desc: () => T('+8 % de chances de coup critique.', '+8% critical hit chance.'),
    apply: (g) => (g.player.crit += 0.08),
  },
  {
    id: 'anis', name: T('Anis Vert', 'Green Anise'), title: T('Allonge', 'Reach'), kanji: '伸', rarity: 0, max: 4, icon: 'flower', cols: GREEN,
    desc: () => T("+15 % de portée d'attaque.", '+15% attack range.'),
    apply: (g) => (g.player.rangeMult += 0.15),
  },
  {
    id: 'sel', name: 'Fleur de Sel', title: T('Carapace', 'Bulwark'), kanji: '盾', rarity: 0, max: 5, icon: 'crystal', cols: WHITE,
    desc: () => T('−10 % de dégâts subis.', '−10% damage taken.'),
    apply: (g) => (g.player.armor = 1 - (1 - g.player.armor) * 0.9),
  },
  {
    id: 'miel', name: T('Miel Sauvage', 'Wild Honey'), title: T('Baume', 'Balm'), kanji: '癒', rarity: 0, max: 4, icon: 'drop', cols: GOLD,
    desc: () => T('Soigne 40 % des PV max. +0,4 PV/s de régénération.', 'Heals 40% of max HP. +0.4 HP/s regeneration.'),
    apply: (g) => {
      g.heal(g.player.maxHp * 0.4);
      g.player.regen += 0.4;
    },
  },
  {
    id: 'shiso', name: 'Shiso', title: T('Récolte', 'Gathering'), kanji: '集', rarity: 0, max: 3, icon: 'leaf', cols: VIOLET,
    desc: () => T('Les cœurs vous rejoignent de plus loin et soignent 4 PV de plus.', 'Hearts fly to you from farther away and heal 4 more HP.'),
  },
  // ── Rares ──
  {
    id: 'safran', name: T('Safran', 'Saffron'), title: T('Coup fatal', 'Deadly Strike'), kanji: '極', rarity: 1, max: 4, icon: 'flower', cols: ORANGE,
    desc: () => T('+40 % de dégâts critiques, +4 % de chances de critique.', '+40% critical damage, +4% critical chance.'),
    apply: (g) => {
      g.player.critMult += 0.4;
      g.player.crit += 0.04;
    },
  },
  {
    id: 'menthe', name: T('Menthe Poivrée', 'Peppermint'), title: T('Second souffle', 'Second Wind'), kanji: '風', rarity: 1, max: 2, icon: 'leaf', cols: GREEN,
    desc: () => T('+1 charge de ruée.', '+1 dash charge.'),
    apply: (g) => {
      g.player.dashMax += 1;
      g.player.dashCharges += 1;
    },
  },
  {
    id: 'moutarde', name: T('Graine de Moutarde', 'Mustard Seed'), title: T('Chargeurs', 'Extended Mags'), kanji: '弾', rarity: 1, max: 3, icon: 'guns', cols: GOLD,
    desc: () => T('Un tiers de munitions en plus (4 balles aux akimbo) et rechargement 15 % plus rapide.', 'A third more ammo (+4 rounds for the Akimbo) and 15% faster reloads.'),
    apply: (g) => {
      g.player.reloadMult *= 0.85;
      g.equip();
    },
  },
  {
    id: 'oiseau', name: T('Piment Oiseau', "Bird's Eye Chili"), title: T('Balles ardentes', 'Blazing Rounds'), kanji: '焔', rarity: 1, max: 3, icon: 'pepper', cols: ORANGE,
    desc: (l) => T(`Les balles des akimbo enflamment leur cible (${18 * l} % de vos dégâts par seconde).`, `Akimbo rounds set their target ablaze (${18 * l}% of your damage per second).`),
  },
  {
    id: 'timut', name: T('Baie de Timut', 'Timut Pepper'), title: 'Ricochet', kanji: '跳', rarity: 2, max: 2, icon: 'guns', cols: VIOLET,
    desc: (l) => T(`Chaque balle rebondit vers ${l > 1 ? 'deux autres ennemis' : 'un autre ennemi'}.`, `Each bullet bounces to ${l > 1 ? 'two more enemies' : 'another enemy'}.`),
  },
  {
    id: 'sumac', name: 'Sumac', title: T('Moisson', 'Harvest'), kanji: '吸', rarity: 1, max: 3, icon: 'seeds', cols: BLOOD,
    desc: (l) => T(`Chaque ennemi vaincu vous rend ${l} PV.`, `Each enemy you defeat restores ${l} HP.`),
  },
  {
    id: 'fantome', name: T('Piment Fantôme', 'Ghost Pepper'), title: T('Brûlure', 'Scorch'), kanji: '火', rarity: 1, max: 4, icon: 'pepper', cols: ORANGE,
    desc: (l) => T(`Vos coups enflamment : ${25 * l} % de vos dégâts par seconde pendant 3 s.`, `Your hits ignite: ${25 * l}% of your damage per second for 3s.`),
  },
  {
    id: 'givre', name: T('Menthe Glaciale', 'Frost Mint'), title: T('Engelure', 'Frostbite'), kanji: '氷', rarity: 1, max: 3, icon: 'leaf', cols: ICE,
    desc: (l) => T(`Vos coups ralentissent de ${20 + 10 * l} % pendant 2 s. Les ennemis engourdis subissent +${10 * l} % de dégâts.`, `Your hits slow by ${20 + 10 * l}% for 2s. Chilled enemies take +${10 * l}% damage.`),
  },
  {
    id: 'girofle', name: T('Clou de Girofle', 'Clove'), title: T('Épines', 'Thorns'), kanji: '棘', rarity: 1, max: 3, icon: 'stick', cols: DARK,
    desc: (l) => T(`Quand vous êtes touché, 8 clous jaillissent (${60 * l} % de vos dégâts chacun).`, `When you're hit, 8 clove spikes burst out (${60 * l}% of your damage each).`),
  },
  {
    id: 'sesame', name: T('Sésame Noir', 'Black Sesame'), title: T('Écho', 'Echo'), kanji: '双', rarity: 1, max: 3, icon: 'seeds', cols: WHITE,
    desc: (l) => T(`${20 * l} % de chances que chaque coup frappe une seconde fois.`, `${20 * l}% chance for each hit to strike twice.`),
  },
  {
    id: 'yuzu', name: 'Yuzu', title: T('Estocade', 'Lunge'), kanji: '突', rarity: 1, max: 3, icon: 'drop', cols: ['#b08a1c', '#ffd23f', '#fff6b0'],
    desc: (l) => T(`Frapper pendant la ruée porte une estocade ${50 * l} % plus forte.`, `Attacking mid-dash makes your lunge ${50 * l}% stronger.`),
  },
  // ── Épiques : pouvoirs ──
  {
    id: 'sichuan', name: T('Poivre de Sichuan', 'Sichuan Pepper'), title: T("Chaîne d'éclairs", 'Chain Lightning'), kanji: '雷', rarity: 2, max: 4, icon: 'seeds', cols: ['#b08a1c', '#ffe14a', '#ffffd0'],
    desc: (l) => T(`Vos coups libèrent un arc électrique qui rebondit sur ${1 + l} ennemis.`, `Your hits unleash an electric arc that leaps across ${1 + l} enemies.`),
  },
  {
    id: 'badiane', name: T('Badiane', 'Star Anise'), title: T('Étoiles gardiennes', 'Guardian Stars'), kanji: '星', rarity: 2, max: 4, icon: 'star', cols: GOLD,
    desc: (l) => (l === 1 ? T('Une étoile tranchante orbite autour de vous.', 'A razor star orbits around you.') : T(`${l} étoiles tranchantes orbitent autour de vous.`, `${l} razor stars orbit around you.`)),
  },
  {
    id: 'wasabi', name: 'Wasabi', title: T('Onde verte', 'Green Wave'), kanji: '波', rarity: 2, max: 3, icon: 'root', cols: GREEN,
    desc: (l) => T(`Votre ruée s'achève par une onde de choc : ${120 * l} % de vos dégâts.`, `Your dash ends in a shockwave: ${120 * l}% of your damage.`),
  },
  {
    id: 'paprika', name: T('Paprika Fumé', 'Smoked Paprika'), title: T('Sillage ardent', 'Blazing Trail'), kanji: '炎', rarity: 2, max: 3, icon: 'pepper', cols: ['#7a1c12', '#d0401c', '#ff9a4a'],
    desc: (l) => T(`Votre ruée laisse un sillage de flammes : ${40 * l} % de vos dégâts par brûlure.`, `Your dash leaves a trail of flames: ${40 * l}% of your damage per burn.`),
  },
  {
    id: 'curcuma', name: T('Curcuma', 'Turmeric'), title: T('Éclat doré', 'Golden Burst'), kanji: '光', rarity: 2, max: 3, icon: 'root', cols: ORANGE,
    desc: (l) => T(`Le 3ᵉ coup de votre enchaînement libère une nova : ${150 * l} % de vos dégâts.`, `The 3rd hit of your combo unleashes a nova: ${150 * l}% of your damage.`),
  },
  {
    id: 'cardamome', name: T('Cardamome', 'Cardamom'), title: T('Graines chercheuses', 'Seeker Seeds'), kanji: '追', rarity: 2, max: 4, icon: 'seeds', cols: GREEN,
    desc: (l) => T(`Tire une graine à tête chercheuse toutes les ${(2.4 - 0.4 * l).toFixed(1).replace('.', ',')} s.`, `Fires a homing seed every ${(2.4 - 0.4 * l).toFixed(1)}s.`),
  },
  {
    id: 'muscade', name: T('Noix de Muscade', 'Nutmeg'), title: T('Détonation', 'Detonation'), kanji: '爆', rarity: 2, max: 3, icon: 'seeds', cols: BROWN,
    desc: (l) => T(`Les ennemis vaincus explosent : ${50 * l} % de vos dégâts en zone.`, `Defeated enemies explode: ${50 * l}% of your damage in an area.`),
  },
  {
    id: 'vanille', name: T('Vanille Noire', 'Black Vanilla'), title: T('Voile', 'Veil'), kanji: '幻', rarity: 2, max: 3, icon: 'stick', cols: VIOLET,
    desc: (l) => T(`Un voile absorbe un coup toutes les ${16 - 3 * l} s.`, `A veil absorbs one hit every ${16 - 3 * l}s.`),
    apply: (g) => {
      g.player.shieldUp = true;
      g.player.shieldT = 0;
    },
  },
  {
    id: 'sansho', name: 'Sanshō', title: T('Foudre', 'Thunderbolt'), kanji: '電', rarity: 2, max: 3, icon: 'seeds', cols: ['#3a7a1c', '#a8f560', '#f0ffb0'],
    desc: (l) => T(`La foudre frappe un ennemi proche toutes les ${(3.4 - 0.6 * l).toFixed(1).replace('.', ',')} s : 160 % de vos dégâts.`, `Lightning strikes a nearby enemy every ${(3.4 - 0.6 * l).toFixed(1)}s: 160% of your damage.`),
  },
  {
    id: 'shichimi', name: 'Shichimi', title: T('Sept saveurs', 'Seven Flavors'), kanji: '七', rarity: 2, max: 3, icon: 'flower', cols: RED,
    desc: () => T('+7 % de dégâts, de cadence, de vitesse et de critique, +7 PV max.', '+7% damage, attack speed, movement speed and crit chance, +7 max HP.'),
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
    desc: (l) => T(`Moins vous avez de PV, plus vous frappez fort : jusqu'à +${80 * l} % de dégâts.`, `The lower your HP, the harder you hit: up to +${80 * l}% damage.`),
  },
  {
    id: 'faucheuse', name: T('Piment Faucheur', 'Reaper Chili'), title: T('Exécution', 'Execution'), kanji: '死', rarity: 3, max: 2, icon: 'pepper', cols: BLOOD,
    desc: (l) => T(`Vos coups achèvent instantanément les ennemis sous ${12 * l} % de PV (hors gardiens).`, `Your hits instantly finish off enemies below ${12 * l}% HP (guardians excepted).`),
  },
  {
    id: 'cayenne', name: T('Poivre de Cayenne', 'Cayenne Pepper'), title: T('Éveil', 'Awakening'), kanji: '覚', rarity: 3, max: 3, icon: 'pepper', cols: ['#a51d3d', '#ff2848', '#ffc857'],
    desc: () => T("L'épice qui porte votre nom : +25 % de dégâts, +10 % de cadence, +8 % de vitesse, +25 PV max.", 'The spice that bears your name: +25% damage, +10% attack speed, +8% movement speed, +25 max HP.'),
    apply: (g) => {
      const p = g.player;
      p.dmgMult += 0.25;
      p.atkSpeed += 0.1;
      p.speedMult += 0.08;
      p.maxHp += 25;
      g.heal(25);
    },
  },
  // ── Le kit de Cayenne : coup chargé, tir secondaire, rechargement (à faire pousser au Jardin) ──
  {
    id: 'galanga', name: T('Galanga', 'Galangal'), title: T('Lame vive', 'Quick Draw'), kanji: '抜', rarity: 1, max: 2, icon: 'root', cols: GOLD, cost: 30,
    desc: () => T('Le coup chargé se charge 30 % plus vite.', 'Charged attacks charge 30% faster.'),
  },
  {
    id: 'fenugrec', name: T('Fenugrec', 'Fenugreek'), title: T('Onde de braise', 'Ember Wave'), kanji: '燼', rarity: 1, max: 2, icon: 'seeds', cols: ORANGE, cost: 30,
    desc: () => T('Coups chargés : +40 % de dégâts, et une onde de braises autour de Cayenne.', 'Charged attacks: +40% damage, plus a wave of embers around Cayenne.'),
  },
  {
    id: 'poivrelong', name: T('Poivre Long', 'Long Pepper'), title: T('Rafale', 'Barrage'), kanji: '連', rarity: 1, max: 2, icon: 'stick', cols: DARK, cost: 30,
    desc: () => T('Tir secondaire : recharge 25 % plus courte.', 'Alt-fire: 25% shorter cooldown.'),
  },
  {
    id: 'nigelle', name: T('Nigelle', 'Nigella'), title: T('Main sûre', 'Steady Hand'), kanji: '確', rarity: 1, max: 2, icon: 'seeds', cols: VIOLET, cost: 30,
    desc: () => T('Rechargement parfait : zone dorée 50 % plus large, Surcharge +2 s.', 'Perfect reload: golden zone 50% wider, Surge +2s.'),
  },
  {
    id: 'tamarin', name: T('Tamarin', 'Tamarind'), title: T('Écho de feu', 'Fire Echo'), kanji: '響', rarity: 2, max: 1, icon: 'drop', cols: BROWN, cost: 50,
    desc: () => T('Le tir secondaire part deux fois (le second à 60 %).', 'Alt-fire goes off twice (the second at 60%).'),
  },
  // ── Épices maudites : un grand pouvoir, payé d'un défaut ──
  {
    id: 'diable', name: T('Piment du Diable', "Devil's Pepper"), title: T('Pacte', 'Pact'), kanji: '鬼', rarity: 4, max: 1, icon: 'pepper', cols: BLOOD,
    desc: () => T('+40 % de dégâts. Mais les soins reçus sont divisés par deux.', '+40% damage. But all healing you receive is halved.'),
    apply: (g) => {
      g.player.dmgMult *= 1.4;
      g.player.healMult *= 0.5;
    },
  },
  {
    id: 'ombre', name: T('Poivre des Ombres', 'Shadow Pepper'), title: T('Fil du rasoir', "Razor's Edge"), kanji: '影', rarity: 4, max: 1, icon: 'seeds', cols: BLOOD,
    desc: () => T('+25 % de chances de critique. Mais −30 PV max.', '+25% critical chance. But −30 max HP.'),
    apply: (g) => {
      const p = g.player;
      p.crit += 0.25;
      p.maxHp = Math.max(30, p.maxHp - 30);
      p.hp = Math.min(p.hp, p.maxHp);
    },
  },
  {
    id: 'cumin', name: T('Cumin Brûlé', 'Burnt Cumin'), title: T('Brasier intérieur', 'Inner Blaze'), kanji: '焚', rarity: 4, max: 1, icon: 'seeds', cols: BLOOD,
    desc: () => T("L'Ultime se charge 60 % plus vite. Mais la ruée se recharge 40 % plus lentement.", 'Your Ultimate charges 60% faster. But dashes recharge 40% slower.'),
    apply: (g) => {
      g.player.ultMult *= 1.6;
      g.player.dashCdMult *= 1.4;
    },
  },
  {
    id: 'amere', name: T('Racine Amère', 'Bitter Root'), title: T('Frénésie', 'Frenzy'), kanji: '狂', rarity: 4, max: 1, icon: 'root', cols: BLOOD,
    desc: () => T('+30 % de cadence, à la lame comme au tir. Mais les projectiles ennemis vont 15 % plus vite.', '+30% attack and fire rate. But enemy projectiles fly 15% faster.'),
    apply: (g) => {
      g.player.atkSpeed += 0.3;
      g.player.fireMult *= 0.77;
      g.enemyShotSpeed *= 1.15;
    },
  },
  {
    id: 'cendre', name: T('Fleur de Cendre', 'Ash Blossom'), title: T('Festin', 'Feast'), kanji: '餐', rarity: 4, max: 1, icon: 'flower', cols: BLOOD,
    desc: () => T('Chaque ennemi vaincu rend 2 PV. Mais −25 PV max.', 'Every enemy slain heals 2 HP. But −25 max HP.'),
    apply: (g) => {
      const p = g.player;
      p.killHeal += 2;
      p.maxHp = Math.max(30, p.maxHp - 25);
      p.hp = Math.min(p.hp, p.maxHp);
    },
  },
  {
    id: 'vorace', name: T('Graine Vorace', 'Hungry Seed'), title: T('Avidité', 'Greed'), kanji: '貪', rarity: 4, max: 1, icon: 'seeds', cols: BLOOD,
    desc: () => T('Graines rapportées de la partie ×1,5. Mais les ennemis ont 20 % de PV en plus.', 'Seeds earned this run ×1.5. But enemies have 20% more HP.'),
    apply: (g) => {
      g.seedMult *= 1.5;
      g.enemyHpMult *= 1.2;
    },
  },
  // ── Accords : deux épices réunies s'éveillent l'une l'autre ──
  {
    id: 'orage', name: T('Orage Vert', 'Green Storm'), title: T('Sichuan + Wasabi', 'Sichuan + Wasabi'), kanji: '嵐', rarity: 5, max: 1, icon: 'root', cols: GREEN, needs: ['sichuan', 'wasabi'], cost: 40,
    desc: () => T("L'onde verte de fin de ruée foudroie aussi jusqu'à cinq ennemis.", 'The green wave at the end of a dash also strikes up to five enemies with lightning.'),
  },
  {
    id: 'thermique', name: T('Choc Thermique', 'Thermal Shock'), title: T('Fantôme + Glaciale', 'Ghost + Frost'), kanji: '裂', rarity: 5, max: 1, icon: 'pepper', cols: ICE, needs: ['fantome', 'givre'], cost: 40,
    desc: () => T('Frapper un ennemi brûlé et gelé à la fois le fait éclater : +80 % de dégâts et une petite explosion.', 'Striking an enemy that is both burning and chilled shatters it: +80% damage and a small blast.'),
  },
  {
    id: 'constellation', name: T('Constellation', 'Constellation'), title: T('Badiane + Cardamome', 'Star Anise + Cardamom'), kanji: '座', rarity: 5, max: 1, icon: 'star', cols: GOLD, needs: ['badiane', 'cardamome'], cost: 40,
    desc: () => T('Les graines chercheuses partent deux fois plus souvent, par deux.', 'Seeking seeds fly twice as often, two at a time.'),
  },
  {
    id: 'filparfait', name: T('Fil Parfait', 'Perfect Edge'), title: T('Safran + Poivre Noir', 'Saffron + Black Pepper'), kanji: '鋒', rarity: 5, max: 1, icon: 'flower', cols: RED, needs: ['safran', 'poivre'], cost: 40,
    desc: () => T('Chaque coup critique recharge la ruée de 0,2 s et le tir secondaire de 0,4 s.', 'Every critical hit takes 0.2s off your dash and 0.4s off your alt-fire.'),
  },
  {
    id: 'artifice', name: T("Feu d'Artifice", 'Fireworks'), title: T('Curcuma + Muscade', 'Turmeric + Nutmeg'), kanji: '華', rarity: 5, max: 1, icon: 'seeds', cols: ORANGE, needs: ['curcuma', 'muscade'], cost: 40,
    desc: () => T("L'éclat doré du troisième coup fait exploser chaque ennemi qu'il touche.", 'The golden burst of your third strike makes every enemy it hits explode.'),
  },
];

// ── L'Ultime ──
UPGRADES.push(
  {
    id: 'espelette', name: T("Piment d'Espelette", 'Espelette Pepper'), title: T('Ferveur', 'Fervor'), kanji: '熱', rarity: 1, max: 3, icon: 'pepper', cols: RED,
    desc: () => T("L'Ultime se charge 25 % plus vite.", 'Your Ultimate charges 25% faster.'),
  },
  {
    id: 'rasel', name: 'Ras el-hanout', title: T('Brasier prolongé', 'Lingering Blaze'), kanji: '永', rarity: 2, max: 2, icon: 'seeds', cols: ORANGE,
    desc: () => T("L'Ultime dure 0,8 seconde de plus.", 'Your Ultimate lasts 0.8 seconds longer.'),
  },
  {
    id: 'baierose', name: T('Baie Rose', 'Pink Peppercorn'), title: T('Renaissance', 'Rebirth'), kanji: '甦', rarity: 2, max: 2, icon: 'seeds', cols: ['#a8325a', '#ff6a9a', '#ffc8dc'],
    desc: () => T("Déclencher l'Ultime soigne 12 % des PV max.", 'Unleashing your Ultimate heals 12% of max HP.'),
  },
);

// ── Arsenal : une carte par arme ──
const WEAPON_COLS: Record<string, Tri> = { katana: RED, naginata: ICE, kanabo: GOLD, akimbo: VIOLET, tromblon: ORANGE, kunai: WHITE };
export const WEAPONS: UpgradeDef[] = [
  ...Object.values(MELEE).map((m): UpgradeDef => ({
    id: 'arme:' + m.id, name: m.name, title: T('Arme · Lame', 'Weapon · Blade'), kanji: m.kanji, rarity: 2, max: 99, icon: m.id as IconName, cols: WEAPON_COLS[m.id],
    desc: () => T(`Remplace votre lame. ${m.blurb}`, `Replaces your blade. ${m.blurb}`), weapon: { slot: 'melee', id: m.id },
  })),
  ...Object.values(RANGED).map((r): UpgradeDef => ({
    id: 'arme:' + r.id, name: r.name, title: T('Arme · Tir', 'Weapon · Ranged'), kanji: r.kanji, rarity: 2, max: 99, icon: r.id === 'akimbo' ? 'guns' : (r.id as IconName), cols: WEAPON_COLS[r.id],
    desc: () => T(`Remplace votre arme de tir. ${r.blurb}`, `Replaces your ranged weapon. ${r.blurb}`), weapon: { slot: 'ranged', id: r.id },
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
  let last = false;
  if (arms.length && (weapon || (g.director.wave >= 3 && g.rng.chance(0.22)))) {
    const card = g.rng.pick(arms);
    if (out.length < n) out.push(card);
    else out[n - 1] = card;
    last = true;
  }
  // Un accord paraît (en premier) dès que ses deux épices sont réunies, souvent mais pas toujours.
  const have = (id: string) => (g.player.powers[id] ?? 0) > 0;
  const accords = UPGRADES.filter((u) => u.rarity === 5 && open(u) && !have(u.id) && u.needs!.every(have));
  if (accords.length && (weapon || g.rng.chance(0.45))) out[0] = g.rng.pick(accords);
  // Une épice maudite se glisse parfois, à partir de la troisième vague.
  const cursed = UPGRADES.filter((u) => u.rarity === 4 && !have(u.id));
  if (cursed.length && g.director.wave >= 3 && g.rng.chance(0.2)) {
    const card = g.rng.pick(cursed);
    const at = last ? Math.max(1, n - 2) : n - 1;
    if (out.length > at) out[at] = card;
    else out.push(card);
  }
  return out;
}

/** Une épice est dans le tirage si elle ne demande rien, ou si elle a poussé au Jardin. */
function open(u: UpgradeDef): boolean {
  return !u.cost || isUnlocked(u.id);
}

function rollSpices(g: Game, n: number, minRarity: number): UpgradeDef[] {
  const lvl = (u: UpgradeDef) => g.player.powers[u.id] ?? 0;
  const avail = UPGRADES.filter((u) => u.rarity <= 3 && open(u) && lvl(u) < u.max);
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
