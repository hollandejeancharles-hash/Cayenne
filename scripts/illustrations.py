#!/usr/bin/env python3
"""Fabrique les illustrations en pied de Cayenne (écran titre, repos, défaite, akimbo) en vrai
pixel art, dans la direction artistique de ses portraits.

Les dessins d'origine (art/cayenne/illustrations/*.png) imitent le pixel art avec des pixels fins
et irréguliers. Chacun est ramené sur une grille régulière, plus grosse, dans une palette commune
à la série : chaque pixel prend la couleur dominante de sa zone, et les traits fins (contours,
yeux) pèsent plus lourd dans le vote, comme pour les portraits (scripts/portraits.py).

Toutes les illustrations sont à la même échelle : la taille de la chevelure fixe le pas de la
grille de chacune (le personnage n'est pas cadré pareil d'un dessin à l'autre).

Usage : python3 -I scripts/illustrations.py [--debug dossier]
Sortie : src/assets/illustrations/<nom>.png, et docs/cayenne-fiche.png (fiche du personnage).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from portraits import build_palette  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art" / "cayenne" / "illustrations"
OUT = ROOT / "src" / "assets" / "illustrations"
DOCS = ROOT / "docs"

# Hauteur de Cayenne debout, en pixels du jeu (dessin de l'écran titre, épée comprise).
STAND = 192
NAMES = ["titre", "repos", "defaite", "akimbo"]


def hair_size(a):
    """Racine de l'aire de la chevelure : mesure de l'échelle du personnage, quelle que soit la pose."""
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return float(np.sqrt(((a[..., 3] > 128) & (g > r + 6) & (g >= b - 12)).sum()))


def bbox(a):
    ys, xs = np.where(a[..., 3] > 128)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def pixelize(a, x0, y0, pitch, w, h, pal, weights):
    """Grille de `w` × `h` pixels ; le pixel (0, 0) couvre le carré de côté `pitch` posé en (x0, y0)."""
    idx = ((a[..., :3].astype(np.float32)[:, :, None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)
    op = a[..., 3] > 128
    H, W = op.shape
    out = np.zeros((h, w, 4), np.uint8)
    for v in range(h):
        ya, yb = max(0, int(round(y0 + v * pitch))), min(H, int(round(y0 + (v + 1) * pitch)))
        if yb <= ya:
            continue
        for u in range(w):
            xa, xb = max(0, int(round(x0 + u * pitch))), min(W, int(round(x0 + (u + 1) * pitch)))
            if xb <= xa:
                continue
            o = op[ya:yb, xa:xb]
            if o.sum() < 0.5 * (yb - ya) * (xb - xa):
                continue
            votes = np.bincount(idx[ya:yb, xa:xb][o], minlength=len(pal)) * weights
            out[v, u, :3] = np.round(pal[votes.argmax()])
            out[v, u, 3] = 255
    return out


def despeckle(img):
    """Retire les pixels isolés (un seul pixel opaque sans voisin) : poussière du dessin d'origine."""
    op = img[..., 3] > 0
    p = np.pad(op, 1)
    n = sum(np.roll(np.roll(p, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))[1:-1, 1:-1] - op
    img[op & (n == 0)] = 0
    return img


def render(a, pitch, pal, weights):
    x0, y0, x1, y1 = bbox(a)
    w, h = int(np.ceil((x1 - x0) / pitch)), int(np.ceil((y1 - y0) / pitch))
    return despeckle(pixelize(a, x0, y0, pitch, w, h, pal, weights))


def main():
    args = sys.argv[1:]
    debug = Path(args[args.index("--debug") + 1]) if "--debug" in args else None
    src = {n: np.array(Image.open(SRC / f"{n}.png").convert("RGBA")) for n in NAMES + ["fiche"]}
    pal, weights = build_palette([src[n] for n in NAMES], 30)
    # Le dessin de l'écran titre donne l'échelle : Cayenne debout y fait STAND pixels. Les autres
    # suivent la taille de leur chevelure (la fiche porte cinq Cayenne : cinq chevelures).
    _, ty0, _, ty1 = bbox(src["titre"])
    pitch0 = (ty1 - ty0) / STAND
    hair0 = hair_size(src["titre"])
    OUT.mkdir(parents=True, exist_ok=True)
    out = {}
    for n in NAMES:
        pitch = pitch0 * hair_size(src[n]) / hair0
        out[n] = render(src[n], pitch, pal, weights)
        Image.fromarray(out[n], "RGBA").save(OUT / f"{n}.png", optimize=True)
        print(f"{n} : {out[n].shape[1]} × {out[n].shape[0]} (pas {pitch:.1f})")
    # La fiche (documentation) est plus fine : à l'échelle du jeu, les visages s'y effaceraient.
    fiche = src["fiche"]
    _, fy0, _, fy1 = bbox(fiche)
    pitch = (fy1 - fy0) / 210
    img = render(fiche, pitch, pal, weights)
    big = Image.fromarray(img, "RGBA").resize((img.shape[1] * 3, img.shape[0] * 3), Image.NEAREST)
    bg = Image.new("RGBA", big.size, (28, 24, 40, 255))
    bg.alpha_composite(big)
    bg.convert("RGB").save(DOCS / "cayenne-fiche.png", optimize=True)
    print(f"fiche : {img.shape[1]} × {img.shape[0]} → {DOCS / 'cayenne-fiche.png'} ; {len(pal)} couleurs")
    if debug:
        debug.mkdir(parents=True, exist_ok=True)
        for n, img in out.items():
            im = Image.fromarray(img, "RGBA")
            im.resize((im.width * 4, im.height * 4), Image.NEAREST).save(debug / f"{n}.png")


if __name__ == "__main__":
    main()
