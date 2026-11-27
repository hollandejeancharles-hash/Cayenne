# Cayenne カイエン

Roguelite d'arène en pixel art, dans un monde procédural infini. Cayenne — cheveux verts,
yeux rouges, écharpe piment, épée toujours en main — affronte des vagues de yōkai et de
créatures de vieux RPG japonais. Chaque vague vaincue propose trois cartes d'épices : une
statistique en plus ou un nouveau pouvoir.

Jouable au clavier/souris, à la manette et au tactile.

## Jouer

```bash
npm install
npm run dev        # serveur local avec rechargement à chaud
```

| Action            | Clavier / souris            | Tactile            |
| ----------------- | --------------------------- | ------------------ |
| Se déplacer       | ZQSD ou WASD, flèches       | stick à gauche     |
| Frapper (combo ×3)| clic gauche, `J`            | bouton Frappe      |
| Salve de braises  | clic droit, `K`             | bouton Salve       |
| Ruée (invulnérable)| `Espace`, `Maj`            | bouton Ruée        |
| Estocade          | frapper pendant la ruée     | Frappe pendant Ruée |
| Choisir une carte | clic, `1` `2` `3`, `R` relance | toucher la carte |
| Pause · son       | `Échap` · `M`               | boutons du HUD     |

La lame tranche aussi les projectiles ennemis, les herbes hautes, les pots et les caisses.
Les attaques ennemies sont toujours annoncées au sol (zone rouge) avant de frapper. Les
coffres des sanctuaires, ruines et campements s'ouvrent au contact.

## Commandes

```bash
npm run build         # vérifie les types puis construit dist/
npm run build:single  # + dist/cayenne.html : le jeu entier dans un seul fichier
npm test              # test de fumée dans Chromium sans écran (Playwright requis)
npm run typecheck
```

## Ce que contient le jeu

- **Cayenne articulé** : le héros est assemblé à chaque image à partir de pièces (jambes,
  buste, bras, tête, mèches, épée sur 32 angles). Course en six temps, vue de face et de dos,
  enchaînement de trois coups qui suivent la visée, estocade en ruée, incantation, chute.
- **Monde infini** : sol et décors sont déduits des coordonnées et de la graine de l'acte.
  Sanctuaires, ruines, cimetières, campements, cercles de pierres et bosquets apparaissent
  au fil de l'exploration.
- **Huit biomes**, un par acte — Forêt de Jade, Marais des Kappa, Ruines Écarlates, Jardin
  des Cerisiers, Désert de Cendre, Cavernes de Cristal, Pics Enneigés, Néant Épicé — chacun
  avec sa météo, sa musique et son bestiaire, puis des échos recolorés à l'infini.
- **38 espèces d'ennemis** pilotées par 19 comportements (bondisseur, nuée, piqué, chargeur,
  tireur d'élite, mortier, fouisseur, soigneur, invocateur…) et **9 gardiens** animés.
- **Vagues qui évoluent** : chaque vague dévoile une espèce du biome et ajoute une mutation
  cumulative (Carapace, Vélocité, Frénésie, Champions…).
- **31 cartes d'épices** en quatre raretés.
- **Rendu « HD-2D »** : scène pixel art agrandie au pixel près, éclairée en haute résolution
  (lumières douces, bloom, ombres de nuages, rais de lumière, pluie, neige, pétales).

## Structure

```
src/core/      moteur : aléatoire et bruit, outils pixel art, chargement des planches,
               rendu, entrées, audio
src/game/      hero.ts (Cayenne articulé), enemies.ts (bestiaire et comportements),
               bosses.ts (gardiens), world.ts (biomes, chunks, lieux remarquables),
               director.ts (vagues, mutations), upgrades.ts (cartes), game.ts (combat),
               render.ts (dessin d'une image), art.ts (icônes et décors lumineux)
src/ui/        HUD, bannières, cartes, écrans
src/assets/    planches de sprites, musiques et bruitages (voir CREDITS.md)
scripts/       extraction des assets, build en un fichier, test de fumée
```

Pour ajouter une carte : une entrée dans `UPGRADES` (`src/game/upgrades.ts`), puis son effet
dans `game.ts` via `this.lvl('identifiant')`. Pour un ennemi : une entrée dans `ENEMIES`
(`src/game/enemies.ts`) avec ses sprites et l'un des comportements existants, puis son nom
dans le `roster` d'un biome (`src/game/world.ts`).

## Assets et licences

Créatures, décors, effets, musiques et bruitages : **Ninja Adventure Asset Pack** de Pixel-boy
et AAA, sous licence CC0. Détails et remerciements dans [CREDITS.md](CREDITS.md). Pour
régénérer les planches depuis le pack d'origine :

```bash
python3 -I scripts/extract-assets.py "<dossier du pack>" [dépôt pixel-boy/NinjaAdventure]
```
