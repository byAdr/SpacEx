# Mission SpacEx

Exploration interactive pour la Nuit de l’Info 2026. Après le briefing de lancement, le vaisseau arrive directement en orbite autour de la Terre (`/espace`). Explorez les points de mission ou choisissez l’ISS ou la Lune pour lancer un saut en hyperespace.

## Démarrer

Utilisez Node.js 24 LTS et PHP 8.3 ou ultérieur.

```sh
npm ci
npm run build
php -S 127.0.0.1:8004 -t public
```

Ouvrez http://127.0.0.1:8004/. Sous PowerShell, utilisez `npm.cmd` si nécessaire. Pour reconstruire le front pendant que PHP tourne, lancez `npm run build:watch` dans un second terminal. En déploiement, servez `public/` avec PHP et incluez les fichiers produits par Vite.

### Déploiement Vercel

`vercel.json` configure le projet : `npm ci`, puis `npm run build:vercel` copie les fichiers statiques de `public/` dans `dist/` sans aucun `.php` (Vercel les ferait télécharger au lieu de les exécuter). `dist/` est servi en statique (`/assets`, `/media`, `/iss/`). Les autres routes (`/`, `/espace`, `/desert`, `/lune`…) passent par `api/index.php`, exécuté par le runtime communautaire `vercel-php` (PHP 8.3). `/namib` redirige vers `/desert`. Tout nouvel endpoint PHP public (ex. `api/cards.php` pour le défi CGI) doit vivre dans `api/` à la racine ; les variables secrètes se définissent dans les réglages du projet Vercel.

### Adresses

- `/` : introduction.
- `/espace` : sélection des planètes et missions.
- `/desert` : niveau du désert du Namib.
- `/lune` : niveau de la base lunaire.
- `/espace?destination=lune` et `/espace?destination=iss` : orbites, avant le cockpit et l’entrée dans le niveau.

La navigation utilise History API et conserve les scènes et animations dans la même session. Les boutons Précédent/Suivant fonctionnent ; les anciens liens `#/…` sont convertis. Le fichier `index.php` à la racine permet aussi de démarrer avec `php -S 127.0.0.1:8004` depuis le dépôt, sans devoir ouvrir `/public/`. La commande avec `-t public` reste recommandée.

## Périmètre et structure pour les assistants IA

Le briefing de `Maxime-Dev` s’affiche à la racine `/`, y compris lors d’une actualisation. « Lancer la mission » passe à `/espace`. Une ouverture directe ou une actualisation de `/espace`, `/desert` ou `/lune` reprend la vue demandée. Le bouton « Lancer la mission » apparaît après dix secondes ou immédiatement au double-clic dans le générique. L’événement `missionspacex:launch` révèle la scène spatiale et démarre son chargement. Le lien `/?intro=1` permet aussi de rejouer le générique.

Le chargement Litha Espresso de `evandev` s’affiche au clic sur « Lancer la mission » puis à la confirmation du Namib, du poste d’analyse de l’ISS ou de la base lunaire. Le café se termine par une dissipation en fumée. Les sauts orbitaux et les transmissions holographiques s’affichent directement.

Le module autonome `packages/litha-loader/animate.js` expose `start(element, { signal })`. Le contrôleur retourné accepte `setProgress(pourcentage)` quand le travail est mesurable et `stop()` à sa fin. Le camp fournit la part des modèles traités. Sans valeur de progression, le café attend la fin de l’opération en mode indéterminé.

Les destinations et les points de mission sont accessibles au clavier et aux lecteurs d’écran.

| Chemin | Responsabilité |
| --- | --- |
| `public/index.php`, `app/assets.php`, `app/layout.php` | Servir le document PHP, lire le manifeste Vite et inclure la vue d’exploration. |
| `src/main.js` | Monter l’intro, puis révéler et monter l’exploration au lancement. |
| `src/features/intro/` | Balisage, styles et contrôleur du briefing de lancement. |
| `src/features/litha-loader/`, `packages/litha-loader/` | Écran Litha, animation et ressources fournies dans `evandev`. |
| `src/features/exploration/view.php` | Afficher les destinations, les points de mission, le lien GitHub et la relance en cas d’erreur. |
| `src/features/exploration/index.js` | Charger le moteur à la demande, synchroniser les liens et ouvrir les missions et la transmission. |
| `src/features/cockpit/`, `src/scene/cockpit.js`, `src/scene/cabin.js` | Confirmation de mission dans la cabine d’`evandev`, transition depuis le vaisseau et vue légère de secours. |
| `src/features/camp/`, `src/scene/camp.js`, `src/scene/campLife.js` | Niveau du désert du Namib repris de `BilalDev`, mini-jeux et diorama 3D. |
| `src/data/camp.json`, `src/mission/store.js`, `src/mission/departure.js` | Données, sauvegarde et règles de départ du camp. |
| `public/namib/`, `public/lune/`, `public/iss/` | Ancienne adresse du Namib redirigée vers `/desert`, entrée du niveau lunaire et page réservée à l’ISS. |
| `src/features/moon/`, `src/scene/moon*.js`, `src/mission/lunar.js`, `src/mission/moonStore.js`, `src/data/moon.json` | Niveau lunaire de `BilalDevLune`, ses mini-jeux, son bilan et sa sauvegarde. |
| `src/features/exploration/view.css` | Dessiner le fond spatial et le voile d’hyperespace. |
| `src/features/mascot/`, `src/mission/activity.js` | Afficher le compagnon et relier ses réactions aux événements du parcours. |
| `src/scene/orbit.js` | Charger les modèles et animer le vaisseau, les étoiles en profondeur et l’approche. |
| `src/scene/orbit.test.js` | Vérifier les modèles, l’ordre des destinations et les phases du vol. |
| `Assets/earth.glb`, `Assets/moon.fbx`, `Assets/spaceship.obj` | Modèles low poly copiés par Vite grâce aux imports `?url`. |
| `public/media/chartres-relic.jpg`, `public/media/LeM.jpg` | Photos de `EasterEgg/` projetées en hologramme à Chartres et en Namibie. |

