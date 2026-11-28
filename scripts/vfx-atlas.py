#!/usr/bin/env python3
"""Assemble l'atlas des effets haute définition à partir du « Particle Pack » de Kenney (CC0).

Chaque texture du pack (blanche sur fond transparent) devient une case de 256 × 256 d'une image en
niveaux de gris : l'intensité (luminance × opacité), que le jeu teinte et additionne à la lumière.
Une marge autour de chaque case évite que les niveaux de mipmap ne débordent sur la voisine.

Usage : python3 -I scripts/vfx-atlas.py "<dossier kenney_particle_pack>"
Sortie : src/assets/vfx/atlas.png et src/game/vfx-atlas.ts (index des cases).
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
CELL, PAD, COLS = 256, 8, 8

# nom dans le jeu → fichier du pack
PICK = {
    'glow': 'circle_05', 'ring': 'circle_02', 'ringThick': 'circle_03', 'ringSoft': 'circle_01',
    'light': 'light_01', 'halo': 'light_03', 'flare': 'flare_01',
    'magicA': 'magic_01', 'magicB': 'magic_02', 'burst': 'magic_03', 'cross': 'magic_04', 'flash': 'magic_05',
    'muzzleA': 'muzzle_02', 'muzzleB': 'muzzle_04', 'muzzleC': 'muzzle_05',
    'fireA': 'fire_01', 'fireB': 'fire_02', 'flameA': 'flame_05', 'flameB': 'flame_06', 'wispA': 'flame_01', 'wispB': 'flame_03',
    'scorchA': 'scorch_01', 'scorchB': 'scorch_03',
    'smokeA': 'smoke_01', 'smokeB': 'smoke_04', 'smokeC': 'smoke_07', 'smokeRing': 'smoke_10',
    'boltA': 'spark_01', 'boltB': 'spark_02', 'boltV': 'spark_05', 'arc': 'spark_07',
    'star': 'star_01', 'starB': 'star_06', 'starC': 'star_08', 'starBig': 'star_09', 'twinkle': 'star_04',
    'slashA': 'slash_01', 'slashB': 'slash_03', 'slashC': 'slash_04', 'twirlA': 'twirl_01', 'twirlB': 'twirl_03',
    'trace': 'trace_01', 'traceB': 'trace_06', 'scratch': 'scratch_01', 'dirt': 'dirt_01', 'heart': 'symbol_01',
}


def main() -> None:
    src = Path(sys.argv[1])
    names = list(PICK)
    rows = (len(names) + COLS - 1) // COLS
    atlas = Image.new('L', (COLS * CELL, rows * CELL), 0)
    index = {}
    inner = CELL - 2 * PAD
    for i, name in enumerate(names):
        im = Image.open(src / f'{PICK[name]}.png').convert('RGBA')
        r, g, b, a = im.split()
        lum = Image.merge('RGB', (r, g, b)).convert('L')
        inten = ImageChops.multiply(lum, a)  # luminance × opacité
        inten = inten.resize((inner, inner), Image.LANCZOS)
        x, y = (i % COLS) * CELL, (i // COLS) * CELL
        atlas.paste(inten, (x + PAD, y + PAD))
        index[name] = (x + PAD, y + PAD)
    out = ROOT / 'src' / 'assets' / 'vfx' / 'atlas.png'
    out.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(out, optimize=True)
    W, H = atlas.size
    lines = [
        '// Généré par scripts/vfx-atlas.py : cases de l\'atlas des effets (Particle Pack de Kenney, CC0).',
        '// [u0, v0, u1, v1] en coordonnées normalisées.',
        '',
        'export const VFX_TEX = {',
    ]
    for name, (x, y) in index.items():
        lines.append(f'  {name}: [{x / W:.6f}, {y / H:.6f}, {(x + inner) / W:.6f}, {(y + inner) / H:.6f}],')
    lines += ['} as const;', '', 'export type VfxTex = keyof typeof VFX_TEX;', '']
    (ROOT / 'src' / 'game' / 'vfx-atlas.ts').write_text('\n'.join(lines))
    print(f'{len(names)} textures → {out} ({W}×{H}, {out.stat().st_size // 1024} Ko)')


if __name__ == '__main__':
    main()
