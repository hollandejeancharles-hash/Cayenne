// L'histoire de Cayenne : prologue en tableaux animés, générique de début, dialogues avec les
// gardiens, mémoire de chaque terre, et l'interlude qui explique pourquoi le monde recommence.
// Les tableaux sont joués par le moteur du jeu lui-même (mêmes biomes, mêmes créatures).

import { TAU } from '../core/rng';
import type { Enemy } from './enemies';
import type { Game } from './game';
import type { Mood } from './portrait';

/** Nom affiché au générique sous « Un jeu de » ; laissé vide, le carton n'apparaît pas. */
export const AUTHOR = 'Mothzr';
export const STUDIO = 'Black Cloud Studio';

/** Une réplique : `who` vaut « cayenne » ou l'identifiant d'un gardien. */
export interface Line {
  who: string;
  text: string;
  /** Expression de Cayenne pendant la réplique (la sienne ou celle qu'il écoute). */
  mood?: Mood;
}

export interface Cine {
  scenes: Scene[];
  i: number;
  t: number;
  /** Point suivi par la caméra ; `null` : elle suit Cayenne. */
  focus: { x: number; y: number } | null;
  /** Décalage horizontal du cadre par rapport à Cayenne. */
  ox: number;
  /** Mémoire libre d'un tableau (étapes, compteurs). */
  n: number;
  m: number;
  /** Réplique en cours quand le tableau est un dialogue. */
  line: number;
  lineT: number;
  /** Arrêt sur image en cours : secondes restantes. */
  hold: number;
  /** Un fondu est en cours : les entrées attendent. */
  busy: boolean;
  /** Le joueur a demandé à passer. */
  skip: boolean;
  then: () => void;
}

export interface Scene {
  /** Acte dont on emprunte le biome. */
  act: number;
  kicker?: string;
  text?: string[];
  /** Dialogue à portraits joué à la place de la narration. */
  talk?: Line[];
  /** Répliques dites dans la boîte de texte, sans portrait : `speaker` donne le nom affiché. */
  says?: string[];
  speaker?: string;
  /** Carton de générique : rôle, puis noms. */
  credit?: [string, string];
  logo?: boolean;
  dur: number;
  /** Comment on arrive sur ce tableau : fondu au noir (par défaut), coupe franche, mosaïque,
   * iris qui se referme puis se rouvre, ou éclair blanc. */
  enter?: 'fade' | 'cut' | 'mosaic' | 'iris' | 'flash';
  /** Piste jouée pendant le tableau ; `calm` l'étouffe sous la narration. */
  music?: string;
  calm?: boolean;
  /** Mouvement de caméra : zoom au début et à la fin du tableau. */
  zoom?: [number, number];
  /** Couleur drainée par la Fadeur : 0 intacte, 1 grise (début, fin). */
  gray?: [number, number];
  /** Lignes de vitesse (courses du générique). */
  speed?: boolean;
  setup: (g: Game, c: Cine) => void;
  update?: (g: Game, c: Cine, dt: number) => void;
}

/** Ce que chaque terre a perdu. */
export const LORE: Record<string, string> = {
  forest: 'Ici dormait le poivre vert. Les lucioles s’en souviennent encore.',
  swamp: 'Les kappa gardaient le wasabi. La Fadeur a noyé leur mémoire.',
  ruins: 'Un temple au safran, tombé avec ses moines. Les feuilles y brûlent sans feu.',
  sakura: 'Le jardin du gingembre rose. Tout y est beau, plus rien n’y a de goût.',
  ash: 'Le berceau des piments. C’est ici que Cayenne est né.',
  caves: 'Le sel dort sous la pierre. Il ne se réveille plus.',
  snow: 'Là-haut, la menthe gelait la langue des voyageurs.',
  void: 'Le ventre de la Fadeur. Ce qu’elle a mangé y tourne encore.',
};

const C = (text: string, mood: Mood = 'calm'): Line => ({ who: 'cayenne', text, mood });

