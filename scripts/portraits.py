#!/usr/bin/env python3
"""Fabrique les portraits de dialogue en pixel art : les douze humeurs de Cayenne, sa vignette
du HUD et les neuf gardiens.

Les planches (art/cayenne/portraits-1.png et -2.png : 3 × 2 bustes chacune ; art/gardiens/
portraits.png : 3 × 3) imitent le pixel art sans grille régulière. Chaque portrait est ramené à
une vraie grille de 128 × 128 pixels, affichée à la taille des pixels du jeu : chaque pixel prend
la couleur dominante de sa zone, dans une palette commune à la série ; les traits fins (contours,
yeux, dents) pèsent plus lourd dans le vote, sinon ils disparaîtraient.

Cayenne garde le même buste d'une humeur à l'autre : tout vient du portrait « calme », sauf le
visage. Les têtes sont d'abord recalées les unes sur les autres (elles n'ont pas le même cadrage
d'une planche à l'autre).

Usage : python3 -I scripts/portraits.py [--debug dossier]
Sortie : src/assets/portraits/<humeur>.png, hud.png et gardiens/<gardien>.png
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art"
OUT = ROOT / "src" / "assets" / "portraits"
SIZE = 128  # côté d'un portrait, en pixels du jeu
ICON = 36  # côté de la vignette du HUD : le visage seul, à plus gros pixels

# Ordre de lecture des planches : de gauche à droite, de haut en bas.
MOODS = [
    ["calm", "smile", "laugh", "surprised", "sad", "shout"],
    ["pout", "shy", "fierce", "hurt", "yawn", "cry"],
]
GUARDIANS = ["king", "frog", "shogun", "tanuki", "brasier", "cyclop", "esprit", "daitengu", "ancient"]


def bands(used, n):
    """Les `n` plus longues plages occupées d'un profil (lignes ou colonnes), dans l'ordre."""
    runs, start = [], None
    for i, u in enumerate(list(used) + [False]):
        if u and start is None:
            start = i
        elif not u and start is not None:
            runs.append((start, i))
            start = None
    return sorted(sorted(runs, key=lambda r: r[0] - r[1])[:n])


def cells(path, cols, rows):
    """Découpe une planche en portraits, chacun cadré au plus juste."""
    a = np.array(Image.open(path).convert("RGBA"))
    solid = a[..., 3] > 128
    out = []
    for y0, y1 in bands(solid.sum(1) > 4, rows):
        for x0, x1 in bands(solid[y0:y1].sum(0) > 4, cols):
            out.append(a[y0:y1, x0:x1])
    if len(out) != cols * rows:
        sys.exit(f"{path} : {len(out)} portraits trouvés, {cols * rows} attendus")
    return out


def kmeans(px, k, rounds=30, seed=3):
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), k, replace=False)].astype(np.float32)
    for _ in range(rounds):
        lab = ((px[:, None, :] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            if (lab == j).any():
                c[j] = px[lab == j].mean(0)
    return c


def build_palette(images, k):
    """Palette d'une série : les grandes masses, plus les petites touches qu'une moyenne noierait
    (blanc des yeux et des dents, rouge vif, or). Renvoie les couleurs et leur poids dans le vote."""
    px = np.concatenate([a[a[..., 3] > 220][:, :3] for a in images]).astype(np.float32)
    rng = np.random.default_rng(1)
    base = kmeans(px[rng.choice(len(px), min(len(px), 60000), replace=False)], k)
    r, g, b = px[:, 0], px[:, 1], px[:, 2]
    mx, mn = px.max(1), px.min(1)
    touches = [mn > 215, (r > 150) & (g < 70) & (b < 80), (r > 190) & (g > 140) & (b < 110), mx < 45]
    extra = []
    for m in touches:
        p = px[m]
        if len(p) > 200:
            extra += list(kmeans(p[rng.choice(len(p), min(len(p), 20000), replace=False)], 2))
    pal = []
    for c in sorted(list(base) + extra, key=lambda c: c.sum()):
        if all(np.abs(c - q).sum() > 18 for q in pal):
            pal.append(c)
    pal = np.array(pal, np.float32)
    w = np.ones(len(pal))
    for i, (cr, cg, cb) in enumerate(pal):
        if max(cr, cg, cb) < 70:
            w[i] = 1.45  # contours, sourcils, cils
        elif min(cr, cg, cb) > 205:
            w[i] = 1.7  # blanc des yeux, dents
        elif cr > 140 and cg < 75 and cb < 85:
            w[i] = 1.5  # iris
    return pal, w


def pixelize(a, x0, y0, pitch, pal, weights, size=SIZE):
    """Portrait `size` × `size` : le pixel (0, 0) couvre le carré de côté `pitch` posé en (x0, y0)."""
    idx = ((a[..., :3].astype(np.float32)[:, :, None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)
    op = a[..., 3] > 128
    H, W = op.shape
    out = np.zeros((size, size, 4), np.uint8)
    for v in range(size):
        ya, yb = int(round(y0 + v * pitch)), int(round(y0 + (v + 1) * pitch))
        ya, yb = max(0, ya), min(H, yb)
        if yb <= ya:
            continue
        for u in range(size):
            xa, xb = int(round(x0 + u * pitch)), int(round(x0 + (u + 1) * pitch))
            xa, xb = max(0, xa), min(W, xb)
            if xb <= xa:
                continue
            o = op[ya:yb, xa:xb]
            if o.sum() < 0.5 * pitch * pitch:
                continue
            votes = np.bincount(idx[ya:yb, xa:xb][o], minlength=len(pal)) * weights
            out[v, u, :3] = np.round(pal[votes.argmax()])
            out[v, u, 3] = 255
    return out


def head_left(a):
    """Bord gauche de la tête : la silhouette de la chevelure, dans la moitié haute du portrait."""
    return int(np.where((a[: int(a.shape[0] * 0.46), :, 3] > 128).any(0))[0].min())


def is_skin(a):
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return (a[..., 3] > 128) & (r > 150) & (g > 95) & (b > 105) & (r > g + 18) & (g > b + 4)


def is_hair(a):
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return (a[..., 3] > 128) & (g > r + 4) & (g >= b)


def largest(m):
    """Plus grande composante connexe d'un masque."""
    left, best = m.copy(), np.zeros_like(m)
    while left.any():
        y, x = np.argwhere(left)[0]
        comp = np.zeros_like(m)
        comp[y, x] = True
        stack = [(y, x)]
        while stack:
            y, x = stack.pop()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and left[ny, nx] and not comp[ny, nx]:
                    comp[ny, nx] = True
                    stack.append((ny, nx))
        left &= ~comp
        if comp.sum() > best.sum():
            best = comp
    return best