### Contrats à préserver

- `mountOrbit({ viewport, signal, onContextLost, onFrame, reducedMotion })` fournit `aimAt(ids)` pour cadrer les destinations et `navigate(id, onward, immediate, onDone)` pour effectuer le saut. `onward` indique les destinations cliquables depuis l’orbite. `onFrame` projette les destinations et les repères 3D sur leurs contrôles HTML.
- Quand une destination visible est choisie, la caméra s’aligne depuis la vue courante. Les traînées suivent cet axe jusqu’au freinage, puis la caméra reprend le cadrage d’orbite.
- `prefers-reduced-motion` rend les arrivées immédiates et garde le vaisseau, les étoiles et les astres immobiles. Le moteur met son rendu en pause quand l’onglet est masqué.
- La vue propose « Réessayer » si WebGL ou un modèle échoue. L’annulation arrête les téléchargements et libère le moteur, le contexte et les modèles.
- Les liens directs `/espace`, `/espace?destination=iss` et `/espace?destination=lune` ouvrent les vues orbitales. `/desert` ouvre le camp du Namib ; `/lune` ouvre le niveau lunaire. En cas d’échec de la 3D, les commandes HTML restent utilisables.
- Le clic sur un point de mission ou son raccourci de mascotte ouvre la confirmation du cockpit. « Retour en orbite » ou Échap rend le focus à la commande d’origine. La scène intérieure reprend la transition du commit `64a7aef` d’`evandev` et partage le moteur avec l’orbite en libérant son rendu avant de prendre le relais. En mouvement réduit, le passage à la cabine est immédiat.
- Le chargeur bloque les commandes pendant le café puis libère la vue après le fondu. En mode mouvement réduit, le fondu reste court et la fumée est masquée.
- Conserver les modèles fournis dans `Assets/`. Régler la taille, l’orientation et l’éclairage dans le moteur. Ajouter les effets décoratifs dans le CSS.

