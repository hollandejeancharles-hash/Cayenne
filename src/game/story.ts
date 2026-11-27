// L'histoire de Cayenne : prologue en tableaux animés, générique de début, paroles des gardiens,
// mémoire de chaque terre, et l'interlude qui explique pourquoi le monde recommence.
// Les tableaux sont joués par le moteur du jeu lui-même (mêmes biomes, mêmes créatures).

import { TAU } from '../core/rng';
import type { Enemy } from './enemies';
import type { Game } from './game';

/** Nom affiché au générique sous « Un jeu de » ; laissé vide, le carton n'apparaît pas. */
export const AUTHOR = 'Mothzr';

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
  /** Carton de générique : rôle, puis noms. */
  credit?: [string, string];
  logo?: boolean;
  dur: number;
  /** Coupe franche (sans fondu) vers ce tableau. */
  cut?: boolean;
  /** Piste jouée pendant le tableau ; `calm` l'étouffe sous la narration. */
  music?: string;
  calm?: boolean;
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

/** Paroles des gardiens : à leur arrivée, puis une fois délivrés. */
export const GUARDIANS: Record<string, { taunt: string; freed: string }> = {
  king: { taunt: '« Plus… de goût… Donne… »', freed: '« J’avais faim depuis si longtemps. Merci, petit piment. »' },
  frog: { taunt: '« Coâ. Tu sens le feu. Je vais t’éteindre. »', freed: '« Le marais retrouve son odeur. Va. »' },
  shogun: { taunt: '« Mon serment n’a plus de saveur. Ma lame, si. »', freed: '« Tu frappes comme on assaisonne : juste assez. »' },
  tanuki: { taunt: '« Encore un voleur de provisions ! »', freed: '« Hé… Ce n’était pas toi, le voleur. C’était elle. »' },
  brasier: { taunt: '« Je suis le dernier feu. Tu n’es qu’une étincelle. »', freed: '« Emporte ma chaleur. Tu en auras besoin là-haut. »' },
  cyclop: { taunt: '« Je ne vois plus que du gris. »', freed: '« Des couleurs… Je les avais oubliées. »' },
  esprit: { taunt: '« Le froid, lui, ne ment jamais. »', freed: '« Tu as fait fondre ma peur. Continue. »' },
  daitengu: { taunt: '« Je suis sa voix. La Fadeur n’a pas de fond, enfant. »', freed: '« Alors recommence. Tant qu’il reste une braise. »' },
  ancient: { taunt: '« Mes racines boivent le gris. »', freed: '« La sève revient… »' },
};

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

/** Cayenne frappe la créature la plus proche si elle est à portée. */
function strikeNearest(g: Game, c: Cine): void {
  const p = g.player;
  if (p.swing) return;
  let best: Enemy | null = null;
  for (const e of g.enemies) if (!e.dead && (!best || Math.abs(e.x - p.x) < Math.abs(best.x - p.x))) best = e;
  if (!best || Math.hypot(best.x - p.x, best.y - p.y) > 34) return;
  const a = Math.atan2(best.y - 5 - (p.y - 7), best.x - p.x);
  const heavy = c.n % 3 === 2;
  p.swing = { a, half: heavy ? 1.5 : 1.05, dir: c.n % 2 ? -1 : 1, t: 0, dur: heavy ? 0.36 : 0.24, kind: heavy ? 'heavy' : 'slash' };
  g.slashes.push({ x: 0, y: 0, follow: true, a, r: heavy ? 37 : 30, half: heavy ? 1.5 : 1.05, t: 0.06, dur: heavy ? 0.3 : 0.21, dir: c.n % 2 ? -1 : 1, color: heavy ? '#ffb347' : '#ff3b5c' });
  g.audio.sfx(heavy ? 'slash3' : 'slash');
  g.fx('cut', best.x, best.y - 7, { fps: 22, glow: true });
  g.killEnemy(best, true);
  g.audio.sfx('kill');
  g.shake(heavy ? 4 : 2);
  c.n++;
}

/** Tableau du générique : Cayenne court de profil, poursuivi, pendant qu'un carton s'affiche. */
function runScene(act: number, chasers: string[], credit: [string, string] | undefined, logo = false): Scene {
  return {
    act,
    credit,
    logo,
    cut: true,
    music: 'fight',
    dur: logo ? 5.6 : 3.1,
    setup: (g, c) => {
      c.ox = logo ? -8 : -30;
      hero(g, 0, 0, 1, 0, 80);
      chasers.forEach((id, i) => g.actor(id, -70 - i * 26, (i % 2 ? -1 : 1) * (8 + i * 5), 74 - i * 3, 0));
    },
    update: logo
      ? (g, c) => {
          // Dernier plan : Cayenne s'arrête, fait face, lève sa lame.
          const p = g.player;
          if (c.t > 0.8 && p.moving) {
            p.vx = 0;
            p.moving = false;
            g.setView(0.7, 0.5);
            for (const e of g.enemies) e.vx = 0;
          }
          if (c.t > 1.2 && c.n === 0) {
            c.n = 1;
            p.cheerT = 4;
            g.ring(p.x, p.y - 8, 6, 120, '#ffc857', 0.7);
            g.ring(p.x, p.y - 8, 4, 70, '#ff3b5c', 0.5);
            for (const e of g.enemies) {
              g.fx('cut', e.x, e.y - 7, { fps: 20, glow: true });
              g.killEnemy(e, true);
            }
            g.shake(7);
            g.audio.sfx('boom');
            g.audio.sfx('clear');
          }
        }
      : undefined,
  };
}

