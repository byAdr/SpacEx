import { createIss } from './features/iss/issPreview.js';

// Page autonome du niveau ISS « Casino orbital ». Un site hôte appelle createIss avec son propre
// retour (onBack) et sa suite (onFinish) : voir README.
createIss(document.querySelector('#content')).show();
