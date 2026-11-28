// Dojo : un entraînement guidé dans la Forêt de Jade, qui enseigne le kit de Cayenne geste par
// geste — se déplacer, frapper, coup chargé, ruée, esquive parfaite, parade, tir, rechargement
// parfait, tir secondaire, Ultime. Une consigne à la fois, écrite pour l'appareil en main
// (clavier et souris, manette, tactile) ; chaque geste se valide par une action réussie, que le
// jeu signale d'un appel `game.dojo?.on(…)` à l'endroit où elle réussit.
//
// Les cibles sont des bambous d'entraînement, qui encaissent sans attaquer et se régénèrent, et
// un champi-tourelle qui lance des orbes lentes pour l'esquive et la parade. Pas de vagues ni de
// cartes pendant la leçon. On y entre par le bouton « Entraînement » de l'écran titre, ou par la
// proposition faite avant la toute première partie ; ce choix est gardé dans le navigateur.

import '../ui/dojo.css';
import { T } from '../core/i18n';
import { ENEMIES, look, steer, stop, type Enemy, type EnemyDef } from './enemies';
import type { Game } from './game';
import { FAM, shot } from './patterns';
import { ART_SIZE, artUrl, type Illustration } from './portrait';

/** Réussites que le jeu signale au dojo. */
export type DojoEvent = 'hit' | 'charged' | 'dash' | 'dodge' | 'parry' | 'fire' | 'reload' | 'alt' | 'ult';

/** Libellés des commandes, selon l'appareil (ils s'insèrent dans les consignes). */
interface Keys {
  move: string;
  aim: string;
  attack: string;
  dash: string;
  fire: string;
  alt: string;
  ult: string;
  quit: string;
}

type Device = 'keys' | 'pad' | 'touch';
/** Ce qui occupe le terrain : des bambous d'entraînement, le champi-tourelle, ou rien. */
type Cast = 'none' | 'dummies' | 'turret';

interface Step {
  id: 'move' | DojoEvent;
  kanji: string;
  name: string;
  text: (k: Keys, g: Game) => string;
  /** Nombre de réussites demandées (pixels parcourus pour le déplacement). */
  need: number;
  cast: Cast;
  /** Jauge du HUD et bouton tactile mis en valeur pendant le geste. */
  hud?: string;
  btn?: string;
}

const KEY = 'cayenne.dojo.v1';
/** Durée de l'annonce du champi avant chaque tir (s). */
const WIND = 0.6;

