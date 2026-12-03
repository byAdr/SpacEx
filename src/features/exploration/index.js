const destinations = new Map([
  ['#/camp', { model: 'earth', heading: 'Terre' }],
  ['#/iss', { model: 'station', heading: 'ISS' }],
  ['#/lune', { model: 'moon', heading: 'Lune' }],
]);

const missions = new Map([
  ['namib', {
    name: 'Camp du Namib',
    description: 'Le camp est le point de départ du raid et du test radio dans le Namib.',
  }],
  ['analysis', {
    name: 'Poste d’analyse de l’ISS',
    description: 'Effectue le test radio du Namib pour accéder au poste d’analyse de l’ISS.',
  }],
  ['lunar-base', {
    name: 'Base lunaire',
    description: 'Choisis le protocole de communication à bord de l’ISS pour accéder à la base lunaire.',
  }],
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
  const points = new Map([...pointNav.querySelectorAll('button')].map((button) => [button.dataset.point, button]));
  const chartres = points.get('chartres');
  const preview = root.querySelector('[data-preview]');
  const previewTitle = preview.querySelector('h2');
  const previewDetails = preview.querySelector('[data-preview-details]');
  const relic = root.querySelector('[data-relic]');
  const relicPhoto = relic.querySelector('img');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let controller;
  let orbit;
  function showDestinations(bodies) {
    for (const [id, link] of targets) link.hidden = !bodies.includes(id);
    destinationNav.hidden = false;
  }

  function showOrbit(model) {
    showDestinations(orbitDestinations.get(model));
    for (const point of points.values()) point.hidden = point.dataset.body !== model;
    pointNav.hidden = false;
    if (!preview.open) pointNav.querySelector('button:not([hidden])')?.focus({ preventScroll: true });
  }

  function showRoute(event) {
    const details = destinations.get(window.location.hash);
    preview.close();
    relic.close();
    pointNav.hidden = true;

    if (!details) {
      showDestinations(initialBodies);
      orbit?.aimAt(initialBodies);
      destination.textContent = 'Destinations disponibles : Terre et Lune.';
      return;
    }

    destinationNav.hidden = true;
    if (!orbit) {
      showOrbit(details.model);
      return;
    }

    orbit.aimAt(initialBodies);
    destination.textContent = `En route vers ${details.heading}.`;
    orbit.navigate(details.model, orbitDestinations.get(details.model), reducedMotion.matches || !event, () => {
      destination.textContent = `En orbite : ${details.heading}.`;
      showOrbit(details.model);
    });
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
      if (point === chartres && relic.open) {
        placeControl(relic, x, y);
        relic.toggleAttribute('data-behind', !visible);
      }
    }
    viewport.style.setProperty('--warp-level', speed);
    if (root.dataset.flight !== phase) root.dataset.flight = phase;
  }

  async function load() {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    panel.hidden = false;
    retry.hidden = true;
    status.textContent = 'Chargement de la vue spatiale…';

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

  for (const [id, { name, description }] of missions) {
    points.get(id).addEventListener('click', () => {
      previewTitle.textContent = name;
      previewDetails.textContent = description;
      preview.showModal();
    });
  }
  relicPhoto.addEventListener('load', () => { relic.dataset.ready = ''; });
  chartres.addEventListener('click', () => {
    const { x, y, width, height } = chartres.getBoundingClientRect();
    placeControl(relic, x + width / 2, y + height / 2);
    relic.removeAttribute('data-behind');
    if (relicPhoto.complete && relicPhoto.naturalWidth) relic.dataset.ready = '';
    relic.showModal();
  });
  window.addEventListener('hashchange', showRoute);
  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) controller?.abort();
  });
  showRoute();
  load();
}
