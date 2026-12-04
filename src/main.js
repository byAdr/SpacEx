import './features/exploration/view.css';
import './features/intro/view.css';
import './features/mascot/view.css';
import '../packages/litha-loader/loader.css';
import { mount } from './features/exploration/index.js';
import { mountIntro } from './features/intro/index.js';
import { showLitha } from './features/litha-loader/index.js';
import { mountMascot } from './features/mascot/index.js';
import { createCamp } from './features/camp/campPreview.js';

const intro = document.querySelector('[data-mission-intro]');
const homepage = document.querySelector('[data-homepage]');

intro.addEventListener('missionspacex:launch', async ({ detail }) => {
  intro.hidden = true;
  homepage.hidden = false;
  const exploration = homepage.querySelector('[data-exploration]');
  const companion = exploration.querySelector('[data-mascot]');
  const actions = Object.fromEntries([...exploration.querySelectorAll('a[data-point]')].map((link) => [
    link.dataset.point, () => link.click(),
  ]));
  actions.retry = () => exploration.querySelector('[data-retry]').click();
  actions['camp-guide'] = () => homepage.querySelector('.camp-start:not(:disabled)')?.click();
  const startMascot = mountMascot(companion, actions);
  const space = mount(exploration);
  let camp;
  let campTransition;

  function finishView() {
    startMascot();
    if (document.activeElement === document.body) {
      const section = homepage.querySelector(':scope > section:not([hidden])');
      (section?.querySelector('.camp-panel:not([hidden]) h2') ?? section?.querySelector('h1'))?.focus({ preventScroll: true });
    }
  }

  function showRoute(event, onProgress) {
    campTransition?.abort();
    campTransition = undefined;
    const hash = window.location.hash;
    if (hash === '#/camp') {
      function enterCamp(update) {
        space.hide();
        camp ??= createCamp(homepage, {
          companion,
          onBack: () => { window.location.hash = '#/espace'; },
          onDepart: () => {
            homepage.querySelector('[data-camp-status]').textContent = 'Le rover est parti vers les dunes. Préparation terminée !';
          },
          backLabel: '← Retour en orbite',
        });
        return camp.show({ onProgress: update });
      }
      if (!event) return enterCamp(onProgress);
      const transition = new AbortController();
      campTransition = transition;
      return showLitha(homepage, enterCamp, { signal: transition.signal }).then(() => {
        if (campTransition === transition) campTransition = undefined;
        finishView();
      });
    }

    camp?.hide();
    if (companion.parentElement !== exploration) exploration.append(companion);
    if (event && !hash) {
      space.hide();
      window.location.reload();
      return;
    }
    space.show(event);
  }

  window.addEventListener('hashchange', showRoute);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      campTransition?.abort();
      camp?.hide();
    }
  });
  if (detail.launchedByClick) await showLitha(homepage, (onProgress) => showRoute(undefined, onProgress));
  else await showRoute();
  finishView();
}, { once: true });

mountIntro(intro);
