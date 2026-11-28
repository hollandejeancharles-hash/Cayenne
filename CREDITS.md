# Crédits

Un jeu de **Mothzr**.

## Ninja Adventure Asset Pack — CC0 1.0

Créatures, gardiens, personnages, décors, effets, objets et bruitages viennent du
**Ninja Adventure Asset Pack** de [Pixel-boy](https://pixel-boy.itch.io/) et
[AAA](https://www.instagram.com/challenger.aaa/), publié sous licence
[Creative Commons Zero (CC0 1.0)](https://creativecommons.org/publicdomain/zero/1.0/) :
libre de tout usage, y compris commercial, sans attribution obligatoire. Merci à eux.

- Page du pack : https://pixel-boy.itch.io/ninja-adventure-asset-pack
- Texte de la licence : [`src/assets/LICENSE-NinjaAdventure.txt`](src/assets/LICENSE-NinjaAdventure.txt)

Seuls les éléments utilisés sont versionnés, regroupés par `scripts/extract-assets.py` :

| Dossier                | Contenu                                                              |
| ---------------------- | -------------------------------------------------------------------- |
| `src/assets/atlas/`    | planches de sprites : monstres, personnages, gardiens, décors, effets |
| `src/assets/sfx/`      | 10 bruitages d'interface (menus, cartes, coffres, soins)              |

Certaines teintes sont modifiées à l'exécution (feuillages d'automne, variantes d'ennemis,
biomes « écho »).

## Particle Pack de Kenney — CC0 1.0

Les textures des effets haute définition (`src/assets/vfx/atlas.png` : flammes, fumées,
étincelles, éclats, traînées, anneaux, cercles magiques, éclairs de bouche) viennent du
**Particle Pack** de Kenney (www.kenney.nl), domaine public (CC0). Licence :
`src/assets/vfx/LICENSE-Kenney-ParticlePack.txt`. `scripts/vfx-atlas.py` en assemble 46 dans
l'atlas, en niveaux de gris, que le jeu teinte.

## Créé pour Cayenne

L'animation des mains et des armes de Cayenne, l'histoire, les
dialogues, le prologue et le générique, le sol procédural, l'éclairage, les icônes d'épices, la lanterne de pierre, les cristaux,
l'interface et le thème musical de secours sont générés par le code de ce dépôt.

## Cayenne : sprites et portraits

Fournis par Mothzr :

- les sprites de Cayenne en jeu (`src/assets/hero/`), tirés de quinze planches
  (`art/cayenne/`) : trois d'origine (course dans quatre vues, poses debout) et douze générées
  avec Higgsfield — modèle GPT Image 2.6 — d'après elles (¾ dos, profil debout, courses en
  huit images, fentes, coup lourd, recul, ruée, chute, bond de joie). `scripts/hero-sprites.py` les
  re-pixellise, les recale et les complète (les petites poses en sont dérivées ; l'épée, les
  pistolets et le fourreau sont redessinés d'après ces planches) ;
- ses douze illustrations d'expressions, qui ont servi de modèle aux portraits du jeu.

Les portraits en pixel art affichés pendant les dialogues, dans le HUD et à l'écran de fin
(`src/assets/portraits/` : Cayenne et les neuf gardiens) ont été générés avec Higgsfield — modèle
GPT Image 2.6 — d'après ces illustrations et les sprites du jeu (`art/cayenne/portraits-*.png`,
`art/gardiens/portraits.png`), puis ramenés à une vraie grille de pixels par
`scripts/portraits.py`.

Les illustrations en pied (`src/assets/illustrations/` : carton-titre, repos, défaite, akimbo ;
fiche du personnage dans `docs/cayenne-fiche.png`) ont été générées avec Higgsfield — modèle
GPT Image 2.6 — d'après ces portraits et les sprites du jeu (`art/cayenne/illustrations/`), puis
ramenées à une vraie grille de pixels par `scripts/illustrations.py`. Les nouvelles armes
(naginata, kanabō, tromblons, kunaï) sont dessinées par `scripts/hero-sprites.py`.

Le générique du jeu ne crédite que Black Cloud Studio et Mothzr ; ce fichier garde la liste
complète.

## Musique

- **« Quest for the Crystal Peak »** (écran titre) et le **prologue** sont de Mothzr
  (`src/assets/music/title.ogg`, `prologue.ogg`, convertis des WAV d'origine).
- L'**ambiance** des terres, le **gardien**, le **choix des épices** et la **défaite**
  (`ambiance.ogg`, `gardien.ogg`, `epices.ogg`, `defaite.ogg`) sont composés et synthétisés par
  `scripts/music.py` (koto, shakuhachi, taiko, chiptune, nappes, cloches, chœur, sans aucun
  échantillon), en mi mineur comme les deux thèmes de Mothzr, et égalisés vers leur couleur.

## Sons

Les bruitages de combat (lame, coups, ennemis vaincus, parades, ruée, tirs,
explosions, ondes de choc, rayons, Ultime, esquive), les pas de Cayenne sur treize matières, les
nappes d'ambiance des huit terres et leurs bruits ponctuels (oiseaux, grenouilles, corbeaux,
cloche de temple, carillons, lave, gouttes, avalanches, murmures…) sont synthétisés par
`scripts/sfx.py` (`src/assets/sound/`), sans aucun échantillon. Le coup critique reprend pour
l'instant le « Hit6 » du pack Ninja Adventure (`src/assets/sfx/hit6.wav`).

## Cinématique d'ouverture

Jouée par le moteur du jeu, avec ses propres décors, créatures et sprites.

Le dossier `cinematic/` garde une ancienne version en vidéo, que le jeu ne joue plus : composée
avec [Remotion](https://www.remotion.dev/) à partir des illustrations de Cayenne, des sprites du
pack Ninja Adventure et de décors relevés dans le jeu. Les polices nécessaires à son rendu sont
copiées dans `cinematic/public/fonts/` (SIL Open Font License, voir ci-dessous).

## Polices

[Jersey 15, Jersey 25](https://fonts.google.com/specimen/Jersey+25) (Sarah Cadigan-Fried) et
[DotGothic16](https://fonts.google.com/specimen/DotGothic16) (Fontworks), sous SIL Open Font
License, chargées depuis Google Fonts.
