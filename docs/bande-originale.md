# Bande originale de Cayenne

| Piste | Moment | Auteur | Tempo, durée |
| ----- | ------ | ------ | ------------ |
| `title` — « Quest for the Crystal Peak » | écran titre, interlude de l'Écho | Mothzr | ~128 BPM, 2 min 18 |
| `prologue` | toute la cinématique d'ouverture | Mothzr | ~153 BPM, 2 min 58 |
| `ambiance` — Brume et braises | les huit terres, toutes les vagues ; trois couches selon l'intensité du combat | `scripts/music.py` | 96 BPM, 2 min 40 en boucle |
| `gardien` | combats de gardiens ; une couche par phase | `scripts/music.py` | 150 BPM, 1 min 42 en boucle |
| `epices` | choix des épices entre deux vagues | `scripts/music.py` | 84 BPM, 1 min 09 en boucle |
| `defaite` — Braises éteintes | écran de défaite | `scripts/music.py` | 60 BPM, 40 s en boucle |

Les deux thèmes de Mothzr sont en mi mineur ; les quatre autres morceaux aussi, et partagent un
même motif de deux mesures (« le motif de Cayenne » : si, ré, mi, ré, si, la, sol, la, si), joué au
koto, au shakuhachi ou en onde carrée selon le morceau.

## Une musique qui suit le combat

L'ambiance et le gardien sont rendus **en couches** : une piste de base et des couches de même
longueur exacte, écrites sur le même tampon circulaire, dans les mêmes mesures et la même salle de
réverbération. Le jeu les fait partir au même instant et les superpose ; chacune a son gain.

| Fichier | Couche | Quand on l'entend | Contenu |
| ------- | ------ | ----------------- | ------- |
| `ambiance.ogg` | calme | toujours | nappes, battement de taiko, basse tenue, arpèges de console discrets, cloches, vent ; le koto et le shakuhachi se répondent sur le motif |
| `ambiance-combat.ogg` | combat | dès que le combat s'anime (intensité 0,05 → 0,5) | taiko, ka, grosse caisse, charleston, basse en croches ; un koto nerveux (le shakuhachi dans les passages phrygiens) qui répond au motif dans ses silences |
| `ambiance-tension.ogg` | tension | au plus fort (intensité 0,55 → 0,95) | charleston en doubles-croches, roulements de taiko, coups d'orchestre, l'onde carrée qui double le motif à l'octave, montées de souffle avant les sections |
| `gardien.ogg` | phase I | tout le combat | alarme, taiko et grosse caisse, basse en doubles-croches, riff de shamisen, le motif à l'onde carrée, respiration à demi-temps |
| `gardien-phase2.ogg` | phase II | à partir de la phase II | chœur, cuivres qui ponctuent les accords, seconde voix à la tierce, shakuhachi qui double |
| `gardien-phase3.ogg` | phase III | en phase III (avec la II) | grosse caisse et taiko en doubles-croches, charleston serré, coups d'orchestre, arpèges rapides, montées de souffle |

La couche calme se suffit à elle-même (c'est elle qu'on entend entre deux assauts) ; la phase I du
gardien aussi. Les couches ajoutées n'ont de sens que par-dessus.

**Niveaux** (RMS, à plein gain) : ambiance calme −21,7 dBFS, + combat −20,0, + tension −19,1 ;
gardien phase I −18,5, + II −16,5, + III −15,8. Le traitement de finition (coupe des infra-basses,
égalisation vers la couleur des thèmes de Mothzr, gain) est le même pour toutes les couches d'une
piste, mesuré sur le mélange de référence (calme + combat ; phase I) : leur somme reste celle d'un
seul morceau. Chaque fichier est limité en douceur pour lui-même et ne sature pas ; la somme des
trois couches du gardien dépasse un peu 1 en crête, ce qui ne gêne pas le moteur (calcul en
flottant, musique jouée à mi-gain).

**Taille** : les couches ajoutées sont encodées en Vorbis de qualité 3 (combat, phase II) ou 2
(tension, phase III), les pistes de base en qualité 4 : 10,3 Mo pour les six fichiers, 5,3 Mo de
plus qu'avant les couches.

### Dans le moteur (`src/core/audio.ts`)

