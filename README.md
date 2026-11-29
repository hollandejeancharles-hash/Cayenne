# Cayenne カイエン

Roguelite d'arène en pixel art, dans un monde procédural infini. Cayenne — cheveux verts,
yeux rouges, écharpe piment, une lame et deux pistolets akimbo — affronte des vagues de yōkai et de
créatures de vieux RPG japonais. Chaque vague vaincue propose trois cartes d'épices : une
statistique en plus ou un nouveau pouvoir.

Jouable au clavier/souris, à la manette (vibrations comprises) et au tactile. Un jeu Black Cloud
Studio, par Mothzr.

## L'histoire

Jadis, le Jardin des Mille Épices parfumait le monde, et neuf gardiens veillaient sur ses
saveurs. Puis vint **la Fadeur** : une brume sans goût, affamée de tout ce qui en a. Elle fit
des esprits des yōkai, et des gardiens ses chiens. Du Jardin, il ne resta qu'une graine de
piment ; il en naquit un garçon aux yeux de braise. Une vague vaincue, une épice rendue.

La première partie s'ouvre sur une **cinématique d'histoire** d'environ une minute, jouée par
le moteur du jeu lui-même à la manière d'une console de poche : plans qui glissent, boîte de
texte, transitions en mosaïque ou à l'iris, bulles d'émotion, arrêts sur image. Aucun portrait :
tout passe par les sprites. Elle finit sur un **générique façon ouverture d'anime** (45 s), monté
sur son propre thème et calé sur l'horloge de la musique, une coupe par mesure : le noir et deux
coups de taiko, la course à travers les terres sous « Black Cloud Studio » puis « Mothzr », les
huit gardiens en cartons nommés sur la montée, le refrain en action (lame, akimbo, esquive
parfaite, iaï, Ultime), le logo sur l'accord final. `Entrée`, clic ou toucher pour
avancer, `Échap` pour passer ; bouton « Histoire » de l'écran titre pour la revoir. En jeu,
chaque terre rappelle ce qu'elle a perdu.

Une fois les huit gardiens délivrés, Cayenne descend au **Cœur de la Fadeur**, une arène grise
où la Fadeur l'attend : trois phases qui rejouent en mieux les motifs des huit gardiens, et qui
boivent la couleur de l'image (chaque coup porté en rend un peu). Vaincue, elle rend ses
saveurs : épilogue au Jardin des Mille Épices, générique de fin, puis le choix de **continuer
dans l'Écho** (les terres recommencent, plus pâles et plus affamées) ou de revenir au Jardin ;
l'écran titre garde le compte des victoires et le meilleur temps.

Les **dialogues** se jouent face à face, comme dans Hades : le buste de Cayenne à gauche (douze
expressions), celui du gardien à droite, tourné vers lui ; celui qui se tait s'assombrit. Tous les
portraits sont en pixel art (`src/assets/portraits/`, 128 × 128), affichés à la taille des pixels
du jeu : `scripts/portraits.py` les ramène à une vraie grille et garde à Cayenne le même buste
d'une expression à l'autre. Chaque gardien échange avec lui à son arrivée, puis une fois délivré
— et ils se souviennent des rencontres précédentes : les répliques changent d'une partie à
l'autre.

## Jouer

```bash
npm install
npm run dev        # serveur local avec rechargement à chaud
```

| Action            | Clavier / souris            | Manette            | Tactile            |
| ----------------- | --------------------------- | ------------------ | ------------------ |
| Se déplacer       | ZQSD ou WASD, flèches       | stick gauche, croix | stick à gauche    |
| Viser             | souris                      | stick droit        | automatique        |
| Frapper (combo ×3)| clic gauche, `J`            | `X`, `L2`          | bouton Frappe      |
| Coup chargé       | maintenir clic gauche / `J`, relâcher | maintenir `X` | maintenir Frappe |
| Arme de tir (maintenir)| clic droit, `K`        | `R2`               | bouton Akimbo      |
| Rechargement parfait | chargeur vide : rappuyer sur Tirer dans la zone dorée | `R2` | bouton Akimbo |
| Tir secondaire    | `E`, `O`, clic molette      | `Y`                | bouton au kanji    |
| Ruée (invulnérable, deux charges)| `Espace`, `Maj`, `L` | `A`, `R1` | bouton Ruée     |
| Estocade          | frapper pendant la ruée     | idem               | Frappe pendant Ruée |
| Esquive parfaite  | ruée au moment où une attaque allait toucher | idem | idem       |
| Ultime (jauge pleine) | `F`, `I`                | `L1`               | bouton Ultime      |
| Choisir une carte | clic, `1` `2` `3`, `R` relance | croix + `A`, `Y` relance | toucher la carte |
| Pause · son       | `Échap` · `M`               | `Start`            | boutons du HUD     |
| Menus             | souris, `Tab`, flèches      | croix ou stick, `A` valider, `B` retour | toucher |
| Histoire, dialogues | `Entrée` avance, `Échap` passe | `A` avance, `Start` passe | toucher · « Passer » |

