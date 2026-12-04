import { createCamp } from './features/camp/campPreview.js';
import { createMoon } from './features/moon/moonPreview.js';

// Page autonome des niveaux : « #/camp » (par défaut) et « #/lune ».
// Un site hôte branche ici son propre retour et l'étape suivante (voir README).
const root = document.querySelector('#content');
const levels = {
  '#/camp': () => createCamp(root, {
    onDepart: () => {
      document.querySelector('[data-camp-status]').textContent = 'Le rover est parti vers les dunes. Mission du camp terminée !';
    },
  }),
  '#/lune': () => createMoon(root, {
    onBack: () => { window.location.hash = '#/camp'; },
    backLabel: '← Camp du Namib',
  }),
};
const mounted = new Map();
let shown = null;

function route() {
  const hash = levels[window.location.hash] ? window.location.hash : '#/camp';
  if (shown === hash) return;
  mounted.get(shown)?.hide();
  if (!mounted.has(hash)) mounted.set(hash, levels[hash]());
  shown = hash;
  mounted.get(hash).show();
}
window.addEventListener('hashchange', route);
route();
