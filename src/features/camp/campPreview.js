import './camp.css';
import data from '../../data/camp.json';
import { createStore } from '../../mission/store.js';
import { createChecklist } from './checklist.js';
import { createRandom, seedFrom, withRandomStart } from './scenario.js';

export function createCampMission() {
  const seed = seedFrom(window.location.search);
  let storage;
  try { storage = window.localStorage; } catch { /* Continue in memory. */ }
  const store = createStore(withRandomStart(data, createRandom(`${seed}:sac`)), { storage });
  return { seed, store };
}

// Monte le niveau du désert dans parent.
// onBack : bouton « ← Retour » (absent si non fourni). onDepart : appelé quand le rover a quitté le camp.
export function createCamp(parent, { mission = createCampMission(), companion, onBack, onDepart = () => {}, backLabel = '← Retour' } = {}) {
  const section = document.createElement('section');
  section.hidden = true;
  section.className = 'camp';
  section.innerHTML = `
    <div class="camp-viewport" data-camp-viewport></div>
    <header class="camp-header">
      <button class="camp-button" type="button" data-camp-back hidden></button>
      <div>
        <h1 tabindex="-1">Camp dans le Namib</h1>
        <p>Préparez le raid étape par étape.</p>
      </div>
    </header>
    <div class="camp-message">
      <p data-camp-status role="status"></p>
      <button class="camp-button" type="button" data-camp-retry hidden>Réessayer</button>
      <p class="camp-note">Représentation hors échelle</p>
      <details class="camp-credits">
        <summary>Crédits 3D</summary>
        <p>Kenney Survival Kit, Styrofoam Dinner (Kenney), Water Bottle et Radio (Quaternius) : CC0. Erlenmeyer et antenne satellite : Poly by Google, CC BY 3.0.</p>
        <p data-camp-seed></p>
      </details>
    </div>`;
  parent.append(section);

  const back = section.querySelector('[data-camp-back]');
  if (onBack) {
    back.textContent = backLabel;
    back.hidden = false;
    back.addEventListener('click', () => onBack());
  }
  const viewport = section.querySelector('[data-camp-viewport]');
  const heading = section.querySelector('h1');
  const status = section.querySelector('[data-camp-status]');
  const retry = section.querySelector('[data-camp-retry]');
  // Dernières valeurs demandées, rejouées quand la scène 3D devient prête.
  const memory = new Map();
  const send = (name) => (...values) => {
    memory.set(name, values);
    view?.[name](...values);
  };
  // Bulles d'action posées dans la scène, regroupées par calque (un jeu = un calque).
  const layers = new Map();
  let finishLaunch;
  const showTargets = send('targets');
  function targets(items, onLayout, layer = 'main') {
    if (!items) layers.clear();
    else layers.set(layer, { items, onLayout });
    const all = [...layers.values()].flatMap((entry) => entry.items);
    showTargets(all.length ? all : null, (positions) => layers.forEach((entry) => entry.onLayout?.(positions)));
  }
  const world = { dirt: send('dirt'), robot: send('robot'), aim: send('aim'), sponge: send('sponge'), items: send('items'), weather: send('weather'),
    gesture: send('gesture'),
    targets,
    burst: (...values) => view?.burst(...values),
    bump: (...values) => view?.bump(...values),
    launch(done) {
      if (!view) return done();
      const finish = () => {
        if (finishLaunch !== finish) return;
        finishLaunch = undefined;
        done();
      };
      finishLaunch = finish;
      view.launch(finish);
    },
    // Ronde d'inspection : la caméra va de point en point ; null revient à la vue d'ensemble.
    look: (spot) => view?.focus(spot ? `spot:${spot}` : 'camp'),
    celebrate: (...values) => view?.celebrate(...values),
    stock: send('stock'),
    wipeBand: (...values) => view?.wipeBand(...values),
    has3D: () => Boolean(view),
  };
  let view;
  const checklist = createChecklist(section, { mission, companion, onFocus: (zone) => view?.focus(zone), world, onDepart });
  section.querySelector('[data-camp-seed]').textContent = `Partie n° ${mission.seed} : ajoutez « ?seed=${mission.seed} » à l’adresse pour la rejouer.`;
  let controller;

  async function show({ onProgress } = {}) {
    const entering = section.hidden;
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    view = null;
    section.hidden = false;
    checklist.refresh();
    if (entering) {
      const activeHeading = section.querySelector('.camp-panel:not([hidden]) h2') ?? heading;
      activeHeading.focus({ preventScroll: true });
    }
    checklist.resume();
    retry.hidden = true;
    status.textContent = 'Chargement du camp…';

    function fail() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      view = null;
      checklist.fallback();
      status.textContent = 'La vue 3D du camp est indisponible.';
      retry.hidden = false;
      finishLaunch?.();
    }

    try {
      const { mountCamp } = await import('../../scene/camp.js');
      if (attempt.signal.aborted) return;
      await mountCamp({
        viewport,
        signal: attempt.signal,
        onProgress,
        onContextLost: fail,
        onAnchors: checklist.place,
        onReady: (ready) => {
          view = ready;
          memory.forEach((values, name) => view[name](...values));
          view.focus(checklist.current());
        },
      });
      if (!attempt.signal.aborted) status.textContent = '';
    } catch {
      fail();
    }
  }

  function hide() {
    if (section.hidden) return;
    controller?.abort();
    controller = undefined;
    view = null;
    finishLaunch = undefined;
    section.hidden = true;
    checklist.pause();
    checklist.place(null);
  }

  retry.addEventListener('click', show);
  return { show, hide };
}