Les commandes ont leur écran (accueil et pause), avec un onglet par appareil. Un **entraînement**
(bouton « Entraînement » de l'écran titre, proposé aussi avant la toute première partie) les
enseigne un à un dans la Forêt de Jade, sur des bambous qui encaissent sans riposter et un champi
qui lance des orbes lentes : dix gestes, chacun validé par une action réussie, avec des consignes
écrites pour l'appareil en main (`src/game/dojo.ts`).

**Attaques ennemies, façon « bullet hell ».** Chaque espèce a sa signature de tir
(`src/game/patterns.ts`), en projectiles très lisibles, rangés en quatre familles : orbes
orange (lentes), traits cyan (rapides), grosses orbes violettes (qui éclatent en anneau) et
mines roses (elles s'arrêtent, clignotent, montrent leur cible puis foncent). Les motifs :
anneaux, anneaux qui tournent, spirales, éventails, rafales, murs avec une brèche à trouver,
sillages qui s'écartent d'une charge, et **ondes de choc** au sol — des anneaux rouges qu'on
franchit d'une ruée (c'est une esquive parfaite) ou par leur brèche. Les gardiens se battent en
**trois phases** (à deux tiers puis à un tiers de leur vie) ; chaque phase ajoute un motif
(rayons qui balaient, murs, mines, spirales) et densifie les autres. La densité monte avec les
vagues, et se règle : douce, normale ou intense.

**Peu d'ennemis, des motifs à apprendre.** Comme dans Returnal, la difficulté vient de ce que
chaque ennemi lance, pas de leur nombre : cinq ou six ennemis à la fois au début, douze au plus
tard dans la partie (`Director.cap`), un peu plus solides chacun, qui arrivent par petits groupes
d'un même côté. Ils attaquent **à tour de rôle** : deux à la fois au début, trois, puis quatre, et
un seul à côté d'un gardien (`Game.mayAttack`) ; les autres tournent autour en attendant. Personne
ne tire depuis l'extérieur de l'écran, et chaque attaque a une annonce d'au moins une demi-seconde.
Au corps à corps, une balle qui naît collée à Cayenne reste un fantôme inoffensif un court
instant (elle apparaît pâle), les éclats d'un coup qui touche plusieurs ennemis ne s'empilent plus,
et les lueurs s'effacent quand une menace est proche, pour qu'on lise toujours ce qui arrive.
Des **flèches au bord de l'écran** montrent chaque ennemi hors champ (dorées pour une élite,
grandes pour un gardien, battantes quand il annonce une attaque), et des chevrons les projectiles
qui foncent sur Cayenne depuis l'extérieur. À la défaite, l'écran nomme le **coup fatal** (qui, et
quoi : orbe, trait, onde de choc, rayon, contact…) avec le geste qui l'évite.

