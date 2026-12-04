import { showLitha } from '../litha-loader/index.js';
import { reportActivity } from '../../mission/activity.js';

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

export function mount(root) {
  const viewport = root.querySelector('[data-viewport]');
  const panel = root.querySelector('[data-status-panel]');
  const status = root.querySelector('[data-status]');
  const retry = root.querySelector('[data-retry]');
  const destination = root.querySelector('[data-destination]');
  const destinationNav = root.querySelector('.space-destinations');
  const targets = new Map([...destinationNav.querySelectorAll('a')].map((link) => [
    destinations.get(link.hash).model, link,
  ]));
  const pointNav = root.querySelector('[data-mission-points]');
  const points = new Map([...pointNav.querySelectorAll('.mission-point')].map((point) => [point.dataset.point, point]));
  const relics = new Map([...root.querySelectorAll('[data-relic]')].map((dialog) => [dialog.dataset.relic, dialog]));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let controller;
  let orbit;

  function closeRelics() {
    for (const relic of relics.values()) relic.close();
  }

  function showDestinations(bodies) {
    for (const [id, link] of targets) link.hidden = !bodies.includes(id);
    destinationNav.hidden = false;
  }

  function showOrbit(model) {
    showDestinations(orbitDestinations.get(model));
    for (const point of points.values()) point.hidden = point.dataset.body !== model;
    pointNav.hidden = false;
    pointNav.querySelector('.mission-point:not([hidden])')?.focus({ preventScroll: true });
    reportActivity(root, 'orbit-arrived', { body: model });
  }

  function showRoute(event) {
    const hash = window.location.hash;
    if (!hash) window.history.replaceState(window.history.state, '', earthOrbitRoute);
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
      showOrbit(details.model);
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

  async function load(event) {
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
      showRoute();
      reportActivity(root, 'render-unavailable');
    }

    try {
      const { mountOrbit } = await import('../../scene/orbit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountOrbit({ viewport, signal: attempt.signal, onContextLost: showError, onFrame: drawOverlay, reducedMotion });
      if (attempt.signal.aborted) return;
      orbit = scene;
      root.dataset.rendered = '';
      panel.hidden = true;
      showRoute();
    } catch {
      showError();
    }
  }

  for (const link of pointNav.querySelectorAll('a')) {
    link.addEventListener('click', async (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash === '#/camp') return;
      event.preventDefault();
      await showLitha(root);
      window.location.assign(link.href);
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
    root.hidden = false;
    if (controller) showRoute(event);
    else {
      showRoute();
      load();
    }
  }

  function hide() {
    root.hidden = true;
    controller?.abort();
    controller = undefined;
    orbit = null;
    closeRelics();
    delete root.dataset.flight;
    delete root.dataset.rendered;
    viewport.style.removeProperty('--warp-level');
  }

  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) hide();
  });
  return { show, hide };
}
