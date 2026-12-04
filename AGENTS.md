# Mission SpacEx — Consignes communes aux assistants de code

Ce fichier s’applique à tout le dépôt. Le projet est un site web de la Nuit de l’Info 2026 réalisé par quatre développeurs. Il raconte une mission scientifique du Namib à l’ISS, puis à la Lune. L’équipe attend une application utilisable sur téléphone et PC, avec de vraies scènes 3D low poly, des destinations cliquables et des explications scientifiques vérifiables.

## Priorités de travail

1. Livrer le parcours de l’explorateur dans le Namib et respecter les trois blocs de `NI2018.pdf`, page 2.
2. Relier une décision à l’ISS et une vérification sur la Lune au résultat d’un test dans le Namib.
3. Intégrer les quatre défis partenaires. Mettre la 3D au service du parcours et préserver les interactions principales si le rendu 3D échoue.

Avant de modifier le dépôt, lire le code et son état Git, identifier la fonctionnalité demandée, consulter les contrats concernés et reprendre les modules existants. Si une consigne contredit une exigence du PDF ou impose un changement partagé de stack, signaler le conflit et proposer une mise en œuvre compatible. Continuer les tâches indépendantes quand c’est possible. Les détails d’implémentation réversibles se décident dans le cadre du ticket.

## Stack commune

| Couche | Choix à respecter |
| --- | --- |
| Serveur et pages | PHP natif, compatibilité PHP 8.3 minimum. Un point d’entrée rend le document HTML et les templates de vue. Les templates, secrets et services PHP vivent hors de `public/`. |
| Interface | HTML sémantique en français, CSS natif à variables et JavaScript ES modules. Navigation par fragments pour garder une session continue entre les vues. |
| Outils | Node.js 24 LTS et npm pour le build. Vite compile et fractionne le JavaScript et le CSS. Committer `package-lock.json`. Node sert à construire les fichiers statiques. PHP sert le site. |
| 3D | Three.js en dépendance npm, version stable commune. Un seul rendu WebGL à la fois, scènes chargées sur demande, géométries simples et modèles GLB si nécessaire. |
| Carte et météo | Leaflet pour la carte du cockpit, GeoJSON pour le tracé, OpenStreetMap avec attribution visible et Open-Meteo pour l’estimation des conditions actuelles et les prévisions. |
| État de mission | Un store JavaScript. JSON versionnés pour le scénario, les lieux, les tâches et le matériel. `localStorage` pour la reprise dans le même navigateur et préférences. Mémoire si le stockage est inaccessible. |
| Défi CGI | Endpoint PHP du même site et Groq côté serveur. Configuration et clé dans l’environnement de l’hébergeur. |
| Loader Litha | Paquet autonome JavaScript/CSS, compatible avec une page HTML simple. Publication npm et démo web distincte, accessible depuis le site. |
| Vérifications | ESLint sur les modules JS, Vitest pour les règles métier, `php -l` sur les PHP concernés, `npm run build` et recette navigateur. |

Utiliser les versions figées dans le dépôt. Proposer tout ajout de dépendance structurante dans la PR du socle, avec son rôle et son impact sur le build. Pour cette version, la carte 2D et Three.js couvrent les besoins sans ajouter de framework d’interface ni de moteur de jeu. Utiliser les APIs DOM et CSS avant d’ajouter une bibliothèque d’animation.

### Hébergement et exécution

GitHub héberge le code. L’URL du jury doit pointer vers un serveur HTTPS qui exécute PHP, expose `public/` comme racine et peut appeler l’API IA en HTTPS. GitHub Pages peut servir une démo statique, comme celle du paquet Litha, mais il n’exécute pas le site PHP. L’hébergeur et le domaine final restent à confirmer. Tester dès le socle la version PHP, l’extension cURL, l’HTTPS et l’appel sortant réel.

Pour un dépôt neuf, le socle doit déclarer `npm run build`, `npm run build:watch`, `npm run lint` et `npm test`. La recette locale démarre avec `npm ci`, `npm run build`, puis `php -S 127.0.0.1:8000 -t public`. Configurer `npm test` pour terminer après l’exécution des tests. Le serveur intégré sert au développement. Pendant que PHP tourne, `npm run build:watch` peut reconstruire les fichiers. Sur Windows, `npm.cmd` convient si PowerShell bloque `npm.ps1`. Une branche déjà initialisée garde les scripts équivalents existants jusqu’à une décision commune.