const STEPS: Step[] = [
  {
    id: 'move', kanji: '歩', name: T('Se déplacer', 'Move'), need: 150, cast: 'none',
    text: (k) => T(`Déplacez-vous (${k.move}) pour vous échauffer.`, `Move around (${k.move}) to warm up.`),
  },
  {
    id: 'hit', kanji: '斬', name: T('Frapper', 'Attack'), need: 3, cast: 'dummies', btn: 't-attack',
    text: (k) => T(`Frappez un bambou trois fois de suite (${k.attack}) : le troisième coup balaie large.`, `Hit a bamboo three times in a row (${k.attack}): the third blow sweeps wide.`),
  },
  {
    id: 'charged', kanji: '溜', name: T('Coup chargé', 'Charged attack'), need: 1, cast: 'dummies', btn: 't-attack',
    text: (k) => T(`Frappez, puis maintenez Frappe (${k.attack}) : quand la lame brille et que l’arc doré se referme, relâchez.`, `Attack, then keep holding Attack (${k.attack}): when the blade shines and the golden arc closes, let go.`),
  },
  {
    id: 'dash', kanji: '疾', name: T('Ruée', 'Dash'), need: 2, cast: 'dummies', hud: 'dash-pips', btn: 't-dash',
    text: (k) => T(`Ruez-vous (${k.dash}) : un bond bref, pendant lequel rien ne vous touche. Vous avez deux charges : enchaînez deux ruées.`, `Dash (${k.dash}): a quick burst during which nothing can hurt you. You have two charges: chain two dashes.`),
  },
  {
    id: 'dodge', kanji: '躱', name: T('Esquive parfaite', 'Perfect dodge'), need: 1, cast: 'turret', btn: 't-dash',
    text: (k) => T(`Le champi lance une grosse orbe lente. Juste avant qu’elle vous touche, traversez-la d’une ruée (${k.dash}) : le temps ralentit.`, `The shroom launches a big, slow orb. Just before it hits you, dash through it (${k.dash}): time slows down.`),
  },
  {
    id: 'parry', kanji: '弾', name: T('Parade', 'Parry'), need: 3, cast: 'turret', btn: 't-attack',
    text: (k) => T(`Tranchez les petites orbes orange d’un coup de lame (${k.attack}). Les grosses orbes violettes lui résistent : esquivez-les.`, `Cut the small orange orbs down with your blade (${k.attack}). Big purple orbs resist it: dodge those.`),
  },
  {
    id: 'fire', kanji: '撃', name: T('Tirer', 'Shoot'), need: 10, cast: 'dummies', btn: 't-special',
    text: (k) => T(`Maintenez Tirer (${k.fire}) pour arroser les bambous. ${k.aim}`, `Hold Fire (${k.fire}) to pepper the bamboo. ${k.aim}`),
  },
  {
    id: 'reload', kanji: '填', name: T('Rechargement parfait', 'Perfect reload'), need: 1, cast: 'dummies', hud: 'spec', btn: 't-special',
    text: (k) => T(`Videz le chargeur. Pendant le rechargement, appuyez de nouveau sur Tirer (${k.fire}) quand le curseur traverse la zone dorée.`, `Empty the magazine. While it reloads, press Fire (${k.fire}) again as the cursor crosses the golden zone.`),
  },
  {
    id: 'alt', kanji: '槍', name: T('Tir secondaire', 'Alt-fire'), need: 1, cast: 'dummies', hud: 'alt', btn: 't-alt',
    text: (k, g) => T(`Lancez le tir secondaire (${k.alt}) : ${g.player.ranged.alt.name}, qui se recharge en quelques secondes.`, `Use your alt-fire (${k.alt}): ${g.player.ranged.alt.name}, which recharges in a few seconds.`),
  },
  {
    id: 'ult', kanji: '辛', name: T('Ultime', 'Ultimate'), need: 1, cast: 'dummies', hud: 'ult', btn: 't-ult',
    text: (k) => T(`Votre jauge d’Ultime est pleine : déclenchez Mille Piments (${k.ult}). En partie, elle se remplit en combattant.`, `Your Ultimate gauge is full: unleash Thousand Peppers (${k.ult}). In a run, it fills up as you fight.`),
  },
];

/** Place des trois bambous, devant Cayenne (en pixels, côté de son regard). */
const DUMMY_AT: [number, number][] = [
  [50, -18],
  [56, 20],
  [92, 2],
];

