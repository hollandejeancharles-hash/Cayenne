#!/usr/bin/env python3
"""Redessine gardiens et monstres dans le style de Cayenne, image par image.

Les créatures du pack Ninja Adventure gardent leurs animations : chaque image d'origine sert de
guide. On en tire d'abord des planches de référence (les images d'une animation, agrandies, rangées
sur une grille) ; un générateur d'images les redessine avec plus de détail, pose pour pose ; ce
script découpe ensuite le résultat, remet chaque dessin à l'échelle et à la place de son guide
(1,5 fois plus grand), le ramène à une vraie grille de pixels dans une palette propre à la
créature, et range le tout dans `src/assets/atlas/foes.png`, que le jeu lit en priorité.

Ce qui se déduit n'est pas redessiné : une attaque vers la gauche est le miroir de celle vers la
droite, et une variante de couleur reprend les dessins de sa créature de base, reteintés d'après
les couleurs du pack.

Usage : python3 -I scripts/foe-sprites.py                       fabrique l'atlas à partir de art/ennemis/
        python3 -I scripts/foe-sprites.py --references <dossier>  écrit les planches de référence
        python3 -I scripts/foe-sprites.py --debug <dossier>       + planches de contrôle agrandies
Dépendances : numpy, Pillow
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ATLAS = ROOT / "src" / "assets" / "atlas"
ART = ROOT / "art" / "ennemis"
S = 1.5  # agrandissement des nouvelles créatures par rapport à celles du pack
PAD = 3  # marge autour d'une image, en pixels du jeu : un dessin peut déborder un peu de son guide
BG = (30, 26, 46, 255)

# ── Images d'origine (guides) ────────────────────────────────────────────────


class Pack:
    def __init__(self):
        self.idx = {n: json.loads((ATLAS / f"{n}.json").read_text()) for n in ("bosses", "monsters", "chars")}
        self.img = {n: np.array(Image.open(ATLAS / f"{n}.png").convert("RGBA")) for n in self.idx}

    def strip(self, name):
        """Images d'une bande d'animation de gardien, et ligne des pieds (celle de la première image)."""
        e = self.idx["bosses"][name]
        n = e.get("n", 1)
        fw = e["w"] // n
        a = self.img["bosses"]
        frames = [a[e["y"] : e["y"] + e["h"], e["x"] + i * fw : e["x"] + (i + 1) * fw] for i in range(n)]
        base = int(np.where((frames[0][..., 3] > 0).any(1))[0].max())
        return frames, base

    def walker(self, name):
        """Feuille d'un monstre : images[rangée][direction], 16 × 16. Quatre rangées de marche, plus
        l'attaque et l'attente pour les personnages."""
        kind = "chars" if name in self.idx["chars"] else "monsters"
        e = self.idx[kind][name]
        a = self.img[kind][e["y"] : e["y"] + e["h"], e["x"] : e["x"] + e["w"]]
        return [[a[r * 16 : (r + 1) * 16, c * 16 : (c + 1) * 16] for c in range(4)] for r in range(e["h"] // 16)]


# ── Plan des planches ────────────────────────────────────────────────────────
# Une planche : sa taille (celle que le générateur rend pour ce format), le grossissement des
# guides, et ses rangées. Une case désigne une image d'origine : ("bande", nom, numéro) pour un
# gardien, ("marche", nom, rangée, direction) pour un monstre.


def band(name, frames):
    return [("bande", name, i) for i in frames]


def sheet_walker(name, rows):
    return [[("marche", name, r, c) for c in range(4)] for r in range(rows)]


SHEETS = {
    "roi-gelee-1": dict(creature="GiantSlime", size=(2048, 1360), zoom=6, rows=[band("GiantSlime/Idle", range(5)), band("GiantSlime/Hit", range(5))]),
    "roi-gelee-2": dict(creature="GiantSlime", size=(2688, 1152), zoom=6, rows=[band("GiantSlime/Jump", range(7)), band("GiantSlime/Jump", range(7, 13))]),
    "shogun-1": dict(creature="GiantRedSamurai", size=(2688, 1152), zoom=4, rows=[band("GiantRedSamurai/Idle", range(6)), band("GiantRedSamurai/Walk", range(6))]),
    "shogun-2": dict(
        creature="GiantRedSamurai", size=(2688, 1520), zoom=4,
        rows=[band("GiantRedSamurai/Hit", range(4)) + band("GiantRedSamurai/ChargeRight", range(3)), band("GiantRedSamurai/AttackRight", range(4))],
    ),
    "gelee": dict(creature="Slime", size=(2048, 2048), zoom=24, rows=sheet_walker("Slime", 4)),
    "squelette": dict(creature="Skeleton", size=(1360, 2048), zoom=16, rows=sheet_walker("Skeleton", 6)),
}

# Bandes obtenues par miroir d'une autre.
MIRRORS = {"GiantRedSamurai/AttackLeft": "GiantRedSamurai/AttackRight", "GiantRedSamurai/ChargeLeft": "GiantRedSamurai/ChargeRight"}
# Variantes de couleur : mêmes dessins que la créature de base, reteintés.
VARIANTS = {"GiantSlime": ["GiantSlime2"], "GiantRedSamurai": ["GiantBlueSamurai"], "Slime": ["Slime2", "Slime3", "Slime4"], "Skeleton": ["SkeletonDemon"]}


def guide(pack, ref):
    """Image d'origine d'une case, avec son ancre (centre, ligne des pieds)."""
    if ref[0] == "bande":
        frames, base = pack.strip(ref[1])
        f = frames[ref[2]]
        return f, f.shape[1] / 2, base
    return pack.walker(ref[1])[ref[2]][ref[3]], 8.0, 15


# ── Planches de référence ────────────────────────────────────────────────────


def reference(pack, sheet, background=BG):
    """Les guides d'une planche, agrandis sans lissage, une case par image, pieds alignés par rangée."""
    W, H = sheet["size"]
    z = sheet["zoom"]
    rows = sheet["rows"]
    out = Image.new("RGBA", (W, H), background)
    ch = H / len(rows)
    for r, row in enumerate(rows):
        cw = W / len(row)
        guides = [guide(pack, ref) for ref in row]
        # La ligne des pieds de la rangée : de quoi loger le plus haut dessin au-dessus, centré.
        above = max(base + 1 for _, _, base in guides) * z
        below = max(f.shape[0] - base - 1 for f, _, base in guides) * z
        foot = r * ch + (ch - above - below) / 2 + above
        for c, (f, ax, base) in enumerate(guides):
            im = Image.fromarray(f, "RGBA").resize((f.shape[1] * z, f.shape[0] * z), Image.NEAREST)
            out.alpha_composite(im, (round(c * cw + cw / 2 - ax * z), round(foot - (base + 1) * z)))
    return out


