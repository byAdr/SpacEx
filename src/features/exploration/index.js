const destinations = [
  { title: 'Terre', location: 'Désert du Namib' },
  { title: 'Lune', location: 'Base lunaire' },
];

export function mount(root) {
  const briefing = root.querySelector('[data-briefing]');
  const launch = root.querySelector('[data-launch]');
  const explorationScreen = root.querySelector('[data-exploration-screen]');
  const viewport = root.querySelector('[data-viewport]');
  const panel = root.querySelector('[data-status-panel]');
  const status = root.querySelector('[data-status]');
  const retry = root.querySelector('[data-retry]');
  const location = root.querySelector('[data-location]');
  const title = root.querySelector('[data-destination]');
  const arrows = root.querySelectorAll('[data-direction]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const forceIntro = new URLSearchParams(window.location.search).get('intro') === '1';
  if (forceIntro) root.dataset.forceMotion = 'true';
  let introAlreadySeen = false;
  try {
    introAlreadySeen = !forceIntro && window.localStorage.getItem('mission-namib-intro-seen') === 'true';
    window.localStorage.setItem('mission-namib-intro-seen', 'true');
  } catch {
    // Storage can be unavailable in private or restricted browsing contexts.
  }
  let controller;
  let orbit;
  let selected = 0;
  let started = false;

  function finishBriefing(event, focusTitle = true) {
    if (event && event.target !== briefing) return;
    briefing.removeEventListener('animationend', finishBriefing);
    briefing.hidden = true;
    if (focusTitle) title.focus({ preventScroll: true });
  }

  function beginMission(animate = true, focusTitle = true) {
    if (started) return;
    started = true;
    root.dataset.started = 'true';
    explorationScreen.inert = false;
    if (!animate || (reducedMotion.matches && !forceIntro)) finishBriefing(undefined, focusTitle);
    else {
      briefing.classList.add('is-launching');
      briefing.addEventListener('animationend', finishBriefing);
    }
    load();
  }

  function showDestination() {
    title.textContent = destinations[selected].title;
    location.textContent = destinations[selected].location;
  }

  function turn(direction) {
    if (!orbit || root.dataset.turn) return;
    root.dataset.turn = direction > 0 ? 'forward' : 'backward';
    arrows.forEach((arrow) => arrow.setAttribute('aria-disabled', 'true'));
    orbit.turn(direction, reducedMotion.matches, () => {
      selected = 1 - selected;
      showDestination();
      delete root.dataset.turn;
      arrows.forEach((arrow) => arrow.removeAttribute('aria-disabled'));
    });
  }

  async function load() {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    orbit = null;
    delete root.dataset.turn;
    panel.hidden = false;
    retry.hidden = true;
    status.textContent = 'Chargement de la vue spatiale…';
    arrows.forEach((arrow) => {
      arrow.disabled = true;
      arrow.removeAttribute('aria-disabled');
    });

    function showError() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      orbit = null;
      delete root.dataset.turn;
      panel.hidden = false;
      retry.hidden = false;
      status.textContent = 'La vue 3D est indisponible. Réessayez pour recharger la scène.';
      arrows.forEach((arrow) => { arrow.disabled = true; });
    }

    try {
      const { mountOrbit } = await import('../../scene/orbit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountOrbit({ viewport, signal: attempt.signal, onContextLost: showError, selected });
      if (attempt.signal.aborted) return;
      orbit = scene;
      panel.hidden = true;
      arrows.forEach((arrow) => { arrow.disabled = false; });
    } catch {
      showError();
    }
  }

  launch.addEventListener('click', () => beginMission());
  arrows.forEach((arrow) => arrow.addEventListener('click', () => turn(Number(arrow.dataset.direction))));
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  });
  retry.addEventListener('click', load);
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) controller?.abort();
  });

  if (introAlreadySeen) beginMission(false, false);
}