# Niveau « Base lunaire »

Niveau 3D autonome : au pôle sud de la Lune, le joueur prépare la base avant de repartir. Il fait 7 activités directement sur les objets de la scène (combinaison, panneau solaire, fuite de l’habitat, serre touchée par une micrométéorite, antenne, tri des échantillons, vérification du protocole ISS). Un bilan relie ensuite le test radio du Namib, le protocole choisi à l’ISS et la vérification lunaire, puis le module de remontée décolle et un écran de fin s’affiche.

Ce README s’adresse à une IA (ou à un dev) qui doit **intégrer ce niveau dans un autre site**, à côté des niveaux Namib et ISS. Lisez-le en entier avant de toucher au code.

## Lancer le niveau seul

Utilisez Node.js 24 et PHP 8.3 ou plus récent.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/. Options dans l’adresse :

- `?seed=1234` rejoue exactement la même partie (mêmes valeurs des mini-jeux, même décor).
- `?protocole=relais-orbital` force un protocole ISS pour une démo (`double-canal`, `relais-orbital` ou `balise-auto`).

Le PHP (`public/index.php`, `app/`) ne fait que servir la page et lire le manifeste Vite (`public/assets/.vite/manifest.json`). N’importe quel serveur statique convient pour le niveau lui-même.

Vérifications : `npm run lint`, `npm test` (Vitest) et `npm run build`.

## Ce qu’il faut copier

| Chemin | Rôle |
| --- | --- |
| `src/features/moon/moonPreview.js` | **Point d’entrée** : `createMoon`. Construit la page, charge la scène 3D à la demande, affiche les crédits. |
| `src/features/moon/flow.js` | Déroulé guidé : ordre des activités, panneau, bilan, recommencer, écran de fin. |
| `src/features/moon/games.js` | Les mini-jeux (un par activité). |
| `src/features/moon/scenario.js` | Tirages aléatoires avec graine (`createRandom`, `seedFrom`) et valeurs de chaque partie. |
| `src/features/moon/ui.js` | Petites aides DOM : bulles ancrées sur la scène, boutons à maintenir, touches clavier. |
| `src/features/moon/base.css`, `moon.css` | Tous les styles, limités à `.camp.moon` et à ses enfants. |
| `src/scene/moon.js` | Scène Three.js : caméra, objets, rover, serre, décollage. |
| `src/scene/moonModels.js`, `src/scene/moonDecor.js` | Objets générés dans le moteur (habitat, rover, bacs…) et décor aléatoire (cratères, rochers, serre, caisses, ciel). |
| `src/mission/lunar.js` | Règles pures : choix du protocole, blocages du décollage, bilan. |
| `src/mission/moonStore.js` | Sauvegarde du niveau dans `localStorage`. |
| `src/data/moon.json` | Données : activités, protocoles, seuils. |
| `Assets/` | Les 8 modèles GLB utilisés et `CREDITS.md`. Les chemins sont fixés par `import.meta.glob('../../Assets/...')` dans `src/scene/moon.js` : gardez la même position relative, ou corrigez ces globs. |
| `tests/lunar.test.js` | Tests Vitest des règles, de la sauvegarde, des tirages et du décor. |

La seule dépendance d’exécution est `three@0.187.0`. Le build attend Vite 8, parce que `import.meta.glob` avec `?url` copie les modèles dans le build. Avec un autre bundler, remplacez ces globs par des imports d’URL équivalents.

## Intégration dans un site

```js
import { createMoon } from './features/moon/moonPreview.js';

const moon = createMoon(document.querySelector('#mon-conteneur'), {
  onBack: () => { location.hash = '#/iss'; },   // facultatif : bouton « ← Retour »
  onFinish: (state) => { /* le module a décollé : fin de la mission */ },
  backLabel: '← Station ISS',                    // facultatif
  protocol: 'relais-orbital',                    // facultatif, voir « Contrat avec l’ISS »
});

moon.show(); // affiche le niveau et charge la 3D
moon.hide(); // le masque, arrête le rendu et libère WebGL
```

- `createMoon(parent, options)` ajoute une `<section class="camp moon">` dans `parent`, masquée au départ. Elle occupe tout l’écran (`position: fixed; inset: 0`).
- Sans `onBack`, le bouton de retour n’est pas affiché.
- `onFinish` est appelé après le décollage du module. L’écran de fin propose ensuite de recommencer.
- Avec un routeur par hash, appelez `show()` en entrant sur la route (par exemple `#/lune`) et `hide()` en la quittant. `show()` peut être rappelé sans risque.
- Le CSS ne modifie pas `body` ni le reste du site hôte. Les variables de couleur sont déclarées sur `.camp`. Si le site garde aussi le niveau Namib, `base.css` est une copie de son `camp.css` : un seul des deux suffit.

