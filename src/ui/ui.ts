// Interface : HUD laqué, bannières de vague, cartes d'épices, écrans titre / pause / fin.

import type { AudioSys } from '../core/audio';
import { LANG, reloadIn, T } from '../core/i18n';
import { PAD, type Input, type NavDir } from '../core/input';
import { DEFAULTS, saveSettings, type Settings } from '../core/settings';
import { MUTATIONS, roman } from '../game/director';
import { dojoOffer, offerDojo, startDojo } from '../game/dojo';
import { clock, loadWins } from '../game/finale';
import type { Game, HitKind } from '../game/game';
import { BOSSES } from '../game/bosses';
import { ART_SIZE, artUrl, type Illustration, FACE, PORTRAIT, portraitUrl, preloadPortraits, type Mood } from '../game/portrait';
import { LAST_WORDS } from '../game/story';
import { MELEE, RANGED } from '../game/arsenal';
import type { GameEvent } from '../game/game';
import { buyRoot, meta, rank, ROOTS, setLoadout, unlock, WEAPON_COST } from '../game/meta';
import { heatUnlocked } from '../game/scoville';
import { heatBestNote, heatBook, heatOver, heatTab, heatTitle } from './heat';
import { eliteBook } from '../game/elites';
import { RARITIES, UPGRADE_BY_ID, UPGRADES, type UpgradeDef } from '../game/upgrades';

export interface BannerOpts {
  kicker: string;
  title: string;
  kanji?: string;
  /** Portrait affiché au-dessus du titre (gardiens). */
  face?: HTMLCanvasElement;
  lines: string[];
  /** Mémoire du lieu ou parole du gardien, sous le titre. */
  quote?: string;
  kind: 'act' | 'wave' | 'boss' | 'clear';
}

export interface CineOpts {
  kicker?: string;
  text?: string[];
  credit?: [string, string];
  logo: boolean;
  /** Le tableau est un dialogue : la boîte à portraits remplace la narration. */
  talk?: boolean;
  /** Quelqu'un parle dans la boîte de texte, sans portrait : son nom, affiché en cartouche. */
  speaker?: string;
  index: number;
  count: number;
}

export interface TalkOpts {
  /** Cayenne parle (sinon : son interlocuteur). */
  hero: boolean;
  name: string;
  text: string;
  mood?: Mood;
  /** L'interlocuteur : son portrait en buste, ou à défaut la vignette tirée de son sprite. */
  portrait?: string | null;
  face?: HTMLCanvasElement | null;
}

/** Vitesse de la machine à écrire, en caractères par seconde. */
const TYPE_CPS = 42;

