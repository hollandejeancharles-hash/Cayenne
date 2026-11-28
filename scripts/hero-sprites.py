#!/usr/bin/env python3
"""Fabrique la planche de sprites de Cayenne à partir de ses planches de dessins (art/cayenne/).

Les dessins imitent le pixel art mais n'ont pas de grille régulière (un « pixel » y fait 8 à 20 px
d'écran) et changent d'échelle d'une planche à l'autre. La fabrication travaille donc en deux
temps :

1. en haute définition, sur les dessins : découpe, mise à l'échelle sur la chevelure, retrait des
   armes tenues en main et des bras (le jeu les anime lui-même), correction de l'écharpe vue de
   dos, puis synthèse de ce qui manque : les petites poses (respiration, clignement, élan,
   retour) par déformation du dessin debout, et les fentes en posant la tête du dessin debout
   sur un corps dessiné en fente ;
2. re-pixellisation : chaque pixel du jeu prend la couleur dominante de sa zone, dans une palette
   commune ; les images sont recalées sur les pieds et le centre de la chevelure.

L'épée, les pistolets et le fourreau sont redessinés d'après les mêmes planches, puis tournés sur
32 angles.

Les planches :
  course-profil.png, course-face-dos-trois-quarts.png, poses.png
      les trois planches d'origine, sur une grille : elles fixent la palette. La course de profil
      (huit images) et les poses debout de face, de dos et de trois quarts en viennent.
  trois-quarts-dos.png        poses debout de trois quarts dos
  profil-debout.png           profil debout : repos, élan, fente, recul
  course-face.png, course-dos.png, course-trois-quarts-face.png, course-trois-quarts-dos.png
      courses en huit images
  attaques.png                fentes de face, de trois quarts face, de trois quarts dos et de dos
  coup-lourd.png              coup lourd (troisième temps du combo) dans les cinq vues
  recul.png                   recul dans ces quatre vues
  ruee.png                    ruée dans les cinq vues
  chute.png, victoire.png     chute et bond de joie, joués dans toutes les vues
Ces planches-là n'ont pas de grille : une rangée de personnages sur fond transparent.

Usage : python3 -I scripts/hero-sprites.py [dossier des planches] [--debug dossier]
        (--debug : planche de contrôle agrandie, avec ancres et mains)
Sortie : src/assets/hero/cayenne.png et cayenne.json
Dépendances : numpy, Pillow
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art" / "cayenne"
OUT = ROOT / "src" / "assets" / "hero"
HAIR = 18  # largeur de la chevelure, en pixels du jeu : fixe l'échelle de tout le personnage
CELL = 48  # case de la planche produite
AX, AY = 24, 42  # ancre dans la case : centre de la chevelure, ligne du sol
WCELL = 40  # case d'une arme ; sa prise est au centre
ANGLES = 32
COLS = 12

# Planches d'origine : colonnes, lignes, largeur de la chevelure à l'écran.
SHEETS = {"side": (4, 2, 198), "multi": (4, 3, 167), "pose": (3, 2, 195)}


def load(paths):
    out = {}
    for (name, (cols, rows, hair)), path in zip(SHEETS.items(), paths):
        im = Image.open(path).convert("RGBA")
        cw, ch = im.width // cols, im.height // rows
        out[name] = {
            "k": HAIR / hair,  # facteur de réduction vers les pixels du jeu
            "cells": [[np.array(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))) for c in range(cols)] for r in range(rows)],
        }
    return out


def figures(path, n, scale_on=None):
    """Planche sans grille : `n` personnages côte à côte sur fond
    transparent. Chacun est isolé par les colonnes vides qui le séparent de ses voisins, puis posé
    dans une case de même largeur sans changer de hauteur : le sol reste commun à la rangée.
    L'échelle se mesure sur la largeur des chevelures, comme pour les planches d'origine
    (`scale_on` : sur ces personnages seulement, quand les autres ont la tête penchée ou couchée)."""
    im = np.array(Image.open(path).convert("RGBA"))
    used = list((im[..., 3] > 128).sum(0) > 2) + [False]
    runs, start = [], None
    for x, u in enumerate(used):
        if u and start is None:
            start = x
        elif not u and start is not None:
            # Un petit vide ne sépare pas deux personnages : c'est un pan d'écharpe qui flotte.
            if runs and start - runs[-1][1] < im.shape[1] * 0.004:
                runs[-1][1] = x
            else:
                runs.append([start, x])
            start = None
    runs = sorted(sorted(runs, key=lambda r: r[0] - r[1])[:n])
    if len(runs) != n:
        sys.exit(f"{path} : {len(runs)} personnage(s) trouvé(s), {n} attendus")
    width = max(x1 - x0 for x0, x1 in runs) + 8
    cells, hair = [], []
    for x0, x1 in runs:
        cell = np.zeros((im.shape[0], width, 4), np.uint8)
        off = (width - (x1 - x0)) // 2
        cell[:, off : off + x1 - x0] = im[:, x0:x1]
        cells.append(cell)
        cols = np.where(is_hair(cell).sum(0) > 3)[0]
        hair.append(cols.max() - cols.min() + 1)
    if scale_on is not None:
        hair = [hair[i] for i in scale_on]
    return {"k": HAIR / float(np.median(hair)), "cells": [cells]}


# ── Couleurs ─────────────────────────────────────────────────────────────────


def kmeans(px, k, rounds=40, seed=5):
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), k, replace=False)].astype(np.float32)
    for _ in range(rounds):
        lab = ((px[:, None, :] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            if (lab == j).any():
                c[j] = px[lab == j].mean(0)
    return c


def build_palette(sheets):
    """Palette commune : les grandes masses, plus les petites touches qu'une moyenne noierait."""
    px = np.concatenate([a[a[..., 3] > 220][:, :3] for s in sheets.values() for row in s["cells"] for a in row]).astype(np.float32)
    rng = np.random.default_rng(2)
    base = kmeans(px[rng.choice(len(px), 120000, replace=False)], 26)
    r, g, b = px[:, 0], px[:, 1], px[:, 2]
    mx, mn = px.max(1), px.min(1)
    touches = [
        mn > 205,  # blanc des yeux, reflets
        (r > 150) & (g < 75) & (b < 80),  # rouge vif des yeux
        (r > 175) & (g > 125) & (b < 105) & (r - b > 90),  # or
        (mx - mn < 34) & (mn > 120) & (mn <= 205),  # acier
        (r > 215) & (g > 165) & (b > 130) & (r - b > 45),  # peau claire
        (g > r + 12) & (g > 150),  # mèche claire
    ]
    extra = []
    for m in touches:
        p = px[m]
        if len(p) > 400:
            extra += list(kmeans(p[rng.choice(len(p), min(len(p), 20000), replace=False)], 2))
    pal = []
    for c in sorted(list(base) + extra, key=lambda c: c.sum()):
        if all(np.abs(c - q).sum() > 22 for q in pal):
            pal.append(c)
    pal = np.array(pal)
    # Les petites touches pèsent plus lourd dans le vote, sinon elles disparaissent.
    w = np.ones(len(pal))
    for i, (cr, cg, cb) in enumerate(pal):
        if min(cr, cg, cb) > 200:
            w[i] = 2.2
        elif cr > 140 and cg < 70:
            w[i] = 2.0
        elif cr > 170 and cg > 120 and cb < 115 and cr - cb > 80:
            w[i] = 1.5
    return pal, w


def rgb(a):
    return (a[..., i].astype(int) for i in range(3))


def is_hair(a):
    r, g, b = rgb(a)
    return (a[..., 3] > 128) & (g > r + 10) & (g > b + 2)


def is_skin(a):
    r, g, b = rgb(a)
    return (a[..., 3] > 128) & (r > 185) & (g > 135) & (b > 118) & (r - b > 40) & (r - g > 14) & (g > b)


def is_steel(a):
    r, g, b = rgb(a)
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    return (a[..., 3] > 128) & (mx - mn < 46) & (mn > 110)