/** Échanges avec un gardien : à la rencontre, puis une fois délivré.
 * La première entrée sert à la première fois ; les suivantes alternent, car ils se souviennent. */
function guardian(id: string, meet: (string | Line)[][], freed: (string | Line)[][]): { meet: Line[][]; freed: Line[][] } {
  const cast = (rows: (string | Line)[][]): Line[][] => rows.map((r) => r.map((l) => (typeof l === 'string' ? { who: id, text: l } : l)));
  return { meet: cast(meet), freed: cast(freed) };
}

export const TALKS: Record<string, { meet: Line[][]; freed: Line[][] }> = {
  king: guardian(
    'king',
    [
      ['Plus… de goût… Donne…', C('Tu gardais le poivre vert. Tu t’en souviens ?'), 'Faim… Tout est… gris…', C('Alors ouvre grand. Je te rends ce qu’on t’a pris.', 'fierce')],
      ['Encore… toi… Le petit… piment…', C('Encore moi. Tu vas finir par aimer ça.', 'smile')],
      ['Faim…', C('Je sais. On recommence.', 'yawn')],
    ],
    [
      ['Oh… Ça pique. Ça… réveille. J’avais faim depuis si longtemps.', C('Garde la forêt. Je m’occupe du reste.', 'smile')],
      ['Merci, petit piment. La prochaine fois, je me souviendrai.', C('C’est ce que tu dis à chaque fois.', 'sad')],
    ],
  ),
  frog: guardian(
    'frog',
    [
      ['Coâ. Tu sens le feu. Je vais t’éteindre.', C('Les kappa te confiaient le wasabi. Maintenant tu gardes de la vase.'), 'La vase ne brûle pas la langue. La vase ne fait pas pleurer.', C('Justement.', 'fierce')],
      ['Coâ… Encore l’allumette.', C('Encore l’extincteur. Prêt ?', 'smile')],
      ['Le marais t’avalera.', C('Il a déjà essayé.', 'fierce')],
    ],
    [
      ['…Ça monte au nez. Coâ ! Le marais retrouve son odeur.', C('Respire. C’est le wasabi.', 'laugh')],
      ['Coâ. Va. Et reviens moins souvent.', C('Promis. Ou pas.', 'pout')],
    ],
  ),
  shogun: guardian(
    'shogun',
    [
      ['Mon serment n’a plus de saveur. Ma lame, si.', C('Tu avais juré de protéger le safran. Pas de le laisser pourrir.'), 'Un serment fade reste un serment. En garde, enfant.', C('Une lame et deux canons. Désolé pour l’étiquette.', 'smile')],
      ['Tu reviens. Ta garde a-t-elle progressé ?', C('Juge par toi-même.', 'fierce')],
      ['Le même duel. Encore.', C('Jusqu’à ce que tu t’en souviennes.', 'sad')],
    ],
    [
      ['Tu frappes comme on assaisonne : juste assez. Je me souviens du safran.', C('Garde tes ruines, Shogun. Elles sentent déjà meilleur.', 'smile')],
      ['Mon serment a de nouveau un goût. Merci.', C('Tiens-le, cette fois.')],
    ],
  ),
  tanuki: guardian(
    'tanuki',
    [
      ['Encore un voleur de provisions ! Mon jardin ! Mon gingembre !', C('Ton jardin ? Regarde-le. Plus rien n’y a de goût.', 'surprised'), 'Menteur ! Je… je ne sens plus rien. C’est toi qui…', C('Ce n’est pas moi. Je vais te le prouver à ma façon.', 'shout')],
      ['Le voleur vert ! Cette fois je t’aplatis !', C('Tu dis ça le ventre vide.', 'laugh')],
      ['Rends-moi mon gingembre !', C('J’y travaille.', 'pout')],
    ],
    [
      ['Hé… Ce n’était pas toi, le voleur. C’était elle. La brume.', C('Mange quelque chose de relevé. Ça ira mieux.', 'smile')],
      ['Reviens quand les cerisiers auront retrouvé leur parfum. Je régale.', C('J’apporterai le piment.', 'laugh')],
    ],
  ),
  brasier: guardian(
    'brasier',
    [
      ['Je suis le dernier feu. Tu n’es qu’une étincelle.', C('Je suis né ici. Dans ta cendre.', 'sad'), 'Alors tu sais que tout finit en gris. Même les braises.', C('Pas celle-là.', 'fierce')],
      ['L’étincelle revient au foyer.', C('Pour le rallumer.')],
      ['Brûle, ou éteins-toi.', C('Je choisis de brûler.', 'shout')],
    ],
    [
      ['…Tu brûles plus fort que moi. Emporte ma chaleur. Tu en auras besoin là-haut.', C('Merci. Je la rapporterai.')],
      ['Va, fils de ma cendre.', C('À bientôt, vieux feu.', 'smile')],
    ],
  ),
  cyclop: guardian(
    'cyclop',
    [
      ['Je ne vois plus que du gris. Même toi, tu es gris.', C('Vert et rouge. Regarde mieux.', 'surprised'), 'Mon œil est plein de sel. Il ne se réveille plus.', C('Alors je vais le faire pleurer un bon coup.', 'fierce')],
      ['Une tache de couleur… Ça fait mal à l’œil.', C('C’est bon signe.', 'smile')],
      ['Gris. Gris. Gris.', C('Rouge.', 'shout')],
    ],
    [
      ['Des couleurs… Je les avais oubliées. Tu es… très vert.', C('On me le dit souvent.', 'shy')],
      ['Je garderai l’œil ouvert.', C('Un seul suffira.')],
    ],
  ),
  esprit: guardian(
    'esprit',
    [
      ['Le froid, lui, ne ment jamais. Le froid ne perd rien.', C('Tu gardais la menthe. Elle gelait la langue des voyageurs, et ils riaient.'), 'Rire fait fondre. Fondre fait peur.', C('Alors n’aie pas peur. Ça va chauffer.', 'fierce')],
      ['Tu reviens fondre ma neige.', C('Juste ce qu’il faut.', 'smile')],
      ['Le froid se souvient de toi.', C('Moi aussi.')],
    ],
    [
      ['Tu as fait fondre ma peur. La menthe… je la sens.', C('Elle pique moins que moi.', 'laugh')],
      ['Continue, braise. Le sommet n’est plus loin.', C('J’y vais.', 'fierce')],
    ],
  ),
  daitengu: guardian(
    'daitengu',
    [
      ['Je suis sa voix. La Fadeur n’a pas de fond, enfant.', C('Tout ce qu’elle a mangé tourne encore ici. Je le sens.', 'fierce'), 'Et après ? Tu rendras une épice, elle en reprendra mille.', C('Alors j’en rendrai mille et une.')],
      ['Encore toi. Elle t’a recraché avec le reste.', C('Je suis indigeste.', 'laugh')],
      ['Tu ne te lasses donc jamais ?', C('Demande à ma lame.', 'fierce')],
    ],
    [
      ['…Alors recommence. Tant qu’il reste une braise.', C('C’est tout ce que je sais faire.', 'sad')],
      ['Elle revient déjà. Tu l’entends ?', C('Qu’elle vienne.', 'shout')],
    ],
  ),
  ancient: guardian(
    'ancient',
    [
      ['Mes racines boivent le gris. La forêt a oublié son poivre.', C('Elle s’en souvenait. Je l’ai vue se réveiller.', 'surprised'), 'Un écho. Tout ici n’est qu’un écho.', C('Alors je crierai plus fort.', 'shout')],
      ['Petit feu. Encore.', C('Encore.')],
      ['Les racines n’oublient pas, elles.', C('Tant mieux. Salue le Roi Gelée pour moi.', 'smile')],
    ],
    [
      ['La sève revient… Elle brûle un peu.', C('C’est normal. C’est moi.', 'laugh')],
      ['Va. La forêt tiendra un tour de plus.', C('C’est tout ce que je demande.')],
    ],
  ),
};

