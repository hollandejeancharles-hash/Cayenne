// Audio : la bande originale (src/assets/music ; l'ambiance et le gardien en couches qui suivent
// le combat, voir `LAYERS`), les sons fabriqués par scripts/sfx.py (combat, pas, ambiances des
// terres), quelques bruitages d'interface du pack Ninja Adventure (CC0) ; si rien ne se charge,
// tout est synthétisé (bruitages WebAudio, thème procédural en hirajōshi).

import { MUSIC_URLS, SFX_URLS, SOUND_URLS } from './assets';
import { Rng } from './rng';

export type Sfx =
  | 'slash' | 'slash3' | 'hit' | 'crit' | 'kill' | 'dash' | 'hurt' | 'special' | 'shoot'
  | 'hover' | 'pick' | 'wave' | 'clear' | 'boss' | 'boom' | 'zap' | 'heal' | 'spawn'
  | 'shield' | 'over' | 'parry' | 'start' | 'reroll' | 'coin' | 'break' | 'chest' | 'cut' | 'thrust'
  | 'gun' | 'empty' | 'reload' | 'talk' | 'impact' | 'dodge' | 'ready' | 'ult' | 'blast' | 'throw' | 'shock';

type Mode = 'off' | 'calm' | 'battle' | 'boss';

/** Bruitage logique → variantes possibles (tirées au hasard), volume. Les noms en « -n » viennent
 * de scripts/sfx.py, les autres du pack Ninja Adventure. Une variante absente laisse la synthèse
 * prendre le relais. */
