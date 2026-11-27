// Direction artistique « Jade & Piment » : tout le pixel art est décrit ici, en texte
// ou généré procéduralement. Aucun fichier image.

import { hash2, Rng } from '../core/rng';
import { ctxOf, fromMap, hueShift, makeCanvas, OUTLINE, outlined, toSprite, type Palette, type Sprite } from '../core/pixel';

// ── Cayenne ─────────────────────────────────────────────────────────────────
// Cheveux mi-longs verts, yeux rouges, manteau nuit, écharpe piment (animée à part).

export const HERO_PAL: Palette = {
  o: OUTLINE,
  g: '#167a4c',
  G: '#2fc474',
  L: '#96f5a8',
  s: '#ffdfc4',
  S: '#e8a686',
  e: '#7d0f2c',
  r: '#ff2848',
  C: '#3b3369',
  c: '#231c40',
  D: '#5a50a0',
  y: '#ffc857',
  R: '#e8334a',
  d: '#a51d3d',
  p: '#2e2756',
  b: '#120d1c',
};

const HERO_TOP = [
  '................',
  '.....oooooo.....',
  '...ooGLLLGGoo...',
  '..oGGLLGGGGGGo..',
  '.oGGLGGGGGGGGGo.',
  '.oGGGGGGGGGGGGo.',
  '.oGgGGGgGGGgGGo.',
  '.oGggGsGGssGsGo.',
  '.oGggseesseesGo.',
  '.oGggsrrssrrsGo.',
  '.oGggsssssssSgo.',
  '.oGGgosssSssoGo.',
  '.oGgGgoRRRRoGgo.',
  '..ogGoCRRRRdogo.',
  '...ooCCCyCCCoo..',
  '...oDCCCyCCCco..',
  '...osCCCyCCCso..',
  '...ooCCCyCCcoo..',
];

const HERO_LEGS = {
  idle: ['....oCCcoCCco...', '....oppo.oppo...', '....obbo.obbo...', '....ooo..ooo....'],
  a: ['....oCCcoCCco...', '...oppo..oppo...', '..obbo....obbo..', '..ooo......ooo..'],
  b: ['....oCCCCCCco...', '.....opppo......', '.....obbbo......', '.....ooooo......'],
  c: ['....oCCcoCCco...', '....oppooppo....', '...obbo..obbo...', '...ooo....ooo...'],
};

function heroFrame(legs: string[], topDy: number): HTMLCanvasElement {
  const c = makeCanvas(16, 23);
  const g = ctxOf(c);
  g.drawImage(fromMap(legs, HERO_PAL, 'hero-legs'), 0, 19);
  g.drawImage(fromMap(HERO_TOP, HERO_PAL, 'hero-top'), 0, 1 + topDy);
  return c;
}

// ── Bestiaire ───────────────────────────────────────────────────────────────

interface EnemyArt {
  frames: string[][];
  pal: Palette;
  /** Clés recolorées à chaque palier (le « palette swap » des vieux RPG). */
  body: string;
}

