// Élites à variantes : chaque élite porte une variante (deux à partir du troisième acte), tirée
// parmi six. Chacune a un comportement qu'on reconnaît d'un coup d'œil (couleur de halo, petit
// kanji au-dessus d'elle, signe propre) et qu'on apprend à contrer, dans l'esprit de Returnal.
//
// Ce module garde les variantes et leurs accroches dans le jeu : le tirage (`makeEnemy`), l'IA
// (écho des salves, vitesse), l'état de chaque image, les coups reçus (bouclier, lien), la mort
// (explosion, carnet) et le dessin. Aucune variante ne prend de tour d'attaque de plus que ceux
// accordés par `Game.mayAttack` : l'écho rejoue une salve dans le tour déjà obtenu, et rien n'est
// tiré depuis l'extérieur de l'écran.

import { T } from '../core/i18n';
import { drawSprite, OUTLINE, silhouette, type Sprite } from '../core/pixel';
import { angDiff, TAU } from '../core/rng';
import type { Enemy, Shot } from './enemies';
import type { Bullet, Game } from './game';
import { note } from './meta';

export type AffixId = 'shield' | 'echo' | 'swift' | 'bond' | 'blast' | 'brood';

export interface AffixDef {
  id: AffixId;
  name: string;
  kanji: string;
  /** Couleur du halo, de l'étiquette et des signes propres à la variante. */
  color: string;
  /** Ce qu'elle fait (Carnet). */
  desc: string;
  /** Comment la contrer (Carnet), et en quelques mots (annonce de la première rencontre). */
  hint: string;
  tip: string;
  /** Espèces qui ne la reçoivent jamais : leur comportement la rendrait vaine ou injuste. */
  not: string[];
}

export const AFFIXES: AffixDef[] = [
  {
    id: 'shield', name: T('Bouclier', 'Shield'), kanji: '盾', color: '#8fd0ff',
    desc: T('Un arc de lumière tourné vers Cayenne arrête ses balles et amortit ses coups de face ; il pivote lentement.', 'An arc of light turned towards Cayenne stops his bullets and dulls his blows from the front; it turns slowly.'),
    hint: T('Contournez-la pour frapper de dos, ou brisez l’arc d’un coup chargé ou d’un tir secondaire.', 'Circle around to strike from behind, or shatter the arc with a charged strike or an alt shot.'),
    tip: T('frappez-la de dos, ou d’un coup chargé', 'strike it from behind, or with a charged strike'),
    not: ['flam'],
  },
  {
    id: 'echo', name: T('Écho', 'Echo'), kanji: '響', color: '#c39bff',
    desc: T('Chacune de ses salves revient une fois, en miroir, un tiers de seconde plus tard.', 'Each of its volleys comes back once, mirrored, a third of a second later.'),
    hint: T('Esquivez deux fois : un cercle mauve se resserre sur elle avant que l’écho parte.', 'Dodge twice: a mauve ring tightens around it before the echo fires.'),
    tip: T('chaque salve revient, en miroir', 'every volley comes back, mirrored'),
    not: ['flam', 'octopus', 'bomber'],
  },
  {
    id: 'swift', name: T('Rapide', 'Swift'), kanji: '迅', color: '#e6ff6a',
    desc: T('Se déplace et reprend ses attaques bien plus vite ; des images rémanentes la suivent.', 'Moves and readies its attacks much faster; afterimages trail behind it.'),
    hint: T('Ses annonces durent autant que d’habitude : guettez-les, et gardez une ruée.', 'Its warnings last just as long as usual: watch for them, and keep a dash ready.'),
    tip: T('vive, mais ses annonces durent autant', 'fast, but its warnings last as long'),
    not: ['flam'],
  },
  {
    id: 'bond', name: T('Lien', 'Bond'), kanji: '絆', color: '#ff8ae0',
    desc: T('Un fil la relie à un allié proche : elle encaisse avec lui les coups qu’il reçoit, et il n’en garde pas la moitié.', 'A thread binds it to a nearby ally: it shares the blows the ally takes, and the ally keeps less than half.'),
    hint: T('Abattez-la d’abord, ou éloignez l’allié : le fil casse.', 'Bring it down first, or draw the ally away: the thread snaps.'),
    tip: T('abattez-la avant son allié', 'bring it down before its ally'),
    not: [],
  },
  {
    id: 'blast', name: T('Explosive', 'Explosive'), kanji: '爆', color: '#ff7a3a',
    desc: T('À sa mort, un cercle s’allume au sol : 0,6 s plus tard, il éclate en anneau d’orbes.', 'When it dies, a circle lights up on the ground: 0.6 s later, it bursts into a ring of orbs.'),
    hint: T('Dès qu’elle tombe, sortez du cercle d’une ruée.', 'As soon as it falls, dash out of the circle.'),
    tip: T('éclate à sa mort : sortez du cercle', 'bursts when it dies: leave the circle'),
    not: ['flam'],
  },
  {
    id: 'brood', name: T('Couveuse', 'Brood'), kanji: '孵', color: '#8aff8a',
    desc: T('Sous la moitié de ses PV, elle fait éclore deux petites bêtes.', 'Below half health, it hatches two small creatures.'),
    hint: T('Achevez-la d’un trait, ou gardez un coup large pour la nichée.', 'Finish it in one go, or keep a wide strike ready for the brood.'),
    tip: T('fait éclore une nichée à mi-vie', 'hatches a brood at half health'),
    not: ['larva', 'mouse', 'shaman'],
  },
];

