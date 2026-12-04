# Niveau « Camp dans le Namib »

Niveau 3D autonome : le joueur prépare un raid de 4 jours dans le désert du Namib. Il fait 8 activités jouées directement dans la scène (bilan de santé, rondes d’inspection, panneau solaire, robot, sac, radio et antenne), puis le rover part vers les dunes.

Ce README s’adresse à une IA (ou à un dev) qui doit **intégrer ce niveau dans un autre site**. Lisez-le en entier avant de toucher au code.

## Lancer le niveau seul

Utilisez Node.js 24 et PHP 8.3 ou plus récent.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/ pour le camp, ou http://127.0.0.1:8000/#/lune pour la base lunaire (voir plus bas). Ajoutez `?seed=1234` pour rejouer exactement la même partie. Le PHP ne fait que servir la page et lire le manifeste Vite, et n’importe quel serveur statique convient pour le niveau lui-même.

Les vérifications se lancent avec `npm run lint`, `npm test` (Vitest) et `npm run build`.

## Ce qu’il faut copier

| Chemin | Rôle |
| --- | --- |
| `src/features/camp/` | Interface du niveau. `campPreview.js` est le **point d’entrée** (`createCamp`). `checklist.js` gère le déroulé guidé, `games.js` les mini-jeux, `scenario.js` les valeurs aléatoires avec graine, `weather.js` la météo de Sesriem et `camp.css` tous les styles. |
| `src/scene/camp.js`, `src/scene/campLife.js` | Scène Three.js (chargée à la demande) : décor, caméra, bulles ancrées sur les objets, glisser-déposer, animation du rover, jour et nuit. |
| `src/mission/store.js`, `src/mission/departure.js` | État de la mission (sauvegardé dans `localStorage`, clé `mission-namib:state`) et règles qui bloquent le départ. |
| `src/data/camp.json` | Données du niveau : durée, activités, objets du sac et seuils. |
| `Assets/` | Modèles 3D utilisés, `Textures/colormap.png` et `CREDITS.md`. Les chemins sont fixés par `import.meta.glob('../../Assets/...')` dans `src/scene/camp.js` : gardez la même position relative, ou corrigez ces globs. |
| `tests/` | Tests Vitest du scénario, de la météo, des règles de départ et du cycle jour et nuit. |

La seule dépendance d’exécution est `three@0.187.0`. Le build attend Vite 8, parce que `import.meta.glob` avec `?url` copie les modèles dans le build. Avec un autre bundler, il faut remplacer ces globs par des imports d’URL équivalents.

## Intégration dans un site

```js
import { createCamp } from './features/camp/campPreview.js';

const camp = createCamp(document.querySelector('#mon-conteneur'), {
  onBack: () => { /* retour à votre page précédente */ },
  onDepart: () => { /* le rover a quitté le camp : passez à votre niveau suivant */ },
  backLabel: '← Retour', // facultatif
});

camp.show(); // affiche le niveau et charge la 3D
camp.hide(); // le masque, arrête le rendu et libère WebGL
```

- `createCamp(parent, options)` ajoute une `<section class="camp">` dans `parent`, masquée au départ. Elle occupe tout l’écran (`position: fixed; inset: 0`).
- `onBack` est facultatif. Sans lui, le bouton de retour n’est pas affiché.
- `onDepart` est appelé une seule fois, après le compte à rebours et le départ du rover. C’est là que le site hôte change de page ou de route, par exemple `location.hash = '#/iss'`.
- Avec un routeur par hash, appelez `show()` en entrant sur la route du camp et `hide()` en la quittant. `show()` peut être rappelé sans risque.
- Le CSS est limité à `.camp` et à ses enfants : il ne modifie pas `body` ni le reste du site hôte. Les variables de couleur (`--mint`, `--ink`, etc.) sont déclarées sur `.camp`.

## Contrats à respecter

- **Accessibilité** : chaque action de la scène 3D a un équivalent dans le DOM (bulles focusables, panneau « ⌨ » avec les commandes clavier, régions `role="status"`). Ne remplacez pas ces boutons par des clics uniquement sur le canvas.
- **Sans WebGL** : si la 3D échoue, le niveau reste jouable en 2D dans le panneau, et un bouton « Réessayer » apparaît. Conservez ce chemin.
- **Mouvement réduit** : `prefers-reduced-motion` coupe les animations de caméra, du rover et des comptes à rebours.
- **Aléatoire rejouable** : les valeurs des mini-jeux sont tirées au hasard, mais toujours cohérentes avec les seuils affichés. `?seed=XXXX` dans l’adresse rejoue la même partie, ce qui sert pour une démo ou des tests. Une partie sauvegardée garde ses valeurs jusqu’à « Recommencer la mission ».
- **Réseau** : seule la météo appelle `https://api.open-meteo.com` (sans clé). En cas d’échec, un message s’affiche et le jeu continue.
- **Poids** : la scène fait environ 770 Ko compressés. Allégez un modèle avant de l’ajouter (voir `CREDITS.md`).