const ENEMY_ART: Record<string, EnemyArt> = {
  slime: {
    body: 'Aax',
    pal: { o: OUTLINE, A: '#f3b0ff', a: '#c45cf0', x: '#7b2fae', h: '#ffffff', w: '#ffffff', k: '#22102e' },
    frames: [
      [
        '.....oooooo.....',
        '...ooAAAAaaoo...',
        '..oAhhAaaaaaao..',
        '.oAhAAaaaaaaaxo.',
        '.oAAaaaaaaaaaxo.',
        '.oAawkaaaawkaxo.',
        '.oaawkaaaawkaxo.',
        '.oaaaaaaaaaaxxo.',
        '.oaaaaaooaaaxxo.',
        '.oxaaaaaaaaxxxo.',
        '..oxxxxxxxxxxo..',
        '...oooooooooo...',
      ],
    ],
  },
  bat: {
    body: 'a',
    pal: { o: OUTLINE, a: '#9577dd', e: '#ffe14a', v: '#ffffff' },
    frames: [
      [
        'o..............o',
        'oo....o..o....oo',
        'oao..oaooao..oao',
        'oaaooaaaaaaooaao',
        'oaaaoaeaaeaoaaao',
        '.oaaoaaaaaaoaao.',
        '..oo.oavvao.oo..',
        '......oaao......',
        '.......oo.......',
      ],
      [
        '................',
        '......o..o......',
        '.....oaooao.....',
        '..oooaaaaaaooo..',
        '.oaaoaeaaeaoaao.',
        'oaaaoaaaaaaoaaao',
        'oaao.oavvao.oaao',
        'oao...oaao...oao',
        'oo.....oo.....oo',
      ],
    ],
  },
  skeleton: {
    body: 'R',
    pal: { o: OUTLINE, W: '#f4eedb', B: '#b8ad92', k: '#1c1024', e: '#ff3b5c', m: '#d5deee', h: '#8a5a2b', R: '#c2384d' },
    frames: [
      [
        '.....oooooo.....',
        '....oWWWWWWo....',
        '...oWWWWWWWBo...',
        '...oWkkWWkkBo...',
        '...oWkeWWkeBo...',
        '...oWWWkkWBBo...',
        '....oWBWBWBo..o.',
        '.....oooooo..omo',
        '....oRRBBRRo.omo',
        '...oWoWBBWoWoomo',
        '...oBoBWWBoBhhho',
        '...oo.oBBo.oooo.',
        '......oWWo......',
        '.....oWooWo.....',
        '.....oBooBo.....',
        '.....oWooWo.....',
        '....oWWooWWo....',
        '....oooooooo....',
      ],
    ],
  },
  mage: {
    body: 'PHh',
    pal: { o: OUTLINE, P: '#a56be0', H: '#7040b0', h: '#472470', k: '#150b20', e: '#ffe14a', s: '#9a6a3a', g: '#ff5a7a', t: '#ffc857' },
    frames: [
      [
        '......oooo..ooo.',
        '....ooPHHHooogo.',
        '...oPPHHHHHhogo.',
        '...oPHkkkkkhooo.',
        '...oHkekkekhoso.',
        '...oHkkkkkkhoso.',
        '...oHHkkkkhhoso.',
        '..oPHHHhhhhhoso.',
        '.oPHHtHHhhhhsso.',
        '.oHHHtHHhhhhoso.',
        '.oHHHtHHhhhhoso.',
        '..oHHtHHhhhooso.',
        '..oHHtHHhhhooso.',
        '..oPHtHHhhhooso.',
        '.oPHHtHHhhhhoso.',
        '.oHHHHHHhhhhooo.',
        '..oooooooooo....',
      ],
    ],
  },
  shroom: {
    body: 'Cc',
    pal: { o: OUTLINE, C: '#f0566e', c: '#a82a4a', W: '#fff0dc', S: '#f6e8c8', s: '#c9b48f', k: '#22102e' },
    frames: [
      [
        '.....oooooo.....',
        '...ooCCWWCCoo...',
        '..oCCCCWWCCCCo..',
        '.oCWCCCCCCCCWCo.',
        '.oWWCCCCCCCCWWo.',
        'oCCCCCWWCCCCCCco',
        'oCCCCCWWCCCCCcco',
        'occcCCCCCCCcccco',
        '.oooocccccooooo.',
        '....oSSSSSSo....',
        '....oSkSSkso....',
        '....oSkSSkso....',
        '....oSSSSsso....',
        '...oSSooooSso...',
        '...ooo....ooo...',
      ],
    ],
  },
  wisp: {
    body: 'Ff',
    pal: { F: '#ff7a3c', f: '#ffc457', w: '#fff6dc', k: '#3a1420' },
    frames: [
      [
        '.....F......',
        '....FF..F...',
        '....FfF.F...',
        '...FFfFFF...',
        '..FFfffFFF..',
        '..FffwwffF..',
        '.FFfwwwwfFF.',
        '.FfwkwwkwfF.',
        '.FfwkwwkwfF.',
        '.FFfwwwwfFF.',
        '..FFffffFF..',
        '...FFFFFF...',
      ],
      [
        '......F.....',
        '...F..FF....',
        '...F.FfF....',
        '...FFFfFF...',
        '..FFFfffFF..',
        '..FffwwffF..',
        '.FFfwwwwfFF.',
        '.FfwkwwkwfF.',
        '.FfwkwwkwfF.',
        '.FFfwwwwfFF.',
        '..FFffffFF..',
        '...FFFFFF...',
      ],
    ],
  },
  golem: {
    body: 'r',
    pal: { o: OUTLINE, S: '#a9b2c6', s: '#77819a', x: '#4b5368', r: '#5ff2e0', m: '#4caf6a' },
    frames: [
      [
        '.........oooooo.........',
        '........oSSSSSso........',
        '.......oSSsssssxo.......',
        '.......oSrrssrrxo.......',
        '.......oSssssssxo.......',
        '...oooooosssssxoooooo...',
        '..oSSSSsoooooooosssxxo..',
        '.oSSSssssSSSSSsssssxxxo.',
        '.oSSsssxSSSrrSssxsssxxo.',
        '.oSssssxSSrrrrssxssssxo.',
        '.oSsssxxSSSrrsssxxsssxo.',
        '.oSsssxoSSssssssoxsssxo.',
        '.oSssxxoSsssssssoxxssxo.',
        '.oSssxo.oSsmsssxo.oxsxo.',
        '.oSsxxo.oSmmsssxo.oxxxo.',
        '.oSssxo.osssssxxo.oxsxo.',
        '.osssxo.oSssoossxo.oxxo.',
        '.oxxxo..oSsxooSsxo..ooo.',
        '..ooo..oSSsxooSssxo.....',
        '.......oSssxooSssxo.....',
        '.......osxxxoosxxxo.....',
        '.......oooooooooooo.....',
      ],
    ],
  },
};