# ── Découpe d'une planche redessinée ─────────────────────────────────────────


def gaps(used, n):
    """Coupe un profil (lignes ou colonnes occupées) en `n` plages, aux n − 1 plus larges vides."""
    idx = np.where(used)[0]
    lo, hi = int(idx.min()), int(idx.max()) + 1
    runs, start = [], None
    for i in range(lo, hi + 1):
        empty = i < hi and not used[i]
        if empty and start is None:
            start = i
        elif not empty and start is not None:
            runs.append((i - start, start, i))
            start = None
    cuts = sorted((a + b) // 2 for _, a, b in sorted(runs, reverse=True)[: n - 1])
    if len(cuts) != n - 1:
        return None
    edges = [lo] + cuts + [hi]
    return list(zip(edges[:-1], edges[1:]))


def figures(a, rows):
    """Boîte englobante de chaque dessin d'une planche redessinée : [rangée][case] = (x0, y0, x1, y1)."""
    solid = a[..., 3] > 128
    out = []
    bands = gaps(solid.sum(1) > 2, len(rows))
    if bands is None:
        return None
    for (y0, y1), row in zip(bands, rows):
        cols = gaps(solid[y0:y1].sum(0) > 2, len(row))
        if cols is None:
            return None
        line = []
        for x0, x1 in cols:
            ys, xs = np.where(solid[y0:y1, x0:x1])
            line.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1))
        out.append(line)
    return out


# ── Couleurs et re-pixellisation ─────────────────────────────────────────────


def kmeans(px, k, rounds=24, seed=3):
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), min(k, len(px)), replace=False)].astype(np.float32)
    for _ in range(rounds):
        lab = ((px[:, None, :] - c[None]) ** 2).sum(-1).argmin(1)
        for j in range(len(c)):
            if (lab == j).any():
                c[j] = px[lab == j].mean(0)
    return c


