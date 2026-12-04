import './camp.css';
import { createChecklist } from './checklist.js';

// Monte le niveau du désert dans parent.
// onBack : bouton « ← Retour » (absent si non fourni). onDepart : appelé quand le rover a quitté le camp.
export function createCamp(parent, { onBack, onDepart = () => {}, backLabel = '← Retour' } = {}) {
  const section = document.createElement('section');
  section.hidden = true;
  section.className = 'camp';
  section.innerHTML = `
    <div class="camp-viewport" data-camp-viewport></div>
    <header class="camp-header">
      <button class="camp-button" type="button" data-camp-back hidden></button>
      <div>
        <h1>Camp dans le Namib</h1>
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
    launch: (done) => (view ? view.launch(done) : done()),
    // Ronde d'inspection : la caméra va de point en point ; null revient à la vue d'ensemble.
    look: (spot) => view?.focus(spot ? `spot:${spot}` : 'camp'),
    celebrate: (...values) => view?.celebrate(...values),
    stock: send('stock'),
    wipeBand: (...values) => view?.wipeBand(...values),
    has3D: () => Boolean(view),
  };
  let view;
  const checklist = createChecklist(section, { onFocus: (zone) => view?.focus(zone), world, onDepart });
  section.querySelector('[data-camp-seed]').textContent = `Partie n° ${checklist.seed} : ajoutez « ?seed=${checklist.seed} » à l’adresse pour la rejouer.`;
  let controller;

  async function show() {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    view = null;
    section.hidden = false;
    checklist.refresh();
    retry.hidden = true;
    status.textContent = 'Chargement du camp…';

    function fail() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      view = null;
      checklist.place(null);
      status.textContent = 'La vue 3D du camp est indisponible.';
      retry.hidden = false;
    }

    try {
      const { mountCamp } = await import('../../scene/camp.js');
      if (attempt.signal.aborted) return;
      await mountCamp({
        viewport,
        signal: attempt.signal,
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
    controller?.abort();
    section.hidden = true;
  }

  retry.addEventListener('click', show);
  return { show, hide };
}