// ── Icônes d'épices (14 × 14) ───────────────────────────────────────────────

export type IconName = 'pepper' | 'root' | 'star' | 'leaf' | 'seeds' | 'stick' | 'drop' | 'crystal' | 'flower';

const ICONS: Record<IconName, string[]> = {
  pepper: [
    '..........oo..',
    '.........oSSo.',
    '........oSSo..',
    '......oooSo...',
    '.....oAAaao...',
    '....oAAaaaao..',
    '...oAAaaaaxo..',
    '..oAaaaaaxxo..',
    '..oAaaaaxxo...',
    '.oAaaaaxxo....',
    '.oaaaxxoo.....',
    '.oaxxoo.......',
    '..ooo.........',
    '..............',
  ],
  root: [
    '..............',
    '....ooo.......',
    '...oAAao..oo..',
    '...oAaaoooAao.',
    '..ooaaaaaAaao.',
    '.oAAaaaaaaaxo.',
    '.oAaaaaaaaxo..',
    '.oaaaxaaaaxo..',
    '..oxxoaaaaao..',
    '...oo.oaaaaxo.',
    '......oaaxxo..',
    '.......oxxo...',
    '........oo....',
    '..............',
  ],
  star: [
    '......oo......',
    '.....oAAo.....',
    '.....oAao.....',
    '.oo..oAao..oo.',
    'oAAooAaaooaaxo',
    '.oAaaaaaaaaxo.',
    '..oAaaxxaaxo..',
    '..oaaaxxaaxo..',
    '.oAaaaaaaaaxo.',
    'oAaooaaaxooaxo',
    '.oo..oaxo..oo.',
    '.....oaxo.....',
    '.....oxxo.....',
    '......oo......',
  ],
  leaf: [
    '..............',
    '.........oooo.',
    '......ooAAAao.',
    '....ooAAAaxao.',
    '...oAAAaaxaao.',
    '..oAAaaaxaaao.',
    '..oAaaaxaaaxo.',
    '.oAaaaxaaaaxo.',
    '.oAaaxaaaaxo..',
    '.oaaxaaaaxxo..',
    '.oaxaaaxxoo...',
    '.oxxxxooo.....',
    'oxooo.........',
    'oo............',
  ],
  seeds: [
    '..............',
    '..............',
    '.....oooo.....',
    '....oAAaao....',
    '....oAaaxo....',
    '....oaaxxo....',
    '.....oooo.....',
    '.oooo...oooo..',
    'oAAaao.oAAaao.',
    'oAaaxo.oAaaxo.',
    'oaaxxo.oaaxxo.',
    '.oooo...oooo..',
    '..............',
    '..............',
  ],
  stick: [
    '..............',
    '.........ooo..',
    '........oAaxo.',
    '.......oAaxo..',
    '..oo..oAaxo...',
    '.oAAooAaxo....',
    '.oaAAAaxo.....',
    '..oaAAAoo.....',
    '..oAaxaAAo....',
    '.oAaxooaAAo...',
    'oAaxo..oaAAo..',
    'oaxo....oaaxo.',
    '.oo......oxxo.',
    '..........oo..',
  ],
  drop: [
    '......oo......',
    '.....oAAo.....',
    '.....oAao.....',
    '....oAAaao....',
    '....oAaaao....',
    '...oAAaaaxo...',
    '..oAAaaaaaxo..',
    '..oAwaaaaaxo..',
    '.oAwwaaaaaaxo.',
    '.oAaaaaaaaaxo.',
    '.oaaaaaaaaxxo.',
    '..oaaaaaaxxo..',
    '...oxxxxxxo...',
    '....oooooo....',
  ],
  crystal: [
    '......oo......',
    '.....oAAo.....',
    '....oAAaxo....',
    '...oAAAaxxo...',
    '...oAAaaxxo...',
    '..oAAAaaxxxo..',
    '..oAAaaaxxxo..',
    '..oAAaaaxxxo..',
    '..oAaaaaxxxo..',
    '...oAaaaxxo...',
    '...oaaaaxxo...',
    '....oaaxxo....',
    '.....oaxo.....',
    '......oo......',
  ],
  flower: [
    '..............',
    '....oo..oo....',
    '...oAAooAAo...',
    '...oAaAAaAo...',
    '.oo.oaaaao.oo.',
    'oAAooayyaooAAo',
    'oAaaayyyyaaaAo',
    '.oaaayyyyaaao.',
    '..ooaayyaaoo..',
    '...oAaaaaAo...',
    '...oAaooaAo...',
    '....oo.soo....',
    '.......so.....',
    '......oso.....',
  ],
};

