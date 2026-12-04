import './features/exploration/view.css';
import './features/intro/view.css';
import './features/mascot/view.css';
import '../packages/litha-loader/loader.css';
import { mount } from './features/exploration/index.js';
import { mountIntro } from './features/intro/index.js';
import { showLitha } from './features/litha-loader/index.js';
import { mountMascot } from './features/mascot/index.js';

const intro = document.querySelector('[data-mission-intro]');
const homepage = document.querySelector('[data-homepage]');

intro.addEventListener('missionspacex:launch', async ({ detail }) => {
  intro.hidden = true;
  const loading = detail.launchedByClick ? showLitha(homepage) : null;
  homepage.hidden = false;
  const exploration = homepage.querySelector('[data-exploration]');
  const actions = Object.fromEntries([...exploration.querySelectorAll('a[data-point]')].map((link) => [
    link.dataset.point, () => link.click(),
  ]));
  actions.retry = () => exploration.querySelector('[data-retry]').click();
  const startMascot = mountMascot(exploration.querySelector('[data-mascot]'), actions);
  mount(exploration);
  await loading;
  startMascot();
  if (document.activeElement === document.body) homepage.querySelector('h1').focus({ preventScroll: true });
}, { once: true });

mountIntro(intro);