/** Échange à jouer pour la n-ième fois (0 : la première). */
export function pickTalk(id: string, kind: 'meet' | 'freed', times: number): Line[] | null {
  const set = TALKS[id]?.[kind];
  if (!set?.length) return null;
  return times <= 0 || set.length === 1 ? set[0] : set[1 + ((times - 1) % (set.length - 1))];
}

/** Derniers mots de Cayenne quand ses braises s'éteignent. */
export const LAST_WORDS: [string, Mood][] = [
  ['Pas… encore fini.', 'hurt'],
  ['La graine… repoussera.', 'sad'],
  ['Trop fade… pour moi.', 'pout'],
  ['Encore un tour. Juste un.', 'cry'],
];

// ── Outils de mise en scène ──

function hideHero(g: Game): void {
  g.player.dead = true;
}

function hero(g: Game, x: number, y: number, fx: number, fy: number, speed = 0): void {
  const p = g.player;
  p.dead = false;
  p.fall = 0;
  p.x = x;
  p.y = y;
  p.vx = fx * speed;
  p.vy = fy * speed;
  p.moving = speed > 0;
  g.setView(fx, fy);
}

function nearestActor(g: Game): Enemy | null {
  const p = g.player;
  let best: Enemy | null = null;
  for (const e of g.enemies) if (!e.dead && (!best || Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y))) best = e;
  return best;
}