Configurer Vite avec une entrée `src/main.js`, `publicDir: false`, `base: './'` pour les fichiers du build, la sortie `public/assets/` et `build.manifest: true`. PHP lit `public/assets/.vite/manifest.json`, charge l’entrée et les CSS de ses imports statiques, puis calcule les URLs selon le chemin de base du déploiement. `public/assets/` est réservé au build. Mettre les médias servis tels quels dans `public/media/`. Vérifier les imports dynamiques et les CSS sous le chemin de déploiement réel. Le serveur de production reçoit le build généré par CI ou préparé localement.

## Organisation du code et du travail

| Chemin | Contenu |
| --- | --- |
| `public/index.php` | Document, navigation, chargement des fichiers Vite et templates. |
| `public/api/cards.php` | Entrée HTTP publique minimale du défi CGI. |
| `app/` | Templates PHP, configuration de chemins et service d’appel IA. |
| `src/mission/` | Store, sauvegarde, règles de départ et moteur de scénario. |
| `src/features/` | Camp, cockpit, QG, ISS, Lune et intégrations partenaires. |
| `src/scene/` | Explorateur 3D, gestion du rendu et adaptation au matériel. |
| `src/data/` | Scénario, tâches, matériel et coordonnées versionnés. |
| `src/styles/` | Variables, styles communs et styles par vue. |
| `packages/litha-loader/` | Paquet autonome et démo. |
| `tests/` | Tests ciblés sur les règles partagées. |

Le socle fige les routes, les identifiants, les transitions autorisées et le format du store avant les branches de fonctionnalité. Utiliser les branches `chore/socle`, `feat/navigation-3d`, `feat/preparation`, `feat/cockpit`, `feat/suivi-qg`, `feat/iss-lune`, `feat/decathlon`, `feat/mascotte`, `feat/cgi-cartes` et `feat/litha-loader`. Une PR courte vérifie une fonctionnalité et son point d’intégration. Signaler les changements de contrat qui touchent plusieurs branches.

Privilégier des modules lisibles et des noms stables en anglais pour le code, en français pour l’interface et la documentation d’équipe. Garder les tests autour des règles métier et des transitions. Réutiliser les composants communs. Préserver les changements déjà présents, éviter les réécritures hors sujet et relire le diff. Toute publication externe ou opération Git destructive relève d’une demande explicite.

### Contrat de mission

- Utiliser `#/espace` pour l’orbite terrestre. Les autres vues utilisent `#/exploration`, `#/camp`, `#/cockpit`, `#/qg`, `#/iss`, `#/lune` et `#/equipement`. Tant que la vue du camp est en préparation, `#/camp` redirige les anciens liens orbitaux vers `#/espace`.
- Le store contient la version de sauvegarde, l’étape, la durée de sortie, les vérifications et tâches, la position, le dernier signal, l’état du contrôle de contact, les alertes, le journal et le protocole lunaire. Les préférences sont dans une clé séparée. Exposer des actions ciblées pour modifier l’état. Le journal et la mascotte consomment les mêmes événements.
- Utiliser des identifiants stables pour les lieux, événements et incidents. Une mise à jour répétée ne doit pas créer plusieurs alertes ou occurrences identiques. Chaque occurrence d’une tâche récurrente a sa propre échéance et son état.
- La météo, les positions simulées et les événements de la mission ont des sources et horodatages distincts. « Recommencer la mission » nettoie l’état de mission, arrête les intervalles et requêtes en cours et conserve les préférences.
- Le QG lit l’état de la même mission dans le même navigateur. Une synchronisation entre appareils, une installation PWA et un inventaire de ressources à dépenser sont des extensions à décider séparément.

## Parcours et obligations du sujet