export const AFFIX: Record<AffixId, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a])) as Record<AffixId, AffixDef>;

interface Trail {
  x: number;
  y: number;
  f: Sprite;
  sx: number;
  sy: number;
}

/** État d'une élite à variantes. */
export interface Affix {
  ids: AffixId[];
  /** Bouclier : orientation, brisé ou non, éclat d'un coup paré, dernier « Paré » affiché. */
  guardA: number;
  broken: boolean;
  hitT: number;
  parryT: number;
  /** Écho : temps avant le retour de la salve (le cercle mauve se resserre). */
  echoT: number;
  /** Lien : l'allié protégé, le temps avant d'en chercher un autre, l'éclat d'un coup partagé. */
  ward: Enemy | null;
  wardT: number;
  pulse: number;
  /** Couveuse : déjà éclose. */
  hatched: boolean;
  /** Première image hors du portail déjà vue (annonce de la rencontre). */
  met: boolean;
  /** Rapide : images rémanentes. */
  trail: Trail[];
  trailT: number;
  /** Haut du sprite à la dernière image dessinée (étiquette). */
  top: number;
}

// ── Réglages ──

/** Demi-ouverture de l'arc du bouclier, sa vitesse de rotation (rad/s), ce qui passe d'un coup
 * paré, et l'écart entre une salve et son écho. */
const GUARD_HALF = 1.0;
const GUARD_TURN = 1.3;
const GUARD_KEEP = 0.2;
const ECHO_DELAY = 0.35;
/** Rapide : vitesse, et récupération des attaques (en plus du temps qui passe). */
const SWIFT_SPEED = 1.4;
const SWIFT_CD = 0.6;
/** Lien : part des coups gardée par l'allié, part encaissée par l'élite, portées. */
const BOND_KEEP = 0.4;
const BOND_TAKE = 0.4;
const BOND_REACH = 120;
const BOND_SNAP = 170;

const has = (A: Affix, id: AffixId): boolean => A.ids.includes(id);
const guardR = (e: Enemy): number => e.r + 5;

/** Variantes d'une élite qui compte (une élite que l'entraînement a rendue ordinaire n'en a plus). */
function live(e: Enemy): Affix | null {
  return e.elite && e.affix ? e.affix : null;
}

function fresh(ids: AffixId[], a: number): Affix {
  return { ids, guardA: a, broken: false, hitT: 0, parryT: 0, echoT: 0, ward: null, wardT: 0, pulse: 0, hatched: false, met: false, trail: [], trailT: 0, top: 0 };
}

/** Allié protégé → élite qui le protège. */
const wards = new WeakMap<Enemy, Enemy>();
/** Variantes déjà annoncées dans cette partie. */
const seen = new Set<AffixId>();

/** Nouvelle partie : chaque variante sera de nouveau annoncée à sa première rencontre. */
export function resetElites(): void {
  seen.clear();
  tape = null;
}

/** Tirage à la naissance d'une élite : une variante, deux à partir du troisième acte. */
export function rollAffix(g: Game, e: Enemy): Affix | null {
  const pool = AFFIXES.filter((a) => !a.not.includes(e.def.id));
  const n = g.director.act >= 3 || g.director.wave >= 15 ? 2 : 1;
  const ids: AffixId[] = [];
  while (ids.length < n && pool.length) ids.push(pool.splice(g.rng.int(0, pool.length - 1), 1)[0].id);
  return ids.length ? fresh(ids, Math.atan2(g.player.y - e.y, g.player.x - e.x)) : null;
}