/** Cayenne frappe la créature la plus proche si elle est à portée. */
function strikeNearest(g: Game, c: Cine): void {
  const p = g.player;
  if (p.swing) return;
  const best = nearestActor(g);
  if (!best || Math.hypot(best.x - p.x, best.y - p.y) > 34) return;
  const a = Math.atan2(best.y - 5 - (p.y - 7), best.x - p.x);
  const heavy = c.n % 3 === 2;
  p.gunT = 0;
  g.setView(Math.cos(a), Math.sin(a));
  p.swing = { a, half: heavy ? 1.5 : 1.05, dir: c.n % 2 ? -1 : 1, t: 0, dur: heavy ? 0.36 : 0.24, kind: heavy ? 'heavy' : 'slash' };
  g.slashes.push({ x: 0, y: 0, follow: true, a, r: heavy ? 37 : 30, half: heavy ? 1.5 : 1.05, t: 0.06, dur: heavy ? 0.3 : 0.21, dir: c.n % 2 ? -1 : 1, color: heavy ? '#ffb347' : '#ff3b5c' });
  g.audio.sfx(heavy ? 'slash3' : 'slash');
  g.fx('cut', best.x, best.y - 7, { fps: 22, glow: true });
  g.killEnemy(best, true);
  g.audio.sfx('kill');
  g.shake(heavy ? 4 : 2);
  c.n++;
}

/** Cayenne vide ses akimbo sur la créature la plus proche ; chaque balle qui porte l'abat. */
function gunNearest(g: Game, c: Cine, dt: number, every = 0.11): void {
  const p = g.player;
  const best = nearestActor(g);
  if (!best) return;
  c.m -= dt;
  if (c.m > 0) return;
  c.m = every;
  g.shoot(Math.atan2(best.y - 5 - (p.y - 8), best.x - p.x));
  if (++c.n % 3 === 0) {
    g.fx('cut', best.x, best.y - 7, { fps: 22, glow: true });
    g.killEnemy(best, true);
    g.audio.sfx('kill');
  }
}