| Étape | Fonctionnement attendu |
| --- | --- |
| Camp dans le Namib | Afficher un objectif, une durée et des tâches ponctuelles ou récurrentes avec échéances et avancement. La checklist contrôle présence, quantité adaptée et état des provisions et du matériel. Un contrôle critique manquant explique pourquoi le départ reste bloqué. |
| Cockpit du raid | Montrer position, itinéraire, prochaine étape et données d’environnement. Présenter conditions actuelles et prévisions avec unités, source et fraîcheur. Une alerte lisible propose une action et alimente le journal. Prévoir une liste textuelle même si le fond cartographique échoue. |
| Suivi d’activité et QG | Lire automatiquement les signaux du scénario visible. Une interruption déclenche un seul contrôle de contact sans clic initial. Distinguer « suivi actif », « suivi suspendu », « confirmation attendue », « réponse reçue » et « sans réponse ». Afficher au QG la dernière activité et la dernière position avec leurs dates. Un signal absent ne prouve ni un danger ni un état de santé. |
| ISS | Présenter le résultat du test radio du Namib. L’utilisateur choisit un protocole, enregistré dans la mission. |
| Lune | Ajouter la vérification issue de ce protocole à la checklist lunaire. Le bilan permet de retrouver le test du Namib et le choix fait sur l’ISS. |

Le trajet proposé dans le Namib relie Sesriem, Dune 45 et Sossusvlei. Vérifier les coordonnées avant d’enregistrer le GeoJSON. Pour le jury, les lieux et la météo par coordonnées correspondent au terrain. La position de l’explorateur, les signaux et l’incident de démonstration sont issus d’un scénario identifié. Prévoir un secours météo daté ou un état « indisponible ». Rejouer le même incident sans dépendre de la météo du jour. Le suivi est actif pendant la session visible. Utiliser des échéances fondées sur le temps écoulé et une horloge contrôlable dans les tests.

## Direction artistique et scientifique

Le visuel joint sert de référence pour une petite Terre en volume, colorée et ludique, avec des continents en aplats, du relief géométrique et quelques éléments orbitaux sur un fond spatial sombre. Créer une scène originale avec une composition claire. Garder les formes low poly nettes, les silhouettes lisibles et les détails utiles à l’orientation.

- **Namib** — sable ocre, dunes géométriques, roches chaudes et matériel scientifique reconnaissable. **ISS** — modules clairs, panneaux solaires bleus et repères orange. **Lune** — gris bleuté, ombres nettes, terrain et silhouettes lisibles.
- Utiliser ces couleurs de départ. Fond espace `#10182A`, surface `#18243C`, texte `#F6F4ED`, sable `#E7B164`, action `#79DFC8`, attention `#F2C46A`, critique `#FF8D82`. Vérifier le contraste des couples effectivement utilisés. Statuts lisibles par texte et icône.
- Cartoon chaleureux dans les décors, les formes et la mascotte. Libellés concrets dans les tâches et les alertes, par exemple « Vérifier la radio » et « Dernier signal reçu à 18 h 42 ». Mettre le prochain geste avant le décor ou l’explication longue.
- Les maquettes restent stylisées. Indiquer « Représentation hors échelle » quand les tailles ou distances sont stylisées. La station orbite autour de la Terre. Le Namib se trouve sur Terre et la Lune apparaît comme un corps distinct.
- Sourcer les données géographiques et scientifiques auprès d’organismes reconnus. Afficher la source des mesures ou modèles et préciser les valeurs simulées. Les déplacements vers l’ISS et la Lune servent le récit fictif.
- Conserver les crédits et licences des médias dans le dépôt. Utiliser des modèles simples produits pour le projet ou des ressources réutilisables vérifiées.

## 3D, navigation et animations

