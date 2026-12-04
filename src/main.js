import './features/exploration/view.css';
import './features/intro/view.css';
import '../packages/litha-loader/loader.css';
import { mount } from './features/exploration/index.js';
import { mountIntro } from './features/intro/index.js';
import { showLitha } from './features/litha-loader/index.js';

const intro = document.querySelector('[data-mission-intro]');
const homepage = document.querySelector('[data-homepage]');

intro.addEventListener('missionspacex:launch', async ({ detail }) => {
  intro.hidden = true;
  const loading = detail.launchedByClick ? showLitha(homepage) : null;
  homepage.hidden = false;
  mount(homepage.querySelector('[data-exploration]'));
  await loading;
  if (document.activeElement === document.body) homepage.querySelector('h1').focus({ preventScroll: true });
}, { once: true });

mountIntro(intro);
