# Gestion de propriété forestière — Chasse et travaux (version web)

Site accessible par lien, utilisable sur PC et téléphone, avec cartes IGN et satellite, tracé des parcelles numérotées, plans de battue détaillés (postes, mouvement de chaque traque, ligne des rabatteurs, parkings, accès, prélèvements par traque) et fiches imprimables pour les invités, ainsi que des cartes de chantier imprimables.

## Logo

Le logo retenu est « Chêne et bois » (une feuille de chêne et ses glands, entre deux bois de cerf). Il est dans `img/` : `logo-chene-complet.svg` (avec le texte, page de connexion), `logo-chene.svg` (marque seule, en-tête et icône des onglets), `icone-app.svg` et ses versions PNG (icône du téléphone). Le fichier `manifest.webmanifest` permet d'**ajouter le site à l'écran d'accueil** du téléphone (il s'ouvre alors comme une application, sur la page des battues). Les autres pistes étudiées, l'ancien logo « Les bois » et la version détaillée sans texte sont dans `logos/`. Dans le livret et la fiche de gestion, le bloc « En-tête » propose le logo comme ornement (choisi par défaut).

## Réutiliser des traques d'une journée à l'autre

Trois niveaux, du plus petit au plus grand :
- une **traque** : un passage, avec ses tracés, ses postes, ses parkings et ses accès ;
- un **modèle de battue** : un plan sans date regroupant une ou plusieurs traques, à garder ;
- une **battue** : une vraie journée, créée à partir d'un modèle, avec sa date, ses participants et ses prélèvements.

Pour combiner à volonté des traques faites à des moments différents, ouvre le plan d'une battue ou d'un modèle et clique sur **« Reprendre une traque déjà faite »** : la liste montre toutes les traques des autres modèles et battues (avec le nombre de postes), on en coche une ou plusieurs, et elles sont recopiées avec leurs tracés, postes, parkings, accès et équipe, sans les chasseurs. La copie est indépendante de l'original. Ctrl+Z annule la reprise. Page **Aide** du site : le mode d'emploi pas à pas.

Les postes sont toujours classés par leur numéro (Poste 1, 2, 3… 10, 11), pour que les numéros des marqueurs de la carte et du livret correspondent à leurs noms.

## Battues (page d'accueil)

La page Battues est le point central du site. Elle affiche en haut la prochaine battue (date, rendez-vous, responsable, participants, nombre de traques et de postes), avec les boutons "Plan de battue" et "Fiche à imprimer". En dessous : les modèles de battue, les battues à venir et les battues passées.

**Modèles.** Un modèle est une battue sans date, avec ses traques, ses tracés, ses postes, ses parkings, son lieu de rendez-vous et ses consignes. Deux façons d'en avoir un : "Nouveau modèle" (puis bouton "Plan" pour dessiner les traques), ou "Enregistrer comme modèle" sur une battue déjà préparée.

**Créer une battue.** "Nouvelle battue" (ou "Créer une battue" sur un modèle) : tu choisis le modèle et la date. Tout est recopié, puis la fiche s'ouvre pour choisir le responsable et cocher les participants de la journée. Les chasseurs affectés aux postes et les participants ne sont volontairement pas recopiés : ils changent d'une fois sur l'autre. Modifier une battue n'a jamais d'effet sur son modèle, et inversement.

## Plan de battue : une grande carte, trois étapes

Le bouton "Plan de battue" ouvre une grande carte pour toute la journée.

1. **Choisir un outil** : Point (poste, parking, accès, autre), Ligne (point par point), Courbe (lissée, elle passe par chaque point cliqué) ou Polygone (zone fermée).
2. **Dessiner** sur la carte. Double-clic, Entrée ou "Terminer" pour finir un tracé, Échap pour abandonner, "Annuler le dernier point" pour corriger. Pour un polygone, un clic sur le premier point ferme la zone.
3. **Décrire** ce qui vient d'être tracé : poste (avec le chasseur affecté), parking, accès, autre repère (mirador, point d'eau, maison… : son nom, facultatif, est écrit sur la carte), mouvement de la traque, ligne des rabatteurs, **sens de la battue** (flèche), autre tracé, zone de battue ou zone interdite de tir. Chaque élément est rattaché à une traque, colorée différemment sur la carte.

Un clic sur un élément déjà dessiné rouvre sa description, avec "Modifier la forme" (déplacer, ajouter ou retirer des points) et "Inverser le sens". Les points se déplacent aussi en les faisant glisser. "Enregistrer le plan" sauvegarde toutes les traques ; le site prévient si tu quittes la page avec des modifications non enregistrées. Les postes habituels du territoire se réutilisent grâce à la bibliothèque de postes, et les prélèvements se notent par traque dans le panneau de droite.

La courbe est une courbe lissée qui passe par les points cliqués (pas de poignées de Bézier à régler à la main).

## Impression : livret A4 plié et fiche de gestion A4

