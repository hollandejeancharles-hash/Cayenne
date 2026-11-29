// L'histoire de Cayenne : prologue en tableaux animés, générique de début, dialogues avec les
// gardiens, mémoire de chaque terre, l'interlude qui explique pourquoi le monde recommence, et la
// fin : la descente au Cœur de la Fadeur, l'épilogue et le générique de fin.
// Les tableaux sont joués par le moteur du jeu lui-même (mêmes biomes, mêmes créatures).

import { T } from '../core/i18n';
import { TAU } from '../core/rng';
import type { Enemy } from './enemies';
import type { Game } from './game';
import { guardianUrl, type Mood } from './portrait';
import { HEART_ACT } from './world';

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
  /** Montage calé sur une musique (générique) : son temps (s), le dernier relevé de l'horloge
   * audio, l'attente de la musique, le dernier temps battu. */
  mt?: number;
  clock?: number;
  wait?: number;
  beat?: number;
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
  /** Montage calé sur la musique `sync` : le tableau commence quand elle atteint `at` secondes
   * (et dure `dur` si l'horloge audio fait défaut). */
  sync?: string;
  at?: number;
  setup: (g: Game, c: Cine) => void;
  update?: (g: Game, c: Cine, dt: number) => void;
}

/** Ce que chaque terre a perdu. */
export const LORE: Record<string, string> = {
  forest: T('Ici dormait le poivre vert. Les lucioles s’en souviennent encore.', 'Here slept the green peppercorn. The fireflies still remember.'),
  swamp: T('Les kappa gardaient le wasabi. La Fadeur a noyé leur mémoire.', 'The kappa kept the wasabi. The Blandness drowned their memory.'),
  ruins: T('Un temple au safran, tombé avec ses moines. Les feuilles y brûlent sans feu.', 'A temple to saffron, fallen with its monks. Here, leaves burn without fire.'),
  sakura: T('Le jardin du gingembre rose. Tout y est beau, plus rien n’y a de goût.', 'The garden of pink ginger. Everything is lovely, and nothing tastes of anything.'),
  ash: T('Le berceau des piments. C’est ici que Cayenne est né.', 'The cradle of peppers. This is where Cayenne was born.'),
  caves: T('Le sel dort sous la pierre. Il ne se réveille plus.', 'Salt sleeps beneath the stone. It wakes no more.'),
  snow: T('Là-haut, la menthe gelait la langue des voyageurs.', 'Up there, mint once froze the tongues of travelers.'),
  void: T('Le ventre de la Fadeur. Ce qu’elle a mangé y tourne encore.', 'The belly of the Blandness. All it has eaten still churns here.'),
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
      [T('Plus… de goût… Donne…', 'No… more… taste… Give…'), C(T('Tu gardais le poivre vert. Tu t’en souviens ?', 'You kept the green peppercorn. Remember?')), T('Faim… Tout est… gris…', 'Hungry… All is… gray…'), C(T('Alors ouvre grand. Je te rends ce qu’on t’a pris.', 'Then open wide. I’m giving back what they took.'), 'fierce')],
      [T('Encore… toi… Le petit… piment…', 'You… again… The little… pepper…'), C(T('Encore moi. Tu vas finir par aimer ça.', 'Me again. You’ll learn to love it.'), 'smile')],
      [T('Faim…', 'Hungry…'), C(T('Je sais. On recommence.', 'I know. Here we go again.'), 'yawn')],
    ],
    [
      [T('Oh… Ça pique. Ça… réveille. J’avais faim depuis si longtemps.', 'Oh… It stings. It… wakes me. I’ve been hungry for so long.'), C(T('Garde la forêt. Je m’occupe du reste.', 'Watch over the forest. I’ll handle the rest.'), 'smile')],
      [T('Merci, petit piment. La prochaine fois, je me souviendrai.', 'Thank you, little pepper. Next time, I’ll remember.'), C(T('C’est ce que tu dis à chaque fois.', 'You say that every time.'), 'sad')],
    ],
  ),
  frog: guardian(
    'frog',
    [
      [T('Coâ. Tu sens le feu. Je vais t’éteindre.', 'Croak. You reek of fire. I’ll put you out.'), C(T('Les kappa te confiaient le wasabi. Maintenant tu gardes de la vase.', 'The kappa trusted you with their wasabi. Now you guard mud.')), T('La vase ne brûle pas la langue. La vase ne fait pas pleurer.', 'Mud doesn’t burn the tongue. Mud doesn’t make you cry.'), C(T('Justement.', 'That’s the point.'), 'fierce')],
      [T('Coâ… Encore l’allumette.', 'Croak… The matchstick again.'), C(T('Encore l’extincteur. Prêt ?', 'The wet blanket again. Ready?'), 'smile')],
      [T('Le marais t’avalera.', 'The marsh will swallow you.'), C(T('Il a déjà essayé.', 'It already tried.'), 'fierce')],
    ],
    [
      [T('…Ça monte au nez. Coâ ! Le marais retrouve son odeur.', '…It’s going up my nose. Croak! The marsh smells like itself again.'), C(T('Respire. C’est le wasabi.', 'Breathe. That’s the wasabi.'), 'laugh')],
      [T('Coâ. Va. Et reviens moins souvent.', 'Croak. Go. And come back less often.'), C(T('Promis. Ou pas.', 'Promise. Or not.'), 'pout')],
    ],
  ),
  shogun: guardian(
    'shogun',
    [
      [T('Mon serment n’a plus de saveur. Ma lame, si.', 'My oath has lost its savor. My blade has not.'), C(T('Tu avais juré de protéger le safran. Pas de le laisser pourrir.', 'You swore to protect the saffron. Not to let it rot.')), T('Un serment fade reste un serment. En garde, enfant.', 'A bland oath is still an oath. Draw, child.'), C(T('Une lame et deux canons. Désolé pour l’étiquette.', 'One blade, two barrels. Sorry about the etiquette.'), 'smile')],
      [T('Tu reviens. Ta garde a-t-elle progressé ?', 'You return. Has your guard improved?'), C(T('Juge par toi-même.', 'Judge for yourself.'), 'fierce')],
      [T('Le même duel. Encore.', 'The same duel. Again.'), C(T('Jusqu’à ce que tu t’en souviennes.', 'Until you remember.'), 'sad')],
    ],
    [
      [T('Tu frappes comme on assaisonne : juste assez. Je me souviens du safran.', 'You strike the way one seasons: just enough. I remember the saffron.'), C(T('Garde tes ruines, Shogun. Elles sentent déjà meilleur.', 'Guard your ruins, Shogun. They smell better already.'), 'smile')],
      [T('Mon serment a de nouveau un goût. Merci.', 'My oath has its flavor again. Thank you.'), C(T('Tiens-le, cette fois.', 'Keep it this time.'))],
    ],
  ),
  tanuki: guardian(
    'tanuki',
    [
      [T('Encore un voleur de provisions ! Mon jardin ! Mon gingembre !', 'Another pantry thief! My garden! My ginger!'), C(T('Ton jardin ? Regarde-le. Plus rien n’y a de goût.', 'Your garden? Look at it. Nothing here tastes of anything.'), 'surprised'), T('Menteur ! Je… je ne sens plus rien. C’est toi qui…', 'Liar! I… I can’t smell a thing. You’re the one who…'), C(T('Ce n’est pas moi. Je vais te le prouver à ma façon.', 'It wasn’t me. I’ll prove it, my way.'), 'shout')],
      [T('Le voleur vert ! Cette fois je t’aplatis !', 'The green thief! This time I’ll flatten you!'), C(T('Tu dis ça le ventre vide.', 'That’s your empty belly talking.'), 'laugh')],
      [T('Rends-moi mon gingembre !', 'Give me back my ginger!'), C(T('J’y travaille.', 'Working on it.'), 'pout')],
    ],
    [
      [T('Hé… Ce n’était pas toi, le voleur. C’était elle. La brume.', 'Hey… You weren’t the thief after all. It was the mist.'), C(T('Mange quelque chose de relevé. Ça ira mieux.', 'Eat something spicy. You’ll feel better.'), 'smile')],
      [T('Reviens quand les cerisiers auront retrouvé leur parfum. Je régale.', 'Come back when the cherry trees smell sweet again. Dinner’s on me.'), C(T('J’apporterai le piment.', 'I’ll bring the heat.'), 'laugh')],
    ],
  ),
  brasier: guardian(
    'brasier',
    [
      [T('Je suis le dernier feu. Tu n’es qu’une étincelle.', 'I am the last fire. You are but a spark.'), C(T('Je suis né ici. Dans ta cendre.', 'I was born here. In your ashes.'), 'sad'), T('Alors tu sais que tout finit en gris. Même les braises.', 'Then you know all things end in gray. Even embers.'), C(T('Pas celle-là.', 'Not this one.'), 'fierce')],
      [T('L’étincelle revient au foyer.', 'The spark returns to the hearth.'), C(T('Pour le rallumer.', 'To rekindle it.'))],
      [T('Brûle, ou éteins-toi.', 'Burn, or go out.'), C(T('Je choisis de brûler.', 'I choose to burn.'), 'shout')],
    ],
    [
      [T('…Tu brûles plus fort que moi. Emporte ma chaleur. Tu en auras besoin là-haut.', '…You burn brighter than I. Take my warmth. You will need it up there.'), C(T('Merci. Je la rapporterai.', 'Thank you. I’ll bring it back.'))],
      [T('Va, fils de ma cendre.', 'Go, son of my ashes.'), C(T('À bientôt, vieux feu.', 'See you soon, old flame.'), 'smile')],
    ],
  ),
  cyclop: guardian(
    'cyclop',
    [
      [T('Je ne vois plus que du gris. Même toi, tu es gris.', 'All I see is gray. Even you are gray.'), C(T('Vert et rouge. Regarde mieux.', 'Green and red. Look closer.'), 'surprised'), T('Mon œil est plein de sel. Il ne se réveille plus.', 'My eye is full of salt. It wakes no more.'), C(T('Alors je vais le faire pleurer un bon coup.', 'Then I’ll give it a good cry.'), 'fierce')],
      [T('Une tache de couleur… Ça fait mal à l’œil.', 'A splash of color… It hurts my eye.'), C(T('C’est bon signe.', 'That’s a good sign.'), 'smile')],
      [T('Gris. Gris. Gris.', 'Gray. Gray. Gray.'), C(T('Rouge.', 'Red.'), 'shout')],
    ],
    [
      [T('Des couleurs… Je les avais oubliées. Tu es… très vert.', 'Colors… I had forgotten them. You are… very green.'), C(T('On me le dit souvent.', 'I get that a lot.'), 'shy')],
      [T('Je garderai l’œil ouvert.', 'I will keep an eye out.'), C(T('Un seul suffira.', 'One will do.'))],
    ],
  ),
  esprit: guardian(
    'esprit',
    [
      [T('Le froid, lui, ne ment jamais. Le froid ne perd rien.', 'The cold never lies. The cold loses nothing.'), C(T('Tu gardais la menthe. Elle gelait la langue des voyageurs, et ils riaient.', 'You kept the mint. It froze travelers’ tongues, and they laughed.')), T('Rire fait fondre. Fondre fait peur.', 'Laughter melts. Melting frightens me.'), C(T('Alors n’aie pas peur. Ça va chauffer.', 'Then don’t be afraid. Things are about to heat up.'), 'fierce')],
      [T('Tu reviens fondre ma neige.', 'You come back to melt my snow.'), C(T('Juste ce qu’il faut.', 'Just enough.'), 'smile')],
      [T('Le froid se souvient de toi.', 'The cold remembers you.'), C(T('Moi aussi.', 'So do I.'))],
    ],
    [
      [T('Tu as fait fondre ma peur. La menthe… je la sens.', 'You melted my fear. The mint… I can smell it.'), C(T('Elle pique moins que moi.', 'It bites less than I do.'), 'laugh')],
      [T('Continue, braise. Le sommet n’est plus loin.', 'Go on, ember. The summit is near.'), C(T('J’y vais.', 'On my way.'), 'fierce')],
    ],
  ),
  daitengu: guardian(
    'daitengu',
    [
      [T('Je suis sa voix. La Fadeur n’a pas de fond, enfant.', 'I am its voice. The Blandness is bottomless, child.'), C(T('Tout ce qu’elle a mangé tourne encore ici. Je le sens.', 'Everything it ate still churns here. I can feel it.'), 'fierce'), T('Et après ? Tu rendras une épice, elle en reprendra mille.', 'And then? Return one spice, and it will take a thousand.'), C(T('Alors j’en rendrai mille et une.', 'Then I’ll return a thousand and one.'))],
      [T('Encore toi. Elle t’a recraché avec le reste.', 'You again. It spat you out with the rest.'), C(T('Je suis indigeste.', 'I’m too spicy to keep down.'), 'laugh')],
      [T('Tu ne te lasses donc jamais ?', 'Do you never tire?'), C(T('Demande à ma lame.', 'Ask my blade.'), 'fierce')],
    ],
    [
      [T('…Alors recommence. Tant qu’il reste une braise.', '…Then begin again. As long as one ember remains.'), C(T('C’est tout ce que je sais faire.', 'It’s all I know how to do.'), 'sad')],
      [T('Elle revient déjà. Tu l’entends ?', 'It is already returning. Do you hear it?'), C(T('Qu’elle vienne.', 'Let it come.'), 'shout')],
    ],
  ),
  ancient: guardian(
    'ancient',
    [
      [T('Mes racines boivent le gris. La forêt a oublié son poivre.', 'My roots drink the gray. The forest has forgotten its pepper.'), C(T('Elle s’en souvenait. Je l’ai vue se réveiller.', 'It remembered. I saw it wake.'), 'surprised'), T('Un écho. Tout ici n’est qu’un écho.', 'An echo. All here is but an echo.'), C(T('Alors je crierai plus fort.', 'Then I’ll shout louder.'), 'shout')],
      [T('Petit feu. Encore.', 'Little fire. Again.'), C(T('Encore.', 'Again.'))],
      [T('Les racines n’oublient pas, elles.', 'Roots, at least, do not forget.'), C(T('Tant mieux. Salue le Roi Gelée pour moi.', 'Good. Give the Jelly King my regards.'), 'smile')],
    ],
    [
      [T('La sève revient… Elle brûle un peu.', 'The sap returns… It burns a little.'), C(T('C’est normal. C’est moi.', 'That’s normal. That’s me.'), 'laugh')],
      [T('Va. La forêt tiendra un tour de plus.', 'Go. The forest will hold for one more turn.'), C(T('C’est tout ce que je demande.', 'That’s all I ask.'))],
    ],
  ),
  // La Fadeur parle peu, d'une voix sans relief. Vaincue, elle n'a plus rien à dire.
  fadeur: guardian(
    'fadeur',
    [
      [T('Tu es venu jusqu’ici. Cela n’a aucune importance.', 'You came all this way. It does not matter.'), C(T('Pour toi, rien n’a d’importance. C’est bien ça, ton problème.', 'Nothing matters to you. That’s exactly your problem.'), 'fierce'), T('Le goût brûle. Le goût passe. Moi, je reste.', 'Flavor burns. Flavor fades. I remain.'), C(T('Alors goûte-moi ça.', 'Then have a taste of this.'), 'shout')],
      [T('Encore toi.', 'You again.'), C(T('Toujours moi. Et toujours aussi épicé.', 'Still me. Still just as spicy.'), 'smile')],
      [T('Rien ne change.', 'Nothing changes.'), C(T('Moi, si. Je reviens chaque fois plus relevé.', 'I do. I come back hotter every time.'), 'fierce')],
    ],
    [],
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
  [T('Pas… encore fini.', 'Not… done yet.'), 'hurt'],
  [T('La graine… repoussera.', 'The seed… will grow back.'), 'sad'],
  [T('Trop fade… pour moi.', 'Too bland… for my taste.'), 'pout'],
  [T('Encore un tour. Juste un.', 'One more run. Just one.'), 'cry'],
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
    music: 'prologue',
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
      kicker: 'Prologue',
      text: [T('Jadis, le Jardin des Mille Épices parfumait le monde.', 'Long ago, the Garden of a Thousand Spices perfumed the world.'), T('Chaque épice y gardait une saveur… et un pouvoir.', 'Each spice there held a flavor… and a power.')],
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
      text: [T('Neuf gardiens veillaient sur elles : un pour chaque terre.', 'Nine guardians watched over them, one for each land.')],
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
      text: [T('Puis vint la Fadeur : une brume sans goût, affamée de tout ce qui en a.', 'Then came the Blandness: a flavorless mist, hungry for all that has flavor.'), T('Elle fit des esprits des yōkai, et des gardiens ses chiens.', 'It made yōkai of the spirits, and of the guardians, its hounds.')],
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
      text: [T('Du Jardin, il ne resta qu’une graine. Un piment.', 'Of the Garden, only a seed remained. A pepper.'), T('Il en naquit un garçon aux yeux de braise.', 'From it sprang a boy with eyes of ember.')],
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
      says: [T('… Ça sent le gris, par ici.', '…Smells gray around here.'), T('Une lame. Deux pistolets. Et faim de tout.', 'A blade. Two pistols. And a hunger for everything.'), T('Bon. Au travail.', 'Right. To work.')],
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
        g.ui.cutin('titre', 'Cayenne', '辛', T('Le dernier piment', 'The Last Pepper'), 2.8);
      },
    },
    {
      // 7. La démonstration : de loin les pistolets, puis il fonce et finit à la lame.
      //    Le premier yōkai abattu par chaque arme vaut un arrêt sur image.
      act: 1,
      enter: 'mosaic',
      music: 'prologue',
      text: [T('Sa lame et ses akimbo reprennent ce que la Fadeur a volé.', 'His blade and akimbo pistols take back what the Blandness stole.'), T('Une vague vaincue, une épice rendue.', 'One wave beaten, one spice restored.')],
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
            g.freeze(0.95, '銃', T('Deux pistolets', 'Two pistols'));
          } else if (!far && !(c.line & 2)) {
            c.line |= 2;
            g.freeze(0.95, '刃', T('Une lame', 'A blade'));
          }
        }
      },
    },
    ...anime(cards[0], cards[3]),
  ];
}