/** Débogage et tests : impose des variantes à un ennemi (il devient une élite ; sans variante,
 * une élite ordinaire). */
export function forceAffix(g: Game, e: Enemy, ids: AffixId[]): Affix | null {
  const ok = ids.filter((id) => id in AFFIX);
  e.elite = true;
  e.affix = ok.length ? fresh(ok, Math.atan2(g.player.y - e.y, g.player.x - e.x)) : null;
  return e.affix;
}

/** Couleur du halo d'une élite (celle de sa première variante). */
export function eliteHue(e: Enemy): string {
  const A = live(e);
  return A && A.ids.length ? AFFIX[A.ids[0]].color : '#ffc857';
}

// ── Écho : les salves sont enregistrées pendant l'IA, puis rejouées ──

interface TapeShot {
  dx: number;
  dy: number;
  a: number;
  speed: number;
  dmg: number;
  shot: Shot;
  life: number;
  o: Partial<Bullet>;
}
interface TapeShock {
  dx: number;
  dy: number;
  speed: number;
  max: number;
  dmg: number;
  o: { gap?: number; gapA?: number; w?: number };
}
interface Tape {
  e: Enemy;
  ox: number;
  oy: number;
  shots: TapeShot[];
  shocks: TapeShock[];
}
/** Salve en cours d'enregistrement : pendant l'IA d'une élite à écho, ou pendant un tir différé
 * qu'elle a programmé (`g.after`) — chacun revient alors à son tour, un instant après être parti. */
let tape: Tape | null = null;

/** D'où partent les tirs (comme `patterns.ts`). */
function origin(e: Enemy): [number, number] {
  return [e.x, e.y - 6 * e.scale - e.z];
}

/** Accroche de `Game.enemyBullet` : note le projectile s'il naît d'une salve à rejouer. */
export function tapeShot(x: number, y: number, a: number, speed: number, dmg: number, shot: Shot, life: number, o: Partial<Bullet>): void {
  if (!tape) return;
  tape.shots.push({ dx: x - tape.ox, dy: y - tape.oy, a, speed, dmg, shot, life, o: { ...o } });
}

/** Accroche de `Game.shockwave` : note l'onde de choc d'une salve à rejouer. */
export function tapeShock(x: number, y: number, speed: number, max: number, dmg: number, o: { gap?: number; gapA?: number; w?: number }): void {
  if (!tape) return;
  tape.shocks.push({ dx: x - tape.e.x, dy: y - tape.e.y, speed, max, dmg, o: { ...o } });
}

/** Accroche de `Game.after` : un tir différé programmé pendant l'enregistrement d'une salve sera
 * lui aussi enregistré quand il partira, puis rejoué. */
export function tapeAfter(g: Game, f: () => void): () => void {
  if (!tape) return f;
  const e = tape.e;
  return () => record(g, e, f);
}

/** Joue `f` (l'IA, ou un tir différé) en enregistrant ce que l'élite tire, puis programme
 * l'écho. La salve n'est rejouée que dans un tour d'attaque obtenu par `mayAttack` : le tour est
 * prolongé jusqu'à l'écho, jamais pris une seconde fois. */
function record(g: Game, e: Enemy, f: () => void): void {
  const A = live(e);
  if (!A || e.dead || tape) {
    f();
    return;
  }
  const [ox, oy] = origin(e);
  const t: Tape = (tape = { e, ox, oy, shots: [], shocks: [] });
  try {
    f();
  } finally {
    tape = null;
  }
  if ((!t.shots.length && !t.shocks.length) || e.atk <= 0 || e.dead) return;
  const axis = Math.atan2(g.player.y - 7 - oy, g.player.x - ox);
  e.atk = Math.max(e.atk, ECHO_DELAY + 0.1);
  A.echoT = ECHO_DELAY;
  g.after(ECHO_DELAY, () => replay(g, e, t, axis));
}

/** Rejoue une salve en miroir de l'axe élite → Cayenne (pris au moment du tir) : les angles et
 * les positions sont reflétés, les spirales tournent dans l'autre sens, la brèche d'un mur
 * change de place. */
