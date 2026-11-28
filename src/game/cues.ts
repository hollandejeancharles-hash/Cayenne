// Signaux d'attaque, façon Returnal : chaque annonce d'attaque ennemie (`e.tele`) déclenche, au
// moment où elle commence, un court signal propre à sa sorte — frappe au corps à corps ou souffle
// (`cone`), charge, trait, piqué ou tir tendu (`line`), frappe au sol, explosion ou surgissement
// (`circle`), incantation de tir (`charge`) — ainsi que les zones d'impact annoncées au sol et le
// départ des mines. On entend venir l'attaque même hors du champ de regard, et l'on reconnaît sa
// sorte à l'oreille. Le signal est placé à gauche ou à droite, plus doux de loin, un peu plus
// présent quand l'ennemi est dans le dos de Cayenne ou au bord de l'écran ; les gardiens ont une
// variante plus grave. Les sons viennent de scripts/sfx.py (« cue-… »), joués par `AudioSys.cue` ;
// le réglage « Signaux d'attaque » les coupe.

import type { Cue } from '../core/audio';
import type { Enemy, Telegraph } from './enemies';
import type { Game } from './game';

/** Dernier signal de chaque ennemi (sorte, temps de jeu) : une annonce qui disparaît une image
 * et revient ne se fait pas entendre deux fois. */
const last = new WeakMap<Enemy, { kind: Cue; t: number }>();

/** À appeler juste après l'IA d'un ennemi, `was` étant son annonce de l'image d'avant : une
 * annonce qui commence (aucune avant, une autre sorte, ou la même qui repart de zéro) donne son
 * signal. */
export function teleCue(g: Game, e: Enemy, was: Telegraph | null): void {
  const t = e.tele;
  if (!t) return;
  if (was && was.kind === t.kind && t.p >= was.p - 0.3) return;
  const prev = last.get(e);
  if (prev && prev.kind === t.kind && g.time - prev.t < 0.3) return;
  last.set(e, { kind: t.kind, t: g.time });
  attackCue(g, t.kind, e.x, e.y, !!e.boss);
}

/** Signal `kind` pour une menace en (x, y) : panoramique selon sa place à l'écran (comme
 * `Game.sfxAt`), volume selon sa distance à Cayenne. */
export function attackCue(g: Game, kind: Cue, x: number, y: number, boss = false): void {
  if (!g.settings.cues) return;
  const p = g.player;
  const dx = x - p.x;
  const dy = y - p.y;
  const d = Math.hypot(dx, dy);
  // Plein jusqu'à 90 px de Cayenne, puis de plus en plus doux : moitié moins vers 400 px.
  const far = Math.max(0, Math.min(1, (d - 90) / 310));
  let gain = 1 - 0.5 * far * far * (3 - 2 * far);
  // Dans son dos (à l'opposé de sa visée) ou au bord de l'écran : là où l'œil ne le voit pas venir.
  const z = Math.max(0.5, g.zoom);
  const edge = Math.max(Math.abs(x - g.cam.x) / (g.r.vw / (2 * z)), Math.abs(y - g.cam.y) / (g.r.vh / (2 * z)));
  const behind = d > 24 && (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / d < -0.3;
  if (behind || edge > 0.8) gain *= 1.3;
  // Un gardien s'entend toujours.
  if (boss) gain = Math.max(gain, 0.85);
  g.audio.cue(kind, Math.max(-1, Math.min(1, (x - g.cam.x) / 180)) * 0.8, gain, boss);
}