const v = (base: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${base}-${i + 1}`);
const SAMPLES: Partial<Record<Sfx, [string[], number]>> = {
  slash: [v('slash', 3), 0.55], slash3: [v('slash3', 2), 0.7], thrust: [v('thrust', 2), 0.6], hit: [v('hit', 4), 0.6], crit: [v('crit', 2), 0.5],
  kill: [v('kill', 3), 0.55], dash: [v('dash', 2), 0.45], hurt: [v('hurt', 2), 0.85], special: [['fireball'], 0.45], shoot: [v('shoot', 3), 0.22],
  gun: [v('gun', 3), 0.42], blast: [v('blast', 2), 0.6], throw: [v('throw', 2), 0.45], reload: [['reload'], 0.35], empty: [['empty'], 0.4],
  dodge: [['dodge'], 0.6], ult: [['ult'], 0.85], shock: [['shock'], 0.55],
  hover: [['menu'], 0.35], pick: [['powerup'], 0.6], wave: [['taiko'], 0.6], clear: [['clear'], 0.55], boss: [['gong'], 0.7],
  boom: [v('boom', 2), 0.6], zap: [['zap'], 0.4], heal: [['bonus'], 0.45], spawn: [['spawn'], 0.22],
  shield: [['magic'], 0.45], over: [['gameover'], 0.7], parry: [v('parry', 2), 0.5], start: [['accept2'], 0.6], reroll: [['menu3'], 0.45],
  coin: [['coin'], 0.45], break: [v('break', 2), 0.55], chest: [['gold'], 0.6], cut: [v('cut', 3), 0.4],
};

/** Bruits ponctuels de chaque terre : son (préfixe des variantes), intervalle min et max (s), volume. */
const EVENTS: Record<string, [string, number, number, number][]> = {
  forest: [['evt-bird', 3, 9, 0.35]],
  swamp: [['evt-frog', 2, 6, 0.4], ['evt-thunder', 20, 45, 0.5]],
  ruins: [['evt-crow', 7, 16, 0.32], ['evt-templebell', 22, 45, 0.28]],
  sakura: [['evt-uguisu', 12, 26, 0.32], ['evt-chimes', 6, 14, 0.3], ['evt-bird', 6, 13, 0.22]],
  ash: [['evt-lava', 4, 10, 0.4], ['evt-thunder', 30, 60, 0.3]],
  caves: [['evt-drip', 2, 6, 0.5], ['evt-shimmer', 10, 22, 0.3]],
  snow: [['evt-avalanche', 25, 55, 0.4]],
  void: [['evt-whisper', 6, 14, 0.3], ['evt-glitch', 4, 10, 0.22]],
};

/** Bande originale : le thème de l'écran titre et le prologue de Mothzr ; l'ambiance des terres,
 * le gardien, le choix des épices et la défaite composés par scripts/music.py. Une terre peut
 * recevoir plus tard son propre morceau (« foret.ogg »…) : il passe alors avant l'ambiance.
 * L'interlude de l'Écho reprend le thème titre. */
const LANDS = new Set(['foret', 'marais', 'ruines', 'jardin', 'cendre', 'cristal', 'neige', 'neant']);
const FALLBACK: Record<string, string> = { echo: 'title', prologue: 'title' };

/** La piste demandée si le jeu l'a, sinon celle qui la remplace. */
export function trackFor(name: string): string {
  if (MUSIC_URLS[name]) return name;
  if (LANDS.has(name)) return 'ambiance';
  return FALLBACK[name] ?? name;
}

/** Couches de musique. À côté de « <piste>.ogg », une piste peut avoir des couches
 * « <piste>-<couche>.ogg » de même longueur exacte, composées sur le même tampon et les mêmes
 * mesures (scripts/music.py). Elles bouclent ensemble, calées à l'échantillon près, chacune sur
 * son gain : l'ambiance suit l'intensité du combat (`setIntensity`), le gardien sa phase
 * (`setBossPhase`). Une couche ne se décode que lorsqu'elle va servir (`need`) et rejoint alors
 * la piste en cours, en fondu. Une couche absente, illisible ou d'une autre longueur est omise :
 * la piste de base joue seule. `tau` : constante de temps (s) avec laquelle le gain rejoint sa
 * cible. `goal` : l'intensité demandée par le jeu, avant lissage (elle annonce la montée). */
interface MusicState {
  intensity: number;
  goal: number;
  phase: number;
}
interface LayerRule {
  gain: (s: MusicState) => number;
  tau: number;
  need: (s: MusicState) => boolean;
}
/** De 0 à 1 entre `a` et `b`, en douceur. */
const ramp = (v: number, a: number, b: number): number => {
  const x = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const LAYERS: Record<string, Record<string, LayerRule>> = {
  // La couche combat entre dès les premiers ennemis et donne tout vers la moitié de l'échelle ;
  // la tension ne vient qu'au plus fort. L'intensité est déjà lissée : les gains la suivent.
  // Chacune se décode un peu avant son seuil, d'après l'intensité demandée (qui devance la
  // valeur lissée) : le combat dès qu'elle bouge, la tension quand elle dépasse 0,4.
  ambiance: {
    combat: { gain: (s) => ramp(s.intensity, 0.05, 0.5), tau: 0.05, need: (s) => s.goal > 0.02 },
    tension: { gain: (s) => ramp(s.intensity, 0.55, 0.95), tau: 0.05, need: (s) => s.goal > 0.4 },
  },
  // Chaque phase ajoute sa couche à celles d'avant, en fondu d'une seconde environ. La phase II
  // se décode dès que le combat de gardien commence, la phase III dès la phase II.
  gardien: {
    phase2: { gain: (s) => (s.phase >= 2 ? 1 : 0), tau: 0.3, need: () => true },
    phase3: { gain: (s) => (s.phase >= 3 ? 1 : 0), tau: 0.3, need: (s) => s.phase >= 2 },
  },
};
/** Pistes oubliées dès qu'elles ne jouent plus, qu'on n'entend qu'en passant : le gardien (base
 * et phases) ne revient que cinq vagues plus loin ; le thème du titre, le prologue et la défaite
 * entre deux parties. L'ambiance et le choix des épices, qui alternent à chaque vague, restent. */
const RELEASE_ON_LEAVE = new Set(['gardien', 'title', 'prologue', 'defaite', 'generique']);
/** Pistes jouées une seule fois, sans boucle : le générique de début. */
const ONESHOT = new Set(['generique']);
/** Lissage de l'intensité (constantes de temps, s) : elle monte en ~0,6 s, retombe en ~2,5 s. */
const INTENSITY_UP = 0.2;
const INTENSITY_DOWN = 0.8;
/** Fondu enchaîné entre deux pistes (constantes de temps, s) : la sortante s'éteint en ~1 s. */
const FADE_OUT = 0.35;
const FADE_IN = 0.08;
/** Mémoire de la musique. Décodée, une couche de l'ambiance (2 min 40, stéréo) occupe ~61 Mo à
 * 48 kHz, une du gardien ~39 Mo. Sur un appareil modeste (écran tactile, ou 4 Go de mémoire ou
 * moins annoncés par le navigateur), les musiques se décodent à 22 050 Hz : moitié moins de
 * mémoire, et seul l'extrême aigu s'en va, qu'un haut-parleur de téléphone ne rend pas. Sous
 * 2 Go, une piste n'ajoute qu'une couche (combat, phase II) à sa base. */
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const DEVICE_MEM = typeof navigator === 'object' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : undefined;
const MODEST = COARSE || (typeof DEVICE_MEM === 'number' && DEVICE_MEM <= 4);
const MUSIC_RATE = MODEST ? 22050 : 0;
const TINY = typeof DEVICE_MEM === 'number' && DEVICE_MEM <= 2;
const LAYER_CAP = TINY ? 1 : 8;
/** Mémoire réservée aux pistes décodées (celle qui joue n'est jamais oubliée) : au-delà, les
 * couches des pistes les moins récemment servies s'en vont d'abord, puis ces pistes entières.
 * L'ambiance complète et le choix des épices, qui alternent à chaque vague, y tiennent ensemble. */
const CACHE_BYTES = TINY ? 70e6 : MODEST ? 110e6 : 200e6;
/** Fichiers de musique gardés compressés (une couche oubliée se redécode sans retéléchargement),
 * et ceux qu'on va chercher d'avance : pendant l'ambiance, le gardien (il part ainsi à l'heure). */
const RAW_BYTES = MODEST ? 6e6 : 10e6;
const PREFETCH: Record<string, string[]> = { ambiance: ['gardien', 'gardien-phase2', 'gardien-phase3'] };
/** Nappes d'ambiance décodées gardées (la terre en cours, et la précédente sur ordinateur). */
const BEDS_KEPT = MODEST ? 1 : 2;

/** Octets d'un tampon décodé (32 bits par échantillon et par voie). */
const bytesOf = (b: AudioBuffer): number => b.length * b.numberOfChannels * 4;

/** Plus grand commun diviseur de deux fréquences d'échantillonnage. */
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** `decodeAudioData` en promesse, même là où il ne connaît que les rappels (anciens Safari). */
function decodeWith(c: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((ok, ko) => {
    const p = c.decodeAudioData(data, ok, ko) as Promise<AudioBuffer> | undefined;
    p?.then(ok, ko);
  });
}

/** Une piste décodée : la base et les couches décodées, toutes de même longueur ; les couches en
 * cours de décodage, et celles qui n'ont pas pu l'être (on ne les redemande pas). `epoch` change
 * quand les couches sont oubliées : un décodage parti avant n'est plus attendu. */
interface TrackSet {
  base: AudioBuffer;
  layers: Map<string, AudioBuffer>;
  busy: Set<string>;
  bad: Set<string>;
  epoch: number;
}
/** Une piste qui joue : ses sources, la base partie à `t0` ; le gain de son fondu (`out`) et
 * celui de chaque couche, avec la dernière cible envoyée ; `ready` : la piste suivante probable
 * a été cherchée d'avance. */
interface Voice {
  name: string;
  t0: number;
  ready: boolean;
  out: GainNode;
  srcs: AudioBufferSourceNode[];
  layers: { name: string; rule: LayerRule; gain: GainNode; sent: number; src: AudioBufferSourceNode }[];
}

/** Signaux d'attaque ennemie (voir `cue`) : « cue-<sorte>-n », et « cue-boss-<sorte>-n » pour
 * les gardiens (scripts/sfx.py). */
export type Cue = 'cone' | 'line' | 'circle' | 'charge' | 'hazard' | 'mine';
/** Volume de chaque signal (les fichiers sont au même niveau ressenti) : de près, ~6 dB sous le
 * coup qui porte de Cayenne ; au plus présent, gardien compris, encore ~2,5 dB dessous. La mine
 * est à peine là. */
const CUE_GAIN: Record<Cue, number> = { cone: 0.2, line: 0.2, circle: 0.2, charge: 0.2, hazard: 0.18, mine: 0.1 };
/** Un même signal ne se répète pas plus d'une fois par intervalle (s). */
const CUE_GAP = 0.12;
const CUE_GAP_MINE = 0.2;
/** Faute d'échantillon : une note brève qui monte, synthétisée (hauteur de départ, en Hz). */
const CUE_TONE: Record<Cue, number> = { cone: 220, line: 330, circle: 110, charge: 392, hazard: 294, mine: 440 };

/** Bruitages d'interface, qu'on entend aussi sur l'écran d'accueil. */
const UI_SFX = new Set<Sfx>(['hover', 'start', 'pick', 'reroll']);

const PROG = [0, -4, -2, -5]; // La, Fa, Sol, Mi
const MAJOR = [false, true, true, false];
const SCALE = [0, 2, 3, 7, 8, 12, 14, 15, 19, 20]; // hirajōshi sur deux octaves

export class AudioSys {
  ctx: AudioContext | null = null;
  muted = false;
  /** Écran d'accueil : les bruits du combat qui s'y joue restent muets (la musique, non). */
  hush = false;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  /** Volumes choisis dans les réglages (musique, effets), de 0 à 1. */
  private musicVol: GainNode | null = null;
  private sfxVol: GainNode | null = null;
  private ambVol: GainNode | null = null;
  private vol = { music: 1, sfx: 1, amb: 1 };
  /** Ambiance de la terre : nappe en boucle (chargée à la demande), son niveau, ses bruits ponctuels. */
  private ambName: string | null = null;
  private ambSrc: AudioBufferSourceNode | null = null;
  private ambGain: GainNode | null = null;
  private beds = new Map<string, AudioBuffer>();
  private ambCalm = false;
  private eventT: Record<string, number> = {};
  private musicLP!: BiquadFilterNode;
  private noiseBuf!: AudioBuffer;
  private last: Record<string, number> = {};
  private mode: Mode = 'off';
  private step = 0;
  private nextT = 0;
  private timer: number | null = null;
  private melody: number[] = [];
  private samples = new Map<string, AudioBuffer>();
  /** Pistes décodées, de la moins récemment servie à la plus récente. */
  private tracks = new Map<string, TrackSet>();
  private loading = new Map<string, Promise<TrackSet | null>>();
  /** Fichiers de musique compressés gardés (par adresse), du moins au plus récent. */
  private raw = new Map<string, ArrayBuffer>();
  private fetching = new Map<string, Promise<ArrayBuffer | null>>();
  /** Les décodages de musique passent un par un : jamais deux pistes en cours à la fois. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Contexte hors ligne qui décode à fréquence réduite (appareil modeste). */
  private offline: BaseAudioContext | null = null;
  /** Dernière terre demandée : quand elle change, ses couches de combat sont oubliées. */
  private land: string | null = null;
  /** Terre dont les bruits ponctuels sont chargés. */
  private evtLand: string | null = null;
  /** Signaux d'attaque joués, par nom (débogage et tests). */
  cueCount: Record<string, number> = {};
  /** Gain commun de la musique (retenue dans les menus) ; chaque piste a en plus le sien. */
  private trackGain: GainNode | null = null;
  private voice: Voice | null = null;
  private wantTrack: string | null = null;
  private playing: string | null = null;
  /** Intensité du combat demandée par le jeu, et sa valeur lissée ; phase du gardien. */
  private intensityGoal = 0;
  private intensity = 0;
  private phase = 1;
  private layerT = 0;
  private calm = false;
  /** Vrai si la piste voulue n'a pas pu être décodée : le thème synthétique prend le relais. */
  private synth = false;

  /** À appeler depuis un geste utilisateur (les navigateurs l'exigent). */
  init(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxVol = ctx.createGain();
    this.sfxVol.gain.value = this.vol.sfx;
    this.sfxVol.connect(this.master);
    this.musicVol = ctx.createGain();
    this.musicVol.gain.value = this.vol.music;
    this.musicVol.connect(this.master);
    this.ambVol = ctx.createGain();
    this.ambVol.gain.value = this.vol.amb;
    this.ambVol.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.55;
    this.sfxBus.connect(this.sfxVol);
    this.musicLP = ctx.createBiquadFilter();
    this.musicLP.type = 'lowpass';
    this.musicLP.frequency.value = 800;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.musicLP).connect(this.musicVol);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.trackGain = ctx.createGain();
    this.trackGain.gain.value = 0;
    this.trackGain.connect(this.musicLP);
    this.newMelody(1);
    void ctx.resume();
    void this.loadSamples();
    void this.syncTrack();
  }

  private async loadSamples(): Promise<void> {
    // Les nappes d'ambiance (longues) et les bruits ponctuels des terres se chargent à la
    // demande, ceux de la terre en cours seulement ; tout le reste (~10 Mo décodés) d'emblée.
    const all = { ...SFX_URLS, ...Object.fromEntries(Object.entries(SOUND_URLS).filter(([k]) => !k.startsWith('amb-') && !k.startsWith('evt-'))) };
    await this.loadSampleSet(Object.entries(all));
  }

  /** Décode des bruitages ; `still` dit, à l'arrivée, s'ils servent encore. */
  private async loadSampleSet(list: [string, string][], still: () => boolean = () => true): Promise<void> {
    const ctx = this.ctx!;
    await Promise.all(
      list.map(async ([name, url]) => {
        if (this.samples.has(name)) return;
        try {
          const data = await (await fetch(url)).arrayBuffer();
          const buf = await ctx.decodeAudioData(data);
          if (still()) this.samples.set(name, buf);
        } catch {
          /* échantillon indisponible : la synthèse prend le relais */
        }
      }),
    );
  }

  /** Les bruits ponctuels d'une terre se chargent quand on y entre ; ceux des autres s'oublient. */
  private loadEvents(biome: string | null): void {
    if (!this.ctx || biome === this.evtLand) return;
    this.evtLand = biome;
    const ofLand = (k: string): boolean => (EVENTS[biome ?? ''] ?? []).some(([n]) => k === n || k.startsWith(n + '-'));
    for (const k of [...this.samples.keys()]) if (k.startsWith('evt-') && !ofLand(k)) this.samples.delete(k);
    void this.loadSampleSet(
      Object.entries(SOUND_URLS).filter(([k]) => k.startsWith('evt-') && ofLand(k)),
      () => this.evtLand === biome,
    );
  }

  /** Choisit la piste de musique (ou aucune) ; `calm` l'étouffe pendant les menus. */
  /** La piste existe-t-elle vraiment (et pas seulement par remplacement) ? */
  has(name: string): boolean {
    return !!MUSIC_URLS[name];
  }

  music(track: string | null, calm = false): void {
    const asked = track;
    if (track) track = trackFor(track);
    // Une autre terre : les couches de combat de la précédente ne servent plus d'ici le premier
    // combat (elles se redécoderont alors).
    if (asked && track && LANDS.has(asked) && asked !== this.land) {
      if (this.land) this.releaseLayers(track);
      this.land = asked;
    }
    // Une autre piste : le gardien qui viendra commencera à sa première phase.
    if (track !== this.wantTrack) this.phase = 1;
    this.wantTrack = track;
    this.calm = calm;
    this.mode = track === null ? 'off' : calm ? 'calm' : track === 'boss' || track === 'gardien' ? 'boss' : 'battle';
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.musicLP.frequency.setTargetAtTime(calm ? 700 : 12000, t, 0.25);
    this.trackGain!.gain.setTargetAtTime(track === null ? 0 : calm ? 0.26 : 0.5, t, 0.3);
    this.musicBus.gain.setTargetAtTime(this.synth && track !== null ? (calm ? 0.16 : 0.2) : 0, t, 0.2);
    void this.syncTrack();
    if (this.timer === null) {
      this.nextT = t + 0.06;
      this.layerT = t;
      this.timer = window.setInterval(() => {
        this.schedule();
        this.tickLayers();
      }, 25);
    }
  }

  /** Intensité du combat, de 0 (calme) à 1 (combat chargé), à donner à chaque image. Elle est
   * lissée (montée en ~0,6 s, descente en ~2,5 s) et dose les couches de l'ambiance : « combat »
   * entre à 0,05 et donne tout à 0,5, « tension » va de 0,55 à 0,95. Les autres pistes l'ignorent. */
  setIntensity(v: number): void {
    this.intensityGoal = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  }

  /** Phase du gardien en scène (1 à 3). Sa musique ajoute, en fondu d'environ une seconde, la
   * couche de la phase II, puis celle de la phase III (et les retire si la phase redescend). Le
   * passage à une autre piste remet la phase à 1. */
  setBossPhase(n: 1 | 2 | 3): void {
    this.phase = Math.max(1, Math.min(3, Math.round(n) || 1));
    this.applyLayers();
    this.wantLayers();
  }

  /** État de la musique, pour les tests et le débogage : piste qui joue, intensité lissée, phase,
   * gain courant de chaque couche jointe à la piste (la base n'y figure pas : elle est toujours
   * à 1 ; une couche pas encore décodée non plus). */
  /** Depuis combien de secondes la piste `name` joue, d'après l'horloge audio ; `null` si elle ne
   * joue pas (encore) : décodage en cours, autre piste, son indisponible. Le montage du générique
   * s'y cale. */
  musicClock(name: string): number | null {
    const v = this.voice;
    const ctx = this.ctx;
    if (!ctx || !v || v.name !== name) return null;
    const t = ctx.currentTime - v.t0;
    return t >= 0 ? t : null;
  }

  musicState(): { track: string | null; intensity: number; phase: number; layers: Record<string, number> } {
    const v = this.voice;
    return {
      track: v?.name ?? null,
      intensity: this.intensity,
      phase: this.phase,
      layers: Object.fromEntries((v?.layers ?? []).map((l) => [l.name, l.gain.gain.value])),
    };
  }

  /** Mémoire de l'audio décodé, en octets (longueur × voies × 4 de chaque tampon gardé) : musique
   * (base et couches de chaque piste gardée, détaillées dans `tracks`), bruitages, nappes
   * d'ambiance ; à part, les fichiers de musique gardés compressés. `rate` : fréquence à laquelle
   * la musique se décode. Pour le débogage : `__cayenne.audio.memory()`. */
  memory(): {
    total: number;
    music: number;
    sfx: number;
    beds: number;
    compressed: number;
    tracks: Record<string, Record<string, number>>;
    rate: number;
    modest: boolean;
  } {
    const tracks: Record<string, Record<string, number>> = {};
    let music = 0;
    for (const [name, set] of this.tracks) {
      const row: Record<string, number> = { base: bytesOf(set.base) };
      for (const [k, b] of set.layers) row[k] = bytesOf(b);
      tracks[name] = row;
      for (const n of Object.values(row)) music += n;
    }
    let sfx = 0;
    for (const b of this.samples.values()) sfx += bytesOf(b);
    let beds = 0;
    for (const b of this.beds.values()) beds += bytesOf(b);
    let compressed = 0;
    for (const b of this.raw.values()) compressed += b.byteLength;
    const rate = MUSIC_RATE && this.ctx && MUSIC_RATE < this.ctx.sampleRate ? MUSIC_RATE : (this.ctx?.sampleRate ?? 0);
    return { total: music + sfx + beds, music, sfx, beds, compressed, tracks, rate, modest: MODEST };
  }

  private state(): MusicState {
    return { intensity: this.intensity, goal: this.intensityGoal, phase: this.phase };
  }

  private async syncTrack(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const name = this.wantTrack;
    if (name === this.playing) return;
    this.playing = name;
    // Redemandée avant que l'autre ait fini de se charger, la piste qui joue continue.
    if (name && this.voice?.name === name) return;
    if (!name) {
      this.fadeVoice();
      return;
    }
    // La piste sortante joue jusqu'à ce que l'entrante soit prête, puis les deux se croisent.
    const set = await this.load(name);
    if (this.playing !== name) return; // la demande a changé pendant le chargement
    this.synth = !set;
    this.musicBus.gain.setTargetAtTime(this.synth ? (this.calm ? 0.16 : 0.2) : 0, ctx.currentTime, 0.2);
    this.fadeVoice();
    if (!set) return;
    this.voice = this.startVoice(name, set);
    this.trim();
  }

  /** La base d'une piste, décodée, depuis la mémoire ou le fichier (un seul chargement à la fois
   * par piste) ; ses couches viennent ensuite, quand elles vont servir (`wantLayers`). */
  private load(name: string): Promise<TrackSet | null> {
    const have = this.tracks.get(name);
    if (have) {
      this.tracks.delete(name);
      this.tracks.set(name, have);
      return Promise.resolve(have);
    }
    let p = this.loading.get(name);
    if (!p) {
      p = this.decodeMusic(MUSIC_URLS[name]).then((base) => {
        this.loading.delete(name);
        if (!base) return null;
        const set: TrackSet = { base, layers: new Map(), busy: new Set(), bad: new Set(), epoch: 0 };
        // Une piste de passage arrivée après qu'on l'a quittée ne se garde pas.
        if (!RELEASE_ON_LEAVE.has(name) || this.playing === name) {
          this.tracks.set(name, set);
          this.trim(name);
        }
        return set;
      });
      this.loading.set(name, p);
    }
    return p;
  }

  /** Un fichier de musique décodé (à 22 050 Hz sur appareil modeste), ou null. Les
   * téléchargements partent ensemble, les décodages passent un par un : le pic de mémoire reste
   * celui d'un seul fichier. */
  private decodeMusic(url: string | undefined): Promise<AudioBuffer | null> {
    if (!url) return Promise.resolve(null);
    const bytes = this.fetchMusic(url);
    const job = this.queue.then(async () => {
      const data = await bytes;
      return data ? this.decodeBytes(data) : null;
    });
    this.queue = job.catch(() => null);
    return job;
  }

  /** Un fichier de musique compressé : depuis la réserve (`RAW_BYTES`), sinon téléchargé. */
  private fetchMusic(url: string): Promise<ArrayBuffer | null> {
    const have = this.raw.get(url);
    if (have) {
      this.raw.delete(url);
      this.raw.set(url, have);
      return Promise.resolve(have);
    }
    let p = this.fetching.get(url);
    if (!p) {
      p = (async () => {
        try {
          const res = await fetch(url);
          if (!res.ok) return null;
          const data = await res.arrayBuffer();
          this.raw.set(url, data);
          let total = 0;
          for (const b of this.raw.values()) total += b.byteLength;
          for (const [k, b] of this.raw) {
            if (total <= RAW_BYTES) break;
            if (k === url) continue;
            this.raw.delete(k);
            total -= b.byteLength;
          }
          return data;
        } catch {
          return null;
        } finally {
          this.fetching.delete(url);
        }
      })();
      this.fetching.set(url, p);
    }
    return p;
  }

  /** Décode une copie du fichier (le décodeur s'approprie le tampon qu'on lui donne) ; sur
   * appareil modeste, dans un contexte hors ligne à 22 050 Hz, qui rééchantillonne en décodant.
   * Si ce contexte est refusé, décodage ordinaire. */
  private async decodeBytes(data: ArrayBuffer): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (MUSIC_RATE && MUSIC_RATE < ctx.sampleRate) {
      try {
        if (!this.offline) {
          const OAC: typeof OfflineAudioContext | undefined =
            window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
          this.offline = new OAC!(2, 1, MUSIC_RATE);
        }
        return await decodeWith(this.offline, data.slice(0));
      } catch {
        /* fréquence réduite refusée : décodage ordinaire */
      }
    }
    try {
      return await decodeWith(ctx, data.slice(0));
    } catch {
      return null;
    }
  }

  /** Décode les couches de la piste qui joue qui vont servir (selon `need`) et ne le sont pas
   * encore ; sous 2 Go de mémoire, seulement la première. */
  private wantLayers(): void {
    const v = this.voice;
    const set = v && this.tracks.get(v.name);
    if (!v || !set) return;
    const state = this.state();
    Object.entries(LAYERS[v.name] ?? {}).forEach(([layer, rule], i) => {
      if (i >= LAYER_CAP || set.layers.has(layer) || set.busy.has(layer) || set.bad.has(layer)) return;
      if (!MUSIC_URLS[`${v.name}-${layer}`] || !rule.need(state)) return;
      void this.loadLayer(v.name, set, layer);
    });
  }

  private async loadLayer(name: string, set: TrackSet, layer: string): Promise<void> {
    set.busy.add(layer);
    const epoch = set.epoch;
    const buf = await this.decodeMusic(MUSIC_URLS[`${name}-${layer}`]);
    // Oubliée pendant le décodage (autre terre, gardien quitté, mémoire reprise) : rien à faire.
    if (set.epoch !== epoch || this.tracks.get(name) !== set) return;
    set.busy.delete(layer);
    if (!buf || buf.length !== set.base.length || buf.sampleRate !== set.base.sampleRate) {
      set.bad.add(layer);
      if (buf) console.warn(`musique : la couche « ${name}-${layer} » n'a pas la longueur de la piste, elle est ignorée`);
      return;
    }
    set.layers.set(layer, buf);
    const v = this.voice;
    if (v && v.name === name && !v.layers.some((l) => l.name === layer)) this.joinLayer(v, layer, buf, true);
    this.trim();
  }

  /** Oublie les couches d'une piste (sa base reste) ; si elle joue, elles s'éteignent en fondu. */
  private releaseLayers(name: string): void {
    const set = this.tracks.get(name);
    if (set) {
      set.layers.clear();
      set.busy.clear();
      set.bad.clear();
      set.epoch++;
    }
    const ctx = this.ctx;
    const v = this.voice;
    if (!ctx || !v || v.name !== name) return;
    const t = ctx.currentTime;
    for (const l of v.layers) {
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setTargetAtTime(0, t, 0.15);
      try {
        l.src.stop(t + 1);
      } catch {
        /* déjà arrêtée */
      }
      l.src.onended = () => l.gain.disconnect();
    }
    v.srcs = v.srcs.filter((s) => !v.layers.some((l) => l.src === s));
    v.layers = [];
  }

  /** Garde la musique décodée sous `CACHE_BYTES` : s'en vont d'abord les couches des pistes les
   * moins récemment servies, puis ces pistes entières ; jamais celle qui joue, celle qu'on
   * attend, ni `keep`. */
  private trim(keep?: string): void {
    const size = (s: TrackSet): number => {
      let n = bytesOf(s.base);
      for (const b of s.layers.values()) n += bytesOf(b);
      return n;
    };
    const spare = (k: string): boolean => k !== keep && k !== this.voice?.name && k !== this.playing;
    let total = 0;
    for (const s of this.tracks.values()) total += size(s);
    for (const [k, s] of this.tracks) {
      if (total <= CACHE_BYTES) return;
      if (!spare(k) || !s.layers.size) continue;
      total -= size(s) - bytesOf(s.base);
      s.layers.clear();
      s.busy.clear();
      s.epoch++;
    }
    for (const [k, s] of this.tracks) {
      if (total <= CACHE_BYTES) return;
      if (!spare(k)) continue;
      this.tracks.delete(k);
      total -= size(s);
    }
  }

  /** Démarre une piste, et ses couches déjà décodées, au même instant du même contexte : de même
   * longueur, elles restent calées à l'échantillon près, boucle après boucle. */
  private startVoice(name: string, set: TrackSet): Voice {
    const ctx = this.ctx!;
    // Départ calé sur un échantillon (les couches qui rejoindront la piste s'y repèrent).
    const t0 = Math.ceil((ctx.currentTime + 0.05) * ctx.sampleRate) / ctx.sampleRate;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, t0, FADE_IN);
    out.connect(this.trackGain!);
    const src = ctx.createBufferSource();
    src.buffer = set.base;
    src.loop = !ONESHOT.has(name);
    src.connect(out);
    src.start(t0);
    const voice: Voice = { name, t0, ready: false, out, srcs: [src], layers: [] };
    for (const [layer, buf] of set.layers) this.joinLayer(voice, layer, buf, false);
    return voice;
  }

  /** Joint une couche à une piste : dès son départ, ou en cours de route (`late`), à la même
   * position de la boucle que la base, et en fondu. */
  private joinLayer(v: Voice, layer: string, buf: AudioBuffer, late: boolean): void {
    const ctx = this.ctx!;
    const rule = LAYERS[v.name]?.[layer];
    if (!rule) return;
    const g = ctx.createGain();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(g);
    g.connect(v.out);
    const target = rule.gain(this.state());
    if (late) {
      // Le navigateur arrondit l'instant de départ et la position dans le tampon à l'échantillon :
      // la couche entre donc un nombre entier d'échantillons du contexte, et du tampon, après la
      // base (tous les `step` échantillons du contexte, quelques millisecondes au plus).
      const sr = ctx.sampleRate;
      const step = sr / gcd(Math.round(sr), Math.round(buf.sampleRate));
      const k = Math.ceil(((ctx.currentTime + 0.05 - v.t0) * sr) / step) * step;
      const when = v.t0 + k / sr;
      const dur = buf.length / buf.sampleRate;
      g.gain.value = 0;
      g.gain.setTargetAtTime(target, when, Math.max(rule.tau, 0.4));
      src.start(when, (k / sr) % dur);
    } else {
      g.gain.value = target;
      src.start(v.t0);
    }
    v.srcs.push(src);
    v.layers.push({ name: layer, rule, gain: g, sent: target, src });
  }

  /** La piste qui joue s'éteint en fondu, puis ses sources s'arrêtent ; une piste de passage
   * (`RELEASE_ON_LEAVE`) est oubliée. */
  private fadeVoice(): void {
    const ctx = this.ctx;
    const v = this.voice;
    if (!ctx || !v) return;
    this.voice = null;
    if (RELEASE_ON_LEAVE.has(v.name)) this.tracks.delete(v.name);
    const t = ctx.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setTargetAtTime(0, t, FADE_OUT);
    for (const s of v.srcs) {
      try {
        s.stop(t + FADE_OUT * 7);
      } catch {
        /* déjà arrêtée */
      }
    }
    v.srcs[0].onended = () => v.out.disconnect();
  }

  /** Toutes les 25 ms : l'intensité rejoint en douceur celle que le jeu demande, les couches
   * suivent (et se décodent quand elles vont servir) ; pendant l'ambiance, les fichiers du
   * gardien se téléchargent d'avance. */
  private tickLayers(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const dt = Math.min(0.25, Math.max(0, now - this.layerT));
    this.layerT = now;
    const goal = this.intensityGoal;
    this.intensity += (goal - this.intensity) * (1 - Math.exp(-dt / (goal > this.intensity ? INTENSITY_UP : INTENSITY_DOWN)));
    this.applyLayers();
    this.wantLayers();
    const v = this.voice;
    const next = v && PREFETCH[v.name];
    if (next && !v.ready && now - v.t0 > 8) {
      v.ready = true;
      for (const n of next) if (MUSIC_URLS[n]) void this.fetchMusic(MUSIC_URLS[n]);
    }
  }

  /** Règle le gain de chaque couche de la piste qui joue selon l'intensité et la phase. */
  private applyLayers(): void {
    const ctx = this.ctx;
    const v = this.voice;
    if (!ctx || !v) return;
    const state = this.state();
    for (const l of v.layers) {
      const g = l.rule.gain(state);
      if (Math.abs(g - l.sent) < 0.002) continue;
      l.sent = g;
      l.gain.gain.setTargetAtTime(g, ctx.currentTime, l.rule.tau);
    }
  }

  private sample(name: Sfx, pan = 0, gain = 1): boolean {
    const def = SAMPLES[name];
    if (!def) return false;
    // Le critique chante un petit « ti-ding » dans la tonalité : on le désaccorde à peine.
    const vary = name === 'crit' ? 0.012 : 0.06;
    return this.playBuf(this.samples.get(def[0][Math.floor(Math.random() * def[0].length)]), def[1] * gain, pan, vary);
  }

  /** Joue un tampon : volume, position gauche-droite, désaccord aléatoire (± `vary`). */
  private playBuf(buf: AudioBuffer | undefined, gain: number, pan: number, vary: number, bus?: AudioNode): boolean {
    const ctx = this.ctx;
    if (!ctx || !buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary;
    const g = ctx.createGain();
    g.gain.value = gain;
    let node: AudioNode = src.connect(g);
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(p);
    }
    node.connect(bus ?? this.sfxVol ?? this.master);
    src.start();
    return true;
  }

  /** Une variante au hasard parmi « base », « base-1 », « base-2 »… */
  private pick(base: string): AudioBuffer | undefined {
    const one = this.samples.get(base);
    if (one) return one;
    const list: AudioBuffer[] = [];
    for (let i = 1; i < 9; i++) {
      const b = this.samples.get(`${base}-${i}`);
      if (!b) break;
      list.push(b);
    }
    return list[Math.floor(Math.random() * list.length)];
  }

  /** Un pas de Cayenne sur la matière donnée (herbe, terre, pierre, dalle, bois, eau, boue, neige,
   * cendre, glace, cristal, braise, neant). */
  footstep(kind: string, gain = 1): void {
    if (!this.ctx || this.muted || this.hush) return;
    this.playBuf(this.pick('pas-' + kind), 0.34 * gain, (Math.random() - 0.5) * 0.15, 0.08);
  }

  /** Ambiance de la terre en cours (ou aucune) : la nappe change en fondu enchaîné ; `calm` la
   * retient (menus, pause). */
  ambience(biome: string | null, calm = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (biome !== this.ambName) {
      this.ambName = biome;
      const old = this.ambSrc;
      const og = this.ambGain;
      this.ambSrc = null;
      this.ambGain = null;
      if (old && og) {
        og.gain.setTargetAtTime(0, ctx.currentTime, 0.6);
        try {
          old.stop(ctx.currentTime + 3);
        } catch {
          /* déjà arrêtée */
        }
      }
      if (biome) void this.startBed(biome);
      this.eventT = {};
    }
    if (biome) this.loadEvents(biome);
    if (calm !== this.ambCalm) {
      this.ambCalm = calm;
      this.ambGain?.gain.setTargetAtTime(calm ? 0.35 : 1, ctx.currentTime, 0.3);
    }
  }

  private async startBed(biome: string): Promise<void> {
    const ctx = this.ctx!;
    let buf = this.beds.get(biome);
    if (!buf) {
      const url = SOUND_URLS['amb-' + biome];
      if (!url) return;
      try {
        buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      } catch {
        return;
      }
      this.beds.set(biome, buf);
      if (this.beds.size > BEDS_KEPT) this.beds.delete(this.beds.keys().next().value as string);
    }
    if (this.ambName !== biome || this.ambSrc) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(this.ambCalm ? 0.35 : 1, ctx.currentTime, 0.8);
    src.connect(g).connect(this.ambVol ?? this.master);
    // Chaque terre reprend sa nappe à un endroit différent.
    src.start(0, Math.random() * buf.duration);
    this.ambSrc = src;
    this.ambGain = g;
  }

  /** Sème les bruits ponctuels de la terre en cours, à gauche ou à droite, plus ou moins loin. */
  ambientTick(dt: number): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || !this.ambName || this.ambCalm) return;
    for (const [name, lo, hi, gain] of EVENTS[this.ambName] ?? []) {
      const t = (this.eventT[name] ??= lo + Math.random() * (hi - lo));
      this.eventT[name] = t - dt;
      if (this.eventT[name] > 0) continue;
      this.eventT[name] = lo + Math.random() * (hi - lo);
      this.playBuf(this.pick(name), gain * (0.5 + Math.random() * 0.5), (Math.random() * 2 - 1) * 0.85, 0.1, this.ambVol ?? undefined);
    }
  }

  /** Volumes de la musique, des effets et de l'ambiance (réglages), de 0 à 1. */
  setVolumes(music: number, sfx: number, amb = this.vol.amb): void {
    this.vol = { music, sfx, amb };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicVol?.gain.setTargetAtTime(music, t, 0.03);
    this.sfxVol?.gain.setTargetAtTime(sfx, t, 0.03);
    this.ambVol?.gain.setTargetAtTime(amb, t, 0.03);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, bus?: GainNode, at?: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = (at ?? ctx.currentTime) + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, delay = 0, q = 1, bus?: GainNode, at?: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = (at ?? ctx.currentTime) + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  /** Un bruitage ; `pan` le place à gauche ou à droite (−1 à 1), `gain` le dose. */
  sfx(name: Sfx, pan = 0, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || (this.hush && !UI_SFX.has(name))) return;
    const now = ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.035) return;
    this.last[name] = now;
    if (this.sample(name, pan, gain)) return;
    const r = () => 0.94 + Math.random() * 0.12;
    switch (name) {
      case 'slash':
        this.noise(0.11, 0.32, 'bandpass', 5200 * r(), 900, 0, 0.9);
        break;
      case 'slash3':
        this.noise(0.2, 0.42, 'bandpass', 6400, 500, 0, 0.8);
        this.tone('sawtooth', 300, 90, 0.16, 0.12);
        break;
      case 'hit':
        this.tone('square', 190 * r(), 70, 0.07, 0.22);
        this.noise(0.05, 0.22, 'highpass', 1800, 1800);
        break;
      case 'crit':
        this.tone('square', 240, 80, 0.1, 0.26);
        this.tone('triangle', 1320 * r(), 1980, 0.12, 0.2);
        this.noise(0.07, 0.25, 'highpass', 2500, 2500);
        break;
      case 'kill':
        this.tone('square', 520 * r(), 130, 0.14, 0.16);
        this.noise(0.12, 0.2, 'lowpass', 2400, 300);
        break;
      case 'dash':
        this.noise(0.18, 0.3, 'bandpass', 700, 3600, 0, 1.4);
        break;
      case 'hurt':
        this.tone('sawtooth', 220, 55, 0.26, 0.3);
        this.noise(0.14, 0.3, 'lowpass', 1400, 200);
        break;
      case 'special':
        this.tone('sawtooth', 260, 780, 0.12, 0.14);
        this.noise(0.16, 0.24, 'bandpass', 1200, 4200, 0, 1.2);
        break;
      case 'shoot':
        this.tone('square', 660 * r(), 330, 0.09, 0.08);
        break;
      case 'gun':
        // Claquement sec : souffle bref, puis un coup grave qui retombe.
        this.noise(0.05, 0.2, 'highpass', 2600 * r(), 900);
        this.tone('square', 310 * r(), 70, 0.06, 0.13);
        break;
      case 'ready':
        // L'Ultime est chargé : trois notes claires qui montent.
        [0, 4, 7].forEach((n, i) => this.tone('triangle', 880 * 2 ** (n / 12), 880 * 2 ** (n / 12), 0.14, 0.12, i * 0.06));
        break;
      case 'ult':
        // Mille Piments : un souffle qui gonfle, un accord qui éclate, un coup sourd.
        this.noise(0.5, 0.4, 'bandpass', 400, 4200, 0, 1.2);
        [0, 3, 7, 12].forEach((n, i) => this.tone('sawtooth', 220 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.5, 0.09, 0.05 + i * 0.03));
        this.tone('sine', 120, 40, 0.6, 0.5, 0.1);
        break;
      case 'blast':
        // Tromblon : une détonation grave et large.
        this.noise(0.18, 0.4, 'lowpass', 3200, 300);
        this.tone('square', 160 * r(), 45, 0.14, 0.2);
        break;
      case 'throw':
        // Kunaï : un sifflement bref.
        this.noise(0.09, 0.18, 'bandpass', 2600 * r(), 6400, 0, 2.2);
        break;
      case 'dodge':
        // Souffle qui monte et petite cloche claire : le temps se suspend.
        this.noise(0.16, 0.22, 'bandpass', 900, 5200, 0, 1.6);
        this.tone('triangle', 1175, 2350, 0.18, 0.13);
        this.tone('sine', 1760, 1760, 0.3, 0.08, 0.05);
        break;
      case 'empty':
        this.tone('square', 1500, 1200, 0.02, 0.06);
        break;
      case 'reload':
        this.tone('square', 900, 1300, 0.03, 0.07);
        this.tone('square', 1300, 1700, 0.03, 0.07, 0.07);
        break;
      case 'talk':
        this.tone('square', 420 * r(), 400, 0.025, 0.045);
        break;
      case 'impact':
        this.noise(0.35, 0.5, 'lowpass', 2600, 120);
        this.tone('sine', 150, 38, 0.4, 0.5);
        break;
      case 'hover':
        this.tone('triangle', 880, 990, 0.04, 0.1);
        break;
      case 'pick':
        [0, 4, 7, 12].forEach((n, i) => this.tone('triangle', 523.25 * 2 ** (n / 12), 523.25 * 2 ** (n / 12), 0.22, 0.2, i * 0.055));
        this.noise(0.3, 0.1, 'highpass', 6000, 9000, 0);
        break;
      case 'reroll':
        this.tone('triangle', 660, 440, 0.08, 0.14);
        this.tone('triangle', 550, 880, 0.1, 0.14, 0.07);
        break;
      case 'wave':
        this.tone('sine', 150, 42, 0.5, 0.6);
        this.noise(0.22, 0.26, 'lowpass', 900, 120);
        this.tone('sine', 150, 42, 0.4, 0.4, 0.2);
        break;
      case 'clear':
        [0, 3, 7, 12, 15].forEach((n, i) => this.tone('square', 440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.2, 0.1, i * 0.07));
        this.tone('triangle', 880, 880, 0.5, 0.14, 0.35);
        break;
      case 'boss':
        this.tone('sawtooth', 82, 55, 0.9, 0.3);
        this.tone('sawtooth', 87, 58, 0.9, 0.22);
        this.noise(0.8, 0.2, 'lowpass', 400, 80);
        break;
      case 'boom':
        this.tone('sine', 130, 34, 0.32, 0.5);
        this.noise(0.28, 0.4, 'lowpass', 2600, 160);
        break;
      case 'zap':
        this.tone('sawtooth', 1500 * r(), 240, 0.09, 0.1);
        this.noise(0.06, 0.14, 'highpass', 4200, 4200);
        break;
      case 'heal':
        this.tone('triangle', 660, 990, 0.14, 0.16);
        this.tone('triangle', 990, 1320, 0.16, 0.12, 0.08);
        break;
      case 'spawn':
        this.tone('sine', 190, 400, 0.2, 0.1);
        break;
      case 'shield':
        this.tone('triangle', 1180, 590, 0.24, 0.2);
        this.noise(0.12, 0.12, 'highpass', 5000, 5000);
        break;
      case 'parry':
        this.tone('triangle', 1700 * r(), 2300, 0.06, 0.12);
        break;
      case 'start':
        this.tone('sine', 110, 55, 0.6, 0.5);
        [0, 7, 12].forEach((n, i) => this.tone('triangle', 440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.3, 0.14, 0.05 + i * 0.09));
        break;
      case 'coin':
        this.tone('square', 990, 1320, 0.07, 0.1);
        this.tone('square', 1320, 1760, 0.1, 0.1, 0.06);
        break;
      case 'chest':
        [0, 4, 7, 12].forEach((n, i) => this.tone('triangle', 660 * 2 ** (n / 12), 660 * 2 ** (n / 12), 0.16, 0.16, i * 0.05));
        break;
      case 'break':
        this.noise(0.12, 0.3, 'bandpass', 1800, 500, 0, 1.2);
        break;
      case 'cut':
        this.noise(0.06, 0.16, 'highpass', 3000, 3000);
        break;
      case 'thrust':
        this.noise(0.14, 0.4, 'bandpass', 2400, 7000, 0, 1.1);
        break;
      case 'over':
        [12, 8, 7, 3, 0].forEach((n, i) => this.tone('square', 220 * 2 ** (n / 12), 220 * 2 ** (n / 12), 0.34, 0.12, i * 0.16));
        this.tone('sawtooth', 110, 41, 1.2, 0.2, 0.7);
        break;
    }
  }

  /** Signal d'une attaque ennemie qui s'annonce (façon Returnal) : on l'entend venir, et l'on
   * reconnaît sa sorte à l'oreille. `pan` le place (−1 à 1), `gain` le dose (distance, présence),
   * `boss` prend la variante grave des gardiens (la zone d'impact et la mine n'en ont pas). Un
   * même signal ne se répète pas plus d'une fois toutes les 0,12 s. Rend vrai s'il a joué. */
  cue(kind: Cue, pan = 0, gain = 1, boss = false): boolean {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.hush) return false;
    const name = boss && kind !== 'hazard' && kind !== 'mine' ? `cue-boss-${kind}` : `cue-${kind}`;
    const now = ctx.currentTime;
    if (now - (this.last[name] ?? -1) < (kind === 'mine' ? CUE_GAP_MINE : CUE_GAP)) return false;
    this.last[name] = now;
    this.cueCount[name] = (this.cueCount[name] ?? 0) + 1;
    const g = CUE_GAIN[kind] * gain * (boss ? 1.2 : 1);
    if (this.playBuf(this.pick(name), g, pan, 0.03)) return true;
    const f = CUE_TONE[kind] * (boss ? 2 / 3 : 1);
    this.tone('triangle', f, f * 1.5, kind === 'mine' ? 0.08 : 0.2, 0.25 * g);
    return true;
  }

  /** Compose une nouvelle mélodie (une par acte). */
  newMelody(seed: number): void {
    const rng = new Rng(seed * 7919 + 13);
    const rhythms = [
      [0, 3, 6, 8, 11, 14],
      [0, 4, 6, 8, 12],
      [0, 2, 4, 8, 10, 12, 14],
      [0, 6, 8, 14],
      [0, 3, 6, 10, 12],
    ];
    const mel = new Array<number>(128).fill(-1);
    let idx = 4;
    for (let bar = 0; bar < 4; bar++) {
      for (const s of rng.pick(rhythms)) {
        idx = Math.max(0, Math.min(SCALE.length - 1, idx + rng.int(-2, 2)));
        if (s === 0 && bar % 2 === 0) idx = rng.pick([2, 3, 5, 7]);
        mel[bar * 16 + s] = SCALE[idx];
      }
    }
    for (let i = 0; i < 64; i++) mel[64 + i] = mel[i];
    for (let s = 0; s < 16; s++) mel[112 + s] = -1;
    [0, 2, 4, 6, 8].forEach((s, i) => (mel[112 + s] = SCALE[Math.max(0, 8 - i * 2)]));
    this.melody = mel;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || this.mode === 'off' || !this.synth || ctx.state !== 'running') return;
    const bpm = this.mode === 'boss' ? 146 : this.mode === 'battle' ? 132 : 104;
    const spb = 60 / bpm / 4;
    if (this.nextT < ctx.currentTime - 0.3) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextT, spb);
      this.nextT += spb;
      this.step = (this.step + 1) % 128;
    }
  }

  private playStep(step: number, t: number, spb: number): void {
    const bar = step >> 4;
    const s = step & 15;
    const root = PROG[bar % 4];
    const third = MAJOR[bar % 4] ? 4 : 3;
    const m = this.musicBus;
    const f = (base: number, semi: number) => base * 2 ** (semi / 12);
    const fight = this.mode !== 'calm';

    if (fight) {
      if (s % 2 === 0) this.tone('triangle', f(110, root + (s % 8 === 6 ? 12 : 0)), f(110, root + (s % 8 === 6 ? 12 : 0)), spb * 1.8, 0.75, 0, m, t);
      const arp = [0, 7, 12, 12 + third][s % 4];
      this.tone('square', f(220, root + arp), f(220, root + arp), spb * 0.9, s % 2 ? 0.05 : 0.085, 0, m, t);
      const n = this.melody[step];
      if (n >= 0) {
        this.tone('square', f(440, n), f(440, n), spb * 2.6, 0.13, 0, m, t);
        this.tone('triangle', f(880, n), f(880, n), spb * 1.4, 0.1, 0, m, t);
      }
      const boss = this.mode === 'boss';
      if (s % 8 === 0 || (boss && s === 10) || (bar === 7 && s >= 12)) {
        this.tone('sine', 140, 44, 0.16, 0.9, 0, m, t);
        this.noise(0.04, 0.2, 'lowpass', 900, 200, 0, 1, m, t);
      }
      if (s % 8 === 4) this.noise(0.11, 0.34, 'bandpass', 1900, 1300, 0, 0.8, m, t);
      if (s % 2 === 0) this.noise(0.03, s % 4 === 2 ? 0.14 : 0.07, 'highpass', 7500, 7500, 0, 1, m, t);
    } else {
      if (s === 0) this.tone('triangle', f(110, root), f(110, root), spb * 14, 0.6, 0, m, t);
      if (s % 2 === 0) {
        const arp = [0, 7, 12, 12 + third, 19, 12 + third, 12, 7][(s / 2) % 8];
        this.tone('triangle', f(220, root + arp), f(220, root + arp), spb * 3, 0.2, 0, m, t);
      }
    }
  }
}
