# Cayenne カイエン

Roguelite d'arène en pixel art, dans un monde procédural infini. Cayenne — cheveux verts,
yeux rouges, écharpe piment — affronte des vagues de créatures de vieux RPG japonais. Chaque
vague vaincue propose trois cartes d'épices : une statistique en plus ou un nouveau pouvoir.

Prototype jouable au clavier/souris, à la manette et au tactile. Aucun fichier image ni son :
tout le pixel art, les décors, les bruitages et la musique sont générés par le code.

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
| Choisir une carte | clic, `1` `2` `3`, `R` relance | toucher la carte |
| Pause · son       | `Échap` · `M`               | boutons du HUD     |

La lame tranche aussi les projectiles ennemis. Les attaques ennemies sont toujours annoncées
au sol (zone rouge) avant de frapper.

## Commandes

```bash
npm run build         # vérifie les types puis construit dist/
npm run build:single  # + dist/cayenne.html : le jeu entier dans un seul fichier
npm test              # test de fumée dans Chromium sans écran (Playwright requis)
npm run typecheck
```

## Ce que contient le prototype

- **Monde infini** : sol et décors sont déduits des coordonnées et de la graine de l'acte
  (bruit de valeur tramé, chemins, lanternes, torii). Rien n'est stocké.
- **Cinq biomes**, un par acte — Forêt de Jade, Ruines Écarlates, Désert de Cendre, Cavernes
  de Cristal, Néant Épicé — puis des échos recolorés à l'infini.
- **Vagues qui évoluent** : le budget d'ennemis grandit, chaque vague ajoute une mutation
  cumulative (Carapace, Vélocité, Frénésie, Champions…), les espèces changent de teinte à
  chaque acte, et un gardien arrive toutes les cinq vagues.
- **27 cartes d'épices** en quatre raretés : chaîne d'éclairs (Poivre de Sichuan), étoiles en
  orbite (Badiane), sillage de flammes (Paprika Fumé), exécution (Piment Faucheur)…
- **Rendu « HD-2D »** : scène pixel art agrandie au pixel près, éclairée et auréolée en haute
  résolution (lumières douces, bloom, brume, lucioles).

## Structure

```
src/core/      moteur : aléatoire et bruit, outils pixel art, rendu, entrées, audio
src/game/      art.ts (sprites), world.ts (biomes, chunks), enemies.ts (IA),
               director.ts (vagues, mutations), upgrades.ts (cartes), game.ts (combat),
               render.ts (dessin d'une image)
src/ui/        HUD, bannières, cartes, écrans
scripts/       build en un fichier, test de fumée
```

Pour ajouter une carte : une entrée dans `UPGRADES` (`src/game/upgrades.ts`), puis son effet
dans `game.ts` via `this.lvl('identifiant')`. Pour un ennemi : son sprite dans `ENEMY_ART`
(`art.ts`) et sa définition avec son IA dans `ENEMIES` (`enemies.ts`).