// ── Petits décors décrits en texte ──────────────────────────────────────────

const LANTERN = [
  '.....oo.....',
  '....oxxo....',
  '..oooxxooo..',
  '.oSSSSSSSSo.',
  'oxxxxxxxxxxo',
  '.ooSyyyySoo.',
  '..oSyYYySo..',
  '..oSyyyySo..',
  '.oxxxxxxxxo.',
  '..oooSxooo..',
  '....oSxo....',
  '....oSxo....',
  '....oSxo....',
  '..ooSSSxoo..',
  '.oSSSSSSxxo.',
  '.oooooooooo.',
];

const GLOWSHROOM = ['..oooo..', '.oAAAAo.', 'oAwAAwAo', 'oaaaaaao', '.oossoo.', '..osso..', '..osso..', '..oooo..'];

const BONES = ['...oooo.....', '..oWWWWo.oo.', '.oWkWkWWoWWo', '.oWWWWWBoBo.', '..oWBWBo.o..', '...oooo.....'];

const STAR_BLADE = ['...w...', '..wAw..', '.wAAAw.', 'wAAwAAw', '.wAAAw.', '..wAw..', '...w...'];

const HEART = ['.oo.oo.', 'oAAoAao', 'oAAAaao', 'oAaaaxo', '.oaaxo.', '..oxo..', '...o...'];

// ── Peintre procédural ──────────────────────────────────────────────────────

type Tri = [string, string, string]; // sombre, médian, clair