def is_red(a):
    r, g, b = rgb(a)
    return (a[..., 3] > 128) & (r > g + 28) & (r > b + 18) & (r > 80) & ~is_skin(a)


def is_dark(a):
    r, g, b = rgb(a)
    return (a[..., 3] > 128) & (np.maximum(np.maximum(r, g), b) < 78)


# ── Géométrie ────────────────────────────────────────────────────────────────


def flood(mask, seeds):
    """Partie de `mask` reliée aux points de départ `seeds` (4 voisins)."""
    H, W = mask.shape
    out = np.zeros((H, W), bool)
    stack = [(y, x) for y, x in seeds if mask[y, x]]
    for y, x in stack:
        out[y, x] = True
    while stack:
        y, x = stack.pop()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                stack.append((ny, nx))
    return out


def blobs(mask, min_area=1):
    """Composantes connexes : (aire, cx, cy, x0, y0, x1, y1, masque), par aire décroissante."""
    left = mask.copy()
    out = []
    while True:
        ys, xs = np.where(left)
        if not len(ys):
            break
        comp = flood(left, [(ys[0], xs[0])])
        left &= ~comp
        cy, cx = np.where(comp)
        if len(cy) >= min_area:
            out.append((len(cy), float(cx.mean()), float(cy.mean()), int(cx.min()), int(cy.min()), int(cx.max()), int(cy.max()), comp))
    return sorted(out, key=lambda c: -c[0])


def affine(a, m):
    """Applique la transformation `m` (3×3, vers l'avant) à l'image, sans mélange de couleurs."""
    inv = np.linalg.inv(m)
    im = Image.fromarray(a, "RGBA").transform((a.shape[1], a.shape[0]), Image.AFFINE, tuple(inv[:2].ravel()), resample=Image.NEAREST)
    return np.array(im)


def apply(m, p):
    v = m @ np.array([p[0], p[1], 1.0])
    return [float(v[0]), float(v[1])]


def about(px, py, m):
    t = np.array([[1, 0, px], [0, 1, py], [0, 0, 1.0]])
    return t @ m @ np.linalg.inv(t)


def rot(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])


def scale(sx, sy):
    return np.array([[sx, 0, 0], [0, sy, 0], [0, 0, 1.0]])


def move(dx, dy):
    return np.array([[1, 0, dx], [0, 1, dy], [0, 0, 1.0]])


# ── Une image de base, en haute définition ──────────────────────────────────


class Base:
    """Un dessin d'origine, avec son échelle, son ancre (centre de la chevelure, sol) et ses poings."""

    def __init__(self, a, k, floor=None):
        self.a = a
        self.k = k
        self.lp = 1 / k  # un pixel du jeu, en pixels d'écran
        ys, xs = np.where(is_hair(a))
        self.cx = float(xs.mean())
        self.hair_bottom = int(ys.max())
        self.floor = float(np.where(a[..., 3] > 128)[0].max() + 1 if floor is None else floor)
        self.hands = self.find_hands()

    def fists(self):
        """Amas de peau sous le visage, à l'écart de l'axe du corps."""
        lp = self.lp
        skin = is_skin(self.a)
        skin[: int(self.floor - 18 * lp)] = False
        skin[int(self.floor - 5 * lp) :] = False
        return [c for c in blobs(skin, int(1.2 * lp * lp)) if 3.5 * lp <= abs(c[1] - self.cx) <= 11.5 * lp]

    def find_hands(self):
        found = [(c[1], c[2]) for c in self.fists()]
        lp = self.lp
        left = min((h for h in found if h[0] < self.cx), default=None)
        right = max((h for h in found if h[0] > self.cx), default=None)
        if left is None and right is None:
            left, right = (self.cx - 7 * lp, self.floor - 11 * lp), (self.cx + 7 * lp, self.floor - 11 * lp)
        # Un poing caché derrière le corps : on le suppose symétrique de l'autre.
        left = left or (2 * self.cx - right[0], right[1])
        right = right or (2 * self.cx - left[0], left[1])
        return [list(left), list(right)]

    def copy(self, a=None, hands=None):
        b = object.__new__(Base)
        b.__dict__.update(self.__dict__)
        b.a = self.a if a is None else a
        b.hands = [list(h) for h in (self.hands if hands is None else hands)]
        return b

    def warp(self, m):
        """Déforme le dessin autour de ses pieds ; les poings suivent."""
        m = about(self.cx, self.floor, m)
        return self.copy(affine(self.a, m), [apply(m, h) for h in self.hands])

    def lean(self, dx, hip=9.0, neck=15.0):
        """Penche le haut du corps de `dx` pixels du jeu sans le déformer : les jambes restent en
        place, le tronc s'incline ligne à ligne, et la tête suit d'un seul bloc (la chevelure
        garde sa forme, ce qu'une inclinaison de toute l'image ne permet pas)."""
        if not dx:
            return self
        lp = self.lp
        y_hip, y_neck = self.floor - hip * lp, self.floor - neck * lp
        shift = lambda y: dx * lp * min(1.0, max(0.0, (y_hip - y) / (y_hip - y_neck)))
        a = np.zeros_like(self.a)
        for y in range(a.shape[0]):
            d = int(round(shift(y)))
            if d == 0:
                a[y] = self.a[y]
            elif d > 0:
                a[y, d:] = self.a[y, :-d]
            else:
                a[y, :d] = self.a[y, -d:]
        return self.copy(a, [[h[0] + shift(h[1]), h[1]] for h in self.hands])

    def settle(self, d, hip=9.0):
        """Tasse le haut du corps de `d` pixels du jeu (respiration, genoux qui plient) : les jambes restent."""
        if not d:
            return self
        a = self.a.copy()
        cut = int(self.floor - hip * self.lp)
        dy = int(round(d * self.lp))
        if dy > 0:
            a[dy:cut] = self.a[: cut - dy]
            a[:dy] = 0
        return self.copy(a, [[h[0], h[1] + (dy if h[1] < cut else 0)] for h in self.hands])


# ── Retouches en haute définition ───────────────────────────────────────────

SLEEVE = (59, 46, 62)  # violet nuit du manteau


def cut_weapon(base, side, band_up, band_down, inset=0.3):
    """Retire ce qui est tenu au bout du poing du côté `side` (−1 gauche, +1 droite).
    `inset` : de combien la coupe mord sur le poing (un pistolet se tient au-dessus du poing)."""
    fists = [c for c in base.fists() if (c[1] - base.cx) * side > 0]
    if not fists:
        return base
    f = max(fists, key=lambda c: (c[1] - base.cx) * side)
    edge = f[5] if side > 0 else f[3]
    cx, cy = f[1], f[2]
    a, lp = base.a, base.lp
    H, W = a.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    opaque = a[..., 3] > 128
    r, g, b = rgb(a)
    gold = opaque & (r > 150) & (g > 105) & (b < 120) & (r - b > 60)
    # Tout ce qui dépasse du poing, dans la bande où se tient l'arme…
    beyond = ((xs - edge) * side > -inset * lp) & (ys > cy - band_up * lp) & (ys < cy + band_down * lp) & opaque & ~is_red(a)
    # …et la garde ou la culasse (or, acier) restée collée au poing.
    near = (np.hypot(xs - cx, ys - cy) < 3.4 * lp) & ((xs - cx) * side > -1.0 * lp) & (gold | is_steel(a))
    body = a.copy()
    body[(beyond | near) & ~is_skin(a)] = 0
    return base.copy(body)


def torso_bounds(base):
    """Bords gauche et droit du tronc, mesurés aux hanches (sous les poings, au-dessus des bottes)."""
    lp = base.lp
    rows = base.a[int(base.floor - 7.6 * lp) : int(base.floor - 6.0 * lp), :, 3] > 128
    cols = np.where(rows.all(0))[0]
    if not len(cols):
        return -5 * lp, 5 * lp
    return float(cols.min() - base.cx), float(cols.max() + 1 - base.cx)


