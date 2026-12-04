import { createMoon } from './features/moon/moonPreview.js';

// Page autonome du niveau « Base lunaire ». Un site hôte appelle createMoon avec son propre
// retour (onBack) et sa suite (onFinish) : voir README.
createMoon(document.querySelector('#content')).show();
