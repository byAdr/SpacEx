import { showLitha } from '../litha-loader/index.js';
import { startCockpitDashboard } from './cockpit-dashboard.js';

const destinations = new Map([
  ['#/camp', {
    model: 'earth', heading: 'Terre', speed: 7.8, distance: 12480, site: 'le camp du Namib',
    point: 'namib', enter: 'Entrer au camp du Namib', approach: 'Descente vers le camp du Namib.',
  }],
  ['#/iss', {
    model: 'station', heading: 'ISS', speed: 0.08, distance: 20, site: 'la Station spatiale internationale',
    point: 'analysis', enter: 'Entrer au poste d’analyse', approach: 'Alignement avec le sas de la station.',
    docking: true,
  }],
  ['#/lune', {
    model: 'moon', heading: 'Lune', speed: 1.6, distance: 100, site: 'la base lunaire',
    point: 'lunar-base', enter: 'Entrer dans la base lunaire', approach: 'Descente vers la base lunaire.',
  }],
]);

const bodies = ['earth', 'station', 'moon'];
export const orbitDestinations = new Map([
  ['earth', ['station', 'moon']],
  ['station', ['earth', 'moon']],
  ['moon', ['earth']],
]);
const flightLabels = {
  align: 'Alignement de la trajectoire',
  charge: 'Préparation du saut',
  warp: 'Saut à la vitesse de la lumière',
  brake: 'Freinage avant l’arrivée',
};

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function mount(root) {
  const find = (selector) => root.querySelector(selector);
  const viewport = find('[data-viewport]');
  const panel = find('[data-status-panel]');
  const status = find('[data-status]');
  const retry = find('[data-retry]');
  const destinationNav = find('.space-destinations');
  const targets = new Map([...destinationNav.querySelectorAll('a')].map((link) => [
    destinations.get(link.hash).model, link,
  ]));
  const pointNav = find('[data-mission-points]');
  const points = new Map([...pointNav.querySelectorAll('.mission-point')].map((point) => [point.dataset.point, point]));
  const cockpit = find('[data-cockpit]');
  const cockpitViewport = find('[data-cockpit-viewport]');
  const cockpitTarget = find('[data-cockpit-target]');
  const cockpitState = find('[data-cockpit-state]');
  const speed = find('[data-telemetry-speed]');
  const distance = find('[data-telemetry-distance]');
  const fuel = find('[data-telemetry-fuel]');
  const distanceLabel = find('[data-distance-label]');
  const flightStatus = find('[data-landing-status]');
  const landingButton = find('[data-cockpit-land]');
  const enterLink = find('[data-cockpit-enter]');
  const orbitButton = find('[data-cockpit-orbit]');
  const fallbackNotice = find('[data-cockpit-fallback]');
  const modeButton = find('[data-cockpit-mode]');
  const monitors = [...cockpit.querySelectorAll('.cockpit-monitor-content')];
  const detailedReadings = find('.cockpit-monitor-details');
  const commandScreens = [...cockpit.querySelectorAll('[data-console-screen]')];
  const projections = [...cockpit.querySelectorAll('.cockpit-hologram')];
  const projectionAnchors = [commandScreens[0], find('.cockpit-holo-controls'), commandScreens[2]];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let controller;
  let orbit;
  let cockpitScene;
  let cockpitDashboard;
  let activeTarget;
  let orbitLoading = false;
  let flightTarget;
  let approachClock;
  let approachInterval;
  let openingMission = false;
  let boardingTransition;

  function cancelEntryTransition() {
    if (!boardingTransition) return;
    for (const animation of boardingTransition.animations) animation.cancel();
    boardingTransition.snapshot?.remove();
    boardingTransition = undefined;
    delete cockpit.dataset.entering;
  }

  function finishEntryTransition() {
    const transition = boardingTransition;
    if (!transition?.snapshot || transition.animations.length) return;
    if (reducedMotion.matches) {
      cancelEntryTransition();
      return;
    }
    const options = { duration: 650, easing: 'cubic-bezier(.22,.65,.3,1)', fill: 'both' };
    const dissolve = transition.snapshot.animate([
      { opacity: 1, transform: 'scale(1)', filter: 'blur(0px) brightness(1)' },
      { opacity: .8, transform: 'scale(1.07)', filter: 'blur(2px) brightness(1.35)', offset: .35 },
      { opacity: 0, transform: 'scale(1.2)', filter: 'blur(7px) brightness(1.2)' },
    ], options);
    const settle = cockpit.animate([
      { transform: 'scale(1.11)', opacity: .15, filter: 'blur(4px)' },
      { transform: 'scale(1.035)', opacity: .9, filter: 'blur(1px)', offset: .65 },
      { transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' },
    ], options);
    transition.animations.push(dissolve, settle);
    Promise.allSettled([dissolve.finished, settle.finished]).then(() => {
      if (boardingTransition === transition) cancelEntryTransition();
    });
  }

  async function enterCockpit(target) {
    const transition = { animations: [], snapshot: undefined };
    cancelEntryTransition();
    boardingTransition = transition;
    panel.hidden = true;
    let snapshot;
    try {
      snapshot = await orbit.enterCockpit();
    } catch {
      // The first-person view remains accessible if the final frame cannot be copied.
    }
    if (boardingTransition !== transition || flightTarget !== target) return;
    if (snapshot && !reducedMotion.matches) {
      snapshot.className = 'cockpit-entry-frame';
      snapshot.setAttribute('aria-hidden', 'true');
      root.append(snapshot);
      transition.snapshot = snapshot;
      cockpit.dataset.entering = '';
    } else {
      cancelEntryTransition();
    }
    revealCockpit(target);
  }

  function alignProjections() {
    if (cockpit.hidden) return;
    const stage = cockpitViewport.getBoundingClientRect();
    const anchors = projectionAnchors.map((anchor) => anchor.getBoundingClientRect());
    for (const [index, projection] of projections.entries()) {
      const { left, top, width } = anchors[index];
      projection.style.setProperty('--hologram-x', (left + width / 2 - stage.left) + 'px');
      projection.style.setProperty('--hologram-width', width + 'px');
      projection.style.setProperty('--hologram-base', (stage.bottom - top) + 'px');
    }
  }

  const projectionResize = new ResizeObserver(alignProjections);
  projectionResize.observe(cockpitViewport);
  for (const anchor of projectionAnchors) projectionResize.observe(anchor);

  function stopScene() {
    controller?.abort();
    controller = undefined;
    orbit = undefined;
    cockpitScene = undefined;
    orbitLoading = false;
  }

  function cancelApproach() {
    clearInterval(approachInterval);
    approachClock = undefined;
  }

  function progress() {
    if (!approachClock) return 0;
    if (approachClock.duration === 0) return 1;
    return Math.min(1, (performance.now() - approachClock.start) / approachClock.duration);
  }

  function updateInstruments(target, amount) {
    speed.textContent = number.format(target.speed * (1 - amount)) + ' km/s';
    distance.textContent = number.format(Math.round(target.distance * (1 - amount))) + ' km';
    fuel.textContent = Math.round(78 - amount * 3) + ' %';
    cockpitDashboard?.setFlight({
      speed: speed.textContent, distance: distance.textContent, fuel: fuel.textContent, state: cockpitState.textContent,
    });
  }

  function useLightView(attempt) {
    if (attempt && (controller !== attempt || attempt.signal.aborted)) return;
    stopScene();
    cockpit.dataset.mode = 'light';
    fallbackNotice.hidden = false;
    modeButton.textContent = 'Rétablir la vue 3D';
    alignProjections();
    finishEntryTransition();
    if (document.activeElement === document.body) cockpitTarget.focus({ preventScroll: true });
  }

  function revealCockpit(target) {
    stopScene();
    cancelApproach();
    cockpitDashboard?.dispose();
    flightTarget = undefined;
    activeTarget = target;
    panel.hidden = true;
    destinationNav.hidden = true;
    delete root.dataset.rendered;
    delete root.dataset.flight;
    root.dataset.view = 'cockpit';

    cockpit.dataset.target = target.model;
    cockpit.dataset.landing = 'ready';
    detailedReadings.open = false;
    for (const monitor of monitors) monitor.scrollTop = 0;
    cockpit.hidden = false;
    cockpitTarget.textContent = target.heading;
    cockpitState.textContent = 'Saut terminé';
    flightStatus.textContent = target.docking ? 'À portée d’amarrage.' : 'Prêt pour la descente vers ' + target.site + '.';
    landingButton.textContent = target.docking ? 'Initier l’amarrage' : 'Initier l’atterrissage';
    landingButton.hidden = false;
    landingButton.disabled = false;
    enterLink.hidden = true;
    enterLink.href = points.get(target.point).href;
    enterLink.textContent = target.enter;
    distanceLabel.textContent = target.docking ? 'Distance du sas' : 'Altitude';
    cockpitDashboard = startCockpitDashboard(cockpit, target);
    updateInstruments(target, 0);
    pointNav.hidden = false;
    for (const point of points.values()) point.hidden = point.dataset.body !== target.model;
    cockpitTarget.focus({ preventScroll: true });
    loadCockpitScene(target);
  }

  async function loadCockpitScene(target) {
    cockpit.dataset.mode = 'loading';
    fallbackNotice.hidden = true;
    modeButton.textContent = 'Passer en vue légère';
    const attempt = new AbortController();
    controller = attempt;
    const timeout = setTimeout(() => useLightView(attempt), 8000);
    attempt.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    try {
      const { mountCockpit } = await import('../../scene/cockpit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountCockpit({
        viewport: cockpitViewport,
        targetId: target.model,
        signal: attempt.signal,
        reducedMotion,
        getProgress: progress,
        onReady: finishEntryTransition,
        onContextLost: () => useLightView(attempt),
        onConsoleLayout: (positions) => {
          const viewportHeight = cockpitViewport.clientHeight;
          for (const [index, screen] of commandScreens.entries()) {
            const [x, y, width, height] = positions[index];
            screen.style.setProperty('--screen-x', x + 'px');
            screen.style.setProperty('--screen-y', y + 'px');
            screen.style.setProperty('--screen-width', width + 'px');
            screen.style.setProperty('--screen-height', height + 'px');
          }
          cockpit.toggleAttribute('data-console-positioned', positions.every(([x, y, width, height]) =>
            x >= 0 && y >= 0 && width >= 115 && height >= 60 &&
            x + width <= cockpitViewport.clientWidth && y + height <= viewportHeight));
          alignProjections();
        },
      });
      if (attempt.signal.aborted) return;
      cockpitScene = scene;
      cockpit.dataset.mode = '3d';
    } catch {
      useLightView(attempt);
    } finally {
      clearTimeout(timeout);
    }
  }

  function drawOverlay({ bodies: projected, phase, speed: warpSpeed }) {
    for (const { id, x, y, diameter } of projected) {
      const link = targets.get(id);
      link.style.setProperty('--target-x', Math.round(x) + 'px');
      link.style.setProperty('--target-y', Math.round(y) + 'px');
      link.style.setProperty('--target-size', Math.round(diameter) + 'px');
    }
    viewport.style.setProperty('--warp-level', warpSpeed);
    if (root.dataset.flight === phase) return;
    root.dataset.flight = phase;
    if (flightTarget && flightLabels[phase]) {
      status.textContent = flightLabels[phase] + ' · ' + flightTarget.heading;
      panel.hidden = false;
    }
  }

  async function loadOrbit() {
    stopScene();
    const attempt = new AbortController();
    controller = attempt;
    orbitLoading = true;
    panel.hidden = false;
    retry.hidden = true;
    status.textContent = 'Chargement de la vue spatiale…';

    function showError() {
      if (attempt.signal.aborted) return;
      stopScene();
      delete root.dataset.rendered;
      delete root.dataset.flight;
      viewport.style.removeProperty('--warp-level');
      const target = destinations.get(window.location.hash);
      if (target) {
        revealCockpit(target);
      } else {
        panel.hidden = false;
        retry.hidden = false;
        status.textContent = 'Vue spatiale indisponible. Choisissez une destination ou réessayez.';
      }
    }

    try {
      const { mountOrbit } = await import('../../scene/orbit.js');
      if (attempt.signal.aborted) return;
      const scene = await mountOrbit({ viewport, signal: attempt.signal, onContextLost: showError, onFrame: drawOverlay, reducedMotion });
      if (attempt.signal.aborted) return;
      orbit = scene;
      orbitLoading = false;
      root.dataset.rendered = '';
      panel.hidden = true;
      showRoute();
    } catch {
      showError();
    }
  }

  function showRoute(event) {
    cancelEntryTransition();
    const target = destinations.get(window.location.hash);

    if (target) {
      if (activeTarget === target || (flightTarget === target && event)) return;
      destinationNav.hidden = true;
      flightTarget = target;
      if (orbitLoading) return;

      if (orbit) {
        panel.hidden = false;
        retry.hidden = true;
        status.textContent = 'En route vers ' + target.heading + '…';
        orbit.navigate(target.model, [], reducedMotion.matches, () => {
          if (flightTarget === target) enterCockpit(target);
        });
      } else {
        revealCockpit(target);
      }
      return;
    }

    const leavingCockpit = Boolean(activeTarget);
    activeTarget = undefined;
    flightTarget = undefined;
    cancelApproach();
    cockpitDashboard?.dispose();
    cockpitDashboard = undefined;
    cockpit.hidden = true;
    delete root.dataset.view;
    viewport.style.removeProperty('--warp-level');
    destinationNav.hidden = false;
    if (leavingCockpit || (!orbit && !orbitLoading && panel.hidden)) loadOrbit();
    else if (orbit) {
      orbit.aimAt(bodies);
      panel.hidden = true;
    }
    if (event) targets.get('earth').focus({ preventScroll: true });
  }

  async function openMission(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (openingMission) return;
    openingMission = true;
    const href = event.currentTarget.href;
    const route = window.location.hash;
    await showLitha(root);
    openingMission = false;
    if (window.location.hash === route) window.location.assign(href);
  }

  for (const link of pointNav.querySelectorAll('a')) link.addEventListener('click', openMission);
  enterLink.addEventListener('click', openMission);

  landingButton.addEventListener('click', () => {
    const target = activeTarget;
    if (!target || approachClock) return;
    const duration = reducedMotion.matches ? 0 : 3200;
    approachClock = { start: performance.now(), duration };
    landingButton.disabled = true;
    cockpit.dataset.landing = 'approach';
    cockpitState.textContent = target.docking ? 'Amarrage en cours' : 'Atterrissage en cours';
    landingButton.textContent = cockpitState.textContent;
    flightStatus.textContent = target.approach;

    function updateApproach() {
      const amount = progress();
      updateInstruments(target, amount);
      cockpitScene?.refresh();
      if (amount < 1) return;
      clearInterval(approachInterval);
      cockpit.dataset.landing = 'done';
      cockpitState.textContent = target.docking ? 'Amarré' : 'Posé';
      updateInstruments(target, 1);
      flightStatus.textContent = target.docking ? 'Amarrage confirmé.' : 'Atterrissage confirmé.';
      enterLink.hidden = false;
      const moveFocus = document.activeElement === landingButton || document.activeElement === document.body;
      landingButton.hidden = true;
      points.get(target.point).hidden = true;
      pointNav.hidden = [...points.values()].every((point) => point.hidden);
      if (moveFocus) enterLink.focus({ preventScroll: true });
    }

    if (duration > 0) approachInterval = setInterval(updateApproach, 80);
    updateApproach();
  });

  modeButton.addEventListener('click', () => {
    if (cockpit.dataset.mode === 'light') loadCockpitScene(activeTarget);
    else useLightView();
  });
  orbitButton.addEventListener('click', () => { window.location.hash = '#/exploration'; });
  retry.addEventListener('click', loadOrbit);
  window.addEventListener('hashchange', showRoute);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && boardingTransition?.snapshot) cancelEntryTransition();
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      stopScene();
      cancelEntryTransition();
      cancelApproach();
      cockpitDashboard?.dispose();
      projectionResize.disconnect();
    }
  });

  if (destinations.has(window.location.hash)) showRoute();
  else loadOrbit();
}