def grow(m, n):
    for _ in range(n):
        g = m.copy()
        g[1:] |= m[:-1]
        g[:-1] |= m[1:]
        g[:, 1:] |= m[:, :-1]
        g[:, :-1] |= m[:, 1:]
        m = g
    return m


def fill(m):
    """Bouche les trous d'un masque (yeux, bouche ouverte au milieu de la peau)."""
    H, W = m.shape
    outside = np.zeros((H, W), bool)
    stack = [(y, x) for y in range(H) for x in (0, W - 1) if not m[y, x]] + [(y, x) for x in range(W) for y in (0, H - 1) if not m[y, x]]
    for y, x in stack:
        outside[y, x] = True
    while stack:
        y, x = stack.pop()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and not m[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                stack.append((ny, nx))
    return ~outside


def hero(debug):
    sheets = [cells(ART / "cayenne" / f"portraits-{i + 1}.png", 3, 2) for i in range(2)]
    busts = dict(zip(MOODS[0] + MOODS[1], sheets[0] + sheets[1]))
    pal, weights = build_palette(list(busts.values()), 30)
    calm = busts["calm"]
    pitch = calm.shape[0] / SIZE  # le buste « calme » occupe toute la hauteur
    left = (calm.shape[1] - SIZE * pitch) / 2
    # Même grille pour tous, calée sur la tête : sommet du portrait, bord gauche de la chevelure.
    pixels = {mood: pixelize(a, left + head_left(a) - head_left(calm), 0, pitch, pal, weights) for mood, a in busts.items()}
    base = pixels["calm"]
    # Le visage : la peau de toutes les humeurs (sans l'oreille ni la broche), élargie au contour
    # du menton, trous bouchés (yeux, bouche). La chevelure du portrait calme reste par-dessus.
    skin = np.zeros((SIZE, SIZE), bool)
    for p in pixels.values():
        skin |= is_skin(p)
    face = fill(grow(largest(skin), 2)) & ~is_hair(base)
    # Sous le menton du portrait calme, le cou et le col ne changent pas.
    r, g, b = (base[..., i].astype(int) for i in range(3))
    face &= ~largest((base[..., 3] > 128) & (r > g + 40) & (r > b + 30) & ~is_skin(base))  # l'écharpe (pas les iris)
    out = {}
    for mood, p in pixels.items():
        img = base.copy()
        img[face] = p[face]
        # Une mèche qui déborde sur le visage prend les verts du portrait calme.
        stray = face & is_hair(p)
        if stray.any():
            greens = np.unique(base[is_hair(base)][:, :3], axis=0).astype(np.float32)
            near = ((p[stray][:, None, :3].astype(np.float32) - greens[None]) ** 2).sum(-1).argmin(-1)
            img[stray, :3] = greens[near]
        out[mood] = img
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()
    for mood, img in out.items():
        Image.fromarray(img, "RGBA").save(OUT / f"{mood}.png", optimize=True)
    # Vignette du HUD : le visage calme, re-pixellisé plus gros, centré sur la peau.
    ys, xs = np.where(largest(skin))
    cx, cy = left + (xs.min() + xs.max() + 1) / 2 * pitch, (ys.min() + ys.max() + 1) / 2 * pitch
    coarse = (xs.max() - xs.min() + 1) * pitch / 26  # le visage fait 26 pixels de large
    icon = pixelize(calm, cx - ICON / 2 * coarse, cy - ICON * 0.56 * coarse, coarse, pal, weights, ICON)
    Image.fromarray(icon, "RGBA").save(OUT / "hud.png", optimize=True)
    print(f"Cayenne : {len(out)} portraits de {SIZE} × {SIZE}, vignette de {ICON} × {ICON}, {len(pal)} couleurs")
    if debug:
        sheet(debug / "cayenne.png", [out[m] for m in MOODS[0] + MOODS[1]], 6, 3)
        sheet(debug / "cayenne-brut.png", [pixels[m] for m in MOODS[0] + MOODS[1]], 6, 3)
        Image.fromarray((face * 255).astype(np.uint8)).resize((SIZE * 4, SIZE * 4), Image.NEAREST).save(debug / "visage.png")
        Image.fromarray(icon, "RGBA").resize((ICON * 8, ICON * 8), Image.NEAREST).save(debug / "hud.png")


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])