const TEMPLATE = `
<canvas id="game" tabindex="0" aria-label="${T('Cayenne — zone de jeu', 'Cayenne — game area')}"></canvas>
<div id="ui">
  <div id="hud" hidden>
    <div class="hud-row">
      <div class="vitals plate">
        <div class="portrait"><img id="portrait" alt="" draggable="false"></div>
        <div class="bars">
          <div class="who">Cayenne <span class="jp">カイエン</span></div>
          <div class="hp" id="hp"><i id="hp-lag"></i><i id="hp-fill"></i><span id="hp-text"></span></div>
          <div class="meters">
            <div class="pips" id="dash-pips" title="${T('Ruée', 'Dash')}"></div>
            <div class="spec" id="spec" title="${T('Arme de tir', 'Ranged weapon')}"><i id="spec-fill"></i><span id="spec-name">Akimbo</span></div>
            <div class="alt" id="alt" title="${T('Tir secondaire : E · Y', 'Alt-fire: E · Y')}"><i id="alt-fill"></i><span class="jp" id="alt-kanji">槍</span></div>
          </div>
          <div class="ult" id="ult" title="${T('Ultime : F · L1', 'Ultimate: F · L1')}"><i id="ult-fill"></i><span class="ult-name">${T('Ultime', 'Ultimate')}</span><kbd id="ult-key">F</kbd></div>
          <div class="adr" id="adr" title="${T('Adrénaline : trois ennemis abattus sans être touché, un niveau de plus', 'Adrenaline: every three kills without taking a hit, one more level')}"><span>${T('Adrénaline', 'Adrenaline')}</span><i></i><i></i><i></i><i></i><i></i></div>
        </div>
      </div>
      <div class="wave">
        <div class="wave-title plate"><span class="jp" id="act-kanji">翠</span><span id="wave-label">${T('Vague 1', 'Wave 1')}</span></div>
        <div class="wave-sub" id="wave-sub"></div>
        <div class="evo" id="evo"></div>
      </div>
      <div class="side">
        <div class="kills plate"><b id="kills">0</b> ${T('vaincus', 'slain')}</div>
        <div class="heat-chip" id="heat-chip" hidden></div>
        <div class="sys">
          <button id="btn-mute" type="button" class="sq" aria-label="${T('Couper ou rétablir le son', 'Mute or unmute sound')}" title="${T('Son (M)', 'Sound (M)')}">♪</button>
          <button id="btn-pause" type="button" class="sq" aria-label="Pause" title="${T('Pause (Échap)', 'Pause (Esc)')}">II</button>
        </div>
      </div>
    </div>
    <div class="powers" id="powers"></div>
    <div class="boss" id="boss" hidden>
      <div class="boss-name" id="boss-name"></div>
      <div class="boss-bar"><i id="boss-lag"></i><i id="boss-fill"></i></div>
    </div>
  </div>

  <div id="banner" hidden></div>

  <div id="touch" hidden>
    <div id="stick-zone"><div id="stick-base" hidden><div id="stick-knob"></div></div></div>
    <button id="t-special" type="button" class="tbtn" aria-label="${T('Akimbo : tirer', 'Akimbo: fire')}">Akimbo</button>
    <button id="t-dash" type="button" class="tbtn" aria-label="${T('Ruée', 'Dash')}">${T('Ruée', 'Dash')}</button>
    <button id="t-attack" type="button" class="tbtn big" aria-label="${T('Attaque', 'Attack')}">${T('Frappe', 'Attack')}</button>
    <button id="t-ult" type="button" class="tbtn" aria-label="${T('Ultime', 'Ultimate')}">${T('Ultime', 'Ult')}</button>
    <button id="t-alt" type="button" class="tbtn" aria-label="${T('Tir secondaire', 'Alt-fire')}"><span class="jp" id="t-alt-kanji">槍</span></button>
  </div>
  <div id="cutin" hidden aria-hidden="true">
    <div class="cut-band"></div>
    <img id="cutin-art" class="cut-art" alt="" draggable="false">
    <div class="cut-text"><span class="cut-kanji jp" id="cutin-kanji"></span><em id="cutin-kicker"></em><b id="cutin-title"></b></div>
  </div>
  <div id="toast" hidden></div>

  <section class="screen" id="title">
    <div class="title-block">
      <div class="logo-jp jp">カイエン</div>
      <h1 class="logo">Cayenne<span class="seal jp" aria-hidden="true">辛</span></h1>
      <p class="tagline">${T('Le monde des 1000 épices', 'The World of 1000 Spices')}</p>
    </div>
    <div class="title-foot">
      <div class="row">
        <button id="btn-start" type="button" class="btn primary">${T('Commencer', 'Start')}</button>
        <button id="btn-story" type="button" class="btn">${T('Histoire', 'Story')}</button>
        <button id="btn-dojo" type="button" class="btn">${T('Entraînement', 'Training')}</button>
        <button id="btn-settings" type="button" class="btn">${T('Réglages', 'Settings')}</button>
        <button id="btn-controls" type="button" class="btn">${T('Commandes', 'Controls')}</button>
        <button id="btn-garden" type="button" class="btn">${T('Jardin', 'Garden')} <span class="jp">種</span></button>
      </div>
      <div class="record" id="record" hidden></div>
      <button id="btn-heat" type="button" class="heat-btn" hidden></button>
      <div class="title-land" id="title-land" aria-hidden="true"></div>
    </div>
  </section>

  <section class="screen" id="cards" hidden>
    <div class="cards-head">
      <div class="kicker" id="cards-kicker"></div>
      <h2>${T('Choisissez une épice', 'Choose a spice')}</h2>
    </div>
    <div class="cards-row" id="cards-row"></div>
    <div class="cards-foot">
      <button id="btn-reroll" type="button" class="btn">${T('Relancer', 'Reroll')} <b id="reroll-n"></b></button>
      <span class="hint" id="cards-hint">${T('Touches <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> · <kbd>R</kbd> pour relancer', 'Keys <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> · <kbd>R</kbd> to reroll')}</span>
    </div>
  </section>

  <section class="screen" id="pause" hidden>
    <div class="panel with-art">
      <img class="art" data-art="repos" alt="" draggable="false">
      <h2>${T('Pause', 'Paused')}</h2>
      <div class="arsenal" id="pause-arsenal"></div>
      <div class="panel-cols">
        <div><h3>${T('Vos épices', 'Your spices')}</h3><ul class="list" id="pause-powers"></ul></div>
        <div><h3>${T('Évolutions ennemies', 'Enemy evolutions')}</h3><ul class="list" id="pause-evo"></ul></div>
      </div>
      <div class="row">
        <button id="btn-resume" type="button" class="btn primary">${T('Reprendre', 'Resume')}</button>
        <button id="btn-pause-settings" type="button" class="btn">${T('Réglages', 'Settings')}</button>
        <button id="btn-pause-controls" type="button" class="btn">${T('Commandes', 'Controls')}</button>
        <button id="btn-quit" type="button" class="btn">${T('Abandonner', 'Give up')}</button>
      </div>
    </div>
  </section>

  <section class="screen" id="event" hidden>
    <div class="panel event-panel">
      <div class="kicker" id="event-kicker"></div>
      <h2 id="event-title"></h2>
      <p class="event-text" id="event-text"></p>
      <div class="event-options" id="event-options"></div>
    </div>
  </section>

  <section class="screen" id="garden" hidden>
    <div class="panel garden-panel">
      <h2>${T('Le Jardin', 'The Garden')}</h2>
      <p class="garden-seeds"><span class="jp">種</span> <b id="garden-seeds">0</b> ${T('graines', 'seeds')}</p>
      <div class="ctl-tabs" role="tablist">
        <button type="button" class="btn ctl-tab garden-tab" data-gtab="roots" aria-selected="true">${T('Racines', 'Roots')}</button>
        <button type="button" class="btn ctl-tab garden-tab" data-gtab="arms" aria-selected="false">${T('Arsenal', 'Arsenal')}</button>
        <button type="button" class="btn ctl-tab garden-tab" data-gtab="spices" aria-selected="false">${T('Semis', 'Seedlings')}</button>
        <button type="button" class="btn ctl-tab garden-tab" data-gtab="book" aria-selected="false">${T('Carnet', 'Journal')}</button>
        <button type="button" class="btn ctl-tab garden-tab" data-gtab="heat" aria-selected="false" hidden>${T('Piquant', 'Heat')} <span class="jp">辛</span></button>
      </div>
      <div class="garden-list" id="garden-list"></div>
      <button id="btn-garden-back" type="button" class="btn primary">${T('Retour', 'Back')}</button>
    </div>
  </section>

  <section class="screen" id="controls-screen" hidden>
    <div class="panel controls-panel">
      <h2>${T('Commandes', 'Controls')}</h2>
      <div class="ctl-tabs" role="tablist">
        <button type="button" class="btn ctl-tab" data-tab="keys" aria-selected="true">${T('Clavier · souris', 'Keyboard · mouse')}</button>
        <button type="button" class="btn ctl-tab" data-tab="pad" aria-selected="false">${T('Manette', 'Controller')}</button>
        <button type="button" class="btn ctl-tab" data-tab="touch" aria-selected="false">${T('Tactile', 'Touch')}</button>
      </div>
      <dl class="ctl-list" data-panel="keys" id="controls">
        <div><dt>${T('Se déplacer', 'Move')}</dt><dd>${T('<kbd>ZQSD</kbd> ou <kbd>WASD</kbd>, flèches', '<kbd>WASD</kbd> or <kbd>ZQSD</kbd>, arrow keys')}</dd></div>
        <div><dt>${T('Viser', 'Aim')}</dt><dd>${T('souris', 'mouse')}</dd></div>
        <div><dt>${T('Frapper (trois coups)', 'Attack (three-hit combo)')}</dt><dd><kbd>${T('Clic gauche', 'Left click')}</kbd> · <kbd>J</kbd></dd></div>
        <div><dt>${T('Coup chargé', 'Charged attack')}</dt><dd>${T('maintenir Frappe, relâcher', 'hold Attack, release')}</dd></div>
        <div><dt>${T('Tirer (maintenir)', 'Fire (hold)')}</dt><dd><kbd>${T('Clic droit', 'Right click')}</kbd> · <kbd>K</kbd></dd></div>
        <div><dt>${T('Tir secondaire', 'Alt-fire')}</dt><dd><kbd>E</kbd> · <kbd>O</kbd> · <kbd>${T('Clic molette', 'Middle click')}</kbd></dd></div>
        <div><dt>${T('Ruée', 'Dash')}</dt><dd><kbd>${T('Espace', 'Space')}</kbd> · <kbd>${T('Maj', 'Shift')}</kbd> · <kbd>L</kbd></dd></div>
        <div><dt>${T('Ultime (jauge pleine)', 'Ultimate (full gauge)')}</dt><dd><kbd>F</kbd> · <kbd>I</kbd></dd></div>
        <div><dt>${T('Cartes', 'Cards')}</dt><dd><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> · <kbd>R</kbd> ${T('relance', 'reroll')}</dd></div>
        <div><dt>${T('Pause · son', 'Pause · sound')}</dt><dd><kbd>${T('Échap', 'Esc')}</kbd> · <kbd>M</kbd></dd></div>
      </dl>
      <dl class="ctl-list" data-panel="pad" hidden>
        <div><dt>${T('Se déplacer', 'Move')}</dt><dd>${T('stick gauche · croix', 'left stick · D-pad')}</dd></div>
        <div><dt>${T('Viser', 'Aim')}</dt><dd>${T('stick droit', 'right stick')}</dd></div>
        <div><dt>${T('Tirer (maintenir)', 'Fire (hold)')}</dt><dd><kbd>R2</kbd></dd></div>
        <div><dt>${T('Tir secondaire', 'Alt-fire')}</dt><dd><kbd>Y</kbd></dd></div>
        <div><dt>${T('Frapper', 'Attack')}</dt><dd><kbd>X</kbd> · <kbd>L2</kbd></dd></div>
        <div><dt>${T('Coup chargé', 'Charged attack')}</dt><dd>${T('maintenir <kbd>X</kbd>, relâcher', 'hold <kbd>X</kbd>, release')}</dd></div>
        <div><dt>${T('Ruée', 'Dash')}</dt><dd><kbd>A</kbd> · <kbd>R1</kbd></dd></div>
        <div><dt>${T('Ultime', 'Ultimate')}</dt><dd><kbd>L1</kbd></dd></div>
        <div><dt>Menus</dt><dd>${T('croix · <kbd>A</kbd> valider · <kbd>B</kbd> retour · <kbd>Y</kbd> relance', 'D-pad · <kbd>A</kbd> confirm · <kbd>B</kbd> back · <kbd>Y</kbd> reroll')}</dd></div>
        <div><dt>${T('Pause · passer', 'Pause · skip')}</dt><dd><kbd>Start</kbd></dd></div>
      </dl>
      <dl class="ctl-list" data-panel="touch" hidden>
        <div><dt>${T('Se déplacer', 'Move')}</dt><dd>${T("glisser à gauche de l'écran", 'drag on the left side of the screen')}</dd></div>
        <div><dt>${T('Viser', 'Aim')}</dt><dd>${T('automatique', 'automatic')}</dd></div>
        <div><dt>${T('Frapper · tirer', 'Attack · fire')}</dt><dd>${T('boutons Frappe · Akimbo (maintenir)', 'Attack · Akimbo buttons (hold)')}</dd></div>
        <div><dt>${T('Ruée', 'Dash')}</dt><dd>${T('bouton Ruée', 'Dash button')}</dd></div>
        <div><dt>${T('Coup chargé', 'Charged attack')}</dt><dd>${T('maintenir Frappe, relâcher', 'hold Attack, release')}</dd></div>
        <div><dt>${T('Tir secondaire', 'Alt-fire')}</dt><dd>${T('bouton au kanji, au-dessus d’Akimbo', 'kanji button, above Akimbo')}</dd></div>
        <div><dt>${T('Ultime', 'Ultimate')}</dt><dd>${T('bouton Ultime, quand il apparaît', 'Ult button, once it appears')}</dd></div>
      </dl>
      <p class="controls-touch" id="controls-touch" hidden></p>
      <ul class="ctl-rules">
        <li>${T('<b>Estocade</b> : frapper pendant la ruée.', '<b>Lunge</b>: attack while dashing.')}</li>
        <li>${T('<b>Esquive parfaite</b> : une ruée au moment où une balle, un rayon, un coup ou une onde de choc allait toucher ralentit le temps ; le coup suivant est une riposte.', '<b>Perfect dodge</b>: dash just as a bullet, beam, blow or shockwave is about to hit and time slows down; your next attack is a riposte.')}</li>
        <li>${T("<b>Ondes de choc</b> : les anneaux rouges au sol se franchissent d'une ruée, ou par leur brèche.", '<b>Shockwaves</b>: cross the red rings on the ground with a dash, or slip through their gap.')}</li>
        <li>${T('<b>Rechargement parfait</b> : chargeur vide, une barre apparaît au-dessus de Cayenne ; appuyez de nouveau sur Tirer quand le curseur traverse la zone dorée : chargeur plein aussitôt et tirs renforcés quatre secondes. Un seul essai.', '<b>Perfect reload</b>: when the magazine runs dry, a bar appears above Cayenne; press Fire again as the cursor crosses the golden zone for an instant full reload and stronger shots for four seconds. One try only.')}</li>
        <li>${T('<b>Tir secondaire</b> : chaque arme de tir a le sien, sur une recharge de quelques secondes (lance de braise, plomb incendiaire, éventail de kunaï).', '<b>Alt-fire</b>: every ranged weapon has its own, on a few seconds’ cooldown (ember lance, incendiary slug, blade fan).')}</li>
        <li>${T('<b>Coup chargé</b> : maintenez Frappe après un coup ; quand la lame brille et que l’arc doré se referme, relâchez. Iaï du katana, tourbillon du naginata, fente du sol du kanabō : il perce l’armure et tranche tous les projectiles, grosses orbes et mines comprises. Cayenne est ralenti pendant la charge.', '<b>Charged attack</b>: keep holding Attack after a swing; once the blade shines and the golden arc closes, release. Katana Iai Strike, naginata Whirlwind, kanabō Earthsplitter: it pierces armor and cuts every projectile, big orbs and mines included. Cayenne slows down while charging.')}</li>
        <li>${T('<b>Parade</b> : la lame tranche les petits projectiles et nourrit l’Ultime ; grosses orbes et mines lui résistent, il faut les esquiver.', '<b>Parry</b>: the blade cuts small projectiles and feeds the Ultimate; big orbs and mines resist it, so dodge them.')}</li>
        <li>${T('<b>Adrénaline</b> : tous les trois ennemis abattus sans être touché, un niveau de plus (cinq au plus) ; tout est perdu au premier coup reçu.', "<b>Adrenaline</b>: every three kills without taking a hit, one more level (five at most); it's all lost the moment you get hit.")}</li>
        <li>${T('<b>Entraînement</b> : le bouton de l’écran titre enseigne ces gestes un à un, dans la Forêt de Jade.', '<b>Training</b>: the title screen button teaches these moves one at a time, in the Jade Forest.')}</li>
      </ul>
      <div class="row"><button id="btn-controls-back" type="button" class="btn primary">${T('Retour', 'Back')}</button></div>
    </div>
  </section>

  <section class="screen" id="settings" hidden>
    <div class="panel with-art">
      <img class="art" data-art="repos" alt="" draggable="false">
      <h2>${T('Réglages', 'Settings')}</h2>
      <div class="set-list" id="set-list"></div>
      <p class="set-note" id="set-pad">${T('Aucune manette détectée : branchez-la et appuyez sur un bouton.', 'No controller detected: plug one in and press a button.')}</p>
      <div class="row">
        <button id="btn-settings-back" type="button" class="btn primary">${T('Retour', 'Back')}</button>
        <button id="btn-settings-reset" type="button" class="btn">${T('Par défaut', 'Defaults')}</button>
      </div>
    </div>
  </section>

  <section class="screen" id="over" hidden>
    <div class="panel">
      <div class="over-head">
        <img id="over-face" class="over-face" data-art="defaite" alt="" draggable="false">
        <p class="over-words" id="over-words"></p>
      </div>
      <div class="kicker" id="over-kicker"></div>
      <h2 id="over-title">${T('Braises éteintes', 'Embers Gone Cold')}</h2>
      <p class="over-lore" id="over-lore"></p>
      <p class="over-cause" id="over-cause" hidden></p>
      <div class="stats">
        <div><b id="over-wave">0</b><span>${T('vague atteinte', 'wave reached')}</span></div>
        <div><b id="over-kills">0</b><span>${T('ennemis vaincus', 'enemies slain')}</span></div>
        <div><b id="over-spices">0</b><span>${T('épices réunies', 'spices gathered')}</span></div>
        <div><b id="over-seeds">0</b><span>${T('graines récoltées', 'seeds harvested')}</span></div>
      </div>
      <p class="over-heat" id="over-heat" hidden></p>
      <div class="powers static" id="over-powers"></div>
      <div class="row">
        <button id="btn-retry" type="button" class="btn primary">${T('Rejouer', 'Play again')}</button>
        <button id="btn-title" type="button" class="btn">${T('Écran titre', 'Title screen')}</button>
        <button id="btn-echo" type="button" class="btn primary">${T('Continuer dans l’Écho', 'Continue into the Echo')}</button>
        <button id="btn-won-garden" type="button" class="btn">${T('Revenir au Jardin', 'Back to the Garden')}</button>
      </div>
    </div>
  </section>

  <section id="cine" hidden>
    <div class="cine-bar"></div>
    <div class="cine-credit" id="cine-credit" hidden><span class="role" id="cine-role"></span><span class="names" id="cine-names"></span></div>
    <div class="cine-logo" id="cine-logo" hidden>
      <div class="logo-jp jp">カイエン</div>
      <div class="logo">Cayenne<span class="seal jp" aria-hidden="true">辛</span></div>
      <p class="tagline">${T('Une épice par victoire.', 'A spice for every victory.')}</p>
    </div>
    <div class="cine-stamp" id="cine-stamp" hidden><span class="jp" id="cine-stamp-kanji" aria-hidden="true"></span><b id="cine-stamp-text"></b></div>
    <div class="cine-caption">
      <i id="cine-progress"></i>
      <div class="kicker" id="cine-kicker" hidden></div>
      <div class="cine-text" id="cine-text"></div>
      <i class="cine-next" aria-hidden="true"></i>
    </div>
    <button id="btn-skip" type="button" class="cine-skip">${T('Passer <kbd>Échap</kbd>', 'Skip <kbd>Esc</kbd>')}</button>
  </section>

  <div id="bars" aria-hidden="true"><i></i><i></i></div>
  <section id="talk" hidden>
    <div class="talk-stage">
      <img id="talk-hero" class="talk-face hero" alt="Cayenne" draggable="false">
      <img id="talk-bust" class="talk-face bust" alt="" draggable="false" hidden>
      <canvas id="talk-other" class="talk-face other" width="38" height="38"></canvas>
    </div>
    <div class="talk-box">
      <div class="talk-name" id="talk-name"></div>
      <div class="talk-text" id="talk-text"></div>
      <i class="cine-next" aria-hidden="true"></i>
    </div>
    <button id="btn-talk-skip" type="button" class="cine-skip">${T('Passer <kbd>Échap</kbd>', 'Skip <kbd>Esc</kbd>')}</button>
  </section>
  <div id="speed" aria-hidden="true"></div>

  <div id="vfx"></div>
  <div id="fade"></div>
</div>`;