/** Tableau du générique : Cayenne court de profil, poursuivi, pendant qu'un carton s'affiche. */
function runScene(act: number, chasers: string[], credit: [string, string] | undefined, logo = false): Scene {
  return {
    act,
    credit,
    logo,
    enter: 'cut',
    music: 'foret',
    speed: !logo,
    zoom: logo ? [1.12, 1.0] : [1.14, 1.2],
    dur: logo ? 6.4 : 3.1,
    setup: (g, c) => {
      c.ox = logo ? -8 : -30;
      hero(g, 0, 0, 1, 0, 80);
      chasers.forEach((id, i) => g.actor(id, -70 - i * 26, (i % 2 ? -1 : 1) * (8 + i * 5), 74 - i * 3, 0));
    },
    update: logo
      ? (g, c, dt) => {
          // Dernier plan : Cayenne pile, se retourne, vide ses akimbo, puis lève sa lame.
          const p = g.player;
          if (c.t > 0.7 && p.moving) {
            p.vx = 0;
            p.moving = false;
            for (const e of g.enemies) e.vx *= 0.35;
            c.m = 0.25;
            g.bubble('!', 0.7);
          }
          // Tout à la fin, l'iris se referme sur lui.
          if (c.t > 5.6) {
            g.irisAt.x = p.x;
            g.irisAt.y = p.y - 12;
            g.iris = Math.max(0.0, 1 - (c.t - 5.6) / 0.75);
          }
          if (!p.moving && c.line === 0) {
            if (g.enemies.length) gunNearest(g, c, dt, 0.09);
            else if (c.t > 1.4) {
              c.line = 1;
              p.gunT = 0;
              g.setView(0.7, 0.5);
              p.cheerT = 4.4;
              g.ring(p.x, p.y - 8, 6, 120, '#ffc857', 0.7);
              g.ring(p.x, p.y - 8, 4, 70, '#ff3b5c', 0.5);
              g.impact(0.5);
              g.audio.sfx('clear');
            }
          }
        }
      : undefined,
  };
}

// ── Prologue et générique ──
//
// Joué par le moteur du jeu, à la manière des cinématiques de console de poche : plans fixes qui
// glissent, boîte de texte, transitions en mosaïque ou à l'iris, bulles d'émotion, arrêts sur
// image. Aucun portrait : tout passe par les sprites.

