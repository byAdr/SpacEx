# Mission Namib

Exploration interactive pour la Nuit de l’Info 2026. Suivez le vaisseau de dos et cliquez sur la destination à l’horizon pour lancer un saut en hyperespace. Le trajet va de la Terre à l’ISS puis revient sur Terre.

## Démarrer

Utilisez Node.js 24 LTS et PHP 8.3 ou ultérieur.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/. Sous PowerShell, utilisez `npm.cmd` si nécessaire. Pour reconstruire le front pendant que PHP tourne, lancez `npm run build:watch` dans un second terminal. En déploiement, servez `public/` avec PHP et incluez les fichiers produits par Vite.

## Périmètre et structure pour les assistants IA

La page racine affiche la prochaine destination. Les liens et les annonces d’arrivée sont accessibles au clavier et aux lecteurs d’écran.

| Chemin | Responsabilité |
| --- | --- |
| `public/index.php`, `app/assets.php`, `app/layout.php` | Servir le document PHP, lire le manifeste Vite et inclure la vue d’exploration. |
| `src/main.js` | Charger les styles et monter l’exploration depuis `[data-exploration]`. |
| `src/features/exploration/view.php` | Afficher la destination, l’aperçu, le lien GitHub et la relance en cas d’erreur. |
| `src/features/exploration/index.js` | Charger le moteur à la demande, synchroniser les liens et ouvrir l’aperçu à l’arrivée. |
| `src/features/exploration/view.css` | Dessiner le fond spatial et le voile d’hyperespace. |
| `src/scene/orbit.js` | Charger les modèles et animer le vaisseau, les étoiles en profondeur et l’approche. |
| `src/scene/orbit.test.js` | Vérifier les modèles, l’ordre des destinations et les phases du vol. |
| `Assets/earth.glb`, `Assets/moon.fbx`, `Assets/spaceship.obj` | Modèles low poly copiés par Vite grâce aux imports `?url`. |

### Contrats à préserver

- `mountOrbit({ viewport, signal, onContextLost, onFrame, reducedMotion })` fournit `aimAt(id)` pour cadrer la prochaine destination et `navigate(immediate, onDone)` pour effectuer le saut. `onFrame` aligne le lien HTML sur la projection du modèle 3D.
- `prefers-reduced-motion` rend les arrivées immédiates et garde le vaisseau et les étoiles immobiles. Le moteur met son rendu en pause quand l’onglet est masqué.
- La vue propose « Réessayer » si WebGL ou un modèle échoue. L’annulation arrête les téléchargements et libère le moteur, le contexte et les modèles.
- Les liens directs `#/camp`, `#/iss` et `#/lune` ouvrent les aperçus. La Lune reste disponible par son lien direct. En cas d’échec de la 3D, le lien de la prochaine destination reste utilisable.
- Conserver les modèles fournis dans `Assets/`. Régler la taille, l’orientation et l’éclairage dans le moteur. Ajouter les effets décoratifs dans le CSS.

Le modèle de la Terre est fourni par Konstantin Keller sous licence CC BY 4.0. Il est cadré, mis à l’échelle et éclairé par le moteur. Les tailles, le relief et les distances sont stylisés. [Low Poly Earth](https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb), [licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Le vaisseau `Lo_poly_Spaceship_01` est une création de Liz Reddington sous licence CC BY 3.0. Le moteur adapte son échelle, son orientation et ses couleurs. [Liz Reddington sur Poly Pizza](https://poly.pizza/u/Liz%20Reddington), [licence CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

Le lien vers le dépôt utilise le pictogramme GitHub. [Octicons de GitHub](https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg)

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

Dans le navigateur, vérifiez le cadrage du vaisseau en portrait et en paysage. Effectuez les trois sauts dans l’ordre à la souris, au clavier ou au toucher. Vérifiez le lien GitHub, le mouvement réduit et le parcours de secours avec WebGL désactivé.