export class UI {
  private game!: Game;
  private audio!: AudioSys;
  private input!: Input;
  private root: HTMLElement;
  private cache: Record<string, string> = {};
  private stampTimer = 0;
  private bannerTimer = 0;
  private hpLag = 1;
  private bossLag = 1;
  private cardsLocked = false;
  /** Lignes de narration en cours et nombre de caractères déjà révélés. */
  private typed: { on: HTMLElement; off: HTMLElement; full: string }[] = [];
  private typeN = 0;
  private typeLen = 0;
  /** La réplique en cours est « parlée » : un petit bip accompagne les lettres. */
  private voiced = false;
  private heroMood: Mood = 'calm';
  /** Écran sous les réglages (on y revient en les fermant). */
  private settingsFrom: 'title' | 'pause' | null = null;
  private controlsFrom: 'title' | 'pause' | null = null;
  private cutTimer = 0;
  private toastTimer = 0;
  /** Portrait du HUD : grimace après un coup, sourire après un soin (jusqu'à cette heure). */
  private ouchUntil = 0;
  private smileUntil = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = TEMPLATE;
    window.addEventListener('resize', () => this.layoutCards());
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>('#' + id)!;
  }

  bind(game: Game, input: Input, audio: AudioSys): void {
    this.game = game;
    this.input = input;
    this.audio = audio;
    this.$<HTMLImageElement>('portrait').src = portraitUrl('calm');
    this.pixel(game.r.scale, game.r.dpr);

    const click = (id: string, f: () => void) =>
      this.$(id).addEventListener('click', (e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).blur();
        f();
      });
    click('btn-start', () => this.start());
    click('btn-story', () => this.story());
    click('btn-dojo', () => this.dojo());
    this.$('cine').addEventListener('click', () => game.storyAdvance());
    this.$('talk').addEventListener('click', () => (game.state === 'cine' ? game.storyAdvance() : game.talkAdvance()));
    this.$('btn-talk-skip').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      game.talkSkip();
    });
    preloadPortraits();
    this.$('btn-skip').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      game.storySkip();
    });
    // Après une épreuve, « Rejouer » relance le même gardien.
    click('btn-retry', () => {
      const trial = this.game.trial;
      if (trial && this.game.state === 'over') {
        this.audio.init();
        this.game.startTrial(trial);
      } else this.start();
    });
    click('btn-title', () => game.toTitle());
    click('btn-echo', () => game.continueEcho());
    click('btn-won-garden', () => {
      game.toTitle();
      this.openGarden();
    });
    click('btn-resume', () => game.togglePause());
    click('btn-quit', () => game.toTitle());
    click('btn-pause', () => game.togglePause());
    click('btn-mute', () => this.setMuted(audio.toggleMute()));
    click('btn-reroll', () => game.reroll());
    click('btn-settings', () => this.openSettings('title'));
    click('btn-controls', () => this.openControls('title'));
    click('btn-garden', () => this.openGarden());
    click('btn-heat', () => this.openGarden('heat'));
    click('btn-garden-back', () => this.closeGarden());
    for (const b of this.root.querySelectorAll<HTMLElement>('.garden-tab')) b.addEventListener('click', () => this.buildGarden(b.dataset.gtab as GardenTab));
    click('btn-pause-controls', () => this.openControls('pause'));
    click('btn-controls-back', () => this.closeControls());
    for (const b of this.root.querySelectorAll<HTMLElement>('.ctl-tab[data-tab]')) b.addEventListener('click', () => this.showTab(b.dataset.tab!));
    click('btn-pause-settings', () => this.openSettings('pause'));
    click('btn-settings-back', () => this.closeSettings());
    click('btn-settings-reset', () => {
      game.applySettings({ ...DEFAULTS });
      this.buildSettings();
    });
    // Illustrations en pied : chacune à sa taille, en pixels du dessin (voir fitFaces).
    for (const img of this.root.querySelectorAll<HTMLImageElement>('img[data-art]')) {
      const name = img.dataset.art as Illustration;
      img.src = artUrl(name);
      img.style.setProperty('--w', String(ART_SIZE[name][0]));
      img.style.setProperty('--h', String(ART_SIZE[name][1]));
    }

    input.attachTouch(this.$('stick-zone'), this.$('stick-knob'), this.$('stick-base'), this.$('t-attack'), this.$('t-dash'), this.$('t-special'), this.$('t-ult'), this.$('t-alt'));
    if (window.matchMedia?.('(pointer: coarse)').matches) this.enableTouch();
  }

  private enableTouch(): void {
    if (this.cache.touch) return;
    this.cache.touch = '1';
    this.root.classList.add('touch');
    this.$('touch').hidden = this.game.state !== 'play';
    this.showTab('touch');
    this.$('cards-hint').hidden = true;
  }

  /** Lance une partie (premier geste utilisateur : on peut ouvrir le son). */
  start(): void {
    const g = this.game;
    const st = g.state;
    if ((st !== 'title' && st !== 'over') || g.opening) return;
    this.audio.init();
    // La toute première partie s'ouvre sur la cinématique d'histoire, puis propose l'entraînement.
    const run = (): void => (st === 'title' && dojoOffer(g) ? offerDojo(g) : g.newRun());
    if (st === 'title' && g.storyPending) g.playOpening(run);
    else run();
  }

  /** Lance l'entraînement depuis l'écran titre ; il y revient à la fin. */
  dojo(): void {
    const g = this.game;
    if (g.state !== 'title' || g.opening) return;
    this.audio.init();
    startDojo(g, () => g.toTitle());
  }

  /** Rejoue le prologue et le générique depuis l'écran titre. */
  story(): void {
    const g = this.game;
    if (g.state !== 'title' || g.opening) return;
    this.audio.init();
    g.playOpening(() => g.toTitle());
  }

  setMuted(m: boolean): void {
    const b = this.$('btn-mute');
    b.classList.toggle('off', m);
    b.setAttribute('aria-pressed', String(m));
  }

  /** Affiche l'écran demandé et masque les autres. */
  screen(name: 'title' | 'play' | 'cards' | 'pause' | 'over' | 'cine' | 'talk' | 'settings' | 'controls' | 'event' | 'garden'): void {
    for (const id of ['title', 'cards', 'pause', 'over', 'cine', 'settings', 'controls-screen', 'event', 'garden']) this.$(id).hidden = id !== (name === 'controls' ? 'controls-screen' : name);
    if (name !== 'settings') this.settingsFrom = null;
    if (name !== 'controls') this.controlsFrom = null;
    if (name !== 'garden') this.gardenOpen = false;
    this.$('hud').hidden = name === 'title' || name === 'cine' || name === 'garden' || ((name === 'settings' || name === 'controls') && this.game?.state === 'title');
    if (name === 'cine' || name === 'talk') this.$('banner').hidden = true;
    // Le dialogue garde sa boîte fermée tant qu'aucune réplique n'est posée.
    const talk = this.$('talk');
    talk.hidden = name !== 'talk';
    talk.classList.toggle('pending', name === 'talk');
    talk.classList.toggle('solo', name === 'talk');
    this.$('touch').hidden = !(this.cache.touch && name === 'play');
    this.root.classList.toggle('playing', name === 'play');
    this.fitFaces();
  }

  showTitle(best: { wave: number; kills: number }): void {
    this.screen('title');
    this.$('banner').hidden = true;
    const rec = this.$('record');
    rec.hidden = best.wave <= 0;
    rec.textContent = T(`Record · vague ${best.wave} · ${best.kills} vaincus`, `Best · wave ${best.wave} · ${best.kills} slain`);
    // La Fadeur vaincue : une petite fleur, le nombre de victoires et le meilleur temps.
    const won = loadWins();
    if (won.n > 0) {
      if (rec.hidden) rec.textContent = '';
      rec.hidden = false;
      const flower = document.createElement('span');
      flower.className = 'won';
      flower.innerHTML = `${rec.textContent ? ' · ' : ''}<span class="jp" aria-hidden="true">花</span> ${T(`Fadeur vaincue ×${won.n}`, `Blandness defeated ×${won.n}`)}${won.best > 0 ? ` · ${clock(won.best)}` : ''}${heatBestNote()}`;
      rec.append(flower);
    }
    // L'échelle de Scoville, ouverte par la victoire : le piquant choisi, et le chemin du Jardin.
    const heat = this.$('btn-heat');
    heat.hidden = !heatUnlocked();
    heat.innerHTML = heatTitle();
    this.$('btn-start').focus({ preventScroll: true });
  }

  /** Écran d'accueil : le nom de la terre que Cayenne traverse. */
  titleLand(name: string, kanji: string): void {
    const el = this.$('title-land');
    el.innerHTML = `<span class="jp">${kanji}</span> ${name}`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  // ── Bannières ─────────────────────────────────────────────────────────────

  banner(o: BannerOpts): void {
    const el = this.$('banner');
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    el.className = 'k-' + o.kind;
    el.innerHTML =
      (o.kanji ? `<div class="b-kanji jp" aria-hidden="true">${esc(o.kanji)}</div>` : '') +
      `<div class="b-kicker">${esc(o.kicker)}</div><div class="b-title">${esc(o.title)}</div>` +
      (o.quote ? `<div class="b-quote">${esc(o.quote)}</div>` : '') +
      o.lines.map((l) => `<div class="b-line">${esc(l)}</div>`).join('');
    if (o.face) {
      const c = document.createElement('canvas');
      c.className = 'b-face';
      c.width = o.face.width;
      c.height = o.face.height;
      c.getContext('2d')!.drawImage(o.face, 0, 0);
      el.prepend(c);
    }
    el.hidden = false;
    const dur = o.kind === 'act' ? 3600 : o.kind === 'clear' ? 1500 : o.quote ? 3400 : 2500;
    el.style.setProperty('--dur', dur + 'ms');
    void el.offsetWidth; // relance l'animation
    el.classList.add('show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (el.hidden = true), dur);
  }

  /** Retire la bannière sans attendre la fin de son animation (changement de tableau). */
  bannerOff(): void {
    window.clearTimeout(this.bannerTimer);
    this.$('banner').hidden = true;
  }

  // ── Cartes ────────────────────────────────────────────────────────────────

  private iconCanvas(def: UpgradeDef): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 14;
    c.height = 14;
    c.getContext('2d')!.drawImage(this.game.art.icon(def.icon, def.cols), 0, 0);
    return c;
  }

  showCards(g: Game, choices: UpgradeDef[]): void {
    this.screen('cards');
    this.cardsLocked = false;
    this.$('cards-kicker').textContent = g.director.isBossWave()
      ? T(`Gardien vaincu · vague ${g.director.wave}`, `Guardian defeated · wave ${g.director.wave}`)
      : T(`Vague ${g.director.wave} terminée`, `Wave ${g.director.wave} cleared`);
    const row = this.$('cards-row');
    row.innerHTML = '';
    choices.forEach((def, i) => {
      const cur = g.player.powers[def.id] ?? 0;
      const lvl = cur + 1;
      const rar = RARITIES[def.rarity];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `card r-${rar.key}`;
      b.style.setProperty('--d', String(i));
      b.style.setProperty('--tilt', `${(i - 1) * 5}deg`);
      const pips = def.max <= 8 ? Array.from({ length: def.max }, (_, k) => `<i class="${k < lvl ? 'on' : ''}"></i>`).join('') : '';
      b.innerHTML = `
        <span class="c-top"><span class="c-rar">${def.weapon ? T('Arme', 'Weapon') : rar.name}</span><span class="c-seal jp" aria-hidden="true">${def.kanji}</span></span>
        <span class="c-art"><span class="c-kanji jp" aria-hidden="true">${def.kanji}</span></span>
        <span class="c-text">
          <span class="c-name">${def.name}</span>
          <span class="c-title">${def.title}${cur > 0 ? T(` · niv. ${lvl}`, ` · lv. ${lvl}`) : ''}</span>
          <span class="c-desc">${def.desc(lvl)}</span>
        </span>
        <span class="c-foot"><span class="c-pips">${pips}</span><kbd>${i + 1}</kbd></span>`;
      b.querySelector('.c-art')!.appendChild(this.iconCanvas(def));
      b.setAttribute('aria-label', `${def.name}, ${rar.name}. ${def.title}. ${def.desc(lvl)}`);
      b.addEventListener('click', () => !this.cardsLocked && g.pick(i));
      b.addEventListener('pointerenter', () => !this.cardsLocked && this.audio.sfx('hover'));
      row.appendChild(b);
    });
    const re = this.$<HTMLButtonElement>('btn-reroll');
    this.$('reroll-n').textContent = `(${g.rerolls})`;
    re.disabled = g.rerolls <= 0;
    this.layoutCards();
  }

  /** Anime le choix puis rend la main au jeu. */
  closeCards(i: number, done: () => void): void {
    this.cardsLocked = true;
    const cards = [...this.$('cards-row').children] as HTMLElement[];
    cards.forEach((c, k) => c.classList.add(k === i ? 'chosen' : 'gone'));
    window.setTimeout(done, 480);
  }

  /** Adapte la rangée de cartes à la place disponible (rangée, ou pile en portrait). */
  private layoutCards(): void {
    const row = this.root.querySelector<HTMLElement>('#cards-row');
    const scr = this.root.querySelector<HTMLElement>('#cards');
    if (!row || !scr || scr.hidden) return;
    const w = scr.clientWidth - 32;
    const h = scr.clientHeight;
    const stack = w < 560 && h > w;
    row.classList.toggle('stack', stack);
    const z = stack ? Math.min(1, w / 340, (h - 170) / 372) : Math.min(1.15, w / 720, (h - 150) / 340);
    row.style.setProperty('zoom', String(Math.max(0.4, z)));
  }

  // ── Écrans ────────────────────────────────────────────────────────────────

  private powerChip(def: UpgradeDef, lvl: number): HTMLElement {
    const el = document.createElement('div');
    el.className = `chip r-${RARITIES[def.rarity].key}`;
    el.title = `${def.name} — ${def.title}${lvl > 1 ? ' ' + roman(lvl) : ''}`;
    el.appendChild(this.iconCanvas(def));
    if (lvl > 1) {
      const n = document.createElement('b');
      n.textContent = String(lvl);
      el.appendChild(n);
    }
    return el;
  }

  /** Rafraîchit la rangée d'épices acquises. */
  powers(g: Game): void {
    const el = this.$('powers');
    el.innerHTML = '';
    for (const [id, lvl] of Object.entries(g.player.powers)) el.appendChild(this.powerChip(UPGRADE_BY_ID[id], lvl));
  }

  showPause(g: Game): void {
    this.screen('pause');
    const ars = this.$('pause-arsenal');
    ars.innerHTML = '';
    for (const id of [g.player.melee.id, g.player.ranged.id]) {
      const def = UPGRADE_BY_ID['arme:' + id];
      const d = document.createElement('div');
      d.appendChild(this.powerChip(def, 1));
      const t = document.createElement('span');
      t.innerHTML = `<em>${def.title}</em><b>${def.name}</b>`;
      d.appendChild(t);
      ars.appendChild(d);
    }
    const ul = this.$('pause-powers');
    ul.innerHTML = '';
    const owned = Object.entries(g.player.powers);
    if (!owned.length) ul.innerHTML = `<li class="empty">${T("Aucune pour l'instant : terminez une vague.", 'None yet: clear a wave.')}</li>`;
    for (const [id, lvl] of owned) {
      const def = UPGRADE_BY_ID[id];
      const li = document.createElement('li');
      li.appendChild(this.powerChip(def, lvl));
      const t = document.createElement('div');
      t.innerHTML = `<b>${def.name}</b> <em>${def.title}${lvl > 1 ? ' ' + roman(lvl) : ''}</em><br><span>${def.desc(lvl)}</span>`;
      li.appendChild(t);
      ul.appendChild(li);
    }
    const ev = this.$('pause-evo');
    ev.innerHTML = '';
    const muts = MUTATIONS.filter((m) => g.director.level(m.id) > 0);
    if (!muts.length) ev.innerHTML = `<li class="empty">${T("Les ennemis n'ont pas encore évolué.", "The enemies haven't evolved yet.")}</li>`;
    for (const m of muts) {
      const l = g.director.level(m.id);
      const li = document.createElement('li');
      li.innerHTML = `<div><b>${m.name} ${roman(l)}</b><br><span>${m.text(l)}</span></div>`;
      ev.appendChild(li);
    }
    this.$('btn-resume').focus({ preventScroll: true });
  }

  showOver(g: Game, record: boolean): void {
    if (g.state !== 'over') return;
    this.screen('over');
    this.$('over').classList.remove('won');
    this.$('over-title').textContent = T('Braises éteintes', 'Embers Gone Cold');
    this.$<HTMLImageElement>('over-face').src = artUrl('defaite');
    this.$('over-kicker').textContent = g.trial ? T(`Épreuve · ${BOSSES[g.trial]?.name ?? ''}`, `Trial · ${BOSSES[g.trial]?.name ?? ''}`) : record ? T('Nouveau record', 'New best') : g.world.biome.name;
    // Le coup fatal : qui, quoi, et comment l'éviter la prochaine fois.
    const cause = this.$('over-cause');
    const hit = g.lastHit;
    cause.hidden = !hit;
    cause.textContent = '';
    if (hit) {
      const [what, tip] = HIT_TEXT[hit.kind];
      const b = document.createElement('b');
      b.textContent = T('Coup fatal', 'Final blow');
      const tipEl = document.createElement('span');
      tipEl.className = 'over-tip';
      tipEl.textContent = tip;
      cause.append(b, ` · ${hit.name ? `${hit.name} — ` : ''}${what} (${hit.dmg})`, tipEl);
    }
    const [words, mood] = LAST_WORDS[(g.kills + g.director.wave) % LAST_WORDS.length];
    void mood;
    this.$('over-words').textContent = T(`« ${words} »`, `“${words}”`);
    const freed = g.guardiansBeaten;
    this.$('over-lore').textContent =
      (freed > 0
        ? T(`${freed} gardien${freed > 1 ? 's' : ''} délivré${freed > 1 ? 's' : ''}. `, `${freed} guardian${freed > 1 ? 's' : ''} freed. `)
        : T('La Fadeur garde ses terres. ', 'The Blandness still holds its lands. ')) + T('Mais une graine de piment repousse toujours.', 'But a pepper seed always sprouts again.');
    this.$('over-wave').textContent = String(g.director.wave);
    this.$('over-seeds').textContent = `+${g.lastHarvest}`;
    this.$('over-kills').textContent = String(g.kills);
    const owned = Object.entries(g.player.powers);
    this.$('over-spices').textContent = String(owned.reduce((a, [, l]) => a + l, 0));
    const el = this.$('over-powers');
    el.innerHTML = '';
    for (const [id, lvl] of owned) el.appendChild(this.powerChip(UPGRADE_BY_ID[id], lvl));
    this.overHeat(g);
    this.$('btn-retry').focus({ preventScroll: true });
  }

  /** Bilan de la victoire sur la Fadeur (même panneau que la défaite, en couleurs) : la partie,
   * son temps, et la suite — continuer dans l'Écho ou revenir au Jardin. */
  showVictory(g: Game, o: { time: string; best: string; n: number; newBest: boolean }): void {
    this.screen('over');
    this.$('over').classList.add('won');
    this.$('over-cause').hidden = true;
    this.$<HTMLImageElement>('over-face').src = artUrl('repos');
    this.$('over-words').textContent = T('« Bon ! Qui met la table ? »', '“Right! Who’s setting the table?”');
    this.$('over-kicker').textContent = o.newBest ? T('Nouveau meilleur temps', 'New best time') : T(`Victoire n° ${o.n}`, `Victory #${o.n}`);
    this.$('over-title').textContent = T('La Fadeur est vaincue', 'The Blandness Is Defeated');
    this.$('over-lore').textContent = T(`Le Jardin des Mille Épices refleurit. Temps de partie : ${o.time} · meilleur : ${o.best}.`, `The Garden of a Thousand Spices blooms again. Run time: ${o.time} · best: ${o.best}.`);
    this.$('over-wave').textContent = String(g.director.wave);
    this.$('over-kills').textContent = String(g.kills);
    const owned = Object.entries(g.player.powers);
    this.$('over-spices').textContent = String(owned.reduce((a, [, l]) => a + l, 0));
    const el = this.$('over-powers');
    el.innerHTML = '';
    for (const [id, lvl] of owned) el.appendChild(this.powerChip(UPGRADE_BY_ID[id], lvl));
    this.$('over-seeds').textContent = `+${g.lastHarvest}`;
    this.overHeat(g);
    this.$('btn-echo').focus({ preventScroll: true });
  }

  /** Le piquant de la partie sous le bilan (rien sans piment). */
  private overHeat(g: Game): void {
    const el = this.$('over-heat');
    el.innerHTML = heatOver(g);
    el.hidden = !el.innerHTML;
  }

  // ── Cinématique : narration, cartons de générique, logo ───────────────────

  /** Pose des lignes dans `box` ; elles s'écrivent ensuite lettre à lettre. */
  private type(box: HTMLElement, lines: string[], voiced: boolean): void {
    box.innerHTML = '';
    this.typed = lines.map((full) => {
      const p = document.createElement('p');
      p.setAttribute('aria-label', full);
      const on = document.createElement('span');
      const off = document.createElement('span');
      off.className = 'off';
      off.textContent = full;
      p.append(on, off);
      box.appendChild(p);
      return { on, off, full };
    });
    this.typeN = 0;
    this.typeLen = lines.reduce((n, l) => n + l.length, 0);
    this.voiced = voiced;
  }

  /** Installe le texte d'un tableau : narration, carton de générique, logo ou dialogue. */
  cine(o: CineOpts): void {
    const kicker = this.$('cine-kicker');
    const spoken = o.speaker !== undefined;
    kicker.hidden = !(spoken ? o.speaker : o.kicker);
    kicker.textContent = (spoken ? o.speaker : o.kicker) ?? '';
    kicker.classList.toggle('name', spoken);
    this.$('cine').classList.toggle('spoken', spoken);
    this.$('cine-stamp').hidden = true;
    this.type(this.$('cine-text'), o.text ?? [], false);
    const credit = this.$('cine-credit');
    credit.hidden = !o.credit;
    if (o.credit) {
      this.$('cine-role').textContent = o.credit[0];
      this.$('cine-names').textContent = o.credit[1];
      credit.classList.toggle('right', o.index % 2 === 1);
      credit.classList.remove('show');
      void credit.offsetWidth; // relance l'animation du carton
      credit.classList.add('show');
    }
    const logo = this.$('cine-logo');
    logo.hidden = !o.logo;
    if (o.logo) {
      logo.classList.remove('show');
      void logo.offsetWidth;
      logo.classList.add('show');
    }
    this.$('cine').classList.toggle('credits', !!o.credit || o.logo || !!o.talk);
    const talk = this.$('talk');
    talk.hidden = !o.talk;
    talk.classList.remove('solo');
    talk.classList.toggle('pending', !!o.talk);
  }

  /** Une réplique dite dans la boîte de texte : elle s'écrit lettre à lettre, avec sa petite voix. */
  cineSay(text: string): void {
    this.type(this.$('cine-text'), [text], true);
  }

  /** Carton d'arrêt sur image : un kanji et quelques mots frappés en travers de l'écran. */
  /** `low` : la bande passe dans le bas de l'image (cartons des gardiens, qui occupent le centre). */
  stamp(kanji: string, text: string, seconds: number, low = false): void {
    const el = this.$('cine-stamp');
    el.classList.toggle('low', low);
    this.$('cine-stamp-kanji').textContent = kanji;
    this.$('cine-stamp-text').textContent = text;
    el.style.setProperty('--dur', Math.round(seconds * 1000) + 'ms');
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth; // relance l'animation
    el.classList.add('show');
    window.clearTimeout(this.stampTimer);
    this.stampTimer = window.setTimeout(() => (el.hidden = true), seconds * 1000);
  }

  cineTyping(): boolean {
    return this.typeN < this.typeLen;
  }

  /** Affiche d'un coup tout le texte en cours. */
  cineReveal(): void {
    this.typeN = this.typeLen;
    this.paintType();
  }

  /** Fait avancer la machine à écrire. */
  typeTick(dt: number): void {
    if (this.cineTyping()) {
      const before = Math.floor(this.typeN);
      this.typeN = Math.min(this.typeLen, this.typeN + dt * TYPE_CPS);
      const now = Math.floor(this.typeN);
      if (now !== before) {
        this.paintType();
        if (this.voiced && now % 2 === 0) this.audio.sfx('talk');
      }
    }
    const done = this.typeLen > 0 && !this.cineTyping() ? '1' : '';
    this.set('cine', 'done', done, (el, v) => el.classList.toggle('done', !!v));
    this.set('talk', 'done', done, (el, v) => el.classList.toggle('done', !!v));
  }

  cineTick(dt: number, progress: number): void {
    this.typeTick(dt);
    this.set('cine-progress', 'w', (progress * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
  }

  private paintType(): void {
    let left = Math.floor(this.typeN);
    for (const l of this.typed) {
      const n = Math.max(0, Math.min(l.full.length, left));
      l.on.textContent = l.full.slice(0, n);
      l.off.textContent = l.full.slice(n);
      left -= l.full.length;
    }
  }

  cineEnd(): void {
    this.$('cine').hidden = true;
    this.talkEnd();
  }

  // ── Dialogues : le visage de Cayenne à gauche, son interlocuteur à droite ──

  talk(o: TalkOpts): void {
    const root = this.$('talk');
    root.classList.remove('pending');
    const hero = this.$<HTMLImageElement>('talk-hero');
    const bust = this.$<HTMLImageElement>('talk-bust');
    const vignette = this.$<HTMLCanvasElement>('talk-other');
    if (o.mood) this.heroMood = o.mood;
    this.set('talk-hero', 'mood', this.heroMood, (el, v) => ((el as HTMLImageElement).src = portraitUrl(v as Mood)));
    bust.hidden = !o.portrait;
    vignette.hidden = !!o.portrait || !o.face;
    if (o.portrait) this.set('talk-bust', 'src', o.portrait, (el, v) => ((el as HTMLImageElement).src = v));
    else if (o.face) {
      const og = vignette.getContext('2d')!;
      og.clearRect(0, 0, vignette.width, vignette.height);
      og.drawImage(o.face, 0, 0);
    }
    const other = o.portrait ? bust : vignette;
    hero.classList.toggle('on', o.hero);
    bust.classList.toggle('on', !o.hero);
    vignette.classList.toggle('on', !o.hero);
    // Petit sursaut de celui qui prend la parole
    const speaker = o.hero ? hero : other;
    speaker.classList.remove('hop');
    void speaker.offsetWidth;
    speaker.classList.add('hop');
    const name = this.$('talk-name');
    name.textContent = o.name;
    name.classList.toggle('right', !o.hero);
    this.type(this.$('talk-text'), [o.text], true);
    this.fitFaces();
  }

  talkEnd(): void {
    this.$('talk').hidden = true;
    this.typed = [];
    this.typeN = this.typeLen = 0;
    this.heroMood = 'calm';
  }

  /** Taille d'un pixel du jeu à l'écran, en pixels physiques, et densité de l'écran. */
  private gamePx = 3;
  private dpr = 1;

  /** À appeler quand l'échelle du jeu change : les portraits se recalent sur ses pixels. */
  pixel(scale: number, dpr: number): void {
    this.gamePx = scale;
    this.dpr = dpr;
    this.fitFaces();
  }

  /** Les portraits s'affichent par multiples entiers de pixels physiques : chaque pixel du dessin
   * reste carré. Dans les dialogues ils prennent la taille des pixels du jeu, tant que deux bustes
   * tiennent côte à côte. */
  private fitFaces(): void {
    const h = this.root.clientHeight;
    const w = this.root.clientWidth;
    const d = this.dpr;
    const css = this.root.style;
    const talk = Math.max(1, Math.min(this.gamePx, Math.floor((Math.min(w * 0.46, h * 0.56) * d) / PORTRAIT)));
    css.setProperty('--pp', talk / d + 'px');
    // Vignette de secours (gardien sans portrait) : son sprite, agrandi lui aussi par multiples entiers.
    const ps = Math.max(2, Math.min(6, Math.floor((h * 0.24) / 38), Math.floor((w * 0.3) / 38)));
    this.$('talk').style.setProperty('--ps', String(ps));
    // HUD : le portrait calme, recadré autour du visage. Le cadre montre au moins 64 pixels du
    // dessin quand l'écran est assez fin pour cela (téléphone), sinon le visage seul, pixel pour pixel.
    const box = this.$('portrait').parentElement!.clientWidth;
    if (box > 0) {
      const n = Math.max(1, Math.floor((box * d) / 64));
      const at = (c: number): string => Math.round((box / 2 - (c * n) / d) * d) / d + 'px';
      css.setProperty('--hp', n / d + 'px');
      css.setProperty('--hx', at(FACE.x));
      css.setProperty('--hy', at(FACE.y));
    }
    // Écran de fin : Cayenne à genoux, au plus près de la taille prévue par la mise en page.
    const over = this.$('over-face');
    const em = parseFloat(getComputedStyle(over).fontSize) || 16;
    css.setProperty('--op', Math.max(1, Math.floor((Math.min(h * 0.3, w * 0.5) * d) / ART_SIZE.defaite[1])) / d + 'px');
    void em;
    // Pause et réglages : Cayenne au repos, à côté du panneau (ou au-dessus sur un écran étroit).
    css.setProperty('--ap', Math.max(1, Math.min(this.gamePx, Math.floor((Math.min(h * 0.5, w * 0.5) * d) / ART_SIZE.repos[1]))) / d + 'px');
    // Carton de l'Ultime : l'illustration en grand, sans déborder.
    css.setProperty('--cp', Math.max(1, Math.min(this.gamePx + 1, Math.floor((Math.min(h * 0.62, w * 0.7) * d) / ART_SIZE.akimbo[1]))) / d + 'px');
    void PORTRAIT;
  }

  // ── Ultime, réglages, manette ─────────────────────────────────────────────

  /** Carton de l'Ultime : bande sombre en biais, l'illustration qui entre, le nom du coup. */
  cutin(art: Illustration, title: string, kanji: string, kicker = '', dur = 1.15): void {
    const el = this.$('cutin');
    const img = this.$<HTMLImageElement>('cutin-art');
    img.src = artUrl(art);
    img.style.setProperty('--w', String(ART_SIZE[art][0]));
    img.style.setProperty('--h', String(ART_SIZE[art][1]));
    this.$('cutin-title').textContent = title;
    this.$('cutin-kanji').textContent = kanji;
    this.$('cutin-kicker').textContent = kicker;
    el.style.setProperty('--cd', dur + 's');
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    window.clearTimeout(this.cutTimer);
    this.cutTimer = window.setTimeout(() => (el.hidden = true), dur * 1000);
  }

  /** Cayenne vient d'être touché : son portrait grimace un instant. */
  ouch(): void {
    this.ouchUntil = performance.now() + 900;
    const el = this.$('portrait').parentElement!;
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }

  smile(): void {
    this.smileUntil = performance.now() + 900;
  }

  toast(text: string): void {
    const el = this.$('toast');
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (el.hidden = true), 2400);
  }

  get settingsOpen(): boolean {
    return this.settingsFrom !== null || this.controlsFrom !== null || this.gardenOpen;
  }

  /** Échap ou B : referme l'écran ouvert par-dessus le titre ou la pause. */
  closeOverlay(): void {
    if (this.gardenOpen) this.closeGarden();
    else if (this.controlsFrom) this.closeControls();
    else this.closeSettings();
  }

  // ── Rencontres et choix du chemin ──────────────────────────────────────────

  showEvent(g: Game, ev: GameEvent): void {
    this.screen('event');
    this.$('event-kicker').textContent = ev.kicker;
    this.$('event-title').textContent = ev.title;
    this.$('event-text').textContent = ev.text;
    const box = this.$('event-options');
    box.innerHTML = '';
    ev.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'event-option';
      b.disabled = !!o.disabled;
      b.innerHTML = `<span class="eo-kanji jp">${o.kanji ?? ''}</span><span class="eo-body"><b>${o.label}</b><em>${o.desc}</em></span><kbd>${i + 1}</kbd>`;
      b.addEventListener('click', () => g.chooseEvent(i));
      b.addEventListener('pointerenter', () => this.audio.sfx('hover'));
      box.appendChild(b);
    });
    this.audio.sfx('hover');
    box.querySelector<HTMLElement>('.event-option:not([disabled])')?.focus({ preventScroll: true });
  }

  closeEvent(done: () => void): void {
    this.$('event').hidden = true;
    done();
  }

  // ── Le Jardin : racines, arsenal de départ, semis, carnet ──────────────────

  gardenOpen = false;
  private gardenTab: GardenTab = 'roots';

  openGarden(tab?: GardenTab): void {
    if (this.game.state !== 'title') return;
    this.audio.init();
    // L'onglet du piquant n'existe qu'après la première victoire sur la Fadeur.
    const heat = heatUnlocked();
    this.root.querySelector<HTMLElement>('.garden-tab[data-gtab="heat"]')!.hidden = !heat;
    if (tab) this.gardenTab = tab;
    if (this.gardenTab === 'heat' && !heat) this.gardenTab = 'roots';
    this.screen('garden');
    this.gardenOpen = true;
    this.buildGarden(this.gardenTab);
    this.root.querySelector<HTMLElement>(`.garden-tab[data-gtab="${this.gardenTab}"]`)?.focus({ preventScroll: true });
  }

  closeGarden(): void {
    this.gardenOpen = false;
    this.screen('title');
    // Le piquant a pu changer : le bouton de l'écran titre suit.
    this.$('btn-heat').innerHTML = heatTitle();
    this.$('btn-garden').focus({ preventScroll: true });
  }

  buildGarden(tab: GardenTab): void {
    this.gardenTab = tab;
    const m = meta();
    this.$('garden-seeds').textContent = String(m.seeds);
    for (const b of this.root.querySelectorAll<HTMLElement>('.garden-tab')) b.setAttribute('aria-selected', String(b.dataset.gtab === tab));
    const list = this.$('garden-list');
    list.innerHTML = '';
    const row = (kanji: string, title: string, desc: string, action?: { label: string; disabled?: boolean; on?: boolean; act: () => void }): void => {
      const r = document.createElement('div');
      r.className = 'g-row';
      r.innerHTML = `<span class="g-kanji jp">${kanji}</span><span class="g-body"><b>${title}</b><em>${desc}</em></span>`;
      if (action) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn g-act' + (action.on ? ' on' : '');
        b.textContent = action.label;
        b.disabled = !!action.disabled;
        b.addEventListener('click', () => {
          action.act();
          this.audio.sfx('pick');
          this.buildGarden(tab);
          list.querySelectorAll<HTMLElement>('.g-act')[[...list.children].indexOf(r)]?.focus({ preventScroll: true });
        });
        r.appendChild(b);
      }
      list.appendChild(r);
    };
    const seeds = (n: number) => T(`${n} graines`, `${n} seeds`);
    if (tab === 'roots') {
      for (const r of ROOTS) {
        const k = rank(r.id);
        const max = k >= r.cost.length;
        const pips = '◆'.repeat(k) + '◇'.repeat(r.cost.length - k);
        row(r.kanji, `${r.name} <small>${pips}</small>`, r.desc(max ? k : k + 1), {
          label: max ? T('Au maximum', 'Maxed') : seeds(r.cost[k]),
          disabled: max || m.seeds < r.cost[k],
          act: () => buyRoot(r),
        });
      }
    } else if (tab === 'arms') {
      const arms: [string, string, string, string, 'melee' | 'ranged'][] = [
        ...Object.values(MELEE).map((w) => [w.id, w.kanji, w.name, w.blurb, 'melee'] as [string, string, string, string, 'melee']),
        ...Object.values(RANGED).map((w) => [w.id, w.kanji, w.name, w.blurb, 'ranged'] as [string, string, string, string, 'ranged']),
      ];
      for (const [id, kanji, name, blurb, slot] of arms) {
        const cost = WEAPON_COST[id];
        const owned = !cost || m.unlocked.includes(id);
        const held = m.loadout[slot] === id;
        row(kanji, name, blurb, owned
          ? { label: held ? T('Au départ', 'Starting') : T('Partir avec', 'Start with'), on: held, disabled: held, act: () => setLoadout(slot, id) }
          : { label: seeds(cost), disabled: m.seeds < cost, act: () => unlock(id, cost) });
      }
    } else if (tab === 'spices') {
      for (const u of UPGRADES.filter((x) => x.cost)) {
        const owned = m.unlocked.includes(u.id);
        row(u.kanji, `${u.name} <small>${RARITIES[u.rarity].name}</small>`, u.desc(1), owned
          ? { label: T('Dans le tirage', 'In the pool'), on: true, disabled: true, act: () => {} }
          : { label: seeds(u.cost!), disabled: m.seeds < u.cost!, act: () => unlock(u.id, u.cost!) });
      }
    } else if (tab === 'heat') {
      heatTab(list, () => this.audio.sfx('pick'));
    } else {
      const known = UPGRADES.filter((u) => m.spices.includes(u.id)).length;
      row('辛', T('Épices goûtées', 'Spices tasted'), `${known} / ${UPGRADES.length}`);
      for (const u of UPGRADES) {
        const seen = m.spices.includes(u.id);
        row(seen ? u.kanji : '？', seen ? `${u.name} <small>${u.title}</small>` : '???', seen ? u.desc(1) : T('Pas encore goûtée.', 'Not tasted yet.'));
      }
      row('妖', T('Créatures vaincues', 'Creatures defeated'), String(m.foes.length));
      // Épreuves : chaque gardien déjà vaincu se rejoue seul, pour apprendre ses motifs.
      const beaten = Object.keys(BOSSES).filter((id) => id !== 'fadeur' && m.foes.includes(id));
      row(
        '将',
        T('Épreuves des gardiens', 'Guardian trials'),
        beaten.length
          ? T('Rejouez un gardien déjà vaincu, seul, avec quatre épices au hasard : ni graines ni record, tout à apprendre.', 'Replay a guardian you have beaten, alone, with four random spices: no seeds, no record, everything to learn.')
          : T('Vainquez un gardien pour pouvoir le rejouer ici.', 'Defeat a guardian to replay it here.'),
      );
      for (const id of beaten) {
        row('戦', BOSSES[id].name, T('Épreuve · la force du premier gardien.', 'Trial · first-guardian strength.'), {
          label: T('Affronter', 'Fight'),
          act: () => {
            this.closeGarden();
            this.audio.init();
            this.game.startTrial(id);
          },
        });
      }
      for (const b of eliteBook(m.elites)) row(b.kanji, b.title, b.desc);
      row('地', T('Terres foulées', 'Lands walked'), String(m.lands.length) + ' / 8');
      row('種', T('Graines récoltées en tout', 'Seeds harvested in all'), `${m.total} · ${T('parties', 'runs')} ${m.runs}`);
      if (heatUnlocked()) row('辛', T('Plus fort piquant vaincu', 'Hottest heat beaten'), heatBook());
    }
  }

  /** Écran des commandes : l'onglet de l'appareil utilisé s'ouvre d'abord. */
  openControls(from: 'title' | 'pause'): void {
    const tab = this.input.usingPad ? 'pad' : this.cache.touch ? 'touch' : 'keys';
    this.screen('controls');
    this.controlsFrom = from;
    this.showTab(tab);
    this.root.querySelector<HTMLElement>(`.ctl-tab[data-tab="${tab}"]`)?.focus({ preventScroll: true });
  }

  closeControls(): void {
    const from = this.controlsFrom;
    this.controlsFrom = null;
    if (from === 'pause') this.showPause(this.game);
    else {
      this.screen('title');
      this.$('btn-controls').focus({ preventScroll: true });
    }
  }

  private showTab(tab: string): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('.ctl-tab[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    for (const p of this.root.querySelectorAll<HTMLElement>('.ctl-list')) p.hidden = p.dataset.panel !== tab;
  }

  openSettings(from: 'title' | 'pause'): void {
    this.settingsFrom = from;
    this.buildSettings();
    this.screen('settings');
    this.root.querySelector<HTMLElement>('#set-list input, #set-list button')?.focus({ preventScroll: true });
  }

  closeSettings(): void {
    const from = this.settingsFrom;
    this.settingsFrom = null;
    if (from === 'pause') this.showPause(this.game);
    else {
      this.screen('title');
      this.$('btn-settings').focus({ preventScroll: true });
    }
  }

  /** Lignes des réglages : curseurs (0 à 100 %) et interrupteurs. */
  buildSettings(): void {
    const g = this.game;
    const list = this.$('set-list');
    list.innerHTML = '';
    if (this.settingsFrom !== 'pause') {
      // Langue : changer recharge le jeu (on ne le propose donc pas en pleine partie).
      const row = document.createElement('div');
      row.className = 'set-row';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn toggle';
      b.textContent = LANG === 'en' ? 'English' : 'Français';
      b.addEventListener('click', () => {
        const next = LANG === 'en' ? 'fr' : 'en';
        update({ lang: next });
        reloadIn(next);
      });
      row.innerHTML = `<span>${T('Langue', 'Language')}</span>`;
      row.appendChild(b);
      list.appendChild(row);
    }
    const s = g.settings;
    const update = (patch: Partial<Settings>) => {
      g.applySettings({ ...g.settings, ...patch });
      saveSettings(g.settings);
    };
    const pct = T(' %', '%');
    const slider = (key: 'music' | 'sfx' | 'ambience' | 'shake' | 'rumble', label: string) => {
      const row = document.createElement('label');
      row.className = 'set-row';
      const out = document.createElement('output');
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.value = String(Math.round(s[key] * 100));
      out.textContent = input.value + pct;
      input.addEventListener('input', () => {
        out.textContent = input.value + pct;
        update({ [key]: Number(input.value) / 100 });
        if (key === 'sfx') this.audio.sfx('hover');
        if (key === 'rumble') this.input.rumble(0.6, 0.6, 140);
      });
      row.innerHTML = `<span>${label}</span>`;
      row.append(input, out);
      list.appendChild(row);
    };
    const toggle = (key: 'hitstop' | 'aim' | 'numbers' | 'cues', label: string, on: string, off: string) => {
      const row = document.createElement('div');
      row.className = 'set-row';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn toggle';
      const paint = () => {
        b.textContent = g.settings[key] ? on : off;
        b.setAttribute('aria-pressed', String(g.settings[key]));
      };
      paint();
      b.addEventListener('click', () => {
        update({ [key]: !g.settings[key] });
        paint();
        this.audio.sfx('hover');
      });
      row.innerHTML = `<span>${label}</span>`;
      row.appendChild(b);
      list.appendChild(row);
    };
    slider('music', T('Musique', 'Music'));
    slider('sfx', T('Effets sonores', 'Sound effects'));
    slider('ambience', T("Sons d'ambiance", 'Ambient sounds'));
    slider('shake', T("Secousses de l'écran", 'Screen shake'));
    slider('rumble', T('Vibrations de la manette', 'Controller rumble'));
    toggle('hitstop', T('Arrêts sur impact et ralentis', 'Hit-stop and slow-mo'), T('Complets', 'Full'), T('Réduits', 'Reduced'));
    toggle('aim', T('Aide à la visée', 'Aim assist'), T('Activée', 'On'), T('Désactivée', 'Off'));
    toggle('numbers', T('Chiffres de dégâts', 'Damage numbers'), T('Affichés', 'Shown'), T('Masqués', 'Hidden'));
    toggle('cues', T("Signaux d'attaque", 'Attack cues'), T('Activés', 'On'), T('Désactivés', 'Off'));
    {
      // Densité des projectiles : douce (tactile, découverte), normale, intense.
      const steps: [number, string][] = [
        [0.7, T('Douce', 'Light')],
        [1, T('Normale', 'Normal')],
        [1.3, T('Intense', 'Intense')],
      ];
      const row = document.createElement('div');
      row.className = 'set-row';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn toggle';
      const paint = () => (b.textContent = (steps.find(([v]) => Math.abs(v - g.settings.density) < 0.01) ?? steps[1])[1]);
      paint();
      b.addEventListener('click', () => {
        const i = steps.findIndex(([v]) => Math.abs(v - g.settings.density) < 0.01);
        update({ density: steps[(i + 1) % steps.length][0] });
        paint();
        this.audio.sfx('hover');
      });
      row.innerHTML = `<span>${T('Densité des projectiles', 'Projectile density')}</span>`;
      row.appendChild(b);
      list.appendChild(row);
    }
    {
      // Effets visuels : maximum (tout), équilibrés (sans traînées ni flou de bascule), légers (Canvas 2D).
      const steps: [0 | 1 | 2, string][] = [[2, T('Maximum', 'Maximum')], [1, T('Équilibrés', 'Balanced')], [0, T('Légers', 'Light')]];
      const row = document.createElement('div');
      row.className = 'set-row';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn toggle';
      const paint = () => (b.textContent = (steps.find(([v]) => v === g.settings.fx) ?? steps[0])[1]);
      paint();
      b.addEventListener('click', () => {
        const i = steps.findIndex(([v]) => v === g.settings.fx);
        update({ fx: steps[(i + 1) % steps.length][0] });
        paint();
        this.audio.sfx('hover');
      });
      row.innerHTML = `<span>${T('Effets visuels', 'Visual effects')}</span>`;
      row.appendChild(b);
      list.appendChild(row);
    }
    this.$('set-pad').textContent = this.input.padConnected
      ? T('Manette détectée : croix ou stick pour choisir, A pour valider, B pour revenir.', 'Controller detected: D-pad or stick to choose, A to confirm, B to go back.')
      : T('Aucune manette détectée : branchez-la et appuyez sur un bouton.', 'No controller detected: plug one in and press a button.');
  }

  /** L'écran de menu visible (le plus haut d'abord), s'il y en a un. */
  private menu(): HTMLElement | null {
    for (const id of ['dojo-ask', 'settings', 'controls-screen', 'garden', 'event', 'cards', 'pause', 'over', 'title']) {
      const el = this.$(id);
      if (el && !el.hidden) return el;
    }
    return null;
  }

  /** Menus à la manette (et aux flèches) : déplacer la sélection, valider, revenir, relancer. */
  navigate(): void {
    const g = this.game;
    const inp = this.input;
    if (g.state === 'play' || g.state === 'cine' || g.state === 'talk' || g.opening) return;
    const menu = this.menu();
    if (!menu) return;
    this.root.classList.toggle('pad', inp.usingPad);
    const items = [...menu.querySelectorAll<HTMLElement>('button, input[type=range]')].filter((el) => {
      if ((el as HTMLButtonElement).disabled || el.offsetParent === null) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!items.length) return;
    const active = document.activeElement as HTMLElement | null;
    const cur = active && items.includes(active) ? active : null;
    const dir = inp.nav(true);
    if (dir) {
      if (cur instanceof HTMLInputElement && (dir === 'left' || dir === 'right')) {
        const v = Math.max(0, Math.min(100, Number(cur.value) + (dir === 'right' ? 5 : -5)));
        if (String(v) !== cur.value) {
          cur.value = String(v);
          cur.dispatchEvent(new Event('input'));
        }
      } else {
        const next = cur ? this.nearestIn(items, cur, dir) : items[0];
        if (next && next !== cur) {
          next.focus({ preventScroll: false });
          this.audio.sfx('hover');
        }
      }
    }
    if (inp.padConfirm()) (cur ?? items[0]).click();
    if (inp.padBack()) {
      if (this.gardenOpen) this.closeGarden();
      else if (this.controlsFrom) this.closeControls();
      else if (this.settingsFrom) this.closeSettings();
      else if (g.state === 'pause') g.togglePause();
    }
    if (g.state === 'cards' && inp.padHit(PAD.Y)) g.reroll();
  }

  /** L'élément le plus proche dans la direction demandée (navigation spatiale). */
  private nearestIn(items: HTMLElement[], from: HTMLElement, dir: NavDir): HTMLElement | null {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best: HTMLElement | null = null;
    let bd = Infinity;
    for (const el of items) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax;
      const dy = b.top + b.height / 2 - ay;
      const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (main <= 4) continue;
      const d = main + side * 2.2;
      if (d < bd) {
        bd = d;
        best = el;
      }
    }
    return best;
  }

  /** Bandes noires pendant le jeu (entrée d'un gardien, dialogue). */
  bars(on: boolean): void {
    this.root.classList.toggle('cinema', on);
  }

  /** Lignes de vitesse sur les bords de l'image. */
  speed(on: boolean): void {
    const el = this.$('speed');
    if (on && !this.cache.speedTex) {
      // Texture de traits horizontaux, tirée une fois.
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const g = c.getContext('2d')!;
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 26; i++) {
        const len = 50 + rnd() * 190;
        g.fillStyle = `rgba(255,255,255,${(0.12 + rnd() * 0.3).toFixed(2)})`;
        g.fillRect(rnd() * 512, Math.floor(rnd() * 256), len, rnd() < 0.3 ? 2 : 1);
      }
      this.cache.speedTex = '1';
      el.style.backgroundImage = `url(${c.toDataURL()})`;
    }
    el.classList.toggle('on', on);
  }

  /** Cadre de la caméra : zoom et couleur drainée, appliqués au canvas entier. */
  view(zoom: number, gray: number): void {
    const z = zoom.toFixed(3);
    const k = gray.toFixed(2);
    if (this.cache.viewZ === z && this.cache.viewG === k) return;
    this.cache.viewZ = z;
    this.cache.viewG = k;
    const st = this.$('game').style;
    st.transform = Math.abs(zoom - 1) < 0.002 ? '' : `scale(${z})`;
    st.filter = gray < 0.015 ? '' : `grayscale(${k}) brightness(${(1 - gray * 0.12).toFixed(2)})`;
  }

  /** Fondu au noir : `mid` s'exécute quand l'écran est couvert. */
  fade(mid: () => void): void {
    const el = this.$('fade');
    el.classList.add('on');
    window.setTimeout(() => {
      mid();
      el.classList.remove('on');
    }, 420);
  }

  flash(kind: 'hurt' | 'heal' | 'impact'): void {
    const el = this.$('vfx');
    el.classList.remove('hurt', 'heal', 'impact');
    void el.offsetWidth;
    el.classList.add(kind);
  }

  // ── Synchronisation du HUD (chaque image, avec cache) ─────────────────────

  private set(id: string, key: string, value: string, f: (el: HTMLElement, v: string) => void): void {
    const k = id + ':' + key;
    if (this.cache[k] === value) return;
    this.cache[k] = value;
    f(this.$(id), value);
  }

  sync(g: Game): void {
    if (this.input.usingTouch) this.enableTouch();
    if (g.state === 'title') return;
    const p = g.player;
    const d = g.director;
    const frac = Math.max(0, p.hp / p.maxHp);
    this.hpLag += (frac - this.hpLag) * (frac > this.hpLag ? 1 : 0.06);
    this.set('hp-fill', 'w', (frac * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
    this.set('hp-lag', 'w', (this.hpLag * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
    this.set('hp-text', 't', `${Math.ceil(p.hp)} / ${p.maxHp}`, (el, v) => (el.textContent = v));
    this.set('hp', 'low', frac < 0.3 ? '1' : '', (el, v) => el.classList.toggle('low', !!v));
    // Le portrait suit l'état de Cayenne : il grimace sous un coup, tient bon (mais à bout) sous
    // 30 % de PV, crie pendant l'Ultime, sourit quand il se soigne.
    const now = performance.now();
    const mood: Mood = p.hp <= 0 ? 'hurt' : now < this.ouchUntil ? 'hurt' : p.ultT > 0 ? 'shout' : now < this.smileUntil ? 'smile' : frac < 0.3 ? 'sad' : 'calm';
    this.set('portrait', 'm', mood, (el, v) => ((el as HTMLImageElement).src = portraitUrl(v as Mood)));
    this.set('portrait', 'low', frac < 0.3 ? '1' : '', (el, v) => el.parentElement!.classList.toggle('low', !!v));
    this.set('vfx', 'low', frac < 0.3 && g.state === 'play' ? '1' : '', (el, v) => el.classList.toggle('low', !!v));
    this.set('dash-pips', 'n', `${p.dashMax}:${p.dashCharges}`, (el) => {
      el.innerHTML = Array.from({ length: p.dashMax }, (_, i) => `<i class="${i < p.dashCharges ? 'on' : ''}"></i>`).join('');
    });
    // Chargeur vidé : la jauge montre l'avancée du rechargement ; Surcharge : elle brille.
    const spec = p.fullT > 0 ? 1 - p.fullT / p.fullDur : p.ammo / p.ammoMax;
    this.set('spec-fill', 'w', (spec * 100).toFixed(0), (el, v) => (el.style.width = v + '%'));
    this.set('spec', 'st', p.fullT > 0 ? 'load' : p.surgeT > 0 ? 'surge' : '', (el, v) => {
      el.classList.toggle('loading', v === 'load');
      el.classList.toggle('surge', v === 'surge');
    });
    const alt = p.altCd > 0 ? 1 - p.altCd / p.ranged.alt.cd : 1;
    this.set('alt-fill', 'h', (alt * 100).toFixed(0), (el, v) => (el.style.height = v + '%'));
    this.set('alt', 'r', alt >= 1 ? '1' : '', (el, v) => el.classList.toggle('ready', !!v));
    this.set('alt-kanji', 't', p.ranged.alt.kanji, (el, v) => (el.textContent = v));
    this.set('t-alt-kanji', 't', p.ranged.alt.kanji, (el, v) => (el.textContent = v));
    this.set('t-alt', 'r', alt >= 1 ? '1' : '', (el, v) => el.classList.toggle('ready', !!v));
    this.set('alt', 'title', p.ranged.alt.name, (el, v) => (el.title = `${v} · E · Y`));
    this.set('spec', 'n', String(p.ammoMax), (el, v) => el.style.setProperty('--n', v));
    this.set('spec', 'r', p.ammo > 0 ? '1' : '', (el, v) => el.classList.toggle('ready', !!v));
    this.set('spec-name', 't', p.ranged.name, (el, v) => (el.textContent = v));
    this.set('ult-fill', 'w', p.ultT > 0 ? '100' : p.ult.toFixed(0), (el, v) => (el.style.width = v + '%'));
    const ult = p.ultT > 0 ? 'active' : p.ult >= 100 ? 'ready' : '';
    this.set('ult', 's', ult, (el, v) => {
      el.classList.toggle('ready', v === 'ready');
      el.classList.toggle('active', v === 'active');
    });
    this.set('t-ult', 's', ult, (el, v) => el.classList.toggle('ready', v === 'ready'));
    this.set('adr', 'n', `${p.adr}:${p.adrKills}`, (el) => {
      el.classList.toggle('on', p.adr > 0);
      el.querySelectorAll('i').forEach((pip, k) => {
        pip.className = k < p.adr ? 'on' : k === p.adr ? 'k' + p.adrKills : '';
      });
    });
    this.set('ult-key', 't', this.input.usingPad ? 'L1' : this.cache.touch ? '' : 'F', (el, v) => {
      el.textContent = v;
      el.hidden = !v;
    });
    this.set('act-kanji', 't', g.world.biome.kanji, (el, v) => (el.textContent = v));
    // Au Cœur de la brume, plus de vagues : le dernier combat.
    const heart = g.world.biome.id === 'heart';
    const label = heart ? T('Dernier combat', 'Final battle') : d.wave > 0 ? T(`Vague ${d.wave}`, `Wave ${d.wave}`) : T(`Acte ${roman(d.act)}`, `Act ${roman(d.act)}`);
    this.set('wave-label', 't', label, (el, v) => (el.textContent = v));
    const left = d.remaining(g);
    const sub =
      !heart && d.phase === 'spawn'
        ? left === 1
          ? T('1 ennemi restant', '1 enemy left')
          : T(`${left} ennemis restants`, `${left} enemies left`)
        : d.phase === 'clear'
          ? T('Vague terminée', 'Wave cleared')
          : g.world.biome.name;
    this.set('wave-sub', 't', sub, (el, v) => (el.textContent = v));
    const evo = MUTATIONS.filter((m) => d.level(m.id) > 0)
      .map((m) => `${m.name} ${roman(d.level(m.id))}`)
      .join('|');
    this.set('evo', 't', evo, (el, v) => {
      el.innerHTML = v
        ? v
            .split('|')
            .map((s) => `<span>${s}</span>`)
            .join('')
        : '';
    });
    this.set('kills', 't', String(g.kills), (el, v) => (el.textContent = v));
    this.set('heat-chip', 't', g.heat.deg ? String(g.heat.deg) : '', (el, v) => {
      el.hidden = !v;
      el.innerHTML = v ? `<span class="jp">辛</span> ${v}°` : '';
      el.title = v ? T(`Piquant ${v}°`, `Heat ${v}°`) : '';
    });

    const boss = g.boss && !g.boss.dead ? g.boss : null;
    this.set('boss', 'on', boss ? boss.def.name : '', (el, v) => {
      el.hidden = !v;
      this.$('boss-name').textContent = v;
      this.bossLag = 1;
    });
    if (boss) {
      const bf = Math.max(0, boss.hp / boss.maxHp);
      this.bossLag += (bf - this.bossLag) * 0.06;
      this.set('boss-fill', 'w', (bf * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
      this.set('boss-lag', 'w', (this.bossLag * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
    }
  }
}

type GardenTab = 'roots' | 'arms' | 'spices' | 'book' | 'heat';

/** Le coup fatal, par nature : son nom, et le geste qui l'évite. */
const HIT_TEXT: Record<HitKind, [string, string]> = {
  orb: [T('orbe', 'orb'), T('Les orbes sont lentes : glissez entre elles plutôt que de fuir en ligne droite.', 'Orbs are slow: weave between them instead of running in a straight line.')],
  bolt: [T('trait', 'bolt'), T('Les traits filent droit : un pas de côté au moment où ils partent suffit.', 'Bolts fly straight: one sidestep as they leave is enough.')],
  big: [T('grosse orbe', 'great orb'), T('La grosse orbe éclate en anneau : reculez avant, ou tranchez-la d’un coup chargé.', 'The great orb bursts into a ring: back off first, or cut it with a charged strike.')],
  mine: [T('mine', 'mine'), T('Une mine montre sa cible avant de foncer : bougez à cet instant.', 'A mine shows its target before it rushes: move right then.')],
  contact: [T('contact', 'contact'), T('Au contact, ils blessent : frappez puis reculez, ou traversez-les d’une ruée.', 'They hurt on contact: strike and step back, or dash through them.')],
  zone: [T('impact au sol', 'ground blast'), T('Une zone marquée au sol éclate quand son cercle se remplit : sortez-en avant.', 'A marked zone bursts when its circle fills: step out before.')],
  shock: [T('onde de choc', 'shockwave'), T('Une onde de choc se franchit d’une ruée, ou par sa brèche.', 'Dash over a shockwave, or slip through its gap.')],
  beam: [T('rayon', 'beam'), T('Un rayon s’annonce par un trait fin : sortez de la ligne avant qu’il brûle.', 'A beam is announced by a thin line: leave it before it burns.')],
  strike: [T('coup', 'blow'), T('Ses coups s’annoncent (cône, ligne ou cercle rouges) : une ruée au dernier moment est une esquive parfaite.', 'Its blows are announced (red cone, line or circle): a last-moment dash is a perfect dodge.')],
};
