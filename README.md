# Mission Namib

Exploration spatiale interactive pour la Nuit de l’Info 2026. Depuis le hublot de l’ISS, on fait défiler la Terre et la Lune pour observer le désert du Namib et la base lunaire. Le site tient sur une seule page, servie à la racine. Il utilise les modèles low poly fournis dans le dépôt et fonctionne avec des ressources locales.

## Démarrer

Utilisez Node.js 24 LTS et PHP 8.3 ou ultérieur.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrez http://127.0.0.1:8000/. Sous PowerShell, utilisez `npm.cmd` si nécessaire. Pour reconstruire le front pendant que PHP tourne, lancez `npm run build:watch` dans un second terminal. En déploiement, servez `public/` avec PHP et incluez les fichiers produits par Vite.

## Périmètre et structure pour les assistants IA

Le périmètre de `core` est le carrousel 3D d’exploration. Les anciens écrans de mission, le routeur par fragments, la sauvegarde et l’API du prototype ont été retirés. Les deux destinations sont des états du carrousel. Leur sélection reste sur la page principale. La Terre et son libellé « Désert du Namib » sont affichés au démarrage.

| Chemin | Responsabilité |
| --- | --- |
| `public/index.php`, `app/assets.php`, `app/layout.php` | Servir le document PHP, lire le manifeste Vite et inclure la vue d’exploration. |
| `src/main.js` | Charger le CSS de la page et monter l’exploration depuis `[data-exploration]`. |
| `src/features/exploration/view.php` | Décrire le hublot, les flèches accessibles, le libellé de destination, le chargement et le bouton de reprise. |
| `src/features/exploration/index.js` | Gérer la destination active, les flèches clavier, le chargement à la demande et les erreurs. Mettre à jour la région `aria-live` à la fin de la rotation. |
| `src/features/exploration/view.css` | Dessiner le cadre, la vitre et le ciel. Animer les traînées cartoon et la pression des boutons selon `data-turn`. |
| `src/scene/orbit.js` | Charger et centrer les modèles, cadrer le hublot, calculer une rotation 3D d’un demi-tour et libérer WebGL. |
| `src/scene/orbit.test.js` | Vérifier le chargement des fichiers réels et les positions du carrousel. |
| `Assets/earth.glb`, `Assets/moon.fbx` | Sources des deux modèles low poly. Vite les copie au build grâce aux imports `?url`. |

### Contrats à préserver

- `mountOrbit({ viewport, signal, onContextLost, selected })` crée le rendu et fournit `turn(direction, immediate, onDone)`. La direction vaut `-1` ou `1`. Une destination occupe l’avant du hublot et un changement effectue un demi-tour dans la direction choisie.
- Le JavaScript de la vue déclenche la 3D et les effets CSS ensemble. `prefers-reduced-motion` rend le changement immédiat et coupe les traînées. Les boutons conservent leur focus pendant la rotation.
- Une tentative de chargement possède un `AbortController`. En cas de perte du contexte ou d’échec de ressource, la vue propose « Réessayer ». L’annulation arrête les téléchargements et le rendu et libère les ressources.
- Conserver les modèles fournis dans `Assets/`. Régler la taille, l’orientation et l’éclairage dans le moteur. Ajouter les effets décoratifs dans le CSS.

Le modèle de la Terre est fourni sous licence CC BY 4.0, créditée dans la page. Les tailles, le relief et les distances sont stylisés. [Low Poly Earth par Konstantin Keller](https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb), [licence CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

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

Dans le navigateur, basculez de la Terre vers la Lune puis revenez vers la Terre. Vérifiez le clic, le tactile à 360 px, la navigation avec Tab puis Flèche gauche et Flèche droite, le mode de mouvement réduit et la relance après un échec WebGL ou de chargement de modèle.
