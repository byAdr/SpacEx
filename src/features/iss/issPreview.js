import './base.css';
import './iss.css';
import { createFlow } from './flow.js';

// Monte le niveau ISS (casino orbital) dans parent. Mêmes contrats que le Namib et la Lune (voir README).
// onBack : bouton « ← Retour » (absent si non fourni). onFinish : appelé au jackpot (cinq machines réussies).
export function createIss(parent, { onBack, onFinish = () => {}, backLabel = '← Retour' } = {}) {
  const section = document.createElement('section');
  section.hidden = true;
  section.className = 'camp iss';
  section.innerHTML = `
    <div class="camp-viewport" data-iss-viewport></div>
    <header class="camp-header">
      <button class="camp-button" type="button" data-iss-back hidden></button>
      <div>
        <h1>Casino orbital</h1>
        <p>Salle d’arcade de l’ISS : joue où tu veux, apprends des vrais incidents, puis mise sur le protocole lunaire.</p>
      </div>
    </header>
    <div class="camp-message">
      <p data-iss-status role="status"></p>
      <button class="camp-button" type="button" data-iss-retry hidden>Réessayer</button>
      <p class="camp-note">Représentation hors échelle · valeurs simulées · jeu sans argent réel</p>
      <details class="camp-credits">
        <summary>Crédits et sources</summary>
        <p>Modèles 3D : « Low Poly Earth » par Konstantin_Keller (<a href="https://sketchfab.com/3d-models/low-poly-earth-c99483d5e2a94ca8b4f3579145584beb" target="_blank" rel="noopener">Sketchfab</a>, CC BY 4.0) ; « Astronaut » et « Casino » par Poly by Google, « Voting machine » par jeremy (<a href="https://poly.pizza" target="_blank" rel="noopener">Poly Pizza</a>, CC BY 3.0) ; « Drill » par Kay Lousberg (Poly Pizza, CC0). Module, roulette, bras robotique, cargo, cartes et jetons générés dans le moteur.</p>
        <p>Incidents : NASA (<a href="https://blogs.nasa.gov/spacestation/2018/08/30/international-space-station-status-3" target="_blank" rel="noopener">fuite du Soyouz, 2018</a>, <a href="https://www.nasa.gov/history/10-years-ago-eva-23-how-a-high-visibility-close-call-cut-short-a-spacewalk/" target="_blank" rel="noopener">EVA 23, 2013</a>, <a href="https://www.nasa.gov/blogs/spacestation/2015/01/14/space-station-update-2" target="_blank" rel="noopener">alarme ammoniac, 2015</a>), ESA (<a href="https://www.esa.int/ESA_Multimedia/Images/2007/11/Spacewalk_to_repair_the_Station_s_torn_solar_array" target="_blank" rel="noopener">aile solaire, 2007</a>), Space.com (<a href="https://www.space.com/nasa-chief-condemns-russian-anti-satellite-test" target="_blank" rel="noopener">débris, 2021</a>). Station : <a href="https://www.nasa.gov/international-space-station/" target="_blank" rel="noopener">NASA, ISS</a>.</p>
        <p>IA : croupier local (traçage bayésien des connaissances, cotes bayésiennes, bluff) et, avec ta clé, cartes écrites par <a href="https://groq.com" target="_blank" rel="noopener">Groq</a>.</p>
        <p data-iss-seed></p>
      </details>
    </div>`;
  parent.append(section);

  const back = section.querySelector('[data-iss-back]');
  if (onBack) {
    back.textContent = backLabel;
    back.hidden = false;
    back.addEventListener('click', () => onBack());
  }
  const viewport = section.querySelector('[data-iss-viewport]');
  const status = section.querySelector('[data-iss-status]');
  const retry = section.querySelector('[data-iss-retry]');

  // Dernières valeurs envoyées à la scène, rejouées quand elle devient prête.
  const memory = new Map();
  const send = (name) => (...values) => {
    memory.set(name, values);
    view?.[name]?.(...values);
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
    focus: send('focus'),
    cards: send('cards'),
    reels: send('reels'),
    night: send('night'),
    wheel: send('wheel'),
    arm: send('arm'),
    table: send('table'),
    board: send('board'),
    tokens: send('tokens'),
    avatar: send('avatar'),
    gold: send('gold'),
    zeroG: send('zeroG'),
    lever: now('lever'),
    croupier: now('croupier'),
    burst: now('burst'),
    celebrate: now('celebrate'),
    jackpot: now('jackpot'),
    die: now('die'),
    reset: (...values) => {
      memory.clear();
      view?.reset(...values);
      flow.refresh();
    },
    has3D: () => Boolean(view),
  };
  let view;
  const flow = createFlow(section, {
    world,
    onFinish: (state) => {
      status.textContent = 'Jackpot orbital : prochaine destination, la Lune !';
      onFinish(state);
    },
    onRestart: () => {
      status.textContent = '';
    },
  });
  const { seed } = flow;
  section.querySelector('[data-iss-seed]').textContent = `Partie n° ${seed} : ajoutez « ?seed=${seed} » à l’adresse pour la rejouer.`;
  if (flow.golden) status.textContent = '7️⃣7️⃣7️⃣ Graine 777 : la salle passe en mode doré.';
  let controller;

  async function show({ onProgress } = {}) {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    view = null;
    section.hidden = false;
    flow.refresh();
    retry.hidden = true;
    const previous = status.textContent;
    status.textContent = 'Amarrage au module de détente…';

    function fail() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      view = null;
      flow.place(null);
      flow.refresh();
      status.textContent = 'La vue 3D de la station est indisponible. Toutes les machines restent jouables ici.';
      retry.hidden = false;
    }

    try {
      const { mountIss } = await import('../../scene/iss.js');
      if (attempt.signal.aborted) return;
      await mountIss({
        viewport,
        signal: attempt.signal,
        onProgress,
        seed,
        onContextLost: fail,
        onAnchors: flow.place,
        onReady: (ready) => {
          view = ready;
          memory.forEach((values, name) => view[name]?.(...values));
          view.focus(flow.current());
          flow.refresh();
        },
      });
      if (!attempt.signal.aborted) status.textContent = previous.startsWith('7️⃣') ? previous : '';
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

  retry.addEventListener('click', () => show());
  return { show, hide };
}
