import './base.css';
import './moon.css';
import { createFlow } from './flow.js';
import { createRandom, earthSetup, leakPoint, meteorSetup, rocks, ROCK_TYPES, solarSetup } from './scenario.js';

// Monte le niveau Lune dans parent. Mêmes contrats que le camp (voir README).
// onBack : bouton « ← Retour » (absent si non fourni). onFinish : appelé après le décollage du module.
// protocol : identifiant du protocole choisi à l'ISS, si le site hôte le connaît déjà.
export function createMoon(parent, { onBack, onFinish = () => {}, backLabel = '← Retour', protocol } = {}) {
  const section = document.createElement('section');
  section.hidden = true;
  section.className = 'camp moon';
  section.innerHTML = `
    <div class="camp-viewport" data-moon-viewport></div>
    <header class="camp-header">
      <button class="camp-button" type="button" data-moon-back hidden></button>
      <div>
        <h1 tabindex="-1">Base lunaire</h1>
        <p>Préparez la base, vérifiez la liaison, puis remontez en orbite.</p>
      </div>
    </header>
    <div class="camp-message">
      <p data-moon-status role="status"></p>
      <button class="camp-button" type="button" data-moon-retry hidden>Réessayer</button>
      <p class="camp-note">Représentation hors échelle · valeurs simulées</p>
      <details class="camp-credits">
        <summary>Crédits et sources</summary>
        <p>Modèles 3D : « Low Poly Earth » par Konstantin_Keller (<a href="https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb" target="_blank" rel="noopener">Sketchfab</a>, CC BY 4.0) ; « Astronaut » et « Sun » par Poly by Google, « Antenna 1 » par Ryan Murray, « Rocketship » par jeremy, « Rock » par Daniel Van Strien et « Rocks » par Don Carson (<a href="https://poly.pizza" target="_blank" rel="noopener">Poly Pizza</a>, CC BY 3.0) ; « Solar Panel Structure » par Quaternius (CC0). Habitat, rover, bacs, échantillons et mobilier du décor générés dans le moteur.</p>
        <p>Sources : NASA, <a href="https://science.nasa.gov/moon/" target="_blank" rel="noopener">la Lune</a> (distance, face cachée, mers et hautes terres) et <a href="https://www.nasa.gov/international-space-station/" target="_blank" rel="noopener">ISS</a>.</p>
        <p data-moon-seed></p>
      </details>
    </div>`;
  parent.append(section);

  const back = section.querySelector('[data-moon-back]');
  if (onBack) {
    back.textContent = backLabel;
    back.hidden = false;
    back.addEventListener('click', () => onBack());
  }
  const viewport = section.querySelector('[data-moon-viewport]');
  const status = section.querySelector('[data-moon-status]');
  const retry = section.querySelector('[data-moon-retry]');

  // Dernières valeurs envoyées à la scène, rejouées quand elle devient prête.
  const memory = new Map();
  const send = (name) => (...values) => {
    memory.set(name, values);
    view?.[name](...values);
  };
  const now = (name) => (...values) => view?.[name]?.(...values);
  const layers = new Map();
  const showTargets = send('targets');
  function targets(items, onLayout, layer = 'main') {
    if (!items) layers.clear();
    else layers.set(layer, { items, onLayout });
    const all = [...layers.values()].flatMap((entry) => entry.items);
    showTargets(all.length ? all : null, (positions) => layers.forEach((entry) => entry.onLayout?.(positions)));
  }
  const world = {
    targets,
    gesture: send('gesture'),
    suit: send('suit'),
    panel: send('panel'),
    dish: send('dish'),
    leak: send('leak'),
    beacon: send('beacon'),
    relay: send('relay'),
    rocks: send('rocks'),
    focus: send('focus'),
    burst: now('burst'),
    celebrate: now('celebrate'),
    puff: now('puff'),
    pulse: now('pulse'),
    patch: now('patch'),
    dome: send('dome'),
    meteor: now('meteor'),
    store: now('store'),
    bounceRock: now('bounceRock'),
    reset: (...values) => {
      memory.clear();
      view?.reset(...values);
      restore();
    },
    launch: (done) => (view ? view.launch(done) : done()),
    has3D: () => Boolean(view),
  };
  let view;
  const flow = createFlow(section, {
    world,
    protocolOption: protocol,
    onFinish: (state) => {
      status.textContent = 'Module en orbite : mission lunaire terminée !';
      onFinish(state);
    },
    onRestart: () => {
      status.textContent = '';
    },
  });
  const { seed } = flow;
  section.querySelector('[data-moon-seed]').textContent = `Partie n° ${seed} : ajoutez « ?seed=${seed} » à l’adresse pour la rejouer.`;

  // Même tirage que les mini-jeux : la scène montre l'état réel de la partie (panneau tourné, fuite colmatée…).
  const sun = solarSetup(createRandom(`${seed}:solar`));
  const earth = earthSetup(createRandom(`${seed}:antenna`));
  const leakAt = leakPoint(createRandom(`${seed}:leak`));
  const domeHoles = meteorSetup(createRandom(`${seed}:meteor`)).holes;
  const rockList = rocks(createRandom(`${seed}:samples`)).map((rock) => ({ ...rock, color: ROCK_TYPES[rock.type].color }));
  function restore() {
    const { done } = flow.store.get();
    world.panel(done.solar ? sun.sun : sun.start, done.solar ? 100 : 0);
    world.dish(done.antenna ? earth.earth : earth.start, done.antenna ? 1 : 0);
    world.rocks(rockList);
    world.dome({ sealed: done.meteor ? domeHoles : [] });
    if (!view) return;
    if (done.leak) view.patch(leakAt);
    if (done.samples) {
      const counts = {};
      rockList.forEach((rock) => {
        const bin = rock.type === 'basalt' ? 'bin-basalt' : 'bin-anorthosite';
        counts[bin] = (counts[bin] ?? -1) + 1;
        view.store(rock.id, bin, counts[bin], true);
      });
    }
  }
  restore();
  let controller;

  async function show({ onProgress } = {}) {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    view = null;
    section.hidden = false;
    flow.resume();
    retry.hidden = true;
    status.textContent = 'Chargement de la base lunaire…';

    function fail() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      view = null;
      flow.place(null);
      flow.refresh();
      status.textContent = 'La vue 3D de la base est indisponible. Les activités restent jouables ici.';
      retry.hidden = false;
    }

    try {
      const { mountMoon } = await import('../../scene/moon.js');
      if (attempt.signal.aborted) return;
      await mountMoon({
        viewport,
        signal: attempt.signal,
        onProgress,
        seed,
        sun: sun.sun,
        earth: earth.earth,
        onContextLost: fail,
        onAnchors: flow.place,
        onReady: (ready) => {
          view = ready;
          memory.forEach((values, name) => view[name](...values));
          restore();
          view.focus(flow.current());
          flow.refresh();
        },
      });
      if (!attempt.signal.aborted) status.textContent = '';
    } catch (error) {
      console.warn(error);
      fail();
    }
  }

  function hide() {
    if (section.hidden) return;
    flow.pause();
    controller?.abort();
    controller = undefined;
    view = null;
    section.hidden = true;
    flow.place(null);
  }

  retry.addEventListener('click', show);
  return { show, hide };
}