def build_palette(images, k=22):
    """Palette d'une créature : les grandes masses, plus les touches qu'une moyenne noierait (blancs,
    rouges vifs, ors, noirs). Les traits fins pèsent plus lourd dans le vote, pour survivre."""
    px = np.concatenate([a[a[..., 3] > 220][:, :3] for a in images]).astype(np.float32)
    rng = np.random.default_rng(1)
    base = kmeans(px[rng.choice(len(px), min(len(px), 40000), replace=False)], k)
    r, g, b = px[:, 0], px[:, 1], px[:, 2]
    mx, mn = px.max(1), px.min(1)
    extra = []
    for m in (mn > 215, (r > 150) & (g < 70) & (b < 80), (r > 190) & (g > 140) & (b < 110), mx < 45):
        p = px[m]
        if len(p) > 200:
            extra += list(kmeans(p[rng.choice(len(p), min(len(p), 12000), replace=False)], 2))
    pal = []
    for c in sorted(list(base) + extra, key=lambda c: c.sum()):
        if all(np.abs(c - q).sum() > 18 for q in pal):
            pal.append(c)
    pal = np.array(pal, np.float32)
    w = np.ones(len(pal))
    for i, (cr, cg, cb) in enumerate(pal):
        if max(cr, cg, cb) < 70:
            w[i] = 1.4
        elif min(cr, cg, cb) > 205:
            w[i] = 1.6
    return pal, w


def pixelize(a, idx, x0, y0, pitch, pal, weights, w, h):
    """Image w × h : le pixel (0, 0) couvre le carré de côté `pitch` posé en (x0, y0) du dessin.
    `idx` : couleur de palette la plus proche de chaque point du dessin."""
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
            if o.sum() < 0.5 * pitch * pitch:
                continue
            votes = np.bincount(idx[ya:yb, xa:xb][o], minlength=len(pal)) * weights
            out[v, u, :3] = np.round(pal[votes.argmax()])
            out[v, u, 3] = 255
    return out


def recolor(frames, base_guides, variant_guides):
    """Reteinte des dessins pour une variante de couleur. Les images du pack donnent, point par
    point, la couleur de la variante pour chaque couleur de base ; chaque teinte des nouveaux
    dessins suit le décalage de la couleur de base la plus proche."""
    pairs = {}
    for b, v in zip(base_guides, variant_guides):
        m = (b[..., 3] > 0) & (v[..., 3] > 0)
        for cb, cv in zip(map(tuple, b[m][:, :3]), map(tuple, v[m][:, :3])):
            pairs.setdefault(cb, {}).setdefault(cv, 0)
            pairs[cb][cv] += 1
    keys = np.array(list(pairs), np.float32)
    vals = np.array([max(d, key=d.get) for d in pairs.values()], np.float32)
    out = []
    for f in frames:
        g = f.copy()
        m = g[..., 3] > 0
        c = g[m][:, :3].astype(np.float32)
        near = ((c[:, None, :] - keys[None]) ** 2).sum(-1).argmin(1)
        g[m, :3] = np.clip(c + vals[near] - keys[near], 0, 255).astype(np.uint8)
        out.append(g)
    return out


# ── Fabrication ──────────────────────────────────────────────────────────────


