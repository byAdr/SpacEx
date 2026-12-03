import './styles/base.css';
import { createMission } from './mission/store.js';
import { createRouter } from './router.js';

const mission = createMission();
const root = document.querySelector('#view');
const error = document.querySelector('#route-error');
const links = [...document.querySelectorAll('header nav a')];
const modules = import.meta.glob('./features/*/index.js');
const routes = Object.fromEntries(links.map((link) => {
  const route = link.hash.slice(2);
  return [route, {
    link,
    template: document.getElementById(`view-${route}`),
    load: modules[`./features/${route}/index.js`],
  }];
}));

const router = createRouter({ routes, root, error, mission });
const renderRoute = () => router.show(window.location.hash);
const lightView = document.querySelector('#light-view');
const storageStatus = document.querySelector('#storage-status');

function renderPreferences(snapshot) {
  lightView.checked = snapshot.preferences.lightView;
  storageStatus.textContent = snapshot.persistent ? '' :
    'Sauvegarde indisponible. La mission reste en mémoire jusqu’à la fermeture de la page.';
}

renderPreferences(mission.getSnapshot());
mission.subscribe((snapshot, event) => {
  renderPreferences(snapshot);
  if (event?.type === 'mission.reset') router.show(window.location.hash, { focus: false });
});
lightView.addEventListener('change', () => mission.actions.setLightView(lightView.checked));
document.querySelector('#reset-mission').addEventListener('click', mission.actions.reset);
document.querySelector('#skip-to-content').addEventListener('click', (event) => {
  event.preventDefault();
  document.querySelector('#content').focus();
});
window.addEventListener('hashchange', renderRoute);
router.show(window.location.hash, { focus: false });