## Contrat avec l’ISS et le Namib

Les trois niveaux partagent le `localStorage` du même navigateur.

- **État partagé** `mission-namib:state` (JSON) : la Lune le **lit seulement**, elle ne l’écrit jamais.
  - `lunarProtocol` : écrit par le niveau ISS. Une chaîne (`'balise-auto'`) ou un objet `{ id, at }` (`at` en millisecondes). Ids valides : `double-canal`, `relais-orbital`, `balise-auto` (voir `protocols` dans `moon.json`).
  - `radioTest === 'received'` et l’entrée de journal `{ id: 'radio-test', at }` : écrits par le niveau Namib. Le bilan affiche « Camp du Namib non joué » s’ils manquent.
- **Ordre de priorité du protocole** : option `protocol` du site, puis `lunarProtocol`, puis `?protocole=` dans l’adresse, sinon `double-canal`, affiché comme « protocole par défaut, étape ISS non jouée ». Le niveau ISS n’a donc qu’à écrire `lunarProtocol`.
- **Progression de la Lune** : clé à part `mission-namib:lune`. « ↺ Recommencer » (deux appuis) ou l’écran de fin efface seulement cette clé et garde la même graine.

## Activités

| Activité | Geste dans la scène |
| --- | --- |
| Gonfler la combinaison | Maintenir la valve, relâcher dans la zone verte (28,5 à 31 kPa), puis trouver le joint qui fuit (une partie sur deux). |
| Orienter le panneau solaire | Glisser pour tourner le panneau face au Soleil rasant, puis le verrouiller au-dessus de 95 %. |
| Colmater la fuite de l’habitat | Promener le détecteur « froid / tiède / chaud / brûlant » sur la coque, puis toucher la fuite. |
| Réparer la serre | Une micrométéorite perce le dôme (parfois deux à la suite) : toucher le point qui souffle et givre, puis maintenir la rustine jusqu’à ce que la résine prenne, avant que les plantes ne manquent d’air. |
| Pointer l’antenne vers la Terre | Glisser pour viser la Terre, verrouiller, envoyer un message et attendre l’écho de 2,6 s sans renvoyer. |
| Trier les échantillons | Glisser chaque roche vers le bac sombre (basalte) ou clair (anorthosite). Le rover va la chercher en contournant l’habitat et les bacs, puis la dépose. |
| Vérification du protocole ISS | Selon le protocole : deux canaux à tester (`double-canal`), envoi pendant le passage du satellite relais (`relais-orbital`) ou balise qui émet seule, radio coupée (`balise-auto`). |
| Décollage | Disponible quand tout est fait : compte à rebours, poussière soulevée, puis bilan Namib → ISS → Lune. |

## Contrats à respecter

- **Accessibilité** : chaque action de la scène 3D a un équivalent dans le DOM (bulles focusables, panneau « ⌨ » avec les commandes clavier, régions `role="status"`). Ne remplacez pas ces boutons par des clics uniquement sur le canvas.
- **Sans WebGL** : si la 3D échoue, le niveau reste jouable dans le panneau, avec un bouton « Réessayer ».
- **Mouvement réduit** : `prefers-reduced-motion` coupe les animations de caméra, du rover et des comptes à rebours.
- **Aléatoire rejouable** : valeurs des mini-jeux et décor tirés avec la graine de la partie, toujours cohérents avec les seuils affichés. Une partie sauvegardée garde sa graine.
- **Responsive** : le cadrage de la caméra et l’en-tête s’adaptent au téléphone, à la tablette et au paysage bas.
- **Échelle** : « Représentation hors échelle » reste affiché dans la page.
- **Réseau** : aucun appel externe.
- **Poids** : environ 550 Ko de modèles. Allégez un modèle avant d’en ajouter un.

## Crédits et licences

Voir `Assets/CREDITS.md`. Les modèles en CC BY (Terre, astronaute, Soleil, antenne, fusée, rochers) doivent garder leur crédit visible dans la page (bloc « Crédits et sources » du niveau). Les licences de l’antenne, de la fusée et des deux rochers sont à confirmer avant une publication.