class Painter {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  constructor(public w: number, public h: number) {
    this.c = makeCanvas(w, h);
    this.g = ctxOf(this.c);
  }
  px(x: number, y: number, col: string): void {
    this.g.fillStyle = col;
    this.g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, col: string): void {
    this.g.fillStyle = col;
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  /** Masse ombrée (lumière en haut à gauche), bords tramés. */
  blob(cx: number, cy: number, rx: number, ry: number, cols: Tri, seed: number, clipY = 1e9): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      if (y > clipY) continue;
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        const l = -nx * 0.55 - ny * 0.78 + (hash2(x, y, seed) - 0.5) * 0.5;
        this.px(x, y, l > 0.32 ? cols[2] : l > -0.34 ? cols[1] : cols[0]);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, col: string): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 200; i++) {
      this.px(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  /** Éclat de cristal : colonne par colonne, sans anticrénelage. */
  shard(bx: number, by: number, w: number, h: number, cols: Tri): void {
    const half = w / 2;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5 - half) / half;
      const top = by - h * 0.62 - (1 - Math.abs(u)) * h * 0.38;
      const col = i === w - 1 ? cols[0] : u < -0.15 ? cols[2] : cols[1];
      this.rect(bx - half + i, top, 1, by - top, col);
    }
    this.px(bx - half + 1, by - h * 0.5, '#ffffff');
  }
  sprite(ax: number, ay: number, outline = OUTLINE): Sprite {
    return toSprite(outlined(this.c, outline), ax + 1, ay + 1);
  }
}

export interface DecorPalette {
  canopy: Tri;
  bark: [string, string];
  rock: Tri;
  crystal: Tri;
  bush: Tri;
  flower: string;
  glow: string;
  deadTrees: boolean;
}

export interface DecorSet {
  trees: Sprite[];
  bushes: Sprite[];
  rocks: Sprite[];
  crystals: Sprite[];
  pillars: Sprite[];
  lantern: Sprite;
  torii: Sprite;
  shroom: Sprite;
  bones: Sprite;
}

function makeTree(pal: DecorPalette, seed: number): Sprite {
  const rng = new Rng(seed);
  const p = new Painter(36, 46);
  // Tronc
  p.rect(16, 28, 4, 14, pal.bark[1]);
  p.rect(19, 28, 1, 14, pal.bark[0]);
  p.rect(16, 30, 1, 3, pal.bark[0]);
  p.px(15, 41, pal.bark[1]);
  p.px(20, 41, pal.bark[0]);
  if (pal.deadTrees) {
    // Arbre mort : branches nues
    p.rect(16, 14, 3, 14, pal.bark[1]);
    p.rect(18, 14, 1, 14, pal.bark[0]);
    const branches = 4 + rng.int(0, 2);
    for (let i = 0; i < branches; i++) {
      const y = 16 + i * 4 + rng.int(-1, 1);
      const dir = i % 2 ? 1 : -1;
      const len = rng.int(6, 11);
      const ex = 17 + dir * len;
      const ey = y - rng.int(4, 8);
      p.line(17, y, ex, ey, pal.bark[1]);
      p.line(ex, ey, ex + dir * rng.int(1, 3), ey - rng.int(2, 4), pal.bark[0]);
    }
    p.line(17, 14, 17 + rng.int(-2, 2), 6, pal.bark[1]);
    return p.sprite(18, 41);
  }
  // Feuillage : masses du bas vers le haut
  const s = seed * 31;
  p.blob(10 + rng.range(0, 2), 21, 7.5, 6, pal.canopy, s + 1);
  p.blob(26 - rng.range(0, 2), 21, 7.5, 6, pal.canopy, s + 2);
  p.blob(18, 18, 11, 8.5, pal.canopy, s + 3);
  p.blob(12 + rng.range(0, 2), 12, 7, 6, pal.canopy, s + 4);
  p.blob(24 - rng.range(0, 2), 11 + rng.range(0, 2), 7, 6, pal.canopy, s + 5);
  p.blob(18 + rng.range(-1, 1), 7, 6.5, 5.5, pal.canopy, s + 6);
  return p.sprite(18, 41);
}

function makeBush(pal: DecorPalette, seed: number): Sprite {
  const rng = new Rng(seed);
  const p = new Painter(20, 14);
  p.blob(7, 8, 6, 5, pal.bush, seed + 1, 12);
  p.blob(13, 9, 5.5, 4.5, pal.bush, seed + 2, 12);
  for (let i = 0; i < 3; i++) p.px(rng.int(4, 15), rng.int(5, 9), pal.flower);
  return p.sprite(10, 12);
}