def strip_arms(base, torso):
    """Retire les deux bras (manche et poing) : pour les gestes, le jeu les dessine lui-même, de
    l'épaule à la main. Le contour du tronc est refermé le long de la coupe."""
    a, lp = base.a.copy(), base.lp
    H, W = a.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    for c in base.fists():
        side = 1 if c[1] > base.cx else -1
        bound = base.cx + (torso[1] if side > 0 else torso[0])
        opaque = a[..., 3] > 128
        zone = ((xs - bound) * side > 0) & (ys > c[2] - 6.0 * lp) & (ys < c[2] + 2.8 * lp) & opaque & ~is_red(a) & ~is_hair(a)
        fy, fx = np.where(c[7] & zone)
        arm = flood(zone, list(zip(fy, fx)))
        if not arm.any():
            continue
        a[arm] = 0
        rows = arm.any(1)
        inside = (xs - bound) * side
        seam = rows[:, None] & (inside <= 0) & (inside > -1.0 * lp) & (a[..., 3] > 128) & ~is_red(a)
        a[seam] = (*OUTLINE, 255)
    return base.copy(a)


def any_fists(base):
    """Toute peau sous le visage, où qu'elle soit : en course ou dans une fente, un poing peut
    passer devant le corps ou s'en écarter beaucoup."""
    lp = base.lp
    skin = is_skin(base.a)
    skin[int(base.floor - 4 * lp) :] = False
    # Le visage reste : il touche les yeux (blanc, rouge vif) ou se tient sous la frange.
    r, g, b = rgb(base.a)
    eyes = (base.a[..., 3] > 128) & ((np.minimum(np.minimum(r, g), b) > 205) | ((r > 140) & (g < 80) & (b < 90)))
    m = int(1.3 * lp)
    return [
        c for c in blobs(skin, int(1.0 * lp * lp))
        if c[2] > base.hair_bottom + 1.2 * lp and c[0] < 15 * lp * lp and eyes[max(0, c[4] - m) : c[6] + m, max(0, c[3] - m) : c[5] + m].sum() <= 0.2 * lp * lp
    ]


def strip_spread_arms(base):
    """Retire deux bras écartés du corps, dans une pose où le tronc ne se mesure pas aux hanches
    (fente, jambes fléchies) : de chaque poing, on remonte la manche vers le corps jusqu'à ce
    qu'elle s'épaississe d'un coup — c'est le tronc — et l'on coupe là."""
    a, lp = base.a.copy(), base.lp
    H, W = a.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    for c in any_fists(base):
        side = 1 if c[1] > base.cx else -1
        solid = (a[..., 3] > 128) & ~is_red(a) & ~is_hair(a)
        y, x = int(c[2]), int(c[3] if side > 0 else c[5])
        bound = None
        for _ in range(int(12 * lp)):
            x -= side
            if not 0 <= x < W:
                break
            col = solid[:, x]
            if not col[y]:
                y0 = max(0, y - int(2 * lp))
                near = np.where(col[y0 : y + int(2 * lp)])[0]
                if not len(near):
                    break
                y = y0 + int(near[np.abs(near - (y - y0)).argmin()])
            top = bot = y
            while top > 0 and col[top - 1]:
                top -= 1
            while bot < H - 1 and col[bot + 1]:
                bot += 1
            if bot - top + 1 > 5.0 * lp:
                bound = x + side
                break
            y = (top + bot) // 2
        if bound is None:
            continue
        zone = ((xs - bound) * side >= 0) & (ys > min(c[2], y) - 4.0 * lp) & (ys < max(c[2], y) + 3.0 * lp) & (a[..., 3] > 128) & ~is_red(a) & ~is_hair(a)
        fy, fx = np.where(c[7] & zone)
        arm = flood(zone, list(zip(fy, fx)))
        if not arm.any():
            continue
        a[arm] = 0
        inside = (xs - bound) * side
        seam = arm.any(1)[:, None] & (inside < 0) & (inside >= -1.0 * lp) & (a[..., 3] > 128) & ~is_red(a)
        a[seam] = (*OUTLINE, 255)
    return base.copy(a)


def hide_fists(base, every=False):
    """Remplace les poings par un bout de manche : le jeu dessine les mains lui-même, pour qu'elles
    accompagnent la lame et visent avec les pistolets. Les poignets restent notés dans `hands`.
    `every` : en course, un poing peut passer devant le corps ; on prend alors toute peau sous le visage."""
    a = base.a.copy()
    found = any_fists(base) if every else base.fists()
    for c in found:
        a[c[7]] = (*SLEEVE, 255)
    return base.copy(a)


def fix_back_scarf(base, torso):
    """De dos, le dessin montrait quatre pans d'écharpe : deux qui pendent dans le dos et deux
    « ailes » qui dépassaient de chaque côté. On retire les ailes : restent le tour de cou, le nœud
    et les deux pans. `torso` : bords du tronc ; rien n'est coupé en deçà."""
    a, lp = base.a.copy(), base.lp
    H, W = a.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    hb = base.hair_bottom
    left, right = base.cx + torso[0] - 0.6 * lp, base.cx + torso[1] + 0.6 * lp
    side = (xs < left) | (xs > right)
    rows = (ys > hb - 8 * lp) & (ys < hb + 5 * lp)
    red = side & rows & is_red(a)
    if not red.any():
        return base
    zone = side & rows & (is_red(a) | is_dark(a)) & ~is_hair(a)
    grow = red.copy()
    for _ in range(int(1.5 * lp)):
        g = grow.copy()
        g[1:] |= grow[:-1]
        g[:-1] |= grow[1:]
        g[:, 1:] |= grow[:, :-1]
        g[:, :-1] |= grow[:, 1:]
        grow = g & zone
    a[grow] = 0
    # Le bord de l'écharpe est refermé là où l'aile a été coupée.
    inner = ((xs >= left) & (xs < left + 1.0 * lp)) | ((xs <= right) & (xs > right - 1.0 * lp))
    a[inner & rows & is_red(a) & grow.any(1)[:, None]] = (*OUTLINE, 255)
    return base.copy(a)


def chin_line(base):
    """Dernière ligne du visage : la peau qui touche les yeux."""
    lp = base.lp
    eyes = eye_mask(base.a)
    m = int(1.3 * lp)
    faces = [c for c in blobs(is_skin(base.a), int(lp * lp)) if eyes[max(0, c[4] - m) : c[6] + m, max(0, c[3] - m) : c[5] + m].any()]
    return max(faces, key=lambda c: c[0])[6] + 1 if faces else base.hair_bottom


def compact(base, f):
    """Ramasse le corps sous le menton (facteur `f`, pieds fixes) et descend la tête d'autant, sans
    la déformer : pour un dessin dont le corps est un peu plus grand que dans les autres vues."""
    cut = chin_line(base)
    dy = int(round((base.floor - cut) * (1 - f)))
    body = base.a.copy()
    body[:cut] = 0
    a = affine(body, about(base.cx, base.floor, scale(1, f)))
    head = base.a[:cut]
    solid = head[..., 3] > 128
    a[dy : cut + dy][solid] = head[solid]
    out = base.copy(a, [[h[0], base.floor - (base.floor - h[1]) * f if h[1] >= cut else h[1] + dy] for h in base.hands])
    out.hair_bottom = base.hair_bottom + dy
    return out


def row_bases(sheet):
    """Les dessins d'une rangée, posés sur un sol commun (le point le plus bas de la rangée)."""
    cells = sheet["cells"][0]
    floor = max(np.where(c[..., 3] > 128)[0].max() + 1 for c in cells)
    return [Base(c, sheet["k"], floor) for c in cells]


def feet_mid(b):
    """Milieu des appuis : le centre de ce qui touche le sol."""
    xs = np.where((b.a[int(b.floor - 2.5 * b.lp) : int(b.floor), :, 3] > 128).any(0))[0]
    return (xs.min() + xs.max()) / 2


def head_height(b):
    """Hauteur du sommet de la chevelure au-dessus du sol, en pixels du jeu."""
    return (b.floor - np.where(is_hair(b.a))[0].min()) * b.k


