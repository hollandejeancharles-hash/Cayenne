# Bande originale de Cayenne

| Piste | Moment | Auteur | Tempo, durée |
| ----- | ------ | ------ | ------------ |
| `title` — « Quest for the Crystal Peak » | écran titre, interlude de l'Écho | Mothzr | ~128 BPM, 2 min 18 |
| `prologue` | toute la cinématique d'ouverture | Mothzr | ~153 BPM, 2 min 58 |
| `ambiance` — Brume et braises | les huit terres, toutes les vagues | `scripts/music.py` | 96 BPM, 2 min 40 en boucle |
| `gardien` | combats de gardiens | `scripts/music.py` | 150 BPM, 1 min 42 en boucle |
| `epices` | choix des épices entre deux vagues | `scripts/music.py` | 84 BPM, 1 min 09 en boucle |
| `defaite` — Braises éteintes | écran de défaite | `scripts/music.py` | 60 BPM, 40 s en boucle |

Les deux thèmes de Mothzr sont en mi mineur ; les quatre autres morceaux aussi, et partagent un
même motif de deux mesures (« le motif de Cayenne » : si, ré, mi, ré, si, la, sol, la, si), joué au
koto, au shakuhachi ou en onde carrée selon le morceau.

## Ce que fait `scripts/music.py`

- **Instruments**, tous synthétisés : koto (synthèse modale d'une corde pincée), shakuhachi
  (attaque soufflée qui monte vers la note, vibrato tardif, souffle), taiko et « ka » (bord du
  tambour), grosse caisse, charleston de console, shaker, basse triangle, ondes carrées à bande
  limitée (arpèges et mélodies 16 bits), nappes désaccordées, cloches FM, chœur à formants, coups
  d'orchestre, vent.
- **Écriture** : les lignes de basse avancent par degrés dans la gamme de chaque accord (mi
  mineur naturel, phrygien pour les passages tendus, mineur harmonique sur si majeur) ; un peu
  d'humanité dans le placement et l'intensité des notes.
- **Boucles sans couture** : la piste est un tampon circulaire, les notes et la réverbération qui
  débordent de la fin retombent sur le début.
- **Couleur** : chaque morceau est égalisé vers le spectre moyen des deux thèmes de Mothzr, puis
  amené à son niveau (l'ambiance et les épices un peu en retrait, pour laisser la place aux
  bruitages) et limité en douceur.

## Structure des morceaux

**Ambiance** : introduction (nappes, cloches, battement de taiko) ; la pulsation s'installe
(basse, grosse caisse, arpèges discrets) et le koto pose le motif ; le shakuhachi répond ; une
montée de tension en mode phrygien (charleston en doubles-croches, taiko plus serré) ; une
respiration où le koto égrène l'accord ; retour de la pulsation, seconde tension où une onde
carrée reprend le motif ; la fin rejoint l'introduction.

**Gardien** : alarme (roulement de taiko, coups d'orchestre mi–fa) ; trois phases comme au
combat — pulsation et basse en doubles-croches avec le motif au premier plan ; chœur, flûte et
seconde voix ; un ton plus haut, coups d'orchestre et arpèges rapides — puis une respiration à
demi-temps avant la relance.

**Épices** : sol majeur balancé, koto en arpèges, piano de console sur les contretemps, shaker, la
flûte chante le motif.

**Défaite** : la nappe s'assombrit, le koto rejoue lentement le motif puis la cadence, deux
cloches ; la dernière note rejoint le début.

Pour retoucher un morceau : modifier sa fonction dans `scripts/music.py`, puis
`python3 -I scripts/music.py <nom>`.