## Crédits et licences

Les modèles Kenney et Quaternius sont en CC0. L’antenne et l’Erlenmeyer de Poly by Google sont en CC BY 3.0 : leur crédit doit rester visible dans la page (bloc « Crédits 3D » du niveau) et dans `Assets/CREDITS.md`. La source et la licence de `robot-color.glb`, `medkit.glb` et `telephone-leger.glb` sont encore à compléter dans `CREDITS.md` avant une publication.

## Niveau « Base lunaire »

Deuxième niveau autonome, sur le même modèle que le camp : au pôle sud de la Lune, le joueur fait 6 activités directement sur les objets de la scène, puis un bilan relie le test radio du Namib, le protocole choisi à l’ISS et la vérification lunaire, avant le décollage du module de remontée.

| Activité | Geste dans la scène |
| --- | --- |
| Gonfler la combinaison | Maintenir la valve du module de poitrine, relâcher dans la zone verte (28,5 à 31 kPa), puis trouver le joint qui fuit (une partie sur deux). |
| Orienter le panneau solaire | Glisser pour faire pivoter le panneau vertical face au Soleil rasant, puis le verrouiller au-dessus de 95 %. |
| Colmater la fuite de l’habitat | Promener le détecteur « froid / tiède / chaud / brûlant » sur la coque, puis toucher la fuite. |
| Pointer l’antenne vers la Terre | Glisser pour viser la Terre, verrouiller, envoyer un message et attendre l’écho de 2,6 s sans renvoyer. |
| Trier les échantillons | Glisser chaque roche dans le bac sombre (basalte des mers) ou clair (anorthosite des hautes terres). |
| Vérification du protocole ISS | Dépend du protocole : deux canaux à tester (`double-canal`), envoi pendant le passage du satellite relais (`relais-orbital`) ou balise qui émet seule radio coupée (`balise-auto`). |

### Intégration

```js
import { createMoon } from './features/moon/moonPreview.js';

const moon = createMoon(document.querySelector('#mon-conteneur'), {
  onBack: () => { /* retour */ },
  onFinish: (state) => { /* le module a décollé : fin de la mission */ },
  protocol: 'relais-orbital', // facultatif, voir ci-dessous
});
moon.show();
moon.hide();
```

- **Protocole venu de l’ISS** : l’option `protocol`, sinon le champ `lunarProtocol` de l’état partagé `mission-namib:state` (une chaîne comme `'balise-auto'` ou un objet `{ id, at }`), sinon `?protocole=…` dans l’adresse, sinon `double-canal`, affiché comme « protocole par défaut, étape ISS non jouée ». Le niveau ISS n’a donc qu’à écrire `lunarProtocol` dans cet état.
- **Test du Namib** : lu dans `radioTest` et le journal (`radio-test`) du même état partagé. Le niveau Lune ne modifie jamais cet état : sa progression vit dans `mission-namib:lune`.
- **Fichiers** : `src/features/moon/` (interface, mini-jeux, tirage aléatoire), `src/scene/moon.js` et `src/scene/moonModels.js` (scène Three.js), `src/mission/lunar.js` (règles du protocole et du bilan), `src/mission/moonStore.js`, `src/data/moon.json`. Le CSS du camp est réutilisé (`.camp.moon`). Tests : `tests/lunar.test.js`.
- **Modèles 3D** : la Terre (`earth.glb`), l’astronaute (`astronaute-leger.glb`, version allégée), l’antenne, le panneau solaire et la fusée viennent de `Assets/` (crédits dans `Assets/CREDITS.md` et dans le bloc « Crédits et sources » du niveau). Habitat, rover, bacs, roches et sol sont générés dans le moteur (`src/scene/moonModels.js`) ; ils servent aussi de repli si un GLB ne charge pas. Le robot QrX16 est repris du camp. Environ 520 Ko de modèles en plus du robot.
- **Recommencer** : le bouton « ↺ Recommencer » de l’en-tête (deux appuis) ou l’écran de fin efface la progression lunaire et garde la même graine ; l’état partagé du camp et de l’ISS n’est pas touché.
- **Mêmes contrats que le camp** : bulles focusables et panneau « ⌨ », jeu possible sans WebGL, `prefers-reduced-motion`, `?seed=` pour rejouer une partie, « Représentation hors échelle » affichée.