def fit_pose(stand, drawn, lead_max=4.0):
    """Cale un dessin de pose (élan, fente, recul) sur le dessin debout de la même vue. L'ancre
    d'un dessin est sa chevelure ; ici la tête part réellement vers l'avant ou l'arrière, de ce
    que le dessin montre par rapport aux pieds (au plus `lead_max` pixels du jeu : les appuis
    absorbent le reste). `bust` note de combien le buste s'est déplacé : le jeu y accroche les
    épaules des bras qu'il dessine, et les mains au repos suivent."""
    b, lp = drawn.copy(), drawn.lp
    lead = (b.cx - feet_mid(b)) * b.k - (stand.cx - feet_mid(stand)) * stand.k
    lead = max(-lead_max, min(lead_max, lead))
    drop = head_height(stand) - head_height(b)
    b.cx -= lead * lp
    b.bust = (lead, drop)
    b.hands = [[b.cx + ((h[0] - stand.cx) * stand.k + lead) * lp, b.floor + ((h[1] - stand.floor) * stand.k + drop) * lp] for h in stand.hands]
    return b


def eased(b, f):
    """La même pose, à mi-retour : la tête n'est plus qu'à la fraction `f` de son avancée."""
    lead, drop = b.bust
    out = b.copy()
    out.cx += lead * (1 - f) * b.lp
    out.bust = (lead * f, drop)
    return out


def rehead(body, stand, drop=0.4):
    """Tête du dessin debout posée, menton sur menton, sur le corps d'une pose : dans une vue,
    toutes les images gardent ainsi la même chevelure et le même visage."""
    f = stand.k / body.k  # les deux dessins n'ont pas la même échelle
    cut_b, cut_s = int(chin_line(body) + drop * body.lp), int(chin_line(stand) + drop * stand.lp)
    head = stand.a[:cut_s]
    head = np.array(Image.fromarray(head, "RGBA").resize((round(head.shape[1] * f), round(cut_s * f)), Image.NEAREST))
    a = body.a.copy()
    a[:cut_b] = 0
    dx, dy = int(round(body.cx - stand.cx * f)), cut_b - head.shape[0]
    hy, hx = np.where(head[..., 3] > 128)
    ty, tx = hy + dy, hx + dx
    ok = (ty >= 0) & (ty < a.shape[0]) & (tx >= 0) & (tx < a.shape[1])
    a[ty[ok], tx[ok]] = head[hy[ok], hx[ok]]
    return Base(a, body.k, body.floor)


def lunge_frames(path, stands):
    """Fentes dessinées (face, trois quarts face, trois quarts dos, dos), bras écartés et poings
    vides : la planche montre pour chaque vue un élan puis une fente. On en garde les fentes : le
    corps, sans ses bras, reçoit la tête du dessin debout `stands[vue]` (lui-même sans bras) ; de
    face et de dos la tête ne part pas de côté. L'échelle de chaque vue se règle sur la chevelure
    de son élan, dessiné droit."""
    cells = figures(path, 8)["cells"][0]
    floor = max(np.where(c[..., 3] > 128)[0].max() + 1 for c in cells)
    width = lambda a: float(np.ptp(np.where(is_hair(a).sum(0) > 3)[0]) + 1)
    out = {}
    for i, (view, lead) in enumerate((("front", 0.0), ("front34", 3.0), ("back34", 3.0), ("back", 0.0))):
        stand = stands[view]
        k = width(stand.a) * stand.k / width(cells[2 * i])
        body = strip_spread_arms(Base(cells[2 * i + 1], k, floor))
        out[view] = fit_pose(stand, rehead(body, stand), lead)
    return out


def run_frames(path):
    """Course en huit dessins : contact, appui, passage, poussée, pour une jambe puis pour l'autre.
    Dans les poussées, le dessin décolle de plusieurs pixels : on ne lui en laisse qu'un, sinon la
    tête monte et descend trop pour un si petit personnage."""
    out = row_bases(figures(path, 8))
    for b in out:
        rows = np.where((b.a[..., 3] > 128).sum(1) > 0.5 * b.lp)[0]
        b.floor = min(b.floor, rows.max() + 1 + b.lp)
    return out


def dash_frames(path, runs):
    """Ruée dessinée dans les cinq vues (face, trois quarts face, profil, trois quarts dos, dos) :
    le corps bas, penché, les bras rejetés en arrière, l'écharpe tendue. Comme pour une fente, la
    tête n'avance que de quelques pixels par rapport à la course (`runs[vue]`) : les appuis
    absorbent le reste. L'épée s'accroche au poing resté en arrière — le plus à droite quand
    Cayenne nous tourne le dos. Deux images par vue : l'écharpe y claque."""
    out = {}
    for view, b in zip(("front", "front34", "side", "back34", "back"), row_bases(figures(path, 5))):
        fists = any_fists(b)
        if fists:
            c = max(fists, key=lambda c: c[1]) if view.startswith("back") else min(fists, key=lambda c: c[1])
            b.hands = [[c[1], c[2]], [c[1], c[2]]]
        run = runs[view]
        lead = (b.cx - feet_mid(b)) * b.k - (run.cx - feet_mid(run)) * run.k
        lead = 0.0 if view in ("front", "back") else max(-4.0, min(4.0, lead))
        out[view] = [flutter(b, 0.8), flutter(b, 2.4)]
        for f in out[view]:
            f.cx -= lead * b.lp
    return out


def recoil_frames(path, stands):
    """Recul dessiné (face, trois quarts face, trois quarts dos, dos), bras écartés et poings
    vides. Le corps perd ses bras, que le jeu dessine ; il garde sa propre tête, renversée, les
    yeux fermés."""
    views = (("front", 0.0), ("front34", 3.0), ("back34", 3.0), ("back", 0.0))
    return {view: fit_pose(stands[view], strip_spread_arms(b), lead) for (view, lead), b in zip(views, row_bases(figures(path, 4)))}


def smash_frames(path, stands):
    """Coup lourd dessiné dans les cinq vues (face, trois quarts face, profil, trois quarts dos,
    dos) : Cayenne retombe ramassé sur ses appuis, jambes écartées, l'écharpe soulevée. Le corps
    perd ses bras (de profil, le poing rentre dans le manteau) et garde sa propre tête, baissée."""
    views = (("front", 0.0), ("front34", 3.0), ("side", 3.0), ("back34", 3.0), ("back", 0.0))
    out = {}
    for (view, lead), b in zip(views, row_bases(figures(path, 5))):
        body = hide_fists(b, every=True) if view == "side" else strip_spread_arms(b)
        out[view] = fit_pose(stands[view], body, lead)
    return out


def side_frames(path, rest, squash=0.9):
    """Profil debout, dessiné : au repos (pistolets aux étuis), au repos l'épée au fourreau (pour
    les pistolets en main), l'élan, la fente et le recul. Les bras y pendent le long du corps et
    se fondent dans le manteau : le jeu dessine les siens par-dessus. Le corps est dessiné un peu
    plus grand que dans les autres vues : on le ramasse sous le menton, la tête garde sa taille.
    `rest` : mains au repos, en pixels du jeu depuis l'ancre."""
    figs = [hide_fists(compact(b, squash), every=True) for b in row_bases(figures(path, 6))]
    for b in figs[:2]:
        b.hands = [[b.cx + x * b.lp, b.floor + y * b.lp] for x, y in rest]
    stand, guns = figs[0], figs[1]
    wind, lunge, recoil = (fit_pose(stand, b) for b in figs[2:5])
    return stand, guns, wind, lunge, recoil


