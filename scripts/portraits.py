#!/usr/bin/env python3
"""Découpe les deux planches d'expressions de Cayenne (3 × 2 bustes chacune, fond transparent)
en douze portraits WebP utilisés par les dialogues.

Usage : python3 -I scripts/portraits.py <planche 1> <planche 2>
Sortie : src/assets/portraits/<humeur>.webp
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# Ordre de lecture des planches : de gauche à droite, de haut en bas.
MOODS = [
    ["calm", "smile", "laugh", "surprised", "sad", "shout"],
    ["pout", "shy", "fierce", "hurt", "yawn", "cry"],
]
OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "portraits"


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for path, moods in zip(sys.argv[1:], MOODS):
        sheet = Image.open(path).convert("RGBA")
        cw, ch = sheet.width // 3, sheet.height // 2
        for i, mood in enumerate(moods):
            cell = sheet.crop(((i % 3) * cw, (i // 3) * ch, (i % 3 + 1) * cw, (i // 3 + 1) * ch))
            px = np.array(cell)
            # L'opacité des planches plafonne un peu sous 255 : on la remet à fond,
            # et on efface le voile presque invisible autour du buste.
            a = px[..., 3].astype(np.float32)
            px[..., 3] = np.clip((a - 10) * 255 / (236 - 10), 0, 255).astype(np.uint8)
            out = OUT / f"{mood}.webp"
            Image.fromarray(px).save(out, "WEBP", quality=86, method=6, alpha_quality=90)
            total += out.stat().st_size
            print(f"{mood:10s} {cell.width}×{cell.height}  {out.stat().st_size // 1024} Ko")
    print(f"total : {total // 1024} Ko")


if __name__ == "__main__":
    main()