def build(pack, debug):
    cells = {}  # créature → { référence de case : image re-pixellisée }
    for creature in sorted({s["creature"] for s in SHEETS.values()}):
        todo = [(k, s) for k, s in SHEETS.items() if s["creature"] == creature and (ART / f"{k}.png").exists()]
        if len(todo) < sum(s["creature"] == creature for s in SHEETS.values()):
            continue  # une créature n'entre dans l'atlas qu'avec toutes ses planches
        arts = {k: np.array(Image.open(ART / f"{k}.png").convert("RGBA")) for k, _ in todo}
        pal, weights = build_palette(list(arts.values()))
        done = {}
        for key, sheet in todo:
            a = arts[key]
            boxes = figures(a, sheet["rows"])
            if boxes is None:
                sys.exit(f"{key} : la planche ne se découpe pas en {[len(r) for r in sheet['rows']]} dessins")
            idx = ((a[..., :3].astype(np.float32)[:, :, None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)
            guides = [[guide(pack, ref) for ref in row] for row in sheet["rows"]]
            # Échelle de la planche : rapport médian entre chaque dessin et son guide.
            ratios = []
            for row, line in zip(guides, boxes):
                for (f, _, _), (x0, y0, x1, y1) in zip(row, line):
                    ys, xs = np.where(f[..., 3] > 0)
                    ratios.append(math.sqrt(((x1 - x0) * (y1 - y0)) / ((xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1))))
            pitch = float(np.median(ratios)) / S  # points du dessin par pixel du jeu
            for row, line, refs in zip(guides, boxes, sheet["rows"]):
                for (f, ax, base), (x0, y0, x1, y1), ref in zip(row, line, refs):
                    ys, xs = np.where(f[..., 3] > 0)
                    fh, fw = f.shape[:2]
                    cw, ch = int(round(fw * S)) + 2 * PAD, int(round(fh * S)) + 2 * PAD
                    # Le bas et le milieu du dessin prennent la place du bas et du milieu de son guide.
                    tx = cw / 2 + ((xs.min() + xs.max() + 1) / 2 - ax) * S
                    ty = PAD + round((base + 1) * S) + (ys.max() - base) * S
                    done[ref] = pixelize(a, idx, (x0 + x1) / 2 - tx * pitch, y1 - ty * pitch, pitch, pal, weights, cw, ch)
        cells[creature] = done
        print(f"{creature} : {len(done)} images, {len(pal)} couleurs")

    # ── Rangement : une ligne par bande ou par rangée de marche ──
    strips = {}  # nom d'entrée → (images, données de l'entrée)
    for creature, done in cells.items():
        names = [creature] + VARIANTS.get(creature, [])
        bands = {}
        for ref, img in done.items():
            bands.setdefault(ref[1] if ref[0] == "bande" else ("marche", ref[1]), []).append((ref, img))
        for key, items in bands.items():
            if isinstance(key, tuple):
                # Monstre : une grille rangées × directions.
                rows = max(r[2] for r, _ in items) + 1
                grid = [[done[("marche", key[1], r, c)] for c in range(4)] for r in range(rows)]
                for name in names:
                    g = grid
                    if name != creature:
                        if (name in pack.idx["chars"]) != (creature in pack.idx["chars"]):
                            continue
                        flat = recolor([x for row in grid for x in row], [x for row in pack.walker(creature) for x in row], [x for row in pack.walker(name) for x in row])
                        g = [flat[r * 4 : r * 4 + 4] for r in range(rows)]
                    strips[f"walker/{name}"] = (g, {"cell": g[0][0].shape[0], "ax": g[0][0].shape[1] // 2, "ay": PAD + round(16 * S) - 1})
            else:
                frames = [img for _, img in sorted(items, key=lambda t: t[0][2])]
                for name in names:
                    band_name = key.replace(creature + "/", name + "/", 1)
                    fr = frames if name == creature else recolor(frames, pack.strip(key)[0], pack.strip(band_name)[0])
                    strips[f"bosses/{band_name}"] = ([fr], {"n": len(fr)})
                    for left, right in MIRRORS.items():
                        if right == key:
                            strips[f"bosses/{left.replace(creature + '/', name + '/', 1)}"] = ([[x[:, ::-1] for x in fr]], {"n": len(fr)})

    width = max((sum(x.shape[1] for x in g[0]) for g, _ in strips.values()), default=1)
    height = sum(sum(row[0].shape[0] for row in g) for g, _ in strips.values()) or 1
    atlas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    index = {}
    y = 0
    for name, (grid, extra) in strips.items():
        h = sum(row[0].shape[0] for row in grid)
        index[name] = {"x": 0, "y": y, "w": sum(x.shape[1] for x in grid[0]), "h": h, **extra}
        for row in grid:
            x = 0
            for img in row:
                atlas.alpha_composite(Image.fromarray(img, "RGBA"), (x, y))
                x += img.shape[1]
            y += row[0].shape[0]
    atlas.save(ATLAS / "foes.png", optimize=True)
    (ATLAS / "foes.json").write_text(json.dumps(index, sort_keys=True))
    print(f"{len(index)} entrées → {ATLAS / 'foes.png'} ({atlas.width}×{atlas.height})")
    if debug:
        debug.mkdir(parents=True, exist_ok=True)
        bg = Image.new("RGBA", atlas.size, (43, 31, 71, 255))
        bg.alpha_composite(atlas)
        bg.resize((atlas.width * 3, atlas.height * 3), Image.NEAREST).convert("RGB").save(debug / "foes.png")


def main():
    args = sys.argv[1:]
    pack = Pack()
    if "--references" in args:
        out = Path(args[args.index("--references") + 1])
        out.mkdir(parents=True, exist_ok=True)
        # (--transparent : pour essayer la chaîne avec les guides eux-mêmes en guise de dessins.)
        bg = (0, 0, 0, 0) if "--transparent" in args else BG
        for key, sheet in SHEETS.items():
            reference(pack, sheet, bg).save(out / f"{key}.png")
            print(key, sheet["size"], [len(r) for r in sheet["rows"]])
        return
    build(pack, Path(args[args.index("--debug") + 1]) if "--debug" in args else None)


if __name__ == "__main__":
    main()
