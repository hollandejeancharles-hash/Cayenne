// Pixel art dessiné par le code : la palette de Cayenne, les icônes d'épices des cartes
// et quelques décors lumineux (lanterne de pierre, cristaux, champignons phosphorescents).
// Créatures et végétation viennent du pack Ninja Adventure (voir core/assets.ts).

import { Rng } from '../core/rng';
import { ctxOf, fromMap, hueShift, makeCanvas, OUTLINE, outlined, toSprite, type Palette, type Sprite } from '../core/pixel';

// ── Icônes d'épices (14 × 14) ───────────────────────────────────────────────

export type IconName = 'pepper' | 'root' | 'star' | 'leaf' | 'seeds' | 'stick' | 'drop' | 'crystal' | 'flower' | 'guns' | 'katana' | 'naginata' | 'kanabo' | 'tromblon' | 'kunai';

const ICONS: Record<IconName, string[]> = {
  // Armes de l'arsenal : acier (g, G), bois (b, B), or (y) ; la teinte de la carte en accent.
  katana: [
    '............oo',
    '...........ogo',
    '..........ogwo',
    '.........ogwo.',
    '........ogwo..',
    '.......ogwo...',
    '......ogwo....',
    '..oo.ogwo.....',
    '..oyoGwo......',
    '...oyyo.......',
    '..oxoyo.......',
    '.oxxo.oo......',
    'oxxo..........',
    'ooo...........',
  ],
  naginata: [
    '...........ooo',
    '..........ogwo',
    '.........oggwo',
    '.........oGgo.',
    '........oyyo..',
    '.......obbo...',
    '......obBo....',
    '.....obbo.....',
    '....obBo......',
    '...obbo.......',
    '..obBo........',
    '.oaao.........',
    '.ooo..........',
    '..............',
  ],
  kanabo: [
    '.........oooo.',
    '........oGgggo',
    '.......oGgwgGo',
    '......oGgggGo.',
    '.....oGgwgGo..',
    '....oGgggGo...',
    '....oyGGGo....',
    '...oxxyoo.....',
    '..oxxo........',
    '.oxxo.........',
    'oaao..........',
    'ooo...........',
    '..............',
    '..............',
  ],
  tromblon: [
    '..............',
    '...........oo.',
    '..........oyyo',
    'oooo.ooooooyAo',
    'obbboyAAAAAAyo',
    'obBBbyaaaaaayo',
    '.oBBboxxxxxxyo',
    '..oBBo.ooooyyo',
    '...oBo....oyo.',
    '....oo.....o..',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  kunai: [
    '..........oo..',
    '.........owgo.',
    '........owggo.',
    '.......owggo..',
    '.......oggo...',
    '......oGgo....',
    '.....oyGo.....',
    '....oxxo......',
    '...oxxo.......',
    '..oxxo........',
    '.oGGo.........',
    'oG.Go.........',
    'oGGo..........',
    '.oo...........',
  ],
  // Akimbo : deux pistolets tête-bêche.
  guns: [
    '..............',
    'ooooooooo.....',
    'oAAAAAAAyo....',
    'oaaaaaaaxo....',
    '.ooooooxxo....',
    '......oxxo....',
    '......oooo....',
    '....oooo......',
    '....oxxo......',
    '....oxxoooooo.',
    '....oxaaaaaaao',
    '....oyAAAAAAAo',
    '.....ooooooooo',
    '..............',
  ],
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


// ── Décors procéduraux lumineux ─────────────────────────────────────────────

type Tri = [string, string, string]; // sombre, médian, clair

/** Amas de cristaux : éclats tracés colonne par colonne, sans anticrénelage. */
function makeCrystal(cols: Tri, seed: number): Sprite {
  const rng = new Rng(seed);
  const raw = makeCanvas(24, 28);
  const g = ctxOf(raw);
  const shard = (bx: number, by: number, w: number, h: number) => {
    const half = w / 2;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5 - half) / half;
      const top = Math.round(by - h * 0.62 - (1 - Math.abs(u)) * h * 0.38);
      g.fillStyle = i === w - 1 ? cols[0] : u < -0.15 ? cols[2] : cols[1];
      g.fillRect(Math.round(bx - half + i), top, 1, by - top);
    }
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(bx - half + 1), Math.round(by - h * 0.5), 1, 1);
  };
  shard(7, 25, 5, rng.int(10, 14));
  shard(17, 25, 5, rng.int(9, 13));
  shard(12, 26, 7, rng.int(18, 23));
  return toSprite(outlined(raw), 13, 26);
}

export class Art {
  starBlade: Sprite;
  lantern: Sprite;
  bones: Sprite;
  private cache = new Map<string, Sprite>();
  private iconCache = new Map<string, HTMLCanvasElement>();

  constructor() {
    this.starBlade = toSprite(fromMap(STAR_BLADE, { w: '#fff6c8', A: '#ffc857' }, 'star'), 3, 3);
    this.lantern = toSprite(fromMap(LANTERN, { o: OUTLINE, S: '#a9b2c6', x: '#5a6278', y: '#ffb347', Y: '#fff1b8' }, 'lantern'), 6, 15);
    this.bones = toSprite(fromMap(BONES, { o: OUTLINE, W: '#efe6d0', B: '#b3a78c', k: '#1c1024' }, 'bones'), 6, 5);
  }

  crystal(cols: Tri, variant: number): Sprite {
    const key = 'c' + cols.join('') + variant;
    let s = this.cache.get(key);
    if (!s) this.cache.set(key, (s = makeCrystal(cols, 401 + variant * 97)));
    return s;
  }

  shroom(glow: string): Sprite {
    const key = 's' + glow;
    let s = this.cache.get(key);
    if (!s) {
      s = toSprite(fromMap(GLOWSHROOM, { o: OUTLINE, A: glow, a: hueShift(glow, 0, 1, 0.7), w: '#ffffff', s: '#e8e0d0' }, 'shroom'), 4, 7);
      this.cache.set(key, s);
    }
    return s;
  }

  icon(name: IconName, cols: Tri): HTMLCanvasElement {
    const key = name + cols.join('');
    let c = this.iconCache.get(key);
    if (!c) {
      c = fromMap(ICONS[name], { o: OUTLINE, A: cols[2], a: cols[1], x: cols[0], S: '#4fb86a', s: '#4fb86a', y: '#ffd76a', w: '#ffffff', g: '#c8c4d0', G: '#787282', b: '#9a6444', B: '#6a4230' }, name);
      this.iconCache.set(key, c);
    }
    return c;
  }
}