// ── Générique de début : un montage façon ouverture d'anime ──
//
// Calé sur generique.ogg (scripts/music.py) : 140 BPM, chaque tableau commence sur une mesure
// de la musique (`at`), d'après son horloge. Le noir et deux coups de taiko ; la course à
// travers les terres sous les deux noms ; les huit gardiens, un par demi-mesure, sur la montée
// sombre ; le refrain en action (lame, akimbo, esquive parfaite, iaï, Ultime) ; le logo sur
// l'accord final.

const OP_BEAT = 60 / 140;
const OP_BAR = OP_BEAT * 4;

/** Un tableau du montage : il commence à la mesure `bar` et en dure `bars`. */
function cut(bar: number, bars: number, s: Omit<Scene, 'dur' | 'at' | 'sync'>): Scene {
  return { enter: 'cut', ...s, sync: 'generique', at: bar * OP_BAR, dur: bars * OP_BAR };
}

/** Un coup sur le temps : une secousse et un bref flou radial vers Cayenne (le zoom de la
 * caméra, lui, ne bouge pas en cours de tableau : il redimensionnerait l'image à chaque fois). */
function hit(g: Game, k: number): void {
  g.shake(3 * k);
  g.vfx.pulse({ zoom: 0.45 * k, ca: 0.003 * k, x: g.player.x, y: g.player.y - 8 });
}

