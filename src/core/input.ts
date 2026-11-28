// Entrées unifiées : clavier (positions physiques, donc ZQSD comme WASD), souris, tactile, manette.
//
// Manette (disposition standard) : stick gauche bouger, stick droit viser, R2 (RT) tirer,
// X / L2 (LT) frapper, A / R1 (RB) ruée, L1 (LB) Ultime, Y tir secondaire, Start pause. Dans les
// menus : croix ou stick gauche pour choisir, A pour valider, B pour revenir, Y pour relancer les
// cartes. Vibrations : `rumble`.

/** Boutons de la disposition standard. */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
export type NavDir = 'up' | 'down' | 'left' | 'right';

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  /** Position du pointeur en pixels CSS, relative au canvas. */
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  rightDown = false;
  /** Vrai tant que la dernière visée vient de la souris. */
  usingMouse = false;
  usingTouch = false;

  // Tactile
  stickX = 0;
  stickY = 0;
  touchAttack = false;
  touchSpecial = false;
  private touchDash = false;
  private touchTap = false;
  /** Clic gauche enfoncé depuis la dernière image (même relâché aussitôt). */
  private mouseTap = false;

  // Manette
  private padMoveX = 0;
  private padMoveY = 0;
  padAimX = 0;
  padAimY = 0;
  private padAttack = false;
  private padSpecial = false;
  private padDashPrev = false;
  private padDash = false;
  private padAttackPrev = false;
  private padTap = false;
  private padOk = true;
  /** Boutons enfoncés à cette image et à la précédente (appuis = fronts montants). */
  private padNow: boolean[] = [];
  private padPrev: boolean[] = [];
  private padIndex = -1;
  /** Vrai tant que la dernière entrée vient de la manette (focus visible, vibrations). */
  usingPad = false;
  /** Navigation au stick dans les menus : direction tenue et délai avant répétition. */
  private navHeld: NavDir | null = null;
  private navT = 0;
  private navOut: NavDir | null = null;
  /** Intensité des vibrations (réglages), et fin de la vibration en cours avec sa force. */
  rumbleScale = 1;
  private rumbleEnd = 0;
  private rumbleMag = 0;
  private touchUlt = false;
  private touchAlt = false;
  /** Clic droit enfoncé depuis la dernière image, clic molette (tir secondaire). */
  private rightTap = false;
  private middleTap = false;
  /** Tir tenu à l'image précédente (pour reconnaître un nouvel appui). */
  private specialPrev = false;
  private specialEdge = false;
  /** Manette branchée ou débranchée depuis la dernière image (pour l'annoncer). */
  padEvent: 'on' | 'off' | null = null;
  private padSeen = false;

  onFirstGesture: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      this.usingPad = false;
      // Attaquer au clavier rend la visée automatique jusqu'au prochain mouvement de souris.
      if (e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'KeyL') this.usingMouse = false;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      this.gesture();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.rightDown = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.setMouse(e);
      this.usingMouse = true;
      this.usingPad = false;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.gesture();
      if (e.pointerType === 'touch') {
        this.usingTouch = true;
        return;
      }
      this.setMouse(e);
      this.usingMouse = true;
      if (e.button === 0) this.mouseDown = this.mouseTap = true;
      if (e.button === 2) this.rightDown = this.rightTap = true;
      if (e.button === 1) {
        this.middleTap = true;
        e.preventDefault();
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.rightDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // Le premier geste, où qu'il soit sur la page (écran titre compris), ouvre le son.
    window.addEventListener('pointerdown', () => this.gesture(), { capture: true });
  }

  private gesture(): void {
    if (this.onFirstGesture) {
      const f = this.onFirstGesture;
      this.onFirstGesture = null;
      f();
    }
  }

  private setMouse(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - r.left;
    this.mouseY = e.clientY - r.top;
  }

  /** Branche le stick virtuel et les boutons tactiles. */
  attachTouch(zone: HTMLElement, knob: HTMLElement, base: HTMLElement, btnAttack: HTMLElement, btnDash: HTMLElement, btnSpecial: HTMLElement, btnUlt: HTMLElement, btnAlt?: HTMLElement): void {
    let id = -1;
    let ox = 0;
    let oy = 0;
    const R = 46;
    const end = () => {
      id = -1;
      this.stickX = 0;
      this.stickY = 0;
      base.hidden = true;
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      this.usingTouch = true;
      this.usingMouse = false;
      this.gesture();
      id = e.pointerId;
      zone.setPointerCapture(id);
      const r = zone.getBoundingClientRect();
      ox = e.clientX;
      oy = e.clientY;
      base.hidden = false;
      base.style.left = `${ox - r.left}px`;
      base.style.top = `${oy - r.top}px`;
      knob.style.transform = 'translate(-50%, -50%)';
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox;
      let dy = e.clientY - oy;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.stickX = dx / R;
      this.stickY = dy / R;
    });
    zone.addEventListener('pointerup', (e) => e.pointerId === id && end());
    zone.addEventListener('pointercancel', (e) => e.pointerId === id && end());

    const hold = (el: HTMLElement, set: (v: boolean) => void) => {
      el.addEventListener('pointerdown', (e) => {
        this.usingTouch = true;
        this.usingMouse = false;
        this.gesture();
        el.setPointerCapture(e.pointerId);
        el.classList.add('down');
        set(true);
        e.preventDefault();
      });
      const up = () => {
        el.classList.remove('down');
        set(false);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold(btnAttack, (v) => {
      this.touchAttack = v;
      if (v) this.touchTap = true;
    });
    hold(btnSpecial, (v) => (this.touchSpecial = v));
    hold(btnDash, (v) => {
      if (v) this.touchDash = true;
    });
    hold(btnUlt, (v) => {
      if (v) this.touchUlt = true;
    });
    if (btnAlt)
      hold(btnAlt, (v) => {
        if (v) this.touchAlt = true;
      });
  }

  /** À appeler une fois par image, avant la logique. */
  poll(dt = 1 / 60): void {
    this.padMoveX = this.padMoveY = this.padAimX = this.padAimY = 0;
    this.padAttack = this.padSpecial = false;
    [this.padPrev, this.padNow] = [this.padNow, this.padPrev];
    this.padNow.length = 0;
    let found = false;
    // Dans un cadre intégré sans permission « gamepad », l'appel lève une exception :
    // on renonce alors à la manette plutôt que de casser la boucle de jeu.
    let pads: (Gamepad | null)[] = [];
    if (this.padOk) {
      try {
        pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
      } catch {
        this.padOk = false;
      }
    }
    for (const p of pads) {
      if (!p || !p.connected) continue;
      found = true;
      this.padIndex = p.index;
      for (let i = 0; i < p.buttons.length; i++) this.padNow[i] = !!p.buttons[i]?.pressed || (p.buttons[i]?.value ?? 0) > 0.5;
      const dz = (v: number) => (Math.abs(v) < 0.22 ? 0 : v);
      this.padMoveX = dz(p.axes[0] ?? 0);
      this.padMoveY = dz(p.axes[1] ?? 0);
      this.padAimX = dz(p.axes[2] ?? 0);
      this.padAimY = dz(p.axes[3] ?? 0);
      const b = (i: number) => !!p.buttons[i]?.pressed;
      this.padAttack = b(PAD.X) || b(PAD.LT) || (p.buttons[PAD.LT]?.value ?? 0) > 0.5;
      if (this.padAttack && !this.padAttackPrev) this.padTap = true;
      this.padAttackPrev = this.padAttack;
      this.padSpecial = b(PAD.RT) || (p.buttons[PAD.RT]?.value ?? 0) > 0.35;
      const dash = b(0) || b(5);
      if (dash && !this.padDashPrev) this.padDash = true;
      this.padDashPrev = dash;
      if (this.padMoveX || this.padMoveY || this.padAttack) this.usingMouse = false;
      if (this.padMoveX || this.padMoveY || this.padAimX || this.padAimY || this.padNow.some((v, i) => v && !this.padPrev[i])) {
        this.usingPad = true;
        this.usingMouse = false;
      }
      break;
    }
    if (found !== this.padSeen) {
      this.padEvent = found ? 'on' : 'off';
      this.padSeen = found;
      if (!found) this.usingPad = false;
    }
    // Navigation des menus : la croix donne un pas par appui ; le stick, un pas, puis un pas
    // toutes les 0,14 s tant qu'on le tient, après un premier délai.
    const sp = this.specialHeld();
    this.specialEdge = (sp && !this.specialPrev) || this.rightTap;
    this.specialPrev = sp;
    this.navOut = this.padHit(PAD.UP) ? 'up' : this.padHit(PAD.DOWN) ? 'down' : this.padHit(PAD.LEFT) ? 'left' : this.padHit(PAD.RIGHT) ? 'right' : null;
    const sx = this.padMoveX;
    const sy = this.padMoveY;
    const held: NavDir | null = Math.max(Math.abs(sx), Math.abs(sy)) < 0.6 ? null : Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 'right' : 'left') : sy > 0 ? 'down' : 'up';
    if (held !== this.navHeld) {
      this.navHeld = held;
      this.navT = 0.36;
      if (held && !this.navOut) this.navOut = held;
    } else if (held) {
      this.navT -= dt;
      if (this.navT <= 0) {
        this.navT = 0.14;
        if (!this.navOut) this.navOut = held;
      }
    }
  }

  /** Une manette est branchée (et s'est déjà signalée au navigateur). */
  get padConnected(): boolean {
    return this.padSeen;
  }

  /** Bouton de manette enfoncé à cette image (et pas à la précédente). */
  padHit(i: number): boolean {
    return !!this.padNow[i] && !this.padPrev[i];
  }

  /** Pas de navigation dans un menu (croix, stick gauche, ou flèches du clavier si `keys`). */
  nav(keys: boolean): NavDir | null {
    if (this.navOut) return this.navOut;
    if (!keys) return null;
    return this.hit('ArrowUp') ? 'up' : this.hit('ArrowDown') ? 'down' : this.hit('ArrowLeft') ? 'left' : this.hit('ArrowRight') ? 'right' : null;
  }

  /** Vibration de la manette : `strong` (moteur lourd) et `weak` (moteur léger) de 0 à 1. Une
   * secousse plus faible ne coupe pas une plus forte en cours. Sans manette en main, rien. */
  rumble(strong: number, weak: number, ms: number): void {
    if (!this.usingPad || this.rumbleScale <= 0 || this.padIndex < 0 || !this.padOk) return;
    const now = performance.now();
    const mag = Math.max(strong, weak);
    if (now < this.rumbleEnd && mag < this.rumbleMag) return;
    let pad: Gamepad | null = null;
    try {
      pad = navigator.getGamepads?.()[this.padIndex] ?? null;
    } catch {
      return;
    }
    const act = (pad as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null)?.vibrationActuator;
    if (!act?.playEffect) return;
    const k = this.rumbleScale;
    this.rumbleEnd = now + ms;
    this.rumbleMag = mag;
    act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong * k), weakMagnitude: Math.min(1, weak * k) }).catch(() => {});
  }

  /** À appeler en fin d'image : oublie les appuis ponctuels. */
  endFrame(): void {
    this.pressed.clear();
    this.touchDash = false;
    this.padDash = false;
    this.mouseTap = this.touchTap = this.padTap = false;
    this.touchUlt = this.touchAlt = false;
    this.rightTap = this.middleTap = false;
    this.navOut = null;
    this.padEvent = null;
  }

  down(code: string): boolean {
    return this.keys.has(code);
  }

  hit(...codes: string[]): boolean {
    for (const c of codes) if (this.pressed.has(c)) return true;
    return false;
  }

  /** Vecteur de déplacement, norme ≤ 1. */
  move(): [number, number] {
    let x = 0;
    let y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    x += this.stickX + this.padMoveX;
    y += this.stickY + this.padMoveY;
    // La croix de la manette déplace aussi Cayenne.
    if (this.padNow[PAD.LEFT]) x -= 1;
    if (this.padNow[PAD.RIGHT]) x += 1;
    if (this.padNow[PAD.UP]) y -= 1;
    if (this.padNow[PAD.DOWN]) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return [x, y];
  }

  attackHeld(): boolean {
    return this.mouseDown || this.down('KeyJ') || this.touchAttack || this.padAttack;
  }

  /** Appui sur l'attaque pendant cette image : le jeu le garde en mémoire un instant. */
  attackPressed(): boolean {
    return this.mouseTap || this.hit('KeyJ') || this.touchTap || this.padTap;
  }

  specialHeld(): boolean {
    return this.rightDown || this.down('KeyK') || this.touchSpecial || this.padSpecial;
  }

  /** Nouvel appui sur Tirer à cette image (le rechargement parfait se joue d'un appui franc). */
  firePressed(): boolean {
    return this.specialEdge || this.hit('KeyK');
  }

  /** Tir secondaire : E (ou O à côté de J K L I), clic molette, Y à la manette, bouton tactile. */
  altPressed(): boolean {
    return this.hit('KeyE', 'KeyO') || this.middleTap || this.padHit(PAD.Y) || this.touchAlt;
  }

  /** Déclenche l'Ultime : F (ou I à côté de J K L), LB à la manette, bouton tactile. */
  ultPressed(): boolean {
    return this.hit('KeyF', 'KeyI') || this.padHit(PAD.LB) || this.touchUlt;
  }

  /** Valider, revenir, pause, à la manette. */
  padConfirm(): boolean {
    return this.padHit(PAD.A);
  }
  padBack(): boolean {
    return this.padHit(PAD.B);
  }
  padStart(): boolean {
    return this.padHit(PAD.START);
  }

  dashPressed(): boolean {
    return this.hit('Space', 'ShiftLeft', 'ShiftRight', 'KeyL') || this.touchDash || this.padDash;
  }
}
