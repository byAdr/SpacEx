# missionspacex-litha-loader

Indicateur de chargement aux couleurs de **Litha Espresso** : une fenêtre modale où une machine à café remplit une tasse pendant que votre application charge. Quand le chargement est terminé, le café est servi et la fenêtre disparaît dans un nuage de vapeur.

- JavaScript natif, **sans dépendance ni framework** (fonctionne aussi avec React, Vue, Angular…).
- Durée **indéterminée** ou **progression réelle** de 0 à 100 %.
- Trois boissons : espresso, café long, cappuccino.
- Couleurs, messages et comportement de fin personnalisables.
- Accessible : fenêtre modale annoncée, barre de progression ARIA, focus gardé dans la fenêtre puis rendu, `prefers-reduced-motion` respecté.
- Léger : 18 Ko de JS et CSS (5 Ko compressés), images optimisées en WebP et SVG (environ 460 Ko au total).

**Démo en ligne :** https://spacex-dun-seven.vercel.app/litha/

## Installation

```sh
npm install missionspacex-litha-loader
```

Avec un bundler (Vite, webpack, Parcel…) :

```js
import { createLithaLoader } from 'missionspacex-litha-loader';
import 'missionspacex-litha-loader/loader.css';
```

Sans outil de build, depuis un CDN :

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/missionspacex-litha-loader/loader.css">
<script type="module">
  import { createLithaLoader } from 'https://cdn.jsdelivr.net/npm/missionspacex-litha-loader/index.js';
</script>
```

## Utilisation

### Durée indéterminée

```js
const loader = createLithaLoader().show();
await fetch('/api/donnees');
await loader.done(); // remplit la tasse, sert le café, ferme la fenêtre
```

Sans progression connue, la tasse monte vite puis ralentit, sans jamais déborder avant `done()`.

### Progression réelle

```js
const loader = createLithaLoader({ drink: 'espresso' }).show();
for (const [index, fichier] of fichiers.entries()) {
  await telecharger(fichier);
  loader.setProgress(((index + 1) / fichiers.length) * 100);
}
await loader.done();
```

La progression ne redescend jamais, même si une valeur plus petite arrive après une plus grande.

### Raccourci pour une tâche

```js
import { withLithaLoader } from 'missionspacex-litha-loader';

const donnees = await withLithaLoader(async (setProgress) => {
  setProgress(30);
  const reponse = await fetch('/api/donnees');
  setProgress(80);
  return reponse.json();
}, { drink: 'cappuccino' });
```

Le loader se ferme même si la tâche échoue.

### Arrêter sans attendre

```js
loader.hide({ immediate: true }); // ferme tout de suite, sans fondu
```

## API

| Méthode | Rôle |
|---|---|
| `createLithaLoader(options)` | Crée un loader. Rien n'apparaît avant `show()`. |
| `loader.show()` | Ouvre la fenêtre en mode indéterminé. Renvoie le loader. |
| `loader.setProgress(n)` | Passe en progression réelle (0 à 100). |
| `loader.done()` | Termine le remplissage. Promesse résolue à la fermeture. |
| `loader.hide({ immediate })` | Ferme la fenêtre, avec ou sans fondu. |
| `loader.isOpen`, `loader.progress` | État courant. |
| `withLithaLoader(tache, options)` | Affiche le loader pendant `tache(setProgress)`. |

## Options

| Option | Défaut | Rôle |
|---|---|---|
| `drink` | `'long'` | `'espresso'`, `'long'` ou `'cappuccino'`. |
| `messages` | 7 messages | Messages affichés à tour de rôle pendant l'attente, ou `false`. |
| `messageInterval` | `2600` | Délai entre deux messages (ms). |
| `doneMessage` | `'Votre café est prêt !'` | Texte affiché quand le café est servi. |
| `autoClose` | `true` | Ferme seul la fenêtre. Avec `false`, un bouton « Déguster » (ou Échap) la ferme. |
| `closeLabel` | `'Déguster'` | Texte de ce bouton. |
| `donePause` | `700` | Pause avant la fermeture automatique (ms). |
| `minDuration` | `2000` | Durée minimale d'un remplissage complet (ms), pour que l'animation reste lisible. |
| `colors` | — | `{ backdrop, text, accent }` : fond, texte, pourcentage et bouton. |
| `label` | `'Chargement en cours'` | Nom accessible de la fenêtre. |
| `inert` | — | Élément(s) rendus inertes pendant le chargement, par exemple `document.querySelector('main')`. |
| `container` | `document.body` | Élément qui reçoit la fenêtre. |

## Personnaliser en CSS

```css
.litha-loader {
  --litha-backdrop: linear-gradient(160deg, #3b2416, #120a06);
  --litha-text: #fff8ef;
  --litha-accent: #f2b75b;
}
```

Toutes les classes sont préfixées `litha-` pour ne pas entrer en conflit avec votre site.

## Accessibilité

- La fenêtre a `role="dialog"` et `aria-modal="true"`. Le focus y entre à l'ouverture, y reste (Tab) et revient à l'élément d'origine à la fermeture.
- La machine est une `progressbar` : `aria-valuenow` en progression réelle, `aria-valuetext` « Préparation en cours » sinon.
- Les messages sont annoncés (`aria-live="polite"`) et toujours écrits : rien ne dépend du son.
- Avec `prefers-reduced-motion: reduce`, la coulée et les transitions s'arrêtent et la tasse se remplit par paliers de 10 %.

## Intégration avec un framework

Le composant ne touche qu'au DOM : appelez-le depuis un effet.

```jsx
// React
useEffect(() => {
  if (!chargement) return undefined;
  const loader = createLithaLoader().show();
  return () => { loader.done(); };
}, [chargement]);
```

```js
// Vue 3
watch(chargement, (actif) => {
  if (actif) loader = createLithaLoader().show();
  else loader?.done();
});
```

## Développement

Ce dossier est la branche [`litha`](https://github.com/byAdr/SpacEx/tree/litha) du dépôt byAdr/SpacEx : elle ne contient que le paquet. Le site [Mission SpacEx](https://spacex-dun-seven.vercel.app/) l'utilise comme loader.

```sh
npm test          # tests (node:test, aucune dépendance)
npx serve .       # puis ouvrir /demo.html
npm pack --dry-run
npm publish
```

## Licence

Code sous licence MIT (voir `LICENSE`). Les visuels de la machine et de la tasse représentent la marque Litha Espresso Chartres et ont été fournis pour le défi de la Nuit de l'Info 2026.
