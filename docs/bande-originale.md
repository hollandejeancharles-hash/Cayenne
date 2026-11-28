# Bande originale de Cayenne — prompts Suno

Choix retenu : une bande originale sobre. Le thème de l'écran titre, **« Quest for the Crystal
Peak »** (Mothzr), est en place (2 min 18, autour de 128 BPM, probablement en mi mineur, son
brillant — estimations automatiques). Il reste :

| Fichier | Rôle | Priorité |
| ------- | ---- | -------- |
| `ambiance.ogg` | toutes les terres, toutes les vagues | indispensable |
| `gardien.ogg` | combats de gardiens (sinon : musique de boss du pack) | recommandée |

Les fichiers se déposent dans `src/assets/music/` (en `.ogg`, ou en `.wav` à convertir) ; le jeu
les utilise aussitôt. Ils tournent en boucle : une fin en fondu se corrige à l'intégration.

Dans Suno : mode instrumental activé, le bloc **Style** dans le champ de style, la **Structure**
dans le champ des paroles. Si Suno le propose, exclure : `vocals, singing, lyrics, EDM drop,
dubstep, trap`. Pour garder le son du thème titre, ajouter au début du style les étiquettes qui
avaient servi pour lui. Viser 3 à 4 minutes (fonction « Extend » au besoin), sans conclusion.

## `ambiance` — Musique d'ambiance

On l'entend pendant des dizaines de minutes : peu de mélodie, une pulsation régulière, des
couleurs qui évoluent lentement, une tension discrète. Elle doit aller de la forêt au néant.

Style (version conseillée, posée) :
```
Instrumental atmospheric background music for a roguelite video game, 16-bit JRPG chiptune blended with traditional Japanese instruments, E minor, 100 BPM, steady low taiko pulse and soft muted kick, slow evolving warm pads, sparse koto and shakuhachi phrases, gentle arpeggiated chip synths, subtle tension, mysterious and adventurous, minimal melody so it never gets tiring, same sound palette as the main theme Quest for the Crystal Peak, long evolving piece, seamless loop, no fade-out, no ending, no vocals
```

Style (variante plus rythmée, si la première paraît trop calme en combat) :
```
Instrumental atmospheric combat background music for a roguelite video game, 16-bit JRPG chiptune blended with traditional Japanese instruments, E minor, 112 BPM, driving but understated groove, deep pulsing bass, tight taiko and hand percussion, shimmering chip arpeggios, distant koto and shinobue motifs, dark evolving pads, focused tension, minimal melody, same sound palette as the main theme Quest for the Crystal Peak, long evolving piece, seamless loop, no fade-out, no ending, no vocals
```

Structure :
```
[Instrumental]
[Intro: soft pads]
[Ambient pulse]
[Variation: sparse koto]
[Build: subtle tension]
[Breakdown: pads and bells]
[Ambient pulse]
[Loop]
```

## `gardien` — Combat de gardien (recommandée)

Le contraste avec l'ambiance fait monter l'enjeu ; elle s'intensifie comme les trois phases.

Style :
```
Instrumental 16-bit JRPG boss battle theme, same sound palette as the ambient track and the main theme Quest for the Crystal Peak, E minor, 150 BPM, epic and furious, thundering taiko, fast shamisen and square-wave lead, orchestral hits, driving bass, quotes the main title melody, builds into a more intense final phase, seamless loop, no fade-out, no vocals
```

Structure :
```
[Instrumental]
[Intro: warning]
[Phase I]
[Phase II: more intense]
[Phase III: furious climax]
[Loop]
```

## Plus tard, si l'envie vient

Le jeu sait aussi jouer, s'ils existent : `epices.ogg` (choix des épices entre deux vagues),
`defaite.ogg` (écran de défaite, aujourd'hui en silence), `echo.ogg` (interlude quand le monde
recommence) et un morceau propre à une terre (`foret`, `marais`, `ruines`, `jardin`, `cendre`,
`cristal`, `neige`, `neant`), qui passe alors avant l'ambiance.