function recall(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Retient que l'entraînement a été fait (`done`) ou décliné (`later`) ; « fait » l'emporte. */
function remember(v: 'done' | 'later'): void {
  try {
    if (v === 'later' && recall() === 'done') return;
    localStorage.setItem(KEY, v);
  } catch {
    /* sans stockage, la proposition reviendra à la prochaine visite */
  }
}

/** Faut-il proposer l'entraînement ? Seulement avant la toute première partie, une fois. */
export function dojoOffer(g: Game): boolean {
  return !recall() && g.best.wave === 0;
}

/** Après le prologue de la première partie : « Apprendre les gestes ? » Oui lance le dojo, puis
 * la partie ; Plus tard lance la partie aussitôt. */
export function offerDojo(g: Game): void {
  stage(g, () => g.newRun(), true).offer();
}

/** Lance l'entraînement (bouton de l'écran titre) ; `then` reprend la main à la fin. */
export function startDojo(g: Game, then: () => void): void {
  stage(g, then, false).begin();
}

/** Prépare le terrain : une partie neuve dans la Forêt de Jade, sans vagues. */
function stage(g: Game, then: () => void, first: boolean): Dojo {
  // Partie d'entraînement : l'échelle de Scoville n'y pique pas.
  g.newRun(true);
  g.director.phase = 'idle';
  g.ui.bannerOff();
  const d = new Dojo(g, then, first);
  g.dojo = d;
  return d;
}

export class Dojo {
  /** Geste en cours (-1 : présentation), avancée, minuterie (présentation, réussite). */
  private i = -1;
  private n = 0;
  private t = 0;
  private ok = false;
  private hint = '';
  /** Déplacement : dernière position vue. */
  private lx = 0;
  private ly = 0;
  /** Charge de la lame et blessure à l'image précédente (pour reconnaître un essai manqué). */
  private chg = 0;
  private hurt = 0;
  private missed = false;
  private ultOn = false;
  private shots = 0;
  private cast: Enemy[] = [];
  private castKind: Cast = 'none';
  private respawn: { kind: 'dummy' | 'turret'; x: number; y: number; t: number }[] = [];
  private dummyDef: EnemyDef;
  private turretDef: EnemyDef;
  private app = document.getElementById('app');
  private card: HTMLElement | null = null;
  private modal: HTMLElement | null = null;
  /** Ce que font Échap, Start ou B quand une fenêtre du dojo est ouverte. */
  private back: (() => void) | null = null;
  private painted = '';
  private shown = '';
  private entered = -2;
  private lit: HTMLElement[] = [];
  private leaving = false;

  constructor(
    private g: Game,
    private then: () => void,
    /** Proposé avant la première partie : la fin lance la partie au lieu de revenir au titre. */
    private first: boolean,
  ) {
    // Un bambou d'entraînement : il ne bouge pas, ne frappe pas et se remet de chaque coup.
    this.dummyDef = { ...ENEMIES.bamboo, id: 'dummy', name: T('Bambou d’entraînement', 'Training bamboo'), sprites: ['BambooYellow'], ai: (e, gg, dt) => this.hold(e, gg, dt), hp: 300, dmg: 0, speed: 0, kb: 0.35, contact: false, p: undefined };
    // Le champi-tourelle : immobile lui aussi, il annonce chaque tir puis lance une orbe lente.
    this.turretDef = { ...ENEMIES.mushroom, id: 'turret', name: T('Champi-tourelle', 'Shroom turret'), sprites: ['Mushroom'], ai: (e, gg, dt) => this.turret(e, gg, dt), hp: 300, dmg: 4, speed: 0, kb: 0, contact: false, shot: { color: FAM.big.color } };
  }

  // ── Déroulé ───────────────────────────────────────────────────────────────

  offer(): void {
    const g = this.g;
    g.state = 'pause';
    g.audio.music(g.world.biome.music, true);
    this.ask({
      kicker: T('Première partie', 'First run'),
      title: T('Apprendre les gestes ?', 'Learn the moves?'),
      text: T('Un court entraînement dans la Forêt de Jade : dix gestes, un à la fois. Il reste accessible depuis l’écran titre.', 'A short training session in the Jade Forest: ten moves, one at a time. You can always find it on the title screen.'),
      art: 'repos',
      buttons: [
        [T('Oui', 'Yes'), () => this.begin(), true],
        [T('Plus tard', 'Later'), () => this.decline()],
      ],
      back: () => this.decline(),
    });
  }

  /** Plus tard : la partie commence ici même, la vague 1 arrive. */
  private decline(): void {
    const g = this.g;
    remember('later');
    this.cleanup();
    g.state = 'play';
    g.ui.screen('play');
    g.audio.music(g.world.biome.music);
    g.director.beginAct(g);
  }

  begin(): void {
    const g = this.g;
    this.close();
    g.state = 'play';
    g.ui.screen('play');
    g.audio.music(g.world.biome.music);
    g.audio.sfx('start');
    // Cayenne ne peut pas tomber à l'entraînement : il se remet vite de chaque coup.
    g.player.regen = 6;
    this.app?.classList.add('dojo-on');
    const wave = document.querySelector('#hud .wave');
    if (wave && !this.card) {
      this.card = document.createElement('div');
      this.card.id = 'dojo-card';
      this.card.className = 'plate';
      this.card.setAttribute('role', 'status');
      this.card.setAttribute('aria-live', 'polite');
      wave.appendChild(this.card);
    }
    g.ui.banner({ kicker: g.world.biome.name, title: T('Entraînement', 'Training'), kanji: '道', quote: T('Dix gestes, un à la fois.', 'Ten moves, one at a time.'), lines: [], kind: 'wave' });
    this.i = -1;
    this.t = 2.2;
    this.draw();
  }

  /** Échap, Start (ou la page masquée) : une fenêtre ouverte se referme comme son bouton
   * « retour » ; en pleine leçon, on propose de quitter. Vrai si le dojo s'en est chargé. */
  pause(): boolean {
    if (this.leaving) return true;
    if (this.back) {
      this.back();
      return true;
    }
    if (this.g.state !== 'play') return false;
    this.askQuit();
    return true;
  }

  private askQuit(): void {
    const g = this.g;
    g.state = 'pause';
    g.audio.music(g.world.biome.music, true);
    this.ask({
      kicker: this.i >= 0 ? T(`Entraînement · geste ${this.i + 1} sur ${STEPS.length}`, `Training · move ${this.i + 1} of ${STEPS.length}`) : T('Entraînement', 'Training'),
      title: T('Quitter l’entraînement ?', 'Leave training?'),
      text: this.first ? T('La partie commencera aussitôt. L’entraînement reste accessible depuis l’écran titre.', 'Your run will start right away. Training stays available from the title screen.') : T('Vous pourrez le reprendre depuis l’écran titre.', 'You can come back to it from the title screen.'),
      buttons: [
        [T('Continuer', 'Keep training'), () => this.resume(), true],
        [this.first ? T('Commencer la partie', 'Start the run') : T('Quitter', 'Leave'), () => this.quit()],
      ],
      back: () => this.resume(),
    });
  }

  private resume(): void {
    const g = this.g;
    this.close();
    g.state = 'play';
    g.audio.music(g.world.biome.music);
  }

  private quit(): void {
    remember('later');
    this.finish();
  }

  /** Les dix gestes sont faits : un dernier mot sur l'Adrénaline, puis on rend la main. */
  private complete(): void {
    const g = this.g;
    remember('done');
    g.state = 'pause';
    g.audio.music(g.world.biome.music, true);
    g.audio.sfx('pick');
    this.ask({
      kicker: T(`Entraînement · ${STEPS.length} gestes`, `Training · ${STEPS.length} moves`),
      title: T('Entraînement terminé', 'Training complete'),
      text: T('Dernier conseil : l’Adrénaline gagne un niveau tous les trois ennemis abattus sans être touché, et s’efface au premier coup reçu.', 'One last tip: Adrenaline gains a level for every three kills without taking a hit, and vanishes the moment you get hit.'),
      art: 'repos',
      buttons: [[this.first ? T('Commencer la partie', 'Start the run') : T('Écran titre', 'Title screen'), () => this.finish(), true]],
      back: () => this.finish(),
    });
  }

  /** Fondu au noir, on range le dojo, puis la suite (écran titre ou première partie). */
  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.g.ui.fade(() => {
      this.cleanup();
      this.then();
    });
  }

  private cleanup(): void {
    this.close();
    this.light(null);
    this.card?.remove();
    this.card = null;
    this.app?.classList.remove('dojo-on');
    if (this.g.dojo === this) this.g.dojo = null;
  }

  // ── Réussites ─────────────────────────────────────────────────────────────

  /** Le jeu signale une action réussie (`n` : projectiles tranchés, 0 si la lame a ricoché). */
  on(ev: DojoEvent, n = 1): void {
    const s = STEPS[this.i];
    if (!s || this.ok || this.leaving || s.id !== ev) return;
    const p = this.g.player;
    switch (ev) {
      case 'hit': {
        // Le combo compte si chaque coup porte, dans l'ordre ; l'estocade en ruée n'en est pas.
        const k = p.swing?.kind;
        if (k !== 'slash' && k !== 'heavy') return;
        this.n = p.combo === this.n ? this.n + 1 : p.combo === 0 ? 1 : 0;
        break;
      }
      case 'dash':
        // Deux ruées enchaînées : la seconde part avant que la première charge revienne.
        this.n = p.dashMax - p.dashCharges;
        if (p.dashCharges > 0) {
          this.g.audio.sfx('coin');
          return;
        }
        break;
      case 'parry':
        if (!n) {
          this.tip(T('La lame ricoche : les grosses orbes s’esquivent.', 'The blade glances off: big orbs must be dodged.'));
          return;
        }
        this.n += n;
        break;
      case 'ult':
        // Validé quand Mille Piments s'achève, sur sa déflagration.
        this.ultOn = true;
        return;
      default:
        this.n += n;
    }
    if (this.n >= s.need) this.succeed();
    else if (s.need <= 5 && this.n > 0) this.g.audio.sfx('coin');
  }

  private succeed(): void {
    const g = this.g;
    const p = g.player;
    this.ok = true;
    this.n = STEPS[this.i].need;
    this.t = 1.4;
    this.hint = '';
    this.light(null);
    g.audio.sfx('clear');
    g.ring(p.x, p.y - 8, 4, 26, '#7dff9a', 0.4);
    g.vfx.sparkle(p.x, p.y - 12, '#96f5a8', 8);
    g.input.rumble(0.1, 0.4, 90);
  }

  private tip(text: string): void {
    this.hint = text;
  }

  /** Passe au geste `i` : la consigne change, le terrain se garnit de ce qu'il faut. */
  private go(i: number): void {
    const g = this.g;
    const p = g.player;
    const s = STEPS[i];
    this.i = i;
    this.n = 0;
    this.ok = false;
    this.hint = '';
    this.lx = p.x;
    this.ly = p.y;
    this.chg = 0;
    this.hurt = p.hurtT;
    this.missed = false;
    this.ultOn = false;
    this.shots = 0;
    this.setCast(s.cast);
    if (s.id === 'fire' || s.id === 'reload') {
      p.ammo = p.ammoMax;
      p.fullT = 0;
    }
    if (s.id === 'alt') p.altCd = 0;
    if (s.id === 'ult') {
      p.ult = 0;
      g.charge(100);
    }
    this.light(s);
    g.audio.sfx('hover');
  }

  /** À chaque image de jeu : le geste en cours, le terrain, la consigne. */
  update(_dt: number, rdt: number): void {
    if (this.leaving) return;
    const g = this.g;
    const p = g.player;
    if (p.hp < p.maxHp * 0.3) p.hp = p.maxHp;
    this.keepCast(rdt);
    if (this.i < 0 || this.ok) {
      this.t -= rdt;
      if (this.t <= 0) {
        if (this.i + 1 < STEPS.length) this.go(this.i + 1);
        else this.complete();
      }
    } else this.watch();
    this.draw();
  }

  /** Ce qui se juge d'une image à l'autre : distance parcourue, combo rompu, essais manqués. */
  private watch(): void {
    const g = this.g;
    const p = g.player;
    const s = STEPS[this.i];
    const hurt = p.hurtT > this.hurt;
    this.hurt = p.hurtT;
    switch (s.id) {
      case 'move':
        if (p.moving && !p.dashing) this.n += Math.hypot(p.x - this.lx, p.y - this.ly);
        this.lx = p.x;
        this.ly = p.y;
        if (this.n >= s.need) this.succeed();
        break;
      case 'hit':
        if (this.n > 0 && p.comboT <= 0) this.n = 0;
        break;
      case 'charged': {
        const c = p.charge ?? 0;
        if (this.chg > 0 && this.chg < 1 && c === 0 && !p.dashing && p.hurtT <= 0) this.tip(T('Trop tôt : attendez que l’arc doré se referme.', 'Too soon: wait for the golden arc to close.'));
        this.chg = c;
        break;
      }
      case 'dash':
        this.n = p.dashMax - p.dashCharges;
        break;
      case 'dodge':
      case 'parry':
        if (hurt) this.tip(s.id === 'dodge' ? T('Touché : ruez-vous quand l’orbe est presque sur vous.', 'Hit! Dash when the orb is almost on you.') : T('Touché : frappez l’orbe quand elle arrive à portée de lame.', 'Hit! Strike the orb as it comes within reach of your blade.'));
        break;
      case 'reload':
        if (p.fullT > 0 && p.perfectTried && !this.missed) {
          this.missed = true;
          this.tip(T('Raté : laissez le chargeur se remplir, puis recommencez.', 'Missed: let the magazine refill, then try again.'));
        }
        if (p.fullT <= 0) this.missed = false;
        // Nouvel essai : la barre réapparaît, le conseil s'efface.
        else if (!p.perfectTried) this.hint = '';
        break;
      case 'ult':
        if (this.ultOn && p.ultT <= 0) this.succeed();
        else if (!this.ultOn && p.ultT <= 0 && p.ult < 100) g.charge(100);
        break;
      default:
    }
  }

  // ── Terrain : bambous d'entraînement et champi-tourelle ─────────────────

  private setCast(kind: Cast): void {
    if (kind === this.castKind) return;
    const g = this.g;
    const p = g.player;
    this.castKind = kind;
    for (const e of this.cast) {
      if (e.dead) continue;
      g.fx('smoke', e.x, e.y - 7, { fps: 14 });
      e.dead = true;
    }
    this.cast = [];
    this.respawn = [];
    if (kind === 'dummies') {
      DUMMY_AT.forEach(([ox, oy], k) => {
        const [x, y] = this.spot(p.x + ox * (p.face || 1), p.y + oy);
        this.spawn('dummy', x, y, k * 0.12);
      });
    } else if (kind === 'turret') {
      const [x, y] = this.turretSpot();
      this.spawn('turret', x, y);
    }
    if (kind !== 'none') g.audio.sfx('spawn');
  }

  private spawn(kind: 'dummy' | 'turret', x: number, y: number, delay = 0): Enemy {
    const turret = kind === 'turret';
    const e = this.g.spawnEnemy(turret ? 'mushroom' : 'bamboo', x, y, delay);
    e.def = turret ? this.turretDef : this.dummyDef;
    e.skin = e.def.sprites[0];
    e.hue = 0;
    e.elite = false;
    e.scale = turret ? 1.25 : 1;
    e.hp = e.maxHp = e.def.hp;
    e.m = e.hp;
    e.dmg = e.def.dmg;
    e.contact = false;
    e.tx = x;
    e.ty = y;
    e.state = 'idle';
    e.t = turret ? 1.3 : 0;
    this.cast.push(e);
    return e;
  }

  /** Une place libre près de (x, y), loin des arbres et des rochers. */
  private spot(x: number, y: number): [number, number] {
    const w = this.g.world;
    if (!w.blocked(x, y, 9)) return [x, y];
    for (let r = 12; r <= 72; r += 12) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const sx = x + Math.cos(a) * r;
        const sy = y + Math.sin(a) * r * 0.8;
        if (!w.blocked(sx, sy, 9)) return [sx, sy];
      }
    }
    return [x, y];
  }

  /** Le champi se poste à une centaine de pixels de Cayenne, la ligne de tir dégagée. */
  private turretSpot(): [number, number] {
    const g = this.g;
    const p = g.player;
    const w = g.world;
    const base = (p.face || 1) > 0 ? 0 : Math.PI;
    for (const off of [0, 0.4, -0.4, 0.8, -0.8, Math.PI, Math.PI - 0.5, Math.PI + 0.5, 1.6, -1.6]) {
      const a = base + off;
      const x = p.x + Math.cos(a) * 104;
      const y = p.y + Math.sin(a) * 80;
      if (w.blocked(x, y, 10)) continue;
      let clear = true;
      for (let k = 1; k < 12 && clear; k++) clear = !w.blocked(x + ((p.x - x) * k) / 12, y + ((p.y - y) * k) / 12, 3);
      if (clear) return [x, y];
    }
    return this.spot(p.x + 104 * Math.cos(base), p.y);
  }

  /** Une cible abattue malgré tout (par l'Ultime, au plus) revient à sa place un instant plus tard. */
  private keepCast(rdt: number): void {
    for (const e of this.cast) if (e.dead) this.respawn.push({ kind: e.def === this.turretDef ? 'turret' : 'dummy', x: e.tx, y: e.ty, t: 1.2 });
    if (this.cast.some((e) => e.dead)) this.cast = this.cast.filter((e) => !e.dead);
    for (let k = this.respawn.length - 1; k >= 0; k--) {
      const r = this.respawn[k];
      r.t -= rdt;
      if (r.t > 0) continue;
      this.respawn.splice(k, 1);
      this.spawn(r.kind, r.x, r.y);
    }
  }

  /** Reste à sa place, tourné vers Cayenne, et reprend des forces dès qu'on le laisse souffler. */
  private hold(e: Enemy, g: Game, dt: number): void {
    const dx = e.tx - e.x;
    const dy = e.ty - e.y;
    const d = Math.hypot(dx, dy);
    // Ramené près de Cayenne par la laisse des ennemis : sa place est désormais ici.
    if (d > 60) {
      e.tx = e.x;
      e.ty = e.y;
    } else if (d > 2) steer(e, dx / d, dy / d, Math.min(36, d * 4), dt, 6);
    else stop(e, dt);
    look(e, g.player.x - e.x, g.player.y - e.y);
    if (e.hp < e.m) e.pt = 0;
    e.pt += dt;
    if (e.pt > 0.8) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.8 * dt);
    e.m = e.hp;
  }

  /** Esquive : une grosse orbe à la fois. Parade : une petite orbe, et une grosse de temps en
   * temps, pour montrer qu'elle résiste. Chaque tir est annoncé (lueur au-dessus du champi). */
  private turret(e: Enemy, g: Game, dt: number): void {
    this.hold(e, g, dt);
    const s = STEPS[this.i];
    const mode = s && !this.ok ? s.id : null;
    if (mode !== 'dodge' && mode !== 'parry') {
      e.state = 'idle';
      e.t = Math.max(e.t, 0.8);
      return;
    }
    if (e.state === 'wind') {
      e.t -= dt;
      e.tele = { kind: 'charge', r: 6, p: 1 - Math.max(0, e.t) / WIND };
      if (e.t > 0) return;
      const x = e.x;
      const y = e.y - 6 * e.scale;
      const a = Math.atan2(g.player.y - 7 - y, g.player.x - x);
      if (mode === 'dodge') shot(g, x, y, a, 44, e.dmg, { fam: 'big', home: 0.7, life: 3.6 });
      else {
        this.shots++;
        shot(g, x, y, a, 50, e.dmg, { fam: 'orb', home: 0.9, life: 3.4 });
        if (this.shots % 3 === 0) shot(g, x, y, a + 0.55, 40, e.dmg, { fam: 'big', home: 0.5, life: 3.8 });
      }
      e.pose = 0.3;
      g.sfxAt('shoot', e.x);
      e.state = 'idle';
      e.t = mode === 'dodge' ? 0.9 : 1.15;
      return;
    }
    // L'esquive se joue sur une orbe à la fois : le champi attend que la précédente ait fini.
    if (mode === 'dodge' && g.bullets.some((b) => !b.friendly)) return;
    e.t -= dt;
    if (e.t <= 0) {
      e.state = 'wind';
      e.t = WIND;
      this.turretDef.shot.color = mode === 'dodge' ? FAM.big.color : FAM.orb.color;
    }
  }

  // ── Affichage ─────────────────────────────────────────────────────────────

  private device(): Device {
    if (this.g.input.usingPad) return 'pad';
    return this.app?.classList.contains('touch') ? 'touch' : 'keys';
  }

  /** Libellés des commandes, sans article : ils vont entre parenthèses dans les consignes. */
  private keys(dev: Device): Keys {
    const r = this.g.player.ranged;
    if (dev === 'pad')
      return {
        move: T('stick gauche', 'left stick'),
        aim: T('Visez au stick droit.', 'Aim with the right stick.'),
        attack: '<kbd>X</kbd>',
        dash: '<kbd>A</kbd>',
        fire: '<kbd>R2</kbd>',
        alt: '<kbd>Y</kbd>',
        ult: '<kbd>L1</kbd>',
        quit: '<kbd>Start</kbd>',
      };
    if (dev === 'touch')
      return {
        move: T('glissez le doigt à gauche de l’écran', 'drag on the left side of the screen'),
        aim: T('La visée est automatique.', 'Aiming is automatic.'),
        attack: T('bouton <b>Frappe</b>', '<b>Attack</b> button'),
        dash: T('bouton <b>Ruée</b>', '<b>Dash</b> button'),
        fire: T(`bouton <b>${r.name}</b>`, `<b>${r.name}</b> button`),
        alt: T(`bouton <b class="jp">${r.alt.kanji}</b>`, `<b class="jp">${r.alt.kanji}</b> button`),
        ult: T('bouton <b>Ultime</b>', '<b>Ult</b> button'),
        quit: '<b>II</b>',
      };
    return {
      move: T('<kbd>ZQSD</kbd> ou flèches', '<kbd>WASD</kbd> or arrow keys'),
      aim: T('Visez à la souris.', 'Aim with the mouse.'),
      attack: T('<kbd>clic gauche</kbd> ou <kbd>J</kbd>', '<kbd>left click</kbd> or <kbd>J</kbd>'),
      dash: T('<kbd>Espace</kbd>', '<kbd>Space</kbd>'),
      fire: T('<kbd>clic droit</kbd> ou <kbd>K</kbd>', '<kbd>right click</kbd> or <kbd>K</kbd>'),
      alt: '<kbd>E</kbd>',
      ult: '<kbd>F</kbd>',
      quit: T('<kbd>Échap</kbd>', '<kbd>Esc</kbd>'),
    };
  }

  /** Met en valeur la jauge du HUD et le bouton tactile du geste (rien si `s` est nul). */
  private light(s: Step | null): void {
    for (const el of this.lit) el.classList.remove('dj-hl');
    this.lit = [];
    if (!s) return;
    for (const id of [s.hud, s.btn]) {
      const el = id ? document.getElementById(id) : null;
      if (!el) continue;
      el.classList.add('dj-hl');
      this.lit.push(el);
    }
  }

  /** La consigne : refaite quand le geste, l'appareil, l'état ou le conseil changent ; seule la
   * jauge d'avancée suit chaque image. */
  private draw(): void {
    const card = this.card;
    if (!card) return;
    const s = STEPS[this.i];
    card.hidden = !s;
    if (!s) return;
    const dev = this.device();
    const key = [this.i, dev, this.ok, this.hint, this.g.player.ranged.id].join('|');
    if (key !== this.painted) {
      this.painted = key;
      this.shown = '';
      const k = this.keys(dev);
      const n = STEPS.length;
      const bar = s.need > 5;
      const steps = STEPS.map((_, j) => `<i class="${j < this.i || (j === this.i && this.ok) ? 'done' : j === this.i ? 'cur' : ''}"></i>`).join('');
      card.className = 'plate' + (this.ok ? ' ok' : '');
      card.innerHTML =
        `<div class="dj-kicker">${T('Entraînement', 'Training')} · ${this.i + 1} / ${n}</div>` +
        `<div class="dj-head"><span class="dj-seal jp" aria-hidden="true">${s.id === 'alt' ? this.g.player.ranged.alt.kanji : s.kanji}</span><span class="dj-name">${s.name}</span></div>` +
        `<p class="dj-text">${s.text(k, this.g)}</p>` +
        (this.ok
          ? `<div class="dj-done">${T('Réussi !', 'Nice!')}</div>`
          : `<div class="dj-prog${bar ? ' bar' : ''}">${bar ? '<b></b>' : Array.from({ length: s.need }, () => '<i></i>').join('')}</div>`) +
        (this.hint ? `<p class="dj-hint">${this.hint}</p>` : '') +
        `<div class="dj-foot"><span class="dj-steps" aria-hidden="true">${steps}</span><span>${T(`${k.quit} : quitter`, `${k.quit}: leave`)}</span></div>`;
      // Chaque nouveau geste entre en glissant ; un conseil ou un changement d'appareil, non.
      if (this.entered !== this.i) {
        this.entered = this.i;
        void card.offsetWidth;
        card.classList.add('in');
      }
    }
    if (this.ok) return;
    const prog = Math.min(s.need, Math.floor(this.n));
    const shown = String(prog);
    if (shown === this.shown) return;
    this.shown = shown;
    const box = card.querySelector('.dj-prog');
    if (!box) return;
    if (s.need > 5) (box.firstElementChild as HTMLElement).style.width = `${(100 * prog) / s.need}%`;
    else box.querySelectorAll('i').forEach((el, j) => el.classList.toggle('on', j < prog));
  }

  /** Petite fenêtre du dojo (proposition, quitter, fin), au-dessus du jeu figé. */
  private ask(o: { kicker: string; title: string; text: string; art?: Illustration; buttons: [string, () => void, boolean?][]; back: () => void }): void {
    this.close();
    const el = document.createElement('section');
    el.className = 'screen';
    el.id = 'dojo-ask';
    const panel = document.createElement('div');
    panel.className = 'panel' + (o.art ? ' with-art' : '');
    if (o.art) {
      const img = document.createElement('img');
      img.className = 'art';
      img.alt = '';
      img.draggable = false;
      img.src = artUrl(o.art);
      img.style.setProperty('--w', String(ART_SIZE[o.art][0]));
      img.style.setProperty('--h', String(ART_SIZE[o.art][1]));
      panel.appendChild(img);
    }
    const head = document.createElement('div');
    head.className = 'dj-ask-head';
    head.innerHTML = `<div class="kicker">${o.kicker}</div><h2>${o.title}</h2><p class="dj-ask-text">${o.text}</p>`;
    panel.appendChild(head);
    const row = document.createElement('div');
    row.className = 'row';
    for (const [label, f, primary] of o.buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (primary ? ' primary' : '');
      b.textContent = label;
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        b.blur();
        if (this.modal === el) f();
      });
      b.addEventListener('pointerenter', () => this.g.audio.sfx('hover'));
      row.appendChild(b);
    }
    panel.appendChild(row);
    el.appendChild(panel);
    const ui = document.getElementById('ui');
    ui?.insertBefore(el, document.getElementById('vfx'));
    this.modal = el;
    this.back = o.back;
    row.querySelector<HTMLElement>('.primary')?.focus({ preventScroll: true });
  }

  private close(): void {
    this.modal?.remove();
    this.modal = null;
    this.back = null;
  }
}