function replay(g: Game, e: Enemy, t: Tape, axis: number): void {
  const A = live(e);
  if (!A || e.dead || e.hidden || g.state !== 'play' || !g.onScreen(e.x, e.y - 6, 8)) return;
  const ux = Math.cos(axis);
  const uy = Math.sin(axis);
  const mirror = (dx: number, dy: number): [number, number] => {
    const k = 2 * (dx * ux + dy * uy);
    return [k * ux - dx, k * uy - dy];
  };
  const [ox, oy] = origin(e);
  for (const s of t.shots) {
    const [mx, my] = mirror(s.dx, s.dy);
    const o = { ...s.o };
    if (o.curve) o.curve = -o.curve;
    g.enemyBullet(ox + mx, oy + my, 2 * axis - s.a, s.speed, s.dmg, s.shot, s.life, o);
  }
  for (const w of t.shocks) {
    const [mx, my] = mirror(w.dx, w.dy);
    const o = { ...w.o };
    if (o.gap) o.gapA = 2 * axis - (o.gapA ?? 0);
    g.shockwave(e.x + mx, e.y + my, w.speed, w.max, w.dmg, o);
  }
  g.ring(ox, oy, 2, 13, AFFIX.echo.color, 0.22);
  g.sfxAt('shoot', e.x, 0.6);
}

// ── Accroches de la boucle des ennemis ──

/** Remplace l'appel de l'IA pour une élite à variantes : la Rapide va plus vite, l'Écho
 * enregistre la salve qu'elle tire et la rejoue un instant plus tard, dans le même tour. */
export function eliteThink(g: Game, e: Enemy, dt: number): void {
  const A = live(e);
  if (!A) {
    e.def.ai(e, g, dt);
    return;
  }
  const swift = has(A, 'swift');
  if (swift) e.speed *= SWIFT_SPEED;
  try {
    if (has(A, 'echo')) record(g, e, () => e.def.ai(e, g, dt));
    else e.def.ai(e, g, dt);
  } finally {
    if (swift) e.speed /= SWIFT_SPEED;
  }
  // Rapide : ses temps de recharge filent (pas ses annonces, ni le jet d'un souffle en cours).
  if (swift && e.atk <= 0 && !e.tele && e.state !== 'breath' && e.cd > 0) e.cd = Math.max(0, e.cd - dt * g.haste * SWIFT_CD);
}

/** Chaque image (qu'elle vacille ou non) : bouclier, lien, éclosion, annonce de la rencontre. */
export function eliteTick(g: Game, e: Enemy, dt: number): void {
  const A = live(e);
  if (!A) return;
  A.hitT -= dt;
  A.parryT -= dt;
  A.echoT -= dt;
  A.pulse -= dt;
  if (!A.met && g.state === 'play') {
    A.met = true;
    announce(g, A);
  }
  if (has(A, 'shield') && !A.broken) guard(g, e, A, dt);
  if (has(A, 'bond')) bond(g, e, A, dt);
  if (has(A, 'brood') && !A.hatched && e.hp < e.maxHp * 0.5) hatch(g, e, A);
}

/** Première rencontre d'une variante dans la partie : une ligne discrète en haut de l'écran. */
function announce(g: Game, A: Affix): void {
  let k = 0;
  for (const id of A.ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const d = AFFIX[id];
    const line = `${T('Élite', 'Elite')} ${d.kanji} ${d.name} · ${d.tip}`;
    if (k === 0) g.ui.toast(line);
    else g.after(2.6 * k, () => g.state === 'play' && g.ui.toast(line));
    k++;
  }
}

/** Le bouclier pivote vers Cayenne (lentement, presque plus pendant une attaque) et arrête les
 * balles qui arrivent de face. Pendant l'Ultime, il ne tient plus. */
function guard(g: Game, e: Enemy, A: Affix, dt: number): void {
  const p = g.player;
  const turn = e.stun > 0 ? 0 : e.tele ? GUARD_TURN * 0.25 : GUARD_TURN;
  const d = angDiff(A.guardA, Math.atan2(p.y - e.y, p.x - e.x));
  A.guardA += Math.max(-turn * dt, Math.min(turn * dt, d));
  if (e.hidden || e.spawnT > 0 || p.ultT > 0) return;
  const cx = e.x;
  const cy = e.y - 5 - e.z;
  const R = guardR(e);
  for (const b of g.bullets) {
    if (!b.friendly || b.life <= 0 || b.hit?.has(e.id)) continue;
    const nx = b.x + b.vx * dt - cx;
    const ny = b.y + b.vy * dt - cy;
    if (nx * nx + ny * ny > (R + b.r) ** 2) continue;
    // Elle doit venir vers l'élite, et par l'avant.
    if (b.vx * (cx - b.x) + b.vy * (cy - b.y) <= 0) continue;
    if (Math.abs(angDiff(A.guardA, Math.atan2(b.y - cy, b.x - cx))) > GUARD_HALF) continue;
    if (b.brk) {
      // Tir secondaire : l'arc vole en éclats, la lame poursuit sa course.
      breakGuard(g, e, A, Math.atan2(b.vy, b.vx));
      return;
    }
    b.life = 0;
    A.hitT = 0.12;
    const a = Math.atan2(b.y - cy, b.x - cx);
    g.sparks(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.8, a, 0.7, 3, 110, AFFIX.shield.color);
    if (A.parryT <= 0) {
      A.parryT = 0.25;
      g.sfxAt('parry', e.x, 0.55);
    }
  }
}

