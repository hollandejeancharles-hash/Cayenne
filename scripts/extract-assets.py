#!/usr/bin/env python3
"""Extrait du pack « Ninja Adventure » (CC0, Pixel-boy & AAA) les éléments utilisés par Cayenne.

Usage : python3 -I scripts/extract-assets.py "<dossier Ninja Adventure - Asset Pack>" [dépôt pixel-boy/NinjaAdventure]

Produit dans src/assets/ :
  atlas/{monsters,chars,bosses,props,fx}.png + .json   planches de sprites et leur index
  music/*.ogg, sfx/*.wav                               pistes et bruitages renommés

Le pack n'est pas versionné ici : seul ce qui est réellement utilisé est copié.
Source : https://pixel-boy.itch.io/ninja-adventure-asset-pack
"""
import json
import os
import shutil
import sys
from PIL import Image

PACK = sys.argv[1]
GODOT = sys.argv[2] if len(sys.argv) > 2 else None
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets')
T = 16


def load(rel):
    return Image.open(os.path.join(PACK, rel)).convert('RGBA')


def pack(items, width, pad=1):
    """Rangement par étagères. items : [(nom, image, meta)] → (planche, index)."""
    order = sorted(items, key=lambda it: -it[1].height)
    x = y = shelf = 0
    pos = {}
    for name, im, meta in order:
        if x + im.width > width:
            x = 0
            y += shelf + pad
            shelf = 0
        pos[name] = (x, y)
        x += im.width + pad
        shelf = max(shelf, im.height)
    sheet = Image.new('RGBA', (width, y + shelf), (0, 0, 0, 0))
    index = {}
    for name, im, meta in items:
        px, py = pos[name]
        sheet.paste(im, (px, py))
        index[name] = {'x': px, 'y': py, 'w': im.width, 'h': im.height, **meta}
    return sheet, index


def save(name, sheet, index):
    os.makedirs(os.path.join(OUT, 'atlas'), exist_ok=True)
    sheet.save(os.path.join(OUT, 'atlas', name + '.png'), optimize=True)
    with open(os.path.join(OUT, 'atlas', name + '.json'), 'w') as f:
        json.dump(index, f, separators=(',', ':'), sort_keys=True)
    print(f'{name}: {sheet.width}x{sheet.height}, {len(index)} entrées')


# ── Monstres : feuilles 64×64 (4 directions en colonnes × 4 frames en lignes) ──
MONSTERS = [
    'Slime', 'Slime2', 'Slime3', 'Slime4', 'BlueBat', 'YellowsBat', 'Larva', 'Larva2', 'Mushroom', 'Mushroom2',
    'Flam', 'Flam2', 'Spirit', 'Spirit2', 'Skull', 'SkullBlue', 'Eye', 'Eye2', 'KappaGreen', 'KappaRed',
    'Bamboo', 'BambooYellow', 'Snake', 'Snake2', 'Snake3', 'Snake4', 'SpiderRed', 'SpiderYellow', 'Mole', 'Mole2',
    'Octopus', 'Octopus2', 'RedOctopus', 'GreenOctopus', 'LanternGreen', 'LanternRed', 'Owl', 'Owl2',
    'Lizard', 'Lizard2', 'Beast', 'Beast2', 'Bear', 'Cyclope', 'Cyclope2', 'Racoon', 'GoldRacoon',
    'Dragon', 'DragonYellow', 'Reptile', 'Reptile2', 'Mollusc', 'Mollusc2', 'Butterfly', 'ButterflyBlue',
    'TRex', 'Grey Trex', 'Mouse', 'MouseBlack', 'Axolot', 'AxolotBlue',
]


def monsters():
    items = []
    for n in MONSTERS:
        d = os.path.join('Actor', 'Monsters', n)
        f = [x for x in os.listdir(os.path.join(PACK, d)) if x.endswith('.png') and x != 'Faceset.png'][0]
        im = load(os.path.join(d, f))
        assert im.size == (64, 64), (n, im.size)
        items.append((n.replace(' ', ''), im, {}))
    save('monsters', *pack(items, 64 * 8, pad=0))