/** Un temps de la musique vient de tomber (`every` : en temps ; 4 = la mesure). */
function onBeat(c: Cine, every = 1): boolean {
  if (c.clock === undefined && !c.mt) return false; // la musique n'est pas encore partie
  const b = Math.floor((c.mt ?? 0) / (OP_BEAT * every) + 1e-3);
  if (b === c.beat) return false;
  c.beat = b;
  return true;
}

/** Course : Cayenne file dans une direction, ses poursuivants derrière, la caméra un peu devant. */
function runCut(bar: number, bars: number, act: number, fx: number, fy: number, chasers: string[], credit?: [string, string]): Scene {
  return cut(bar, bars, {
    act,
    credit,
    speed: true,
    zoom: [1.3, 1.3],
    setup: (g, c) => {
      c.ox = -30 * fx;
      hero(g, 0, 0, fx, fy, 84);
      chasers.forEach((id, i) => {
        const back = 70 + i * 24;
        const side = (i % 2 ? -1 : 1) * (8 + i * 5);
        g.actor(id, -fx * back - fy * side, -fy * back + fx * side, fx * (78 - i * 3), fy * (78 - i * 3));
      });
    },
    update: (g, c) => {
      if (onBeat(c, 4)) hit(g, 0.5);
    },
  });
}

