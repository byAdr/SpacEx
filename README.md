# Intégrer le chargement Litha Espresso à un autre site

Ces instructions permettent à une autre IA de reprendre l’animation de la cafetière à l’identique. Le composant repose sur du HTML, du CSS et un module JavaScript natif. Un site statique peut l’utiliser avec son serveur HTTP habituel.

## 1. Copier les fichiers

Copie le dossier `packages/litha-loader/` dans le répertoire des ressources du site cible. Conserve les noms et la structure des chemins.

```text
litha-loader/
├── animate.js
├── loader.css
└── assets/
    ├── coffee-interior-supplied.png
    ├── cup-litha-supplied.png
    ├── cup-supplied-mask.svg
    ├── cup-supplied-window-mask.svg
    ├── machine-litha-cartoon-v2-optimized.webp
    └── machine-litha-green.svg
```

Les chemins des images et des masques sont relatifs à `loader.css`. Avec un outil de compilation, fais traiter ce CSS par la chaîne du site. Pour un site statique, sers le dossier entier et charge `loader.css` avec une balise `<link>`. Le modèle PHP du projet ne contient que du HTML. Il est donc possible d’en reprendre le balisage directement.

## 2. Ajouter le gabarit et charger le CSS

Adapte les chemins ci-dessous au site cible. Place le gabarit comme frère du contenu à bloquer, par exemple juste après `<main>`. Le DOM du chargeur est cloné près du gabarit à chaque lancement.

```html
<!-- Dans <head> -->
<link rel="stylesheet" href="./litha-loader/loader.css">

<!-- Dans <body> -->
<main id="content">
  <!-- Contenu du site cible -->
</main>

<template data-litha-template>
  <div class="litha-loader" data-litha-loader role="status" aria-label="Chargement Litha Espresso">
    <div class="machine" role="img" aria-label="Machine Litha préparant un café">
      <div class="machine-image"></div>
      <div class="stream stream-left"></div>
      <div class="stream stream-right"></div>
      <div class="cup">
        <div class="coffee-window" aria-hidden="true">
          <div class="coffee-image"></div>
        </div>
        <div class="cup-image"></div>
      </div>
    </div>
  </div>
</template>
```

Les classes des jets, de la machine, du gobelet et du masque sont utilisées par le CSS et le module JavaScript. Conserve-les, ainsi que l’ordre du balisage. Le fichier source se trouve dans `src/features/litha-loader/view.php`.

## 3. Déclencher le chargement

Ajoute ce module au site, par exemple sous `loading.js`. Le chargeur rend le contenu temporairement inerte, joue le café, attend le fondu puis rétablit l’accès et le focus. Joue une seule animation à la fois et garde le gabarit accessible même si le contenu principal est démonté pendant une navigation.

```js
import { playLitha } from './litha-loader/animate.js';

let currentLoading;

export function showLitha() {
  if (currentLoading) return currentLoading;
  currentLoading = runLoading().finally(() => { currentLoading = undefined; });
  return currentLoading;
}

async function runLoading() {
  const template = document.querySelector('[data-litha-template]');
  const content = document.querySelector('#content');
  if (!template?.content.firstElementChild || !content) return;

  const overlay = template.content.firstElementChild.cloneNode(true);
  const focused = document.activeElement;
  const wasInert = content.inert;
  content.inert = true;
  template.after(overlay);

  try {
    await playLitha(overlay);
    overlay.dataset.exiting = '';
    const fade = overlay.getAnimations().find(({ animationName }) =>
      animationName === 'litha-veil-out'
    );
    await fade?.finished;
  } catch {
    // Une erreur d’animation ne doit pas bloquer le site.
  } finally {
    overlay.remove();
    content.inert = wasInert;
    if (!wasInert && focused instanceof HTMLElement && content.contains(focused)) {
      focused.focus({ preventScroll: true });
    }
  }
}
```

- **Au démarrage** : dans le module d’entrée, lance `showLitha()` pendant que la page ou son interface s’initialise.
- **Avant un changement de page** : lors d’un clic normal sur un lien, empêche la navigation par défaut, attends `showLitha()` puis appelle `window.location.assign(lien.href)`. Laisse les clics modifiés ouvrir normalement un nouvel onglet. Dans une application avec un routeur, appelle sa méthode de navigation à la place.
- **Pendant un travail asynchrone** : lance le chargement en parallèle de l’opération et gère séparément le résultat ou l’erreur de l’opération. Le gobelet indique la progression de l’animation, pas celle du réseau. L’API actuelle exporte `playLitha(root, { signal })` si le site a besoin de pouvoir l’annuler.

Le module `src/features/litha-loader/index.js` montre l’adaptateur utilisé par ce dépôt. `src/main.js` montre comment lancer le café au démarrage.

## 4. Vérifier l’intégration

Sur le site cible, vérifie que les six ressources se chargent, que les deux jets tombent dans le gobelet, que les LED passent au vert pendant une seconde et que le fondu rend les commandes à la page. Contrôle le clavier, un écran étroit, le mode mouvement réduit et deux ouvertures successives. Si le thème possède des superpositions, ajuste le `z-index` de `.litha-loader` dans le CSS du site.