function breakGuard(g: Game, e: Enemy, A: Affix, a: number): void {
  A.broken = true;
  const col = AFFIX.shield.color;
  const cy = e.y - 6 * e.scale - e.z;
  // Elle chancelle : la riposte est ouverte.
  e.stun = Math.max(e.stun, 0.7);
  e.squash = Math.max(e.squash, 0.3);
  g.debris(e.x + Math.cos(A.guardA) * guardR(e), cy, e.y + 1, [col, '#ffffff', '#5a8ac8'], 14, 150, a, 60);
  g.sparks(e.x, cy, A.guardA, 1.1, 10, 200, col);
  g.ring(e.x, cy, 4, guardR(e) + 10, col, 0.3);
  g.text(e.x, e.y - e.z - 30 * e.scale, T('Garde brisée', 'Guard broken'), col, 8);
  g.sfxAt('break', e.x);
  g.shake(3);
}

/** Le Lien cherche un allié ordinaire tout proche, et le garde tant qu'il reste à portée. */
function bond(g: Game, e: Enemy, A: Affix, dt: number): void {
  A.wardT -= dt;
  const w = A.ward;
  if (w && (w.dead || w.hidden || e.hidden || Math.hypot(w.x - e.x, w.y - e.y) > BOND_SNAP || wards.get(w) !== e)) {
    if (!w.dead && wards.get(w) === e) {
      wards.delete(w);
      g.burst((w.x + e.x) / 2, (w.y + e.y) / 2 - 6, AFFIX.bond.color, 6, 50);
    }
    A.ward = null;
    A.wardT = 1;
  }
  if (A.ward || A.wardT > 0 || e.hidden) return;
  A.wardT = 0.5;
  let best: Enemy | null = null;
  let bd = BOND_REACH;
  for (const o of g.enemies) {
    if (o === e || o.dead || o.elite || o.boss || o.hidden || o.spawnT > 0 || wards.has(o)) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  if (!best) return;
  A.ward = best;
  wards.set(best, e);
  g.ring(best.x, best.y - 6, 3, 14, AFFIX.bond.color, 0.3);
}

/** La Couveuse, sous la moitié de ses PV, fait éclore deux petites bêtes à ses côtés. */
function hatch(g: Game, e: Enemy, A: Affix): void {
  if (e.hidden || g.enemies.length >= 12 || g.state !== 'play') return;
  A.hatched = true;
  const kind = g.world.biome.id === 'snow' ? 'mouse' : 'larva';
  const a = Math.atan2(g.player.y - e.y, g.player.x - e.x) + Math.PI / 2;
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    let x = e.x + Math.cos(a) * s * (e.r + 12);
    let y = e.y + Math.sin(a) * s * (e.r + 9);
    if (g.world.blocked(x, y, 5)) {
      x = e.x;
      y = e.y;
    }
    g.spawnEnemy(kind, x, y, 0.1 + i * 0.12, false);
  }
  const col = AFFIX.brood.color;
  g.burst(e.x, e.y - 6 * e.scale, col, 12, 80);
  g.wave(e.x, e.y, e.r * 0.6, e.r * 3, col, 0.35);
  g.text(e.x, e.y - e.z - 30 * e.scale, AFFIX.brood.kanji, col, 9);
  g.sfxAt('spawn', e.x);
}

/** Accroche de `Game.damageEnemy` : renvoie les dégâts qui touchent vraiment `e`. Le bouclier
 * amortit un coup venu de face (et se brise sous un coup chargé ou un tir secondaire) ; un allié
 * lié partage le coup avec l'élite qui le protège. `o` peut être retouché (recul, vacillement). */