// ── Prologue et générique ──

export function opening(): Scene[] {
  const cards: ([string, string] | undefined)[] = [
    ['Créatures, décors, musiques', 'Ninja Adventure · Pixel-boy & AAA'],
    ['Héros, monde et mise en scène', 'créés pour Cayenne'],
    ['Polices', 'Jersey · DotGothic16'],
    AUTHOR ? ['Un jeu de', AUTHOR] : undefined,
  ];
  return [
    {
      act: 4,
      music: 'title',
      calm: true,
      kicker: 'Prologue',
      text: ['Jadis, le Jardin des Mille Épices parfumait le monde.', 'Chaque épice y gardait une saveur… et un pouvoir.'],
      dur: 7.5,
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: 150, y: 70 };
        g.actor('butterfly', 120, 40, 7, -2);
        g.actor('butterfly', 210, 96, 5, 3);
        g.actor('racoon', 90, 86, 13, 0);
        g.actor('owl', 250, 30, -9, 2);
      },
      update: (_g, c, dt) => {
        c.focus!.x += 8 * dt;
      },
    },
    {
      act: 1,
      text: ['Neuf gardiens veillaient sur elles : un pour chaque terre.'],
      dur: 5.5,
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: 0, y: -12 };
        g.actor('shogun', -88, -22);
        g.actor('tanuki', 0, -26);
        g.actor('cyclop', 88, -22);
        g.actor('king', -44, 24);
        g.actor('frog', 46, 24);
      },
      update: (_g, c, dt) => {
        c.focus!.y += 2 * dt;
      },
    },
    {
      act: 8,
      text: ['Puis vint la Fadeur : une brume sans goût, affamée de tout ce qui en a.', 'Elle fit des esprits des yōkai, et des gardiens ses chiens.'],
      dur: 8.5,
      setup: (g, c) => {
        hideHero(g);
        c.focus = { x: -20, y: 0 };
        const horde = ['skull', 'slime', 'kappa', 'spirit', 'bat', 'snake', 'demon', 'eye', 'skeleton', 'flam', 'spider', 'larva', 'sorcerer', 'beast', 'ninja', 'mushroom'];
        horde.forEach((id, i) => g.actor(id, -230 + ((i * 37) % 300), -78 + ((i * 53) % 150), 26 + (i % 5) * 4, 0));
        const t = g.actor('daitengu', -90, -14, 30, 0);
        t.strip = 'Walk';
        t.fps = 10;
      },
      update: (_g, c, dt) => {
        c.focus!.x += 13 * dt;
      },
    },
    {
      act: 5,
      text: ['Du Jardin, il ne resta qu’une graine. Un piment.', 'Il en naquit un garçon aux yeux de braise.'],
      dur: 7.5,
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        hideHero(g);
        c.focus = { x: 0, y: -10 };
      },
      update: (g, c) => {
        const p = g.player;
        // La graine couve, puis éclot.
        if (c.n === 0 && c.t > 2.1) {
          c.n = 1;
          p.dead = false;
          g.ring(0, -8, 4, 64, '#ff8a3c', 0.7);
          g.ring(0, -8, 2, 34, '#ffe6a0', 0.45);
          g.burst(0, -8, '#ff8a3c', 26, 120);
          g.burst(0, -8, '#2fc474', 14, 80);
          g.fx('circle_spark', 0, -8, { fps: 14, glow: true });
          g.audio.sfx('special');
          g.shake(5);
        } else if (c.n === 0) {
          const k = Math.floor(c.t * 9);
          if (k !== c.m) {
            c.m = k;
            g.burst(0, -5, k % 2 ? '#ff8a3c' : '#ffc857', 2, 26 + c.t * 14);
            if (k % 4 === 0) g.ring(0, -5, 14 - c.t * 4, 2, '#ff8a3c', 0.4);
          }
        }
        if (c.n === 1 && c.t > 4.4) {
          c.n = 2;
          p.cheerT = 2.6;
          g.audio.sfx('clear');
        }
      },
    },
    {
      act: 1,
      text: ['Sa lame reprend ce que la Fadeur a volé.', 'Une vague vaincue, une épice rendue.'],
      dur: 7,
      setup: (g) => {
        hero(g, -30, 0, 1, 0);
        ['slime', 'slime', 'mushroom', 'slime', 'bat', 'slime'].forEach((id, i) => g.actor(id, 44 + i * 34, ((i * 7) % 13) - 6, -26, 0));
      },
      update: (g, c) => strikeNearest(g, c),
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
      music: 'castle',
      calm: true,
      kicker: 'L’Écho',
      text: ['Le Grand Tengu tombe. La Fadeur recule…', '…puis elle recrache le monde. Plus pâle. Plus affamé.'],
      dur: 8,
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
      text: ['Ce n’est pas une fin. C’est un écho.', 'Cayenne resserre son écharpe. Tant qu’il reste une braise, il recommence.'],
      dur: 8,
      setup: (g) => hero(g, 0, 0, 0.7, 0.5),
      update: (g, c) => {
        if (c.t > 4.2 && c.n === 0) {
          c.n = 1;
          g.player.cheerT = 2.4;
        }
      },
    },
  ];
}