**Le kit de Cayenne, pensé pour ces salves.** Il garde toute sa vitesse en tirant aux akimbo
(presque toute aux kunaï ; les tromblons restent lourds) et les trois quarts pendant un coup
d'épée. Il a **deux ruées** dès le départ. La lame **pare** les petits projectiles (orbes,
traits) à l'instant du coup, et chaque projectile tranché nourrit l'Ultime ; grosses orbes et
mines lui résistent : on les esquive. **Rechargement parfait**, comme l'« Overload » de
Returnal : le chargeur vidé, une barre passe au-dessus de Cayenne ; un nouvel appui sur Tirer
quand le curseur traverse la zone dorée remplit le chargeur aussitôt et lance la **Surcharge**
(tirs +30 % de dégâts et 25 % plus rapides pendant 4 s). Un seul essai, sinon le rechargement
va à son terme. **Tir secondaire**, un par arme, sur quelques secondes de recharge : *lance de
braise* des akimbo (un trait de feu qui traverse tout, 7 s), *plomb incendiaire* des tromblons
(il explose au premier ennemi et laisse des flammes, 8 s), *éventail* de neuf kunaï (6 s). **Coup
chargé** : un appui donne un coup du combo ; tenir Frappe, le coup parti, arme la lame (Cayenne
ralentit, la lame s'illumine, un arc doré se referme à ses pieds) et relâcher une fois chargé
déclenche le coup de l'arme : *iaï* du katana (une coupe en ligne droite, Cayenne traverse),
*tourbillon* du naginata (tout autour), *fente du sol* du kanabō (la terre s'ouvre devant lui,
coup après coup). Environ trois fois un coup normal ; il perce l'armure, tranche tous les
projectiles sur son passage, grosses orbes et mines comprises, et nourrit l'Ultime. Un coup reçu
ou une ruée annule la charge.

**Choix en cours de partie.** Certaines cartes sont des **épices maudites** : un grand pouvoir
payé d'un défaut (Piment du Diable : +40 % de dégâts mais soins divisés par deux ; Graine Vorace :
graines ×1,5 mais ennemis plus solides…). Quand deux épices précises sont réunies, un **accord**
peut paraître (Orage Vert, Choc Thermique, Constellation, Fil Parfait, Feu d'Artifice). Entre
deux vagues, parfois, une **rencontre** : autel de la Fadeur (des PV contre une épice épique),
source claire, marchand ambulant (des relances contre un trésor), défi d'élite (une vague de
champions contre une légendaire). Après chaque gardien, on **choisit la terre suivante** parmi
deux, chacune avec sa bénédiction.

**Le Jardin, d'une partie à l'autre.** Chaque partie, même perdue, rapporte des **graines**
(vagues tenues, gardiens délivrés, ennemis vaincus). Au Jardin (écran titre) elles font pousser
des **racines** (bonus permanents : PV, dégâts, relances, Ultime de départ, cœurs plus
généreux), débloquent des **armes de départ** et **sèment de nouvelles épices** dans le tirage
(celles du coup chargé, du tir secondaire et du rechargement, et les accords). Le **carnet**
garde les épices goûtées, les créatures vaincues et les terres foulées ; chaque gardien déjà
vaincu s'y **rejoue en épreuve** : seul, à la force du premier gardien, avec ses armes, ses racines
et quatre épices au hasard, sans graines ni record — pour apprendre ses motifs.