- `audio.music('ambiance' | 'gardien' | …)` charge la piste et ses couches (`<piste>-<couche>.ogg`,
  déclarées dans `LAYERS`), les décode, puis les démarre toutes par `start(t)` au même instant du
  même `AudioContext`, en boucle sur le tampon entier : de même longueur, elles restent calées à
  l'échantillon près. Chaque couche a son `GainNode` ; toutes passent par le gain de la piste
  (fondu enchaîné entre pistes, ~1 s), la retenue des menus et le volume Musique des réglages.
- `audio.setIntensity(v)` — de 0 (calme) à 1 (combat chargé), à appeler à chaque image. Lissée
  (montée en ~0,6 s, descente en ~2,5 s), elle dose la couche combat (de 0,05 à 0,5) et la couche
  tension (de 0,55 à 0,95). Les autres pistes l'ignorent.
- `audio.setBossPhase(1 | 2 | 3)` — la couche de la phase II, puis celle de la phase III, entrent
  en fondu d'environ une seconde (et ressortent si la phase redescend). Le passage à une autre
  piste remet la phase à 1.
- `audio.musicState()` — pour les tests : piste qui joue, intensité lissée, phase, gain de chaque
  couche.
- Une couche absente, illisible ou d'une autre longueur que la base est ignorée : la piste joue
  sans elle. Pendant l'ambiance, la musique du gardien se décode en arrière-plan (sauf sur écran
  tactile) pour partir à l'heure. Les pistes décodées restent en mémoire dans la limite de
  360 Mo (240 Mo sur écran tactile) : une piste en trois couches de 2 min 40 occupe ~185 Mo à
  48 kHz.

## Ce que fait `scripts/music.py`

- **Instruments**, tous synthétisés : koto (synthèse modale d'une corde pincée), shakuhachi
  (attaque soufflée qui monte vers la note, vibrato tardif, souffle), taiko et « ka » (bord du
  tambour), grosse caisse, charleston de console, shaker, basse triangle, ondes carrées à bande
  limitée (arpèges et mélodies 16 bits), nappes désaccordées, cloches FM, chœur à formants,
  cuivres (dents de scie dont le timbre s'ouvre à l'attaque), coups d'orchestre, vent, montées de
  souffle (bruit rose dont la couleur monte vers l'aigu).
- **Écriture** : les lignes de basse avancent par degrés dans la gamme de chaque accord (mi
  mineur naturel, phrygien pour les passages tendus, mineur harmonique sur si majeur) ; un peu
  d'humanité dans le placement et l'intensité des notes.
- **Boucles sans couture** : la piste est un tampon circulaire, les notes et la réverbération qui
  débordent de la fin retombent sur le début.
- **Couches** : `Track(…, layers=(…))` et `with tr.layer(nom):` ; `master_layers` applique la même
  finition à toutes ; chaque couche est enregistrée à part.
- **Couleur** : chaque morceau est égalisé vers le spectre moyen des deux thèmes de Mothzr, puis
  amené à son niveau (l'ambiance et les épices un peu en retrait, pour laisser la place aux
  bruitages) et limité en douceur.

## Structure des morceaux

**Ambiance** : introduction (nappes, cloches, battement de taiko) ; la pulsation s'installe
(basse, arpèges discrets) et le koto pose le motif ; le shakuhachi répond ; une montée de tension
en mode phrygien ; une respiration où le koto égrène l'accord ; retour de la pulsation, seconde
tension où une onde carrée reprend le motif ; la fin rejoint l'introduction. Les couches combat
et tension suivent ce plan : à demi-temps dans l'introduction et la fin, plus serrées en mode
phrygien, des tambours bas pendant la respiration.

**Gardien** : alarme (roulement de taiko, coups d'orchestre mi–fa) ; trois sections — pulsation et
basse en doubles-croches avec le motif au premier plan ; le riff de shamisen retourné ; un ton plus
haut — puis une respiration à demi-temps avant la relance. Les phases du combat ne sont plus des
moments du morceau mais des couches qui s'y ajoutent, quelle que soit la section.

**Épices** : sol majeur balancé, koto en arpèges, piano de console sur les contretemps, shaker, la
flûte chante le motif.

**Défaite** : la nappe s'assombrit, le koto rejoue lentement le motif puis la cadence, deux
cloches ; la dernière note rejoint le début.

Pour retoucher un morceau : modifier sa fonction dans `scripts/music.py`, puis
`python3 -I scripts/music.py <nom>` (l'ambiance et le gardien écrivent aussi leurs couches). Le
script affiche, pour chaque fichier, sa longueur en échantillons, son niveau, sa crête et le
raccord de boucle, puis les mélanges que le jeu entend (base, base + couche…).
