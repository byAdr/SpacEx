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

Ouvrez http://127.0.0.1:8000/. Ajoutez `?seed=1234` pour rejouer exactement la même partie. Le PHP ne fait que servir la page et lire le manifeste Vite, et n’importe quel serveur statique convient pour le niveau lui-même.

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