# ── Personnages : marche 64×64 + attaque 64×16 + repos 64×16 → bloc 64×96 ──
CHARS = [
    'Skeleton', 'SkeletonDemon', 'NinjaDark', 'NinjaRed', 'NinjaGray', 'Samurai', 'SamuraiRed', 'SamuraiBlue',
    'SorcererBlack', 'SorcererOrange', 'DemonRed', 'DemonGreen', 'Vampire', 'Tengu', 'Tengu2', 'Shaman',
    'Knight', 'KnightGold', 'NinjaMageBlack', 'NinjaMageOrange', 'NinjaBomb', 'Monk', 'Monk2',
]


def chars():
    items = []
    for n in CHARS:
        d = os.path.join('Actor', 'Characters', n, 'SeparateAnim')
        block = Image.new('RGBA', (64, 96), (0, 0, 0, 0))
        block.paste(load(os.path.join(d, 'Walk.png')).crop((0, 0, 64, 64)), (0, 0))
        block.paste(load(os.path.join(d, 'Attack.png')).crop((0, 0, 64, 16)), (0, 64))
        block.paste(load(os.path.join(d, 'Idle.png')).crop((0, 0, 64, 16)), (0, 80))
        items.append((n, block, {}))
    save('chars', *pack(items, 64 * 8, pad=0))


# ── Gardiens : bandes d'animation, nombre de frames explicite ──
BOSSES = {
    'GiantSlime': {'Idle': 5, 'Jump': 13, 'Hit': 5},
    'GiantSlime2': {'Idle': 5, 'Jump': 13, 'Hit': 5},
    'GiantFrog': {'Idle': 5, 'Jump': 6, 'Charge': 7, 'Attack': 3, 'Hit': 3},
    'GiantFrog2': {'Idle': 5, 'Jump': 6, 'Charge': 7, 'Attack': 3, 'Hit': 3},
    'GiantBamboo': {'Idle': 6, 'Walk': 12, 'Attack': 5, 'Charge': 3, 'Hit': 4},
    'GiantBamboo2': {'Idle': 6, 'Walk': 12, 'Attack': 5, 'Charge': 3, 'Hit': 4},
    'GiantRacoon': {'Idle': 6, 'Jump': 5, 'Attack': 4, 'Charge': 2},
    'GiantRacoonGold': {'Idle': 6, 'Jump': 5, 'Attack': 4, 'Charge': 2},
    'DemonCyclop': {'Idle': 5, 'Walk': 6, 'Hit': 3},
    'DemonCyclop2': {'Idle': 5, 'Walk': 6, 'Hit': 3},
    'GiantFlam': {'Idle': 5, 'Hit': 3},
    'GiantSpirit': {'Idle': 5, 'Hit': 3},
    'GiantBlueSamurai': {'Idle': 6, 'Walk': 6, 'Hit': 4, 'AttackLeft': 4, 'AttackRight': 4, 'ChargeLeft': 3, 'ChargeRight': 3},
    'GiantRedSamurai': {'Idle': 6, 'Walk': 6, 'Hit': 4, 'AttackLeft': 4, 'AttackRight': 4, 'ChargeLeft': 3, 'ChargeRight': 3},
    'TenguRed': {'Idle': 6, 'Walk': 10, 'Attack': 15, 'Hit': 8, 'Trans': 11},
    'TenguBlue': {'Idle': 6, 'Walk': 10, 'Attack': 15, 'Hit': 8, 'Trans': 11},
}


