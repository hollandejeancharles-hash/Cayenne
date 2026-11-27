# Cayenne カイエン

Roguelite d'arène en pixel art, dans un monde procédural infini. Cayenne — cheveux verts,
yeux rouges, écharpe piment, épée toujours en main — affronte des vagues de yōkai et de
créatures de vieux RPG japonais. Chaque vague vaincue propose trois cartes d'épices : une
statistique en plus ou un nouveau pouvoir.

Jouable au clavier/souris, à la manette et au tactile.

## L'histoire

Jadis, le Jardin des Mille Épices parfumait le monde, et neuf gardiens veillaient sur ses
saveurs. Puis vint **la Fadeur** : une brume sans goût, affamée de tout ce qui en a. Elle fit
des esprits des yōkai, et des gardiens ses chiens. Du Jardin, il ne resta qu'une graine de
piment ; il en naquit un garçon aux yeux de braise. Une vague vaincue, une épice rendue.

La première partie s'ouvre sur un **prologue en cinq tableaux** suivi du **générique**, joués
par le moteur du jeu lui-même (`Entrée`, clic ou toucher pour avancer, `Échap` pour passer ;
bouton « Histoire » de l'écran titre pour le revoir). En jeu, chaque terre rappelle ce qu'elle
a perdu, chaque gardien parle à son arrivée puis une fois délivré, et un interlude explique
pourquoi le monde recommence après le Néant.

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
| Histoire          | `Entrée` avance, `Échap` passe | toucher · « Passer » |

La lame tranche aussi les projectiles ennemis, les herbes hautes, les pots et les caisses.
Les attaques ennemies sont toujours annoncées au sol (zone rouge) avant de frapper. Les
coffres des sanctuaires, ruines et campements s'ouvrent au contact.

## Commandes

```bash
npm run build         # vérifie les types puis construit dist/
npm run build:single  # + dist/cayenne.html : le jeu entier dans un seul fichier
npm test              # test de fumée dans Chromium sans écran (Playwright requis)
npm run sheet         # régénère docs/cayenne-sprites.png (après un build)
npm run typecheck
```

## Ce que contient le jeu

- **Cayenne en 245 images** : cinq vues dessinées (face, ¾ face, profil, ¾ dos, dos),
  retournées en miroir pour huit directions, et dix animations image par image — repos, course
  en huit temps, taille, coup lourd, estocade, ruée, salve, touché, victoire, chute. L'épée,
  rendue sur 32 angles, reste dans sa main et suit le geste. Planche complète :
  [`docs/cayenne-sprites.png`](docs/cayenne-sprites.png).
- **Une histoire** : prologue animé, générique de début, mémoire des huit terres, paroles des
  neuf gardiens et interlude de l'Écho (`src/game/story.ts`).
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
src/game/      hero.ts (Cayenne : vues, poses, épée), story.ts (prologue, générique,
               paroles), enemies.ts (bestiaire et comportements), bosses.ts (gardiens),
               world.ts (biomes, chunks, lieux remarquables), director.ts (vagues,
               mutations), upgrades.ts (cartes), game.ts (combat et cinématiques),
               render.ts (dessin d'une image), art.ts (icônes et décors lumineux)
src/ui/        HUD, bannières, cartes, écrans
src/assets/    planches de sprites, musiques et bruitages (voir CREDITS.md)
scripts/       extraction des assets, build en un fichier, test de fumée, planche de sprites
docs/          planche de sprites de Cayenne
```

Pour ajouter une carte : une entrée dans `UPGRADES` (`src/game/upgrades.ts`), puis son effet
dans `game.ts` via `this.lvl('identifiant')`. Pour un ennemi : une entrée dans `ENEMIES`
(`src/game/enemies.ts`) avec ses sprites et l'un des comportements existants, puis son nom
dans le `roster` d'un biome (`src/game/world.ts`). Pour un tableau d'histoire : une `Scene`
dans `opening()` (`src/game/story.ts`) — un biome, un texte, des figurants posés avec
`g.actor(...)`. Le nom affiché au carton « Un jeu de » se règle avec `AUTHOR`, au même endroit.

## Assets et licences

Créatures, décors, effets, musiques et bruitages : **Ninja Adventure Asset Pack** de Pixel-boy
et AAA, sous licence CC0. Détails et remerciements dans [CREDITS.md](CREDITS.md). Pour
régénérer les planches depuis le pack d'origine :

```bash
python3 -I scripts/extract-assets.py "<dossier du pack>" [dépôt pixel-boy/NinjaAdventure]
```