1. **Explorateur des destinations.** Afficher la Terre avec un repère Namib, l’ISS autour de la Terre et la Lune sur une position distincte. Prévoir une caméra à cadrage guidé. Limiter les contrôles au survol ou à la sélection, au clic et au tactile. Une destination peut être inspectée avant son déblocage. Une destination verrouillée explique l’action à accomplir. Les mêmes conditions de progression s’appliquent en 3D et en 2D.
2. **Scènes locales.** Pour le Namib, un diorama dunes, camp et balise. Pour l’ISS, un module ou un poste d’analyse. Pour la Lune, un sol, un habitat compact et une antenne. Une caméra, un décor et un point d’intérêt par scène suffisent pour la première version. Faire évoluer les scènes dans le même moteur et charger uniquement la scène visible.
3. **Navigation accessible.** Les destinations ont toujours des boutons ou liens HTML nommés, utilisables au clavier et au tactile. Les zones de sélection visibles en 3D déclenchent les mêmes actions. Prévoir un équivalent 2D quand WebGL est indisponible ou en cas d’erreur de chargement, et une option utilisateur pour passer à la vue légère. Les contrôles essentiels, la checklist, la carte métier et les alertes restent dans le DOM.
4. **Animations.** Utiliser des transitions CSS courtes sur `transform` et `opacity` pour les retours d’interface. Dans le moteur, utiliser le temps écoulé et une seule boucle `requestAnimationFrame` active. Rendre à la demande les scènes statiques. Les transitions restent interruptibles et la prochaine action est disponible sans attendre une cinématique. Avec `prefers-reduced-motion`, remplacer les mouvements de caméra et rotations d’ambiance par un cadrage immédiat et stable.
5. **Cycle de vie.** Charger Three.js avec `import()` quand l’utilisateur entre dans la première vue 3D. Si la vue initiale est l’explorateur, afficher d’abord titres et actions HTML. Charger les modèles ensuite. Mettre le rendu en pause hors écran ou onglet masqué. En quittant une scène, annuler les traitements et libérer les ressources qui lui appartiennent. En quittant la 3D, nettoyer les événements et les ressources du moteur. Gérer la perte du contexte WebGL avec une vue actionnable.

### Budgets et vérification de la fluidité

Ces valeurs sont des cibles de travail à mesurer sur le build de production. Corriger d’abord la plus grosse dépense observée puis ajuster le niveau de détails.

| Mesure | Cible initiale |
| --- | --- |
| Première vue HTML, CSS, JS | Au plus 150 Kio compressés pour le code initial, hors médias et modules chargés à la demande. |
| Première scène 3D | Au plus 1 Mio transféré sur cache vide, moteur et ressources de la scène compris. Une scène supplémentaire vise 500 Kio ou moins de médias. |
| Rendu mobile courant | 30 images/s stables sur un téléphone de gamme intermédiaire. Viser 60 images/s sur PC. Mesurer caméra fixe et transition, en navigation privée. |
| Coût graphique | Viser 60 appels de dessin par scène sur mobile. Commencer avec un ratio de pixels plafonné à 1,5 et descendre à 1 si la scène saccade. Donner la priorité aux boutons et à la lisibilité. |

Réutiliser matériaux et géométries, instancier les objets répétés comme les rochers et les étoiles. Utiliser peu de sources de lumière, privilégier les ombres simples et les matériaux peu coûteux. Garder les textures petites et compressées. Vérifier sur un vrai téléphone si possible et mesurer tant le transfert que le rendu. Si le budget est dépassé, réduire textures, particules, ombres ou résolution, puis tester de nouveau. Favoriser au besoin le rendu statique ou 2D, en conservant les mêmes destinations.

## Intégration des quatre défis

| Défi | Critère de réalisation |
| --- | --- |
| Decathlon — Produit Caméléon | Entrée depuis Équipement au camp. Récupérer le JSON officiel des chaussettes et du vélo Gravel. Changer la mise en page, le contenu et les actions selon le produit. Sur le vélo, afficher les détails techniques fournis. Sur les chaussettes, privilégier les actions utiles à ce produit. |
| CESI — Mascotte | Personnage original. Réagir à au moins trois situations réelles de l’application et aider à résoudre l’une d’elles. Réduction, silence et fréquence réglables et persistés. Interaction au clavier, texte et réduction des animations. |
| CGI — Casino et IA | Cartes d’entraînement à l’ISS avec choix et explication adaptés à un incident connu via Groq. Jeu intégré au parcours et sans argent réel. Conserver un jeu déterministe si l’IA échoue et afficher ce mode de repli. La démonstration du défi CGI doit inclure un appel IA fonctionnel. |
| Litha — Coffee Loading | Modale animée aux couleurs de Litha, avec remplissage du verre. API `start`, `setProgress` et `stop`, durée indéterminée et progression réelle si disponible. Fermer proprement après succès ou erreur. Composant autonome, accessible, documenté, paquet publié sur npm et démo publique. |