def ko_frames(path, stand):
    """Chute dessinée, de trois quarts face : touché, genoux qui cèdent, à genoux, bascule, impact,
    au sol. La tête y est renversée, baissée puis couchée : l'échelle se règle sur la surface de la
    chevelure (celle du dessin debout `stand`), qui ne dépend pas de son inclinaison. L'ancre suit
    les pieds tant qu'il tient debout ; une fois à terre, les bottes restent en arrière de l'ancre
    et la tête part vers l'avant."""
    sheet = figures(path, 6)
    hair = float(np.median([is_hair(c).sum() for c in sheet["cells"][0]]))
    sheet["k"] = stand.k * math.sqrt(is_hair(stand.a).sum() / hair)
    out = row_bases(sheet)
    for i, b in enumerate(out):
        rows = np.where((b.a[..., 3] > 128).any(1))[0]
        low = b.a[int(rows.max() - (2.5 * b.lp if i < 3 else 0.4 * (rows.max() - rows.min()))) : rows.max() + 1, :, 3] > 128
        xs = np.where(low.any(0))[0]
        b.cx = (xs.min() + xs.max()) / 2 if i < 3 else xs.min() + 10 * b.lp
    return out


def cheer_frames(path, room=41.0):
    """Bond de joie dessiné, de face, l'épée en main : élan, départ, sommet, descente, réception.
    Le saut est tassé juste ce qu'il faut pour que l'épée levée tienne dans la case (`room` pixels
    du jeu au-dessus du sol)."""
    out = row_bases(figures(path, 5))
    spans = []
    for b in out:
        rows = np.where((b.a[..., 3] > 128).any(1))[0]
        spans.append((b.floor - rows.min(), b.floor - rows.max() - 1))  # hauteur atteinte, décollage
    over = max((top * b.k - room) / (lift * b.k) for (top, lift), b in zip(spans, out) if lift * out[0].k > 0.5)
    squeeze = min(1.0, max(0.0, over))
    for (top, lift), b in zip(spans, out):
        b.floor -= lift * squeeze
    return out


def eye_mask(a):
    r, g, b = rgb(a)
    return (a[..., 3] > 128) & ((np.minimum(np.minimum(r, g), b) > 205) | ((r > 150) & (g < 75) & (b < 80)))


def blink(base):
    """Yeux fermés : le blanc et le rouge laissent place à la peau, soulignée d'un trait sombre."""
    a, lp = base.a.copy(), base.lp
    skin = is_skin(a)
    if not skin.any():
        return base
    tone = np.median(a[skin][:, :3], axis=0).astype(np.uint8)
    eyes = eye_mask(a)
    eyes[int(base.floor - 12 * lp) :] = False
    for c in blobs(eyes, int(0.5 * lp * lp)):
        m = c[7]
        a[m, :3] = tone
        lid = m.copy()
        lid[: int(c[6] - 0.9 * lp) + 1] = False
        a[lid, :3] = OUTLINE
    return base.copy(a)


def flutter(base, phase, amp=0.85):
    """Fait onduler les pans d'écharpe qui dépassent de la chevelure : plus on s'éloigne du corps,
    plus le tissu bouge. Sert à l'attente, pour que Cayenne ne soit jamais tout à fait immobile."""
    a, lp = base.a, base.lp
    H, W = a.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    hb = base.hair_bottom
    reach = 9.3 * lp  # demi-largeur de la chevelure : en deçà, rien ne bouge
    side = np.abs(xs - base.cx) > reach
    rows = (ys > hb - 9 * lp) & (ys < hb + 6 * lp)
    red = side & rows & is_red(a)
    if not red.any():
        return base
    zone = side & rows & (is_red(a) | is_dark(a)) & ~is_hair(a)
    grow = red.copy()
    for _ in range(int(1.0 * lp)):
        g = grow.copy()
        g[1:] |= grow[:-1]
        g[:-1] |= grow[1:]
        g[:, 1:] |= grow[:, :-1]
        g[:, :-1] |= grow[:, 1:]
        grow = g & zone
    out = a.copy()
    out[grow] = 0
    for x in np.where(grow.any(0))[0]:
        d = abs(x - base.cx) - reach
        dy = int(round(amp * lp * min(1.0, d / (3 * lp)) * math.sin(phase + d / (2.0 * lp))))
        src = np.where(grow[:, x])[0]
        dst = src + dy
        ok = (dst >= 0) & (dst < H)
        out[dst[ok], x] = a[src[ok], x]
    return base.copy(out)


# ── Armes, redessinées en haute définition d'après les planches ─────────────

WLP = 12  # pixels d'écran par pixel du jeu, pour le dessin des armes
OUTLINE = (40, 32, 40)
STEEL_HI, STEEL, STEEL_LO = (228, 226, 234), (182, 178, 190), (120, 114, 128)
GOLD_HI, GOLD, GOLD_LO = (240, 208, 120), (211, 170, 84), (158, 116, 62)
GRIP, SCABBARD, SCABBARD_HI = (118, 62, 72), (88, 62, 74), (112, 84, 96)
GUN_HI, GUN, GUN_LO, GUN_RING = (142, 134, 194), (90, 82, 126), (58, 50, 80), (178, 170, 226)
EXTRA_COLORS = [OUTLINE, STEEL_HI, STEEL, STEEL_LO, GOLD_HI, GOLD, GOLD_LO, GRIP, SCABBARD, SCABBARD_HI, GUN_HI, GUN, GUN_LO, GUN_RING]
# Vu d'en haut, un pistolet pointé vers la caméra ou vers le fond paraît plus court.
GUN_DEPTH = 0.75
GUN_LEN, GUN_AXIS = 6.5, -3.0  # bouche du canon et axe du canon, par rapport au centre de la main
# Armes de l'arsenal (naginata, kanabō, tromblons, kunaï) : leurs teintes ne servent qu'à elles,
# pour ne rien changer aux dessins du corps.
WOOD_HI, WOOD, WOOD_LO = (156, 104, 70), (116, 74, 52), (82, 52, 42)
IRON_HI, IRON, IRON_LO = (118, 112, 132), (78, 72, 92), (52, 46, 64)
ARSENAL_COLORS = [WOOD_HI, WOOD, WOOD_LO, IRON_HI, IRON, IRON_LO]
# Bouche (ou pointe) et axe de chaque arme de tir, par rapport au centre de la main.
RANGED = {"gun": (GUN_LEN, GUN_AXIS), "tromblon": (9.5, -3.0), "kunai": (7.0, 0.0)}


def canvas():
    return np.zeros((WCELL * WLP, WCELL * WLP, 4), np.uint8)


# La main qui tient l'arme occupe le pixel juste après le centre de la case : les armes sont
# dessinées (et tournées) autour du milieu de ce pixel, pour rester d'aplomb sur le poing.
PIVOT = WCELL * WLP / 2 + WLP / 2


def poly(a, pts, color):
    im = Image.fromarray(a, "RGBA")
    ImageDraw.Draw(im).polygon([(PIVOT + x * WLP, PIVOT + y * WLP) for x, y in pts], fill=(*color, 255))
    a[:] = np.array(im)


def box(a, x0, y0, x1, y1, color):
    poly(a, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], color)


def disc(a, x, y, r, color):
    poly(a, [(x + r * math.cos(t * math.pi / 8), y + r * math.sin(t * math.pi / 8)) for t in range(16)], color)


def draw_sword():
    """Épée des planches, pointée vers la droite : pommeau qui dépasse du poing, garde dorée en
    anneau, lame courte et large — claire sur le dessus, sombre en dessous."""
    a = canvas()
    box(a, -3.5, -0.5, -2.5, 0.5, GOLD_LO)
    box(a, -2.5, -0.5, 1.5, 0.5, GRIP)
    box(a, 1.5, -2.5, 2.5, 2.5, GOLD)
    box(a, 1.5, -2.5, 2.5, -1.5, GOLD_HI)
    box(a, 1.5, 1.5, 2.5, 2.5, GOLD_LO)
    poly(a, [(2.5, -1.5), (10.5, -1.5), (12.5, 0.5), (11.5, 1.5), (2.5, 1.5)], STEEL)
    poly(a, [(2.5, 0.5), (12.5, 0.5), (11.5, 1.5), (2.5, 1.5)], STEEL_LO)
    box(a, 2.5, -1.5, 6.5, -0.5, STEEL_HI)
    return a