function makeRock(pal: DecorPalette, seed: number): Sprite {
  const rng = new Rng(seed);
  const p = new Painter(22, 16);
  const rx = rng.range(7, 9.5);
  p.blob(11, 10, rx, rng.range(6, 7.5), pal.rock, seed + 1, 13);
  p.blob(6 + rng.range(0, 2), 11, 4.5, 4, pal.rock, seed + 2, 13);
  p.line(11, 6, 12 + rng.int(-1, 2), 10, pal.rock[0]);
  return p.sprite(11, 13);
}

function makeCrystal(pal: DecorPalette, seed: number): Sprite {
  const rng = new Rng(seed);
  const p = new Painter(24, 28);
  p.shard(7, 25, 5, rng.int(10, 14), pal.crystal);
  p.shard(17, 25, 5, rng.int(9, 13), pal.crystal);
  p.shard(12, 26, 7, rng.int(18, 23), pal.crystal);
  return p.sprite(12, 25);
}

function makePillar(pal: DecorPalette, seed: number, broken: boolean): Sprite {
  const rng = new Rng(seed);
  const p = new Painter(14, 34);
  const top = broken ? rng.int(12, 18) : 4;
  for (let x = 3; x < 11; x++) {
    const jag = broken ? rng.int(0, 4) : 0;
    const col = x < 5 ? pal.rock[2] : x > 8 ? pal.rock[0] : pal.rock[1];
    p.rect(x, top + jag, 1, 30 - top - jag, col);
  }
  if (!broken) {
    p.rect(1, 2, 12, 3, pal.rock[1]);
    p.rect(1, 2, 12, 1, pal.rock[2]);
    p.rect(12, 2, 1, 3, pal.rock[0]);
  }
  p.rect(1, 29, 12, 3, pal.rock[1]);
  p.rect(1, 29, 12, 1, pal.rock[2]);
  p.rect(12, 29, 1, 3, pal.rock[0]);
  for (let i = 0; i < 4; i++) p.px(rng.int(4, 9), rng.int(top + 5, 27), pal.rock[0]);
  p.line(6, top + 8, 7, top + 12, pal.rock[0]);
  return p.sprite(7, 31);
}

function makeTorii(): Sprite {
  const red = '#dc4330';
  const shade = '#9c2330';
  const cap = '#2a1830';
  const p = new Painter(46, 40);
  // Piliers
  for (const x of [9, 34]) {
    p.rect(x, 8, 3, 29, red);
    p.rect(x + 2, 8, 1, 29, shade);
    p.rect(x - 1, 34, 5, 3, cap);
  }
  // Linteau supérieur (kasagi) aux extrémités relevées
  p.rect(3, 4, 40, 3, red);
  p.rect(3, 6, 40, 1, shade);
  p.rect(2, 2, 42, 2, cap);
  p.rect(1, 1, 2, 2, cap);
  p.rect(43, 1, 2, 2, cap);
  p.px(0, 0, cap);
  p.px(45, 0, cap);
  // Traverse (nuki) et tablette
  p.rect(6, 12, 34, 3, red);
  p.rect(6, 14, 34, 1, shade);
  p.rect(21, 7, 4, 5, '#ffc857');
  p.rect(22, 8, 2, 3, cap);
  return p.sprite(23, 36);
}

// ── Assemblage ──────────────────────────────────────────────────────────────

export class Art {
  hero: { idle: Sprite[]; run: Sprite[]; ghostJade: HTMLCanvasElement[]; ghostRed: HTMLCanvasElement[] };
  portrait: HTMLCanvasElement;
  starBlade: Sprite;
  heart: Sprite;
  private enemyCache = new Map<string, Sprite[]>();
  private iconCache = new Map<string, HTMLCanvasElement>();