export function opening(): Scene[] {
  // Le générique ne porte que deux noms : le studio, puis l'auteur (les autres crédits sont dans
  // CREDITS.md). Les deux courses du milieu passent sans carton.
  const cards: ([string, string] | undefined)[] = [['', STUDIO], undefined, undefined, ['', AUTHOR]];
  // Les neuf gardiens, en éventail : ils apparaissent l'un après l'autre.
  const guardians: [string, number, number][] = [
    ['tanuki', 0, -34], ['shogun', -46, -26], ['cyclop', 46, -26], ['king', -88, -10], ['frog', 88, -10],
    ['brasier', -64, 26], ['esprit', 64, 26], ['ancient', -22, 34], ['daitengu', 22, 34],
  ];
  return [
    {
      // 1. Le Jardin : un long travelling sur un monde en couleurs.
      act: 4,
      music: 'prologue',
      calm: true,
      kicker: 'Prologue',
      text: ['Jadis, le Jardin des Mille Épices parfumait le monde.', 'Chaque épice y gardait une saveur… et un pouvoir.'],
      dur: 7.5,
      zoom: [1.18, 1.0],
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: 110, y: 64 };
        g.actor('butterfly', 120, 40, 7, -2);
        g.actor('butterfly', 210, 96, 5, 3);
        g.actor('butterfly', 300, 52, -6, 2);
        g.actor('racoon', 90, 86, 13, 0);
        g.actor('owl', 250, 30, -9, 2);
        g.actor('mouse', 330, 100, -11, 0);
        g.iris = 0;
      },
      update: (g, c, dt) => {
        c.focus!.x += 15 * dt;
        // L'image s'ouvre à l'iris, comme un souvenir qui revient.
        g.irisAt.x = c.focus!.x;
        g.irisAt.y = c.focus!.y;
        g.iris = Math.min(1, c.t / 1.3);
        // Des pétales de lumière montent du sol, de loin en loin.
        const k = Math.floor(c.t * 5);
        if (k !== c.m) {
          c.m = k;
          g.burst(c.focus!.x - 90 + ((k * 61) % 180), c.focus!.y - 30 + ((k * 37) % 70), k % 2 ? '#ffc857' : '#ff9ab0', 2, 22);
        }
      },
    },
    {
      // 2. Les gardiens : la mosaïque se dissipe sur une clairière vide, ils y prennent place un à un.
      act: 1,
      enter: 'mosaic',
      text: ['Neuf gardiens veillaient sur elles : un pour chaque terre.'],
      dur: 6.6,
      zoom: [1.34, 1.0],
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: 0, y: -6 };
      },
      update: (g, c) => {
        const due = Math.min(guardians.length, Math.floor((c.t - 0.5) / 0.42) + 1);
        while (c.t > 0.5 && c.n < due) {
          const [id, x, y] = guardians[c.n++];
          g.actor(id, x, y);
          g.ring(x, y - 8, 4, 30, '#ffc857', 0.4);
          g.burst(x, y - 8, '#ffe6a0', 8, 70);
          g.shake(1.6);
          g.audio.sfx(c.n === guardians.length ? 'boss' : 'spawn');
        }
      },
    },
    {
      // 3. La Fadeur : un éclair, la horde défile, la couleur s'en va, l'orage gronde.
      act: 8,
      enter: 'flash',
      music: 'prologue',
      calm: true,
      text: ['Puis vint la Fadeur : une brume sans goût, affamée de tout ce qui en a.', 'Elle fit des esprits des yōkai, et des gardiens ses chiens.'],
      dur: 8.8,
      zoom: [1.0, 1.16],
      gray: [0, 0.92],
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: -20, y: 0 };
        const horde = ['skull', 'slime', 'kappa', 'spirit', 'bat', 'snake', 'demon', 'eye', 'skeleton', 'flam', 'spider', 'larva', 'sorcerer', 'beast', 'ninja', 'mushroom', 'skull', 'bat', 'spirit', 'eye'];
        horde.forEach((id, i) => g.actor(id, -250 + ((i * 37) % 330), -82 + ((i * 53) % 160), 26 + (i % 5) * 4, 0));
        const t = g.actor('daitengu', -90, -14, 30, 0);
        t.strip = 'Walk';
        t.fps = 10;
        g.shake(6);
        g.audio.sfx('boss');
      },
      update: (g, c, dt) => {
        c.focus!.x += 13 * dt;
        // L'orage : deux coups de tonnerre qui blanchissent l'écran.
        if (c.n < 2 && c.t > [3.1, 6.2][c.n]) {
          c.n++;
          g.ui.flash('impact');
          g.shake(5);
          g.audio.sfx('boom');
        }
      },
    },
    {
      // 4. La graine : l'iris se referme sur elle, elle couve, éclot ; Cayenne se relève.
      act: 5,
      enter: 'iris',
      text: ['Du Jardin, il ne resta qu’une graine. Un piment.', 'Il en naquit un garçon aux yeux de braise.'],
      dur: 8.4,
      zoom: [1.08, 1.7],
      gray: [0.92, 0.92],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        hideHero(g);
        c.focus = { x: 0, y: -10 };
        g.irisAt.x = 0;
        g.irisAt.y = -6;
      },
      update: (g, c, dt) => {
        const p = g.player;
        if (c.n === 0) {
          // L'iris se resserre sur la graine pendant qu'elle couve.
          if (c.t > 0.6) g.iris = Math.max(0.5, 1 - (c.t - 0.6) * 0.34);
          const k = Math.floor(c.t * 9);
          if (k !== c.m) {
            c.m = k;
            g.burst(0, -5, k % 2 ? '#ff8a3c' : '#ffc857', 2, 26 + c.t * 14);
            if (k % 4 === 0) g.ring(0, -5, 14 - c.t * 4, 2, '#ff8a3c', 0.4);
          }
          if (c.t > 2.4) {
            // Elle éclot : la couleur revient d'un coup, et il est là, étendu.
            c.n = 1;
            p.dead = false;
            p.fall = 0.99;
            g.grayTo(0, 6);
            g.impact(0.4);
            g.ring(0, -8, 4, 64, '#ff8a3c', 0.7);
            g.ring(0, -8, 2, 34, '#ffe6a0', 0.45);
            g.burst(0, -8, '#ff8a3c', 26, 120);
            g.burst(0, -8, '#2fc474', 14, 80);
            g.fx('circle_spark', 0, -8, { fps: 14, glow: true });
            g.audio.sfx('special');
          }
          return;
        }
        g.iris = Math.min(1, g.iris + dt * 1.6);
        if (c.n === 1 && c.t > 3.5) {
          // Il se relève : la chute, jouée à l'envers.
          // (Sa première image est le recul du coup reçu : on ne la rejoue pas.)
          p.fall = Math.max(0, p.fall - dt * 1.25);
          if (p.fall < 0.17) p.fall = 0;
          if (p.fall <= 0) {
            c.n = 2;
            g.bubble('…', 1.5);
          }
        } else if (c.n === 2 && c.t > 6.6) {
          c.n = 3;
          p.cheerT = 1.8;
          g.audio.sfx('clear');
        }
      },
    },
    {
      // 5. Premiers mots : gros plan, sans portrait. Il regarde autour de lui, puis essaie ses armes.
      act: 5,
      enter: 'cut',
      speaker: 'Cayenne',
      says: ['… Ça sent le gris, par ici.', 'Une lame. Deux pistolets. Et faim de tout.', 'Bon. Au travail.'],
      dur: 10,
      zoom: [1.9, 2.06],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 2, y: -13 };
      },
      update: (g, c) => {
        const p = g.player;
        if (c.line === 0) {
          // Un coup d'œil à gauche, un à droite.
          const [fx, fy] = c.lineT < 1.1 ? [-0.8, 0.4] : [0.8, -0.3];
          if (!p.swing) g.setView(fx, fy);
          if (c.n === 0 && c.lineT > 1.1) {
            c.n = 1;
            g.bubble('?', 1.0);
          }
        } else if (c.line === 1) {
          // « Une lame » : un coup pour voir ; « deux pistolets » : deux balles en l'air.
          if (c.n < 2) {
            c.n = 2;
            c.m = 0;
            g.setView(1, 0.2);
            p.swing = { a: 0.2, half: 1.5, dir: 1, t: 0, dur: 0.36, kind: 'heavy' };
            g.slashes.push({ x: 0, y: 0, follow: true, a: 0.2, r: 34, half: 1.5, t: 0.06, dur: 0.3, dir: 1, color: '#ffb347' });
            g.audio.sfx('slash3');
            g.shake(2);
          } else if (c.n === 2 && c.lineT > 1.0) {
            c.n = 3;
            g.shoot(-0.5);
          } else if (c.n === 3 && c.lineT > 1.16) {
            c.n = 4;
            g.shoot(-0.42);
          }
        } else if (c.n < 5) {
          c.n = 5;
          p.gunT = 0;
          g.setView(0.7, 0.5);
          g.bubble('!', 1.1);
        }
      },
    },
    {
      // 6. Carton de présentation : arrêt sur image, lame levée.
      act: 5,
      enter: 'flash',
      dur: 3.0,
      zoom: [2.3, 2.02],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 0, y: -20 };
        g.player.cheerT = 4;
        g.impact(0.6);
        g.ring(0, -8, 6, 90, '#ff3b5c', 0.6);
        g.burst(0, -10, '#ffc857', 22, 130);
        // Le héros se présente : son illustration entre dans une bande en biais, son nom en face.
        g.ui.cutin('titre', 'Cayenne', '辛', 'Le dernier piment', 2.8);
      },
    },
    {
      // 7. La démonstration : de loin les pistolets, puis il fonce et finit à la lame.
      //    Le premier yōkai abattu par chaque arme vaut un arrêt sur image.
      act: 1,
      enter: 'mosaic',
      music: 'foret',
      text: ['Sa lame et ses akimbo reprennent ce que la Fadeur a volé.', 'Une vague vaincue, une épice rendue.'],
      dur: 8.6,
      zoom: [1.12, 1.24],
      setup: (g, c) => {
        hero(g, -40, 0, 1, 0);
        ['slime', 'bat', 'slime', 'mushroom', 'slime', 'bat', 'slime', 'larva'].forEach((id, i) => g.actor(id, 92 + i * 26, ((i * 7) % 13) - 6, -30, 0));
        c.m = 0.5;
      },
      update: (g, c, dt) => {
        const p = g.player;
        if (c.hold > 0) return;
        const e = nearestActor(g);
        if (!e) {
          // Plus personne : il range ses armes et lève sa lame.
          if (!(c.line & 4) && !p.swing) {
            c.line |= 4;
            p.vx = 0;
            p.moving = false;
            p.gunT = 0;
            g.setView(0.7, 0.5);
            p.cheerT = 3;
            g.audio.sfx('clear');
          }
          return;
        }
        const before = g.enemies.length;
        const far = c.t < 2.7 && Math.abs(e.x - p.x) > 44;
        if (far) gunNearest(g, c, dt, 0.13);
        else if (Math.abs(e.x - p.x) > 30 && !p.swing) {
          // Il fonce au contact.
          p.gunT = 0;
          p.vx = 96;
          p.moving = true;
          g.setView(1, 0);
        } else {
          p.vx = 0;
          p.moving = false;
          strikeNearest(g, c);
        }
        if (g.enemies.filter((q) => !q.dead).length < before) {
          if (far && !(c.line & 1)) {
            c.line |= 1;
            g.freeze(0.95, '銃', 'Deux pistolets');
          } else if (!far && !(c.line & 2)) {
            c.line |= 2;
            g.freeze(0.95, '刃', 'Une lame');
          }
        }
      },
    },
    runScene(1, ['slime', 'larva', 'bat'], cards[0]),
    runScene(4, ['racoon', 'tengu', 'butterfly'], cards[1]),
    runScene(5, ['lizard', 'flam', 'beast'], cards[2]),
    ...(cards[3] ? [runScene(7, ['mouse', 'bear', 'mouse'], cards[3])] : []),
    runScene(8, ['skull', 'skull', 'demon'], undefined, true),
  ];
}

/** Interlude joué quand le dernier gardien tombe et que le monde recommence. */
export function echo(): Scene[] {
  return [
    {
      act: 8,
      music: 'echo',
      calm: true,
      kicker: 'L’Écho',
      text: ['Le Grand Tengu tombe. La Fadeur recule…', '…puis elle recrache le monde. Plus pâle. Plus affamé.'],
      dur: 8,
      zoom: [1.2, 1.0],
      gray: [0, 0.8],
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: 0, y: 0 };
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          g.actor(['skull', 'spirit', 'eye'][i % 3], Math.cos(a) * 90, Math.sin(a) * 60, -Math.cos(a) * 8, -Math.sin(a) * 6);
        }
      },
    },
    {
      act: 9,
      enter: 'mosaic',
      talk: [C('Ce n’est pas une fin. C’est un écho.', 'sad'), C('Tant qu’il reste une braise, je recommence.', 'fierce')],
      dur: 8,
      zoom: [1.3, 1.2],
      gray: [0.8, 0.2],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 0, y: -4 };
      },
      update: (g, c) => {
        if (c.line === 1 && c.n === 0) {
          c.n = 1;
          g.player.cheerT = 2.4;
        }
      },
    },
  ];
}
