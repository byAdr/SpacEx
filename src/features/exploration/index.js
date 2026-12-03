const destinations = new Map([
  ['#/camp', ['Camp du Namib', 'Le camp est le point de départ du raid et du test radio dans le Namib.']],
  ['#/iss', ['Station spatiale internationale', 'Effectue le test radio du Namib pour accéder au poste d’analyse de l’ISS.']],
  ['#/lune', ['Base lunaire', 'Choisis le protocole de communication à bord de l’ISS pour accéder à la base lunaire.']],
]);

export function mount(root) {
  const viewport = root.querySelector('[data-viewport]');
  const panel = root.querySelector('[data-status-panel]');
  const status = root.querySelector('[data-status]');
  const retry = root.querySelector('[data-retry]');
  const destination = root.querySelector('[data-destination]');
  const targets = [...root.querySelectorAll('.space-target')];
  const trail = root.querySelector('[data-flight-trail]');
  const preview = root.querySelector('[data-preview]');
  const previewTitle = preview.querySelector('h2');
  const previewDetails = preview.querySelector('[data-preview-details]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let controller;
  let orbit;

  function showRoute() {
    const details = destinations.get(window.location.hash);
    if (!details) {
      preview.close();
      orbit?.navigate(0, reducedMotion.matches);
      destination.textContent = 'Carte des destinations.';
      return;
    }

    const [name, description] = details;
    previewTitle.textContent = name;
    previewDetails.textContent = description;
    if (!orbit) {
      if (!preview.open) preview.showModal();
      return;
    }

    preview.close();
    destination.textContent = `En route vers la destination « ${name} ».`;
    const stop = targets.findIndex((link) => link.hash === window.location.hash) + 1;
    orbit.navigate(stop, reducedMotion.matches, () => {
      destination.textContent = `Arrivée à la destination « ${name} ».`;
      preview.showModal();
    });
  }

  function returnToOrbit() {
    window.history.replaceState(null, '', '#/exploration');
    showRoute();
  }

  function drawOverlay({ targets: positions, ship, phase, arrivedAt }) {
    positions.forEach(({ x, y, diameter }, index) => {
      targets[index].style.setProperty('--target-x', `${x}px`);
      targets[index].style.setProperty('--target-y', `${y}px`);
      targets[index].style.setProperty('--target-size', `${diameter}px`);
    });
    trail.style.transform = `translate(${ship.x}px, ${ship.y}px) rotate(${ship.heading}rad)`;
    if (phase === 'arrival') {
      root.style.setProperty('--arrival-size', `${positions[arrivedAt - 1].diameter * 1.16}px`);
    }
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
      panel.hidden = false;
      retry.hidden = false;
      status.textContent = 'La vue 3D est indisponible. Réessayez pour recharger la scène.';
      showRoute();
    }

    try {
      const { mountOrbit } = await import('../../scene/orbit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountOrbit({ viewport, signal: attempt.signal, onContextLost: showError, onFrame: drawOverlay });
      if (attempt.signal.aborted) return;
      orbit = scene;
      root.dataset.rendered = '';
      panel.hidden = true;
      const stop = targets.findIndex((link) => link.hash === window.location.hash) + 1;
      if (stop) orbit.navigate(stop, true);
    } catch {
      showError();
    }
  }

  preview.querySelector('[data-return]').addEventListener('click', returnToOrbit);
  preview.addEventListener('cancel', (event) => {
    event.preventDefault();
    returnToOrbit();
  });
  window.addEventListener('hashchange', showRoute);
  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) controller?.abort();
  });
  function updateVisibility() {
    root.toggleAttribute('data-paused', document.hidden);
  }
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();
  showRoute();
  load();
}