def draw_gun():
    """Pistolet des planches, pointé vers la droite, le poing sous la culasse : canon indigo évasé
    à la bouche, liseré doré sur le dessus, petite hausse à l'arrière."""
    a = canvas()
    y = GUN_AXIS
    box(a, -3.5, y - 1.5, 4.5, y + 1.5, GUN)
    box(a, -3.5, y - 1.5, 4.5, y - 0.5, GUN_HI)
    box(a, -3.5, y + 0.5, 4.5, y + 1.5, GUN_LO)
    box(a, -3.5, y - 2.5, -2.5, y - 1.5, GUN_HI)
    box(a, -0.5, y - 1.5, 2.5, y - 0.5, GOLD)
    box(a, -0.5, y - 1.5, 0.5, y - 0.5, GOLD_HI)
    box(a, 4.5, y - 1.5, GUN_LEN, y + 1.5, GUN_RING)
    box(a, 4.5, y + 0.5, GUN_LEN, y + 1.5, GUN_HI)
    box(a, 5.5, y - 0.5, GUN_LEN, y + 0.5, OUTLINE)
    return a


def draw_naginata():
    """Naginata, tenue au tiers arrière de la hampe : talon doré, longue hampe de bois, bague
    dorée, puis la lame courbe qui se relève vers la pointe."""
    a = canvas()
    box(a, -10.5, -1.1, -9.5, 1.1, GOLD_LO)
    box(a, -9.5, -0.8, 9.5, 0.8, WOOD)
    box(a, -9.5, -0.8, 9.5, -0.1, WOOD_HI)
    box(a, 9.5, -1.5, 10.5, 1.5, GOLD)
    box(a, 9.5, -1.5, 10.5, -0.5, GOLD_HI)
    poly(a, [(10.5, -1.4), (15.5, -1.9), (18.5, -3.0), (19.5, -3.6), (18.5, -1.2), (16.0, 0.4), (10.5, 0.9)], STEEL)
    poly(a, [(10.5, 0.1), (16.0, -0.2), (18.5, -1.2), (16.0, 0.4), (10.5, 0.9)], STEEL_LO)
    poly(a, [(10.5, -1.4), (15.5, -1.9), (18.5, -3.0), (15.5, -1.0), (10.5, -0.6)], STEEL_HI)
    return a


def draw_kanabo():
    """Kanabō : poignée gainée, bague dorée, massue de fer qui s'évase, cloutée d'acier."""
    a = canvas()
    box(a, -4.5, -1.1, -3.5, 1.1, GOLD_LO)
    box(a, -3.5, -0.8, 1.5, 0.8, GRIP)
    box(a, 1.5, -1.5, 2.5, 1.5, GOLD)
    box(a, 1.5, -1.5, 2.5, -0.5, GOLD_HI)
    poly(a, [(2.5, -1.5), (12.5, -2.8), (14.0, -2.2), (14.0, 2.2), (12.5, 2.8), (2.5, 1.5)], IRON)
    poly(a, [(2.5, -1.5), (12.5, -2.8), (14.0, -2.2), (14.0, -1.2), (2.5, -0.5)], IRON_HI)
    poly(a, [(2.5, 0.8), (14.0, 1.4), (14.0, 2.2), (12.5, 2.8), (2.5, 1.5)], IRON_LO)
    for x, y in ((5.5, -1.5), (8.5, 0.5), (11.5, -2.0), (11.5, 1.5)):
        box(a, x, y, x + 1, y + 1, STEEL_HI)
    box(a, 12.5, -2.8, 13.5, 2.8, GOLD_LO)
    return a


def draw_tromblon():
    """Tromblon, pointé vers la droite, le poing sous la culasse : crosse de bois, canon de laiton
    qui s'évase en pavillon."""
    a = canvas()
    y = GUN_AXIS
    poly(a, [(-5.5, y - 1.0), (-1.5, y - 1.0), (-1.5, y + 1.5), (-4.5, y + 2.5), (-5.5, y + 2.0)], WOOD)
    box(a, -5.5, y - 1.0, -1.5, y - 0.0, WOOD_HI)
    box(a, -1.5, y - 1.0, 6.5, y + 1.0, GOLD)
    box(a, -1.5, y - 1.0, 6.5, y - 0.0, GOLD_HI)
    box(a, -1.5, y + 0.5, 6.5, y + 1.0, GOLD_LO)
    poly(a, [(6.5, y - 1.0), (9.5, y - 2.5), (9.5, y + 2.5), (6.5, y + 1.0)], GOLD)
    poly(a, [(6.5, y - 1.0), (9.5, y - 2.5), (9.5, y - 1.5), (6.5, y - 0.0)], GOLD_HI)
    box(a, 9.0, y - 1.5, 9.5, y + 1.5, OUTLINE)
    return a


def draw_kunai():
    """Kunaï tenu au poing, pointe en avant : anneau, poignée gainée, lame en losange."""
    a = canvas()
    disc(a, -3.8, 0.0, 1.3, STEEL_LO)
    box(a, -3.0, -0.8, 0.5, 0.8, GRIP)
    poly(a, [(0.5, -1.5), (4.5, -1.0), (7.0, 0.0), (4.5, 1.0), (0.5, 1.5)], STEEL)
    poly(a, [(0.5, -1.5), (4.5, -1.0), (7.0, 0.0), (0.5, 0.0)], STEEL_HI)
    return a


def draw_sheath():
    """Épée au fourreau, du pommeau (à gauche) à la bouterolle : telle qu'elle barre le dos de Cayenne
    quand il a ses pistolets en main."""
    a = canvas()
    box(a, -6.5, -0.5, -3.5, 0.5, GRIP)
    box(a, -8.5, -1.0, -6.5, 1.0, GOLD)
    box(a, -8.5, -1.0, -7.5, 0.0, GOLD_HI)
    box(a, -3.5, -2.5, -2.5, 2.5, GOLD)
    box(a, -2.5, -1.5, 6.5, 1.5, SCABBARD)
    box(a, -2.5, -1.5, 6.5, -0.5, SCABBARD_HI)
    box(a, 1.5, -1.5, 2.5, 1.5, GOLD_LO)
    poly(a, [(5.5, -1.5), (6.5, -1.5), (7.5, -0.5), (7.5, 0.5), (6.5, 1.5), (5.5, 1.5)], GOLD)
    return a


# ── Re-pixellisation ─────────────────────────────────────────────────────────


class Pixelizer:
    def __init__(self, pal, weights):
        self.pal = pal
        self.w = weights
        self.dark = self.pal[int(np.argmin(pal.sum(1)))]
        # Teintes de la chevelure. Sur certaines planches la mèche claire est plus pâle : sans
        # garde-fou elle prendrait le gris de l'acier.
        self.greens = np.where((pal[:, 1] >= pal[:, 0] + 4) & (pal[:, 1] >= pal[:, 2]))[0]

    def render(self, a, k, ox, oy, size, ax, ay, full=False):
        """Image `size`×`size` dont le coin du pixel (ax, ay) correspond au point (ox, oy) du dessin.
        `full` : contour sombre tout autour (armes), et pas seulement près des teintes claires."""
        idx = ((a[..., :3].astype(np.float32)[:, :, None, :] - self.pal[None, None]) ** 2).sum(-1).argmin(-1)
        stray = is_hair(a) & ~np.isin(idx, self.greens)
        if stray.any() and not full:
            near = ((a[stray][:, None, :3].astype(np.float32) - self.pal[self.greens][None]) ** 2).sum(-1).argmin(-1)
            idx[stray] = self.greens[near]
        op = a[..., 3] > 128
        H, W = op.shape
        step = 1 / k
        out = np.zeros((size, size, 4), np.uint8)
        n = len(self.pal)
        for v in range(size):
            y0, y1 = max(0, int(round(oy + (v - ay) * step))), min(H, int(round(oy + (v + 1 - ay) * step)))
            if y1 <= y0:
                continue
            for u in range(size):
                x0, x1 = max(0, int(round(ox + (u - ax) * step))), min(W, int(round(ox + (u + 1 - ax) * step)))
                if x1 <= x0:
                    continue
                o = op[y0:y1, x0:x1]
                if o.sum() < 0.5 * step * step:
                    continue
                cnt = np.bincount(idx[y0:y1, x0:x1][o], minlength=n) * self.w
                out[v, u, :3] = self.pal[int(cnt.argmax())]
                out[v, u, 3] = 255
        return self.clean(out, full)

    def clean(self, out, full=False):
        """Retire les miettes isolées, puis ferme le contour sombre là où il manque."""
        for comp in blobs(out[..., 3] > 0)[1:]:
            if comp[0] < 6:
                out[comp[7]] = 0
        op = out[..., 3] > 0
        bright = op & ((out[..., :3].astype(int).max(-1) > 84) | full)
        need = np.zeros(op.shape, bool)
        need[1:] |= bright[:-1]
        need[:-1] |= bright[1:]
        need[:, 1:] |= bright[:, :-1]
        need[:, :-1] |= bright[:, 1:]
        need &= ~op
        out[need, :3] = self.dark
        out[need, 3] = 255
        return out