**L'échelle de Scoville.** Une fois la Fadeur vaincue, l'onglet **Piquant** s'ouvre au Jardin
(et un raccourci sous les boutons de l'écran titre) : dix vrais piments, du Jalapeño au Carolina
Reaper, à activer avant une partie, chacun à un ou plusieurs rangs. Chaque rang vaut des
**degrés de piquant** (38 au plus) : ennemis plus rapides (Jalapeño), Ultime plus lent à charger
(Serrano), soins réduits (Tabasco), dégâts reçus plus forts (Rocoto), tirs ennemis plus rapides
(Piri-piri), ennemis plus solides (Scotch Bonnet), élites plus fréquentes (Bhut Jolokia), un
attaquant simultané de plus (Naga Viper), un ennemi de plus sur le terrain (Trinidad Scorpion),
gardiens plus coriaces dont la phase II vient plus tôt (Carolina Reaper). Chaque degré rapporte
**10 % de graines en plus**. Le total s'affiche au titre, dans le HUD et sur l'écran de fin ; le
plus fort piquant avec lequel la Fadeur a été vaincue est gardé (titre et carnet). Rien ne pique
pendant l'entraînement.

**Adrénaline.** Tous les trois ennemis abattus sans être touché, un niveau de plus, cinq au
plus (I dégâts, II cadence, III charge de l'Ultime, IV vitesse, V dégâts et critiques) ; tout
est perdu au premier coup reçu. Le portrait du HUD suit Cayenne : il grimace sous un coup, tient
bon à bout de forces sous 30 % de PV (cadre qui bat en rouge), crie pendant l'Ultime.

**Ultime — Mille Piments.** La jauge sous les PV se remplit en combattant (coups d'épée qui
portent, ennemis vaincus, esquives parfaites surtout). Pleine, elle se déclenche : l'image se
fige sur un carton illustré, puis pendant un peu plus de trois secondes le monde ralentit autour
de Cayenne, invulnérable ; son arme de tir se vide toute seule sur les ennemis proches, des
anneaux de feu l'entourent, et tout finit dans une grande déflagration. Elle revient environ
une fois par minute de combat ; trois épices la renforcent (Piment d'Espelette, Ras el-hanout,
Baie Rose).

**Arsenal.** Cayenne part avec sa lame et ses akimbo. À partir de la troisième vague, une carte
« Arme » se glisse parfois parmi les épices, et il y en a toujours une après un gardien : elle
remplace la lame ou l'arme de tir, les épices restent.

| Arme | Type | Jeu |
| ---- | ---- | --- |
| Lame de Cayenne | lame | trois coups rapides, le dernier balaie large |
| Naginata | lame | très longue allonge, le troisième coup tourne tout autour de lui |
| Kanabō | lame | lent ; chaque coup assomme, le troisième fend le sol autour de l'impact |
| Akimbo | tir | deux pistolets, tir rapide, douze balles |
| Tromblons | tir | gerbe de six plombs à bout portant, recul et repousse, quatre coups |
| Kunaï | tir | lames de jet qui filent loin et traversent trois ennemis, six en main |

**Réglages** (écran titre et pause) : volumes de la musique et des effets, secousses de
l'écran, vibrations de la manette, arrêts sur impact complets ou réduits, aide à la visée,
chiffres de dégâts, densité des projectiles. Ils sont gardés dans le navigateur. Une manette débranchée en pleine partie
met le jeu en pause.

Une ruée prise au moment où une balle, un rayon ou un coup allait toucher est une **esquive
parfaite** : le temps ralentit un instant, la ruée se recharge plus vite et le coup d'épée
suivant est une **riposte**, toujours critique. Les appuis sont gardés en mémoire un court
instant (ruée 0,16 s, frappe 0,2 s), y compris pendant les arrêts sur impact : un coup demandé
un peu tôt part dès que possible. La lame s'oriente vers l'ennemi le mieux placé devant
Cayenne et l'élan comble un petit écart ; un ennemi ordinaire touché vacille un instant
(son attaque en préparation est retardée, il ne blesse plus au contact), puis reprend pied.

La lame tranche aussi les projectiles ennemis, les herbes hautes, les pots et les caisses.
Les attaques ennemies sont toujours annoncées au sol (zone rouge) avant de frapper. Les
coffres des sanctuaires, ruines et campements s'ouvrent au contact.

## Commandes

```bash
npm run build         # vérifie les types puis construit dist/
npm run build:single  # + dist/cayenne.html : le jeu entier dans un seul fichier
npm test              # test de fumée dans Chromium sans écran (Playwright requis)
npm run sheet         # régénère docs/cayenne-sprites.png (après un build)

# Sprites de Cayenne, à partir de ses planches de dessins (art/cayenne/)
python3 -I scripts/hero-sprites.py

# Portraits en pixel art de Cayenne et des gardiens (art/cayenne/, art/gardiens/)
python3 -I scripts/portraits.py

# Illustrations en pied de Cayenne (art/cayenne/illustrations/) et fiche du personnage
python3 -I scripts/illustrations.py

# Ancienne cinématique vidéo (projet Remotion séparé ; le jeu ne la joue plus)
node scripts/cinematic-assets.cjs        # décors et sprites relevés dans le jeu (après un build)
cd cinematic && npm install
npm run studio        # aperçu interactif
npm run stills -- 150 990 1300           # images fixes de contrôle dans out/
npm run render        # rendu puis compression vers cinematic/out/intro.mp4 (ffmpeg requis)
npm run typecheck
```

## Ce que contient le jeu

- **Cayenne en sprites** : son corps vient de quinze planches de dessins. Trois d'origine
  (course de profil en huit images, poses debout de face, de dos et de ¾, l'épée puis les
  pistolets en main ; elles fixent la palette), et douze générées d'après elles : le ¾ dos, le
  profil debout (repos, élan, fente, recul), les courses de face, de dos, de ¾ et de ¾ dos en
  huit images, les fentes et le recul des autres vues, le coup lourd et la ruée dans les cinq
  vues, la chute et le bond de joie. `scripts/hero-sprites.py` les ramène à une vraie grille de pixels (couleur
  dominante par pixel, palette commune), les met à la même échelle, les recale, retire armes
  et bras (le jeu les anime), corrige l'écharpe vue de dos et en tire ce qui manque : la
  respiration, le clignement d'yeux, l'écharpe qui ondule, l'élan et le retour par petites
  retouches des dessins en haute définition ; et les fentes, en posant la tête du dessin
  debout sur le corps dessiné en fente, pour que chevelure et visage ne changent pas pendant
  un coup. La chute et le bond de joie sont une seule suite dessinée chacune : Cayenne se
  tourne vers nous pour tomber comme pour fêter une vague.
  L'épée, les pistolets et le fourreau sont redessinés d'après les planches et tournés
  sur 32 angles. En jeu (`src/game/hero.ts`), le bras tourne autour de l'épaule pendant un coup
  d'épée, le coude plie, et le corps accompagne la fente sans que la tête se déforme ; pistolets
  en main, les deux bras se tendent vers la cible et suivent la foulée, l'arme qui tire recule,
  et l'épée attend au fourreau, en travers du dos. Toutes les
  poses : [`docs/cayenne-sprites.png`](docs/cayenne-sprites.png) ; en mouvement :
  [`docs/cayenne-animations.gif`](docs/cayenne-animations.gif).
- **Une lame et des akimbo** : la lame au contact (combo de trois coups, estocade en ruée),
  deux pistolets à braises à distance. Tir maintenu, un canon après l'autre, chargeur de douze
  balles qui se regarnit seul ; chaque balle part de la bouche du pistolet qui tire. Trois
  épices les améliorent (chargeurs, balles ardentes, ricochet).
- **Illustrations en pied** dans la direction artistique des portraits (`scripts/illustrations.py`,
  fiche du personnage : [`docs/cayenne-fiche.png`](docs/cayenne-fiche.png)) : Cayenne en garde
  au carton-titre du prologue, au repos dans la pause et les réglages, à genoux à l'écran de
  défaite, akimbo au déclenchement de l'Ultime.
- **Écran d'accueil animé** (`src/game/attract.ts`) : Cayenne traverse les huit terres en
  courant, poursuivi par les yōkai du lieu ; il se retourne pour tirer, laisse approcher le plus
  pressé pour le trancher ou file d'une ruée, et toutes les vingt secondes la terre change.
- **Une histoire** : prologue et générique de début joués par le moteur, mémoire des huit
  terres, dialogues à portraits avec les neuf gardiens, dernier combat contre la Fadeur,
  épilogue et générique de fin, interlude de l'Écho (`src/game/story.ts`,
  `src/game/finale.ts`, `src/game/portrait.ts`).
- **Mise en scène** : caméra qui zoome et cadre (entrée d'un gardien, sa chute, mort de
  Cayenne, plans du prologue), bandes noires, image d'impact, lignes de vitesse, transitions
  en mosaïque, à l'iris ou à l'éclair, bulles d'émotion, arrêts sur image avec carton — et la
  couleur du monde, que la Fadeur délave à l'approche d'un gardien et qui revient d'un coup
  quand il est délivré.
- **Monde infini** : sol et décors sont déduits des coordonnées et de la graine de l'acte.
  Sanctuaires, ruines, cimetières, campements, cercles de pierres, bosquets, puits, jardins
  de pierres, autels et vergers apparaissent au fil de l'exploration.
- **Huit biomes**, un par acte — Forêt de Jade, Marais des Kappa, Ruines Écarlates, Jardin
  des Cerisiers, Désert de Cendre, Cavernes de Cristal, Pics Enneigés, Néant Épicé — chacun
  avec sa météo, sa musique et son bestiaire, puis des échos recolorés à l'infini.
- **38 espèces d'ennemis** pilotées par 19 comportements (bondisseur, nuée, piqué, chargeur,
  tireur d'élite, mortier, fouisseur, soigneur, invocateur…), chacune avec sa signature de tir,
  et **9 gardiens** animés, en trois phases — plus **la Fadeur**, le dernier.
- **Élites à variantes** (`src/game/elites.ts`) : chaque élite en porte une, deux à partir du
  troisième acte — Bouclier (un arc de lumière arrête les balles de face : on la contourne, ou on
  le brise d'un coup chargé ou d'un tir secondaire), Écho (chaque salve revient en miroir dans le
  même tour d'attaque), Rapide (images rémanentes), Lien (un fil lui fait partager les coups de
  son allié), Explosive (cercle annoncé puis anneau d'orbes à sa mort), Couveuse (une nichée
  éclot à mi-vie). Kanji et nom au-dessus d'elle, halo à sa couleur, une ligne à la première
  rencontre, et une page du Carnet qui se remplit quand on en vainc une.
- **Cartes procédurales** (`src/game/terrain.ts`) : des chemins sinueux bordés de lanternes
  relient des placettes ; chaque biome a ses bassins, creusés dans le sol (eau à nénuphars,
  glace à reflets, braises et failles aux veines lumineuses, cristal, cour dallée) et sa terre
  (herbe, cailloux, terre craquelée, dalles de roche, congères) ; la végétation se serre en
  fourrés et s'ouvre en clairières ; un pont de planches enjambe l'eau là où un chemin la
  traverse, des roseaux bordent les berges. Le sol vit : reflets qui glissent sur l'eau et la
  glace, veines de lave qui respirent et éclairent leurs abords, rides sous les pas, étincelles
  sur la braise, ronds de pluie dans le marais, traces de pas dans la neige et la cendre.
- **Effets** : arc d'épée en couches dont la traînée se résorbe vers la pointe, étincelles en
  traits dans le sens du coup, ennemis qui volent en éclats rebondissants, douilles qui
  roulent, souffle au sol, traits de vitesse et poussière en ruée, portails en tourbillon d'où
  les ennemis jaillissent, feuillages qui frissonnent et perdent leurs feuilles sous la lame.
  Les attaques ennemies s'annoncent par des zones au contour en pointillés qui défile (cônes,
  disques qui clignotent avant l'impact, couloirs de charge à chevrons) ; un gardien entre en
  soulevant la poussière, rougeoie en fureur et tombe dans une salve d'éclats.
- **Vagues qui évoluent** : chaque vague dévoile une espèce du biome et ajoute une mutation
  cumulative (Carapace, Vélocité, Frénésie, Champions…).
- **36 cartes d'épices** en quatre raretés, et **6 cartes « Arme »**.
- **Rendu « HD-2D »** : scène pixel art agrandie au pixel près, éclairée en haute résolution
  (lumières douces, ombres de nuages, rais de lumière, pluie, neige, pétales), puis un
  post-traitement WebGL2 (`src/core/post.ts`) :
  - les lumières fortes surexposent légèrement ce qu'elles touchent ;
  - bloom sur six niveaux, traînées anamorphiques horizontales, rais de lumière ;
  - étalonnage propre à chaque terre (ombres et hautes lumières teintées, saturation, contraste),
    courbe douce des hautes lumières, brume, vignette et grain ;
  - flou de bascule (« tilt-shift ») en haut et en bas de l'image ;
  - ondes de choc qui déforment l'image, chaleur qui ondule dans le Désert de Cendre,
    aberration chromatique et flou radial sur les gros impacts, ralenti froid et désaturé de
    l'esquive parfaite.
- **Effets haute définition** (`src/game/vfx.ts`) par-dessus le pixel art, tirés du Particle Pack
  de Kenney (CC0) : arcs de lame, étincelles étirées, éclairs de bouche, explosions (feu, fumée
  sombre, anneau, onde), âmes des ennemis vaincus, cercles magiques et colonne de lumière de
  l'Ultime, éclairs, soins, rayons des gardiens, halo des projectiles, lucioles et braises qui
  brillent vraiment. Réglage « Effets visuels » : Maximum, Équilibrés (sans traînées, rais ni flou
  de bascule, moins de particules) ou Légers (l'ancien assemblage Canvas 2D). Une machine qui peine
  passe d'elle-même en Équilibrés.

## Structure

```
src/core/      moteur : aléatoire et bruit, outils pixel art, chargement des planches,
               rendu, entrées, audio
src/game/      hero.ts (Cayenne : sprites du corps et armes en main), arsenal.ts (armes, Ultime),
               attract.ts (écran d'accueil), patterns.ts (motifs de tir des ennemis),
               portrait.ts (portraits et illustrations),
               story.ts (prologue, générique, dialogues, épilogue), finale.ts (Cœur de la Fadeur,
               victoire, bilan), scoville.ts (piments de l'échelle de Scoville), enemies.ts
               (bestiaire et comportements), elites.ts (variantes des élites), bosses.ts (gardiens),
               world.ts (biomes, chunks, lieux remarquables), terrain.ts (sol : chemins,
               bassins, textures), director.ts (vagues,
               mutations), upgrades.ts (cartes), game.ts (combat et cinématiques),
               render.ts (dessin d'une image), art.ts (icônes et décors lumineux)
src/ui/        HUD, bannières, cartes, écrans
src/assets/    planches de sprites, sprites et portraits de Cayenne, musiques et bruitages
               (voir CREDITS.md)
scripts/       extraction des assets, sprites et portraits de Cayenne, atlas des effets
               (vfx-atlas.py), build en un fichier, test de fumée, planche de sprites
art/           planches de dessins : sprites et portraits de Cayenne, portraits des gardiens
docs/          planche de sprites de Cayenne
cinematic/     ancienne cinématique vidéo, que le jeu ne joue plus : scènes Remotion (src/),
               décors, sprites et polices (public/)
```

Remotion est gratuit pour les particuliers et les petites équipes ; au-delà, il demande une
licence d'entreprise (voir [remotion.dev/license](https://www.remotion.dev/license)). Là où
Remotion ne peut pas télécharger son navigateur, indiquez-en un avec la variable `CHROME_PATH`.

Pour ajouter une carte : une entrée dans `UPGRADES` (`src/game/upgrades.ts`), puis son effet
dans `game.ts` via `this.lvl('identifiant')`. Pour un ennemi : une entrée dans `ENEMIES`
(`src/game/enemies.ts`) avec ses sprites et l'un des comportements existants, puis son nom
dans le `roster` d'un biome (`src/game/world.ts`). Pour un tableau d'histoire : une `Scene`
dans `opening()` (`src/game/story.ts`) — un biome, un texte, des figurants posés avec
`g.actor(...)`, éventuellement un `zoom`, un `gray` ou un dialogue (`talk`). Les échanges avec
les gardiens sont dans `TALKS`. Le générique ne porte que deux noms, `STUDIO` et `AUTHOR`, au même
endroit. Pour une arme : une entrée dans `MELEE` ou `RANGED` (`src/game/arsenal.ts`), son dessin
dans `scripts/hero-sprites.py`, son icône dans `src/game/art.ts` ; sa carte se crée seule.

## Langues

Le jeu existe en français et en anglais. La langue suit le navigateur (français s'il est réglé en
français, anglais sinon) ; elle se change dans les Réglages depuis l'écran titre (le jeu se
recharge), ou par l'adresse : `?lang=en`, `?lang=fr`. Chaque texte affiché est écrit
`T('français', 'English')` (`src/core/i18n.ts`), les deux versions côte à côte : pour ajouter un
texte, écrire les deux.

## Musique

| Piste | Moment | Auteur |
| ----- | ------ | ------ |
| `title` — « Quest for the Crystal Peak » | écran titre, générique de fin (et l'interlude de l'Écho) | Mothzr |
| `prologue` | prologue et épilogue | Mothzr |
| `generique` | générique de début (joué une fois, sans boucle) | `scripts/music.py` |
| `ambiance` (+ couches `combat`, `tension`) | les huit terres, toutes les vagues | `scripts/music.py` |
| `gardien` (+ couches `phase2`, `phase3`) | combats de gardiens | `scripts/music.py` |
| `epices` | choix des épices | `scripts/music.py` |
| `defaite` | écran de défaite | `scripts/music.py` |

`scripts/music.py` compose et synthétise ses morceaux sans échantillon : koto par synthèse
modale, shakuhachi soufflé, taiko, ondes de console à bande limitée, nappes, cloches FM, chœur à
formants, cuivres, réverbération par convolution. Tout est en mi mineur, comme les deux thèmes de
Mothzr, autour d'un même motif ; chaque morceau est une boucle sans couture, puis égalisé vers le
spectre moyen des thèmes de Mothzr pour en prendre la couleur.

**La musique suit le combat.** L'ambiance et le gardien sont rendus en couches de même longueur
exacte, écrites sur les mêmes mesures (`ambiance.ogg`, `ambiance-combat.ogg`,
`ambiance-tension.ogg` ; `gardien.ogg`, `gardien-phase2.ogg`, `gardien-phase3.ogg`). Le moteur les
démarre au même instant du même `AudioContext`, en boucle, chacune sur son gain, sous le fondu
enchaîné entre pistes et le volume Musique des réglages :

- `audio.setIntensity(v)` (0 calme → 1 combat chargé, à chaque image) : lissée (montée ~0,6 s,
  descente ~2,5 s), elle fait entrer la couche combat puis la couche tension de l'ambiance ;
- `audio.setBossPhase(1 | 2 | 3)` : la musique du gardien ajoute en fondu (~1 s) la couche de la
  phase II, puis celle de la phase III ;
- `audio.musicState()` : l'état courant (piste, intensité lissée, phase, gain des couches), pour
  les tests.

Une couche absente ou illisible est ignorée : la piste de base joue seule. Détails, niveaux et
contenu de chaque couche : [`docs/bande-originale.md`](docs/bande-originale.md).

```bash
python3 -I scripts/music.py              # les quatre morceaux et leurs couches → src/assets/music/*.ogg
python3 -I scripts/music.py gardien      # un seul (avec ses couches)
```

Une terre peut recevoir plus tard son propre morceau (`foret.ogg`, `marais.ogg`…), qui passe
alors avant l'ambiance (`src/core/audio.ts`, `trackFor`). Fichiers en Ogg Vorbis, joués en boucle
(qualité 4 pour les pistes de base, 2 ou 3 pour les couches ajoutées, 5 pour les autres).

## Sons

`scripts/sfx.py` fabrique tous les sons du jeu (`src/assets/sound/`), sans échantillon :

- **Combat** en couches, avec plusieurs variantes par son, tirées au hasard et légèrement
  désaccordées : la lame (souffle qui passe et chant de l'acier), le troisième coup (plus grave,
  un « whoomp »), l'estocade, le coup qui porte (claquement, corps, grain), le critique
  (rétro 16 bits : un choc de console et un petit « ti-ding » si–mi), l'ennemi
  qui vole en éclats, la parade, la ruée, les pistolets, les tromblons, les kunaï, les
  explosions, les ondes de choc, les rayons, l'esquive parfaite, l'Ultime ; le gong d'un gardien,
  les taiko d'une nouvelle vague, le koto d'une vague terminée. Les sons des ennemis
  et du décor sont placés à gauche ou à droite selon leur place à l'écran.
- **Pas de Cayenne** selon la matière sous ses pieds : herbe, terre, pierre, dalles, planches
  d'un pont, eau, boue, neige, cendre, glace, cristal, braises, néant.
- **Ambiances** : une nappe en boucle par terre (feuillage et insectes, pluie, vent qui siffle
  dans les ruines, brise et ruisseau, chaleur et crépitements, bourdon des cavernes, rafales,
  battements du néant) et des bruits ponctuels semés au hasard autour de Cayenne. Elle s'efface
  dans les menus ; son volume se règle à part (12 % par défaut : un fond discret).

```bash
python3 -I scripts/sfx.py                 # tous les sons
python3 -I scripts/sfx.py --only pas-     # seulement les pas (ou slash, amb-, evt-…)
```

## Assets et licences

Le générique du jeu ne crédite que le studio et l'auteur ; la liste complète des sources
reste ici et dans [CREDITS.md](CREDITS.md).

Créatures, décors, effets, musiques et bruitages : **Ninja Adventure Asset Pack** de Pixel-boy
et AAA, sous licence CC0. Détails et remerciements dans [CREDITS.md](CREDITS.md). Pour
régénérer les planches depuis le pack d'origine :

```bash
python3 -I scripts/extract-assets.py "<dossier du pack>" [dépôt pixel-boy/NinjaAdventure]
```