export function eliteHit(g: Game, e: Enemy, amount: number, o: { a?: number; kb?: number; stun?: number; pierce?: boolean; brk?: boolean }): number {
  const anchor = wards.get(e);
  if (anchor) {
    const A = live(anchor);
    if (!A || anchor.dead || A.ward !== e) wards.delete(e);
    else {
      A.pulse = 0.25;
      g.damageEnemy(anchor, amount * BOND_TAKE, { quiet: true, color: AFFIX.bond.color });
      return amount * BOND_KEEP;
    }
  }
  const A = live(e);
  if (!A || !has(A, 'shield') || A.broken || g.player.ultT > 0) return amount;
  if (o.pierce || o.brk) {
    breakGuard(g, e, A, o.a ?? A.guardA + Math.PI);
    return amount;
  }
  // `o.a` va de l'attaquant vers l'élite : le coup vient de face s'il remonte l'axe du bouclier.
  if (o.a === undefined || Math.abs(angDiff(A.guardA, o.a + Math.PI)) > GUARD_HALF) return amount;
  A.hitT = 0.12;
  o.stun = 0;
  o.kb = (o.kb ?? 0) * 0.3;
  if (A.parryT <= 0) {
    A.parryT = 0.3;
    g.text(e.x, e.y - e.z - 26 * e.scale, T('Paré', 'Blocked'), AFFIX.shield.color, 7);
    g.sfxAt('parry', e.x, 0.7);
  }
  const cy = e.y - 6 * e.scale - e.z;
  g.sparks(e.x + Math.cos(A.guardA) * guardR(e), cy + Math.sin(A.guardA) * guardR(e) * 0.8, A.guardA, 0.8, 4, 130, AFFIX.shield.color);
  return amount * GUARD_KEEP;
}

/** Accroche de `Game.killEnemy` : le carnet se remplit, l'Explosive annonce son éclat, le Lien
 * relâche son allié. */
export function eliteDeath(g: Game, e: Enemy, silent: boolean): void {
  const A = live(e);
  if (!A) return;
  if (A.ward && wards.get(A.ward) === e) wards.delete(A.ward);
  A.ward = null;
  if (silent || g.dojo) return;
  for (const id of A.ids) note('elites', id);
  // L'éclat ne part que d'une élite abattue à l'écran ; la fin de la vague l'efface.
  if (has(A, 'blast') && g.onScreen(e.x, e.y - 6, 0)) {
    g.hazard(e.x, e.y, 30, 0.6, e.dmg * 0.8, AFFIX.blast.color, { burst: 10 });
  }
}

// ── Carnet ──

export interface BookRow {
  kanji: string;
  title: string;
  desc: string;
}

/** Lignes du Carnet : les variantes vaincues au moins une fois, les autres restent voilées. */
export function eliteBook(known: string[]): BookRow[] {
  const n = AFFIXES.filter((a) => known.includes(a.id)).length;
  const rows: BookRow[] = [{ kanji: '冠', title: T('Élites vaincues', 'Elites defeated'), desc: `${n} / ${AFFIXES.length}` }];
  for (const a of AFFIXES) {
    rows.push(
      known.includes(a.id)
        ? { kanji: a.kanji, title: `${a.name} <small>${T('Élite', 'Elite')}</small>`, desc: `${a.desc} ${a.hint}` }
        : { kanji: '？', title: '???', desc: T('Pas encore vaincue.', 'Not defeated yet.') },
    );
  }
  return rows;
}

// ── Dessin ──

/** Silhouettes teintées (images rémanentes, double de l'Écho), gardées par image et couleur. */
const tints = new WeakMap<HTMLCanvasElement, Map<string, Sprite>>();
function tinted(f: Sprite, color: string): Sprite {
  let m = tints.get(f.img);
  if (!m) tints.set(f.img, (m = new Map()));
  let t = m.get(color);
  if (!t) {
    const c = silhouette(f.img, color);
    t = { ...f, img: c, white: c };
    m.set(color, t);
  }
  return t;
}

