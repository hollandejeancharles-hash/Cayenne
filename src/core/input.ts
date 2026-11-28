// Entrées unifiées : clavier (positions physiques, donc ZQSD comme WASD), souris, tactile, manette.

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

  onFirstGesture: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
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
      if (e.button === 2) this.rightDown = true;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.rightDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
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
  attachTouch(zone: HTMLElement, knob: HTMLElement, base: HTMLElement, btnAttack: HTMLElement, btnDash: HTMLElement, btnSpecial: HTMLElement): void {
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
  }

  /** À appeler une fois par image, avant la logique. */
  poll(): void {
    this.padMoveX = this.padMoveY = this.padAimX = this.padAimY = 0;
    this.padAttack = this.padSpecial = false;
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
      const dz = (v: number) => (Math.abs(v) < 0.22 ? 0 : v);
      this.padMoveX = dz(p.axes[0] ?? 0);
      this.padMoveY = dz(p.axes[1] ?? 0);
      this.padAimX = dz(p.axes[2] ?? 0);
      this.padAimY = dz(p.axes[3] ?? 0);
      const b = (i: number) => !!p.buttons[i]?.pressed;
      this.padAttack = b(2) || b(7);
      if (this.padAttack && !this.padAttackPrev) this.padTap = true;
      this.padAttackPrev = this.padAttack;
      this.padSpecial = b(3) || b(1) || b(6);
      const dash = b(0) || b(5);
      if (dash && !this.padDashPrev) this.padDash = true;
      this.padDashPrev = dash;
      if (this.padMoveX || this.padMoveY || this.padAttack) this.usingMouse = false;
      break;
    }
  }

  /** À appeler en fin d'image : oublie les appuis ponctuels. */
  endFrame(): void {
    this.pressed.clear();
    this.touchDash = false;
    this.padDash = false;
    this.mouseTap = this.touchTap = this.padTap = false;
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
    return this.rightDown || this.down('KeyK') || this.down('KeyE') || this.touchSpecial || this.padSpecial;
  }

  dashPressed(): boolean {
    return this.hit('Space', 'ShiftLeft', 'ShiftRight', 'KeyL') || this.touchDash || this.padDash;
  }
}
