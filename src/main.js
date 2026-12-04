import { createCamp } from './features/camp/campPreview.js';

// Page autonome du niveau : le camp occupe tout l'écran dès l'ouverture.
// Un site hôte branche ici son propre retour et l'étape suivante (voir README).
const camp = createCamp(document.querySelector('#content'), {
  onDepart: () => {
    document.querySelector('[data-camp-status]').textContent = 'Le rover est parti vers les dunes. Mission du camp terminée !';
  },
});
camp.show();