def bosses():
    items = []
    for boss, anims in BOSSES.items():
        d = os.path.join(PACK, 'Actor', 'Boss', boss)
        files = {f.lower(): f for f in os.listdir(d) if f.endswith('.png')}
        for anim, n in anims.items():
            # Les noms varient d'un dossier à l'autre (« charge.png », « Idle40x40.png »).
            match = [f for k, f in files.items() if k.startswith(anim.lower()) and (anim.lower() + 'left' not in k and anim.lower() + 'right' not in k or anim.endswith(('Left', 'Right')))]
            assert match, (boss, anim, list(files))
            im = load(os.path.join('Actor', 'Boss', boss, sorted(match, key=len)[0]))
            assert im.width % n == 0, (boss, anim, im.size, n)
            items.append((f'{boss}/{anim}', im, {'n': n}))
        items.append((f'{boss}/Face', load(os.path.join('Actor', 'Boss', boss, 'Faceset.png')), {'n': 1}))
    save('bosses', *pack(items, 1232))


# ── Décors : rectangles en tuiles de 16 px, rognés à leur contenu ──
N, H, E, V = 'TilesetNature', 'TilesetHouse', 'TilesetElement', 'TilesetVillageAbandoned'
PROPS = {
    'tree_green': (N, 0, 0, 2, 2), 'tree_pine': (N, 2, 0, 2, 2), 'tree_dead': (N, 4, 0, 2, 2), 'tree_bonsai': (N, 6, 0, 2, 2),
    'tree_snowpine': (N, 8, 0, 2, 2), 'tree_snowpine2': (N, 10, 0, 2, 2), 'tree_snow': (N, 12, 0, 2, 2), 'tree_sakura': (N, 14, 0, 2, 2),
    'tree_light': (N, 16, 0, 2, 2), 'tree_light2': (N, 18, 0, 2, 2),
    'big_sakura': (N, 0, 18, 3, 3), 'big_green': (N, 3, 18, 3, 3), 'big_white': (N, 6, 18, 3, 3), 'big_autumn': (N, 9, 18, 3, 3),
    'grove_pine': (N, 0, 2, 4, 3), 'grove_green': (N, 4, 2, 4, 3), 'grove_snow': (N, 8, 2, 4, 3), 'grove_sakura': (N, 12, 2, 4, 3),
    'grove_light': (N, 16, 2, 4, 3), 'grove_dead': (N, 0, 5, 4, 3), 'grove_snowpine': (N, 4, 5, 4, 3),
    'rocks_brown': (N, 12, 5, 4, 3), 'rocks_gray': (N, 16, 5, 4, 3),
    'tree_small': (N, 6, 8, 2, 2), 'tree_thin': (N, 13, 16, 1, 3),
    'stump_dark': (N, 0, 8, 2, 2), 'stump_orange': (N, 2, 8, 2, 2), 'stump_s1': (N, 4, 13, 1, 1), 'stump_s2': (N, 5, 13, 1, 1),
    'bamboo': (N, 11, 8, 1, 3), 'bamboo_s': (N, 12, 9, 1, 2),
    'rock_brown': (N, 13, 8, 2, 2), 'rock_brown_s': (N, 15, 9, 1, 1), 'rock_gray': (N, 16, 8, 2, 2), 'rock_gray_s': (N, 18, 9, 1, 1),
    'boulder_brown': (N, 17, 10, 4, 3), 'boulder_brown_tall': (N, 21, 10, 2, 3), 'boulder_brown_m': (N, 15, 10, 2, 2),
    'boulder_gray': (N, 17, 14, 4, 3), 'boulder_gray_tall': (N, 21, 14, 2, 3), 'boulder_gray_m': (N, 15, 14, 2, 2),
    'boulder_blue': (N, 0, 12, 2, 2), 'boulder_snow': (N, 2, 12, 2, 2), 'rock_blue_s': (N, 7, 12, 1, 1), 'rock_blue_s2': (N, 8, 12, 1, 1),
    'rock_snow_s': (N, 4, 12, 1, 1), 'snowball': (N, 5, 12, 1, 1), 'ice': (N, 8, 13, 1, 1), 'ice2': (N, 9, 13, 1, 1),
    **{f'tuft{i}': (N, i, 10, 1, 1) for i in range(11)},
    'sunflower': (N, 0, 11, 1, 1), 'sunflower2': (N, 1, 11, 1, 1), 'clover': (N, 2, 11, 1, 1), 'flower_red': (N, 3, 11, 1, 1),
    'fern': (N, 4, 11, 1, 1), 'fern2': (N, 5, 11, 1, 1), 'flower_white': (N, 6, 11, 1, 1), 'tallgrass': (N, 7, 11, 1, 1),
    'grass2': (N, 8, 11, 1, 1), 'grass3': (N, 9, 11, 1, 1),
    'crystal_orange': (N, 0, 14, 1, 1), 'crystal_blue': (N, 1, 14, 1, 1), 'crystal_pink': (N, 2, 14, 1, 1), 'crystal_green': (N, 3, 14, 1, 1),
    'ore_gray': (N, 7, 14, 2, 2), 'ore_brown': (N, 9, 14, 2, 2),
    'bush_blue': (N, 7, 16, 2, 2), 'bush_orange': (N, 9, 16, 2, 2), 'bush_blue_s': (N, 4, 16, 1, 1), 'bush_orange_s': (N, 4, 17, 1, 1),
    'log': (N, 12, 14, 1, 2), 'log_moss': (N, 13, 14, 1, 2),
    'leaves_orange': (N, 12, 11, 1, 1), 'leaves_green': (N, 13, 11, 1, 1), 'leaves2': (N, 12, 12, 1, 1), 'leaves3': (N, 13, 12, 1, 1),
    'hole': (N, 7, 13, 1, 1),
    'torii': (H, 0, 5, 3, 2), 'pillar': (H, 0, 15, 1, 3), 'statue_cyclop': (H, 1, 15, 2, 3), 'statue_orb': (H, 3, 15, 2, 2),
    'statue_monk': (H, 5, 15, 2, 2), 'statue_fox': (H, 7, 15, 1, 2), 'statue_frog': (H, 3, 17, 2, 2), 'statue_warrior': (H, 5, 17, 2, 2),
    'pillar_g': (H, 0, 19, 1, 3), 'statue_cyclop_g': (H, 1, 19, 2, 3), 'statue_orb_g': (H, 3, 19, 2, 2), 'statue_monk_g': (H, 5, 19, 2, 2),
    'statue_fox_g': (H, 7, 19, 1, 2), 'statue_frog_g': (H, 3, 21, 2, 2), 'statue_warrior_g': (H, 5, 21, 2, 2),
    **{f'banner{i}': (H, 22 + i, 20, 1, 2) for i in range(7)},
    'arch': (H, 29, 20, 3, 3),
    'sign': (E, 0, 2, 1, 1), 'grave_cross': (E, 3, 2, 1, 1), 'tomb': (E, 4, 2, 1, 1), 'tomb2': (E, 5, 2, 1, 1),
    'scarecrow': (E, 15, 0, 1, 1), 'haystack': (E, 12, 4, 1, 2), 'fence': (E, 11, 2, 3, 2), 'well': (E, 6, 2, 1, 1),
    'ruin_house': (V, 0, 0, 4, 3), 'ruin_statue': (V, 0, 3, 2, 3), 'ruin_pillar': (V, 2, 3, 1, 3), 'ruin_pillar2': (V, 3, 3, 1, 3),
    'moss_boulder': (V, 7, 5, 2, 2), 'moss_frog': (V, 9, 5, 2, 2), 'giant_stump': (V, 7, 8, 3, 3),
}
# Sprites isolés (hors tuiles) : chemin → nom, frames
SINGLES = {
    'Items/Potion/Heart.png': ('heart', 1), 'Items/Potion/LifePot.png': ('lifepot', 1), 'Items/Treasure/GoldCoin.png': ('coin', 1),
    'Items/Treasure/Coin2.png': ('coin_spin', 4), 'Items/Treasure/LittleTreasureChest.png': ('chest', 2),
    'Items/Treasure/BigTreasureChest.png': ('chest_big', 2), 'Items/Treasure/GoldKey.png': ('key', 1),
    'Backgrounds/Animated/Flag/FlagRed16x16.png': ('flag_red', 4), 'Backgrounds/Animated/Plant/SpriteSheet16x16.png': ('plant_anim', 4),
    'Backgrounds/Animated/Water Ripples/SpriteSheet16x16.png': ('ripple', 4),
}


