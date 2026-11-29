// Cœur du jeu : Cayenne, le combat, les pouvoirs des épices et le déroulé d'une partie.

import type { Assets, Strip } from '../core/assets';
import type { AudioSys, Sfx } from '../core/audio';
import type { Input } from '../core/input';
import { T } from '../core/i18n';
import { loadSettings, type Settings } from '../core/settings';
import { ctxOf, makeCanvas, rgbToHex } from '../core/pixel';
import type { Renderer } from '../core/renderer';
import { angDiff, Rng, TAU } from '../core/rng';
import type { UI } from '../ui/ui';
import { Art } from './art';
import { MELEE, RANGED, ULT, type MeleeDef, type RangedDef } from './arsenal';
import { Attract } from './attract';
import type { Fam } from './patterns';
import { BOSSES, phase as guardianPhase } from './bosses';
import { attackCue, teleCue } from './cues';
import { Director, roman } from './director';
import type { Dojo } from './dojo';
import { Finale } from './finale';
import { ENEMIES, look, type Enemy, type EnemyDef, type Shot, type Telegraph } from './enemies';
import { HeroRig, type HeroState } from './hero';
import { renderGame } from './render';
import { echo, LORE, opening, pickTalk, type Cine, type Line, type Scene } from './story';
import { guardianUrl } from './portrait';
import { rollChoices, type UpgradeDef } from './upgrades';
import { applyRoots, harvest, isUnlocked, meta, note, saveMeta } from './meta';
import { applyHeat, noHeat } from './scoville';
import { eliteDeath, eliteHit, eliteThink, eliteTick, resetElites, rollAffix, tapeAfter, tapeShock, tapeShot } from './elites';
import { Vfx } from './vfx';
import { biomeFor, biomeForAct, cycleOf, Kind, landIds, LEAVES, World, type Decor } from './world';

export interface Player extends HeroState {
  /** Impulsion passagère (fente, recul). */
  lx: number;
  ly: number;
  hp: number;
  maxHp: number;
  dmgMult: number;
  atkSpeed: number;
  speedMult: number;
  crit: number;
  critMult: number;
  rangeMult: number;
  armor: number;
  regen: number;
  dashMax: number;
  dashCharges: number;
  dashCd: number;
  dashT: number;
  atkT: number;
  combo: number;
  comboT: number;
  /** > 0 : engagé dans un coup (déplacement ralenti). */
  swingT: number;
  /** Akimbo : balles restantes, taille du chargeur, cadence et rechargement. */
  ammo: number;
  ammoMax: number;
  gunCd: number;
  reloadT: number;
  reloadMult: number;
  inv: number;
  powers: Record<string, number>;
  shieldUp: boolean;
  shieldT: number;
  seedT: number;
  boltT: number;
  orbitA: number;
  ghostT: number;
  /** Temps avant le prochain pas (poussière sous les pieds). */
  stepT: number;
  trailT: number;
  /** Une frappe a déjà été portée pendant la ruée en cours. */
  dashHit: boolean;
  /** Fenêtre d'esquive parfaite ouverte au départ de la ruée, et déjà récompensée ou non. */
  dodgeT: number;
  dodged: boolean;
  /** Après une esquive parfaite : le prochain coup d'épée est une riposte (coup critique). */
  riposteT: number;
  /** Rechargement complet (chargeur vidé) : temps restant et durée, tentative de rechargement
   * parfait déjà jouée, et « Surcharge » qui renforce les tirs après un rechargement parfait. */
  fullT: number;
  fullDur: number;
  perfectTried: boolean;
  surgeT: number;
  /** Recharge du tir secondaire (s). */
  altCd: number;
  /** Modificateurs des épices maudites et des racines : soins reçus, charge de l'Ultime, recharge
   * de la ruée, cadence de tir, PV rendus par ennemi vaincu, soin des cœurs. */
  healMult: number;
  ultMult: number;
  dashCdMult: number;
  fireMult: number;
  killHeal: number;
  heartMult: number;
  /** Armes portées (arsenal). */
  melee: MeleeDef;
  ranged: RangedDef;
  /** Ultime : charge (0 → 100), temps restant une fois déclenché, cadences de ses salves. */
  ult: number;
  ultT: number;
  ultFire: number;
  ultNova: number;
  /** Adrénaline : niveau (0 à 5), gagné en abattant des ennemis sans être touché ; perdu au premier coup. */
  adr: number;
  adrKills: number;
  dead: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  age: number;
  friendly: boolean;
  pierce: number;
  kind: 'orb' | 'ember' | 'seed' | 'nail' | 'shot' | 'pellet' | 'kunai';
  shot: Shot;
  hit: Set<number> | null;
  /** Projectile ennemi d'une famille (motifs) : son allure et ses mouvements propres. */
  fam?: Fam;
  acc?: number;
  min?: number;
  max?: number;
  curve?: number;
  hold?: number;
  launch?: number;
  split?: number;
  splitN?: number;
  home?: number;
  /** Né à bout portant de Cayenne : inoffensif tant que son âge n'a pas atteint ce délai. */
  arm?: number;
  /** Qui l'a lancé (nom affiché à la défaite). */
  src?: string;
  /** Tir secondaire : brise le bouclier d'une élite au lieu de s'y arrêter. */
  brk?: boolean;
}

/** Ce qui a touché Cayenne : la nature du coup, pour l'écran de défaite. */
export type HitKind = 'orb' | 'bolt' | 'big' | 'mine' | 'contact' | 'zone' | 'shock' | 'beam' | 'strike';

/** Onde de choc au sol : un anneau qui s'élargit ; on le franchit d'une ruée. */
export interface Shock {
  x: number;
  y: number;
  r: number;
  speed: number;
  max: number;
  w: number;
  dmg: number;
  hit: boolean;
  /** Brèche : largeur (rad) et direction. */
  gap: number;
  gapA: number;
  src?: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
  glow: boolean;
  /** Étincelle : dessinée comme un trait couché sur sa vitesse, long d'au plus `len` pixels. */
  len?: number;
  /** Hauteur du sol : la particule y rebondit puis s'y pose. */
  floor?: number;
  /** S'efface en fondu (poussière, fumée) au lieu de rétrécir. */
  fade?: boolean;
  /** Frottement de l'air (3 par défaut). */
  drag?: number;
}

export interface FloatText {
  x: number;
  y: number;
  life: number;
  max: number;
  text: string;
  color: string;
  size: number;
}

export interface Slash {
  x: number;
  y: number;
  follow: boolean;
  a: number;
  r: number;
  half: number;
  t: number;
  dur: number;
  dir: number;
  color: string;
}

export interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  t: number;
  dur: number;
  color: string;
  /** Couchée sur le sol (ride sur l'eau, onde de choc) : dessinée en ellipse, sous les personnages. */
  flat?: boolean;
}

export interface Bolt {
  pts: number[];
  t: number;
}

/** Flammes laissées par Cayenne (Paprika Fumé). */
export interface Zone {
  x: number;
  y: number;
  r: number;
  t: number;
  tick: number;
  dmg: number;
}

/** Zone d'impact ennemie : annoncée (`warn`), puis éventuellement persistante. */
export interface Hazard {
  x: number;
  y: number;
  r: number;
  t: number;
  warn: number;
  dmg: number;
  color: string;
  linger: number;
  fx?: string;
  tick: number;
  /** À l'impact : un anneau de `burst` orbes, ou une onde de choc de rayon `shock`. */
  burst?: number;
  shock?: number;
  src?: string;
}

/** Projectile en cloche (purement visuel : l'impact est une zone). */
export interface Lob {
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  shot: Shot;
}

export interface Beam {
  x: number;
  y: number;
  a: number;
  len: number;
  t: number;
  dur: number;
  w: number;
  dmg: number;
  hit: boolean;
  /** Rayon qui balaie (rad/s), et temps d'annonce avant qu'il ne brûle. */
  spin: number;
  warn: number;
  src?: string;
}

/** Effet animé issu d'une bande de sprites. */
export interface Fx {
  strip: Strip;
  x: number;
  y: number;
  t: number;
  fps: number;
  scale: number;
  tint?: string;
  glow: boolean;
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Ghost {
  x: number;
  y: number;
  img: HTMLCanvasElement;
  flip: boolean;
  t: number;
}

export interface Portal {
  x: number;
  y: number;
  t: number;
  dur: number;
  r: number;
  boss: boolean;
}

interface Blast {
  x: number;
  y: number;
  r: number;
  dmg: number;
  t: number;
}

interface HitOpts {
  melee?: boolean;
  canCrit?: boolean;
  a?: number;
  kb?: number;
  color?: string;
  quiet?: boolean;
  /** Durée pendant laquelle un ennemi ordinaire, touché, perd l'initiative. */
  stun?: number;
  /** Le coup traverse l'armure (coups chargés). */
  pierce?: boolean;
  /** Le coup brise le bouclier d'une élite (tir secondaire ; les coups chargés aussi). */
  brk?: boolean;
}

type State = 'title' | 'play' | 'cards' | 'pause' | 'over' | 'cine' | 'talk' | 'event' | 'won';

/** Un choix entre deux vagues (événement, ou terre suivante) : chaque option et son effet. */
export interface EventOption {
  label: string;
  desc: string;
  kanji?: string;
  disabled?: boolean;
  act: () => void;
}
export interface GameEvent {
  kicker: string;
  title: string;
  text: string;
  options: EventOption[];
}

const BASE_DMG = 12;
const BASE_SPEED = 92;
/** Cadence de l'animation « touché » des gardiens. */
export const HIT_FPS = 14;

/** Décors dont le feuillage réagit à la lame. */
const LEAFY = /^(tree|grove|big_|bush|bamboo)/;
const DASH_CD = 0.75;
/** Zone claire de la barre de rechargement (fraction de sa durée) où l'appui est parfait. */
export const PERFECT: [number, number] = [0.42, 0.62];
const AMMO = 12;
const BEST_KEY = 'cayenne.best.v1';
const STORY_KEY = 'cayenne.story.v1';
const MET_KEY = 'cayenne.met.v1';
const EMBER: Shot = { color: '#ff7a2a' };

export class Game {
  art = new Art();
  hero: HeroRig;
  world: World;
  director = new Director();
  rng = new Rng(Date.now() & 0xffff);
  state: State = 'title';
  time = 0;
  clock = 0;
  player!: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  parts: Particle[] = [];
  /** Effets haute définition (particules de l'atlas, impulsions de l'image). */
  vfx = new Vfx();
  /** Partie en cours : épices maudites qui touchent le monde (vitesse des projectiles ennemis,
   * PV des ennemis), graines (multiplicateur, bonus), gardiens vaincus, chemin choisi. */
  enemyShotSpeed = 1;
  enemyHpMult = 1;
  seedMult = 1;
  seedBonus = 0;
  guardiansBeaten = 0;
  /** Défi d'élite accepté : la prochaine vague compte plus d'élites, et rapporte une légendaire. */
  eliteBonus = 0;
  challenge = false;
  /** Piquant de la partie : les piments de l'échelle de Scoville choisis au Jardin (voir scoville.ts). */
  heat = noHeat();
  /** Bénédiction de la terre en cours : la première carte de chaque choix est au moins rare. */
  actMinRarity = 0;
  /** Terre de chaque acte (choisie par le joueur), terres foulées dans ce cycle. */
  route: Record<number, string> = {};
  visited: string[] = [];
  lastEventWave = 0;
  /** Événement ou choix de chemin affiché. */
  event: GameEvent | null = null;
  /** Graines rapportées de la dernière récolte (écran de fin), et déjà récoltées dans la partie. */
  lastHarvest = 0;
  seedsBanked = 0;
  texts: FloatText[] = [];
  slashes: Slash[] = [];
  rings: Ring[] = [];
  bolts: Bolt[] = [];
  zones: Zone[] = [];
  hazards: Hazard[] = [];
  lobs: Lob[] = [];
  beams: Beam[] = [];
  shocks: Shock[] = [];
  fxs: Fx[] = [];
  pickups: Pickup[] = [];
  ghosts: Ghost[] = [];
  portals: Portal[] = [];
  private blasts: Blast[] = [];
  private timers: { t: number; f: () => void; shooter?: Enemy | null }[] = [];
  /** L'ennemi dont l'IA (ou un tir différé) s'exécute : ce qu'il lance porte son nom. */
  shooter: Enemy | null = null;
  /** Le dernier coup reçu, et l'épreuve en cours (rejouer un gardien depuis le Carnet). */
  lastHit: { name: string; kind: HitKind; dmg: number } | null = null;
  trial: string | null = null;
  private ghostPool: HTMLCanvasElement[] = [];
  private palettes = new Map<string, string[]>();
  /** Traces de pas dans la neige ou la cendre : elles s'effacent en quelques secondes. */
  marks: { x: number; y: number; t: number }[] = [];
  private foot = 1;
  private markX = 0;
  private markY = 0;
  private nearby: Decor[] = [];
  /** Décors examinés par un coup d'épée, et ceux qui frissonnent encore. */
  private rustle: Decor[] = [];
  private shaken: Decor[] = [];
  /** Éclair de bouche du dernier coup de feu. */
  muzzle = { x: 0, y: 0, t: 0 };
  boss: Enemy | null = null;
  bossFury = false;
  /** Phase du gardien en scène (1 à 3). */
  bossPhase = 1;
  /** Le gardien en scène est entré en fureur (mi-combat). */
  get fury(): boolean {
    return this.bossFury;
  }
  cam = { x: 0, y: 0 };
  shakeAmt = 0;
  hitstop = 0;
  slowmo = 0;
  /** Écran d'accueil : Cayenne court de terre en terre, poursuivi (démarré à la première image). */
  private attract = new Attract();
  private attractOn = false;
  /** Réglages du joueur (volumes, secousses, arrêts sur impact, visée, vibrations, chiffres). */
  settings: Settings = loadSettings();
  /** Coup de caméra directionnel : il pousse l'image dans le sens du choc, puis revient. */
  kick = { x: 0, y: 0 };
  /** Appuis gardés en mémoire (secondes réelles) : une ruée ou un coup demandés un peu tôt,
   * ou pendant un arrêt sur impact, partent dès que c'est possible au lieu d'être perdus. */
  private bufDash = 0;
  private bufAtk = 0;
  /** Coups critiques portés pendant la frappe en cours (pour doser l'arrêt sur impact). */
  private critHits = 0;
  /** Temps réel avant qu'une esquive parfaite puisse de nouveau ralentir le temps. */
  private dodgeSlow = 0;
  kills = 0;
  haste = 1;
  rerolls = 2;
  private nextId = 1;
  private choices: UpgradeDef[] = [];
  best = { wave: 0, kills: 0 };
  /** Simulation sans affichage (tests et équilibrage automatiques). */
  headless = false;
  /** Entraînement en cours (voir dojo.ts) : il est prévenu de chaque geste réussi. */
  dojo: Dojo | null = null;
  /** Cinématique en cours (prologue, générique, interlude). */
  cine: Cine | null = null;
  /** La fin de partie : gardiens délivrés, Cœur de la Fadeur, épilogue (voir finale.ts). */
  finale = new Finale();
  /** Dernier gardien délivré : il parle avant le choix des épices. */
  freed: string | null = null;
  private freedPending = false;
  private storySeen = false;
  /** Transition en cours entre deux tableaux : l'image se brouille en mosaïque ou l'iris se
   * referme, le tableau change à mi-course, puis l'image revient. */
  private wipe: { kind: 'mosaic' | 'iris'; t: number; half: number; next: number; swapped: boolean } | null = null;
  /** Mosaïque appliquée à l'image entière (0 nette, 1 en gros carreaux). */
  mosaic = 0;
  /** Ouverture de l'iris (1 grand ouvert, 0 fermé) et point du monde sur lequel il se referme. */
  iris = 1;
  irisAt = { x: 0, y: 0 };
  /** Bulle d'émotion au-dessus de Cayenne (« ! », « … », « ? »), comme dans un jeu de poche. */
  emote: { kind: string; t: number; max: number } | null = null;
  /** Dialogue en cours (portraits, répliques). */
  talk: { lines: Line[]; i: number; wait: number; wide: { x: number; y: number; zoom: number } | null; then: () => void } | null = null;
  /** Portrait du gardien de l'acte, pour ses dialogues. */
  bossFace: HTMLCanvasElement | null = null;
  /** Portrait en buste du gardien en scène (sa livrée d'origine seulement). */
  bossPortrait: string | null = null;
  /** Rencontres passées avec chaque gardien : ils s'en souviennent d'une partie à l'autre. */
  private met: Record<string, { meet: number; freed: number }> = {};
  /** Cadrage imposé à la caméra (arrivée d'un gardien, dialogue). */
  shot: { x: number; y: number; zoom: number } | null = null;
  zoom = 1;
  private zoomPunch = 0;
  /** Couleur drainée par la Fadeur : 0 intacte, 1 grise. */
  gray = 0;
  private grayGoal = 0;
  private grayRate = 2;

  constructor(
    public r: Renderer,
    public input: Input,
    public audio: AudioSys,
    public ui: UI,
    public assets: Assets,
  ) {
    this.hero = new HeroRig(assets.hero);
    this.world = new World(this.art, assets);
    this.resetPlayer();
    this.applySettings(this.settings);
    try {
      const raw = localStorage.getItem(BEST_KEY);
      if (raw) this.best = { ...this.best, ...JSON.parse(raw) };
      this.storySeen = localStorage.getItem(STORY_KEY) === '1';
      this.met = JSON.parse(localStorage.getItem(MET_KEY) ?? '{}');
    } catch {
      /* stockage indisponible : on joue sans record */
    }
  }

  // ── Cycle de partie ───────────────────────────────────────────────────────

  private resetPlayer(): void {
    this.player = {
      x: 0, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, face: 1, view: 'front34', aim: 0, moving: false, dashing: false, dashX: 1, dashY: 0, anim: 0,
      swing: null, gunT: 0, gunSide: 0, gunKick: 0, cheerT: 0, hurtT: 0, fall: 0,
      hp: 100, maxHp: 100, dmgMult: 1, atkSpeed: 1, speedMult: 1, crit: 0.05, critMult: 1.8, rangeMult: 1, armor: 0, regen: 0,
      dashMax: 2, dashCharges: 2, dashCd: 0, dashT: 0,
      atkT: 0, combo: 0, comboT: 0, swingT: 0, ammo: AMMO, ammoMax: AMMO, gunCd: 0, reloadT: 0, reloadMult: 1,
      inv: 0, powers: {}, shieldUp: false, shieldT: 0, seedT: 1, boltT: 2, orbitA: 0, ghostT: 0, stepT: 0, trailT: 0, dashHit: false, dodgeT: 0, dodged: false, riposteT: 0,
      fullT: 0, fullDur: 1, perfectTried: false, surgeT: 0, altCd: 0, charge: 0,
      healMult: 1, ultMult: 1, dashCdMult: 1, fireMult: 1, killHeal: 0, heartMult: 1,
      melee: MELEE.katana, ranged: RANGED.akimbo, ult: 0, ultT: 0, ultFire: 0, ultNova: 0, adr: 0, adrKills: 0, dead: false,
    };
    this.equip();
  }

  applySettings(s: Settings): void {
    this.settings = s;
    this.audio.setVolumes(s.music, s.sfx, s.ambience);
    this.input.rumbleScale = s.rumble;
    this.r.quality = s.fx;
    this.vfx.density = s.fx >= 2 ? 1 : 0.6;
  }

  /** Met en main les armes du joueur : le dessin suit, le chargeur prend sa nouvelle taille
   * (les Graines de Moutarde l'agrandissent d'un tiers par niveau). */
  equip(): void {
    const p = this.player;
    this.hero.melee = p.melee.art;
    this.hero.ranged = p.ranged.art;
    this.hero.blade = p.melee.blade;
    p.ammoMax = p.ranged.ammo + Math.ceil(p.ranged.ammo / 3) * this.lvl('moutarde');
    p.ammo = p.ammoMax;
    p.gunCd = 0;
    p.fullT = 0;
  }

  /** Charge l'Ultime (le Piment d'Espelette l'accélère) ; annonce quand il est prêt. */
  charge(n: number): void {
    const p = this.player;
    if (p.ultT > 0 || p.ult >= 100 || this.state !== 'play') return;
    p.ult = Math.min(100, p.ult + n * (1 + 0.25 * this.lvl('espelette')) * (p.adr >= 3 ? 1.3 : 1) * p.ultMult);
    if (p.ult >= 100) {
      this.text(p.x, p.y - 34, T('Ultime prêt', 'Ultimate ready'), '#ffc857', 9);
      this.ring(p.x, p.y - 8, 4, 30, '#ffc857', 0.4);
      this.audio.sfx('ready');
      this.input.rumble(0.2, 0.5, 120);
    }
  }

  private clearField(): void {
    this.vfx.clear();
    this.enemies = [];
    this.bullets = [];
    this.parts = [];
    this.marks = [];
    this.texts = [];
    this.slashes = [];
    this.rings = [];
    this.bolts = [];
    this.zones = [];
    this.hazards = [];
    this.lobs = [];
    this.beams = [];
    this.shocks = [];
    this.fxs = [];
    this.pickups = [];
    this.ghosts = [];
    this.portals = [];
    this.blasts = [];
    this.timers = [];
    this.boss = null;
  }