/** Arc du bouclier : la moitié arrière se dessine avant le sprite, la moitié avant après. */
function drawGuard(g: Game, e: Enemy, A: Affix, y: number, a0: number, front: boolean): void {
  const s = g.r.s;
  const R = guardR(e);
  const cx = e.x;
  const cy = y - 6 * e.scale;
  const col = A.hitT > 0 ? '#ffffff' : AFFIX.shield.color;
  const k = (g.player.ultT > 0 ? 0.35 : 1) * a0 * (front ? 1 : 0.55);
  const n = Math.ceil(GUARD_HALF * 2 * R);
  for (let i = 0; i <= n; i++) {
    const ang = A.guardA - GUARD_HALF + (2 * GUARD_HALF * i) / n;
    const sn = Math.sin(ang);
    if (sn > -0.25 !== front) continue;
    const c = Math.cos(ang);
    const edge = i < 2 || i > n - 2;
    s.globalAlpha = k * 0.95;
    s.fillStyle = col;
    s.fillRect(Math.round(cx + c * R), Math.round(cy + sn * R * 0.8), 1, edge ? 2 : 1);
    s.globalAlpha = k * 0.45;
    s.fillStyle = '#ffffff';
    s.fillRect(Math.round(cx + c * (R - 1.5)), Math.round(cy + sn * (R - 1.5) * 0.8), 1, 1);
  }
  s.globalAlpha = 1;
  if (front) {
    const gx = cx + Math.cos(A.guardA) * R;
    const gy = cy + Math.sin(A.guardA) * R * 0.8;
    g.r.glow(gx, gy, 9 + (A.hitT > 0 ? 5 : 0), AFFIX.shield.color, 0.45 * k);
  }
}

/** Avant le sprite : images rémanentes, double de l'Écho, arrière du bouclier. */
export function eliteUnder(g: Game, e: Enemy, f: Sprite, y: number, sx: number, sy: number, a0: number): void {
  const A = live(e);
  if (!A) return;
  const s = g.r.s;
  if (has(A, 'swift')) {
    if (g.time - A.trailT > 0.07 || g.time < A.trailT) {
      A.trailT = g.time;
      if (Math.abs(e.vx) + Math.abs(e.vy) > 24) A.trail.unshift({ x: e.x, y, f, sx, sy });
      else A.trail.pop();
      if (A.trail.length > 5) A.trail.length = 5;
    }
    const col = AFFIX.swift.color;
    for (let i = A.trail.length - 1; i >= 1; i--) {
      const t = A.trail[i];
      const k = 1 - i / 5;
      s.globalAlpha = a0 * 0.42 * k;
      drawSprite(s, tinted(t.f, col), t.x, t.y, false, t.sx, t.sy);
      g.r.glow(t.x, t.y - 6 * e.scale, 6 * e.scale, col, 0.18 * k);
    }
    s.globalAlpha = 1;
  }
  if (has(A, 'echo')) {
    // Un double mauve oscille derrière elle, à peine décalé.
    s.globalAlpha = a0 * 0.3;
    drawSprite(s, tinted(f, AFFIX.echo.color), e.x + Math.sin(g.clock * 2.4 + e.id) * 2.5, y - 1, false, sx, sy);
    s.globalAlpha = 1;
  }
  if (has(A, 'shield') && !A.broken) drawGuard(g, e, A, y, a0, false);
}