def dissolve(img, depth=14):
    """Un buste coupé net par le bord de son cadre s'y dissout en trame de pixels, comme les
    dégradés du jeu, au lieu de s'arrêter sur une ligne droite. Seuls les côtés coupés sont
    concernés : ceux où la silhouette s'arrête à la même colonne sur toute une hauteur (le bas,
    lui, passe derrière la boîte de texte)."""
    out = img.copy()
    op = img[..., 3] > 0
    ys, xs = np.mgrid[0:SIZE, 0:SIZE]
    cols = np.where(op.any(0))[0]
    for edge, d in ((cols.min(), xs - cols.min()), (cols.max(), cols.max() - xs)):
        flat = (op[:, edge] | op[:, min(SIZE - 1, max(0, edge + (1 if edge == cols.min() else -1)))]).sum()
        if flat < 24:
            continue
        keep = (d + 0.5) / depth * 16 > BAYER[ys % 4, xs % 4] + 0.5
        out[~keep & (d >= 0) & (d < depth), 3] = 0
    return out


def guardians(debug):
    busts = cells(ART / "gardiens" / "portraits.png", 3, 3)
    pal, weights = build_palette(busts, 44)
    (OUT / "gardiens").mkdir(parents=True, exist_ok=True)
    imgs = []
    for name, a in zip(GUARDIANS, busts):
        pitch = max(a.shape[:2]) / SIZE
        # Centré, posé sur le bord inférieur.
        img = dissolve(pixelize(a, (a.shape[1] - SIZE * pitch) / 2, a.shape[0] - SIZE * pitch, pitch, pal, weights))
        Image.fromarray(img, "RGBA").save(OUT / "gardiens" / f"{name}.png", optimize=True)
        imgs.append(img)
    print(f"Gardiens : {len(imgs)} portraits de {SIZE} × {SIZE}, {len(pal)} couleurs")
    if debug:
        sheet(debug / "gardiens.png", imgs, 3)


def sheet(path, imgs, cols, zoom=3):
    rows = (len(imgs) + cols - 1) // cols
    out = Image.new("RGBA", (cols * SIZE, rows * SIZE), (43, 31, 71, 255))
    for i, img in enumerate(imgs):
        out.alpha_composite(Image.fromarray(img, "RGBA"), ((i % cols) * SIZE, (i // cols) * SIZE))
    out.resize((out.width * zoom, out.height * zoom), Image.NEAREST).convert("RGB").save(path)


def main():
    args = sys.argv[1:]
    debug = None
    if "--debug" in args:
        debug = Path(args[args.index("--debug") + 1])
        debug.mkdir(parents=True, exist_ok=True)
    hero(debug)
    guardians(debug)


if __name__ == "__main__":
    main()