Deux boutons dans le plan de battue (et sur la page Battues) : **Livret A4 plié** et **Fiche de gestion**. Les cartons A5 ont été retirés : les anciens liens ouvrent le livret.

- **Livret A4 plié** : une feuille A4 en paysage, pliée en deux, pour les invités (voir plus bas).
- **Fiche de gestion** : A4 recto-verso. Par défaut, le recto porte le conducteur, le chef ou la cheffe de ligne et les véhicules de chaque traque (à saisir dans le plan, rubrique « Équipe de la traque »), puis un tableau unique « Postes et chasseurs » : une ligne par chasseur, une colonne par traque avec son numéro de poste (l'ancienne présentation, un tableau par traque, reste au choix). Le verso porte la grande carte et les cases à remplir (prélèvements par poste, heures des traques, incidents, signatures).

Pour imprimer : bouton « Imprimer », format A4, recto-verso, échelle 100 %, sans marges ni mise à l'échelle. Retournement sur le **bord long** pour les deux documents : l'intérieur du livret est tourné de 180° à l'impression pour sortir à l'endroit. Si l'imprimante retourne sur le bord court, le choisir au-dessus de l'aperçu du livret (réglage retenu sur l'appareil).

**Tout est modulable**, avec un aperçu à l'échelle réelle qui se met à jour en direct :
- chaque face est une liste de **blocs** (en-tête, informations pratiques, encart des numéros de poste, carte, règles de sécurité, instructions, notes, postes et chasseurs, équipes, tableaux de saisie, bilan, présence et émargement avec assurance, incidents, signatures, texte libre, espace) que l'on affiche ou masque (interrupteur), déplace en les glissant par leur poignée, y compris d'une page à l'autre, ajoute ou retire ; **un clic sur un bloc dans l'aperçu ouvre ses réglages** ;
- le panneau a deux onglets, **Contenu** (les blocs, page par page) et **Apparence** (couleurs, police, cadres) ; l'enregistrement, Annuler et Rétablir restent visibles en haut, les autres actions sont dans le menu « ⋯ » ;
- chaque bloc a ses réglages (titre, colonnes, **taille du texte** en points, vide = celle du document, hauteur des lignes, cases à cocher...), une largeur (pleine ou demi-largeur, deux blocs demi-largeur se placent côte à côte) et une hauteur (selon le contenu, place restante ou fixe en mm) ;
- deux mises en page fournies pour le livret : la standard et le **style Registre** (titres en marge, police EB Garamond fournie, ivoire et vert profond, cartes teintées en couverture) ;
- l'apparence se règle globalement : **11 palettes** (Registre, Sologne, Brique de Sologne, Étang, Bruyère, Chêne, Forêt profonde, Ardoise, Rouge vénerie, Noir et blanc, et **Personnalisée** où l'on choisit trois couleurs), **8 polices** (EB Garamond est fournie, les autres dépendent de l'appareil qui imprime), taille du texte, marges, **cadre** (double filet, simple, épais, pointillé, aucun), **titres de section** (soulignés, bandeau coloré, pastille, barre à gauche, majuscules ou casse normale), **tableaux** (grille, lignes horizontales, zébré, sans bordures), **coins** (arrondis, droits, très arrondis) et **fond** du papier (blanc, crème, vert ou gris très pâle) ;
- l'**en-tête** a 5 styles (bandeau, double filet, centré, encadré, minimal), 4 ornements (feuille de chêne, gland, tête de cerf, cor de chasse) et une taille de titre réglable ;
- le texte libre accepte `{date}`, `{secteur}`, `{rdv_lieu}`, `{rdv_heure}`, `{responsable}`, `{nb_traques}` ;
- un cadre rouge et un message signalent quand une face dépasse la page (le bas serait coupé) ;
- les mises en page se **nomment et s'enregistrent** (« Enregistrer sous… »), se rouvrent et se suppriment. Le travail en cours est aussi gardé dans le navigateur.

## Gibier par catégorie : plan de chasse, prélèvements et autres espèces

Le plan de chasse de la saison et les prélèvements se notent **par catégorie** : Chevreuil, Cerf -8, Cerf +8, Biche, Jeune. Le « réalisé » de chaque attribution se calcule sur sa catégorie. Les anciennes lignes saisies par espèce restent lisibles. Avec « Gérer le gibier et les sonneries » (page Chasse, onglet Plan de chasse, ou fiche d'une battue), on ajoute en un clic une **autre espèce** (sanglier, daim, renard, lièvre, faisan, perdrix, lapin, pigeon ramier, corneille, pie, ragondin, blaireau, mouflon, chamois) ou une catégorie de son choix, on règle la sonnerie, on réordonne et on supprime.

## Plan de chasse du jour et sonneries

Dans la fiche d'une battue (ou d'un modèle), la rubrique **Plan de chasse du jour** liste les catégories de gibier : on coche celles qui peuvent être tirées ce jour-là, avec le **nombre d'animaux à tirer** (facultatif). La ligne **Chevreuil** propose de préciser chevreuil, chevrette ou chevrillard (aucune case cochée : la ligne affiche « Chevreuil »).

La liste des catégories et leur **sonnerie** sont communes à toutes les battues et se modifient avec « Gérer le gibier et les sonneries » : nom, sonnerie (texte libre), choix possibles (séparés par des virgules), ordre, ajout et suppression. La liste de départ est : Chevreuil (2), Cerf -8 (6), Cerf +8 (6), Biche (4), Jeune (3). Le bloc « Plan de chasse du jour » du livret et de la fiche affiche les catégories cochées avec la colonne **« À tirer »** (le nombre d'animaux) et la sonnerie en gros ; il peut ajouter une colonne « prélevé » à remplir. **La sonnerie est facultative** : un animal sans sonnerie affiche un tiret, et si aucune ligne n'a de sonnerie la colonne disparaît (réglable : automatique, toujours, jamais). Le plan du jour se recopie avec les modèles de battue.

## Plusieurs cartes et cadrage

Un bloc **Carte** peut être ajouté autant de fois que nécessaire (par exemple une carte par groupe de traques éloignées). Chaque carte a :
- ses **traques affichées** (aucune case cochée : toutes), avec sa propre légende ;
- son **fond** : plan IGN, photo aérienne, ou aucun (tracés seuls) ;
- son **cadrage** : « Cadrer » rend la carte déplaçable et zoomable dans l'aperçu (souris, molette ou doigt), « Figer le cadrage » verrouille la vue et l'enregistre dans la mise en page, « Automatique » revient au cadrage sur les traques. Le cadrage fixe est mémorisé en centre et niveau de zoom : si tu changes la taille du bloc, la zone visible change un peu.

## Saisie rapide des prélèvements (téléphone)

Le bouton **Saisie rapide** (sur la prochaine battue, dans la liste des battues et dans le plan) ouvre une page pensée pour le téléphone, au poste ou au rendez-vous de midi :

1. **Où ?** : on touche la traque, puis le poste (le chasseur affecté à ce poste est repris automatiquement) ou « Sans poste ». Le choix est retenu d'un animal à l'autre.
2. **Quel animal ?** : de gros boutons, un par catégorie autorisée ce jour-là (cochée dans la fiche de la battue), avec la sonnerie et le compte (« 1 / 2 »). Un appui = un animal. Le bouton passe à l'orange quand le nombre à tirer est atteint et au rouge quand il est dépassé. Le reste du gibier est rangé sous « Autre gibier ». Si une ligne propose plusieurs précisions (chevreuil, chevrette), un choix est demandé.
3. Un message confirme l'enregistrement avec **Annuler** (retire l'animal) et **Détails** (sexe, poids, chasseur, précision). Les derniers animaux enregistrés et le bilan de la journée (pris, autorisé, total) sont en dessous, avec modification et suppression.

Chaque prélèvement garde la date et la saison de la battue, la traque, le nom du poste, le chasseur et l'heure de saisie ; ils apparaissent dans l'onglet Prélèvements de la page Chasse et alimentent le « réalisé » du plan de chasse.

**Sans réseau** : la saisie continue. Les animaux sont gardés dans une file d'attente sur l'appareil (« en attente » dans la liste, « Hors ligne » en haut), puis envoyés automatiquement au retour du réseau, avec leur heure d'origine et sans doublon. Pour que la page s'ouvre sans réseau, il faut l'avoir ouverte une fois avec du réseau avant de partir (le site garde alors une copie de la battue). Sans réseau, on ne peut ni modifier ni supprimer un prélèvement déjà envoyé. La file d'attente est propre à l'appareil : si le navigateur efface ses données avant l'envoi, ce qui était en attente est perdu.

## Échange d'une battue entre deux appareils (lien, sans Supabase)

Quand le téléphone et le PC ne partagent pas de base commune (mode démonstration), on peut faire passer ce qui a été noté au poste vers le PC :

1. **Sur le téléphone**, dans la saisie rapide, « Créer le lien d'échange » : un lien contenant la battue et ses prélèvements (y compris ceux encore « en attente » de réseau). On peut y inclure aussi le plan (traques, tracés, postes) : le lien est alors beaucoup plus long. Boutons : Partager (si le téléphone le propose), Copier le lien, Enregistrer un fichier.
2. **Envoie le lien** par message ou courriel (ou le fichier).
3. **Sur le PC**, ouvre le lien (ou « Importer d'un autre appareil » sur la page Battues, où l'on peut coller le lien, un code ou choisir un fichier). Un **aperçu** montre ce qui serait ajouté ; rien n'est écrit avant « Importer ». Si le lien est ouvert avant la connexion, il est repris juste après.

La fusion ajoute seulement les prélèvements inconnus (chacun garde son identifiant : réimporter le même lien ne crée aucun doublon) et rattache chaque animal à la bonne traque, au bon poste et au bon chasseur. Le plan n'est remplacé que si la case est cochée. La partie `#` du lien ne part jamais vers un serveur : les données ne transitent que par votre message.

À savoir :
- Le lien ne **transmet pas les suppressions** : un prélèvement supprimé sur le téléphone reste sur le PC s'il y avait déjà été importé.
- Le téléphone doit être **parti d'une copie des données du PC** (page Sauvegarde : télécharger sur le PC, rouvrir sur le téléphone), sinon les identifiants diffèrent. À défaut, le PC retrouve les catégories et les chasseurs par leur nom, et propose de fusionner une battue de même date et de même secteur, mais deux battues créées séparément resteront deux battues si leur date ou leur secteur diffère.
- Un lien trop long (plus de 6000 caractères) peut être coupé par certaines messageries : utilise alors « Enregistrer un fichier ».
- C'est un échange manuel, dans un sens à la fois, pas une synchronisation. Dès que le site est branché sur Supabase (voir plus haut), plus besoin de lien : les deux appareils lisent la même base.

## Annuler et rétablir (Ctrl+Z)

Dans le **plan de battue** et dans la **page d'impression**, Ctrl+Z annule la dernière action et Ctrl+Y (ou Ctrl+Maj+Z) la rétablit ; les boutons « ↶ Annuler » et « ↷ Rétablir » font la même chose. Dans le plan, cela couvre : tracés, suppressions, déplacement d'un point, d'un poste ou d'une poignée, changement de chasseur, ajout et suppression d'une traque, nom, parcelle, équipe et notes d'une traque, réouverture d'une version. Pendant un tracé, Ctrl+Z retire le dernier point posé. Les frappes successives dans un champ ne comptent que pour une action. Dans un champ de saisie, Ctrl+Z reste l'annulation de frappe du navigateur. Ctrl+Z ne fait rien tant qu'une fenêtre est ouverte.

La suppression d'une traque n'est effective en base qu'à « Enregistrer le plan » : on peut donc la défaire par Ctrl+Z jusque-là. Après un enregistrement, on peut encore annuler : la modification est alors à enregistrer de nouveau. L'historique est celui de la page ouverte (100 actions) : il disparaît quand on la quitte.

## Protections à l'enregistrement et lien sans réseau

- **Une coupure pendant « Enregistrer le plan » n'efface rien** : les postes sont mis à jour et ajoutés avant que les anciens ne soient retirés. Le site annonce l'échec, on réessaie.
- **Deux appareils** : si le plan a été modifié ailleurs depuis son ouverture, le site prévient avant d'écraser. L'autre version est gardée dans « Versions ».
- **Lien des chasseurs en forêt** : après une première ouverture avec du réseau, le lien s'ouvre sans réseau, avec la date de la copie affichée. Seules les parties de carte déjà regardées sont disponibles.

## Démonstration pour les futurs clients

La page `demo.html` (https://pat-guy.github.io/propriete/demo.html) présente un domaine fictif complet : deux traques, douze postes, chasseurs inventés, livret, fiche et lien invité. Elle ne lit ni n'écrit rien dans la vraie base, et ce qu'elle garde sur l'appareil est rangé à part. « Quitter » revient au vrai site. Les données sont dans `donneesVitrine()` (js/mode-demo.js) ; la date de la battue se renouvelle toute seule.

## Chasse, parcelles et travaux reliés

`js/suivi.js` relie les pages entre elles :

- Avant une battue, la page Battues signale un chantier prévu ou en cours ce jour-là sur une parcelle chassée, les assurances périmées à cette date et les permis non validés pour la saison (si au moins un chasseur est validé). La parcelle est celle notée sur la traque, ou celle que touchent ses postes et ses tracés. Un chantier sans parcelle, sans point sur la carte ou planifié sans date de début n'est pas signalé.
- La fiche d'une parcelle montre ses travaux et ses battues. Sa « prochaine intervention » est rappelée 60 jours avant, et devient un chantier en un clic.
- La page Travaux place les retards en tête et totalise les coûts, les recettes de bois et le résultat par année.

Bracelet, validation du permis, vente de bois et prochaine intervention demandent d'avoir relancé `schema.sql` ; sans cela, ces champs restent cachés et le reste fonctionne.

## Bilan de saison

Page Chasse, onglet « Bilan de saison » : plan de chasse (attribution, prélevé, reste), journées passées et participation de chaque chasseur. « Imprimer » sort le bilan seul. « Exporter pour Excel » télécharge un fichier CSV, une ligne par animal prélevé.

## Mon domaine (nom et blason)

Page « Mon domaine » (bouton en haut à droite) : le nom et le blason remplacent le logo du site sur le livret, la fiche de gestion et le lien des chasseurs. Pour le lien, `schema.sql` doit avoir été relancé (fonction `identite_par_jeton`).

## Sécurité des pages

- Chaque page porte une règle `Content-Security-Policy` : seuls les scripts du site s'exécutent, et les données ne partent que vers la base Supabase et les services de l'IGN et des communes. **Changer de projet Supabase demande donc de remplacer son adresse dans `js/config.js` et dans l'en-tête de toutes les pages HTML.**
- Pas de `onclick="…"` ni de `<script>` écrit dans une page : le navigateur les refuserait. Un bouton porte `data-clic="maFonction('valeur')"` (voir `js/actions.js`).
- Tout texte saisi passe par `echapper()` avant d'entrer dans du HTML. `tests/securite.js` remplit la base de textes piégés et parcourt les pages.
- Leaflet, Leaflet.draw et Supabase sont dans `bibliotheques/`, à une version fixe. Pour les mettre à jour, remplacer les fichiers par ceux du paquet npm.
- `_headers` ne sert que chez Cloudflare.

## Hébergement chez Cloudflare

`wrangler.jsonc` contient tout : le nom du projet (`foret-et-chasse`, à garder identique dans Cloudflare), le dossier publié et l'adresse des pages. `outils/preparer-publication.sh` ne publie que les fichiers du site ; `schema.sql`, les tests et ce fichier restent privés. Une nouvelle page à la racine est prise d'office, un nouveau dossier doit être ajouté au script.

## Sauvegarde automatique

`.github/workflows/sauvegarde.yml` copie la base chaque nuit et garde chaque copie 30 jours (GitHub, onglet Actions, « Sauvegarde de la base », puis Artifacts). Le fichier s'ouvre dans la page Sauvegarde du site. Conditions : dépôt **privé** (sinon rien n'est copié) et secret `MOT_DE_PASSE_SITE`, à changer en même temps que le mot de passe du site.

## Habillage

`css/style.css` pose la structure, `css/terrain.css` l'habillage « Terrain » (chargé en dernier). Polices Barlow dans `css/polices/`, licence OFL. Le nom et le blason de « Mon domaine » s'affichent en tête des pages.

## Sauvegarde et versions

**Sauvegarde complète** (page Sauvegarde) : un bouton télécharge un fichier avec toutes les données (parcelles, chasseurs, battues, modèles, plans, prélèvements, chantiers...). Les documents déposés ne sont pas inclus. Le site rappelle de sauvegarder si la dernière date de plus de 30 jours. Pour rouvrir un fichier :
- "Ajouter ce qui manque" : les données actuelles ne sont pas touchées, seuls les éléments absents sont ajoutés (on peut le refaire sans créer de doublons) ;
- "Tout remplacer" : les données actuelles sont effacées puis remplacées par celles du fichier. Une copie de sécurité de l'état d'avant est téléchargée automatiquement avant l'effacement.
Le fichier peut aussi servir à déplacer les données d'un projet Supabase à un autre, ou du mode démonstration vers un vrai projet.

**Versions d'un plan** (bouton "Versions" dans le plan de battue) : "Enregistrer une version" garde l'état actuel de l'éditeur, même non enregistré. "Rouvrir" remplace le contenu de l'éditeur par cette version (l'état précédent est gardé automatiquement dans une version "Avant réouverture") ; rien n'est modifié en base tant que tu ne cliques pas sur "Enregistrer le plan". Les traques de même numéro gardent leurs prélèvements.

## Ajouter une parcelle par sa référence cadastrale

Sur la page Parcelles, "Ajouter par référence cadastrale" : tape la commune (choisis-la dans la liste), la section (ex : AB) et le numéro (ex : 12). Le contour officiel et la surface sont récupérés automatiquement auprès du cadastre IGN (gratuit, internet nécessaire), puis la fiche s'ouvre pré-remplie pour que tu choisisses le nom d'usage, la commune, etc. Le champ "préfixe" ne sert que dans les communes fusionnées, où un même numéro peut exister deux fois. Si une parcelle est composée de plusieurs morceaux séparés, seul le plus grand est repris.

## Modifier le contour d'une parcelle

Sélectionne la parcelle dans la liste, clique sur "Modifier le contour", déplace les points blancs sur la carte, puis "Valider le contour" (ou "Annuler").

## Utilisation hors ligne (en forêt)

Après une première visite avec du réseau, le site s'ouvre sans connexion. Pour avoir aussi les fonds de carte : sur la page Parcelles, zoome sur le secteur concerné puis clique sur "Télécharger cette zone hors ligne" (plan et photo aérienne). Ce qui fonctionne sans réseau : ouvrir les pages déjà visitées, consulter les cartes de la zone téléchargée et les dernières données chargées. Ce qui ne fonctionne pas : toute modification (ajout, changement, suppression) et l'ouverture d'une page jamais visitée. Faire cette préparation la veille, avec du réseau, sur le téléphone qui sera utilisé. À la déconnexion, les données mises en cache sont effacées.

## Mode démonstration

Le site fonctionne immédiatement sans aucune configuration : tant que `js/config.js` contient encore les valeurs par défaut, l'application bascule sur un mode démonstration qui stocke les données dans le navigateur. Identifiant : `demo@foret.local`, mot de passe `demo`. Pratique pour prendre en main l'application avant de créer le vrai projet, mais les données ne sont pas partagées entre appareils dans ce mode, et disparaissent si tu vides les données du navigateur.

Pour un usage réel (accès partagé, multi-appareils), il faut créer un projet Supabase (gratuit) et publier le site. Voici comment, étape par étape.

## Terrain, gestion du domaine et papiers de chasse

- `pages/equipements.html` : équipements sur la carte, avec état, vérification, prochaine action et photos réduites à 1280 px. Un poste à moins de 15 m d'un mirador abîmé est signalé (`js/registre.js`).
- Saisie rapide : animaux marqués (tombé, récupéré, blessé, non retrouvé), gardés sur l'appareil sans réseau. Table `animaux`, distincte des prélèvements.
- `pages/gestion.html` : échéances des douze mois, baux, documents et bilan annuel. Les fichiers sont gardés dans la base (`documents_contenu`) : ils partent dans la sauvegarde et prennent sur les 500 Mo de l'offre gratuite.
- Chasse : consignes signées par saison, rappel de déclaration au délai saisi par le propriétaire.

Ces écrans restent cachés, ou affichent un message, tant que `schema.sql` n'a pas été relancé.

## Cadastre

Case « Cadastre » sur les cartes (Parcellaire Express de l'IGN, `js/fonds-carte.js`). Page Parcelles, « Choisir sur le cadastre » (`js/cadastre.js`) : les parcelles touchées sont réunies en un contour avec `bibliotheques/polygon-clipping` (MIT), puis enregistrées comme parcelle, avec ou sans battue à la suite. Les blocs séparés de moins de 30 m (chemin, allée) sont reliés en un seul contour ; la surface reste celle du cadastre choisi. Au-delà, une parcelle par bloc.

## Étape 1 — Créer le projet Supabase

1. Va sur [supabase.com](https://supabase.com) et crée un compte gratuit.
2. Crée un nouveau projet (choisis une région proche, Europe par exemple). Note le mot de passe de base de données que Supabase te propose, au cas où.
3. Attends une minute ou deux que le projet soit prêt.

## Étape 2 — Créer les tables

1. Dans le menu de gauche, ouvre **SQL Editor**.
2. Ouvre le fichier `schema.sql` de ce projet, copie tout son contenu, colle-le dans l'éditeur SQL de Supabase.
3. Clique sur **Run**. Toutes les tables, les règles d'accès et les espèces de gibier de référence sont créées en une fois.

## Étape 3 — Créer le compte partagé

L'application utilise un seul identifiant/mot de passe pour toute l'association (gestionnaire, chasseurs, bûcherons s'y connectent tous avec les mêmes identifiants).

1. Dans le menu de gauche, ouvre **Authentication → Users**.
2. Clique sur **Add user → Create new user**.
3. Renseigne un email (peut être fictif, par exemple `chasse@tonassociation.fr`) et un mot de passe. Décoche l'envoi d'email de confirmation si l'option apparaît, ou coche directement "Auto Confirm User".
4. C'est cet email et ce mot de passe que tu communiques à tout le monde.

**Important : interdis ensuite les inscriptions.** Dans Authentication, réglages de connexion (Sign In / Providers), désactive **"Allow new users to sign up"**. Sans cela, n'importe qui peut créer un compte avec la clé publique du site, devenir "connecté" et donc tout lire et tout modifier : la protection de ce site repose sur le fait que seul le compte partagé existe.

## Étape 4 — Récupérer les clés et configurer le site

1. Dans le menu de gauche, ouvre **Project Settings → API**.
2. Copie la valeur **Project URL**.
3. Copie la valeur **anon public** (la clé publique, pas la clé `service_role` qui elle doit rester secrète).
4. Ouvre le fichier `js/config.js` de ce projet et remplace les deux valeurs par défaut par celles-ci. Mets aussi `CONFIG_COMPTE_EMAIL` à l'adresse choisie à l'étape 3 : l'écran de connexion ne demande alors plus qu'un mot de passe.

Ces deux valeurs ne sont pas secrètes au sens strict : elles seront visibles par quiconque regarde le code source du site. C'est normal, c'est comme ça que Supabase fonctionne. La vraie protection vient des règles d'accès créées à l'étape 2, qui exigent d'être connecté avec le compte partagé pour lire ou modifier quoi que ce soit.

## Étape 5 — Publier sur GitHub Pages

1. Crée un dépôt GitHub (public ou privé, les deux fonctionnent avec GitHub Pages si ton compte le permet).
2. Mets-y tout le contenu de ce dossier (`index.html`, `css/`, `js/`, `pages/`, etc., y compris `js/config.js` une fois rempli).
3. Dans le dépôt GitHub, va dans **Settings → Pages**.
4. Dans "Build and deployment", choisis **Deploy from a branch**, branche `main`, dossier `/ (root)`.
5. Attends une minute, GitHub affiche le lien du site (de la forme `https://tonpseudo.github.io/nomdudepot/`).

C'est ce lien que tu partages. Il s'ouvre sur PC comme sur téléphone, pas d'installation nécessaire.

## À savoir pour l'usage courant

Le projet Supabase gratuit se met en pause automatiquement après une semaine complète sans aucune activité. Les données ne sont jamais perdues, mais le site renvoie une erreur de connexion tant que le projet n'est pas relancé : il suffit alors de se reconnecter une fois au tableau de bord Supabase, où un bouton permet de le réveiller. En pleine saison de chasse ou de travaux, ça n'arrive pas ; ça peut arriver en période creuse.

Les fonds de carte (plan IGN et photo aérienne) viennent du service public gratuit de l'IGN (data.geopf.fr). Ils nécessitent une connexion internet à chaque consultation de carte ; si la connexion manque, le reste du site continue de fonctionner normalement, seule la carte affiche un message.

## Mettre à jour le site après une modification

Si tu me redemandes des modifications plus tard, je republierai les fichiers modifiés. Il te suffira de les remettre dans ton dépôt GitHub (remplacer les fichiers, puis valider/"commit") ; GitHub Pages republie automatiquement le site en une minute ou deux.

Si une mise à jour ajoute de nouvelles tables (c'est le cas pour les plans de battue détaillés), il faut aussi recopier le contenu de `schema.sql` dans l'éditeur SQL de Supabase et cliquer "Run" une nouvelle fois : le script est rejouable sans danger, il ne touche pas aux données déjà présentes et ajoute seulement ce qui manque.

C'est aussi vrai pour une nouvelle règle sur des tables existantes (par exemple l'interdiction des catégories de gibier en double, ajoutée en décembre) : recopie et relance `schema.sql` à chaque mise à jour du site pour que la base suive.

## Limites connues de cette version

- Impression : la mise en page d'impression dépend du navigateur utilisé. Le rendu est optimisé pour Chrome et Firefox ; teste une impression avant un usage en situation réelle.
- Hors ligne : voir la section dédiée ci-dessus. Les modifications saisies sans réseau ne sont pas enregistrées, elles sont refusées avec un message.
- Un seul niveau d'accès (compte partagé unique) : pas de distinction entre ce qu'un gestionnaire et un simple chasseur peuvent faire.
- Pas d'export PDF autre que l'impression navigateur (Fichier → Imprimer → Enregistrer en PDF fonctionne très bien en pratique).

## Poste mouvant, rapproché, plusieurs conducteurs

Chaque objet de la carte a son propre figuré : poste fixe en rond numéroté, poste mouvant en trait orange pointillé avec badge carré M1, M2…, parking en carré bleu P, accès en losange, zone de rapproché en polygone orange pointillé. Les noms des postes ne sont plus affichés en permanence (survol seulement). Une traque accepte plusieurs conducteurs et plusieurs véhicules. Pour une journée à plusieurs traques, la fiche de gestion passe automatiquement en 3 colonnes compactes.

Signaux au cor (départ 1 coup long, arrêt temporaire 2 coups longs facultatif, fin 3 coups longs) : bloc « Signaux » du livret. Véhicules : chaque véhicule d'une traque peut porter les postes qu'il dépose, affichés dans le tableau des équipes. Les règles de sécurité types sont celles de la Sologne ; à faire valider par la fédération de chasse du département (schéma départemental de gestion cynégétique).

## Livret A4 plié

Document pour les invités (bouton « Livret A4 plié ») : une feuille A4 en paysage, imprimée recto-verso, puis pliée en deux. Quatre pages A5 portrait : couverture, consignes de sécurité (page 2), postes, plan de chasse, signaux et schéma des 30° (page 3), cartes au dos (page 4). Extérieur de la feuille : dos à gauche, couverture à droite. Intérieur : page 2 à gauche, page 3 à droite. Tous les blocs, l'apparence et l'enregistrement de mises en page fonctionnent comme pour la fiche.

## Livret A4 plié : couverture, plan détaillé, sécurité

- Bloc « Photo » : image réduite automatiquement (JPEG) et stockée dans la mise en page, bouton Retirer. Sans photo, le logo complet s'affiche en grand, centré dans la place libre (option à décocher).
- Plan de chasse : sonneries longues sur une colonne large, zone « Précisions » (règles du jour) sous le tableau.
- Disposition par défaut : page 1 couverture avec photo, page 2 consignes de sécurité, page 3 plan de chasse et signaux, page 4 cartes (une par traque).
- Les mises en page déjà enregistrées gardent l'ancienne disposition.

## Bouton « Ma position » (plan de battue)

Place un point ou un sommet de tracé à l'endroit où l'on se trouve, via le GPS du téléphone. Sans outil actif, il centre la carte et affiche la précision. Une confirmation est demandée si la précision dépasse 25 m. Nécessite HTTPS et l'autorisation de localisation du navigateur.

## Envoyer une battue à un autre appareil (plan de battue)

Bouton « Envoyer à un autre appareil » : lien, fichier partagé (feuille de partage du téléphone) ou fichier téléchargé, avec traques, tracés et postes. L'autre appareil l'ouvre dans « Importer d'un autre appareil ». Sert à emporter le plan sur le téléphone, placer des points avec « Ma position », puis le renvoyer au PC (case « Remplacer le plan »). Le lien devient long avec beaucoup de postes : préférer le fichier. La vraie solution reste de brancher Supabase.


## Brouillon local du plan de battue

À chaque modification du plan (dessin, description, suppression), une copie est gardée dans ce navigateur, en plus de l'enregistrement en base au clic sur « Enregistrer le plan ». Si le réseau manque ou que l'onglet se ferme avant d'avoir cliqué sur ce bouton, rien n'est perdu : à la réouverture de la même battue, le site propose de reprendre ce brouillon. Le brouillon disparaît dès que le plan est enregistré avec succès, ou si on refuse de le reprendre puis confirme sa suppression.

## Catégories de gibier : plus de doublons

Un nom de catégorie (Chevreuil, Cerf -8...) ne peut plus exister deux fois dans la base. Cette règle protège contre une course entre deux appareils ouverts en même temps sur une base vide, qui pouvait auparavant dupliquer toute la liste de départ. En cas de conflit, ajouter une catégorie ne plante plus : un suffixe « (2) » est proposé ; renommer vers un nom déjà pris affiche un message clair plutôt que d'échouer en silence.


## Lien de consultation (lecture seule, sans connexion)

Sur la page du plan de battue, le menu Partager, « Lien pour les chasseurs », donne une adresse à partager aux chasseurs concernés : elle montre le plan, les postes (avec le nom du chasseur affecté), les consignes de sécurité et le plan de chasse du jour, sans connexion et sans rien pouvoir modifier. Ce lien ne donne accès qu'à cette battue, jamais aux autres ni au reste du site. En haut de la page, « Où est mon poste ? » : le chasseur choisit son nom et voit ses postes traque par traque, le véhicule qui l'emmène, sa carte centrée et un itinéraire (Google Maps). Sa zone de tir est calculée d'après le plan (`js/zone-tir.js`) : 30° de part et d'autre de chaque autre poste, poste mouvant, parking, et de la traque elle-même. Il faut une parcelle (avec contour) choisie dans la traque, ou une zone de battue dessinée. Le calcul est indicatif : il ignore maisons, routes et relief.

Techniquement, il repose sur un jeton secret propre à chaque battue (`battues.jeton_lecture`) et sur cinq fonctions SQL (`battue_par_jeton`, `traques_par_jeton`, `postes_par_jeton`, `categories_par_jeton`, `contours_par_jeton`, dans `schema.sql`) qui tournent avec des droits élevés pour lire exactement ces colonnes-là, rien d'autre (jamais les coordonnées d'assurance des chasseurs, par exemple). Les postes mouvants sont dans `traques.elements` ; le nom du chasseur y est joint quand on enregistre le plan. « Générer un nouveau lien » invalide l'ancien immédiatement.

Comme pour les autres nouveautés côté base, il faut relancer `schema.sql` dans l'éditeur SQL de Supabase pour que ces fonctions existent réellement.

## Plan de chasse propre à une traque

Par défaut, toutes les traques d'une même battue suivent le plan de chasse du jour défini dans la fiche de la battue. Dans la fiche d'une traque (page du plan de battue), la case « Plan différent de celui de la battue » permet de donner à cette traque son propre plan : mêmes cases catégorie / nombre à tirer / précisions, mais propres à cette traque. Décocher la case efface ce plan propre et la traque revient au plan de la battue.

À l'impression, le bloc « Plan de chasse du jour » propose un réglage « Plan de cette traque » : laissé sur « Toutes les traques », il liste les animaux sous le nom de chaque traque dès que l'une d'elles a son propre plan (les traques identiques partagent leur liste) ; la présentation « Une seule liste pour la journée » précise à la place les animaux réservés (« Uniquement : Le Tertre ») ; en choisissant une traque, il affiche son plan propre s'il existe, sinon celui de la battue. La page de consultation (lien lecture seule) affiche de la même façon, sous chaque traque qui a son propre plan, son tableau en plus de celui de la journée.

## Angle de tir (schéma de sécurité)

Un nouveau bloc imprimable, « Angle de tir », rappelle par un schéma les 30° à respecter (5 pas vers le voisin ou le danger, puis 3 pas de côté) : la zone de tir est entre les deux limites. Il est présent d'office dans le livret. Comme pour les autres blocs, il s'ajoute depuis le panneau de mise en page (bouton « Ajouter un bloc ») et son titre et son texte de légende se personnalisent ; le texte par défaut reste une base à adapter à la consigne de sécurité propre au club.

## Règles de sécurité mises en forme

Les règles de sécurité, les instructions et les blocs « Texte libre » acceptent une mise en forme simple : `# Titre`, `- puce`, `**gras**`, `__souligné__`, `!!rouge!!`. Dans la fiche d'une battue, des boutons (Gras, Souligné, Rouge, Titre) posent ces marques et un aperçu montre le résultat. Le lien de consultation affiche la même mise en forme. Une battue qui portait l'ancien texte type, non retouché, affiche automatiquement le nouveau ; un texte personnel n'est jamais modifié.