def props():
    sheets = {}
    items = []
    for name, (sheet, tx, ty, tw, th) in PROPS.items():
        if sheet not in sheets:
            sheets[sheet] = load(os.path.join('Backgrounds', 'Tilesets', sheet + '.png'))
        im = sheets[sheet].crop((tx * T, ty * T, (tx + tw) * T, (ty + th) * T))
        box = im.getbbox()
        assert box, name
        items.append((name, im.crop(box), {}))
    for rel, (name, n) in SINGLES.items():
        items.append((name, load(rel), {'n': n}))
    # Objets destructibles : fournis par le projet Godot de l'auteur (même pack, même licence).
    if GODOT:
        for f, name in (('crate.png', 'crate'), ('pot.png', 'pot'), ('grass.png', 'grass_cut')):
            items.append((name, Image.open(os.path.join(GODOT, 'content', 'destroyable', f)).convert('RGBA'), {'n': 1}))
    save('props', *pack(items, 512))


# ── Effets, projectiles, particules : bandes avec nombre de frames ──
FX = {
    'Smoke/Smoke/SpriteSheet.png': ('smoke', 6), 'Smoke/SmokeCircular/SpriteSheet.png': ('smoke_ring', 8),
    'SlashFx/Cut/SpriteSheet.png': ('cut', 5), 'SlashFx/Claw/SpriteSheet.png': ('claw', 4), 'SlashFx/ClawDouble/SpriteSheet.png': ('claw2', 4),
    'SlashFx/CircularSlash/SpriteSheet.png': ('slash_circle', 4), 'SlashFx/SlashCurved/SpriteSheet.png': ('slash_curved', 4),
    'Magic/Circle/SpriteSheetOrange.png': ('circle_orange', 4), 'Magic/Circle/SpriteSheetWhite.png': ('circle_white', 4),
    'Magic/Circle/SpriteSheetSpark.png': ('circle_spark', 6), 'Magic/Aura/SpriteSheetPurple.png': ('aura_purple', 4),
    'Magic/Aura/SpriteSheetWhite.png': ('aura_white', 4), 'Magic/Shield/SpriteSheetBlue.png': ('shield_blue', 6),
    'Magic/Shield/SpriteSheetYellow.png': ('shield_yellow', 6), 'Magic/Spark/SpriteSheet.png': ('spark', 5),
    'Magic/Spirit/SpriteSheet.png': ('wisp', 5), 'Magic/Spirit/SpriteSheetBlue.png': ('wisp_blue', 5),
    'Elemental/Flam/SpriteSheet.png': ('flame', 5), 'Elemental/Ice/SpriteSheet.png': ('ice', 10), 'Elemental/Thunder/SpriteSheet.png': ('thunder', 5),
    'Elemental/Rock/SpriteSheet.png': ('rock', 14), 'Elemental/Plant/SpriteSheet.png': ('plant', 8),
    'Projectile/Arrow.png': ('p_arrow', 1), 'Projectile/BigEnergyBall.png': ('p_bigball', 4), 'Projectile/Kunai.png': ('p_kunai', 1),
    'Projectile/BigKunai.png': ('p_bigkunai', 1), 'Projectile/Shuriken.png': ('p_shuriken', 2), 'Projectile/ShurikenMagic.png': ('p_shuriken2', 2),
    'Projectile/BigShuriken.png': ('p_bigshuriken', 2), 'Projectile/CanonBall.png': ('p_bomb', 5), 'Projectile/EnergyBall.png': ('p_ball', 4),
    'Projectile/Fireball.png': ('p_fire', 4), 'Projectile/IceSpike.png': ('p_ice', 8), 'Projectile/PlantSpike.png': ('p_plant', 4),
    'Projectile/SpriteSheetRock.png': ('p_rock', 4),
    'Particle/Grass.png': ('pt_grass', 6), 'Particle/Leaf.png': ('pt_leaf', 6), 'Particle/LeafPink.png': ('pt_petal', 6),
    'Particle/Rock.png': ('pt_rock', 5), 'Particle/RockGray.png': ('pt_rock_gray', 5), 'Particle/Vase.png': ('pt_vase', 6),
    'Particle/Wood.png': ('pt_wood', 6), 'Particle/Fire.png': ('pt_fire', 8), 'Particle/Snow.png': ('pt_snow', 7),
    'Particle/Rain.png': ('pt_rain', 3), 'Particle/RainOnFloor.png': ('pt_splash', 3), 'Particle/Clouds.png': ('cloud', 1),
    'Environment/Raylight.png': ('raylight', 1),
}


