// Tout le son est synthétisé : bruitages WebAudio et un thème de combat procédural
// (gamme japonaise hirajōshi, basse, arpège, percussions façon taiko).

import { Rng } from './rng';

export type Sfx =
  | 'slash' | 'slash3' | 'hit' | 'crit' | 'kill' | 'dash' | 'hurt' | 'special' | 'shoot'
  | 'hover' | 'pick' | 'wave' | 'clear' | 'boss' | 'boom' | 'zap' | 'heal' | 'spawn'
  | 'shield' | 'over' | 'parry' | 'start' | 'reroll';

type Mode = 'off' | 'calm' | 'battle' | 'boss';

const PROG = [0, -4, -2, -5]; // La, Fa, Sol, Mi
const MAJOR = [false, true, true, false];
const SCALE = [0, 2, 3, 7, 8, 12, 14, 15, 19, 20]; // hirajōshi sur deux octaves

export class AudioSys {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private musicLP!: BiquadFilterNode;
  private noiseBuf!: AudioBuffer;
  private last: Record<string, number> = {};
  private mode: Mode = 'off';
  private step = 0;
  private nextT = 0;
  private timer: number | null = null;
  private melody: number[] = [];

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
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.55;
    this.sfxBus.connect(this.master);
    this.musicLP = ctx.createBiquadFilter();
    this.musicLP.type = 'lowpass';
    this.musicLP.frequency.value = 800;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.2;
    this.musicBus.connect(this.musicLP).connect(this.master);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.newMelody(1);
    void ctx.resume();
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

  sfx(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.035) return;
    this.last[name] = now;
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
      case 'over':
        [12, 8, 7, 3, 0].forEach((n, i) => this.tone('square', 220 * 2 ** (n / 12), 220 * 2 ** (n / 12), 0.34, 0.12, i * 0.16));
        this.tone('sawtooth', 110, 41, 1.2, 0.2, 0.7);
        break;
    }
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

  setMode(mode: Mode): void {
    const ctx = this.ctx;
    this.mode = mode;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.musicLP.frequency.setTargetAtTime(mode === 'calm' ? 750 : 11000, t, 0.25);
    this.musicBus.gain.setTargetAtTime(mode === 'off' ? 0 : mode === 'calm' ? 0.16 : 0.2, t, 0.2);
    if (mode !== 'off' && this.timer === null) {
      this.nextT = t + 0.06;
      this.timer = window.setInterval(() => this.schedule(), 25);
    }
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || this.mode === 'off' || ctx.state !== 'running') return;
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
