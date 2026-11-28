# Bande originale de Cayenne — prompts Suno

Le thème de l'écran titre, **« Quest for the Crystal Peak »** (Mothzr), est en place. Mesuré :
2 min 18, autour de 128 BPM, probablement en mi mineur, son brillant (estimations
automatiques). Les prompts ci-dessous restent dans sa famille : jeu de rôle 16 bits / Game Boy
Advance, chiptune mêlé d'instruments japonais.

Pour chaque piste : **Style** dans le champ de style de Suno, **Structure** dans le champ des
paroles (avec le mode instrumental activé), **Titre** comme titre. Si Suno propose d'exclure des
styles : `vocals, singing, lyrics, EDM drop, dubstep, trap`. Pour garder le même son que le thème
titre, ajoute au début de chaque style les étiquettes que tu avais utilisées pour lui.

Chaque fichier se dépose dans `src/assets/music/` sous le nom indiqué (en `.ogg`, ou en `.wav` à
convertir) : le jeu l'utilise aussitôt. Les morceaux tournent en boucle ; une fin en fondu se
corrige à l'intégration.

## Indispensables

### 1. `prologue` — Le Jardin des Mille Épices
Style :
```
Instrumental video game soundtrack, 16-bit JRPG chiptune with traditional Japanese instruments, cinematic prologue, E minor, 76 BPM, starts gentle and warm with koto and soft shinobue flute over warm chip pads, darkens into ominous low taiko and dissonant strings, ends on a hopeful heroic rise with a bright square-wave lead, storytelling, emotional, Game Boy Advance era, no vocals
```
Structure :
```
[Instrumental]
[Intro: gentle koto]
[Verse: warm and peaceful]
[Bridge: ominous, darker]
[Final: hopeful heroic rise]
[End]
```

### 2. `foret` — Forêt de Jade (acte I)
```
Instrumental 16-bit JRPG exploration and battle theme, chiptune with koto, shinobue flute and light taiko, adventurous and bright, G major with E minor turns, 112 BPM, bouncy square-wave bass, sparkling arpeggios, firefly forest, first level energy, catchy melody, seamless loop, no fade-out, no vocals
```

### 3. `marais` — Marais des Kappa (acte II)
```
Instrumental 16-bit JRPG area theme, mysterious humid swamp, D minor, 92 BPM, plucked shamisen, wooden percussion, playful synth croaks, muddy pulse bass, rain ambience, mischievous but uneasy, chiptune with Japanese folk flavor, seamless loop, no fade-out, no vocals
```

### 4. `ruines` — Ruines Écarlates (acte III)
```
Instrumental 16-bit JRPG combat theme, haunted samurai ruins at sunset, A minor phrygian, 136 BPM, driving taiko drums, aggressive shamisen riffs, distorted square lead, ghostly choir pad, tense and martial, chiptune with Japanese instruments, seamless loop, no fade-out, no vocals
```

### 5. `jardin` — Jardin des Cerisiers (acte IV)
```
Instrumental 16-bit JRPG area theme, cherry blossom temple garden, D major with bittersweet minor moments, 104 BPM, koto and shakuhachi melody, music box and glockenspiel sparkles, soft chip bass, elegant and nostalgic, falling petals, light combat groove, seamless loop, no fade-out, no vocals
```

### 6. `cendre` — Désert de Cendre (acte V)
```
Instrumental 16-bit JRPG combat theme, burning ash desert, C minor, 140 BPM, heavy taiko and war drums, gritty saw bass, hot distorted chip lead, scorching and relentless, Japanese in-scale melody, embers and heat haze, seamless loop, no fade-out, no vocals
```

### 7. `cristal` — Cavernes de Cristal (acte VI)
```
Instrumental 16-bit JRPG dungeon theme, glittering crystal caves, B minor, 120 BPM, crystalline bell arpeggios, echoing koto, deep sub bass, cavernous reverb, wondrous and slightly dangerous, same family as the main title theme Quest for the Crystal Peak, chiptune with Japanese instruments, seamless loop, no fade-out, no vocals
```

### 8. `neige` — Pics Enneigés (acte VII)
```
Instrumental 16-bit JRPG mountain theme, snowy peaks and blizzard, E minor, 108 BPM, lonely shakuhachi lead, cold glockenspiel, airy choir pads, steady taiko march, epic and solemn, howling wind ambience, chiptune with Japanese instruments, seamless loop, no fade-out, no vocals
```

### 9. `neant` — Néant Épicé (acte VIII)
```
Instrumental 16-bit JRPG final area theme, eerie void eaten by a tasteless grey mist, F sharp minor, 144 BPM, dissonant detuned chip leads, reversed koto, glitchy arpeggios, pounding taiko, dark ambient drones, intense and unsettling, the last land before the end, seamless loop, no fade-out, no vocals
```

### 10. `gardien` — Combat de gardien
```
Instrumental 16-bit JRPG boss battle theme, E minor, 150 BPM, epic and furious, thundering taiko, fast shamisen and square-wave shred lead, orchestral hits, driving bass, quotes the main title melody, builds into a more intense final phase, chiptune with Japanese instruments, seamless loop, no fade-out, no vocals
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

## Recommandées

### 11. `epices` — Le Choix des Épices (cartes entre deux vagues)
```
Instrumental 16-bit JRPG rest and shop theme, calm and cozy, G major, 90 BPM, soft koto, warm chip electric piano, gentle shaker, mellow lofi groove, a breath between battles, inviting, seamless loop, no fade-out, no vocals
```

### 12. `defaite` — Braises éteintes (écran de défaite)
```
Instrumental 16-bit JRPG game over theme, short and melancholic, E minor, 66 BPM, solo koto and soft piano, fading embers, sad with a glimmer of hope at the end, minimal, about 45 seconds, no vocals
```

### 13. `echo` — L'Écho (interlude, quand le monde recommence)
```
Instrumental 16-bit JRPG interlude, ethereal and uncanny, the world reborn paler, B minor, 72 BPM, reversed pads, distant shakuhachi, music box playing a slowed fragment of the main theme, echoing bells, mysterious, no drums, no vocals
```
