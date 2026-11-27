// Interface : HUD laqué, bannières de vague, cartes d'épices, écrans titre / pause / fin.

import type { AudioSys } from '../core/audio';
import type { Input } from '../core/input';
import { MUTATIONS, roman } from '../game/director';
import type { Game } from '../game/game';
import { GUARDIANS } from '../game/story';
import { RARITIES, UPGRADE_BY_ID, type UpgradeDef } from '../game/upgrades';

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
  index: number;
  count: number;
}

/** Vitesse de la machine à écrire, en caractères par seconde. */
const TYPE_CPS = 42;

const TEMPLATE = `
<canvas id="game" tabindex="0" aria-label="Cayenne — zone de jeu"></canvas>
<div id="ui">
  <div id="hud" hidden>
    <div class="hud-row">
      <div class="vitals plate">
        <div class="portrait"><canvas id="portrait" width="16" height="14"></canvas></div>
        <div class="bars">
          <div class="who">Cayenne <span class="jp">カイエン</span></div>
          <div class="hp" id="hp"><i id="hp-lag"></i><i id="hp-fill"></i><span id="hp-text"></span></div>
          <div class="meters">
            <div class="pips" id="dash-pips" title="Ruée"></div>
            <div class="spec" id="spec"><i id="spec-fill"></i><span>Salve</span></div>
          </div>
        </div>
      </div>
      <div class="wave">
        <div class="wave-title plate"><span class="jp" id="act-kanji">翠</span><span id="wave-label">Vague 1</span></div>
        <div class="wave-sub" id="wave-sub"></div>
        <div class="evo" id="evo"></div>
      </div>
      <div class="side">
        <div class="kills plate"><b id="kills">0</b> vaincus</div>
        <div class="sys">
          <button id="btn-mute" type="button" class="sq" aria-label="Couper ou rétablir le son" title="Son (M)">♪</button>
          <button id="btn-pause" type="button" class="sq" aria-label="Pause" title="Pause (Échap)">II</button>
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
    <button id="t-special" type="button" class="tbtn" aria-label="Salve de braises">Salve</button>
    <button id="t-dash" type="button" class="tbtn" aria-label="Ruée">Ruée</button>
    <button id="t-attack" type="button" class="tbtn big" aria-label="Attaque">Frappe</button>
  </div>

  <section class="screen" id="title">
    <div class="title-block">
      <div class="logo-jp jp">カイエン</div>
      <h1 class="logo">Cayenne<span class="seal jp" aria-hidden="true">辛</span></h1>
      <p class="tagline">Un monde sans fin. Des vagues qui évoluent.<br>Une épice par victoire.</p>
    </div>
    <div class="title-foot">
      <div class="row">
        <button id="btn-start" type="button" class="btn primary">Commencer</button>
        <button id="btn-story" type="button" class="btn">Histoire</button>
      </div>
      <div class="record" id="record" hidden></div>
      <dl class="controls" id="controls">
        <div><dt>Déplacement</dt><dd><kbd>ZQSD</kbd> ou <kbd>WASD</kbd></dd></div>
        <div><dt>Frappe</dt><dd><kbd>Clic gauche</kbd> · <kbd>J</kbd></dd></div>
        <div><dt>Salve de braises</dt><dd><kbd>Clic droit</kbd> · <kbd>K</kbd></dd></div>
        <div><dt>Ruée</dt><dd><kbd>Espace</kbd></dd></div>
      <div><dt>Estocade</dt><dd>frapper pendant la ruée</dd></div>
        <div><dt>Pause · Son</dt><dd><kbd>Échap</kbd> · <kbd>M</kbd></dd></div>
      </dl>
      <p class="controls-touch" id="controls-touch" hidden>Glissez à gauche pour bouger. Les boutons à droite frappent, lancent la salve et déclenchent la ruée. Frappe maintenue pendant la ruée : estocade. Cayenne vise seul.</p>
    </div>
  </section>

  <section class="screen" id="cards" hidden>
    <div class="cards-head">
      <div class="kicker" id="cards-kicker"></div>
      <h2>Choisissez une épice</h2>
      <p class="cards-quote" id="cards-quote" hidden></p>
    </div>
    <div class="cards-row" id="cards-row"></div>
    <div class="cards-foot">
      <button id="btn-reroll" type="button" class="btn">Relancer <b id="reroll-n"></b></button>
      <span class="hint" id="cards-hint">Touches <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> · <kbd>R</kbd> pour relancer</span>
    </div>
  </section>

  <section class="screen" id="pause" hidden>
    <div class="panel">
      <h2>Pause</h2>
      <div class="panel-cols">
        <div><h3>Vos épices</h3><ul class="list" id="pause-powers"></ul></div>
        <div><h3>Évolutions ennemies</h3><ul class="list" id="pause-evo"></ul></div>
      </div>
      <div class="row">
        <button id="btn-resume" type="button" class="btn primary">Reprendre</button>
        <button id="btn-quit" type="button" class="btn">Abandonner</button>
      </div>
    </div>
  </section>

  <section class="screen" id="over" hidden>
    <div class="panel">
      <div class="kicker" id="over-kicker"></div>
      <h2 id="over-title">Braises éteintes</h2>
      <p class="over-lore" id="over-lore"></p>
      <div class="stats">
        <div><b id="over-wave">0</b><span>vague atteinte</span></div>
        <div><b id="over-kills">0</b><span>ennemis vaincus</span></div>
        <div><b id="over-spices">0</b><span>épices réunies</span></div>
      </div>
      <div class="powers static" id="over-powers"></div>
      <div class="row">
        <button id="btn-retry" type="button" class="btn primary">Rejouer</button>
        <button id="btn-title" type="button" class="btn">Écran titre</button>
      </div>
    </div>
  </section>

  <section id="cine" hidden>
    <div class="cine-bar"></div>
    <div class="cine-credit" id="cine-credit" hidden><span class="role" id="cine-role"></span><span class="names" id="cine-names"></span></div>
    <div class="cine-logo" id="cine-logo" hidden>
      <div class="logo-jp jp">カイエン</div>
      <div class="logo">Cayenne<span class="seal jp" aria-hidden="true">辛</span></div>
      <p class="tagline">Une épice par victoire.</p>
    </div>
    <div class="cine-caption">
      <i id="cine-progress"></i>
      <div class="kicker" id="cine-kicker" hidden></div>
      <div class="cine-text" id="cine-text"></div>
      <i class="cine-next" aria-hidden="true"></i>
    </div>
    <button id="btn-skip" type="button" class="cine-skip">Passer <kbd>Échap</kbd></button>
  </section>

  <div id="vfx"></div>
  <div id="fade"></div>
</div>`;