  /** Nouvelle partie ; `training` : celle de l'entraînement, où l'échelle de Scoville ne s'applique pas. */
  newRun(training = false): void {
    this.rng = new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    this.trial = null;
    this.lastHit = null;
    this.resetPlayer();
    this.clearField();
    this.kills = 0;
    this.freed = null;
    this.freedPending = false;
    this.finale.reset();
    this.talk = null;
    this.shot = null;
    this.bossFace = null;
    this.bossPortrait = null;
    this.grayTo(0, 8);
    this.ui.bars(false);
    this.haste = 1;
    this.rerolls = 2;
    this.time = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.director.reset();
    this.attractOn = false;
    this.mosaic = 0;
    this.kick.x = this.kick.y = 0;
    this.world.setBiome(biomeForAct(1), this.rng.int(1, 99999), 0, 0);
    this.cam.x = 0;
    this.cam.y = -8;
    this.audio.newMelody(this.rng.int(1, 9999));
    this.audio.music(this.world.biome.music);
    // Ce que le Jardin a fait pousser : armes de départ et racines.
    this.enemyShotSpeed = this.enemyHpMult = this.seedMult = 1;
    this.seedBonus = this.guardiansBeaten = this.eliteBonus = this.actMinRarity = this.lastEventWave = this.seedsBanked = 0;
    this.challenge = false;
    this.event = null;
    resetElites();
    this.route = { 1: this.world.biome.id };
    this.visited = [this.world.biome.id];
    note('lands', this.world.biome.id);
    const p0 = this.player;
    const lo = meta().loadout;
    if (lo.melee in MELEE && (lo.melee === 'katana' || isUnlocked(lo.melee))) p0.melee = MELEE[lo.melee as MeleeDef['id']];
    if (lo.ranged in RANGED && (lo.ranged === 'akimbo' || isUnlocked(lo.ranged))) p0.ranged = RANGED[lo.ranged as RangedDef['id']];
    this.equip();
    applyRoots(this);
    applyHeat(this, !training);
    this.state = 'play';
    this.ui.screen('play');
    this.ui.powers(this);
    this.director.beginAct(this);
  }

  /** Épreuve : un gardien déjà vaincu, rejoué seul depuis le Carnet, pour apprendre ses motifs.
   * Il a la force du premier gardien ; Cayenne part avec ses armes, ses racines et quatre épices
   * au hasard. Ni graines ni record. */
  startTrial(id: string): void {
    const land = landIds()
      .map((l) => biomeFor(l, 0))
      .find((b) => b.boss.includes(id));
    if (!land || !BOSSES[id]) return;
    this.newRun(true); // sans piquant : on vient apprendre
    this.trial = id;
    const p = this.player;
    this.world.setBiome(biomeFor(land.id, Math.max(0, land.boss.indexOf(id))), this.rng.int(1, 99999), p.x, p.y);
    this.audio.music(this.world.biome.music);
    for (let i = 0; i < 4; i++) {
      const u = rollChoices(this, 3, 0).find((c) => !c.weapon && c.rarity < 4);
      if (!u) continue;
      const lvl = (p.powers[u.id] = (p.powers[u.id] ?? 0) + 1);
      u.apply?.(this, lvl);
    }
    this.ui.powers(this);
    this.director.wave = 4;
    this.director.forceBoss = id;
    const b = this.world.biome;
    this.ui.banner({ kicker: T('Épreuve', 'Trial'), title: BOSSES[id].name, kanji: b.kanji, quote: T('Rien à gagner. Tout à apprendre.', 'Nothing to win. Everything to learn.'), lines: [], kind: 'act' });
  }

  /** Épreuve réussie : retour au Carnet. */
  private finishTrial(): void {
    this.state = 'cards'; // plus rien ne bouge pendant le fondu
    this.ui.fade(() => {
      this.toTitle();
      this.ui.openGarden();
    });
  }

  togglePause(): void {
    if (this.dojo?.pause()) return;
    if (this.state === 'play') {
      this.state = 'pause';
      this.audio.music(this.boss ? 'gardien' : this.world.biome.music, true);
      this.ui.showPause(this);
    } else if (this.state === 'pause') {
      this.state = 'play';
      this.audio.music(this.boss ? 'gardien' : this.world.biome.music);
      this.ui.screen('play');
    }
  }

  toTitle(): void {
    this.state = 'title';
    this.trial = null;
    this.talk = null;
    this.shot = null;
    this.grayTo(0, 8);
    this.ui.bars(false);
    this.clearField();
    this.resetPlayer();
    this.director.reset();
    this.attractOn = false;
    this.mosaic = 0;
    this.world.setBiome(biomeForAct(1), 1, 0, 0);
    this.audio.music('title');
    this.ui.showTitle(this.best);
  }

  private gameOver(): void {
    this.state = 'over';
    // Braises éteintes : la musique de la défaite, si la bande originale l'a.
    this.audio.music(this.audio.has('defaite') ? 'defaite' : null);
    this.audio.sfx('over');
    // La Fadeur le prend : le monde perd sa couleur pendant que la caméra se resserre.
    this.grayTo(1, 1.3);
    this.shot = null;
    // Une épreuve (gardien rejoué) ne compte ni pour le record ni pour les graines.
    const record = this.trial ? false : this.recordBest();
    if (this.trial) this.lastHarvest = 0;
    else this.bankSeeds();
    window.setTimeout(() => this.ui.showOver(this, record), 1500);
  }

