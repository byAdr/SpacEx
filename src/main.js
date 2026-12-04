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
import { currentRoute, navigate, normalizeLegacyRoute } from './navigation.js';
import { canEnterRoute } from './mission/progression.js';

normalizeLegacyRoute();

const intro = document.querySelector('[data-mission-intro]');
const homepage = document.querySelector('[data-homepage]');

intro.addEventListener('missionspacex:launch', async ({ detail }) => {
  if (!currentRoute()) navigate('#/espace', { notify: false });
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
  let iss;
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
    iss?.hide();
    if (companion.parentElement !== exploration) exploration.append(companion);
    return space.show(event);
  }

  async function departCamp() {
    if (currentRoute() !== '#/camp' || !mission.store.hasDeparted()) return;
    navigate('#/espace', { replace: true, notify: false });
    if (!await loadRoute(() => showSpace())) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    moonTimer = setTimeout(() => {
      if (currentRoute() === '#/espace' && !exploration.querySelector('dialog[open]')) {
        navigate('#/lune');
      }
    }, reduced ? 0 : 1200);
  }

  function showRoute(event, onProgress) {
    cancelTransition();
    const version = ++routeVersion;
    let hash = currentRoute();
    const moonBlocked = !canEnterRoute(hash, mission.store.hasDeparted());
    if (moonBlocked) {
      navigate('#/espace', { replace: true, notify: false });
      hash = '#/espace';
    }
    if (hash === '#/camp') {
      function enterCamp(update) {
        space.hide();
        moon?.hide();
        iss?.hide();
        camp ??= createCamp(homepage, {
          mission,
          companion,
          onBack: () => navigate('#/espace'),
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
        iss?.hide();
        if (companion.parentElement !== exploration) exploration.append(companion);
        const { createMoon } = await import('./features/moon/moonPreview.js');
        if (version !== routeVersion || currentRoute() !== '#/base-lunaire') return;
        moon ??= createMoon(homepage, {
          onBack: () => navigate('#/lune'),
          backLabel: '← Retour en orbite',
        });
        return moon.show({ onProgress: update });
      }
      if (!event) return enterMoon(onProgress);
      return loadRoute(enterMoon);
    }

    if (hash === '#/station') {
      async function enterIss(update) {
        space.hide();
        camp?.hide();
        moon?.hide();
        if (companion.parentElement !== exploration) exploration.append(companion);
        const { createIss } = await import('./features/iss/issPreview.js');
        if (version !== routeVersion || currentRoute() !== '#/station') return;
        iss ??= createIss(homepage, {
          onBack: () => navigate('#/iss'),
          backLabel: '← Retour en orbite',
        });
        return iss.show({ onProgress: update });
      }
      if (!event) return enterIss(onProgress);
      return loadRoute(enterIss);
    }

    if (event && !hash) {
      space.hide();
      camp?.hide();
      moon?.hide();
      iss?.hide();
      window.location.reload();
      return;
    }
    const ready = showSpace(event);
    if (moonBlocked) space.explainMoonLock();
    return ready;
  }

  window.addEventListener('mission:navigate', showRoute);
  window.addEventListener('popstate', (event) => {
    normalizeLegacyRoute();
    showRoute(event);
  });
  window.addEventListener('hashchange', () => {
    if (!window.location.hash) return;
    normalizeLegacyRoute();
    showRoute(new Event('mission:navigate'));
  });
  window.addEventListener('pagehide', (event) => {
    cancelTransition();
    if (!event.persisted) {
      camp?.hide();
      moon?.hide();
      iss?.hide();
    }
  });
  if (detail.launchedByClick) await showLitha(homepage, (onProgress) => showRoute(undefined, onProgress));
  else await showRoute();
  finishView();
}, { once: true });

mountIntro(intro);