Le loader accompagne le chargement effectif du cockpit. Les alertes métier et les décisions de la mission suivent les règles locales. Le retour IA sert à l’entraînement sur l’ISS.

## UX, sécurité et accessibilité

- Prévoir un parcours utilisable dès 360 px, avec cibles tactiles confortables, zoom à 200 %, focus visible, éléments HTML sémantiques et états compréhensibles sans la couleur. Tester à la souris, au clavier et au tactile.
- Donner la priorité à l’action utile. Afficher des erreurs avec une action de secours. Les alertes principales et annonces du loader sont accessibles aux lecteurs d’écran sans annoncer chaque image ou changement de seconde. La modale du loader rend le focus à son point de départ.
- Garder les clés IA côté PHP, en variables d’environnement du serveur. Aucun secret dans le dépôt, le manifeste ou les variables `VITE_`. Le navigateur et PHP communiquent sur le même domaine en HTTPS.
- L’endpoint IA accepte un corps JSON borné avec des identifiants et valeurs autorisés. Fixer la destination d’appel côté serveur, limiter le débit avant l’appel, borner sa durée et contrôler la forme du retour. Retourner des erreurs exploitables par le client et garder les données techniques côté serveur.
- Afficher les données externes comme texte. Échapper les valeurs à l’affichage PHP selon leur contexte. Envoyer à l’IA uniquement les valeurs du scénario nécessaires et aucune donnée personnelle. Traiter les résultats et les données de secours comme des entrées à valider.
- En cas d’échec météo, carte, 3D ou IA, préserver le scénario et la possibilité de finir la mission. En cas d’échec de sauvegarde, garder la session en mémoire et indiquer que la reprise après fermeture est indisponible.

## Livraison par étapes

1. Sortir un socle PHP joignable, un build Vite, les routes et le contrat du store. Déployer une page de contrôle tôt.
2. Rendre jouable le Namib avec checklist, météo, carte, alerte et contrôle automatique. Tester les deux issues du contrôle de contact.
3. Monter l’explorateur 3D et sa navigation HTML. Vérifier chargement, tactile et récupération après indisponibilité de WebGL avant d’enrichir les décors.
4. Brancher l’ISS, la Lune et les quatre défis au parcours. Vérifier chaque défi via son point d’entrée normal.
5. Tester le site publié sur PC et téléphone. Rejouer la bonne et la mauvaise réception du signal, tester météo et IA indisponibles, réduction des animations active, et vérifier les liens de démo et du paquet.

Avant de déclarer une tâche terminée, annoncer les fichiers modifiés, les vérifications réellement exécutées et le résultat reproductible. Nommer les limites matérielles ou techniques et les hypothèses qui modifient le parcours. Utiliser les commandes du dépôt et éviter les changements en cascade hors de la demande.

## Sources de référence

- `NI2018.pdf`, page 2, pour les exigences du sujet. `Cahier_des_charges_Mission_Namib.docx` pour la numérotation des fonctionnalités et la recette. Les choix PHP et 3D de ce fichier actualisent les propositions d’architecture du cahier.
- [GitHub Pages et langages serveur](https://docs.github.com/fr/pages/getting-started-with-github-pages/creating-a-github-pages-site), [intégration backend de Vite](https://vite.dev/guide/backend-integration), [gestion des ressources Three.js](https://threejs.org/manual/en/cleanup.html) et [Open-Meteo](https://open-meteo.com/en/docs).
- Références scientifiques de départ. [ISS](https://www.nasa.gov/international-space-station/) et [Lune](https://science.nasa.gov/moon/), NASA.
- [Decathlon](https://www.nuitdelinfo.com/defis/01a1d3ab-7a58-7620-8e3b-b460b643ae18), [Mascotte](https://www.nuitdelinfo.com/defis/01a21535-bf5f-7f01-a633-6e0c4f96e38a), [CGI](https://www.nuitdelinfo.com/defis/01a231bc-3fea-7c6d-a36e-69908c2c7d69), [Litha](https://www.nuitdelinfo.com/defis/01a22be3-cb75-733d-846a-5edcdaae6cfa).
