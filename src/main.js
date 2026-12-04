import './features/exploration/view.css';
import './features/cockpit/view.css';
import './features/intro/view.css';
import './features/mascot/view.css';
import '../packages/litha-loader/loader.css';
import { mount } from './features/exploration/index.js';
import { mountIntro } from './features/intro/index.js';
import { showLitha } from './features/litha-loader/index.js';
import { mountMascot } from './features/mascot/index.js';
import { createCamp, createCampMission } from './features/camp/campPreview.js';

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
  const mission = createCampMission();
  const space = mount(exploration, { isNamibComplete: mission.store.hasDeparted });
  let camp;
  let moon;
  let routeTransition;
  let routeVersion = 0;
  let moonTimer;

  function finishView() {
    startMascot();
    if (document.activeElement === document.body) {
      const section = homepage.querySelector(':scope > section:not([hidden])');
      (section?.querySelector('.camp-panel:not([hidden]) h2') ?? section?.querySelector('h1'))?.focus({ preventScroll: true });
    }
  }

  function cancelTransition() {
    routeTransition?.abort();
    routeTransition = undefined;
    clearTimeout(moonTimer);
  }

  async function loadRoute(render) {
    const transition = new AbortController();
    routeTransition = transition;
    await showLitha(homepage, render, { signal: transition.signal });
    if (routeTransition !== transition) return false;
    routeTransition = undefined;
    finishView();
    return true;
  }

  function showSpace(event) {
    camp?.hide();
    moon?.hide();
    if (companion.parentElement !== exploration) exploration.append(companion);
    return space.show(event);
  }

  async function departCamp() {
    if (window.location.hash !== '#/camp' || !mission.store.hasDeparted()) return;
    window.history.replaceState(window.history.state, '', '#/espace');
    if (!await loadRoute(() => showSpace())) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    moonTimer = setTimeout(() => {
      if (window.location.hash === '#/espace' && !exploration.querySelector('dialog[open]')) {
        window.location.hash = '#/lune';
      }
    }, reduced ? 0 : 1200);
  }

  function showRoute(event, onProgress) {
    cancelTransition();
    const version = ++routeVersion;
    const hash = window.location.hash;
    if (hash === '#/camp') {
      function enterCamp(update) {
        space.hide();
        moon?.hide();
        camp ??= createCamp(homepage, {
          mission,
          companion,
          onBack: () => { window.location.hash = '#/espace'; },
          onDepart: departCamp,
          backLabel: '← Retour en orbite',
        });
        return camp.show({ onProgress: update });
      }
      if (!event) return enterCamp(onProgress);
      return loadRoute(enterCamp);
    }

    if (hash === '#/base-lunaire') {
      async function enterMoon(update) {
        space.hide();
        camp?.hide();
        if (companion.parentElement !== exploration) exploration.append(companion);
        const { createMoon } = await import('./features/moon/moonPreview.js');
        if (version !== routeVersion || window.location.hash !== '#/base-lunaire') return;
        moon ??= createMoon(homepage, {
          onBack: () => { window.location.hash = '#/lune'; },
          backLabel: '← Retour en orbite',
        });
        return moon.show({ onProgress: update });
      }
      if (!event) return enterMoon(onProgress);
      return loadRoute(enterMoon);
    }

    if (event && !hash) {
      space.hide();
      window.location.reload();
      return;
    }
    void showSpace(event);
  }

  window.addEventListener('hashchange', showRoute);
  window.addEventListener('pagehide', (event) => {
    cancelTransition();
    if (!event.persisted) {
      camp?.hide();
      moon?.hide();
    }
  });
  if (detail.launchedByClick) await showLitha(homepage, (onProgress) => showRoute(undefined, onProgress));
  else await showRoute();
  finishView();
}, { once: true });

mountIntro(intro);