/** Carton de gardien : il se dresse, drainé par la Fadeur, son nom frappé en travers. */
function guardianCut(bar: number, act: number, id: string, first: boolean): Scene {
  let name = '';
  return cut(bar, 0.5, {
    act,
    // Un seul éclair blanc pour les huit : les suivants tombent en coupe franche.
    enter: first ? 'flash' : 'cut',
    zoom: [1.3, 1.3],
    gray: [0.5, 0.65],
    setup: (g, c) => {
      hideHero(g);
      const e = guest(g, id, 0, 8);
      e.face = act % 2 ? -1 : 1;
      e.pose = 0.4;
      e.scale *= 2; // en pied, comme sur un carton de présentation
      name = e.def.name;
      c.focus = { x: 0, y: -22 };
      g.ring(0, 0, 8, 90, '#ff3b5c', 0.5);
      hit(g, 0.8);
    },
    update: (g, c) => {
      // Le nom se frappe une fois le tableau installé (son installation efface les cartons).
      if (c.line) return;
      c.line = 1;
      g.ui.stamp(g.world.biome.kanji, name, OP_BAR * 0.5, true);
    },
  });
}

function anime(studio?: [string, string], author?: [string, string]): Scene[] {
  const guardians: [number, string][] = [[1, 'king'], [2, 'frog'], [3, 'shogun'], [4, 'tanuki'], [5, 'brasier'], [6, 'cyclop'], [7, 'esprit'], [8, 'daitengu']];
  return [
    // Le noir : Cayenne, de dos, face au monde délavé ; deux coups de taiko, un roulement.
    cut(0, 2, {
      act: 8,
      music: 'generique',
      zoom: [1.5, 1.5],
      gray: [0.85, 0.85],
      setup: (g, c) => {
        hero(g, 0, 0, 0, -1);
        c.focus = { x: 0, y: -16 };
      },
      update: (g, c) => {
        if (!onBeat(c, 4)) return;
        hit(g, 0.9);
        g.burst(g.player.x, g.player.y - 10, '#ff7a2a', 10, 70);
      },
    }),
    // La course à travers les terres, sous les deux noms.
    { ...runCut(2, 2, 1, 1, 0, ['slime', 'larva', 'bat'], studio), enter: 'flash' },
    runCut(4, 1, 2, -1, 0, ['kappa', 'snake', 'axolot']),
    runCut(5, 1, 3, 0, 1, ['skeleton', 'ninja']),
    runCut(6, 2, 4, 1, 0, ['racoon', 'tengu', 'butterfly'], author),
    runCut(8, 1, 5, -1, 0, ['lizard', 'flam', 'beast']),
    runCut(9, 1, 6, 0.7, -0.7, ['bat', 'eye', 'spider']),
    // Les huit gardiens, un par coup de cuivres.
    ...guardians.map(([act, id], i) => guardianCut(10 + i * 0.5, act, id, i === 0)),
    // Le refrain. La lame : un ennemi tombe à chaque temps.
    cut(14, 1, {
      act: 7,
      enter: 'flash',
      zoom: [1.4, 1.4],
      setup: (g, c) => {
        hero(g, 0, 0, 1, 0);
        c.focus = { x: 0, y: -10 };
        for (let i = 0; i < 4; i++) {
          const a = -0.4 + i * 1.1;
          g.actor(['mouse', 'bear', 'reptile', 'mouse'][i], Math.cos(a) * 26, Math.sin(a) * 20, -Math.cos(a) * 12, -Math.sin(a) * 10);
        }
        g.impact(0.6);
      },
      update: (g, c) => {
        if (onBeat(c)) strikeNearest(g, c);
      },
    }),
    // Les akimbo : une volée qui balaie ce qui arrive.
    cut(15, 1, {
      act: 8,
      zoom: [1.3, 1.3],
      setup: (g, c) => {
        hero(g, -30, 0, 1, 0);
        c.focus = { x: 10, y: -10 };
        for (let i = 0; i < 4; i++) g.actor(i % 2 ? 'skull' : 'sorcerer', 60 + i * 18, (i % 2 ? -1 : 1) * (6 + i * 6), -40, 0);
      },
      update: (g, c, dt) => {
        gunNearest(g, c, dt, 0.09);
        if (onBeat(c, 2)) hit(g, 0.4);
      },
    }),
    // L'esquive parfaite : la couronne d'orbes se referme, Cayenne passe au travers.
    cut(16, 1, {
      act: 5,
      zoom: [1.4, 1.4],
      setup: (g, c) => {
        hero(g, 0, 0, 1, 0);
        c.focus = { x: 0, y: -10 };
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          g.enemyBullet(Math.cos(a) * 70, -7 + Math.sin(a) * 56, a + Math.PI, 70, 0, { color: '#ff8a3a' }, 3, { fam: 'orb' });
        }
      },
      update: (g, c) => {
        const p = g.player;
        if (c.line === 0 && c.t > OP_BEAT * 1.6) {
          c.line = 1;
          p.dashing = true;
          p.vx = 260;
          g.setView(1, 0);
          g.vfx.perfect(p.x, p.y - 8);
          g.freeze(OP_BEAT * 1.2, '避', T('Esquive parfaite', 'Perfect dodge'));
        }
        if (p.dashing) {
          c.m -= 1 / 60;
          if (c.m <= 0) {
            c.m = 0.05;
            g.ghosts.push({ x: p.x, y: p.y, img: g.hero.silhouette('#4dffa0'), flip: p.face < 0, t: 0.26 });
          }
          if (c.t > OP_BEAT * 2.3) {
            p.dashing = false;
            p.vx = 0;
          }
        }
      },
    }),
    // L'iaï : un trait à travers la ligne, et tout tombe un temps plus tard.
    cut(17, 1, {
      act: 3,
      zoom: [1.3, 1.3],
      setup: (g, c) => {
        hero(g, -70, 0, 1, 0);
        c.focus = { x: 0, y: -10 };
        for (let i = 0; i < 4; i++) g.actor(['samurai', 'ninja', 'samurai', 'monk'][i], -30 + i * 26, (i % 2 ? -1 : 1) * 4, 0, 0);
      },
      update: (g, c) => {
        const p = g.player;
        if (c.line === 0 && c.t > OP_BEAT * 0.9) {
          c.line = 1;
          g.vfx.iai(p.x, p.y - 8, 80, -8, '#ff3b5c');
          p.x = 80;
          g.audio.sfx('slash3');
          g.setView(-1, 0);
        } else if (c.line === 1 && c.t > OP_BEAT * 2.9) {
          c.line = 2;
          for (const e of [...g.enemies]) {
            g.fx('cut', e.x, e.y - 7, { fps: 22, glow: true });
            g.killEnemy(e, true);
          }
          g.impact(0.5);
          g.audio.sfx('kill');
        }
      },
    }),
    // L'Ultime : Mille Piments, sur deux mesures ; une explosion à chaque temps.
    cut(18, 2, {
      act: 5,
      zoom: [1.4, 1.4],
      setup: (g, c) => {
        hero(g, 0, 0, 0, 1);
        c.focus = { x: 0, y: -12 };
        g.player.ultT = 3;
        g.vfx.ultimate(0, -8, '#ff7a2a');
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          g.actor(['lizard', 'flam', 'beast', 'bomber'][i % 4], Math.cos(a) * 58, Math.sin(a) * 44, -Math.cos(a) * 10, -Math.sin(a) * 8);
        }
      },
      update: (g, c) => {
        if (!onBeat(c)) return;
        const e = g.enemies.find((q) => !q.dead);
        if (!e) return;
        g.vfx.explode(e.x, e.y - 6, 18, '#ff7a2a');
        g.killEnemy(e, true);
        hit(g, 0.6);
        g.audio.sfx('boom');
      },
    }),
    // Les terres, un temps chacune ; puis la lame se charge sous les lignes de vitesse.
    ...[1, 2, 4, 7].map((act, i) =>
      cut(20 + i * 0.25, 0.25, {
        act,
        zoom: [1.5, 1.5],
        setup: (g, c) => {
          hero(g, 0, 0, [1, -1, 0.7, -0.7][i], [0, 0, 0.7, 0.7][i]);
          c.focus = { x: 0, y: -12 };
          g.player.cheerT = 0.4;
          hit(g, 0.6);
        },
      }),
    ),
    cut(21, 1, {
      act: 8,
      speed: true,
      zoom: [1.5, 1.5],
      setup: (g, c) => {
        hero(g, 0, 0, 1, 0);
        c.focus = { x: 0, y: -12 };
        g.player.charge = 0.01;
      },
      update: (g, c) => {
        g.player.charge = Math.min(1, c.t / (OP_BAR * 0.8));
        if (onBeat(c)) g.burst(g.player.x, g.player.y - 8, '#ffc857', 6, 60);
      },
    }),
    // Le logo, sur l'accord final.
    { ...runScene(8, ['skull', 'skull', 'demon'], undefined, true), enter: 'flash', sync: 'generique', at: 22 * OP_BAR, dur: 6.4, music: undefined },
  ];
}