  /** Fin de partie, défaite ou victoire : le record de vagues est-il battu ? */
  recordBest(): boolean {
    const wave = this.director.wave;
    const record = wave > this.best.wave;
    if (record || (wave === this.best.wave && this.kills > this.best.kills)) {
      this.best = { wave, kills: this.kills };
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(this.best));
      } catch {
        /* sans stockage, le record reste en mémoire */
      }
    }
    return record;
  }

  waveCleared(): void {
    this.slowmo = 0.5;
    for (const b of this.bullets) {
      if (!b.friendly) {
        this.burst(b.x, b.y, b.shot.color, 2, 30);
        b.life = 0;
      }
    }
    this.hazards = [];
    this.lobs = [];
    this.audio.sfx('clear');
    this.player.cheerT = 1.6;
    this.heal(this.player.maxHp * 0.1, true); // un souffle entre deux vagues
    if (this.trial) {
      this.ui.banner({ kicker: T('Épreuve réussie', 'Trial cleared'), title: BOSSES[this.trial]?.name ?? '', lines: [T(`En ${Math.round(this.time)} s`, `In ${Math.round(this.time)} s`)], kind: 'clear' });
      return;
    }
    this.ui.banner({ kicker: T(`Vague ${this.director.wave}`, `Wave ${this.director.wave}`), title: T('Terminée', 'Cleared'), lines: [T('Choisissez une épice', 'Choose a spice')], kind: 'clear' });
  }

  openCards(): void {
    if (this.state !== 'play') return;
    if (this.trial) {
      this.finishTrial();
      return;
    }
    // Le gardien délivré a quelque chose à dire avant les épices.
    if (this.freedPending && this.freed) {
      this.freedPending = false;
      const lines = pickTalk(this.freed, 'freed', this.count(this.freed, 'freed'));
      if (lines && !this.headless) {
        this.playTalk(lines, () => this.openCards());
        return;
      }
    }
    this.state = 'cards';
    // Le choix des épices a son propre air s'il existe ; sinon la musique de la terre, assourdie.
    if (this.audio.has('epices')) this.audio.music('epices');
    else this.audio.music(this.world.biome.music, true);
    const boss = this.director.isBossWave();
    // Défi d'élite relevé : la première carte est légendaire.
    const min = this.challenge ? 3 : boss ? 2 : this.actMinRarity;
    if (this.challenge) {
      this.challenge = false;
      this.eliteBonus = 0;
      this.text(this.player.x, this.player.y - 34, T('Défi relevé', 'Challenge met'), '#ffc857', 9);
    }
    this.choices = rollChoices(this, 3, min, boss);
    this.ui.showCards(this, this.choices);
  }

  reroll(): void {
    if (this.state !== 'cards' || this.rerolls <= 0) return;
    this.rerolls--;
    this.audio.sfx('reroll');
    this.choices = rollChoices(this, 3);
    this.ui.showCards(this, this.choices);
  }

  pick(i: number): void {
    const def = this.choices[i];
    if (this.state !== 'cards' || !def) return;
    const p = this.player;
    if (def.weapon) {
      // Une arme se met en main à la place de l'autre ; les épices restent.
      if (def.weapon.slot === 'melee') p.melee = MELEE[def.weapon.id as MeleeDef['id']];
      else p.ranged = RANGED[def.weapon.id as RangedDef['id']];
      this.equip();
      this.text(p.x, p.y - 34, def.name, '#ffc857', 9);
    } else {
      const lvl = (p.powers[def.id] = (p.powers[def.id] ?? 0) + 1);
      def.apply?.(this, lvl);
      note('spices', def.id);
    }
    this.audio.sfx('pick');
    this.choices = [];
    this.ui.powers(this);
    this.ui.closeCards(i, () => {
      this.state = 'play';
      this.ui.screen('play');
      this.ring(p.x, p.y - 6, 4, 46, '#ffc857', 0.45);
      this.fx('circle_spark', p.x, p.y - 8, { fps: 14, glow: true });
      this.vfx.sparkle(p.x, p.y - 8, '#ffd860', 12);
      this.vfx.groundRing(p.x, p.y, 26, '#ffd860', 0.5);
      if (this.director.isBossWave()) this.chooseRoute();
      else if (!this.maybeEvent()) this.resume();
    });
  }

  /** Récolte les graines gagnées depuis la dernière récolte de la partie (défaite, victoire). */
  bankSeeds(): number {
    const n = harvest(this, this.seedBonus, this.seedsBanked);
    this.seedsBanked += n;
    this.lastHarvest = n;
    return n;
  }

  /** Reprend le combat après un choix (cartes, événement). */
  private resume(): void {
    this.state = 'play';
    this.ui.screen('play');
    this.audio.music(this.world.biome.music);
    this.director.rest(0.7);
  }

  // ── Choix entre les vagues : événements, terre suivante ────────────────────

  private showEvent(ev: GameEvent): void {
    this.event = ev;
    this.state = 'event';
    this.ui.showEvent(this, ev);
  }

  /** Une option choisie : l'écran se ferme, puis son effet. */
  chooseEvent(i: number): void {
    const ev = this.event;
    const o = ev?.options[i];
    if (this.state !== 'event' || !o || o.disabled) return;
    this.event = null;
    this.audio.sfx('pick');
    this.ui.closeEvent(() => o.act());
  }

  /** Après certaines vagues, une rencontre : autel, source, marchand ou défi d'élite. */
  private maybeEvent(): boolean {
    const d = this.director;
    if (d.wave < 2 || this.lastEventWave >= d.wave - 1 || !this.rng.chance(0.3)) return false;
    this.lastEventWave = d.wave;
    const p = this.player;
    const cards = (min: number): void => {
      this.state = 'cards';
      this.choices = rollChoices(this, 3, min);
      this.ui.showCards(this, this.choices);
    };
    const kind = this.rng.pick(['autel', 'source', 'marchand', 'defi'] as const);
    if (kind === 'autel') {
      this.showEvent({
        kicker: T('Rencontre', 'Encounter'),
        title: T('Autel de la Fadeur', 'Altar of the Blandness'),
        text: T("Une pierre grise, froide. Elle réclame de la vie, et promet une saveur rare.", 'A cold grey stone. It asks for life, and promises a rare flavor.'),
        options: [
          { label: T('Offrir', 'Offer'), kanji: '血', desc: T('Perdre 30 % des PV ; choisir parmi des épices épiques.', 'Lose 30% HP; choose among epic spices.'), act: () => {
            p.hp = Math.max(1, Math.round(p.hp * 0.7));
            this.ui.ouch();
            cards(2);
          } },
          { label: T('Passer son chemin', 'Walk on'), kanji: '去', desc: T('Garder ses forces.', 'Keep your strength.'), act: () => this.resume() },
        ],
      });
    } else if (kind === 'source') {
      this.showEvent({
        kicker: T('Rencontre', 'Encounter'),
        title: T('Source claire', 'Clear Spring'),
        text: T("Une eau qui a encore du goût. Boire, ou s'asseoir un instant ?", 'Water that still tastes of something. Drink, or sit for a moment?'),
        options: [
          { label: T('Boire', 'Drink'), kanji: '水', desc: T('Soigne 40 % des PV.', 'Heals 40% HP.'), act: () => {
            this.heal(p.maxHp * 0.4);
            this.resume();
          } },
          { label: T('Méditer', 'Meditate'), kanji: '静', desc: T('+8 PV max.', '+8 max HP.'), act: () => {
            p.maxHp += 8;
            p.hp += 8;
            this.resume();
          } },
        ],
      });
    } else if (kind === 'marchand') {
      this.showEvent({
        kicker: T('Rencontre', 'Encounter'),
        title: T('Marchand ambulant', 'Wandering Merchant'),
        text: T('« Des relances contre mes trésors, petit piment ? »', '“Rerolls for my treasures, little pepper?”'),
        options: [
          { label: T('Une épice épique', 'An epic spice'), kanji: '宝', desc: T('Coûte 2 relances.', 'Costs 2 rerolls.'), disabled: this.rerolls < 2, act: () => {
            this.rerolls -= 2;
            cards(2);
          } },
          { label: T('Un repas', 'A meal'), kanji: '食', desc: T('Coûte 1 relance ; soigne 35 % des PV.', 'Costs 1 reroll; heals 35% HP.'), disabled: this.rerolls < 1, act: () => {
            this.rerolls -= 1;
            this.heal(p.maxHp * 0.35);
            this.resume();
          } },
          { label: T('Plus tard', 'Not now'), kanji: '去', desc: T('Garder ses relances.', 'Keep your rerolls.'), act: () => this.resume() },
        ],
      });
    } else {
      this.showEvent({
        kicker: T('Rencontre', 'Encounter'),
        title: T("Défi d'élite", 'Elite Challenge'),
        text: T('Des champions rôdent. Les affronter rapporte une épice légendaire.', 'Champions are prowling. Facing them earns a legendary spice.'),
        options: [
          { label: T('Accepter', 'Accept'), kanji: '戦', desc: T('La prochaine vague compte bien plus d’élites ; une légendaire à la clé.', 'The next wave brings many more elites; a legendary spice awaits.'), act: () => {
            this.challenge = true;
            this.eliteBonus = 0.35;
            this.resume();
          } },
          { label: T('Refuser', 'Decline'), kanji: '去', desc: T('Une vague ordinaire.', 'An ordinary wave.'), act: () => this.resume() },
        ],
      });
    }
    return true;
  }

  /** Le gardien tombé, Cayenne choisit la terre suivante parmi deux qu'il n'a pas encore foulées. */
  private chooseRoute(): void {
    // Le dernier gardien délivré : plus de chemin à choisir, la Fadeur attend.
    if (this.finale.due) {
      this.nextAct();
      return;
    }
    const d = this.director;
    const next = d.act + 1;
    const cycle = cycleOf(next);
    if (cycleOf(d.act) !== cycle) this.visited = [];
    const left = landIds().filter((id) => !this.visited.includes(id));
    if (left.length <= 1) {
      this.nextAct(left[0]);
      return;
    }
    const pick = this.rng.shuffle([...left]).slice(0, 2);
    const blessings = this.rng.shuffle(['rare', 'relance', 'graines'] as const);
    this.showEvent({
      kicker: T('Le gardien est délivré', 'The guardian is freed'),
      title: T('Où aller ?', 'Where to?'),
      text: T('Deux chemins s’ouvrent. Chacun a sa bénédiction.', 'Two paths open. Each holds a blessing.'),
      options: pick.map((id, i) => {
        const b = biomeFor(id, cycle);
        const bl = blessings[i];
        const bless =
          bl === 'rare'
            ? T('Bénédiction : la première épice de chaque choix est au moins rare.', 'Blessing: the first spice of every choice is at least rare.')
            : bl === 'relance'
              ? T('Bénédiction : +1 relance.', 'Blessing: +1 reroll.')
              : T('Bénédiction : +15 graines en fin de partie.', 'Blessing: +15 seeds at the end of the run.');
        return {
          label: b.name,
          kanji: b.kanji,
          desc: `${LORE[id] ?? ''} ${bless}`,
          act: () => {
            this.actMinRarity = bl === 'rare' ? 1 : 0;
            if (bl === 'relance') this.rerolls++;
            if (bl === 'graines') this.seedBonus += 15;
            this.nextAct(id);
          },
        };
      }),
    });
  }

  private nextAct(biomeId?: string): void {
    // Les huit gardiens délivrés : au lieu de l'acte suivant, le Cœur de la Fadeur.
    if (this.finale.due) {
      this.finale.enter(this);
      return;
    }
    const d = this.director;
    d.act++;
    this.rerolls++;
    this.heal(this.player.maxHp * 0.3);
    d.phase = 'idle';
    this.state = 'play';
    this.ui.screen('play');
    if (biomeId) this.route[d.act] = biomeId;
    const land = this.route[d.act] ? biomeFor(this.route[d.act], cycleOf(d.act)) : biomeForAct(d.act);
    if (cycleOf(d.act) !== cycleOf(d.act - 1)) this.visited = [];
    this.visited.push(land.id);
    note('lands', land.id);
    const enter = (): void => {
      const p = this.player;
      this.world.setBiome(land, this.rng.int(1, 99999), p.x, p.y);
      this.zones = [];
      this.pickups = [];
      this.parts = [];
      this.fxs = [];
      this.audio.newMelody(this.rng.int(1, 9999));
      this.audio.music(this.world.biome.music);
      d.beginAct(this);
    };
    // Le dernier gardien tombé, le monde recommence : l'interlude dit pourquoi.
    if ((d.act - 1) % 8 === 0) {
      this.playStory(echo(), () => {
        this.state = 'play';
        this.ui.screen('play');
        enter();
      });
    } else this.ui.fade(enter);
  }

  // ── Histoire : prologue, générique, interlude ─────────────────────────────

  /** Après la victoire sur la Fadeur : la partie continue dans l'Écho, les terres recommencent. */
  continueEcho(): void {
    if (this.state !== 'won') return;
    this.state = 'play';
    this.ui.screen('play');
    this.nextAct();
  }

  /** Le prologue n'est imposé qu'une fois ; il reste rejouable depuis le titre. */
  get storyPending(): boolean {
    return !this.storySeen;
  }

  playOpening(then: () => void): void {
    this.storySeen = true;
    try {
      localStorage.setItem(STORY_KEY, '1');
    } catch {
      /* sans stockage, le prologue se rejouera à la prochaine visite */
    }
    this.playStory(opening(), then);
  }

  /** Une ouverture est en train de se lancer ou de se jouer. */
  get opening(): boolean {
    return !!this.cine;
  }

  playStory(scenes: Scene[], then: () => void): void {
    if (this.cine) return;
    if (this.headless) {
      then(); // simulation sans affichage : pas de cinématique
      return;
    }
    const c: Cine = { scenes, i: 0, t: 0, focus: null, ox: 0, n: 0, m: 0, line: 0, lineT: 0, hold: 0, busy: true, skip: false, then };
    const kills = this.kills;
    c.then = () => {
      this.kills = kills;
      then();
    };
    this.cine = c;
    this.ui.fade(() => {
      if (this.cine !== c) return;
      this.state = 'cine';
      this.ui.screen('cine');
      this.enterScene(0);
    });
  }

  private enterScene(i: number): void {
    const c = this.cine!;
    const sc = c.scenes[i];
    c.i = i;
    c.t = 0;
    c.n = 0;
    c.m = 0;
    c.line = 0;
    c.lineT = 0;
    c.ox = 0;
    c.focus = null;
    c.hold = 0;
    c.busy = false;
    this.emote = null;
    this.iris = 1;
    this.ui.bannerOff();
    this.clearField();
    this.hitstop = 0;
    this.slowmo = 0;
    this.shakeAmt = 0;
    // Graine fixe : chaque tableau se rejoue à l'identique.
    this.world.setBiome(biomeForAct(sc.act), 4100 + i * 53 + sc.act * 7, 0, 0);
    const p = this.player;
    p.swing = null;
    p.cheerT = 0;
    p.hurtT = 0;
    p.gunT = 0;
    p.gunKick = 0;
    p.dashing = false;
    p.ultT = 0;
    p.charge = 0;
    p.lx = 0;
    p.ly = 0;
    c.beat = undefined; // chaque tableau du générique bat dès sa première image
    sc.setup(this, c);
    this.hero.update(0, p, true);
    const [tx, ty] = this.cineTarget();
    this.cam.x = tx;
    this.cam.y = ty;
    if (sc.music) this.audio.music(sc.music, !!sc.calm);
    this.zoom = sc.zoom?.[0] ?? 1;
    // Sans consigne, un tableau retrouve toutes ses couleurs (même si l'on a passé le précédent).
    this.gray = this.grayGoal = sc.gray?.[0] ?? 0;
    this.ui.speed(!!sc.speed);
    this.ui.cine({ kicker: sc.kicker, text: sc.text, credit: sc.credit, logo: !!sc.logo, talk: !!sc.talk, speaker: sc.says ? (sc.speaker ?? '') : undefined, index: i, count: c.scenes.length });
    if (sc.talk) this.sayLine(sc.talk, 0);
    else if (sc.says) this.ui.cineSay(sc.says[0]);
  }

  /** Bulle d'émotion au-dessus de Cayenne pendant une cinématique. */
  bubble(kind: string, dur = 1.3): void {
    this.emote = { kind, t: dur, max: dur };
    this.audio.sfx('hover');
  }

  /** Arrêt sur image : le tableau tourne au ralenti pendant `seconds`, le temps d'un carton. */
  freeze(seconds: number, kanji: string, text: string): void {
    if (!this.cine) return;
    this.cine.hold = seconds;
    this.ui.stamp(kanji, text, seconds);
    this.ui.flash('impact');
    this.audio.sfx('impact');
  }

  /** Affiche une réplique : Cayenne à gauche, son interlocuteur (s'il y en a un) à droite. */
  private sayLine(lines: Line[], i: number): void {
    const l = lines[i];
    const hero = l.who === 'cayenne';
    const def = hero ? null : BOSSES[l.who];
    const duo = lines.some((q) => q.who !== 'cayenne');
    this.ui.talk({ hero, name: hero ? 'Cayenne' : (def?.name ?? '…'), text: l.text, mood: l.mood, face: duo ? this.bossFace : null, portrait: duo ? this.bossPortrait : null });
  }

  private cineTarget(): [number, number] {
    const c = this.cine!;
    if (c.focus) return [c.focus.x, c.focus.y];
    return [this.player.x - c.ox, this.player.y - 10];
  }

  /** Entrée, clic ou toucher : achève le texte en cours, sinon passe au tableau suivant. */
  storyAdvance(): void {
    const c = this.cine;
    if (!c || c.busy || this.state !== 'cine') return;
    const sc = c.scenes[c.i];
    if (this.ui.cineTyping()) this.ui.cineReveal();
    else if (sc.talk && c.line < sc.talk.length - 1) {
      c.line++;
      c.lineT = 0;
      this.sayLine(sc.talk, c.line);
    } else if (sc.says && c.line < sc.says.length - 1) {
      c.line++;
      c.lineT = 0;
      this.ui.cineSay(sc.says[c.line]);
    } else this.storyNext();
  }

  private storyNext(): void {
    const c = this.cine!;
    if (c.busy) return;
    const next = c.i + 1;
    const enter = next < c.scenes.length ? (c.scenes[next].enter ?? 'fade') : 'fade';
    if (enter === 'cut') this.enterScene(next);
    else if (enter === 'flash') {
      // Éclair blanc : le tableau change dans l'éblouissement.
      this.ui.flash('impact');
      this.enterScene(next);
    } else if (enter === 'mosaic' || enter === 'iris') {
      c.busy = true;
      this.wipe = { kind: enter, t: 0, half: enter === 'iris' ? 0.5 : 0.36, next, swapped: false };
      [this.irisAt.x, this.irisAt.y] = this.cineTarget();
    } else this.storyFade(next);
  }

  /** Coupe court à la cinématique et rend la main. */
  storySkip(): void {
    const c = this.cine;
    if (!c || this.state !== 'cine') return;
    c.skip = true;
    if (!c.busy) this.storyFade(c.scenes.length);
  }

  private storyFade(next: number): void {
    const c = this.cine!;
    c.busy = true;
    this.ui.fade(() => {
      if (this.cine !== c) return;
      if (!c.skip && next < c.scenes.length) {
        this.enterScene(next);
        return;
      }
      this.cine = null;
      this.wipe = null;
      this.mosaic = 0;
      this.iris = 1;
      this.emote = null;
      this.clearField();
      this.ui.speed(false);
      this.zoom = 1;
      this.grayTo(0, 8);
      this.gray = 0;
      const p = this.player;
      p.dead = false;
      p.gunT = 0;
      p.fall = 0;
      p.vx = 0;
      p.vy = 0;
      p.moving = false;
      p.swing = null;
      p.cheerT = 0;
      this.ui.cineEnd();
      c.then();
    });
  }

  /** Pose la caméra dans un biome vide, sans personnage : sert à relever des décors
   * (`scripts/cinematic-assets.cjs`). `cx, cy` : centre de la clairière sans lieu remarquable. */
  stage(act: number, seed: number, x: number, y: number, cx = x + 4000, cy = y + 4000): void {
    this.clearField();
    this.world.setBiome(biomeForAct(act), seed, cx, cy);
    this.player.dead = true;
    this.shot = { x, y, zoom: 1 };
    this.cam.x = x;
    this.cam.y = y;
    this.gray = this.grayGoal = 0;
  }

  /** Figurant d'un tableau : une créature sans portail ni volonté, qui suit sa trajectoire. */
  actor(id: string, x: number, y: number, vx = 0, vy = 0): Enemy {
    const e = this.makeEnemy(id, x, y, false);
    e.spawnT = 0;
    e.vx = vx;
    e.vy = vy;
    e.face = vx < 0 ? -1 : 1;
    if (vx || vy) look(e, vx, vy);
    this.enemies.push(e);
    return e;
  }

  /** Écran d'accueil : la terre où court Cayenne (le champ est vidé, il garde sa place). */
  titleLand(act: number, seed: number): void {
    const p = this.player;
    this.clearField();
    this.world.setBiome(biomeForAct(act), seed, p.x + 4000, p.y + 4000);
    this.gray = this.grayGoal = 0;
  }

  /** Une image de l'écran d'accueil : la mise en scène décide, le monde suit sans arbitrage
   * (une balle qui touche abat sa cible). */
  private titleStep(dt: number): void {
    if (!this.attractOn) {
      this.attractOn = true;
      this.attract.start(this);
      this.cam.x = this.player.x;
      this.cam.y = this.player.y - 10;
    }
    this.time += dt;
    const p = this.player;
    this.attract.update(this, dt);
    p.anim += dt;
    p.gunT -= dt;
    p.gunKick -= dt;
    p.cheerT -= dt;
    p.dashT -= dt;
    if (p.swing) {
      p.swing.t += dt;
      if (p.swing.t >= p.swing.dur) p.swing = null;
    }
    p.x += (p.vx + p.lx) * dt;
    p.y += (p.vy + p.ly) * dt;
    const decay = Math.min(1, 12 * dt);
    p.lx -= p.lx * decay;
    p.ly -= p.ly * decay;
    this.world.resolve(p, 4);
    if (p.dashing) {
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.05;
        const img = this.hero.silhouette('#4dffa0', this.ghostPool.pop() ?? makeCanvas(HeroRig.SIZE, HeroRig.SIZE));
        this.ghosts.push({ x: p.x, y: p.y, img, flip: p.face < 0, t: 0.26 });
      }
    }
    this.hero.update(dt, p);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.anim += dt;
      e.ft += dt;
      e.flash -= dt;
      e.squash -= e.squash * Math.min(1, 9 * dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (!e.def.fly) this.world.resolve(e, e.r * 0.7);
    }
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.age += dt;
      b.life -= dt;
      if (b.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.dead || Math.hypot(e.x - b.x, e.y - 5 - b.y) > e.r + b.r) continue;
        this.sparks(b.x, b.y, Math.atan2(b.vy, b.vx) + Math.PI, 1, 3, 120, '#ffe6a0');
        this.fx('cut', e.x, e.y - 7, { fps: 22, glow: true, scale: 0.8 });
        this.killEnemy(e, true);
        b.life = 0;
        break;
      }
    }
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.bullets.some((b) => b.life <= 0)) this.bullets = this.bullets.filter((b) => b.life > 0);
    this.updateFx(dt);
  }

  private cineStep(real: number): void {
    const c = this.cine!;
    // Transition : l'image se brouille (ou l'iris se ferme), le tableau change, l'image revient.
    const w = this.wipe;
    if (w) {
      w.t += real;
      if (!w.swapped && w.t >= w.half) {
        w.swapped = true;
        this.enterScene(w.next);
        c.busy = true;
        [this.irisAt.x, this.irisAt.y] = this.cineTarget();
      }
      const k = Math.max(0, 1 - Math.abs(w.t - w.half) / w.half);
      if (w.kind === 'mosaic') this.mosaic = k;
      else this.iris = 1 - k;
      if (w.t >= w.half * 2) {
        this.wipe = null;
        this.mosaic = 0;
        this.iris = 1;
        c.busy = false;
      }
    }
    const sc = c.scenes[c.i];
    // Arrêt sur image : le monde tourne au ralenti, le texte continue de s'écrire.
    let dt = real;
    if (c.hold > 0) {
      c.hold -= real;
      dt = real * 0.04;
    }
    if (this.emote && (this.emote.t -= real) <= 0) this.emote = null;
    this.time += dt;
    c.t += dt;
    sc.update?.(this, c, dt);
    const p = this.player;
    if (!p.dead) {
      p.anim += dt;
      p.cheerT -= dt;
      p.hurtT -= dt;
      p.gunT -= dt;
      p.gunKick -= dt;
      if (p.swing) {
        p.swing.t += dt;
        if (p.swing.t >= p.swing.dur) p.swing = null;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.world.resolve(p, 4);
      this.touchDecor(p.x, p.y, 10, false);
      this.hero.update(dt, p);
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.anim += dt;
      e.ft += dt;
      e.flash -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (!e.def.fly && !e.boss) this.world.resolve(e, e.r * 0.7);
    }
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    // Les balles des akimbo filent sans arbitrage : le tableau décide de qui tombe.
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.age += dt;
      b.life -= dt;
    }
    if (this.bullets.some((b) => b.life <= 0)) this.bullets = this.bullets.filter((b) => b.life > 0);
    this.updateFx(dt);
    const k = Math.min(1, c.t / sc.dur);
    if (sc.zoom) this.zoom = sc.zoom[0] + (sc.zoom[1] - sc.zoom[0]) * k;
    if (sc.gray && sc.gray[0] !== sc.gray[1]) this.gray = this.grayGoal = sc.gray[0] + (sc.gray[1] - sc.gray[0]) * k;
    this.ui.cineTick(real, (c.i + k) / c.scenes.length);
    if (c.busy) return;
    const lines = sc.talk ? sc.talk.map((l) => l.text) : sc.says;
    if (lines) {
      // Répliques : chacune reste le temps de la lire, puis la suivante s'enchaîne.
      c.lineT += real;
      if (!this.ui.cineTyping() && c.lineT > 1.7 + lines[c.line].length / 18) {
        if (c.line < lines.length - 1) {
          c.line++;
          c.lineT = 0;
          if (sc.talk) this.sayLine(sc.talk, c.line);
          else this.ui.cineSay(lines[c.line]);
        } else this.storyNext();
      }
    } else if (sc.sync) {
      // Montage calé sur la musique : on attend qu'elle parte (3 s au plus), puis son horloge
      // mène ; si elle cale (son coupé, contexte suspendu), le temps réel prend le relais.
      const clock = this.audio.musicClock(sc.sync);
      c.mt ??= 0;
      if (clock !== null && clock !== c.clock) {
        c.clock = clock;
        c.mt = clock;
      } else if (c.mt > 0 || clock !== null || (c.wait = (c.wait ?? 0) + real) > 3) c.mt += real;
      const next = c.scenes[c.i + 1];
      if (c.mt >= (next?.at ?? (sc.at ?? 0) + sc.dur)) this.storyNext();
    } else if (c.t >= sc.dur) this.storyNext();
  }

  // ── Dialogues ─────────────────────────────────────────────────────────────

  private count(id: string, kind: 'meet' | 'freed'): number {
    const m = (this.met[id] ??= { meet: 0, freed: 0 });
    const before = m[kind]++;
    try {
      localStorage.setItem(MET_KEY, JSON.stringify(this.met));
    } catch {
      /* sans stockage, les gardiens oublient d'une visite à l'autre */
    }
    return before;
  }

  /** Suspend le combat pour un échange ; `wait` laisse la caméra s'installer d'abord. */
  playTalk(lines: Line[], then: () => void, wait = 0, wide: { x: number; y: number; zoom: number } | null = null): void {
    if (this.headless || !lines.length) {
      then();
      return;
    }
    this.talk = { lines, i: 0, wait, wide, then };
    this.state = 'talk';
    this.ui.screen('talk');
    this.ui.bars(true);
    this.audio.music(this.boss ? 'gardien' : this.world.biome.music, true);
    if (wait <= 0) this.sayLine(lines, 0);
  }

  talkAdvance(): void {
    const t = this.talk;
    if (!t || this.state !== 'talk' || t.wait > 0) return;
    if (this.ui.cineTyping()) this.ui.cineReveal();
    else if (++t.i < t.lines.length) this.sayLine(t.lines, t.i);
    else this.talkSkip();
  }

  talkSkip(): void {
    const t = this.talk;
    if (!t || this.state !== 'talk') return;
    this.talk = null;
    this.state = 'play';
    this.ui.talkEnd();
    this.ui.bars(false);
    this.ui.screen('play');
    this.audio.music(this.boss ? 'gardien' : this.world.biome.music);
    t.then();
  }

  /** Pendant un dialogue le combat est figé, mais le monde respire. */
  private talkStep(dt: number): void {
    const t = this.talk!;
    const p = this.player;
    if (t.wait > 0) {
      t.wait -= dt;
      if (t.wait <= 0) {
        if (t.wide) this.shot = t.wide;
        this.sayLine(t.lines, 0);
      }
    }
    p.anim += dt;
    p.gunT = 0;
    p.swing = null;
    p.moving = false;
    this.hero.update(dt, p);
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      e.anim += dt;
      e.ft += dt;
    }
    this.updateFx(dt);
    this.ui.typeTick(dt);
  }

  /** Un gardien sort de son portail : la couleur se retire, la caméra le cadre, il parle. */
  private bossIntro(e: Enemy): void {
    const p = this.player;
    const id = e.def.id;
    this.bossFace = this.assets.has('bosses', e.skin + '/Face') ? this.assets.strip('bosses', e.skin + '/Face', e.hue).frames[0].img : null;
    // Le buste dessiné montre la première livrée du gardien ; ses variantes de couleur gardent
    // la vignette tirée de leur sprite.
    this.bossPortrait = e.skin === e.def.sprites[0] && !e.hue ? guardianUrl(id) : null;
    this.grayTo(0.62, 3);
    this.ring(e.x, e.y - 8, 8, 120, '#ff3b5c', 0.8);
    // Son arrivée soulève la poussière et balaie le sol.
    this.wave(e.x, e.y, e.r, 96, '#ff3b5c', 0.7);
    this.wave(e.x, e.y, e.r * 0.5, 60, 'rgba(255,255,255,0.8)', 0.45);
    this.dust(e.x, e.y, 18);
    this.sparks(e.x, e.y - 8, 0, Math.PI, 20, 230, '#ff8a9a');
    this.shake(9);
    const card = (): void => {
      this.shot = null;
      this.grayTo(0.32, 1.2);
      const b = this.director.bossCard;
      this.director.bossCard = null;
      if (b) this.ui.banner(b);
    };
    const lines = pickTalk(id, 'meet', this.count(id, 'meet'));
    if (!lines || this.headless) {
      card();
      return;
    }
    // Le cadre s'attarde sur le gardien, puis s'élargit sur le face-à-face.
    this.shot = { x: e.x, y: e.y - 4, zoom: 1.38 };
    look(e, p.x - e.x, p.y - e.y);
    this.setView(e.x - p.x, e.y - p.y);
    const far = Math.hypot(e.x - p.x, e.y - p.y) > 150;
    this.playTalk(lines, card, 0.95, { x: (e.x + p.x) / 2, y: (e.y + p.y) / 2 + 20, zoom: far ? 1.1 : 1.22 });
  }

  /** Image d'impact : éclair blanc, arrêt bref, coup de zoom. */
  impact(strength: number): void {
    this.vfx.pulse({ flash: 0.08 * strength, ca: 0.004 * strength, zoom: 0.15 * strength, x: this.player.x, y: this.player.y - 8 });
    this.ui.flash('impact');
    this.zoomPunch = Math.max(this.zoomPunch, 0.14 * strength);
    this.shake(9 * strength);
    this.audio.sfx('impact');
  }

  /** Fait glisser la couleur du monde vers `v` (0 intacte, 1 grise). */
  grayTo(v: number, rate = 2): void {
    this.grayGoal = v;
    this.grayRate = rate;
  }


  // ── Boucle ────────────────────────────────────────────────────────────────

  frame(rdt: number): void {
    this.clock += rdt;
    this.input.poll(rdt);
    const inp = this.input;
    const p = this.player;
    if (inp.hit('KeyM')) this.ui.setMuted(this.audio.toggleMute());
    // Manette branchée ou débranchée : on le dit ; débranchée en pleine partie, le jeu se met en pause.
    if (inp.padEvent) {
      this.ui.toast(inp.padEvent === 'on' ? T('Manette connectée', 'Controller connected') : T('Manette débranchée', 'Controller disconnected'));
      if (inp.padEvent === 'off' && this.state === 'play') this.togglePause();
    }
    if (this.state === 'cine') {
      if (inp.hit('Escape') || inp.padStart()) this.storySkip();
      else if (inp.hit('Enter') || inp.dashPressed()) this.storyAdvance();
    } else if (this.state === 'talk') {
      if (inp.hit('Escape') || inp.padStart()) this.talkSkip();
      else if (inp.hit('Enter') || inp.dashPressed()) this.talkAdvance();
    } else {
      if (this.ui.settingsOpen && inp.hit('Escape')) this.ui.closeOverlay();
      else if (inp.hit('Escape', 'KeyP') || ((this.state === 'play' || this.state === 'pause') && inp.padStart())) this.togglePause();
      if ((this.state === 'title' || this.state === 'over') && !this.ui.settingsOpen && (inp.hit('Enter', 'Space') || inp.padStart())) this.ui.start();
      this.ui.navigate();
    }
    if (this.state === 'event') {
      if (inp.hit('Digit1', 'Numpad1')) this.chooseEvent(0);
      else if (inp.hit('Digit2', 'Numpad2')) this.chooseEvent(1);
      else if (inp.hit('Digit3', 'Numpad3')) this.chooseEvent(2);
    }
    if (this.state === 'cards') {
      if (inp.hit('Digit1', 'Numpad1')) this.pick(0);
      else if (inp.hit('Digit2', 'Numpad2')) this.pick(1);
      else if (inp.hit('Digit3', 'Numpad3')) this.pick(2);
      else if (inp.hit('KeyR')) this.reroll();
    }

    if (this.state === 'play') {
      if (inp.ultPressed()) this.ultimate();
      if (inp.altPressed()) this.altFire();
      if (inp.firePressed()) this.perfectReload();
      if (inp.dashPressed()) this.bufDash = 0.16;
      if (inp.attackPressed()) this.bufAtk = 0.2;
      let dt = rdt;
      if (this.hitstop > 0) {
        this.hitstop -= rdt;
        dt = 0;
      } else if (this.slowmo > 0) {
        this.slowmo -= rdt;
        dt *= this.settings.hitstop ? 0.3 : 0.7;
      }
      if (dt > 0) this.step(dt);
      this.director.update(this, dt, rdt);
      this.dojo?.update(dt, rdt);
      this.bufDash = Math.max(0, this.bufDash - rdt);
      this.bufAtk = Math.max(0, this.bufAtk - rdt);
      this.dodgeSlow -= rdt;
    } else if (this.state === 'cine') {
      this.cineStep(rdt);
    } else if (this.state === 'talk') {
      this.talkStep(rdt);
    } else if (this.state === 'title') {
      this.titleStep(rdt);
    } else if (this.state === 'over') {
      // Cayenne s'affaisse, puis se dissipe en braises.
      if (!p.dead) {
        p.fall = Math.min(1, p.fall + rdt * 1.2);
        p.anim += rdt;
        p.swing = null;
        p.moving = false;
        p.dashing = false;
        this.hero.update(rdt, p);
        if (p.fall >= 1) {
          p.dead = true;
          this.burst(p.x, p.y - 8, '#2fc474', 26, 120);
          this.burst(p.x, p.y - 8, '#e8334a', 22, 90);
          this.ring(p.x, p.y - 6, 4, 60, '#e8334a', 0.6);
          this.fx('smoke', p.x, p.y - 8, { fps: 10 });
        }
      }
      this.updateFx(rdt * 0.6);
    }
    this.updateTexts(rdt);
    this.updateCamera(rdt);
    // Zoom et couleur : la caméra se resserre sur les moments forts, la Fadeur délave le monde.
    if (this.state !== 'cine') {
      const goal = this.shot ? this.shot.zoom : this.state === 'over' ? 1.3 : this.state === 'title' ? 1 + 0.03 * Math.sin(this.clock * 0.3) : 1;
      this.zoom += (goal - this.zoom) * (1 - Math.exp(-(this.state === 'over' ? 1.1 : 3.2) * rdt));
    }
    this.audio.hush = this.state === 'title';
    // L'ambiance de la terre : en jeu, et retenue dans les menus et les dialogues.
    const st = this.state;
    const amb = st === 'play' || st === 'cards' || st === 'pause' || st === 'talk' || st === 'event';
    this.audio.ambience(amb ? this.world.biome.id : null, st !== 'play');
    // La musique d'ambiance suit la pression du combat (couches combat et tension) ; en pause ou
    // pendant un dialogue elle reste où elle est.
    if (st === 'play') this.audio.setIntensity(this.dojo ? 0.2 : this.musicIntensity());
    else if (st === 'cards' || st === 'event' || st === 'over' || st === 'title') this.audio.setIntensity(0);
    if (st === 'play') this.audio.ambientTick(rdt);
    this.vfx.tick(rdt);
    this.vfx.calm += ((st === 'play' ? this.threatNear() : 0) - this.vfx.calm) * Math.min(1, 10 * rdt);
    this.zoomPunch *= Math.exp(-7 * rdt);
    this.gray += (this.grayGoal - this.gray) * (1 - Math.exp(-this.grayRate * rdt));
    this.ui.view(this.zoom + this.zoomPunch, this.gray);
    if (!this.headless) renderGame(this);
    this.ui.sync(this);
    inp.endFrame();
  }

  private step(dt: number): void {
    this.time += dt;
    this.updatePlayer(dt);
    // Pendant l'Ultime, le monde de Cayenne tourne au ralenti : ennemis, projectiles, menaces.
    const edt = this.player.ultT > 0 ? dt * 0.4 : dt;
    this.updateEnemies(edt);
    this.updateBullets(dt, edt);
    this.updateThreats(edt);
    this.updatePowers(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        this.shooter = t.shooter ?? null;
        t.f();
        this.shooter = null;
      }
    }
    this.updateFx(dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.boss?.dead) this.boss = null;
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    let tx = p.x;
    let ty = p.y - 10;
    if (this.cine && this.state === 'cine') [tx, ty] = this.cineTarget();
    else if (this.shot) {
      tx = this.shot.x;
      ty = this.shot.y;
    }
    if (this.state === 'play' && this.input.usingMouse && !this.input.usingTouch) {
      tx += Math.cos(p.aim) * 14;
      ty += Math.sin(p.aim) * 10;
    }
    // Elle devance un peu la course : on voit mieux ce qui arrive.
    if (this.state === 'play' && !this.shot) {
      tx += p.vx * 0.11;
      ty += p.vy * 0.08;
    }
    if (this.state === 'title') {
      // Écran d'accueil : la caméra devance sa course.
      tx += p.vx * 0.3;
      ty += p.vy * 0.25 - 6;
    }
    const k = 1 - Math.exp(-7 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.shakeAmt *= Math.exp(-11 * dt);
    if (this.shakeAmt < 0.05) this.shakeAmt = 0;
    const kd = Math.exp(-16 * dt);
    this.kick.x *= kd;
    this.kick.y *= kd;
  }

  // ── Cayenne ───────────────────────────────────────────────────────────────

  lvl(id: string): number {
    return this.player.powers[id] ?? 0;
  }

  playerDamage(): number {
    const p = this.player;
    let m = p.dmgMult;
    const rage = this.lvl('habanero');
    if (rage) m *= 1 + (1 - p.hp / p.maxHp) * 0.8 * rage;
    // Adrénaline I : +10 % de dégâts ; V : encore +15 %.
    if (p.adr >= 1) m *= p.adr >= 5 ? 1.25 : 1.1;
    return BASE_DMG * m;
  }

  /** Un ennemi peut-il être visé et blessé ? */
  private open(e: Enemy): boolean {
    return !e.dead && e.spawnT <= 0 && !e.hidden;
  }

  private nearest(x: number, y: number, range: number, skip?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bd = range * range;
    for (const e of this.enemies) {
      if (!this.open(e) || skip?.has(e.id)) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const inp = this.input;
    const [mx, my] = inp.move();
    p.moving = mx !== 0 || my !== 0;

    // Visée : souris, stick droit, sinon l'ennemi le plus proche.
    if (inp.usingMouse && !inp.usingTouch) {
      const wx = this.r.camX + (inp.mouseX * this.r.dpr) / this.r.scale;
      const wy = this.r.camY + (inp.mouseY * this.r.dpr) / this.r.scale;
      p.aim = Math.atan2(wy - (p.y - 8), wx - p.x);
    } else if (inp.padAimX || inp.padAimY) {
      p.aim = Math.atan2(inp.padAimY, inp.padAimX);
    } else {
      const t = this.nearest(p.x, p.y, 150);
      if (t) p.aim = Math.atan2(t.y - 5 - (p.y - 8), t.x - p.x);
      else if (p.moving) p.aim = Math.atan2(my, mx);
    }

    p.atkT -= dt;
    p.comboT -= dt;
    p.gunCd -= dt;
    p.gunT -= dt;
    p.gunKick -= dt;
    p.surgeT -= dt;
    p.altCd = Math.max(0, p.altCd - dt);
    // Chargeur vidé : rechargement complet, que l'on peut réussir parfaitement (voir `perfectReload`).
    if (p.fullT > 0) {
      p.fullT -= dt;
      if (p.fullT <= 0) {
        p.fullT = 0;
        p.ammo = p.ammoMax;
        this.audio.sfx('reload');
      }
    }
    // Sinon le chargeur se regarnit balle après balle dès qu'on cesse de tirer.
    else if (p.ammo < p.ammoMax) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        p.ammo++;
        p.reloadT = p.ranged.reload * p.reloadMult;
        if (p.ammo === p.ammoMax) this.audio.sfx('reload');
      }
    }
    p.inv -= dt;
    p.swingT -= dt;
    p.hurtT -= dt;
    p.cheerT -= dt;
    p.anim += dt;
    if (p.swing) {
      p.swing.t += dt;
      if (p.swing.t >= p.swing.dur) p.swing = null;
    }
    if (p.dashCharges < p.dashMax) {
      p.dashCd -= dt;
      if (p.dashCd <= 0) {
        p.dashCharges++;
        p.dashCd = DASH_CD * p.dashCdMult;
        // La ruée est prête : un souffle clair aux pieds de Cayenne le signale.
        if (this.state === 'play') this.wave(p.x, p.y, 2, 10, 'rgba(200,255,226,0.75)', 0.2);
      }
    }
    if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    const veil = this.lvl('vanille');
    if (veil && !p.shieldUp) {
      p.shieldT -= dt;
      if (p.shieldT <= 0) {
        p.shieldUp = true;
        this.ring(p.x, p.y - 8, 22, 12, '#c06bff', 0.3);
      }
    }

    // Ruée : brève, invulnérable, rechargée vite.
    p.dodgeT -= dt;
    p.riposteT -= dt;
    if (p.ultT > 0) this.updateUltimate(dt);
    if (this.bufDash > 0 && p.dashCharges > 0 && p.dashT <= 0) {
      this.bufDash = 0;
      let dx = mx;
      let dy = my;
      if (!p.moving) {
        dx = Math.cos(p.aim);
        dy = Math.sin(p.aim);
      }
      const len = Math.hypot(dx, dy) || 1;
      p.dashX = dx / len;
      p.dashY = dy / len;
      p.dashT = 0.17;
      p.dashHit = false;
      p.charge = 0;
      p.dodgeT = 0.2;
      p.dodged = false;
      this.dust(p.x, p.y, 7, -p.dashX * 46, -p.dashY * 30);
      this.wave(p.x, p.y, 3, 15, 'rgba(255,255,255,0.5)', 0.22);
      if (p.dashCharges === p.dashMax) p.dashCd = DASH_CD * p.dashCdMult;
      p.dashCharges--;
      p.inv = Math.max(p.inv, 0.26);
      p.swingT = 0;
      p.swing = null;
      this.setView(p.dashX, p.dashY);
      this.audio.sfx('dash');
      this.dojo?.on('dash');
      this.fx('smoke', p.x, p.y - 4, { fps: 18, scale: 0.6 });
      this.vfx.dash(p.x, p.y - 6, Math.atan2(p.dashY, p.dashX), '#4dffa0');
    }

    p.dashing = p.dashT > 0;
    if (p.dashing) {
      p.dashT -= dt;
      p.x += p.dashX * 340 * dt;
      p.y += p.dashY * 340 * dt;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.05;
        const img = this.hero.silhouette('#4dffa0', this.ghostPool.pop() ?? makeCanvas(HeroRig.SIZE, HeroRig.SIZE));
        this.ghosts.push({ x: p.x, y: p.y, img, flip: p.face < 0, t: 0.26 });
        // Traits de vitesse : ils filent en sens inverse, de part et d'autre du corps.
        for (let i = 0; i < 2; i++) {
          const o = this.rng.range(-9, 9);
          this.parts.push({
            x: p.x - p.dashY * o, y: p.y - 8 + p.dashX * o * 0.7, vx: -p.dashX * 230, vy: -p.dashY * 230,
            life: 0.16, max: 0.16, color: '#c8ffe2', size: 1, grav: 0, glow: true, len: 9, drag: 1,
          });
        }
      }
      const trail = this.lvl('paprika');
      if (trail) {
        p.trailT -= dt;
        if (p.trailT <= 0) {
          p.trailT = 0.035;
          this.zones.push({ x: p.x, y: p.y, r: 11, t: 2.2, tick: 0.1, dmg: this.playerDamage() * 0.4 * trail });
        }
      }
      this.touchDecor(p.x, p.y, 9, true);
      if (p.dashT <= 0) {
        p.dashing = false;
        p.vx = p.dashX * BASE_SPEED * 0.6;
        p.vy = p.dashY * BASE_SPEED * 0.6;
        const wave = this.lvl('wasabi');
        if (wave) {
          const rad = 34 + wave * 6;
          this.ring(p.x, p.y - 4, 6, rad, '#7dff9a', 0.32);
          this.burst(p.x, p.y - 4, '#7dff9a', 14, 110);
          this.audio.sfx('boom');
          this.shake(4);
          this.areaDamage(p.x, p.y, rad, this.playerDamage() * 1.2 * wave, 200, '#a8ffb8');
          // Accord Orage Vert : l'onde foudroie aussi les ennemis alentour.
          if (this.lvl('orage')) {
            const near = this.enemies.filter((e) => this.open(e) && Math.hypot(e.x - p.x, e.y - p.y) < rad * 1.8).slice(0, 5);
            for (const e of near) {
              this.vfx.bolt(p.x, p.y - 8, e.x, e.y - 6 - e.z, '#a8ffb8');
              this.damageEnemy(e, this.playerDamage() * 1.1, { color: '#ffe14a', quiet: true });
            }
            if (near.length) this.audio.sfx('zap');
          }
        }
      }
    } else {
      const sp = BASE_SPEED * p.speedMult * (p.adr >= 4 ? 1.1 : 1) * ((p.charge ?? 0) > 0 ? 0.5 : p.swingT > 0 ? 0.75 : p.gunT > 0 ? p.ranged.move : 1);
      const k = Math.min(1, 18 * dt);
      p.vx += (mx * sp - p.vx) * k;
      p.vy += (my * sp - p.vy) * k;
      p.x += (p.vx + p.lx) * dt;
      p.y += (p.vy + p.ly) * dt;
      const decay = Math.min(1, 12 * dt);
      p.lx -= p.lx * decay;
      p.ly -= p.ly * decay;
      // Un peu de poussière à chaque foulée.
      if (p.moving) {
        p.stepT -= dt;
        if (p.stepT <= 0) {
          p.stepT = 0.31;
          this.audio.footstep(this.stepKind(p.x, p.y), p.gunT > 0 || p.swingT > 0 ? 0.75 : 1);
          // Chaque foulée marque le sol : une ride dans l'eau, des étincelles sur la braise,
          // un peu de poussière ailleurs.
          const pool = this.world.surface(p.x, p.y) === 2 ? this.world.poolStyle : '';
          if (pool === 'water') {
            this.wave(p.x, p.y + 1, 2, 10, 'rgba(214,238,255,0.8)', 0.5);
            this.sparks(p.x, p.y - 1, -Math.PI / 2, 0.7, 2, 70, '#d6eeff');
          } else if (pool === 'embers' || pool === 'rift' || pool === 'crystal') {
            this.sparks(p.x, p.y - 1, -Math.PI / 2, 0.9, 3, 90, pool === 'embers' ? '#ffb347' : this.world.poolGlow);
          } else this.dust(p.x - mx * 4, p.y, 3, -mx * 18, -my * 10, pool === 'ice' ? '#f0f8ff' : '#e2d8c6');
        }
        // Neige et cendre gardent la trace de chaque pied, l'un après l'autre, tous les neuf pixels.
        const soft = this.world.groundStyle;
        if ((soft === 'snow' || soft === 'ash') && Math.hypot(p.x - this.markX, p.y - this.markY) > 9) {
          this.markX = p.x;
          this.markY = p.y;
          if (this.world.surface(p.x, p.y) === 0) {
            this.foot = -this.foot;
            if (this.marks.length > 90) this.marks.shift();
            this.marks.push({ x: p.x - my * 2.5 * this.foot, y: p.y + mx * 1.5 * this.foot, t: 7 });
          }
        }
      } else p.stepT = 0.1;
      // Orientation : la visée pendant un coup, sinon le déplacement.
      if (p.swing || p.gunT > 0) this.faceAim();
      else if (p.moving) this.setView(mx, my);
      else if (inp.usingMouse && !inp.usingTouch) this.faceAim();
    }
    this.world.resolve(p, 4);
    this.touchDecor(p.x, p.y, 10, false);

    // Frapper pendant la ruée porte une estocade (une par ruée), sans attendre la cadence.
    // Un appui donne un coup du combo ; tenir Frappe, le coup parti, arme un coup chargé qui part
    // quand on relâche (s'il est plein).
    const held = inp.attackHeld();
    const atk = this.bufAtk > 0;
    const charge = p.charge ?? 0;
    if (p.dashing) {
      p.charge = 0;
      if ((atk || held) && !p.dashHit && p.dashT < 0.12) {
        this.bufAtk = 0;
        this.dashStrike();
      }
    } else if (atk && p.atkT <= 0 && charge <= 0) {
      this.bufAtk = 0;
      this.attack();
    } else if (held && p.atkT <= 0 && !p.swing) {
      const was = charge;
      p.charge = Math.min(1, charge + (dt * (1 + 0.43 * this.lvl('galanga'))) / p.melee.charged.time);
      if (was < 1 && p.charge >= 1) {
        // Charge pleine : la lame chante.
        this.audio.sfx('ready');
        this.input.rumble(0, 0.35, 80);
        const tip = this.hero.tip(p);
        this.vfx.burst(tip.x, tip.y, 10, p.melee.color[1], 'starB', 0.22);
      }
      // Des étincelles convergent vers la lame pendant qu'elle se charge.
      if (p.charge < 1 && this.rng.chance(dt * 30)) {
        const tip = this.hero.tip(p);
        const r = this.rng.angle();
        this.vfx.add({ tex: 'glow', x: tip.x + Math.cos(r) * 16, y: tip.y + Math.sin(r) * 12, vx: -Math.cos(r) * 70, vy: -Math.sin(r) * 55, life: 0.22, s0: 4, s1: 1.5, color: p.melee.color[1], alpha: 0.8 });
      }
      this.bufAtk = 0;
    } else if (!held && charge > 0) {
      p.charge = 0;
      if (charge >= 1) this.chargedStrike();
    }
    // Akimbo : tir maintenu, tant que la lame ne travaille pas.
    else if (inp.specialHeld() && !atk && !held && !p.swing && p.gunCd <= 0) this.fire();
    this.hero.update(dt, p);
    // La lame reflète les épices acquises : braises, givre, étincelles.
    const tip = this.hero.tip(p);
    if (p.riposteT > 0 && this.rng.chance(dt * 40)) this.spark(tip.x + this.rng.range(-2, 2), tip.y + this.rng.range(-2, 2), '#7dffd8', -10);
    if (this.lvl('fantome') && this.rng.chance(dt * 16)) this.spark(tip.x, tip.y, '#ff9a4a', -28);
    if (this.lvl('givre') && this.rng.chance(dt * 9)) this.spark(tip.x, tip.y, '#9adfff', 16);
    if (this.lvl('sichuan') && this.rng.chance(dt * 7)) this.spark(tip.x + this.rng.range(-3, 3), tip.y + this.rng.range(-3, 3), '#ffe14a', 0);
  }

  private faceAim(): void {
    this.setView(Math.cos(this.player.aim), Math.sin(this.player.aim));
  }

  /** Oriente Cayenne dans l'une de ses huit directions (cinq vues, miroir compris). */
  setView(fx: number, fy: number): void {
    const p = this.player;
    if (Math.abs(fx) > 0.12) p.face = fx > 0 ? 1 : -1;
    // Élévation du regard : +π/2 vers la caméra, −π/2 vers le fond.
    const phi = Math.atan2(fy, Math.abs(fx));
    const order = ['back', 'back34', 'side', 'front34', 'front'] as const;
    const bounds = [-1.18, -0.4, 0.4, 1.18];
    let i = 0;
    while (i < 4 && phi > bounds[i]) i++;
    // Petite marge avant de changer de vue, pour ne pas clignoter à la frontière.
    const cur = order.indexOf(p.view);
    if (i !== cur) {
      const edge = bounds[Math.min(i, cur)];
      if (Math.abs(i - cur) > 1 || Math.abs(phi - edge) > 0.07) p.view = order[i];
    }
  }

  /** Enchaînement de trois coups ; le troisième balaie large et frappe fort. */
  private attack(): void {
    const p = this.player;
    p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
    p.comboT = 0.7;
    const third = p.combo === 2;
    const W = p.melee;
    const j = third ? 1 : 0;
    p.atkT = W.rate[j] / (p.atkSpeed * (p.adr >= 2 ? 1.1 : 1));
    p.swingT = W.slow[j];
    const range = W.range[j] * p.rangeMult;
    const half = W.half[j];
    const dir = p.combo === 1 ? -1 : 1;
    // Aimantation : la lame se tourne vers l'ennemi le plus proche du geste, et l'élan comble
    // l'écart s'il est un peu trop loin. Le coup part du point où l'élan va porter Cayenne.
    const reach = this.lungeTarget(range, half);
    p.swing = { a: p.aim, half, dir, t: 0, dur: W.dur[j], kind: third ? 'heavy' : 'slash' };
    this.faceAim();
    const push = W.lunge + reach * 12;
    p.lx += Math.cos(p.aim) * push;
    p.ly += Math.sin(p.aim) * push;
    const ox = p.x + Math.cos(p.aim) * reach * 0.85;
    const oy = p.y + Math.sin(p.aim) * reach * 0.85;
    const color = W.color[j];
    const dur = p.swingT * 1.5;
    this.slashes.push({ x: 0, y: 0, follow: true, a: p.aim, r: range, half, t: dur * 0.3, dur, dir, color });
    this.vfx.slash(p, p.aim, range, dir, color, third);
    // La lame arrache quelques étincelles, projetées dans le sens du geste.
    for (let i = 0; i < (third ? 6 : 3); i++) {
      const a = p.aim + dir * half * this.rng.range(-0.2, 1);
      this.sparks(ox + Math.cos(a) * range * 0.95, oy - 7 + Math.sin(a) * range * 0.95, a + (dir * Math.PI) / 2, 0.35, 1, third ? 170 : 130, third ? '#ffe2a8' : '#ffd0d8');
    }
    if (third || reach > 6) this.dust(p.x + Math.cos(p.aim) * 6, p.y, third ? 5 : 3, -Math.cos(p.aim) * 30, -Math.sin(p.aim) * 20);
    this.audio.sfx(third ? 'slash3' : 'slash');
    const dmg = this.playerDamage() * W.dmg[j];
    this.strike(ox, oy - 7, p.aim, range, half, dmg, third, W.kb[j], W.stun[j]);
    // Coup de grâce du kanabō : le sol se fend autour du point d'impact.
    if (third && W.finisher === 'slam') {
      const sx = ox + Math.cos(p.aim) * range * 0.75;
      const sy = oy + Math.sin(p.aim) * range * 0.6;
      this.timers.push({
        t: 0.08,
        f: () => {
          this.ring(sx, sy, 6, 46, '#ffd23f', 0.32);
          this.wave(sx, sy, 4, 52, 'rgba(255,210,63,0.8)', 0.36);
          this.debris(sx, sy - 2, sy + 2, ['#8a7a6a', '#5a4a3e', '#b8a890'], 14, 150);
          this.dust(sx, sy, 8);
          this.audio.sfx('boom');
          this.shake(6);
          this.input.rumble(0.7, 0.4, 160);
          this.areaDamage(sx, sy, 46, this.playerDamage() * 1.4, 260, '#ffe9a8');
        },
      });
    }
    if (third && W.finisher === 'spin') this.ring(p.x, p.y - 6, 6, range, '#c8f0ff', 0.26);

    const echo = this.lvl('sesame');
    if (echo && this.rng.chance(0.2 * echo)) {
      const a = p.aim;
      this.timers.push({
        t: 0.12,
        f: () => {
          this.slashes.push({ x: 0, y: 0, follow: true, a, r: range * 1.08, half, t: 0.06, dur: 0.2, dir: -dir, color: '#e8e8ff' });
          this.audio.sfx('slash');
          this.strike(p.x, p.y - 7, a, range * 1.08, half, dmg * 0.6, false);
        },
      });
    }
    const nova = this.lvl('curcuma');
    if (third && nova) {
      const rad = 44 + nova * 6;
      this.ring(p.x, p.y - 6, 8, rad, '#ffd23f', 0.36);
      this.burst(p.x, p.y - 6, '#ffd23f', 16, 120);
      this.areaDamage(p.x, p.y, rad, this.playerDamage() * 1.5 * nova, 160, '#ffe9a8');
      // Accord Feu d'Artifice : chaque ennemi pris dans l'éclat explose à son tour.
      if (this.lvl('artifice')) {
        const hitN = this.enemies.filter((e) => this.open(e) && Math.hypot(e.x - p.x, e.y - p.y) < rad).slice(0, 6);
        hitN.forEach((e, i) =>
          this.after(0.08 + i * 0.05, () => {
            if (e.dead) return;
            this.explodeFx(e.x, e.y - 6, 16, '#ffb050');
            this.areaDamage(e.x, e.y, 30, this.playerDamage() * 1.2, 140, '#ffe9a8');
          }),
        );
      }
    }
  }

  /** Oriente le coup vers la cible la mieux placée devant Cayenne ; renvoie l'élan
   * supplémentaire (en pixels) pour l'atteindre, 0 si elle est déjà à portée. */
  private lungeTarget(range: number, half: number): number {
    const p = this.player;
    if (!this.settings.aim) return 0;
    let best: Enemy | null = null;
    let score = Infinity;
    let gap = 0;
    let ang = p.aim;
    for (const e of this.enemies) {
      if (!this.open(e)) continue;
      const ex = e.x - p.x;
      const ey = e.y - 5 - e.z - (p.y - 7);
      const d = Math.hypot(ex, ey) - e.r;
      if (d > range + 22) continue;
      const a = Math.atan2(ey, ex);
      const da = Math.abs(angDiff(p.aim, a));
      if (da > Math.min(half, 0.75)) continue;
      const sc = d + da * 40 + (e.boss ? -10 : 0);
      if (sc < score) {
        score = sc;
        best = e;
        gap = d;
        ang = a;
      }
    }
    if (!best) return 0;
    p.aim += Math.max(-0.35, Math.min(0.35, angDiff(p.aim, ang)));
    return Math.max(0, Math.min(18, gap - range * 0.7));
  }

  /** Frappe en ruée : une estocade longue et étroite, plus forte qu'un coup normal. */
  /** Coup chargé, propre à chaque arme : iaï du katana (une coupe en ligne droite, Cayenne
   * traverse), tourbillon du naginata (tout autour), fente du sol du kanabō (la terre s'ouvre
   * devant lui). Environ trois fois un coup normal ; il perce l'armure, tranche tous les
   * projectiles sur son passage, grosses orbes et mines comprises, et nourrit l'Ultime. */
  private chargedStrike(): void {
    const p = this.player;
    const W = p.melee;
    const a = p.aim;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ember = this.lvl('fenugrec');
    const dmg = this.playerDamage() * W.dmg[1] * 2.4 * (1 + 0.4 * ember);
    const kind = W.finisher;
    if (ember) {
      // Fenugrec : une onde de braises part de Cayenne au moment du coup.
      this.areaDamage(p.x, p.y, 46 + 8 * ember, this.playerDamage() * 0.8 * ember, 180, '#ffb050');
      this.vfx.groundRing(p.x, p.y, 24 + 4 * ember, '#ff8a3a', 0.4);
    }
    this.dojo?.on('charged');
    p.combo = 2;
    p.comboT = 0;
    p.atkT = W.rate[1] * 1.15 / p.atkSpeed;
    p.swingT = W.slow[1];
    this.faceAim();
    this.charge(ULT.melee * 3);
    this.text(p.x, p.y - 44, W.charged.name, W.color[1], 9);
    const hit = (e: Enemy, k = 1): void => this.damageEnemy(e, dmg * k, { melee: true, a: Math.atan2(e.y - p.y, e.x - p.x), kb: 280, stun: 0.45, pierce: true, color: W.color[1] });
    const cut = (inside: (b: Bullet) => boolean): void => {
      let n = 0;
      for (const b of this.bullets) {
        if (b.friendly || b.life <= 0 || !inside(b)) continue;
        b.life = 0;
        n++;
        this.burst(b.x, b.y, b.shot.color, 4, 60);
      }
      if (n) {
        this.audio.sfx('parry');
        this.charge(Math.min(n, 6) * ULT.parry);
        this.dojo?.on('parry', n);
      }
    };
    if (kind === 'sweep') {
      // Iaï : Cayenne file droit devant et tranche tout sur sa ligne.
      const len = 100;
      const x0 = p.x;
      const y0 = p.y - 7;
      const x1 = x0 + ca * len;
      const y1 = y0 + sa * len;
      const near = (x: number, y: number, r: number): boolean => {
        const t = Math.max(0, Math.min(len, (x - x0) * ca + (y - y0) * sa));
        return Math.hypot(x0 + ca * t - x, y0 + sa * t - y) < r;
      };
      for (const e of this.enemies) if (this.open(e) && near(e.x, e.y - 6 - e.z, e.r + 10)) hit(e);
      cut((b) => near(b.x, b.y, 12));
      p.swing = { a, half: 0.3, dir: 1, t: 0, dur: 0.32, kind: 'thrust' };
      p.lx += ca * 230;
      p.ly += sa * 230;
      p.inv = Math.max(p.inv, 0.28);
      this.slashes.push({ x: 0, y: 0, follow: true, a, r: 46, half: 0.3, t: 0.04, dur: 0.24, dir: 1, color: W.color[0] });
      this.vfx.iai(x0, y0, x1, y1, W.color[0]);
      this.dust(p.x, p.y, 6, -ca * 50, -sa * 30);
      this.audio.sfx('slash3');
      this.audio.sfx('dash');
    } else if (kind === 'spin') {
      // Tourbillon : la lame fait le tour complet de Cayenne.
      const R = W.range[1] * p.rangeMult * 1.35;
      for (const e of this.enemies) if (this.open(e) && Math.hypot(e.x - p.x, e.y - 6 - e.z - (p.y - 7)) < R + e.r) hit(e);
      cut((b) => Math.hypot(b.x - p.x, b.y - (p.y - 7)) < R + 3);
      p.swing = { a, half: Math.PI, dir: 1, t: 0, dur: 0.42, kind: 'heavy' };
      this.slashes.push({ x: 0, y: 0, follow: true, a, r: R, half: Math.PI, t: 0.06, dur: 0.4, dir: 1, color: W.color[0] });
      for (let i = 0; i < 3; i++) this.vfx.slash(p, a + (i * Math.PI * 2) / 3, R * 0.9, 1, W.color[i % 2], false);
      this.vfx.groundRing(p.x, p.y, R * 0.55, W.color[1], 0.45);
      this.ring(p.x, p.y - 6, 8, R, W.color[1], 0.3);
      this.audio.sfx('slash3');
    } else {
      // Fente du sol : le kanabō s'abat, et la terre s'ouvre devant Cayenne, coup après coup.
      p.swing = { a, half: 1.3, dir: 1, t: 0, dur: 0.46, kind: 'heavy' };
      const x0 = p.x + ca * 22;
      const y0 = p.y + sa * 16;
      this.audio.sfx('slash3');
      for (let i = 0; i < 6; i++) {
        this.timers.push({
          t: 0.06 + i * 0.07,
          f: () => {
            const x = x0 + ca * i * 20;
            const y = y0 + sa * i * 15;
            const r = 22 + i * 1.5;
            for (const e of this.enemies) if (this.open(e) && Math.hypot(e.x - x, e.y - y) < r + e.r) hit(e, i === 0 ? 1 : 0.55);
            cut((b) => Math.hypot(b.x - x, b.y - y) < r + 3);
            this.fx('rock', x, y - 6, { fps: 22, scale: 0.8 });
            this.debris(x, y - 2, y + 2, ['#8a7a6a', '#5a4a3e', '#b8a890'], 6, 130);
            this.dust(x, y, 3);
            this.vfx.groundRing(x, y, r * 0.55, W.color[0], 0.35);
            this.shake(i === 0 ? 7 : 3);
            if (i === 0 || i === 5) this.audio.sfx('boom');
          },
        });
      }
    }
    this.stop(0.07);
    this.shake(5);
    this.kickCam(a, 3);
    this.input.rumble(0.8, 0.5, 200);
  }

  private dashStrike(): void {
    const p = this.player;
    p.dashHit = true;
    const a = Math.atan2(p.dashY, p.dashX);
    p.aim = a;
    p.atkT = 0.3 / p.atkSpeed;
    p.swingT = 0.12;
    p.comboT = 0.7;
    p.combo = 1;
    p.swing = { a, half: 0.3, dir: 1, t: 0, dur: 0.3, kind: 'thrust' };
    const W = p.melee;
    const range = W.thrust[0] * p.rangeMult;
    this.slashes.push({ x: 0, y: 0, follow: true, a, r: range, half: 0.34, t: 0.05, dur: 0.22, dir: 1, color: '#96f5a8' });
    this.audio.sfx('thrust');
    const bonus = 1 + 0.5 * this.lvl('yuzu');
    this.strike(p.x, p.y - 7, a, range, 0.5, this.playerDamage() * W.thrust[1] * bonus, true, W.kb[1], W.stun[1]);
  }

  private strike(x: number, y: number, a: number, range: number, half: number, dmg: number, heavy: boolean, kb = heavy ? 210 : 130, stun = heavy ? 0.22 : 0.12): void {
    let hits = 0;
    this.critHits = 0;
    const riposte = this.player.riposteT > 0;
    for (const e of this.enemies) {
      if (!this.open(e)) continue;
      const ex = e.x - x;
      const ey = e.y - 5 - e.z - y;
      const d = Math.hypot(ex, ey);
      if (d - e.r > range) continue;
      const ang = Math.atan2(ey, ex);
      if (d > e.r + 7 && Math.abs(angDiff(a, ang)) > half) continue;
      this.damageEnemy(e, dmg, { melee: true, a: ang, kb, stun });
      this.charge(ULT.melee);
      hits++;
    }
    // Elle frôle les feuillages : ils frissonnent et laissent tomber quelques feuilles.
    this.rustle.length = 0;
    this.world.decorIn(x - range - 12, y - range - 4, x + range + 12, y + range + 30, this.rustle);
    for (const d of this.rustle) {
      if (d.shake || !LEAFY.test(d.name)) continue;
      const top = d.y - d.spr.h * 0.55;
      const dd = Math.hypot(d.x - x, top - y);
      if (dd > range + 12 || (dd > 12 && Math.abs(angDiff(a, Math.atan2(top - y, d.x - x))) > half + 0.3)) continue;
      d.shake = 0.3;
      this.shaken.push(d);
      const cols = LEAVES[this.world.biome.id] ?? LEAVES.forest;
      for (let i = 0; i < (heavy ? 11 : 7); i++) {
        const life = this.rng.range(0.8, 1.4);
        this.parts.push({
          x: d.x + this.rng.range(-d.spr.w * 0.34, d.spr.w * 0.34), y: top + this.rng.range(-8, 8), vx: Math.cos(a) * 36 + this.rng.range(-30, 30), vy: this.rng.range(-44, 0),
          life, max: life, color: this.rng.pick(cols), size: this.rng.chance(0.6) ? 2 : 1, grav: 46, glow: false, floor: d.y + this.rng.range(-2, 7), drag: 2.2,
        });
      }
    }
    // La lame tranche aussi les petits projectiles ennemis, à l'instant du coup.
    let parried = 0;
    let clanged = false;
    for (const b of this.bullets) {
      if (b.friendly || b.life <= 0) continue;
      const bx = b.x - x;
      const by = b.y - y;
      const d = Math.hypot(bx, by);
      if (d > range + 3 || Math.abs(angDiff(a, Math.atan2(by, bx))) > half) continue;
      // Grosses orbes et mines sont trop lourdes pour la lame : elle ricoche, il faut les esquiver.
      if (b.fam === 'big' || b.fam === 'mine') {
        if (!clanged) this.vfx.impact(b.x, b.y, Math.atan2(by, bx) + Math.PI, '#c8d8ff', false, true);
        clanged = true;
        continue;
      }
      b.life = 0;
      parried++;
      this.burst(b.x, b.y, b.shot.color, 4, 60);
    }
    if (parried || clanged) this.audio.sfx('parry');
    // Trancher un projectile nourrit l'Ultime (un peu, et pas plus de quatre par coup).
    if (parried) this.charge(Math.min(parried, 4) * ULT.parry);
    if (parried || clanged) this.dojo?.on('parry', parried);
    // … et le décor : herbes hautes, pots, caisses, coffres.
    this.nearby.length = 0;
    this.world.interactive(x, y + 7, range + 6, this.nearby);
    for (const d of this.nearby) {
      const dx = d.x - x;
      const dy = d.y - 6 - y;
      if (Math.hypot(dx, dy) > 12 && Math.abs(angDiff(a, Math.atan2(dy, dx))) > half + 0.2) continue;
      this.hitDecor(d);
    }
    if (hits) {
      this.dojo?.on('hit');
      // Plus la lame mord de chair, plus l'image s'arrête : chaque ennemi touché, chaque
      // critique ajoute un instant ; la caméra est poussée dans le sens du coup.
      this.stop(Math.min(0.11, (heavy ? 0.07 : 0.035) + 0.008 * (hits - 1) + (this.critHits ? 0.02 : 0)));
      this.shake(heavy ? 4.5 : 2);
      this.kickCam(a, heavy ? 3.2 : 1.6);
      this.input.rumble(heavy ? 0.45 : 0.15, heavy ? 0.6 : 0.35, heavy ? 90 : 55);
      if (riposte) {
        this.player.riposteT = 0;
        this.text(x + Math.cos(a) * range * 0.7, y - 22 + Math.sin(a) * range * 0.4, 'Riposte', '#7dffd8', 9);
        this.ring(x, y, 4, range, '#7dffd8', 0.22);
      }
    }
  }

  /** Adrénaline : tous les trois ennemis abattus sans être touché, un niveau de plus (cinq au
   * plus). I dégâts, II cadence, III charge de l'Ultime, IV vitesse, V dégâts et critiques. */
  private adrenaline(): void {
    const p = this.player;
    if (this.state !== 'play' || p.adr >= 5) return;
    if (++p.adrKills < 3) return;
    p.adrKills = 0;
    p.adr++;
    const what = [
      '',
      T('+10 % dégâts', '+10% damage'),
      T('+10 % cadence', '+10% attack speed'),
      T('Ultime plus rapide', 'Faster Ultimate'),
      T('+10 % vitesse', '+10% move speed'),
      T('dégâts et critiques', 'damage & crits'),
    ][p.adr];
    this.text(p.x, p.y - 36, T(`Adrénaline ${roman(p.adr)} · ${what}`, `Adrenaline ${roman(p.adr)} · ${what}`), '#7dffd8', 7);
    this.ring(p.x, p.y - 8, 4, 22 + p.adr * 4, '#7dffd8', 0.3);
    this.audio.sfx('reload');
    this.input.rumble(0.05, 0.3, 60);
  }

  /** Mille Piments : l'image se fige sur Cayenne (carton illustré), puis pendant quelques
   * secondes le monde ralentit autour de lui ; son arme de tir se vide toute seule sur les ennemis
   * les plus proches, des anneaux de feu l'entourent, et tout finit dans une déflagration. */
  ultimate(): void {
    const p = this.player;
    if (this.state !== 'play' || p.ultT > 0 || p.dead) return;
    if (p.ult < 100) {
      this.audio.sfx('empty');
      return;
    }
    p.ult = 0;
    this.dojo?.on('ult');
    p.ultT = ULT.duration + 0.8 * this.lvl('rasel');
    p.ultFire = 0;
    p.ultNova = 0.25;
    p.inv = Math.max(p.inv, p.ultT + 0.4);
    this.stop(0.6);
    this.ui.cutin('akimbo', T('Mille Piments', 'Thousand Peppers'), '千辛');
    this.audio.sfx('ult');
    this.input.rumble(1, 1, 500);
    this.impact(0.6);
    this.ring(p.x, p.y - 8, 6, 96, '#ffc857', 0.6);
    this.ring(p.x, p.y - 8, 4, 64, '#ff3b5c', 0.5);
    this.vfx.ultimate(p.x, p.y - 2, '#ff8a3a');
    for (const b of this.bullets) {
      if (b.friendly || Math.hypot(b.x - p.x, b.y - p.y) > 150) continue;
      b.life = 0;
      this.burst(b.x, b.y, b.shot.color, 2, 40);
    }
    const balm = this.lvl('baierose');
    if (balm) this.heal(p.maxHp * 0.12 * balm);
  }

  private updateUltimate(dt: number): void {
    const p = this.player;
    p.ultT -= dt;
    p.ultFire -= dt;
    p.ultNova -= dt;
    if (p.ultFire <= 0) {
      const t = this.nearest(p.x, p.y, 200);
      p.ultFire = t ? p.ranged.rate * 0.55 : 0.1;
      if (t && !p.swing) this.shoot(Math.atan2(t.y - 5 - (p.y - 8), t.x - p.x), 0.15);
    }
    if (p.ultNova <= 0) {
      p.ultNova = 0.55;
      this.ring(p.x, p.y - 4, 8, 58, '#ff9a4a', 0.3);
      this.wave(p.x, p.y, 6, 60, 'rgba(255,154,74,0.7)', 0.32);
      this.vfx.groundRing(p.x, p.y, 28, '#ff9a4a', 0.4);
      this.sparks(p.x, p.y - 6, 0, Math.PI, 10, 170, '#ffc857');
      this.areaDamage(p.x, p.y, 58, this.playerDamage() * 1.1, 150, '#ffd0a0');
      this.input.rumble(0.35, 0.3, 120);
    }
    if (this.rng.chance(dt * 30)) this.spark(p.x + this.rng.range(-10, 10), p.y - this.rng.range(0, 20), this.rng.chance(0.5) ? '#ff7a2a' : '#ffc857', -50);
    this.vfx.ultAura(p.x, p.y, '#ff6a2a', dt);
    if (p.ultT <= 0) {
      p.ultT = 0;
      // La déflagration finale.
      const rad = 112;
      this.explodeFx(p.x, p.y - 6, 40, '#ffb060');
      this.ring(p.x, p.y - 6, 10, rad, '#ffc857', 0.6);
      this.ring(p.x, p.y - 6, 6, rad * 0.7, '#ff3b5c', 0.5);
      this.wave(p.x, p.y, 10, rad, 'rgba(255,200,87,0.9)', 0.5);
      this.vfx.groundRing(p.x, p.y, rad * 0.55, '#ffc857', 0.7);
      for (let i = 0; i < 6; i++) this.fx('smoke', p.x + this.rng.range(-40, 40), p.y - 8 + this.rng.range(-26, 18), { fps: 12 + i, scale: 1.2 });
      this.areaDamage(p.x, p.y, rad, this.playerDamage() * 5, 320, '#ffe9a8', true);
      this.impact(1);
      this.stop(0.1);
      this.input.rumble(1, 0.8, 420);
      p.inv = Math.max(p.inv, 0.5);
    }
  }

  /** Matière qui sonne sous un pas : planches d'un pont, nature du bassin, du chemin ou du sol. */
  stepKind(x: number, y: number): string {
    const w = this.world;
    const s = w.surface(x, y);
    if (s === 3) return 'bois';
    if (s === 2) return ({ water: 'eau', ice: 'glace', embers: 'braise', crystal: 'cristal', rift: 'neant', court: 'dalle' } as Record<string, string>)[w.poolStyle] ?? 'pierre';
    if (s === 1) return w.pathStyle === 'paved' ? 'dalle' : w.biome.id === 'snow' ? 'neige' : w.biome.id === 'ash' ? 'cendre' : 'terre';
    const ground: Record<string, string> = { grass: w.biome.id === 'swamp' ? 'boue' : 'herbe', earth: 'terre', ash: 'cendre', stone: 'pierre', snow: 'neige', void: 'neant' };
    return ground[w.groundStyle] ?? 'terre';
  }

  /** Bruitage situé : à gauche ou à droite selon sa place à l'écran, plus doux s'il est loin. */
  sfxAt(name: Sfx, x: number, gain = 1): void {
    const d = x - this.cam.x;
    this.audio.sfx(name, Math.max(-1, Math.min(1, d / 180)) * 0.8, gain * (1 - Math.min(0.5, Math.abs(d) / 600)));
  }

  kickCam(a: number, n: number): void {
    const k = n * this.settings.shake;
    this.kick.x += Math.cos(a) * k;
    this.kick.y += Math.sin(a) * k;
  }

  /** Esquive parfaite : une attaque allait toucher pendant la ruée. Le temps ralentit un
   * instant, la ruée se recharge plus vite, et le prochain coup d'épée sera une riposte. */
  private dodged(x: number, y: number): void {
    const p = this.player;
    if (p.dodgeT <= 0 || p.dodged || this.state !== 'play') return;
    p.dodged = true;
    this.dojo?.on('dodge');
    p.riposteT = 1.3;
    // La ruée se recharge plus vite (pas d'un coup : on n'enchaîne pas les esquives sans fin).
    if (p.dashCharges < p.dashMax) p.dashCd = Math.max(0.05, p.dashCd - 0.3);
    if (this.dodgeSlow <= 0) {
      this.slowmo = Math.max(this.slowmo, 0.2);
      this.dodgeSlow = 2.5;
    }
    this.text(p.x, p.y - 30, T('Esquive', 'Dodge'), '#7dffd8', 9);
    this.charge(ULT.dodge);
    this.input.rumble(0.1, 0.55, 110);
    this.ring(p.x, p.y - 8, 6, 26, '#7dffd8', 0.28);
    this.sparks(p.x, p.y - 8, Math.atan2(p.y - y, p.x - x), 1.2, 6, 150, '#c8fff0');
    this.vfx.perfect(p.x, p.y - 8);
    this.vfx.focusT = 0.4;
    this.audio.sfx('dodge');
  }

  /** Décors au contact : la ruée fauche l'herbe, toucher un coffre l'ouvre. */
  private touchDecor(x: number, y: number, r: number, cut: boolean): void {
    this.nearby.length = 0;
    this.world.interactive(x, y, r, this.nearby);
    for (const d of this.nearby) {
      if (d.kind === Kind.Chest || (cut && d.kind === Kind.Grass)) this.hitDecor(d);
    }
  }

  private hitDecor(d: Decor): void {
    if (d.open) return;
    this.world.remove(d);
    if (d.kind === Kind.Grass) {
      this.fx('pt_grass', d.x, d.y - 4, { fps: 16 });
      this.sfxAt('cut', d.x);
      if (this.rng.chance(0.04)) this.dropHeart(d.x, d.y);
    } else if (d.kind === Kind.Break) {
      this.fx(d.name === 'crate' ? 'pt_wood' : 'pt_vase', d.x, d.y - 6, { fps: 14 });
      this.fx('smoke', d.x, d.y - 6, { fps: 16, scale: 0.6 });
      this.sfxAt('break', d.x);
      this.shake(1.5);
      if (this.rng.chance(0.16)) this.dropHeart(d.x, d.y);
    } else if (d.kind === Kind.Chest) {
      this.fx('circle_spark', d.x, d.y - 8, { fps: 12, glow: true });
      this.vfx.sparkle(d.x, d.y - 8, '#ffd860', 14);
      this.ring(d.x, d.y - 6, 4, 36, '#ffc857', 0.5);
      this.audio.sfx('chest');
      this.dropHeart(d.x, d.y);
      this.dropHeart(d.x, d.y);
      if (this.rng.chance(0.4)) {
        this.rerolls++;
        this.text(d.x, d.y - 24, T('+1 relance', '+1 reroll'), '#ffc857', 8);
      } else {
        this.player.maxHp += 5;
        this.text(d.x, d.y - 24, T('+5 PV max', '+5 max HP'), '#7dff9a', 8);
      }
    }
  }

  /** Salve de braises perforantes, lancée de la pointe de l'épée. */
  /** Akimbo : un pistolet après l'autre, une balle traçante par coup de feu. */
  private fire(): void {
    const p = this.player;
    p.gunT = 0.34;
    this.faceAim();
    if (p.ammo <= 0) {
      p.gunCd = 0.22;
      if (p.fullT <= 0) this.audio.sfx('empty');
      return;
    }
    p.ammo--;
    p.gunCd = p.ranged.rate * p.fireMult * (p.surgeT > 0 ? 0.8 : 1);
    p.reloadT = p.ranged.delay * p.reloadMult;
    this.shoot(p.aim);
    this.dojo?.on('fire');
    if (p.ammo <= 0) {
      // Chargeur vide : la barre de rechargement s'affiche au-dessus de Cayenne.
      p.fullDur = (p.ranged.delay + p.ammoMax * p.ranged.reload) * 0.6 * p.reloadMult;
      p.fullT = p.fullDur;
      p.perfectTried = false;
    }
    this.shake(p.ranged.kind === 'pellet' ? 2.5 : 0.9);
  }

  /** Rechargement parfait, façon Returnal : chargeur vidé, un nouvel appui sur Tirer quand le
   * curseur de la barre passe dans la zone claire recharge d'un coup et lance la « Surcharge »
   * (tirs plus forts et plus rapides pendant 4 s). Un appui à côté, et la chance est passée. */
  private perfectReload(): void {
    const p = this.player;
    if (p.fullT <= 0 || p.perfectTried || p.dead) return;
    p.perfectTried = true;
    const k = 1 - p.fullT / p.fullDur;
    const [z0, z1] = this.perfectZone();
    if (k >= z0 && k <= z1) {
      p.fullT = 0;
      p.ammo = p.ammoMax;
      p.surgeT = 4 + 2 * this.lvl('nigelle');
      this.charge(ULT.reload);
      this.dojo?.on('reload');
      this.text(p.x, p.y - 32, T('Rechargement parfait', 'Perfect reload'), '#ffd23f', 9);
      this.audio.sfx('ready');
      this.audio.sfx('reload');
      this.input.rumble(0.25, 0.5, 120);
      this.vfx.sparkle(p.x, p.y - 12, '#ffd23f', 10);
      this.ring(p.x, p.y - 10, 4, 22, '#ffd23f', 0.3);
    } else {
      this.text(p.x, p.y - 32, T('Raté', 'Missed'), '#a0a8c0', 7);
      this.audio.sfx('empty');
    }
  }

  /** Intensité de la musique (0 calme → 1 combat chargé) : la pression autour de Cayenne,
   * ennemis proches (les élites comptent double) et projectiles ennemis à l'écran. */
  private musicIntensity(): number {
    const p = this.player;
    let press = 0;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0 || e.boss) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      press += (e.elite ? 2 : 1) * Math.max(0, Math.min(1, (220 - d) / 140));
    }
    let shots = 0;
    for (const b of this.bullets) if (!b.friendly) shots++;
    let v = 1 - Math.exp(-(press / 8 + shots / 40));
    if (p.hp < p.maxHp * 0.35) v += 0.15;
    if (this.director.phase === 'spawn') v = Math.max(v, 0.12);
    return Math.min(1, v);
  }

  /** Zone dorée de la barre de rechargement (la Nigelle l'élargit de moitié par niveau). */
  perfectZone(): [number, number] {
    const mid = (PERFECT[0] + PERFECT[1]) / 2;
    const half = ((PERFECT[1] - PERFECT[0]) / 2) * (1 + 0.5 * this.lvl('nigelle'));
    return [Math.max(0.05, mid - half), Math.min(0.97, mid + half)];
  }

  /** Tir secondaire de l'arme de tir (E, Y, clic molette), sur une recharge de quelques secondes :
   * lance de braise qui transperce tout (akimbo), plomb incendiaire qui explose (tromblons),
   * éventail de kunaï. */
  private altFire(scale = 1, echoed = false): void {
    const p = this.player;
    if (p.dead || (p.dashing && !echoed)) return;
    if (p.altCd > 0 && !echoed) {
      this.audio.sfx('empty');
      return;
    }
    const R = p.ranged;
    if (!echoed) {
      p.altCd = R.alt.cd * (1 - 0.25 * this.lvl('poivrelong'));
      this.dojo?.on('alt');
      // Tamarin : le tir secondaire repart une seconde fois, un peu plus faible.
      if (this.lvl('tamarin')) this.after(0.28, () => this.state === 'play' && this.altFire(0.6, true));
    }
    this.faceAim();
    const a = p.aim;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    p.gunT = 0.4;
    p.gunKick = HeroRig.KICK;
    this.setView(ca, sa);
    const { x: ox, y: oy } = this.hero.muzzle(p);
    const dmg = this.playerDamage() * (p.surgeT > 0 ? 1.3 : 1) * scale;
    if (R.kind === 'shot') {
      // Lance de braise : un trait de feu qui traverse tout sur 230 px.
      const len = 230;
      const ex = ox + ca * len;
      const ey = oy + sa * len;
      for (const e of this.enemies) {
        if (!this.open(e)) continue;
        const ty = e.y - 6 - e.z;
        const t = Math.max(0, Math.min(len, (e.x - ox) * ca + (ty - oy) * sa));
        if (Math.hypot(ox + ca * t - e.x, oy + sa * t - ty) < e.r + 7) {
          this.damageEnemy(e, dmg * 3.2, { a, kb: 170, canCrit: true, color: '#ffd27a', stun: 0.25, brk: true });
          this.vfx.burst(e.x, ty, 12, '#ffb347', 'flash', 0.15);
        }
      }
      this.vfx.lance(ox, oy, ex, ey, '#ff8a3a');
      this.muzzle = { x: ox + ca * 3, y: oy + sa * 3, t: 0.12 };
      this.vfx.muzzle(ox + ca * 3, oy + sa * 3, a, '#ff9a3a', true);
      p.lx -= ca * 60;
      p.ly -= sa * 60;
      this.kickCam(a + Math.PI, 3);
      this.shake(3);
      this.audio.sfx('blast');
      this.input.rumble(0.5, 0.4, 140);
    } else if (R.kind === 'pellet') {
      // Plomb incendiaire : il file jusqu'au premier ennemi (ou 150 px) et explose en flammes.
      let dist = 150;
      for (const e of this.enemies) {
        if (!this.open(e)) continue;
        const ty = e.y - 6 - e.z;
        const t = (e.x - ox) * ca + (ty - oy) * sa;
        if (t > 0 && t < dist && Math.hypot(ox + ca * t - e.x, oy + sa * t - ty) < e.r + 5) dist = t;
      }
      const tx = ox + ca * dist;
      const ty = oy + sa * dist;
      const fly = dist / 360;
      this.vfx.add({ tex: 'flameA', x: ox, y: oy, vx: ca * 360, vy: sa * 360, life: fly, s0: 12, s1: 14, aspect: 0.6, rot: a - Math.PI / 2, color: '#fff0b0', color2: '#ff7a2a', lamp: 40, lampI: 0.8 });
      this.after(fly, () => {
        this.explodeFx(tx, ty, 26, '#ff7a2a');
        this.areaDamage(tx, ty, 40, dmg * 2.6, 230, '#ffb050', true);
        for (const e of this.enemies) {
          if (e.dead || Math.hypot(e.x - tx, e.y - ty) > 46) continue;
          e.burn = Math.max(e.burn, 3);
          e.burnDps = Math.max(e.burnDps, dmg * 0.35);
        }
        this.zones.push({ x: tx, y: ty + 4, r: 22, t: 2.4, tick: 0.1, dmg: dmg * 0.5 });
      });
      this.muzzle = { x: ox + ca * 3, y: oy + sa * 3, t: 0.1 };
      this.vfx.muzzle(ox + ca * 3, oy + sa * 3, a, '#ff7a2a', true);
      p.lx -= ca * 90;
      p.ly -= sa * 90;
      this.kickCam(a + Math.PI, 3.5);
      this.shake(3);
      this.audio.sfx('blast');
      this.input.rumble(0.7, 0.4, 160);
    } else {
      // Éventail : neuf kunaï sur 80°, qui traversent chacun trois ennemis.
      for (let i = 0; i < 9; i++) {
        const off = (i / 8 - 0.5) * 1.4;
        this.bullets.push({
          x: ox, y: oy, vx: Math.cos(a + off) * R.speed, vy: Math.sin(a + off) * R.speed, r: 3, dmg: dmg * R.dmg * 1.2,
          life: R.life, age: 0, friendly: true, pierce: 2, kind: 'kunai', shot: EMBER, hit: new Set(), brk: true,
        });
      }
      this.vfx.burst(ox, oy, 12, '#c8d8ff', 'starB', 0.18);
      this.kickCam(a + Math.PI, 1.5);
      this.audio.sfx('throw');
      this.input.rumble(0.2, 0.3, 80);
    }
    if (!echoed) this.text(p.x, p.y - 22, R.alt.name, '#ffc070', 7);
  }

  /** Un coup de l'arme de tir portée dans la direction `aim` (jeu, cinématiques, écran titre) :
   * une balle des akimbo, une gerbe de plombs des tromblons, ou un kunaï lancé. */
  shoot(aim: number, recoil = 1): void {
    const p = this.player;
    const R = p.ranged;
    p.aim = aim;
    p.gunT = 0.34;
    p.gunKick = HeroRig.KICK;
    p.gunSide ^= 1;
    this.setView(Math.cos(aim), Math.sin(aim));
    const ca = Math.cos(aim);
    const sa = Math.sin(aim);
    const side = p.gunSide ? 1 : -1;
    // La balle part de la bouche du pistolet qui tire, et file vers le point visé.
    const { x: ox, y: oy } = this.hero.muzzle(p);
    const a = Math.atan2(p.y - 9 + sa * 90 - oy, p.x + ca * 90 - ox);
    const n = R.pellets;
    for (let k = 0; k < n; k++) {
      const off = n > 1 ? (k / (n - 1) - 0.5) * R.spread + this.rng.range(-0.06, 0.06) : this.rng.range(-R.spread / 2, R.spread / 2);
      const sp = R.speed * (n > 1 ? this.rng.range(0.85, 1.1) : 1);
      this.bullets.push({
        x: ox, y: oy, vx: Math.cos(a + off) * sp, vy: Math.sin(a + off) * sp, r: R.kind === 'pellet' ? 2.5 : 3, dmg: this.playerDamage() * R.dmg * (p.surgeT > 0 ? 1.3 : 1),
        life: R.life * (n > 1 ? this.rng.range(0.8, 1.15) : 1), age: 0, friendly: true,
        pierce: R.kind === 'shot' && this.lvl('timut') ? 0 : R.pierce, kind: R.kind, shot: EMBER, hit: new Set(),
      });
    }
    p.lx -= ca * R.recoil * recoil;
    p.ly -= sa * R.recoil * recoil;
    const play = this.state === 'play' && recoil >= 1;
    if (play) this.kickCam(aim + Math.PI, R.kind === 'pellet' ? 2.4 : 0.7);
    if (R.kind === 'kunai') {
      this.audio.sfx('throw');
      if (play) this.input.rumble(0, 0.1, 30);
      return;
    }
    // La douille saute sur le côté.
    this.parts.push({
      x: p.x - ca * 2, y: p.y - 10, vx: -sa * side * 46 - ca * 24 + this.rng.range(-12, 12), vy: -78 + this.rng.range(-14, 14),
      life: 0.8, max: 0.8, color: '#ffc857', size: R.kind === 'pellet' ? 2 : 1, grav: 420, glow: false, floor: p.y + this.rng.range(-1, 4), drag: 1,
    });
    const blast = R.kind === 'pellet';
    this.sparks(ox + ca * 3, oy + sa * 3, a, blast ? 0.7 : 0.4, blast ? 8 : 3, blast ? 240 : 200, '#ffe08a');
    if (blast) this.dust(ox + ca * 4, oy + 6, 4, ca * 60, sa * 40, '#d8d0c0');
    this.muzzle = { x: ox + ca * 3, y: oy + sa * 3, t: blast ? 0.08 : 0.05 };
    this.vfx.muzzle(ox + ca * 3, oy + sa * 3, a, '#ff9a3a', blast);
    this.audio.sfx(blast ? 'blast' : 'gun');
    if (play) this.input.rumble(blast ? 0.55 : 0, blast ? 0.35 : 0.12, blast ? 90 : 30);
  }

  private updatePowers(dt: number): void {
    const p = this.player;
    // Badiane : étoiles en orbite
    const stars = this.lvl('badiane');
    if (stars) {
      p.orbitA += 3.4 * dt;
      for (let k = 0; k < stars; k++) {
        const a = p.orbitA + (k / stars) * TAU;
        const sx = p.x + Math.cos(a) * 30;
        const sy = p.y - 8 + Math.sin(a) * 24;
        for (const e of this.enemies) {
          if (!this.open(e) || e.orbitCd > 0) continue;
          if (Math.hypot(e.x - sx, e.y - 5 - sy) < e.r + 5) {
            e.orbitCd = 0.4;
            this.damageEnemy(e, this.playerDamage() * 0.45, { a, kb: 60, color: '#ffe08a', canCrit: true });
          }
        }
      }
    }
    // Cardamome : graines chercheuses
    const seeds = this.lvl('cardamome');
    if (seeds) {
      p.seedT -= dt;
      if (p.seedT <= 0) {
        const t = this.nearest(p.x, p.y, 180);
        if (t) {
          const star = this.lvl('constellation');
          p.seedT = (2.4 - 0.4 * seeds) * (star ? 0.5 : 1);
          for (let k = 0; k < (star ? 2 : 1); k++) {
            const a = Math.atan2(t.y - p.y, t.x - p.x) + this.rng.range(-0.7, 0.7);
            this.bullets.push({
              x: p.x, y: p.y - 12, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 3, dmg: this.playerDamage() * 0.7,
              life: 2.2, age: 0, friendly: true, pierce: 0, kind: 'seed', shot: { color: '#a8f560' }, hit: new Set(),
            });
          }
          this.audio.sfx('shoot');
        }
      }
    }
    // Sanshō : la foudre tombe d'elle-même sur un ennemi proche
    const storm = this.lvl('sansho');
    if (storm) {
      p.boltT -= dt;
      if (p.boltT <= 0) {
        const t = this.nearest(p.x, p.y, 150);
        if (t) {
          p.boltT = 3.4 - 0.6 * storm;
          this.fx('thunder', t.x, t.y - 16, { fps: 16, glow: true });
          this.vfx.bolt(t.x + this.rng.range(-10, 10), t.y - 130, t.x, t.y - 6, '#ffe14a');
          this.vfx.explode(t.x, t.y - 4, 12, '#ffe14a', '#ffffff');
          this.audio.sfx('zap');
          this.areaDamage(t.x, t.y, 22, this.playerDamage() * 1.6, 60, '#ffe14a');
        }
      }
    }
    // Sillages ardents
    for (const z of this.zones) {
      z.t -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.3;
        for (const e of this.enemies) {
          if (!this.open(e) || e.def.fly) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) this.damageEnemy(e, z.dmg, { color: '#ffb060', quiet: true });
        }
      }
    }
    if (this.zones.length && this.zones[0].t <= 0) this.zones = this.zones.filter((z) => z.t > 0);
    // Détonations en attente (Muscade)
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t -= dt;
      if (b.t <= 0) {
        this.blasts.splice(i, 1);
        this.explodeFx(b.x, b.y, b.r, '#ffb060');
        this.areaDamage(b.x, b.y, b.r, b.dmg, 120, '#ffd0a0');
      }
    }
    // Cœurs : aimantés à courte portée
    const reach = 52 + 30 * this.lvl('shiso');
    for (const h of this.pickups) {
      h.t -= dt;
      const dx = p.x - h.x;
      const dy = p.y - 6 - h.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < reach) {
        h.vx += (dx / d) * 600 * dt;
        h.vy += (dy / d) * 600 * dt;
      }
      h.vx -= h.vx * Math.min(1, 5 * dt);
      h.vy -= h.vy * Math.min(1, 5 * dt);
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (d < 9) {
        h.t = 0;
        this.heal((12 + 4 * this.lvl('shiso')) * this.player.heartMult);
        this.sparks(p.x, p.y - 10, -Math.PI / 2, 1.3, 7, 110, '#ff8aa8');
        this.vfx.sparkle(p.x, p.y - 10, '#ff8aa8', 6);
        this.wave(p.x, p.y, 3, 17, 'rgba(125,255,154,0.85)', 0.32);
      }
    }
    if (this.pickups.some((h) => h.t <= 0)) this.pickups = this.pickups.filter((h) => h.t > 0);
  }

  private areaDamage(x: number, y: number, r: number, dmg: number, kb: number, color: string, brk = false): void {
    for (const e of this.enemies) {
      if (!this.open(e)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (Math.hypot(dx, dy) < r + e.r) this.damageEnemy(e, dmg, { a: Math.atan2(dy, dx), kb, color, brk });
    }
    for (const b of this.bullets) {
      if (!b.friendly && Math.hypot(b.x - x, b.y - y) < r) b.life = 0;
    }
  }

  // ── Dégâts ────────────────────────────────────────────────────────────────

  damageEnemy(e: Enemy, amount: number, o: HitOpts = {}): void {
    if (!this.open(e)) return;
    // Élites à variantes : bouclier de face, coups partagés par un lien (voir elites.ts).
    amount = eliteHit(this, e, amount, o);
    const p = this.player;
    let dmg = amount * (o.pierce ? 1 : e.armor);
    if (o.pierce && e.armor < 1) {
      this.text(e.x, e.y - e.z - 26, T('Armure percée', 'Armor pierced'), '#c8d8ff', 7);
      this.vfx.impact(e.x, e.y - 8 - e.z, o.a ?? 0, '#c8d8ff', false, true);
    }
    let crit = false;
    if (o.melee || o.canCrit) {
      crit = (o.melee && p.riposteT > 0) || this.rng.chance(p.crit + (p.adr >= 5 ? 0.1 : 0));
      if (crit) {
        dmg *= p.critMult;
        this.critHits++;
      }
    }
    const frost = this.lvl('givre');
    if (frost && e.chill > 0) dmg *= 1 + 0.1 * frost;
    e.hp -= dmg;
    if (o.a !== undefined) e.hitA = o.a;
    if (!o.quiet) e.flash = e.boss ? 0.05 : 0.1;
    // Un gardien au repos ou en marche accuse le coup avec sa propre animation (le jeu ne la
    // relance pas tant que la précédente n'est pas finie depuis un instant : pas de raideur).
    if (e.boss && !o.quiet && e.hurtT < -0.35 && this.assets.has('bosses', e.skin + '/Hit')) {
      e.hurtT = this.assets.strip('bosses', e.skin + '/Hit').frames.length / HIT_FPS;
    }
    if (o.kb && o.a !== undefined && e.def.kb > 0 && e.armor >= 1) {
      e.kx += Math.cos(o.a) * o.kb * e.def.kb;
      e.ky += Math.sin(o.a) * o.kb * e.def.kb;
    }
    // Un ennemi ordinaire touché au sol vacille : il s'écrase sous le coup et perd un instant
    // l'initiative (son attaque en préparation est retardée d'autant). Il reprend pied ensuite
    // un court moment avant de pouvoir être de nouveau ébranlé : pas d'enfermement sans fin.
    if (o.stun && !e.boss && e.z < 1 && e.stun < -0.25) {
      e.stun = o.stun * (e.elite ? 0.5 : 1) * Math.min(1, e.def.kb + 0.4);
      e.squash = Math.max(e.squash, o.stun > 0.15 ? 0.34 : 0.22);
    }
    const top = e.y - e.z - (e.boss ? 40 : 16 * e.scale) - 4;
    const armored = e.armor < 1;
    if (this.settings.numbers || crit) this.text(e.x + this.rng.range(-5, 5), top, String(Math.max(1, Math.round(dmg))), armored ? '#a0a8c0' : crit ? '#ffd23f' : (o.color ?? '#ffffff'), crit ? 11 : o.quiet || armored ? 6 : 8);
    if (!o.quiet) {
      const tint = armored ? '#a0a8c0' : crit ? '#ffd23f' : '#ffffff';
      // Les étincelles partent dans le sens du coup ; sans direction, elles éclatent en rond.
      if (o.a !== undefined) this.sparks(e.x, e.y - 6 - e.z, o.a, 0.85, crit ? 9 : 5, crit ? 210 : 160, tint);
      else this.burst(e.x, e.y - 6 - e.z, tint, crit ? 7 : 3, 70);
      if (crit) this.wave(e.x, e.y, 3, e.r * 2.4, '#ffd23f', 0.22);
      this.vfx.impact(e.x, e.y - 6 - e.z, o.a ?? this.rng.angle(), crit ? '#ffd23f' : o.color && o.color.startsWith('#') ? o.color : '#ffd0a0', crit, armored);
      this.sfxAt(armored ? 'parry' : crit ? 'crit' : 'hit', e.x);
      if (o.melee) this.fx(crit ? 'spark' : 'cut', e.x, e.y - 7 - e.z, { fps: 22, glow: true, scale: crit ? 1 : 0.8 });
    }
    // Accord Fil Parfait : un critique recharge un peu la ruée et le tir secondaire.
    if (crit && this.lvl('filparfait')) {
      if (p.dashCharges < p.dashMax) p.dashCd = Math.max(0.05, p.dashCd - 0.2);
      p.altCd = Math.max(0, p.altCd - 0.4);
    }
    if (o.melee) {
      // Accord Choc Thermique : brûlé et gelé à la fois, l'ennemi éclate.
      if (this.lvl('thermique') && e.burn > 0 && e.chill > 0 && !e.dead) {
        e.chill = 0;
        const ex = e.x;
        const ey = e.y;
        this.after(0.05, () => {
          this.explodeFx(ex, ey - 6, 14, '#9adfff');
          this.areaDamage(ex, ey, 28, amount * 0.8, 120, '#c8f0ff');
        });
      }
      const fire = this.lvl('fantome');
      if (fire) {
        e.burn = 3;
        e.burnDps = Math.max(e.burnDps, this.playerDamage() * 0.25 * fire);
      }
      if (frost) e.chill = 2;
      const arcs = this.lvl('sichuan');
      if (arcs) this.chain(e, 1 + arcs, amount * 0.5);
      const reap = this.lvl('faucheuse');
      if (reap && !e.boss && e.hp > 0 && e.hp < e.maxHp * 0.12 * reap) {
        e.hp = 0;
        this.text(e.x, top - 8, '死', '#ff3b5c', 13);
        this.ring(e.x, e.y - 6, 3, 22, '#ff3b5c', 0.25);
      }
    }
    // Les gardiens ont trois phases (à deux tiers et à un tiers de leur vie) : à chaque palier,
    // l'écran se dégage, une onde le repousse, et ses motifs se densifient.
    const phase = e.boss && e.hp > 0 ? guardianPhase(e) : 0;
    if (phase > this.bossPhase) {
      this.bossPhase = phase;
      this.audio.setBossPhase(phase as 2 | 3);
      this.bossFury = true;
      for (const b of this.bullets) if (!b.friendly) b.life = 0;
      this.shocks = [];
      this.beams = [];
      this.ring(e.x, e.y - 12, 10, 120, '#ff3b5c', 0.6);
      this.wave(e.x, e.y, 10, 130, 'rgba(255,59,92,0.8)', 0.5);
      this.vfx.bossPhase(e.x, e.y, '#ff3b5c');
      this.shake(8);
      this.stop(0.14);
      this.audio.sfx('boss');
      this.input.rumble(0.8, 0.6, 300);
      this.text(e.x, top - 12, phase === 3 ? T('Phase III · Fureur', 'Phase III · Fury') : 'Phase II', '#ff5a6a', 12);
    }
    if (e.hp <= 0) this.killEnemy(e);
  }

  private chain(from: Enemy, jumps: number, dmg: number): void {
    const seen = new Set<number>([from.id]);
    const pts = [from.x, from.y - 6];
    let cur = from;
    for (let j = 0; j < jumps; j++) {
      const n = this.nearest(cur.x, cur.y, 72, seen);
      if (!n) break;
      seen.add(n.id);
      pts.push(n.x, n.y - 6);
      this.damageEnemy(n, dmg, { color: '#ffe14a', quiet: true });
      cur = n;
    }
    if (pts.length > 2) {
      this.bolts.push({ pts, t: 0.16 });
      for (let i = 2; i < pts.length; i += 2) this.vfx.bolt(pts[i - 2], pts[i - 1], pts[i], pts[i + 1], '#ffe14a');
      this.audio.sfx('zap');
    }
  }

  /** Couleurs dominantes d'un ennemi, pour ses éclats quand il tombe. */
  private palette(e: Enemy): string[] {
    const key = e.skin + ':' + e.hue;
    let cols = this.palettes.get(key);
    if (!cols) {
      const spr = e.boss ? this.assets.strip('bosses', e.skin + '/Idle', e.hue).frames[0] : this.assets.walker(e.skin, e.hue).walk[0][0];
      const data = ctxOf(spr.img).getImageData(0, 0, spr.w, spr.h).data;
      const count = new Map<number, number>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0 || Math.max(data[i], data[i + 1], data[i + 2]) < 70) continue;
        const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        count.set(k, (count.get(k) ?? 0) + 1);
      }
      cols = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => rgbToHex(k >> 16, (k >> 8) & 255, k & 255));
      if (!cols.length) cols = ['#ffffff'];
      this.palettes.set(key, cols);
    }
    return cols;
  }

  killEnemy(e: Enemy, silent = false): void {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    if (e.affix) eliteDeath(this, e, silent);
    if (!silent && !this.dojo) {
      note('foes', e.def.id);
      if (e.boss) this.guardiansBeaten++;
      if (this.player.killHeal && this.state === 'play') this.heal(this.player.killHeal, true);
    }
    if (!silent) {
      this.charge(e.elite || e.boss ? ULT.elite : ULT.kill);
      this.adrenaline();
    }
    const cols = this.palette(e);
    // Il vole en éclats, qui retombent et rebondissent ; un souffle court le long du sol.
    // Abattu d'un coup orienté, ses éclats partent dans le sens du coup.
    const dir = !e.boss && !Number.isNaN(e.hitA);
    this.debris(e.x, e.y - 7 - e.z, e.y + 1, cols, e.boss ? 70 : e.elite ? 22 : 12, e.boss ? 200 : 110, dir ? e.hitA : 0, dir ? 85 : 0);
    this.sparks(e.x, e.y - 7 - e.z, dir ? e.hitA : 0, dir ? 0.8 : Math.PI, e.boss ? 18 : 6, e.boss ? 240 : 170, '#ffffff');
    this.wave(e.x, e.y, e.r * 0.6, e.r * (e.boss ? 5 : 2.8), 'rgba(255,255,255,0.75)', e.boss ? 0.5 : 0.24);
    this.dust(e.x, e.y, e.boss ? 14 : 4);
    this.fx('smoke', e.x, e.y - 7 * e.scale - e.z, { fps: 14, scale: e.boss ? 2.4 : e.scale });
    if (!e.boss) this.vfx.kill(e.x, e.y - 7 * e.scale - e.z, e.def.light ?? cols[Math.min(1, cols.length - 1)] ?? '#ffffff', e.elite);
    if (!silent) {
      this.sfxAt('kill', e.x);
      this.stop(0.03);
    }
    const drain = this.lvl('sumac');
    if (drain) this.heal(drain, true);
    const boom = this.lvl('muscade');
    if (boom) this.blasts.push({ x: e.x, y: e.y - 4, r: 28 + boom * 4, dmg: this.playerDamage() * 0.5 * boom, t: 0.09 });
    const vol = this.director.level('volatile');
    if (vol && !silent && !e.boss) {
      const k = 2 + vol;
      const off = this.rng.angle();
      for (let i = 0; i < k; i++) this.enemyBullet(e.x, e.y - 5, off + (i / k) * TAU, 58, e.dmg * 0.5, { color: '#ff8a3a' }, 2.2, { fam: 'orb', src: e.def.name });
    }
    if (e.boss) {
      this.freed = e.def.id;
      this.freedPending = true;
      // Le gardien tombe : image d'impact, et la couleur revient d'un coup.
      this.impact(1);
      this.grayTo(0, 5);
      // La caméra se resserre sur sa chute, le temps du ralenti.
      this.shot = { x: e.x, y: e.y - 6, zoom: 1.28 };
      this.timers.push({ t: 0.36, f: () => (this.shot = null) });
      this.slowmo = 1.1;
      this.shake(14);
      this.input.rumble(1, 1, 700);
      this.stop(0.12);
      this.audio.sfx('boom');
      this.ring(e.x, e.y - 8, 6, 90, '#ffc857', 0.7);
      this.vfx.bossDeath(e.x, e.y, '#ffc857');
      for (let i = 0; i < 4; i++) this.fx('smoke', e.x + this.rng.range(-20, 20), e.y - 12 + this.rng.range(-16, 10), { fps: 10 + i * 2, scale: 1.4 });
      // Il ne tombe pas d'un coup : une salve d'éclats le secoue encore, de plus en plus large.
      const bx = e.x;
      const by = e.y;
      for (let i = 1; i <= 5; i++) {
        this.timers.push({
          t: i * 0.14,
          f: () => {
            const ox = bx + this.rng.range(-22, 22);
            const oy = by - 10 + this.rng.range(-18, 12);
            this.sparks(ox, oy, 0, Math.PI, 10, 200, i % 2 ? '#ffc857' : '#ffffff');
            this.debris(ox, oy, by + 2, cols, 8, 150);
            this.wave(bx, by, 6, 40 + i * 18, 'rgba(255,200,87,0.8)', 0.4);
            this.fx('smoke', ox, oy, { fps: 14, scale: 1.2 });
            this.vfx.explode(ox, oy, 16 + i * 3, i % 2 ? '#ffc857' : '#ff7a4a');
            this.shake(4);
          },
        });
      }
      for (let i = 0; i < 3; i++) this.dropHeart(e.x, e.y);
      for (const o of this.enemies) if (o !== e && !o.dead) this.killEnemy(o, true);
      this.director.queue = [];
      this.hazards = [];
      this.lobs = [];
      this.beams = [];
      this.audio.music(this.world.biome.music);
      this.finale.bossDown(this, e);
    } else if (e.elite || this.rng.chance(0.045)) {
      this.dropHeart(e.x, e.y);
    }
  }

  private dropHeart(x: number, y: number): void {
    const a = this.rng.angle();
    this.pickups.push({ x, y: y - 6, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, t: 18 });
  }

  /** `dodge` : l'attaque peut être esquivée de justesse (pas une flaque qui brûle encore). */
  /** `by` : qui et quoi (sinon l'ennemi dont l'IA s'exécute, d'un coup direct). */
  hurtPlayer(amount: number, fx: number, fy: number, dodge = true, by?: [string | undefined, HitKind]): void {
    const p = this.player;
    if (p.dead || this.state !== 'play') return;
    if (p.dodgeT > 0) {
      if (dodge) this.dodged(fx, fy);
      return;
    }
    if (p.inv > 0) return;
    if (p.shieldUp) {
      p.shieldUp = false;
      p.shieldT = 16 - 3 * this.lvl('vanille');
      p.inv = 0.5;
      this.ring(p.x, p.y - 8, 10, 30, '#c06bff', 0.3);
      this.fx('shield_blue', p.x, p.y - 12, { fps: 14, glow: true });
      this.text(p.x, p.y - 30, T('Voile', 'Veil'), '#dca8ff', 8);
      this.audio.sfx('shield');
      return;
    }
    const dmg = Math.max(1, Math.round(amount * (1 - p.armor) * this.heat.hurt));
    p.hp -= dmg;
    this.lastHit = { name: by?.[0] ?? this.shooter?.def.name ?? '', kind: by?.[1] ?? 'strike', dmg };
    if (p.adr > 0) {
      this.text(p.x, p.y - 40, T('Adrénaline perdue', 'Adrenaline lost'), '#a0a8c0', 7);
      p.adr = 0;
    }
    p.adrKills = 0;
    // Le portrait du HUD grimace.
    this.ui.ouch();
    p.inv = 0.8;
    p.hurtT = 0.8;
    p.swing = null;
    const a = Math.atan2(p.y - fy, p.x - fx);
    p.lx += Math.cos(a) * 170;
    p.ly += Math.sin(a) * 170;
    this.text(p.x, p.y - 30, `-${dmg}`, '#ff5a6a', 10);
    this.burst(p.x, p.y - 8, '#e8334a', 10, 90);
    this.sparks(p.x, p.y - 8, a, 0.7, 8, 190, '#ff8a9a');
    this.wave(p.x, p.y, 4, 22, 'rgba(255,90,110,0.8)', 0.3);
    this.shake(8);
    this.kickCam(a, 4);
    this.stop(0.09);
    this.charge(ULT.hurt);
    this.input.rumble(0.8, 0.5, 220);
    this.ui.flash('hurt');
    this.vfx.hurt(p.x, p.y);
    p.charge = 0;
    this.audio.sfx('hurt');
    const nails = this.lvl('girofle');
    if (nails) {
      for (let i = 0; i < 8; i++) {
        const na = (i / 8) * TAU;
        this.bullets.push({
          x: p.x, y: p.y - 8, vx: Math.cos(na) * 210, vy: Math.sin(na) * 210, r: 3, dmg: this.playerDamage() * 0.6 * nails,
          life: 0.5, age: 0, friendly: true, pierce: 2, kind: 'nail', shot: { color: '#d8d8ec' }, hit: new Set(),
        });
      }
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.gameOver();
    }
  }

  heal(n: number, quiet = false): void {
    const p = this.player;
    n *= p.healMult;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + n);
    const got = Math.round(p.hp - before);
    if (got <= 0) return;
    if (!quiet || got >= 3) this.text(p.x + this.rng.range(-6, 6), p.y - 28, `+${got}`, '#7dff9a', quiet ? 6 : 9);
    if (!quiet) this.ui.smile();
    if (!quiet) {
      this.audio.sfx('heal');
      this.ui.flash('heal');
      this.vfx.heal(p.x, p.y);
    }
  }

  // ── Ennemis, projectiles et menaces ───────────────────────────────────────

  /** `elite` impose ou interdit l'élite (nichée d'une Couveuse) ; sinon, elle est tirée au sort. */
  spawnEnemy(id: string, x: number, y: number, delay = 0, elite?: boolean): Enemy {
    const def: EnemyDef = ENEMIES[id] ?? BOSSES[id];
    const e = this.makeEnemy(id, x, y, elite ?? (!def.boss && this.rng.chance(0.08 * this.director.level('elite') + this.eliteBonus + this.heat.elite)));
    e.spawnT = 0.75 + delay;
    this.enemies.push(e);
    this.portals.push({ x, y, t: 0, dur: e.spawnT, r: e.r + (def.boss ? 10 : 4), boss: !!def.boss });
    if (def.boss) {
      this.boss = e;
      this.bossFury = false;
      this.bossPhase = 1;
      this.audio.music('gardien');
      this.audio.setBossPhase(1);
      if (id === 'daitengu') {
        e.state = 'intro';
        e.t = 1.1;
      }
    }
    return e;
  }

  private makeEnemy(id: string, x: number, y: number, elite: boolean): Enemy {
    const def: EnemyDef = ENEMIES[id] ?? BOSSES[id];
    const d = this.director;
    // Moins d'ennemis à la fois, chacun un peu plus solide.
    const hp = def.hp * d.hpMul() * (elite ? 2.6 : 1) * (def.boss ? this.heat.bossHp : 1.15 * this.enemyHpMult);
    // Variante de sprite : une par cycle de biomes ; les élites portent la suivante.
    const v = d.tier() + (elite ? 1 : 0);
    const e: Enemy = {
      id: this.nextId++, def, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: def.r * (elite ? 1.2 : 1), hp, maxHp: hp,
      dmg: def.dmg * d.dmgMul() * (elite ? 1.2 : 1), speed: def.speed * d.speedMul() * (def.boss ? 1 : this.heat.speed), state: 'idle', t: this.rng.range(0.2, 0.6),
      cd: this.rng.range(1, 2.4), n: 0, m: 0, ax: 1, ay: 0, tx: x, ty: y, face: x < this.player.x ? 1 : -1, dir: 0, anim: this.rng.range(0, 3), pose: 0,
      z: 0, flash: 0, hurtT: -1, stun: -1, hitA: NaN, spin: 0, pt: 0, squash: 0, alpha: 1, spawnT: 0, burn: 0, burnDps: 0, burnTick: 0, chill: 0, elite, affix: null, boss: !!def.boss,
      scale: (def.scale ?? 1) * (elite ? 1.25 : 1), tier: d.tier(), dead: false, contact: !!def.contact, hidden: false, armor: 1, orbitCd: 0, atk: 0,
      tele: null, blink: false, skin: def.sprites[v % def.sprites.length], hue: Math.floor(v / def.sprites.length) * 70, strip: 'Idle', ft: 0, fps: 8, loop: true,
    };
    // Chaque élite porte une variante (deux à partir du troisième acte) : voir elites.ts.
    if (elite && !def.boss) e.affix = rollAffix(this, e);
    return e;
  }

  enemyBullet(x: number, y: number, a: number, speed: number, dmg: number, shot: Shot, life = 4, o: Partial<Bullet> = {}): void {
    tapeShot(x, y, a, speed, dmg, shot, life, { src: this.shooter?.def.name, ...o }); // salve d'une élite à écho, rejouée ensuite (avec son nom)
    speed *= this.enemyShotSpeed;
    if (this.bullets.length > 420) return;
    // Une balle qui naît collée à Cayenne (au corps à corps) ne blesse qu'après un battement :
    // le temps de la voir partir.
    const arm = Math.hypot(x - this.player.x, y - this.player.y + 7) < 40 ? 0.22 : 0;
    this.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 3, dmg, life, age: 0, friendly: false, pierce: 0, kind: 'orb', shot, hit: null, arm, src: this.shooter?.def.name, ...o });
  }

  /** Menace autour de Cayenne (0 à 1) : projectiles ennemis tout proches, annonces d'attaque
   * à portée. Sert à effacer les lueurs quand il faut lire l'action. */
  private threatNear(): number {
    const p = this.player;
    let n = 0;
    for (const b of this.bullets) {
      if (b.friendly || b.life <= 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y + 7);
      if (d < 70) n += d < 35 ? 1 : 0.5;
    }
    for (const e of this.enemies) if (!e.dead && e.tele && Math.hypot(e.x - p.x, e.y - p.y) < 60) n += 1;
    for (const h of this.hazards) if (h.t < h.warn && Math.hypot(h.x - p.x, h.y - p.y) < h.r + 30) n += 1;
    return Math.min(1, n / 4);
  }

  /** Ennemis qui attaquent en ce moment (tours pris), recompté à chaque image. */
  attackers = 0;

  /** Combien d'ennemis peuvent attaquer à la fois : peu, pour qu'on lise chaque annonce et qu'on
   * apprenne les motifs ; un seul à côté d'un gardien. */
  maxAttackers(): number {
    if (this.boss && !this.boss.dead) return 1;
    const w = this.director.wave;
    // Le piquant (Naga Viper) peut en ajouter, hors combat de gardien.
    return (w < 4 ? 2 : w < 11 ? 3 : 4) + this.heat.attackers;
  }

  /** Dans le champ de la caméra, avec une marge. */
  onScreen(x: number, y: number, m = 0): boolean {
    const z = Math.max(0.5, this.zoom);
    return Math.abs(x - this.cam.x) < this.r.vw / (2 * z) - m && Math.abs(y - this.cam.y) < this.r.vh / (2 * z) - m;
  }

  /** Un ennemi demande son tour d'attaque pour `hold` secondes (annonce, coup, et le temps que
   * la salve parte). Refusé s'il est hors de l'écran ou si trop d'autres attaquent déjà : il
   * patiente alors un instant. Les gardiens n'attendent jamais. */
  mayAttack(e: Enemy, hold: number): boolean {
    if (e.boss || e.atk > 0) {
      e.atk = Math.max(e.atk, hold);
      return true;
    }
    if (!this.onScreen(e.x, e.y - 6, 8) || this.attackers >= this.maxAttackers()) {
      e.cd = Math.max(e.cd, this.rng.range(0.25, 0.6));
      return false;
    }
    this.attackers++;
    e.atk = hold;
    return true;
  }

  /** Densité des motifs ennemis : réglage du joueur, et un peu plus à chaque vague. */
  get density(): number {
    return this.settings.density * (1 + Math.min(0.5, Math.max(0, this.director.wave - 1) * 0.02));
  }

  /** Onde de choc au sol (voir patterns.ts). */
  shockwave(x: number, y: number, speed: number, max: number, dmg: number, o: { gap?: number; gapA?: number; w?: number; src?: string } = {}): void {
    tapeShock(x, y, speed, max, dmg, o);
    this.shocks.push({ x, y, r: 4, speed, max, w: o.w ?? 7, dmg, hit: false, gap: o.gap ?? 0, gapA: o.gapA ?? 0, src: o.src ?? this.shooter?.def.name });
    this.sfxAt('shock', x);
    this.input.rumble(0.25, 0.1, 90);
  }

  /** Zone d'impact annoncée au sol ; `linger` la laisse brûler ensuite. */
  hazard(x: number, y: number, r: number, warn: number, dmg: number, color: string, o: { linger?: number; fx?: string; burst?: number; shock?: number } = {}): void {
    this.hazards.push({ x, y, r, t: 0, warn, dmg, color, linger: o.linger ?? 0, fx: o.fx, tick: 0, burst: o.burst, shock: o.shock, src: this.shooter?.def.name });
    attackCue(this, 'hazard', x, y);
  }

  /** Exécute `f` dans `t` secondes de jeu (motifs en plusieurs temps). */
  after(t: number, f: () => void): void {
    this.timers.push({ t, f: tapeAfter(this, f), shooter: this.shooter }); // tir différé d'une élite à écho : rejoué aussi
  }

  /** Projectile en cloche vers un point : l'impact est une zone annoncée. */
  lob(x0: number, y0: number, tx: number, ty: number, dur: number, r: number, dmg: number, shot: Shot, o: { burst?: number; shock?: number } = {}): void {
    this.lobs.push({ x0, y0, tx, ty, t: 0, dur, shot });
    this.hazard(tx, ty, r, dur, dmg, '#ff5a7a', o);
  }

  /** Rayon : `spin` le fait balayer (rad/s), `warn` l'annonce d'un trait fin avant qu'il ne brûle. */
  beam(x: number, y: number, a: number, len: number, dur: number, dmg: number, w: number, o: { spin?: number; warn?: number } = {}): void {
    this.beams.push({ x, y, a, len, t: 0, dur, w, dmg, hit: false, spin: o.spin ?? 0, warn: o.warn ?? 0, src: this.shooter?.def.name });
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const frost = this.lvl('givre');
    const regen = this.director.level('regen');
    let atk = 0;
    for (const e of this.enemies) {
      if (e.dead || e.boss) continue;
      e.atk -= dt;
      if (e.atk > 0) atk++;
    }
    this.attackers = atk;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        if (e.spawnT <= 0) {
          const col = e.boss ? '#ff3b5c' : '#c06bff';
          this.fx('circle_white', e.x, e.y - 6, { fps: 16, scale: e.boss ? 2 : 1, tint: col, glow: true });
          this.vfx.burst(e.x, e.y - 6, e.boss ? 34 : 14, col.startsWith('#') ? col : '#c06bff', 'starC', 0.3);
          // Il jaillit du portail : gerbe vers le haut, souffle au sol.
          this.sparks(e.x, e.y - 4, -Math.PI / 2, 1.1, e.boss ? 16 : 5, e.boss ? 220 : 130, col);
          this.wave(e.x, e.y, e.r * 0.5, e.r * (e.boss ? 4 : 2.4), col, e.boss ? 0.5 : 0.28);
          if (e === this.boss) this.bossIntro(e);
        }
        continue;
      }
      e.anim += dt;
      e.ft += dt;
      e.flash -= dt;
      e.hurtT -= dt;
      e.pose -= dt;
      e.orbitCd -= dt;
      e.squash -= e.squash * Math.min(1, 9 * dt);
      e.stun -= dt;
      if (e.stun > 0) {
        // Il vacille : son élan propre retombe, seul le recul le porte encore ; son annonce
        // d'attaque reste affichée, figée, le temps qu'il reprenne pied.
        const k = Math.min(1, 14 * dt);
        e.vx -= e.vx * k;
        e.vy -= e.vy * k;
      } else {
        const was = e.tele;
        e.tele = null;
        e.blink = false;
        this.shooter = e;
        // Une élite à variantes passe par elites.ts (écho des salves, vitesse), qui appelle l'IA.
        if (e.affix) eliteThink(this, e, dt);
        else e.def.ai(e, this, dt);
        this.shooter = null;
        if (e.dead) continue;
        teleCue(this, e, was);
      }
      if (e.affix) eliteTick(this, e, dt);

      if (e.burn > 0) {
        e.burn -= dt;
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.5;
          this.damageEnemy(e, e.burnDps * 0.5, { color: '#ff9a4a', quiet: true });
          if (e.dead) continue;
        }
        if (this.rng.chance(dt * 14)) this.spark(e.x + this.rng.range(-e.r, e.r), e.y - 6 - this.rng.range(0, 10), '#ff9a4a', -40);
      }
      if (e.chill > 0) {
        e.chill -= dt;
        if (this.rng.chance(dt * 8)) this.spark(e.x + this.rng.range(-e.r, e.r), e.y - 4 - this.rng.range(0, 10), '#9adfff', 20);
      }
      if (regen && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * regen * dt);

      const slow = e.chill > 0 ? 1 - (0.2 + 0.1 * frost) : 1;
      e.x += (e.vx * slow + e.kx) * dt;
      e.y += (e.vy * slow + e.ky) * dt;
      const kd = Math.min(1, 9 * dt);
      e.kx -= e.kx * kd;
      e.ky -= e.ky * kd;
      if (!e.def.fly && e.z < 4) this.world.resolve(e, e.r * 0.7);
      const tele = e.tele as Telegraph | null; // renseigné par l'IA juste au-dessus
      if (tele && (tele.kind === 'cone' || tele.kind === 'line')) look(e, e.ax, e.ay);
      else if (Math.abs(e.vx) + Math.abs(e.vy) > 8) look(e, e.vx, e.vy);
      else if (tele) look(e, p.x - e.x, p.y - e.y);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d2 = dx * dx + dy * dy;
      // Un ennemi qui vacille ne blesse pas au contact, et la ruée passe au travers.
      if (e.contact && !e.hidden && e.z < 5 && e.stun <= 0 && p.dodgeT <= 0 && d2 < (e.r * 0.75 + 3) ** 2) {
        const before = p.hp;
        this.hurtPlayer(e.dmg, e.x, e.y, true, [e.def.name, 'contact']);
        // Les vampires se repaissent de leurs morsures.
        if (e.def.id === 'vampire' && p.hp < before) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.15);
      }
      // Laisse : un ennemi semé revient par un portail.
      if (d2 > 460 * 460 && !e.boss) {
        const a = this.rng.angle();
        e.x = p.x + Math.cos(a) * 130;
        e.y = p.y + Math.sin(a) * 100;
        e.spawnT = 0.6;
        this.portals.push({ x: e.x, y: e.y, t: 0, dur: 0.6, r: e.r + 4, boss: false });
      }
    }
    // Séparation douce
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.spawnT > 0 || a.hidden) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.spawnT > 0 || b.hidden || !!a.def.fly !== !!b.def.fly) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.r + b.r) * 0.9;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const wa = a.boss ? 0 : b.boss ? 1 : 0.5;
        a.x -= (dx / d) * push * wa * 2;
        a.y -= (dy / d) * push * wa * 2;
        b.x += (dx / d) * push * (1 - wa) * 2;
        b.y += (dy / d) * push * (1 - wa) * 2;
      }
    }
  }

  private updateBullets(fdt: number, edt = fdt): void {
    const p = this.player;
    for (const b of this.bullets) {
      if (b.life <= 0) continue;
      const dt = b.friendly ? fdt : edt;
      b.age += dt;
      b.life -= dt;
      if (b.fam) {
        // Mine : immobile, elle clignote, puis fonce sur Cayenne.
        if (b.hold !== undefined && b.hold > 0) {
          b.hold -= dt;
          b.vx = b.vy = 0;
          if (b.hold <= 0) {
            if (b.fam === 'mine') attackCue(this, 'mine', b.x, b.y);
            const a = Math.atan2(p.y - 7 - b.y, p.x - b.x);
            b.vx = Math.cos(a) * (b.launch ?? 120);
            b.vy = Math.sin(a) * (b.launch ?? 120);
          }
        } else if (b.curve || b.acc || b.home) {
          let a = Math.atan2(b.vy, b.vx);
          let sp = Math.hypot(b.vx, b.vy);
          if (b.curve) a += b.curve * dt;
          if (b.home) a += Math.max(-b.home * dt, Math.min(b.home * dt, angDiff(a, Math.atan2(p.y - 7 - b.y, p.x - b.x))));
          if (b.acc) sp = Math.max(b.min ?? 12, Math.min(b.max ?? 260, sp + b.acc * dt));
          b.vx = Math.cos(a) * sp;
          b.vy = Math.sin(a) * sp;
        }
        // Grosse orbe : elle éclate en anneau d'orbes.
        if (b.split !== undefined && b.split > 0) {
          b.split -= dt;
          if (b.split <= 0) {
            const n = b.splitN ?? 8;
            const off = this.rng.angle();
            for (let i = 0; i < n; i++) this.enemyBullet(b.x, b.y, off + (i / n) * TAU, 62, b.dmg * 0.6, { color: '#ff8a3a' }, 3, { fam: 'orb', src: b.src });
            this.ring(b.x, b.y, 3, 16, '#c06bff', 0.2);
            b.life = 0;
            continue;
          }
        }
      }
      if (b.kind === 'seed') {
        const t = this.nearest(b.x, b.y, 170);
        if (t) {
          const want = Math.atan2(t.y - 5 - b.y, t.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          const na = cur + Math.max(-7 * dt, Math.min(7 * dt, angDiff(cur, want)));
          const sp = Math.min(230, Math.hypot(b.vx, b.vy) + 160 * dt);
          b.vx = Math.cos(na) * sp;
          b.vy = Math.sin(na) * sp;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.friendly) {
        for (const e of this.enemies) {
          if (!this.open(e) || b.hit!.has(e.id)) continue;
          if (Math.hypot(e.x - b.x, e.y - 5 - e.z - b.y) < b.r + e.r) {
            b.hit!.add(e.id);
            const shot = b.kind === 'shot' || b.kind === 'pellet' || b.kind === 'kunai';
            const R = p.ranged;
            this.damageEnemy(e, b.dmg, {
              a: Math.atan2(b.vy, b.vx), kb: shot ? R.kb : 70, canCrit: true, stun: b.kind === 'pellet' ? 0.1 : 0,
              color: shot ? '#ffe6a0' : b.kind === 'ember' ? '#ffc070' : '#ffffff', quiet: b.kind === 'shot' || b.kind === 'pellet',
            });
            // La balle fait gicler quelques étincelles vers l'arrière.
            if (shot) {
              this.sparks(b.x, b.y, Math.atan2(b.vy, b.vx) + Math.PI, 1, 3, 120, b.kind === 'kunai' ? '#e4e2ea' : '#ffe6a0');
              this.gunHit(b, e);
              this.charge(R.charge);
            }
            if (--b.pierce < 0) {
              b.life = 0;
              break;
            }
          }
        }
      } else if (b.age < (b.arm ?? 0)) {
        // Encore un fantôme : ni blessure ni esquive.
      } else if (p.dashing || p.dodgeT > 0) {
        // Frôlée pendant la ruée : la balle poursuit sa route, Cayenne l'a esquivée.
        if (!p.dodged && Math.hypot(p.x - b.x, p.y - 7 - b.y) < b.r + 7) this.dodged(b.x, b.y);
      } else if (p.inv <= 0 && Math.hypot(p.x - b.x, p.y - 7 - b.y) < b.r + 3.5) {
        this.hurtPlayer(b.dmg, b.x, b.y, true, [b.src, b.fam ?? 'orb']);
        b.life = 0;
      }
      if (b.life > 0 && b.age > 0.12 && this.world.blocked(b.x, b.y + 6, 1)) {
        b.life = 0;
        this.burst(b.x, b.y, b.shot.color, 3, 40);
      }
      if (b.kind === 'ember' && this.rng.chance(dt * 40)) this.spark(b.x, b.y, '#ff9a4a', 0);
    }
    if (this.bullets.some((b) => b.life <= 0)) this.bullets = this.bullets.filter((b) => b.life > 0);
  }

  /** Effets des épices sur une balle qui touche : flammes (Piment Oiseau), ricochet (Baie de Timut). */
  private gunHit(b: Bullet, e: Enemy): void {
    this.burst(b.x, b.y, '#ffc857', 2, 50);
    this.vfx.burst(b.x, b.y, 8, '#ffb347', 'flash', 0.1);
    this.vfx.sparks(b.x, b.y, Math.atan2(b.vy, b.vx), 0.7, 3, 160, '#ffb347', '#fff6c8', 0.8);
    const fire = this.lvl('oiseau');
    if (fire && !e.dead) {
      e.burn = Math.max(e.burn, 2);
      e.burnDps = Math.max(e.burnDps, this.playerDamage() * 0.18 * fire);
    }
    const bounce = this.lvl('timut');
    if (bounce && b.hit!.size <= bounce) {
      const next = this.nearest(e.x, e.y, 120, b.hit!);
      if (next) {
        const a = Math.atan2(next.y - 5 - b.y, next.x - b.x);
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
        b.life = Math.max(b.life, 0.35);
        b.pierce++; // la balle repart au lieu de s'arrêter
      }
    }
  }

  /** Zones d'impact, projectiles en cloche et rayons. */
  private updateThreats(dt: number): void {
    const p = this.player;
    for (const h of this.hazards) {
      const was = h.t;
      h.t += dt;
      const inside = Math.hypot(p.x - h.x, p.y - h.y) < h.r + 3;
      if (was < h.warn && h.t >= h.warn) {
        if (inside) this.hurtPlayer(h.dmg, h.x, h.y, true, [h.src, 'zone']);
        this.vfx.explode(h.x, h.y - 2, Math.max(12, h.r * 0.75), h.color.startsWith('#') ? h.color : '#ff7a4a');
        if (h.fx) this.fx(h.fx, h.x, h.y - 10, { fps: 16, glow: true });
        else {
          this.ring(h.x, h.y, 4, h.r, h.color, 0.25);
          this.burst(h.x, h.y - 2, h.color, 8, 80);
        }
        this.shake(2.5);
        this.sfxAt('boom', h.x);
        // Certaines bombes éclatent en orbes, d'autres soulèvent une onde de choc.
        if (h.burst) {
          const n = Math.max(3, Math.round(h.burst * this.density));
          const off = this.rng.angle();
          for (let i = 0; i < n; i++) this.enemyBullet(h.x, h.y - 3, off + (i / n) * TAU, 52, h.dmg * 0.5, { color: '#ff8a3a' }, 2.6, { fam: 'orb', r: 3, src: h.src });
        }
        if (h.shock) this.shockwave(h.x, h.y, 105, h.shock, h.dmg * 0.6, { src: h.src });
      } else if (h.t > h.warn && h.linger > 0) {
        h.tick -= dt;
        if (inside && h.tick <= 0) {
          h.tick = 0.45;
          this.hurtPlayer(h.dmg * 0.5, h.x, h.y, false, [h.src, 'zone']);
        }
      }
    }
    this.hazards = this.hazards.filter((h) => h.t < h.warn + h.linger);
    for (const l of this.lobs) l.t += dt;
    this.lobs = this.lobs.filter((l) => l.t < l.dur);
    for (const w of this.shocks) {
      const was = w.r;
      w.r += w.speed * dt;
      if (w.hit) continue;
      // Le sol est vu en biais : l'anneau est une ellipse (hauteur × 0,8).
      const dx = p.x - w.x;
      const dy = (p.y - w.y) / 0.8;
      const d = Math.hypot(dx, dy);
      const crossed = (was - w.w / 2 <= d + 2 && w.r + w.w / 2 >= d - 2) || Math.abs(d - w.r) < w.w / 2 + 2;
      if (!crossed) continue;
      if (w.gap > 0 && Math.abs(angDiff(w.gapA, Math.atan2(dy, dx))) < w.gap / 2) continue;
      w.hit = true;
      if (p.dashing || p.dodgeT > 0) this.dodged(w.x, w.y);
      else this.hurtPlayer(w.dmg, w.x, w.y, true, [w.src, 'shock']);
    }
    this.shocks = this.shocks.filter((w) => w.r < w.max);
    for (const b of this.beams) {
      // L'annonce d'abord (un trait fin), puis le rayon brûle et balaie.
      if (b.warn > 0) {
        b.warn -= dt;
        continue;
      }
      b.t += dt;
      b.a += b.spin * dt;
      if (!b.hit) {
        // Distance de Cayenne au segment du rayon
        const px = p.x - b.x;
        const py = p.y - 8 - b.y;
        const along = Math.max(0, Math.min(b.len, px * Math.cos(b.a) + py * Math.sin(b.a)));
        const off = Math.hypot(px - Math.cos(b.a) * along, py - Math.sin(b.a) * along);
        if (off < b.w / 2 + 4) {
          if (p.dashing || p.dodgeT > 0) this.dodged(b.x, b.y);
          else {
            b.hit = true;
            this.hurtPlayer(b.dmg, b.x, b.y, true, [b.src, 'beam']);
          }
        }
      }
    }
    this.beams = this.beams.filter((b) => b.t < b.dur);
  }

  // ── Effets ────────────────────────────────────────────────────────────────

  private updateFx(dt: number): void {
    this.vfx.update(dt);
    for (const q of this.parts) {
      q.life -= dt;
      q.vy += q.grav * dt;
      const drag = Math.min(1, (q.drag ?? 3) * dt);
      q.vx -= q.vx * drag;
      q.vy -= q.vy * drag;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (q.floor !== undefined && q.y > q.floor && q.vy > 0) {
        // Rebond : l'éclat perd de l'élan à chaque fois, puis reste au sol.
        q.y = q.floor;
        q.vy *= -0.45;
        q.vx *= 0.6;
        if (q.vy > -16) {
          q.vx = q.vy = 0;
          q.grav = 0;
        }
      }
    }
    this.ambient(dt);
    if (this.marks.length) {
      for (const m of this.marks) m.t -= dt;
      if (this.marks[0].t <= 0) this.marks.shift();
    }
    // Gardien en fureur : des flammèches rouges montent de lui.
    const boss = this.boss;
    if (boss && this.bossFury && !boss.dead && this.rng.chance(dt * 26)) {
      const life = this.rng.range(0.4, 0.8);
      this.parts.push({
        x: boss.x + this.rng.range(-boss.r, boss.r), y: boss.y - this.rng.range(0, 14), vx: this.rng.range(-8, 8), vy: -this.rng.range(20, 46),
        life, max: life, color: this.rng.pick(['#ff3b5c', '#ff8a9a', '#ffc857']), size: 1, grav: -10, glow: true, len: 4, drag: 0.8,
      });
    }
    if (this.shaken.length) {
      for (const d of this.shaken) d.shake = Math.max(0, (d.shake ?? 0) - dt);
      this.shaken = this.shaken.filter((d) => (d.shake ?? 0) > 0);
    }
    for (const s of this.slashes) s.t += dt;
    for (const r of this.rings) r.t += dt;
    for (const b of this.bolts) b.t -= dt;
    this.muzzle.t -= dt;
    for (const q of this.portals) q.t += dt;
    for (const f of this.fxs) f.t += dt;
    for (const g of this.ghosts) {
      g.t -= dt;
      if (g.t <= 0) this.ghostPool.push(g.img);
    }
    this.parts = this.parts.filter((q) => q.life > 0);
    this.slashes = this.slashes.filter((s) => s.t < s.dur);
    this.rings = this.rings.filter((r) => r.t < r.dur);
    this.bolts = this.bolts.filter((b) => b.t > 0);
    this.ghosts = this.ghosts.filter((g) => g.t > 0);
    this.portals = this.portals.filter((q) => q.t < q.dur);
    this.fxs = this.fxs.filter((f) => f.t * f.fps < f.strip.frames.length);
  }

  private updateTexts(dt: number): void {
    if (this.state === 'pause' || this.state === 'cards' || this.state === 'event') return;
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= dt * 22 * (t.life / t.max);
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  text(x: number, y: number, text: string, color: string, size: number): void {
    if (this.texts.length > 90) this.texts.shift();
    this.texts.push({ x, y, life: 0.75, max: 0.75, text, color, size });
  }

  /** Joue un effet animé de la planche d'effets. */
  fx(name: string, x: number, y: number, o: { fps?: number; scale?: number; tint?: string; glow?: boolean } = {}): void {
    if (this.fxs.length > 80) this.fxs.shift();
    this.fxs.push({ strip: this.assets.strip('fx', name), x, y, t: 0, fps: o.fps ?? 14, scale: o.scale ?? 1, tint: o.tint, glow: !!o.glow });
  }

  burst(x: number, y: number, color: string, n: number, speed: number): void {
    if (this.parts.length > 700) return;
    for (let i = 0; i < n; i++) {
      const a = this.rng.angle();
      const sp = this.rng.range(speed * 0.3, speed);
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: this.rng.range(0.18, 0.45), max: 0.45,
        color, size: this.rng.chance(0.3) ? 2 : 1, grav: 0, glow: true,
      });
    }
  }

  /** Gerbe d'étincelles : de courts traits lumineux projetés dans un cône autour de l'angle `a`. */
  sparks(x: number, y: number, a: number, spread: number, n: number, speed: number, color: string): void {
    if (this.parts.length > 700) return;
    for (let i = 0; i < n; i++) {
      const d = a + this.rng.range(-spread, spread);
      const sp = this.rng.range(speed * 0.45, speed);
      const life = this.rng.range(0.12, 0.3);
      this.parts.push({ x, y, vx: Math.cos(d) * sp, vy: Math.sin(d) * sp, life, max: life, color, size: 1, grav: 150, glow: true, len: 6, drag: 4.5 });
    }
  }

  /** Éclats projetés en l'air, qui retombent et rebondissent sur le sol à la hauteur `floor`. */
  debris(x: number, y: number, floor: number, colors: string[], n: number, speed: number, pa = 0, push = 0): void {
    if (this.parts.length > 700) return;
    const px = Math.cos(pa) * push;
    const py = Math.sin(pa) * push * 0.6;
    for (let i = 0; i < n; i++) {
      const a = this.rng.angle();
      const sp = this.rng.range(speed * 0.25, speed);
      const life = this.rng.range(0.5, 1);
      this.parts.push({
        x: x + this.rng.range(-3, 3), y: y + this.rng.range(-3, 3), vx: Math.cos(a) * sp + px * this.rng.range(0.5, 1.2), vy: Math.sin(a) * sp * 0.6 + py - this.rng.range(40, 120),
        life, max: life, color: this.rng.pick(colors), size: this.rng.chance(0.35) ? 2 : 1, grav: 420, glow: false, floor: floor + this.rng.range(-3, 4), drag: 1.2,
      });
    }
  }

  /** Bouffée de poussière : de petits carrés pâles qui s'élèvent et s'effacent. */
  dust(x: number, y: number, n: number, dx = 0, dy = 0, color = '#e2d8c6'): void {
    if (this.parts.length > 700) return;
    for (let i = 0; i < n; i++) {
      const life = this.rng.range(0.22, 0.5);
      this.parts.push({
        x: x + this.rng.range(-4, 4), y: y - this.rng.range(0, 3), vx: dx + this.rng.range(-16, 16), vy: dy - this.rng.range(4, 20),
        life, max: life * 2.2, color, size: this.rng.chance(0.4) ? 2 : 1, grav: 10, glow: false, fade: true, drag: 2.4,
      });
    }
  }

  /** Onde couchée sur le sol : ride à la surface de l'eau, souffle d'un impact. */
  wave(x: number, y: number, r0: number, r1: number, color: string, dur: number): void {
    this.rings.push({ x, y, r0, r1, t: 0, dur, color, flat: true });
  }

  /** Vie des bassins : braises qui montent de la lave, éclats du cristal, reflets sur l'eau. */
  private ambT = 0;
  private ambient(dt: number): void {
    this.ambT -= dt;
    if (this.ambT > 0 || this.parts.length > 500) return;
    this.ambT = 0.04;
    const x = this.cam.x + this.rng.range(-0.55, 0.55) * this.r.vw;
    const y = this.cam.y + this.rng.range(-0.55, 0.55) * this.r.vh;
    const wet = this.world.surface(x, y) === 2;
    // Sous la pluie, chaque goutte qui touche terre fait un petit rond — plus large sur l'eau.
    if (this.world.biome.moteKind === 'rain') {
      this.wave(x, y, 0.5, wet ? 6 : 3.2, wet ? 'rgba(206,234,255,0.7)' : 'rgba(190,214,230,0.42)', wet ? 0.42 : 0.24);
      if (this.rng.chance(0.4)) this.wave(x + this.rng.range(-70, 70), y + this.rng.range(-40, 40), 0.5, 3, 'rgba(190,214,230,0.36)', 0.22);
    }
    if (!wet) return;
    const kind = this.world.poolStyle;
    if (kind === 'embers' || kind === 'rift') {
      const life = this.rng.range(0.6, 1.3);
      this.parts.push({ x, y, vx: this.rng.range(-6, 6), vy: -this.rng.range(14, 34), life, max: life, color: kind === 'embers' ? this.rng.pick(['#ff7a2a', '#ffc457', '#ff9a3a']) : this.world.poolGlow, size: 1, grav: -6, glow: true, drag: 0.6 });
    } else if (this.rng.chance(0.5)) {
      // Un reflet s'allume un instant.
      const life = this.rng.range(0.25, 0.5);
      this.parts.push({ x, y, vx: 0, vy: 0, life, max: life, color: kind === 'crystal' ? this.world.poolGlow : '#e8f6ff', size: 1, grav: 0, glow: kind === 'crystal', fade: true });
    }
  }

  private spark(x: number, y: number, color: string, vy: number): void {
    if (this.parts.length > 700) return;
    this.parts.push({ x, y, vx: this.rng.range(-10, 10), vy: vy + this.rng.range(-10, 10), life: 0.35, max: 0.35, color, size: 1, grav: 0, glow: true });
  }

  ring(x: number, y: number, r0: number, r1: number, color: string, dur: number): void {
    this.rings.push({ x, y, r0, r1, t: 0, dur, color });
  }

  /** Arc d'attaque ennemi (purement visuel). */
  arcFx(x: number, y: number, a: number, r: number, color: string): void {
    this.slashes.push({ x, y, follow: false, a, r, half: 0.9, t: 0.05, dur: 0.18, dir: 1, color });
  }

  explodeFx(x: number, y: number, r: number, color: string): void {
    this.vfx.explode(x, y, r, color.startsWith('#') ? color : '#ff9a4a');
    this.ring(x, y, 4, r, color, 0.3);
    this.burst(x, y, color, 16, 130);
    this.burst(x, y, '#fff1b8', 6, 60);
    this.fx('smoke', x, y - 4, { fps: 14, scale: r / 22 });
    this.shake(3.5);
    this.sfxAt('boom', x);
  }

  shake(n: number): void {
    this.shakeAmt = Math.min(16, Math.max(this.shakeAmt, n * this.settings.shake));
  }

  stop(t: number): void {
    this.hitstop = Math.max(this.hitstop, this.settings.hitstop ? t : t * 0.35);
  }
}