def fx():
    items = []
    for rel, (name, n) in FX.items():
        im = load(os.path.join('FX', rel))
        if im.width % n:
            print(f'  ! {name}: {im.width}px non divisible par {n}')
        items.append((name, im, {'n': n}))
    save('fx', *pack(items, 512))


# ── Audio ──
MUSIC = {
    '1 - Adventure Begin': 'title', '17 - Fight': 'fight', '12 - Temple': 'temple', '2 - The Cave': 'cave',
    '10 - Dark Castle': 'castle', '30 - Ruins': 'ruins', '28 - Tension': 'boss',
}
SFX = {
    'Game/Sword': 'sword', 'Game/Sword2': 'sword2', 'Game/Hit': 'hit', 'Game/Hit1': 'hit1', 'Game/Hit3': 'hit3', 'Game/Hit4': 'hit4',
    'Game/Hit5': 'hit5', 'Game/Hit6': 'hit6', 'Game/Hit7': 'hit7', 'Game/Kill': 'kill', 'Game/Explosion': 'explosion',
    'Game/Explosion2': 'explosion2', 'Game/Explosion3': 'explosion3', 'Game/Fireball': 'fireball', 'Game/Fireball2': 'fireball2',
    'Game/Jump': 'jump', 'Game/Coin': 'coin', 'Game/Bonus': 'bonus', 'Game/PowerUp1': 'powerup', 'Game/PowerUp2': 'powerup2',
    'Game/Success1': 'success', 'Game/Alert': 'alert', 'Game/Alert2': 'alert2', 'Game/Magic1': 'magic', 'Game/Magic2': 'magic2',
    'Game/Spirit': 'spirit', 'Game/Fire': 'fire', 'Game/MiniImpact': 'impact', 'Game/Gold1': 'gold', 'Game/Voice1': 'voice',
    'Game/GameOver2': 'gameover', 'Menu/Accept': 'accept', 'Menu/Accept2': 'accept2', 'Menu/Cancel': 'cancel', 'Menu/Menu1': 'menu',
    'Menu/Menu3': 'menu3',
}


def audio():
    files = {os.path.splitext(f)[0].strip(): f for f in os.listdir(os.path.join(PACK, 'Musics')) if f.endswith('.ogg')}
    os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'sfx'), exist_ok=True)
    total = 0
    for src, dst in MUSIC.items():
        p = os.path.join(PACK, 'Musics', files[src])
        shutil.copyfile(p, os.path.join(OUT, 'music', dst + '.ogg'))
        total += os.path.getsize(p)
    for src, dst in SFX.items():
        p = os.path.join(PACK, 'Sounds', src + '.wav')
        shutil.copyfile(p, os.path.join(OUT, 'sfx', dst + '.wav'))
        total += os.path.getsize(p)
    print(f'audio: {len(MUSIC)} musiques, {len(SFX)} bruitages, {total / 1e6:.1f} Mo')


monsters()
chars()
bosses()
props()
fx()
audio()