/** Interlude joué quand le dernier gardien tombe et que le monde recommence. */
export function echo(): Scene[] {
  return [
    {
      act: 8,
      music: 'echo',
      calm: true,
      kicker: T('L’Écho', 'The Echo'),
      text: [T('Le Grand Tengu tombe. La Fadeur recule…', 'The Great Tengu falls. The Blandness recoils…'), T('…puis elle recrache le monde. Plus pâle. Plus affamé.', '…then spits the world back out. Paler. Hungrier.')],
      dur: 8,
      zoom: [1.2, 1.0],
      gray: [0, 0.8],
      setup: (g, c) => {
        // Après la victoire sur la Fadeur, le monde recommence pour qui a encore faim.
        if (g.finale.won) c.scenes[c.i].text = ECHO_AFTER;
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
      talk: [C(T('Ce n’est pas une fin. C’est un écho.', 'This isn’t an ending. It’s an echo.'), 'sad'), C(T('Tant qu’il reste une braise, je recommence.', 'As long as one ember remains, I begin again.'), 'fierce')],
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

// ── Le Cœur de la Fadeur, l'épilogue et le générique de fin ──

/** Narration de l'Écho quand Cayenne choisit d'y continuer après sa victoire. */
const ECHO_AFTER = [T('La Fadeur n’est plus. Mais le monde garde son écho…', 'The Blandness is gone. But the world keeps its echo…'), T('…des terres plus pâles, plus affamées, pour qui a encore faim.', '…paler, hungrier lands, for anyone still hungry.')];

/** Couleur de l'épice que chaque gardien gardait (elle s'échappe de la Fadeur quand elle tombe). */
export const SPICE_COLOR: Record<string, string> = {
  king: '#9adf5a', // poivre vert
  frog: '#c8f070', // wasabi
  shogun: '#ffb347', // safran
  tanuki: '#ff9ab8', // gingembre rose
  brasier: '#ff4a3a', // piment
  cyclop: '#f4f8ff', // sel
  esprit: '#7affd8', // menthe
  daitengu: '#c06bff', // les épices du Néant
  ancient: '#9adf5a',
};

/** Les huit gardiens du premier tour des terres, si la partie n'en a pas gardé la liste. */
const EIGHT = ['king', 'frog', 'shogun', 'tanuki', 'brasier', 'cyclop', 'esprit', 'daitengu'];

/** Un gardien figurant, dans sa livrée d'origine. */
function guest(g: Game, id: string, x: number, y: number): Enemy {
  const e = g.actor(id, x, y);
  e.skin = e.def.sprites[0];
  e.hue = 0;
  return e;
}

/** Cayenne descend au Cœur de la Fadeur, avant le dernier combat. */
export function heartIntro(): Scene[] {
  return [
    {
      act: HEART_ACT,
      music: 'gardien',
      calm: true,
      kicker: T('Le Cœur de la Fadeur', 'Heart of the Blandness'),
      text: [T('Huit gardiens délivrés. La brume n’a plus où se cacher.', 'Eight guardians freed. The mist has nowhere left to hide.'), T('Elle se replie en son cœur : un pays sans couleur, sans odeur, sans rien.', 'It withdraws into its heart: a land without color, without scent, without anything.')],
      dur: 9,
      zoom: [1.0, 1.22],
      gray: [0.15, 0.7],
      setup: (g, c) => {
        hero(g, -60, 0, 1, 0, 30);
        c.ox = -24;
      },
      update: (g, c) => {
        const p = g.player;
        // Des flocons de cendre grise passent ; à la fin il s'arrête et regarde devant lui.
        const k = Math.floor(c.t * 3);
        if (k !== c.m) {
          c.m = k;
          g.burst(p.x + 40 + ((k * 53) % 120), p.y - 50 + ((k * 31) % 70), '#c8ccd4', 2, 16);
        }
        if (c.n === 0 && c.t > 6.6) {
          c.n = 1;
          p.vx = 0;
          p.moving = false;
          g.bubble('…', 1.4);
        }
      },
    },
    {
      act: HEART_ACT,
      enter: 'cut',
      speaker: 'Cayenne',
      says: [T('… Même l’air n’a pas de goût.', '…Even the air tastes of nothing.'), T('Parfait. J’ai apporté l’assaisonnement.', 'Perfect. I brought the seasoning.')],
      dur: 8,
      zoom: [1.9, 2.04],
      gray: [0.7, 0.7],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 2, y: -13 };
      },
      update: (g, c) => {
        const p = g.player;
        if (c.line === 0) {
          const [fx, fy] = c.lineT < 1.2 ? [-0.8, 0.4] : [0.8, -0.3];
          if (!p.swing) g.setView(fx, fy);
        } else if (c.n === 0) {
          // « L'assaisonnement » : un coup de lame qui fend le gris, une gerbe de braises.
          c.n = 1;
          g.setView(1, 0.2);
          p.swing = { a: 0.2, half: 1.5, dir: 1, t: 0, dur: 0.36, kind: 'heavy' };
          g.slashes.push({ x: 0, y: 0, follow: true, a: 0.2, r: 34, half: 1.5, t: 0.06, dur: 0.3, dir: 1, color: '#ffb347' });
          g.burst(p.x + 20, p.y - 10, '#ff8a3c', 14, 90);
          g.audio.sfx('slash3');
          g.shake(2);
        } else if (c.n === 1 && c.lineT > 1.2) {
          c.n = 2;
          p.gunT = 0;
          g.setView(0.7, 0.5);
          g.bubble('!', 1.1);
        }
      },
    },
  ];
}

/** La Fadeur vaincue : les gardiens délivrés reviennent, le Jardin refleurit, Cayenne a le
 * dernier mot ; puis le générique de fin, sobre (le studio, l'auteur, un merci). */
export function ending(freed: string[] = EIGHT): Scene[] {
  const cast = freed.length ? freed.slice(0, 8) : EIGHT;
  return [
    {
      // 1. Au Cœur, la brume se défait : les gardiens reparaissent un à un, la couleur revient.
      act: HEART_ACT,
      enter: 'flash',
      music: 'prologue',
      kicker: T('Épilogue', 'Epilogue'),
      text: [T('La Fadeur se défait comme une brume au soleil.', 'The Blandness comes apart like mist in the sun.'), T('Tout ce qu’elle avait avalé lui échappe enfin. Les saveurs rentrent chez elles.', 'All it had swallowed slips free at last. The flavors are going home.')],
      dur: 9,
      zoom: [1.3, 1.06],
      gray: [0.55, 0],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 0, y: -10 };
      },
      update: (g, c) => {
        const due = Math.min(cast.length, Math.floor((c.t - 0.8) / 0.55) + 1);
        while (c.t > 0.8 && c.n < due) {
          const i = c.n++;
          const a = -Math.PI / 2 + Math.PI / 8 + (i / 8) * TAU;
          const x = Math.round(Math.cos(a) * 104);
          const y = Math.round(Math.sin(a) * 46);
          const col = SPICE_COLOR[cast[i]] ?? '#ffc857';
          guest(g, cast[i], x, y);
          g.ring(x, y - 8, 4, 34, col, 0.45);
          g.burst(x, y - 10, col, 12, 80);
          g.wave(x, y, 4, 30, col, 0.5);
          g.audio.sfx('spawn');
        }
        if (c.m === 0 && c.n >= cast.length && c.t > 6.2) {
          c.m = 1;
          g.player.cheerT = 2.6;
          g.ring(g.player.x, g.player.y - 8, 6, 120, '#ffc857', 0.7);
          g.audio.sfx('clear');
        }
      },
    },
    {
      // 2. Le Jardin des Mille Épices refleurit ; chacun est rentré chez soi.
      act: 4,
      enter: 'iris',
      text: [T('Le Jardin des Mille Épices refleurit.', 'The Garden of a Thousand Spices blooms again.'), T('Poivre, wasabi, safran, menthe… Chaque épice retrouve son gardien, et le monde son goût.', 'Pepper, wasabi, saffron, mint… Each spice finds its guardian again, and the world its taste.')],
      dur: 10,
      zoom: [1.16, 1.04],
      setup: (g, c) => {
        hero(g, -70, 20, 1, 0, 18);
        c.ox = -10;
        g.actor('butterfly', -20, -10, 6, -2);
        g.actor('butterfly', 90, 50, -5, 2);
        g.actor('butterfly', 180, 0, 4, 3);
        g.actor('racoon', 40, 60, 10, 0);
        g.actor('owl', 150, -30, -6, 1);
        guest(g, 'king', -10, -26);
        guest(g, 'tanuki', 70, -16);
        guest(g, 'esprit', 140, 52);
        guest(g, 'frog', 200, -20);
      },
      update: (g, c) => {
        // Des pétales et des lucioles montent de l'herbe.
        const k = Math.floor(c.t * 5);
        if (k !== c.m) {
          c.m = k;
          const p = g.player;
          g.burst(p.x - 90 + ((k * 61) % 220), p.y - 50 + ((k * 37) % 90), ['#ff9ab8', '#ffc857', '#9adf5a'][k % 3], 2, 22);
        }
      },
    },
    {
      // 3. Promesse tenue : le Grand Tanuki régale, Cayenne apporte le piment.
      act: 4,
      enter: 'mosaic',
      talk: [
        { who: 'tanuki', text: T('Hé, le voleur vert ! Les cerisiers sentent bon. Promesse tenue : ce soir, je régale !', 'Hey, green thief! The cherry trees smell sweet. A promise is a promise: dinner’s on me tonight!') },
        C(T('J’ai apporté le piment. Beaucoup de piment.', 'I brought the heat. Lots of heat.'), 'laugh'),
        { who: 'tanuki', text: T('Doucement ! On t’appelle bien « le dernier piment », non ?', 'Easy now! They do call you “the last pepper”, don’t they?') },
        C(T('Plus maintenant. Le Jardin va en refaire des milliers.', 'Not anymore. The Garden will grow thousands more.'), 'smile'),
      ],
      dur: 12,
      zoom: [1.5, 1.6],
      setup: (g, c) => {
        hero(g, -18, 0, 1, 0);
        const t = guest(g, 'tanuki', 24, -2);
        t.face = -1;
        g.bossFace = g.assets.strip('bosses', t.skin + '/Face').frames[0].img;
        g.bossPortrait = guardianUrl('tanuki');
        c.focus = { x: 3, y: -12 };
      },
      update: (g, c) => {
        if (c.line === 1 && c.n === 0) {
          c.n = 1;
          g.player.cheerT = 1.4;
        }
      },
    },
    {
      // 4. Le dernier mot : en gros plan, sans portrait.
      act: 4,
      enter: 'cut',
      speaker: 'Cayenne',
      says: [T('Elle reviendra peut-être. La Fadeur a toujours faim.', 'It might come back. The Blandness is always hungry.'), T('Qu’elle revienne. Moi aussi, j’aurai encore faim.', 'Let it. I’ll still be hungry too.'), T('… Bon ! Qui met la table ?', '…Right! Who’s setting the table?')],
      dur: 10,
      zoom: [1.9, 2.06],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 2, y: -13 };
      },
      update: (g, c) => {
        const p = g.player;
        if (c.line === 0 && !p.swing) g.setView(c.lineT < 1.4 ? -0.8 : 0.7, c.lineT < 1.4 ? -0.3 : 0.5);
        else if (c.line === 1 && c.n === 0) {
          c.n = 1;
          g.setView(0.7, 0.5);
          g.bubble('!', 0.9);
        } else if (c.line === 2 && c.n === 1) {
          c.n = 2;
          p.cheerT = 3;
          g.burst(p.x, p.y - 22, '#ffc857', 10, 50);
          g.audio.sfx('clear');
        }
      },
    },
    // Générique de fin : le studio, l'auteur, un merci. Des plans calmes, en couleurs.
    credits(4, ['', STUDIO], 60, (g) => {
      guest(g, 'tanuki', 40, 10);
      g.actor('butterfly', 10, -20, 5, -1);
      g.actor('butterfly', 110, 30, -4, 2);
    }),
    credits(1, ['', AUTHOR], -40, (g) => {
      guest(g, 'king', -60, 20);
      g.actor('mushroom', -10, 40, 4, 0);
    }),
    {
      act: 5,
      credit: ['', T('Merci d’avoir joué', 'Thank you for playing')],
      music: 'title',
      dur: 6.5,
      zoom: [1.3, 1.5],
      setup: (g, c) => {
        hero(g, 0, 0, 0.7, 0.5);
        c.focus = { x: 0, y: -12 };
        g.player.cheerT = 1.6;
      },
      update: (g, c) => {
        const p = g.player;
        const k = Math.floor(c.t * 4);
        if (k !== c.m) {
          c.m = k;
          g.burst(p.x - 60 + ((k * 47) % 120), p.y - 6 - ((k * 29) % 40), '#ff8a3c', 1, 18);
        }
        // Tout à la fin, l'iris se referme sur lui.
        if (c.t > 5.4) {
          g.irisAt.x = p.x;
          g.irisAt.y = p.y - 12;
          g.iris = Math.max(0, 1 - (c.t - 5.4) / 0.9);
        }
      },
    },
  ];
}

/** Carton du générique de fin : un plan fixe qui glisse lentement sur une terre délivrée. */
function credits(act: number, credit: [string, string], x: number, cast: (g: Game) => void): Scene {
  return {
    act,
    credit,
    music: 'title',
    dur: 4.6,
    zoom: [1.12, 1.02],
    setup: (g, c) => {
      hideHero(g);
      c.focus = { x, y: 10 };
      cast(g);
    },
    update: (g, c, dt) => {
      c.focus!.x += 8 * dt;
    },
  };
}