Le modèle de la Terre est fourni par Konstantin Keller sous licence CC BY 4.0. Il est cadré, mis à l’échelle et éclairé par le moteur. Les tailles, le relief et les distances sont stylisés. [Low Poly Earth](https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb), [licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Sur la Terre stylisée, le repère du Namib indique le camp de Sesriem, celui de Chartres la cathédrale et celui de Namibie les environs de Katima Mulilo. [Namibia Wildlife Resorts, fiche de Sesriem](https://www.nwr.com.na/icheephu/2024/07/NWR-Fact-Sheets-2024.pdf#page=16), [UNESCO, cathédrale de Chartres](https://whc.unesco.org/fr/list/081/cartes/), [GeoNames, Katima Mulilo](https://www.geonames.org/877178/katima-mulilo.html)

Le vaisseau `Lo_poly_Spaceship_01` est une création de Liz Reddington sous licence CC BY 3.0. Le moteur adapte son échelle, son orientation et ses couleurs. [Liz Reddington sur Poly Pizza](https://poly.pizza/u/Liz%20Reddington), [licence CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

Le lien vers le dépôt utilise le pictogramme GitHub. [Octicons de GitHub](https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg)

## Niveau du désert du Namib

Depuis l’orbite terrestre, choisissez « Désert du Namib », puis « Lancer le niveau » dans le cockpit. Le café accompagne le chargement effectif du camp et se dissipe quand la scène est prête ou que les commandes de secours sont disponibles. La météo se charge en parallèle. Huit activités préparent le raid de quatre jours. Le bouton « Retour en orbite » libère la scène et conserve la préparation. Au départ du rover, le Namib est marqué « Terminé ». Le café accompagne le retour du vaisseau devant la Terre, puis le saut vers la Lune se déclenche automatiquement.

Pour rejouer les mêmes valeurs, utilisez `/desert?seed=1234`. Les commandes de préparation restent disponibles si WebGL ou la météo échoue. Le diorama repose sur les modèles crédités dans `Assets/CREDITS.md` et sur des formes simples pour le rover, le téléphone et la trousse de secours.

## Niveau de la base lunaire

La Lune reste foncée avec un cadenas tant que le Namib n’est pas terminé (`mission.store.hasDeparted()`). Le clic affiche la condition de déblocage. Les accès directs à `/lune` et `/espace?destination=lune` reviennent à `/espace` avec la même explication. Valider le départ à la fin du niveau Désert débloque la Lune et conserve ce déblocage après actualisation ; recommencer le Namib la verrouille de nouveau.

Depuis l’orbite lunaire (`/espace?destination=lune`), choisissez « Base lunaire », puis « Lancer le niveau » dans le cockpit. Le zoom du vaisseau, la cabine et le chargement Litha réutilisent le parcours du Désert. La route `/lune` monte le module `createMoon` à la demande ; le café suit le chargement des modèles et se termine quand la scène est prête ou que le mode de secours est disponible. `/lune/` reste également accepté, avec les paramètres de démo.

« Retour en orbite » libère le moteur lunaire et revient devant la Lune. Passer au Namib ou revenir dans l’espace arrête également le rendu, les mini-jeux et le compte à rebours. Les activités terminées restent sauvegardées ; une activité interrompue recommence au retour. Les styles de la Lune sont limités à `.moon` pour préserver le camp et la mascotte. Le décollage conserve le bilan et l’écran de fin du module de Bilal.

Le niveau lit le test radio du Namib et le protocole ISS dans `mission-namib:state`, sans les modifier. Sa progression utilise `mission-namib:lune`. L’ISS reste une page réservée : sans protocole enregistré, le niveau indique explicitement le protocole de démonstration par défaut. Pour tester une partie reproductible : `/lune?seed=1234&protocole=relais-orbital`.

Le [guide original de BilalDevLune](docs/moon-integration.md) décrit les activités, les fichiers et le contrat du protocole. Dans ce site, garder les routes orbitales et les vues de niveau distinctes. Appeler `moon.show({ onProgress })` sous le chargement commun et `moon.hide()` à chaque sortie ; un seul moteur WebGL doit rester actif. Conserver les crédits lunaires dans `Assets/CREDITS.md` et dans le niveau.

## Compagnon de mission

Le compagnon réagit à l’arrivée en orbite, à l’indisponibilité de la 3D et à la réception de la transmission de Chartres. Ses raccourcis réutilisent les commandes de mission et de relance. La réduction, le silence et la fréquence sont mémorisés dans le navigateur. [Défi CESI Arras](https://www.nuitdelinfo.com/defis/01a21535-bf5f-7f01-a633-6e0c4f96e38a)

Dans le Namib, le compagnon propose la prochaine activité et affiche les consignes dans sa propre bulle, à côté des commandes du jeu. Les consignes restent affichées avec les commandes quand le compagnon est réduit ou silencieux.

Pour ajouter une réaction, émettez un événement métier depuis la vue qui connaît le résultat avec `reportActivity(root, type, contexte)`, puis ajoutez une entrée dans `src/features/mascot/messages.js`. Le catalogue associe à chaque situation un texte, une pose, la fréquence minimale et, si nécessaire, un identifiant d’action. Les actions de l’exploration sont raccordées dans `src/main.js`.

La bulle s’ouvre par défaut et reste affichée pendant les changements de contexte. Les réglages de réduction et de silence enregistrés sont respectés au démarrage. Le menu « Réglages du compagnon », accessible depuis la roue dentée, regroupe la fréquence et le silence. Le mode Discrète réserve les annonces aux blocages. Le mode Équilibrée annonce aussi les arrivées et les réussites une fois par visite. Le mode Bavarde ajoute les transitions et autorise les rappels. Le robot reste consultable à la demande en mode Silence. Les poses originales de l’équipe Mission SpacEx sont dans `RobotsPoses/` et leurs versions WebP dans `public/media/mascot/`.

## Vérifier un changement

```sh
npm run lint
npm test
npm run build
php -l public/index.php
php -l app/assets.php
php -l app/layout.php
php -l src/features/exploration/view.php
```

Dans le navigateur, vérifiez le choix initial entre la Terre et la Lune, les trois vues orbitales, les deux repères terrestres et le chargement de l’image de Chartres. Vérifiez aussi « Base lunaire » → cockpit → chargement → niveau, les activités, le retour en orbite et le passage au Désert. Faites la recette à la souris, au clavier ou au toucher. Vérifiez le mouvement réduit et le parcours de secours sans WebGL.
