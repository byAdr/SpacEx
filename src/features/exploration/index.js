const destinations = new Map([
  ['#/camp', {
    model: 'earth', name: 'Camp du Namib', heading: 'Terre',
    description: 'Le camp est le point de départ du raid et du test radio dans le Namib.',
  }],
  ['#/iss', {
    model: 'station', name: 'Station spatiale internationale', heading: 'ISS',
    description: 'Effectue le test radio du Namib pour accéder au poste d’analyse de l’ISS.',
  }],
  ['#/lune', {
    model: 'moon', name: 'Base lunaire', heading: 'Lune',
    description: 'Choisis le protocole de communication à bord de l’ISS pour accéder à la base lunaire.',
  }],
]);

export const flightPlan = ['#/camp', '#/iss', '#/camp'];

export function mount(root) {
  const viewport = root.querySelector('[data-viewport]');
  const panel = root.querySelector('[data-status-panel]');
  const status = root.querySelector('[data-status]');
  const retry = root.querySelector('[data-retry]');
  const destination = root.querySelector('[data-destination]');
  const targets = [...root.querySelectorAll('.space-target')];
  const preview = root.querySelector('[data-preview]');
  const previewTitle = preview.querySelector('h2');
  const previewDetails = preview.querySelector('[data-preview-details]');
  const continueButton = preview.querySelector('[data-return]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let controller;
  let orbit;
  let leg = 0;
  let targetLink = targets[0];

  function aimAt(route) {
    for (const link of targets) {
      link.hidden = link.hash !== route;
      if (!link.hidden) targetLink = link;
    }
    orbit?.aimAt(destinations.get(route).model);
  }

  function showRoute() {
    const hash = window.location.hash;
    const savedLeg = window.history.state?.missionLeg;
    if (Number.isInteger(savedLeg) && flightPlan[savedLeg]) leg = savedLeg;
    else if (hash === '#/iss') leg = 1;
    window.history.replaceState({ ...window.history.state, missionLeg: leg }, '');

    const details = destinations.get(hash);
    if (!details) {
      preview.close();
      aimAt(flightPlan[leg]);
      destination.textContent = `Prochaine destination : ${destinations.get(flightPlan[leg]).heading}.`;
      return;
    }

    aimAt(hash);
    previewTitle.textContent = details.name;
    previewDetails.textContent = details.description;
    const next = flightPlan[leg + 1];
    if (hash !== flightPlan[leg]) continueButton.textContent = 'Reprendre le vol';
    else if (!next) continueButton.textContent = 'Recommencer le vol';
    else continueButton.textContent = next === '#/iss' ? 'Poursuivre vers l’ISS' : 'Poursuivre vers la Terre';

    if (!orbit) {
      if (!preview.open) preview.showModal();
      return;
    }

    preview.close();
    destination.textContent = `En route vers la destination « ${details.name} ».`;
    orbit.navigate(reducedMotion.matches, () => {
      destination.textContent = `Arrivée à la destination « ${details.name} ».`;
      if (!preview.open) preview.showModal();
    });
  }

  function returnToFlight(advance) {
    if (advance && window.location.hash === flightPlan[leg]) {
      leg = (leg + 1) % flightPlan.length;
    }
    window.history.pushState({ missionLeg: leg }, '', '#/exploration');
    showRoute();
    targetLink.focus({ preventScroll: true });
  }

  function drawOverlay({ x, y, diameter, phase, speed }) {
    targetLink.style.setProperty('--target-x', `${Math.round(x)}px`);
    targetLink.style.setProperty('--target-y', `${Math.round(y)}px`);
    targetLink.style.setProperty('--target-size', `${Math.round(diameter)}px`);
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
      orbit.aimAt(destinations.get(targetLink.hash).model);
      if (destinations.has(window.location.hash)) orbit.navigate(true);
      root.dataset.rendered = '';
      panel.hidden = true;
    } catch {
      showError();
    }
  }

  continueButton.addEventListener('click', () => returnToFlight(true));
  preview.addEventListener('cancel', (event) => {
    event.preventDefault();
    returnToFlight(false);
  });
  window.addEventListener('hashchange', showRoute);
  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) controller?.abort();
  });
  showRoute();
  load();
}