/** Après le sprite : avant du bouclier, cercle de l'écho, fil du lien, braises, œufs. */
export function eliteOver(g: Game, e: Enemy, y: number, top: number, a0: number): void {
  const A = live(e);
  if (!A) return;
  A.top = top;
  const r = g.r;
  const s = r.s;
  const t = g.clock;
  const cy = y - 6 * e.scale;
  if (has(A, 'shield') && !A.broken) drawGuard(g, e, A, y, a0, true);
  if (has(A, 'echo') && A.echoT > 0) {
    // La salve va revenir : un cercle mauve se resserre sur elle.
    const k = A.echoT / ECHO_DELAY;
    s.globalAlpha = 0.8 * (1 - k * 0.4) * a0;
    s.strokeStyle = AFFIX.echo.color;
    s.lineWidth = 1;
    s.beginPath();
    s.ellipse(Math.round(e.x), Math.round(cy), 4 + 12 * k, (4 + 12 * k) * 0.8, 0, 0, TAU);
    s.stroke();
    s.globalAlpha = 1;
  }
  const w = A.ward;
  if (has(A, 'bond') && w && !w.dead && !w.hidden && w.spawnT <= 0) {
    // Le fil : des perles qui courent de l'élite vers l'allié protégé.
    const col = AFFIX.bond.color;
    const wx = w.x;
    const wy = w.y - 5 * w.scale - w.z - (w.def.fly ? 6 : 0);
    const len = Math.hypot(wx - e.x, wy - cy);
    const n = Math.max(2, Math.floor(len / 3));
    const lit = A.pulse > 0 ? 1 : 0.6;
    s.fillStyle = col;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      const ph = (((u * len - t * 22) % 9) + 9) % 9;
      s.globalAlpha = a0 * lit * (ph < 3 ? 1 : 0.35);
      s.fillRect(Math.round(e.x + (wx - e.x) * u), Math.round(cy + (wy - cy) * u), 1, 1);
    }
    s.globalAlpha = 0.7 * a0;
    s.strokeStyle = col;
    s.beginPath();
    s.ellipse(Math.round(w.x), Math.round(w.y), w.r + 2, (w.r + 2) * 0.45, 0, 0, TAU);
    s.stroke();
    s.globalAlpha = 1;
    r.glow(wx, wy, 8, col, 0.3 * lit);
  }
  if (has(A, 'blast')) {
    // Une braise bat dans son ventre.
    const beat = 0.5 + 0.5 * Math.sin(t * 5 + e.id);
    r.glow(e.x, cy, (5 + 2.5 * beat) * e.scale, AFFIX.blast.color, (0.35 + 0.3 * beat) * a0);
    s.globalAlpha = a0;
    s.fillStyle = beat > 0.6 ? '#fff1b8' : AFFIX.blast.color;
    s.fillRect(Math.round(e.x), Math.round(cy), 1, 1);
    s.globalAlpha = 1;
  }
  if (has(A, 'brood') && !A.hatched) {
    // Deux œufs tournent lentement à ses pieds, jusqu'à l'éclosion.
    for (let i = 0; i < 2; i++) {
      const a = t * 1.4 + e.id + i * Math.PI;
      const ex = Math.round(e.x + Math.cos(a) * (e.r + 4));
      const ey = Math.round(e.y - 1 + Math.sin(a) * (e.r + 4) * 0.45);
      s.globalAlpha = a0;
      s.fillStyle = OUTLINE;
      s.fillRect(ex - 1, ey - 3, 4, 5);
      s.fillRect(ex - 2, ey - 2, 6, 3);
      s.fillStyle = '#e8ffd8';
      s.fillRect(ex, ey - 2, 2, 3);
      s.fillRect(ex - 1, ey - 1, 4, 1);
      s.fillStyle = AFFIX.brood.color;
      s.fillRect(ex + 1, ey, 1, 1);
      s.fillRect(ex - 1, ey - 1, 1, 1);
    }
    s.globalAlpha = 1;
  }
  // Une seconde variante ajoute sa couleur au halo commun.
  if (A.ids.length > 1) r.glow(e.x, y - 8 * e.scale, 11 * e.scale, AFFIX[A.ids[1]].color, 0.3 + 0.08 * Math.sin(t * 6 + 1));
}

/** Passe haute résolution : le kanji et le nom de chaque variante, en petit au-dessus de
 * l'élite. L'étiquette s'efface quand un projectile ennemi passe dessous. */
export function eliteLabels(g: Game): void {
  const r = g.r;
  const d = r.d;
  const sc = r.scale;
  d.textAlign = 'left';
  d.textBaseline = 'middle';
  d.lineJoin = 'round';
  d.font = `${Math.round(4.6 * sc)}px "Jersey 25", "DotGothic16", ui-monospace, monospace`;
  for (const e of g.enemies) {
    const A = live(e);
    if (!A || e.dead || e.hidden || e.spawnT > 0 || e.alpha < 0.3 || !A.top) continue;
    const wy = A.top - 9;
    let clear = 1;
    for (const b of g.bullets) {
      if (!b.friendly && Math.abs(b.x - e.x) < 18 && Math.abs(b.y - wy) < 6) {
        clear = 0.3;
        break;
      }
    }
    const parts = A.ids.map((id) => `${AFFIX[id].kanji} ${AFFIX[id].name}`);
    const gap = d.measureText('  ').width;
    const widths = parts.map((p) => d.measureText(p).width);
    let x = r.sx(e.x) - (widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1)) / 2;
    const y = r.sy(wy);
    d.lineWidth = Math.max(2, sc * 0.8);
    d.strokeStyle = '#1a0f24';
    d.globalAlpha = 0.85 * clear * Math.min(1, e.alpha);
    for (let i = 0; i < parts.length; i++) {
      d.strokeText(parts[i], x, y);
      d.fillStyle = AFFIX[A.ids[i]].color;
      d.fillText(parts[i], x, y);
      x += widths[i] + gap;
    }
  }
  d.globalAlpha = 1;
  d.textAlign = 'center';
}