  constructor() {
    const idle = [heroFrame(HERO_LEGS.idle, 0), heroFrame(HERO_LEGS.idle, 1)];
    const run = [heroFrame(HERO_LEGS.a, 1), heroFrame(HERO_LEGS.b, 0), heroFrame(HERO_LEGS.c, 1), heroFrame(HERO_LEGS.b, 0)];
    const sp = (c: HTMLCanvasElement) => toSprite(c, 8, 22);
    const tint = (c: HTMLCanvasElement, col: string) => {
      const o = makeCanvas(c.width, c.height);
      const g = ctxOf(o);
      g.drawImage(c, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = col;
      g.fillRect(0, 0, o.width, o.height);
      return o;
    };
    this.hero = {
      idle: idle.map(sp),
      run: run.map(sp),
      ghostJade: run.map((c) => tint(c, '#4dffa0')),
      ghostRed: run.map((c) => tint(c, '#ff4d6a')),
    };
    this.portrait = makeCanvas(16, 14);
    ctxOf(this.portrait).drawImage(idle[0], 0, -1);
    this.starBlade = toSprite(fromMap(STAR_BLADE, { w: '#fff6c8', A: '#ffc857' }, 'star'), 3, 3);
    this.heart = toSprite(fromMap(HEART, { o: OUTLINE, A: '#ff9aa8', a: '#ff3b5c', x: '#a51d3d' }, 'heart'), 3, 6);
  }

  /** Frames d'un ennemi pour un palier donné (teinte décalée, mis en cache). */
  enemy(id: string, tier: number): Sprite[] {
    const key = `${id}:${tier}`;
    let frames = this.enemyCache.get(key);
    if (frames) return frames;
    const def = ENEMY_ART[id];
    const pal: Palette = { ...def.pal };
    if (tier > 0) {
      for (const k of def.body) pal[k] = hueShift(def.pal[k], tier * 67, 1.08, 1 + Math.min(0.12, tier * 0.02));
    }
    frames = def.frames.map((rows) => toSprite(fromMap(rows, pal, id)));
    this.enemyCache.set(key, frames);
    return frames;
  }

  /** Couleur dominante d'un ennemi (particules de mort). */
  enemyColors(id: string, tier: number): string[] {
    const def = ENEMY_ART[id];
    return [...def.body].map((k) => (tier > 0 ? hueShift(def.pal[k], tier * 67, 1.08) : def.pal[k]));
  }

  icon(name: IconName, cols: Tri): HTMLCanvasElement {
    const key = name + cols.join('');
    let c = this.iconCache.get(key);
    if (!c) {
      c = fromMap(ICONS[name], { o: OUTLINE, A: cols[2], a: cols[1], x: cols[0], S: '#4fb86a', s: '#4fb86a', y: '#ffd76a', w: '#ffffff' }, name);
      this.iconCache.set(key, c);
    }
    return c;
  }

  /** Décors d'un biome, peints à la demande avec sa palette. */
  decor(pal: DecorPalette, seed: number): DecorSet {
    const stone: Palette = { o: OUTLINE, S: pal.rock[2], x: pal.rock[0], y: '#ffb347', Y: '#fff1b8' };
    return {
      trees: [1, 2, 3].map((i) => makeTree(pal, seed + i * 101)),
      bushes: [1, 2].map((i) => makeBush(pal, seed + i * 211)),
      rocks: [1, 2, 3].map((i) => makeRock(pal, seed + i * 307)),
      crystals: [1, 2].map((i) => makeCrystal(pal, seed + i * 401)),
      pillars: [makePillar(pal, seed + 503, false), makePillar(pal, seed + 509, true)],
      lantern: toSprite(fromMap(LANTERN, stone, 'lantern'), 6, 15),
      torii: makeTorii(),
      shroom: toSprite(fromMap(GLOWSHROOM, { o: OUTLINE, A: pal.glow, a: hueShift(pal.glow, 0, 1, 0.7), w: '#ffffff', s: '#e8e0d0' }, 'shroom'), 4, 7),
      bones: toSprite(fromMap(BONES, { o: OUTLINE, W: '#efe6d0', B: '#b3a78c', k: '#1c1024' }, 'bones'), 6, 5),
    };
  }
}
