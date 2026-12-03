# Mission Namib — écran d’introduction

Ce dépôt contient uniquement l’écran d’introduction de Mission Namib. Il présente le projet et son équipage dans un générique spatial, puis émet un événement au lancement. Le site de démonstration n’inclut pas la page d’accueil qui doit recevoir le visiteur.

## Lancer la démonstration

Prérequis : Node.js 24 et PHP 8.3 ou ultérieur.

```sh
npm ci
npm run build
php -S 127.0.0.1:8000 -t public
```

Ouvrir <http://127.0.0.1:8000/>. Le navigateur affiche l’intro à la première visite et mémorise ce passage dans `localStorage`. Pour forcer l’intro à des fins de test, ouvrir <http://127.0.0.1:8000/?intro=1>. Le bouton apparaît après 10 secondes. Le lancement ferme l’intro et émet `missionnamib:launch`.

## Intégrer l’intro dans un autre site

À l’autre IA : commence par lire la structure et le point d’entrée du site cible. Garde sa page d’accueil, son routage et ses styles existants. Intègre seulement le composant d’introduction et connecte son événement de lancement au mécanisme déjà utilisé par le site pour afficher la page d’accueil.

### Fichiers à réutiliser

- `src/features/intro/view.php` : balisage de l’écran, texte du générique et bouton de lancement. Si le site cible n’utilise pas PHP, transpose ce balisage dans son système de composants.
- `src/features/intro/view.css` : champ d’étoiles, défilement en perspective, bouton, planète, iris de fermeture et adaptations au mouvement réduit.
- `src/features/intro/index.js` : délai du bouton, mémorisation de la première visite, déclenchement de l’animation et émission de l’événement `missionnamib:launch`.
- `src/main.js` : exemple minimal qui importe le contrôleur et la feuille de style, puis monte l’intro depuis `[data-mission-intro]`.

### Contrat de lancement

Le contrôleur dispatch un événement DOM `missionnamib:launch` après la fin de l’animation. Le conteneur de l’intro est la cible de l’événement et celui-ci remonte dans le DOM. Le site d’accueil peut écouter cet événement sur un ancêtre commun et révéler sa page à ce moment-là :

```js
const site = document.querySelector('#site');
site.addEventListener('missionnamib:launch', () => {
  document.querySelector('#homepage').hidden = false;
});
```

Dans le balisage du site cible, masque la page d’accueil au départ (`hidden` ou une classe CSS) et place l’intro avant elle. Ne supprime pas le contenu du site cible. Si l’intro doit s’afficher à chaque chargement, enlève ou adapte la clé `mission-namib-intro-seen` dans `index.js`. Pour conserver l’affichage une seule fois par navigateur, garde cette mémorisation. Le paramètre `?intro=1` sert à rejouer le générique pendant l’intégration.

Le lancement respecte `prefers-reduced-motion`. En mode test `?intro=1`, les animations peuvent être forcées afin de vérifier la transition. Le bouton apparaît après 10 secondes et la présentation défile sur 28 secondes.