import { showLitha } from '../litha-loader/index.js';
import { mountMissionCockpit } from '../cockpit/index.js';
import { reportActivity } from '../../mission/activity.js';
import { currentRoute, navigate, routeFromURL } from '../../navigation.js';
import { canEnterRoute, moonLockMessage } from '../../mission/progression.js';

const earthOrbitRoute = '#/espace';
const destinations = new Map([
  [earthOrbitRoute, { model: 'earth', heading: 'Terre' }],
  ['#/iss', { model: 'station', heading: 'ISS' }],
  ['#/lune', { model: 'moon', heading: 'Lune' }],
]);

const initialBodies = ['earth', 'moon'];

export const orbitDestinations = new Map([
  ['earth', ['station', 'moon']],
  ['station', ['earth', 'moon']],
  ['moon', ['earth']],
]);

export function mount(root, { isNamibComplete = () => false } = {}) {
  const viewport = root.querySelector('[data-viewport]');
  const panel = root.querySelector('[data-status-panel]');
  const status = root.querySelector('[data-status]');
  const retry = root.querySelector('[data-retry]');
  const destination = root.querySelector('[data-destination]');
  const destinationNav = root.querySelector('.space-destinations');
  const targets = new Map([...destinationNav.querySelectorAll('a')].map((link) => [
    destinations.get(routeFromURL(link.href, document.documentElement.dataset.appBase)).model, link,
  ]));
  const pointNav = root.querySelector('[data-mission-points]');
  const points = new Map([...pointNav.querySelectorAll('.mission-point')].map((point) => [point.dataset.point, point]));
  const namib = points.get('namib');
  const namibLabel = namib.querySelector('span');
  const relics = new Map([...root.querySelectorAll('[data-relic]')].map((dialog) => [dialog.dataset.relic, dialog]));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cockpitDialog = root.querySelector('[data-mission-cockpit]');
  const cockpit = mountMissionCockpit(cockpitDialog, reducedMotion);
  const moonNotice = root.querySelector('[data-moon-lock-notice]');
  let controller;
  let orbit;

  function explainMoonLock() {
    moonNotice.textContent = moonLockMessage;
    moonNotice.hidden = false;
  }

  function refreshMoonLock() {
    const locked = !isNamibComplete();
    for (const link of [targets.get('moon'), points.get('lunar-base')]) {
      link.toggleAttribute('data-locked', locked);
      if (locked) link.setAttribute('aria-disabled', 'true');
      else link.removeAttribute('aria-disabled');
    }
    const moonLink = targets.get('moon');
    moonLink.setAttribute('aria-label', locked ? `Lune verrouillée. ${moonLockMessage}` : 'Lune — Base lunaire');
    moonLink.querySelector('span').textContent = locked ? 'Lune · Verrouillée' : 'Lune';
    points.get('lunar-base').querySelector('span').textContent = locked ? '🔒 Base lunaire' : 'Base lunaire';
    orbit?.setMoonLocked(locked);
    if (!locked) moonNotice.hidden = true;
  }

  function closeRelics() {
    for (const relic of relics.values()) relic.close();
  }

  function showDestinations(bodies) {
    for (const [id, link] of targets) link.hidden = !bodies.includes(id);
    destinationNav.hidden = false;
  }

  function showOrbit(model, returnFocus) {
    showDestinations(orbitDestinations.get(model));
    for (const point of points.values()) point.hidden = point.dataset.body !== model;
    const namibCompleted = model === 'earth' && isNamibComplete();
    if (model === 'earth') {
      namib.toggleAttribute('data-completed', namibCompleted);
      namibLabel.textContent = namibCompleted ? 'Désert du Namib ✓ Terminé' : 'Désert du Namib';
    }
    pointNav.hidden = false;
    if (!returnFocus) pointNav.querySelector('.mission-point:not([hidden])')?.focus({ preventScroll: true });
    else if (document.activeElement === document.body) returnFocus.focus({ preventScroll: true });
    reportActivity(root, 'orbit-arrived', { body: model, namibCompleted });
  }

  function showRoute(event, returnFocus) {
    refreshMoonLock();
    const hash = currentRoute();
    const details = destinations.get(hash || earthOrbitRoute);
    closeRelics();
    pointNav.hidden = true;
    destinationNav.hidden = true;

    if (!details) {
      orbit?.aimAt(initialBodies);
      showDestinations(initialBodies);
      destination.textContent = 'Destinations disponibles : Terre et Lune.';
      if (event) targets.get(initialBodies[0]).focus({ preventScroll: true });
      reportActivity(root, 'exploration-ready');
      return;
    }

    function revealOrbit() {
      destination.textContent = `En orbite : ${details.heading}.`;
      showOrbit(details.model, returnFocus);
    }

    if (!orbit) {
      revealOrbit();
      return;
    }

    destination.textContent = `En route vers ${details.heading}.`;
    const immediate = reducedMotion.matches || !event;
    if (!immediate) reportActivity(root, 'orbit-travel');
    orbit.navigate(details.model, orbitDestinations.get(details.model), immediate, revealOrbit);
  }

  function placeControl(control, x, y) {
    control.style.setProperty('--target-x', `${Math.round(x)}px`);
    control.style.setProperty('--target-y', `${Math.round(y)}px`);
  }

  function drawOverlay({ bodies, sites, phase, speed }) {
    for (const { id, x, y, diameter } of bodies) {
      const link = targets.get(id);
      placeControl(link, x, y);
      link.style.setProperty('--target-size', `${Math.round(diameter)}px`);
    }
    for (const { id, x, y, visible } of sites) {
      const point = points.get(id);
      placeControl(point, x, y);
      point.toggleAttribute('data-behind', !visible);
      const relic = relics.get(id);
      if (relic?.open) {
        placeControl(relic, x, y);
        relic.toggleAttribute('data-behind', !visible);
      }
    }
    viewport.style.setProperty('--warp-level', speed);
    if (root.dataset.flight !== phase) root.dataset.flight = phase;
  }

  async function load(event, returnFocus) {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    panel.hidden = false;
    retry.hidden = true;
    status.textContent = 'Chargement de la vue spatiale…';
    if (event) reportActivity(root, 'render-retry');

    function showError() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      orbit = null;
      delete root.dataset.flight;
      delete root.dataset.rendered;
      viewport.style.removeProperty('--warp-level');
      panel.hidden = false;
      retry.hidden = false;
      status.textContent = 'La vue 3D est indisponible. Réessayez pour recharger la scène.';
      showRoute(undefined, returnFocus);
      reportActivity(root, 'render-unavailable');
    }

    try {
      const { mountOrbit } = await import('../../scene/orbit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountOrbit({ viewport, signal: attempt.signal, onContextLost: showError, onFrame: drawOverlay, reducedMotion, moonLocked: !isNamibComplete() });
      if (attempt.signal.aborted) return;
      orbit = scene;
      root.dataset.rendered = '';
      panel.hidden = true;
      showRoute(undefined, returnFocus);
      await scene.shipReady;
    } catch {
      showError();
    }
  }

  function stopOrbit() {
    controller?.abort();
    controller = undefined;
    orbit = null;
    delete root.dataset.flight;
    delete root.dataset.rendered;
    viewport.style.removeProperty('--warp-level');
  }

  for (const link of pointNav.querySelectorAll('a')) {
    link.addEventListener('click', async (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!canEnterRoute(routeFromURL(link.href, document.documentElement.dataset.appBase), isNamibComplete())) {
        explainMoonLock();
        return;
      }
      if (cockpitDialog.open) return;
      const route = window.location.href;
      const focused = root.contains(document.activeElement) ? document.activeElement : link;
      const confirmed = await cockpit.open({
        name: link.textContent.trim(),
        target: link.dataset.body,
        board: () => orbit?.enterCockpit(),
        releaseOrbit: () => {
          if (controller && !controller.signal.aborted) stopOrbit();
        },
      });
      if (root.hidden || window.location.href !== route) return;
      orbit?.cancelBoarding();
      if (!confirmed) {
        if (!controller) void load(undefined, focused);
        else if (document.activeElement === document.body) focused.focus({ preventScroll: true });
        return;
      }

      // Local levels keep the shared loader open until their scene is ready.
      const next = routeFromURL(link.href, document.documentElement.dataset.appBase);
      if (!['#/camp', '#/base-lunaire', '#/station'].includes(next)) await showLitha(root);
      if (window.location.href === route) {
        if (next) navigate(next);
        else window.location.assign(link.href);
      }
    });
  }
  for (const link of targets.values()) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const route = routeFromURL(link.href, document.documentElement.dataset.appBase);
      if (!canEnterRoute(route, isNamibComplete())) {
        explainMoonLock();
        return;
      }
      navigate(route);
    });
  }
  for (const [site, relic] of relics) {
    const point = points.get(site);
    const photo = relic.querySelector('img');
    const showSignal = () => { relic.dataset.ready = ''; };

    photo.addEventListener('load', showSignal);
    photo.addEventListener('error', showSignal);
    relic.addEventListener('animationend', ({ target, animationName }) => {
      if (target !== relic || (animationName !== 'relic-power-off' && animationName !== 'relic-fade')) return;
      relic.close();
      if (photo.naturalWidth) reportActivity(root, 'transmission-received', { site });
    });
    point.addEventListener('click', () => {
      const { x, y, width, height } = point.getBoundingClientRect();
      placeControl(relic, x + width / 2, y + height / 2);
      relic.removeAttribute('data-behind');
      if (photo.complete) showSignal();
      relic.showModal();
    });
  }

  function show(event) {
    cockpit.close();
    moonNotice.hidden = true;
    root.hidden = false;
    if (controller) showRoute(event);
    else {
      showRoute();
      return load();
    }
  }

  function hide() {
    cockpit.close();
    root.hidden = true;
    stopOrbit();
    closeRelics();
  }

  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) hide();
  });
  return { show, hide, explainMoonLock };
}