# ── Fabrication ──────────────────────────────────────────────────────────────


def main():
    args = sys.argv[1:]
    debug = None
    if "--debug" in args:
        i = args.index("--debug")
        debug = Path(args[i + 1])
        del args[i : i + 2]
    if len(args) > 1:
        sys.exit(__doc__)
    art = Path(args[0]) if args else ART
    sheets = load([art / "course-profil.png", art / "course-face-dos-trois-quarts.png", art / "poses.png"])
    pal, weights = build_palette(sheets)
    pal = np.concatenate([pal, np.array(EXTRA_COLORS, np.float32)])
    weights = np.concatenate([weights, np.ones(len(EXTRA_COLORS))])
    px = Pixelizer(pal, weights)

    def bases(sheet, row, n):
        s = sheets[sheet]
        cells = s["cells"][row][:n]
        floor = max(np.where(c[..., 3] > 128)[0].max() + 1 for c in cells)  # sol commun à l'animation
        return [Base(c, s["k"], floor) for c in cells]

    frames = {}  # nom → liste de Base
    all_views = ("front", "front34", "side", "back34", "back")

    # Course : huit dessins par vue (les poings y sont dessinés ; l'arme s'y accroche).
    frames["side/run"] = bases("side", 0, 4) + bases("side", 1, 4)
    for view, name in (("front", "course-face"), ("back", "course-dos"), ("front34", "course-trois-quarts-face"), ("back34", "course-trois-quarts-dos")):
        frames[f"{view}/run"] = run_frames(art / f"{name}.png")
    # Course, pistolets en main : mêmes dessins sans les poings, que le jeu tend vers la cible.
    for view in all_views:
        frames[f"{view}/grun"] = [hide_fists(b, every=True) for b in frames[f"{view}/run"]]

    def poses(view, lateral, stand, act, guns):
        """Toutes les poses debout d'une vue. `stand` : le dessin au repos ; `act`, `guns` : le corps
        sans bras, épée ou pistolets en main."""
        lp = stand.lp
        # Respiration : le haut du corps descend d'un demi-pixel, puis d'un pixel.
        # L'écharpe ondule au même rythme ; quand on voit son visage, il cligne des yeux.
        breath = lambda b0: [flutter(b0.settle(d), i * math.pi / 2) for i, d in enumerate((0, 0.5, 1.0, 0.5))]
        frames[f"{view}/idle"] = breath(stand)
        frames[f"{view}/gun"] = breath(guns)
        if view != "back":
            frames[f"{view}/blink"] = [blink(f) for f in frames[f"{view}/idle"]]
        if lateral:
            # De côté, le corps se penche : élan vers l'arrière, fente vers l'avant, retour.
            # (L'écharpe suit avec un temps de retard : elle ondule d'une pose à l'autre.)
            frames[f"{view}/wind"] = [flutter(act, 0.4).settle(0.8).lean(-1.8)]
            frames[f"{view}/strike"] = [flutter(act, 2.0).settle(0.6).lean(2.6).warp(move(1.0 * lp, 0))]
            frames[f"{view}/follow"] = [flutter(act, 3.4).settle(1.0).lean(1.7).warp(move(0.6 * lp, 0))]
            frames[f"{view}/recover"] = [flutter(act, 4.6).lean(0.7)]
            frames[f"{view}/hurt"] = [flutter(act, 1.2).settle(0.7).lean(-2.4), flutter(act, 2.6).lean(-1.1)]
            frames[f"{view}/kick"] = [flutter(guns, 1.6).lean(-1.0)]
        elif view == "front":
            # De face, il se grandit pour armer, puis se ramasse vers nous en frappant.
            frames[f"{view}/wind"] = [act.warp(scale(0.97, 1.05))]
            frames[f"{view}/strike"] = [act.settle(2.0).warp(scale(1.07, 0.96))]
            frames[f"{view}/follow"] = [act.settle(1.2).warp(scale(1.03, 0.98))]
            frames[f"{view}/recover"] = [act.settle(0.5)]
            frames[f"{view}/hurt"] = [act.settle(1.2).warp(scale(1.05, 0.96)), act.warp(scale(0.98, 1.03))]
            frames[f"{view}/kick"] = [guns.warp(scale(0.98, 1.03))]
        else:
            # De dos, l'inverse : il se ramasse, puis s'étire vers le fond.
            frames[f"{view}/wind"] = [act.settle(1.5).warp(scale(1.04, 0.97))]
            frames[f"{view}/strike"] = [act.warp(scale(0.96, 1.07))]
            frames[f"{view}/follow"] = [act.warp(scale(0.98, 1.03))]
            frames[f"{view}/recover"] = [act.settle(0.4)]
            frames[f"{view}/hurt"] = [act.settle(1.4).warp(scale(1.05, 0.95)), act.settle(0.5)]
            frames[f"{view}/kick"] = [guns.settle(0.9)]

    # Poses debout. Rangée du haut : l'épée en main (pistolets aux étuis) ; rangée du bas : les
    # pistolets en main (l'épée au fourreau, en travers du dos). Les armes tenues sont retirées.
    views = ["front", "back", "front34"]
    acts = {}  # corps debout sans bras de chaque vue : les fentes en reprennent la tête
    sword_side = {"front": -1, "back": 1, "front34": 1}
    pose = sheets["pose"]
    for i, view in enumerate(views):
        b = cut_weapon(Base(pose["cells"][0][i], pose["k"]), sword_side[view], 4.5, 5.5)
        g = Base(pose["cells"][1][i], pose["k"])
        g = cut_weapon(cut_weapon(g, -1, 5.0, 2.6, 3.4), 1, 5.0, 2.6, 3.4)
        torso = torso_bounds(g)
        if view == "back":
            b, g = fix_back_scarf(b, torso), fix_back_scarf(g, torso)
        b.hands, g.hands = b.find_hands(), g.find_hands()
        stand = hide_fists(b)  # au repos : le dessin d'origine, bras compris
        act = strip_arms(b, torso)  # en action : le jeu dessine les bras
        guns = strip_arms(g, torso)
        poses(view, view == "front34", stand, act, guns)
        acts[view] = act
    # Trois quarts dos : comme sur la planche des poses, l'épée puis les pistolets en main (les
    # quatre images de course qui suivent sur la planche ont laissé place à la course en huit).
    row = figures(art / "trois-quarts-dos.png", 6)
    b, g = (Base(c, row["k"]) for c in row["cells"][0][:2])
    b = cut_weapon(b, 1, 5.5, 3.0)
    g = cut_weapon(cut_weapon(g, -1, 5.0, 2.6, 3.4), 1, 5.0, 2.6, 3.4)
    torso = torso_bounds(g)
    b.hands, g.hands = b.find_hands(), g.find_hands()
    acts["back34"] = strip_arms(b, torso)
    poses("back34", True, hide_fists(b), acts["back34"], strip_arms(g, torso))

    # Profil debout : dessiné, bras le long du corps (le jeu dessine les siens, même au repos).
    # Son élan, sa fente et son recul sont de vrais dessins, là où les autres vues se penchent.
    side, side_guns, wind, lunge, recoil = side_frames(art / "profil-debout.png", [[-1.0, -8.5], [8.0, -10.5]])
    poses("side", True, side, side, side_guns)
    frames["side/wind"] = [flutter(wind, 0.4)]
    frames["side/hurt"] = [flutter(recoil, 1.2), frames["side/hurt"][1]]
    acts["side"] = side

    # Fentes : dans chaque vue, le coup porté et son prolongement sont un corps dessiné.
    lunges = {"side": lunge, **lunge_frames(art / "attaques.png", acts)}
    for view, b in lunges.items():
        frames[f"{view}/strike"] = [flutter(b, 2.0)]
        frames[f"{view}/follow"] = [flutter(eased(b, 0.6), 3.4)]

    # Coup lourd, troisième temps du combo : il retombe ramassé, dans chaque vue.
    for view, b in smash_frames(art / "coup-lourd.png", acts).items():
        frames[f"{view}/smash"] = [flutter(b, 2.6)]

    # Recul : dessiné lui aussi (celui du profil vient de sa propre planche), puis il se redresse.
    for view, b in recoil_frames(art / "recul.png", acts).items():
        frames[f"{view}/hurt"] = [flutter(b, 1.2), frames[f"{view}/hurt"][1]]

    # Chute et bond de joie : une seule suite dessinée chacune, que toutes les vues jouent
    # (Cayenne se tourne vers nous pour tomber comme pour fêter une vague).
    frames["fall"] = ko_frames(art / "chute.png", Base(pose["cells"][0][2], pose["k"]))
    frames["cheer"] = cheer_frames(art / "victoire.png")

    # Ruée : une pose dessinée par vue. L'estocade en ruée et la ruée pistolets en main gardent
    # la plus grande foulée de la course, étirée vers l'avant : le poing de devant y porte la
    # lame, et le jeu y dessine ses bras.
    for view, pair in dash_frames(art / "ruee.png", {v: frames[f"{v}/run"][0] for v in all_views}).items():
        frames[f"{view}/dash"] = pair
    for view in all_views:
        pick = (3, 7) if view == "side" else (0, 4)
        if view in ("side", "front34", "back34"):
            rush = lambda b0: b0.lean(1.8, hip=6.0, neck=12.0).warp(scale(1.07, 0.96))
        else:
            rush = lambda b0: b0.warp(scale(0.97, 1.05))
        frames[f"{view}/rush"] = [rush(frames[f"{view}/run"][i]) for i in pick]
        frames[f"{view}/gdash"] = [rush(frames[f"{view}/grun"][i]) for i in pick]

    # ── Re-pixellisation et planche ──
    weapons = {"sword": draw_sword(), "gun": draw_gun(), "sheath": draw_sheath()}
    arsenal = {"naginata": draw_naginata(), "kanabo": draw_kanabo(), "tromblon": draw_tromblon(), "kunai": draw_kunai()}
    weapons.update(arsenal)
    # Les armes de l'arsenal ont leurs propres teintes en plus de la palette commune.
    wpx = Pixelizer(np.concatenate([pal, np.array(ARSENAL_COLORS, np.float32)]), np.concatenate([weights, np.ones(len(ARSENAL_COLORS))]))
    total = sum(len(v) for v in frames.values())
    body_rows = (total + COLS - 1) // COLS
    per_row = (COLS * CELL) // WCELL
    wrows = (ANGLES + per_row - 1) // per_row
    sheet = Image.new("RGBA", (COLS * CELL, body_rows * CELL + len(weapons) * wrows * WCELL), (0, 0, 0, 0))
    index = {}
    k = 0
    for name, list_ in frames.items():
        index[name] = []
        for b in list_:
            img = px.render(b.a, b.k, b.cx, b.floor, CELL, AX, AY)
            x0, y0 = (k % COLS) * CELL, (k // COLS) * CELL
            sheet.alpha_composite(Image.fromarray(img, "RGBA"), (x0, y0))
            hands = [[round((h[0] - b.cx) * b.k, 2), round((h[1] - b.floor) * b.k, 2)] for h in b.hands]
            top = np.where((img[..., 3] > 0).any(1))[0]
            index[name].append({"x": x0, "y": y0, "hands": hands, "top": int(top.min()) - AY if len(top) else 0})
            if getattr(b, "bust", None):
                index[name][-1]["bust"] = [round(v, 2) for v in b.bust]
            k += 1

    # Armes : tournées sur 32 angles ; pointées vers la gauche, elles sont retournées
    # pour garder leur dessus en haut.
    windex = {}
    o = WCELL * WLP / 2
    for wi, (wname, art) in enumerate(weapons.items()):
        windex[wname] = []
        for i in range(ANGLES):
            target = i * 360 / ANGLES
            rad = math.radians(target)
            # Pointée vers la gauche, l'arme est retournée pour garder son dessus en haut (un
            # pistolet ne l'est que franchement à gauche : sa crosse ne saute pas à la verticale).
            shooter = wname in RANGED
            flip = math.cos(rad) < -0.25 if shooter else 90 < target < 270
            depth = math.hypot(math.cos(rad), GUN_DEPTH * math.sin(rad)) if shooter else 1.0
            m = rot(target) @ (scale(1, -1) if flip else np.eye(3)) @ scale(depth, 1)
            img = (wpx if wname in arsenal else px).render(affine(art, about(PIVOT, PIVOT, m)), 1 / WLP, o, o, WCELL, WCELL // 2, WCELL // 2, full=True)
            x0, y0 = (i % per_row) * WCELL, body_rows * CELL + (wi * wrows + i // per_row) * WCELL
            sheet.alpha_composite(Image.fromarray(img, "RGBA"), (x0, y0))
            windex[wname].append({"x": x0, "y": y0})

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / "cayenne.png")
    hexa = lambda c: "#%02x%02x%02x" % tuple(int(round(v)) for v in c)
    meta = {
        "cell": CELL, "ax": AX, "ay": AY, "wcell": WCELL, "angles": ANGLES, "frames": index, "weapons": windex,
        "gun": {"len": GUN_LEN, "axis": GUN_AXIS, "depth": GUN_DEPTH},
        "ranged": {k: {"len": v[0], "axis": v[1]} for k, v in RANGED.items()},
        "colors": {"sleeve": hexa(SLEEVE), "outline": hexa(px.dark), "skin": hexa(pal[np.abs(pal - np.array([229, 184, 157])).sum(1).argmin()]), "skinShade": hexa((204, 156, 132)), "sleeveLight": hexa((82, 66, 92))},
    }
    (OUT / "cayenne.json").write_text(json.dumps(meta))
    print(f"{total} images du corps, {len(weapons) * ANGLES} d'armes → {OUT / 'cayenne.png'} ({sheet.width}×{sheet.height}), {len(pal)} couleurs")

    if debug:
        debug.mkdir(parents=True, exist_ok=True)
        S = 5
        bg = Image.new("RGBA", sheet.size, (43, 31, 71, 255))
        bg.alpha_composite(sheet)
        big = bg.resize((sheet.width * S, sheet.height * S), Image.NEAREST)
        d = ImageDraw.Draw(big)
        for name, list_ in index.items():
            for j, f in enumerate(list_):
                ax, ay = (f["x"] + AX) * S, (f["y"] + AY) * S
                d.line([(ax - 10, ay), (ax + 10, ay)], fill=(255, 255, 0, 255))
                for hx, hy in f["hands"]:
                    d.rectangle([ax + hx * S - 2, ay + hy * S - 2, ax + hx * S + 2, ay + hy * S + 2], outline=(0, 255, 255, 255))
                if j == 0:
                    d.text((f["x"] * S + 3, f["y"] * S + 2), name, fill=(255, 255, 255, 255))
        big.convert("RGB").save(debug / "atlas.png")


if __name__ == "__main__":
    main()
