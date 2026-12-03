# Mission Namib

Exploration interactive pour la Nuit de l’Info 2026. Le vaisseau part de la gauche et suit un trajet en pointillés qui passe par la Terre, l’ISS et la Lune. Cliquez sur une destination pour y envoyer le vaisseau et découvrir son aperçu en gros plan.

## Démarrer

Utilisez Node.js 24 LTS et PHP 8.3 ou ultérieur.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/. Sous PowerShell, utilisez `npm.cmd` si nécessaire. Pour reconstruire le front pendant que PHP tourne, lancez `npm run build:watch` dans un second terminal. En déploiement, servez `public/` avec PHP et incluez les fichiers produits par Vite.

## Périmètre et structure pour les assistants IA

La page racine affiche les trois destinations ensemble. Les liens et les annonces d’arrivée sont accessibles au clavier et aux lecteurs d’écran.

| Chemin | Responsabilité |
| --- | --- |
| `public/index.php`, `app/assets.php`, `app/layout.php` | Servir le document PHP, lire le manifeste Vite et inclure la vue d’exploration. |
| `src/main.js` | Charger les styles et monter l’exploration depuis `[data-exploration]`. |
| `src/features/exploration/view.php` | Afficher les liens de destination, l’aperçu et la relance en cas d’erreur. |
| `src/features/exploration/index.js` | Charger le moteur à la demande, synchroniser les liens et ouvrir l’aperçu à l’arrivée. |
| `src/features/exploration/view.css` | Dessiner le champ d’étoiles, les traînées et le halo d’arrivée. |
| `src/scene/orbit.js` | Charger les modèles, calculer le trajet et piloter le vaisseau et la caméra. |
| `src/scene/orbit.test.js` | Vérifier les modèles, l’ordre des destinations et les phases du vol. |
| `Assets/earth.glb`, `Assets/moon.fbx`, `Assets/spaceship.obj` | Modèles low poly copiés par Vite grâce aux imports `?url`. |

### Contrats à préserver

- `mountOrbit({ viewport, signal, onContextLost, onFrame })` fournit `navigate(stop, immediate, onDone)`. Les étapes 1 à 3 correspondent à la Terre, l’ISS et la Lune. L’étape 0 rétablit la carte en gardant la position du vaisseau. `onFrame` transmet la projection du vaisseau et des destinations à l’interface.
- Un nouveau choix remplace le vol en cours. `prefers-reduced-motion` rend l’arrivée immédiate et désactive la traînée, le halo et les étoiles filantes.
- La vue propose « Réessayer » si WebGL ou un modèle échoue. L’annulation arrête les téléchargements et libère le moteur, le contexte et les modèles.
- Les liens `#/camp`, `#/iss` et `#/lune` ouvrent les aperçus des destinations. Ils restent visibles sous le bouton de relance en cas d’échec de la 3D. Le vaisseau se charge séparément.
- Conserver les modèles fournis dans `Assets/`. Régler la taille, l’orientation et l’éclairage dans le moteur. Ajouter les effets décoratifs dans le CSS.

Le modèle de la Terre est fourni par Konstantin Keller sous licence CC BY 4.0. Il est cadré, mis à l’échelle et éclairé par le moteur. Les tailles, le relief et les distances sont stylisés. [Low Poly Earth](https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb), [licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Le vaisseau `Lo_poly_Spaceship_01` est une création de Liz Reddington sous licence CC BY 3.0. Le moteur adapte son échelle, son orientation et ses couleurs. [Liz Reddington sur Poly Pizza](https://poly.pizza/u/Liz%20Reddington), [licence CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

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

Dans le navigateur, vérifiez les quatre positions en portrait et en paysage. Sélectionnez une destination à la souris, au clavier ou au toucher. Le vaisseau suit les pointillés avant le zoom. Changez de destination pendant le vol, revenez à la carte depuis l’aperçu et vérifiez le mouvement réduit ainsi que les liens de secours avec WebGL désactivé.