export class UI {
  private game!: Game;
  private audio!: AudioSys;
  private input!: Input;
  private root: HTMLElement;
  private cache: Record<string, string> = {};
  private bannerTimer = 0;
  private hpLag = 1;
  private bossLag = 1;
  private cardsLocked = false;
  /** Lignes de narration en cours et nombre de caractères déjà révélés. */
  private typed: { on: HTMLElement; off: HTMLElement; full: string }[] = [];
  private typeN = 0;
  private typeLen = 0;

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
    const pg = this.$<HTMLCanvasElement>('portrait').getContext('2d')!;
    game.hero.compose(game.player);
    pg.drawImage(game.hero.canvas, game.hero.ax - 8, game.hero.ay - 21, 16, 14, 0, 0, 16, 14);

    const click = (id: string, f: () => void) =>
      this.$(id).addEventListener('click', (e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).blur();
        f();
      });
    click('btn-start', () => this.start());
    click('btn-story', () => this.story());
    this.$('cine').addEventListener('click', () => game.storyAdvance());
    this.$('btn-skip').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      game.storySkip();
    });
    click('btn-retry', () => this.start());
    click('btn-title', () => game.toTitle());
    click('btn-resume', () => game.togglePause());
    click('btn-quit', () => game.toTitle());
    click('btn-pause', () => game.togglePause());
    click('btn-mute', () => this.setMuted(audio.toggleMute()));
    click('btn-reroll', () => game.reroll());

    input.attachTouch(this.$('stick-zone'), this.$('stick-knob'), this.$('stick-base'), this.$('t-attack'), this.$('t-dash'), this.$('t-special'));
    if (window.matchMedia?.('(pointer: coarse)').matches) this.enableTouch();
  }

  private enableTouch(): void {
    if (this.cache.touch) return;
    this.cache.touch = '1';
    this.root.classList.add('touch');
    this.$('touch').hidden = this.game.state !== 'play';
    this.$('controls').hidden = true;
    this.$('controls-touch').hidden = false;
    this.$('cards-hint').hidden = true;
  }

  /** Lance une partie (premier geste utilisateur : on peut ouvrir le son). */
  start(): void {
    const g = this.game;
    const st = g.state;
    if ((st !== 'title' && st !== 'over') || g.cine) return;
    this.audio.init();
    // La toute première partie s'ouvre sur le prologue et le générique.
    if (st === 'title' && g.storyPending) g.playOpening(() => g.newRun());
    else g.newRun();
  }

  /** Rejoue le prologue et le générique depuis l'écran titre. */
  story(): void {
    const g = this.game;
    if (g.state !== 'title' || g.cine) return;
    this.audio.init();
    g.playOpening(() => g.toTitle());
  }

  setMuted(m: boolean): void {
    const b = this.$('btn-mute');
    b.classList.toggle('off', m);
    b.setAttribute('aria-pressed', String(m));
  }

  /** Affiche l'écran demandé et masque les autres. */
  screen(name: 'title' | 'play' | 'cards' | 'pause' | 'over' | 'cine'): void {
    for (const id of ['title', 'cards', 'pause', 'over', 'cine']) this.$(id).hidden = id !== name;
    this.$('hud').hidden = name === 'title' || name === 'cine';
    if (name === 'cine') this.$('banner').hidden = true;
    this.$('touch').hidden = !(this.cache.touch && name === 'play');
    this.root.classList.toggle('playing', name === 'play');
  }

  showTitle(best: { wave: number; kills: number }): void {
    this.screen('title');
    this.$('banner').hidden = true;
    const rec = this.$('record');
    rec.hidden = best.wave <= 0;
    rec.textContent = `Record · vague ${best.wave} · ${best.kills} vaincus`;
    this.$('btn-start').focus({ preventScroll: true });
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
    this.$('cards-kicker').textContent = g.director.isBossWave() ? `Gardien vaincu · vague ${g.director.wave}` : `Vague ${g.director.wave} terminée`;
    const said = g.director.isBossWave() && g.freed ? GUARDIANS[g.freed]?.freed : undefined;
    const quote = this.$('cards-quote');
    quote.hidden = !said;
    quote.textContent = said ?? '';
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
        <span class="c-top"><span class="c-rar">${rar.name}</span><span class="c-seal jp" aria-hidden="true">${def.kanji}</span></span>
        <span class="c-art"><span class="c-kanji jp" aria-hidden="true">${def.kanji}</span></span>
        <span class="c-text">
          <span class="c-name">${def.name}</span>
          <span class="c-title">${def.title}${cur > 0 ? ` · niv. ${lvl}` : ''}</span>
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
    const extra = this.$('cards-quote').hidden ? 0 : 34;
    const z = stack ? Math.min(1, w / 340, (h - 170 - extra) / 372) : Math.min(1.15, w / 720, (h - 150 - extra) / 340);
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
    const ul = this.$('pause-powers');
    ul.innerHTML = '';
    const owned = Object.entries(g.player.powers);
    if (!owned.length) ul.innerHTML = '<li class="empty">Aucune pour l\'instant : terminez une vague.</li>';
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
    if (!muts.length) ev.innerHTML = '<li class="empty">Les ennemis n\'ont pas encore évolué.</li>';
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
    this.$('over-kicker').textContent = record ? 'Nouveau record' : g.world.biome.name;
    const freed = g.director.act - 1;
    this.$('over-lore').textContent =
      (freed > 0 ? `${freed} gardien${freed > 1 ? 's' : ''} délivré${freed > 1 ? 's' : ''}. ` : 'La Fadeur garde ses terres. ') + 'Mais une graine de piment repousse toujours.';
    this.$('over-wave').textContent = String(g.director.wave);
    this.$('over-kills').textContent = String(g.kills);
    const owned = Object.entries(g.player.powers);
    this.$('over-spices').textContent = String(owned.reduce((a, [, l]) => a + l, 0));
    const el = this.$('over-powers');
    el.innerHTML = '';
    for (const [id, lvl] of owned) el.appendChild(this.powerChip(UPGRADE_BY_ID[id], lvl));
    this.$('btn-retry').focus({ preventScroll: true });
  }

  // ── Cinématique : narration, cartons de générique, logo ───────────────────

  /** Installe le texte d'un tableau ; la narration s'écrit ensuite lettre à lettre. */
  cine(o: CineOpts): void {
    const kicker = this.$('cine-kicker');
    kicker.hidden = !o.kicker;
    kicker.textContent = o.kicker ?? '';
    const box = this.$('cine-text');
    box.innerHTML = '';
    this.typed = (o.text ?? []).map((full) => {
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
    this.typeLen = this.typed.reduce((n, l) => n + l.full.length, 0);
    const credit = this.$('cine-credit');
    credit.hidden = !o.credit;
    if (o.credit) {
      this.$('cine-role').textContent = o.credit[0];
      this.$('cine-names').textContent = o.credit[1];
      credit.classList.toggle('alt', o.index % 2 === 1);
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
    this.$('cine').classList.toggle('credits', !!o.credit || o.logo);
  }

  cineTyping(): boolean {
    return this.typeN < this.typeLen;
  }

  /** Affiche d'un coup toute la narration du tableau. */
  cineReveal(): void {
    this.typeN = this.typeLen;
    this.paintType();
  }

  cineTick(dt: number, progress: number): void {
    if (this.cineTyping()) {
      const before = Math.floor(this.typeN);
      this.typeN = Math.min(this.typeLen, this.typeN + dt * TYPE_CPS);
      if (Math.floor(this.typeN) !== before) this.paintType();
    }
    this.set('cine-progress', 'w', (progress * 100).toFixed(1), (el, v) => (el.style.width = v + '%'));
    this.set('cine', 'done', this.typeLen && !this.cineTyping() ? '1' : '', (el, v) => el.classList.toggle('done', !!v));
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
    this.typed = [];
    this.typeN = this.typeLen = 0;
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

  flash(kind: 'hurt' | 'heal'): void {
    const el = this.$('vfx');
    el.classList.remove('hurt', 'heal');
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
    this.set('vfx', 'low', frac < 0.3 && g.state === 'play' ? '1' : '', (el, v) => el.classList.toggle('low', !!v));
    this.set('dash-pips', 'n', `${p.dashMax}:${p.dashCharges}`, (el) => {
      el.innerHTML = Array.from({ length: p.dashMax }, (_, i) => `<i class="${i < p.dashCharges ? 'on' : ''}"></i>`).join('');
    });
    const spec = p.specT <= 0 ? 1 : 1 - p.specT / p.specMax;
    this.set('spec-fill', 'w', (spec * 100).toFixed(0), (el, v) => (el.style.width = v + '%'));
    this.set('spec', 'r', spec >= 1 ? '1' : '', (el, v) => el.classList.toggle('ready', !!v));
    this.set('act-kanji', 't', g.world.biome.kanji, (el, v) => (el.textContent = v));
    this.set('wave-label', 't', d.wave > 0 ? `Vague ${d.wave}` : `Acte ${roman(d.act)}`, (el, v) => (el.textContent = v));
    const left = d.remaining(g);
    const sub = d.phase === 'spawn' ? (left === 1 ? '1 ennemi restant' : `${left} ennemis restants`) : d.phase === 'clear' ? 'Vague terminée' : g.world.biome.name;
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
