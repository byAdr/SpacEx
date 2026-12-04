import data from '../../data/camp.json';
import { departureBlockers, itemProblem } from '../../mission/departure.js';
import { createStore } from '../../mission/store.js';
import { reportActivity } from '../../mission/activity.js';
import { anchor, charger, games, keys, quantity, spot, tuning } from './games.js';
import { advice, describe, fetchForecast, SESRIEM } from './weather.js';
import { createRandom, seedFrom, withRandomStart } from './scenario.js';

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// L'ordre des zones est l'ordre conseillé de préparation.
const zones = [
  { id: 'tent', label: 'Tente', title: 'Santé et camp', tasks: ['health', 'survival', 'perimeter'] },
  { id: 'solar', label: 'Panneau', title: 'Énergie', tasks: ['solar'] },
  { id: 'robot', label: 'Robot', title: 'Robot QrX16', tasks: ['robot'] },
  { id: 'pack', label: 'Sac', title: `Paquetage pour ${data.durationDays} jours` },
  { id: 'radio', label: 'Antenne', title: 'Liaison radio' },
  { id: 'departure', label: 'Départ', title: 'Départ du raid' },
];

// Chaque tâche est une activité à part : une seule consigne et un seul mini-jeu à l'écran.
const activities = zones.flatMap((zone) => (zone.tasks
  ? zone.tasks.map((id) => {
    const task = data.tasks.find((entry) => entry.id === id);
    // Survie et tour du camp se jouent sur la vue d'ensemble : les points à inspecter sont partout.
    return { key: id, zone, task, label: task.label, focus: id === 'survival' || id === 'perimeter' ? 'camp' : zone.id };
  })
  : [{ key: zone.id, zone, focus: zone.id === 'departure' ? 'camp' : zone.id, label: { pack: `Préparer le sac pour ${data.durationDays} jours`, radio: 'Tester la liaison radio', departure: 'Partir en raid' }[zone.id] }]));

const idleWorld = { launch(done) { done(); }, look() {}, dirt() {}, robot() {}, aim() {}, sponge() {}, items() {}, weather() {}, gesture() {}, targets() {}, burst() {}, bump() {}, stock() {}, celebrate() {}, wipeBand() {}, has3D: () => false };
const icons = { water: '💧', food: '🥫', radio: '📻', phone: '📱', medkit: '⛑️', science: '🔬' };

export function createChecklist(root, { companion, onFocus, world = idleWorld, seed = seedFrom(window.location.search), onDepart = () => {} } = {}) {
  // Une graine par partie : les valeurs changent à chaque visite, « ?seed=… » rejoue la même partie.
  // Chaque jeu a son propre tirage : l'ordre dans lequel on les joue ne change pas les valeurs.
  const store = createStore(withRandomStart(data, createRandom(`${seed}:sac`)), { storage: browserStorage() });

  // Barre de mission : progression globale et prochaine action, toujours visibles.
  const header = root.querySelector('.camp-header') ?? root;
  const progress = element('div', '', 'camp-progress');
  const progressLabel = element('p', '', 'camp-progress-label');
  progressLabel.id = 'camp-progress-label';
  const meter = element('progress');
  meter.max = activities.length;
  meter.setAttribute('aria-labelledby', progressLabel.id);
  // Un seul gros bouton pour avancer : il lance toujours la prochaine activité.
  const guide = element('button', '', 'camp-button camp-start');
  guide.type = 'button';
  progress.append(progressLabel, meter);
  // Météo réelle du lieu, avec source et heure ; la mission reste jouable sans elle.
  const weatherBox = element('div', '', 'camp-weather');
  header.append(progress);
  weatherBox.setAttribute('aria-label', 'Météo du camp');
  root.append(weatherBox);
  let forecast;
  let weatherRequest;
  async function loadWeather() {
    weatherRequest?.abort();
    const request = new AbortController();
    weatherRequest = request;
    renderWeather();
    const result = await fetchForecast({ signal: request.signal });
    if (request.signal.aborted) return;
    forecast = result;
    weatherRequest = undefined;
    world.weather(forecast);
    renderWeather();
    if (current) render();
  }
  function renderWeather() {
    if (weatherRequest) {
      weatherBox.replaceChildren(element('span', `Météo à ${SESRIEM.name} : chargement…`));
      return;
    }
    if (!forecast) {
      const retry = element('button', 'Réessayer', 'camp-link');
      retry.type = 'button';
      retry.addEventListener('click', loadWeather);
      weatherBox.replaceChildren(element('span', `Météo à ${SESRIEM.name} indisponible. La préparation reste possible.`), retry);
      return;
    }
    const { icon, label } = describe(forecast.code);
    const at = forecast.time.slice(11, 16).replace(':', ' h ');
    weatherBox.replaceChildren(
      element('strong', `${icon} ${forecast.temperature} °C à ${SESRIEM.name}`),
      element('span', `${label} · max ${forecast.max} °C · vent ${forecast.wind} km/h · humidité ${forecast.humidity} %`, 'camp-weather-detail'),
      element('small', `Source : Open-Meteo, relevé de ${at} (heure de Namibie)`),
    );
  }

  const hotspots = element('nav', '', 'camp-hotspots');
  hotspots.setAttribute('aria-label', 'Éléments du camp');
  const activityDock = element('div', '', 'camp-activity-dock');
  const panel = element('section', '', 'camp-panel');
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'camp-panel-title');
  const top = element('div', '', 'camp-panel-top');
  const dots = element('nav', '', 'camp-dots');
  dots.setAttribute('aria-label', 'Activités de préparation');
  const close = element('button', '✕', 'camp-icon-button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Fermer et revenir à la vue du camp');
  top.append(dots, close);
  const title = element('h2');
  title.id = 'camp-panel-title';
  title.tabIndex = -1;
  const announce = element('p', '', 'camp-announce');
  announce.setAttribute('role', 'status');
  const body = element('div', '', 'camp-panel-body');
  panel.append(top, title, announce, body);
  activityDock.append(panel);
  root.append(hotspots, guide, activityDock);

  // Les mini-jeux sont conservés pour ne pas perdre la progression au réaffichage.
  const running = new Map();
  let current = null;
  let confirmReset = false;
  let justPacked = null;
  let justWon = false;
  // Étoiles du dernier jeu gagné (de 1 à 3), affichées dans le bravo.
  let stars = null;
  let launching = false;
  let advanceTimer;
  let departureTimer;

  const markers = zones.map((zone) => {
    const node = element('button', '', 'camp-hotspot');
    node.type = 'button';
    node.dataset.zone = zone.id;
    node.addEventListener('click', () => open(activities.find((entry) => entry.zone === zone && !activityOk(entry)) ?? activities.find((entry) => entry.zone === zone)));
    hotspots.append(node);
    return node;
  });
  const dotButtons = activities.map((activity, index) => {
    const node = element('button', '', 'camp-dot');
    node.type = 'button';
    node.addEventListener('click', () => open(activity));
    node.dataset.index = index;
    dots.append(node);
    return node;
  });

  const isDue = (id) => {
    const task = store.get().tasks[id];
    return !task.done && (task.occurrence === 1 || task.dueAt < Date.now());
  };
  const problemOf = (item) => itemProblem(item, store.get().items[item.id], store.get().durationDays);

  function zoneOk(zone) {
    if (zone.tasks) return !zone.tasks.some(isDue);
    if (zone.id === 'pack') return !data.items.some((item) => item.critical && problemOf(item));
    if (zone.id === 'radio') return store.get().radioTest === 'received';
    return store.get().step === 'depart-valide';
  }
  const activityOk = (activity) => (activity.task ? !isDue(activity.task.id) : zoneOk(activity.zone));
  // Prochaine activité à faire, en partant de celle qui suit « after » (et en revenant au début si besoin).
  function nextActivity(after) {
    const from = after ? activities.indexOf(after) + 1 : 0;
    return activities.slice(from).concat(activities.slice(0, from)).find((activity) => activity !== after && !activityOk(activity)) ?? null;
  }

  function open(activity) {
    if (!activity) return;
    clearTimeout(advanceTimer);
    current = activity;
    confirmReset = false;
    justWon = false;
    panel.hidden = false;
    root.classList.add('is-zoomed');
    announce.textContent = '';
    stars = null;
    // La caméra part d'abord : un jeu peut ensuite la déplacer (ronde d'inspection).
    onFocus?.(activity.focus);
    render();
    title.focus();
  }
  const openZone = (id) => open(activities.find((activity) => activity.zone.id === id));

  guide.addEventListener('click', () => open(nextActivity()));

  function hide() {
    clearTimeout(advanceTimer);
    current = null;
    world.gesture?.(null);
    world.targets?.(null);
    panel.hidden = true;
    root.classList.remove('is-zoomed');
    onFocus?.(null);
    render();
    (guide.disabled ? header.querySelector('h1') : guide)?.focus({ preventScroll: true });
  }
  close.addEventListener('click', hide);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current && !companion?.contains(event.target)) hide();
  });

  function button(key, label, action, message, className = 'camp-button') {
    const node = element('button', label, className);
    node.type = 'button';
    node.dataset.key = key;
    node.addEventListener('click', () => {
      action();
      if (message) announce.textContent = message;
      render();
      const next = body.querySelector(`[data-key="${key}"]:not(:disabled)`);
      (next ?? title).focus();
    });
    return node;
  }

  function row(heading, detail, ok, action) {
    const node = element('li', '', ok ? 'camp-row is-ok' : 'camp-row');
    const text = element('div');
    text.append(element('strong', `${ok ? '✔' : '⚠'} ${heading}`), element('span', detail));
    node.append(text);
    if (action) node.append(action);
    return node;
  }

  function play(key, build, finish, message) {
    if (!running.has(key)) {
      const game = build((score) => {
        if (running.get(key) !== game) return;
        running.delete(key);
        stars = Number.isInteger(score) ? Math.min(3, Math.max(1, score)) : null;
        finish();
        world.celebrate?.(current?.zone.id === 'departure' ? 'robot' : current?.zone.id);
        announce.textContent = message;
        justWon = true;
        render();
        if (!current) return;
        (body.querySelector('.camp-done .camp-button, .camp-game button') ?? title).focus();
      });
      running.set(key, game);
    }
    return running.get(key);
  }

  function taskGame(task) {
    const state = store.get().tasks[task.id];
    const time = new Date(state.dueAt).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const view = element('div', '', 'camp-task');
    view.append(
      element('p', `Avant ${time}${task.everyHours ? ` · toutes les ${task.everyHours} h` : ''}`, 'camp-due'),
      play(`${task.id}:${state.occurrence}`, (win) => games[task.id](win, world, createRandom(`${seed}:${task.id}:${state.occurrence}`)), () => store.completeTask(task.id), `${task.label} : réussi.`),
    );
    return view;
  }

  function itemRow(item) {
    const state = store.get().items[item.id];
    const problem = problemOf(item);
    const detail = `${item.critical ? 'Critique' : 'Facultatif'} · ${problem ?? 'prêt'}`;
    const node = row(item.label, detail, !problem);
    if (problem) {
      const build = item.perDay
        ? (win) => quantity(item, state.quantity, store.get().durationDays, win, world)
        : (win) => charger(item, state.battery, win, world);
      node.append(play(`item:${item.id}`, build, () => store.fixItem(item.id), `${item.label} : prêt.`));
    }
    return node;
  }

  const tips = () => (forecast ? advice(forecast).map((tip) => element('p', `☀ ${tip}`, 'camp-hint camp-weather-tip')) : []);

  // Sac : glisser (ou toucher) chaque objet pour le ranger et le contrôler.
  function bag() {
    const state = store.get();
    const view = element('div', '', 'camp-bag-view');
    const table = element('div', '', 'camp-table');
    const sack = element('div', '', 'camp-bag');
    const inside = element('div', '', 'camp-bag-inside');
    sack.append(element('strong', 'Sac de raid'), inside);
    const pack = (id) => {
      if (!data.items.some((item) => item.id === id) || state.items[id].checked) return;
      store.checkItem(id);
      justPacked = id;
      const item = data.items.find((entry) => entry.id === id);
      const problem = problemOf(item);
      // Contrôle à l'entrée du sac : un objet pas prêt est refusé et posé à côté.
      announce.textContent = problem ? `${item.label} refusé : ${problem}. Réglez-le à côté du sac.` : `${item.label} rangé dans le sac.`;
      render();
      (body.querySelector('.camp-spots .camp-chip, .camp-table .camp-object, .camp-list .camp-button') ?? title).focus();
    };
    const left = data.items.filter((item) => !state.items[item.id].checked);
    const problems = data.items.filter((item) => state.items[item.id].checked && problemOf(item));
    // Avec la 3D : on touche les objets posés sur la caisse (ou leurs bulles), ils volent dans le sac.
    if (world.has3D?.()) {
      const loose = left.map((item, index) => {
        const chip = spot(`pack-${item.id}`, icons[item.id], `Ranger : ${item.label}`, () => pack(item.id));
        chip.wrap.classList.add('is-compact');
        // Deux rangées de trois au-dessus de la caisse : ça tient aussi sur un téléphone.
        const perRow = Math.min(3, left.length);
        const row = Math.floor(index / 3);
        const inRow = row === Math.floor((left.length - 1) / 3) ? left.length - row * 3 : perRow;
        return { spot: chip, at: 'crate', color: '#f2c46a', offset: [((index % 3) - (inRow - 1) / 2) * 58, -110 + row * 58] };
      });
      const hint = left.length
        ? `Glissez chaque objet de la caisse jusque dans le sac (ou touchez-le). Le sac refuse ce qui n’est pas prêt. ${left.length} restant${left.length > 1 ? 's' : ''}.`
        : problems.length ? `Sac rempli ! Encore ${problems.length} réglage${problems.length > 1 ? 's' : ''} dans la scène.` : 'Sac complet et contrôlé.';
      justPacked = null;
      const zone = element('div', '', 'camp-spots');
      zone.append(...loose.map(({ spot: chip }) => chip.wrap));
      view.append(element('p', hint, 'camp-instruction'), ...tips(), zone);
      // Un réglage à la fois : les bulles ne se chevauchent pas et la consigne reste courte.
      // Les réglages viennent une fois la caisse vide, pour que les bulles ne se gênent pas.
      (left.length ? [] : problems.slice(0, 1)).forEach((item) => view.append(play(`item:${item.id}`, item.perDay
        ? (win) => quantity(item, state.items[item.id].quantity, state.durationDays, win, world)
        : (win) => charger(item, state.items[item.id].battery, win, world), () => store.fixItem(item.id), `${item.label} : prêt.`)));
      view.activate = () => {
        if (!left.length) return;
        anchor(world, loose, 'bag');
        world.gesture({ mode: 'pick', onPick: pack });
      };
      return view;
    }
    const fixes = element('ul', '', 'camp-list');
    problems.forEach((item) => {
      const node = itemRow(item);
      node.dataset.detail = item.id;
      fixes.append(node);
    });
    data.items.forEach((item) => {
      const packed = state.items[item.id].checked;
      const node = element('button', '', 'camp-object');
      node.type = 'button';
      node.dataset.item = item.id;
      node.append(element('b', icons[item.id]), element('span', packed ? `${problemOf(item) ? '⚠' : '✔'} ${item.label}` : item.label));
      if (packed) {
        if (item.id === justPacked) node.classList.add('is-new');
        node.addEventListener('click', () => body.querySelector(`[data-detail="${item.id}"]`)?.scrollIntoView({ block: 'nearest' }));
        inside.append(node);
      } else {
        node.setAttribute('aria-label', `Ranger : ${item.label}`);
        node.draggable = true;
        node.addEventListener('dragstart', (event) => event.dataTransfer.setData('text/plain', item.id));
        node.addEventListener('click', () => pack(item.id));
        table.append(node);
      }
    });
    sack.addEventListener('dragover', (event) => event.preventDefault());
    sack.addEventListener('drop', (event) => {
      event.preventDefault();
      pack(event.dataTransfer.getData('text/plain'));
    });
    // Consigne en deux temps : ranger, puis corriger ce qui ne va pas.
    const hint = left.length
      ? `1. Touchez ou glissez chaque objet dans le sac (${left.length} restant${left.length > 1 ? 's' : ''}).`
      : problems.length ? `2. Corrigez ${problems.length > 1 ? 'les objets signalés' : 'l’objet signalé'} ci-dessous.` : 'Sac complet et contrôlé.';
    justPacked = null;
    view.append(element('p', hint, 'camp-instruction'), ...tips());
    if (left.length) view.append(table);
    view.append(sack, fixes);
    return view;
  }

  // Départ : les blocages sont des bulles posées sur le sac et la parabole, on touche le rover pour partir.
  function departure() {
    const view = element('div', '', 'camp-game');
    const message = element('p', '', 'camp-feedback');
    message.setAttribute('role', 'status');
    const list = [];
    if (store.get().step === 'depart-valide') {
      view.append(element('p', '✔ Départ validé. Le cockpit sera bientôt disponible.', 'camp-instruction'));
    } else {
      const missing = data.items.filter((item) => item.critical && problemOf(item));
      if (missing.length) {
        const chip = spot('block-pack', '🎒', `Sac : ${missing.length} à régler`, () => openZone('pack'));
        chip.state('flagged');
        list.push({ spot: chip, at: 'pack', color: '#ff8d82' });
      }
      if (store.get().radioTest !== 'received') {
        const chip = spot('block-radio', '📡', 'Radio : à tester', () => openZone('radio'));
        chip.state('flagged');
        list.push({ spot: chip, at: 'dish', color: '#ff8d82' });
      }
      const blocked = departureBlockers(data, store.get()).length > 0;
      const rover = spot('rover', '🚀', blocked ? 'Départ bloqué' : 'Partir en raid !', () => {
        if (departureBlockers(data, store.get()).length) {
          rover.flash('bad');
          message.textContent = 'Le rover refuse : réglez d’abord les bulles rouges.';
          return;
        }
        if (launching) return;
        launching = true;
        // Compte à rebours sur le rover, puis il file vers les dunes et on rejoint l'ISS.
        let count = 3;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const tickDown = () => {
          if (count > 0) {
            rover.set('🚀', `Départ dans ${count}…`);
            rover.flash('tick');
            world.burst?.('rover', true);
            message.textContent = `${count}…`;
            count -= 1;
            departureTimer = setTimeout(tickDown, reduced ? 0 : 700);
            return;
          }
          world.celebrate?.('robot');
          store.depart();
          announce.textContent = 'Départ validé : cap sur les dunes !';
          render();
          world.launch((() => {
            root.classList.add('is-leaving');
            departureTimer = setTimeout(() => {
              root.classList.remove('is-leaving');
              launching = false;
              hide();
              onDepart();
            }, reduced ? 0 : 900);
          }));
        };
        tickDown();
      });
      rover.state(blocked ? 'idle' : 'ok');
      list.push({ spot: rover, at: 'rover', color: blocked ? '#9aa3b8' : '#79dfc8' });
      view.append(element('p', blocked ? 'Touchez les bulles rouges pour lever les blocages, puis le rover pour partir.' : 'Tout est prêt : touchez le rover pour partir !', 'camp-instruction'), ...tips());
      const zone = element('div', '', 'camp-spots');
      zone.append(...list.map(({ spot: chip }) => chip.wrap));
      view.append(zone, message);
    }
    const reset = element('div', '', 'camp-reset');
    if (confirmReset) {
      reset.append(
        element('p', 'Effacer toute la préparation ?'),
        button('reset-yes', 'Oui, tout recommencer', () => {
          store.reset();
          running.clear();
          confirmReset = false;
          world.robot({ x: 2, y: 4, turn: 0 });
          world.aim(0, 0);
        }, 'Mission réinitialisée.', 'camp-button camp-danger'),
        button('reset', 'Annuler', () => { confirmReset = false; }, ''),
      );
    } else {
      reset.append(button('reset', 'Recommencer la mission', () => { confirmReset = true; }, '', 'camp-button camp-button-soft'));
    }
    const more = keys(world, reset);
    more.querySelector('summary').textContent = '⚙ Plus d’options';
    more.open = confirmReset;
    view.append(more);
    view.activate = () => anchor(world, list);
    return view;
  }

  function radioTest() {
    const radio = data.items.find((item) => item.id === 'radio');
    const done = store.get().radioTest === 'received';
    const blocked = Boolean(problemOf(radio));
    if (done) return element('p', '✔ Signal reçu (simulé).', 'camp-hint');
    // Radio pas prête : on la recharge ici même, au pied de l'antenne, puis on passe au réglage.
    if (blocked) {
      const state = store.get().items.radio;
      return play('radio-charge', (win) => charger(radio, state.battery, win, world, 'dish'), () => store.fixItem('radio'), 'Radio chargée et rangée : réglez maintenant l’antenne.');
    }
    return play('radio-test', (win) => tuning(win, world, createRandom(`${seed}:radio`)), () => store.testRadio(), 'Signal radio reçu.');
  }

  function content(activity) {
    if (activity.task) return taskGame(activity.task);
    if (activity.zone.id === 'pack') return bag();
    if (activity.zone.id === 'radio') return radioTest();
    return departure();
  }

  // Activité réussie : bravo, puis passage automatique à la suivante.
  function doneBox(activity) {
    const box = element('div', '', 'camp-done');
    const next = nextActivity(activity);
    box.append(element('p', '✔ Bravo, c’est fait !'));
    if (stars) {
      const rating = element('p', `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, 'camp-stars');
      rating.setAttribute('aria-label', `${stars} étoile${stars > 1 ? 's' : ''} sur 3`);
      box.append(rating);
    }
    if (next) {
      box.append(button('next', `Suivant : ${next.label} →`, () => open(next), '', 'camp-button camp-start-inline'));
    } else {
      box.append(button('next', 'Tout est prêt : aller au départ →', () => openZone('departure'), '', 'camp-button camp-start-inline'));
    }
    if (justWon && next) {
      clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => { if (current === activity) open(next); }, 1800);
    }
    return box;
  }

  function render() {
    const next = nextActivity();
    const ready = activities.filter(activityOk).length;
    zones.forEach((zone, index) => {
      const ok = zoneOk(zone);
      const isNext = zone === next?.zone;
      const marker = markers[index];
      marker.textContent = `${ok ? '✔' : isNext ? '➜' : '○'} ${zone.label}`;
      marker.setAttribute('aria-label', `${zone.title} : ${ok ? 'prêt' : isNext ? 'prochaine étape' : 'à faire'}`);
      marker.classList.toggle('is-ok', ok);
      marker.classList.toggle('is-next', isNext);
    });
    meter.value = ready;
    progressLabel.textContent = `Préparation : ${ready}/${activities.length} activités faites`;
    guide.textContent = next ? `▶ ${ready ? 'Continuer' : 'Commencer'} : ${next.label}` : '✔ Camp prêt, départ validé';
    guide.disabled = !next;
    activities.forEach((activity, index) => {
      const ok = activityOk(activity);
      const node = dotButtons[index];
      node.textContent = ok ? '✔' : String(index + 1);
      node.classList.toggle('is-ok', ok);
      node.classList.toggle('is-current', activity === current);
      node.setAttribute('aria-label', `Activité ${index + 1} : ${activity.label}, ${ok ? 'faite' : 'à faire'}`);
      if (activity === current) node.setAttribute('aria-current', 'step');
      else node.removeAttribute('aria-current');
    });

    const packed = data.items.filter((item) => store.get().items[item.id].checked).map((item) => item.id);
    const refused = packed.filter((id) => problemOf(data.items.find((item) => item.id === id)));
    world.items({ packed: packed.filter((id) => !refused.includes(id)), beside: refused, unpacked: data.items.map((item) => item.id).filter((id) => !packed.includes(id)) });
    if (!running.has('item:water')) world.stock(refused.includes('water') ? store.get().items.water.quantity : 0);
    if (!isDue('solar')) world.dirt(0);
    else if (!running.has(`solar:${store.get().tasks.solar.occurrence}`)) world.dirt(1);
    if (!current) {
      if (companion && companion.parentElement !== root) root.append(companion);
      reportActivity(root, 'camp-overview', { next: next?.label });
      return;
    }

    title.textContent = current.label;
    const warning = store.isPersistent() ? [] : [element('p', 'Sauvegarde indisponible : la reprise après fermeture ne sera pas possible.', 'camp-hint')];
    const finished = activityOk(current) && current.zone.id !== 'departure';
    body.replaceChildren(...warning, finished ? doneBox(current) : content(current));
    justWon = false;
    // Les mini-jeux visibles prennent la main sur les gestes et les bulles de la scène 3D.
    world.gesture?.(null);
    world.targets?.(null);
    body.querySelectorAll('.camp-game, .camp-bag-view').forEach((game) => game.activate?.());

    if (companion && companion.parentElement !== activityDock) activityDock.prepend(companion);
    if (finished || current.key === 'departure' && store.get().step === 'depart-valide') {
      reportActivity(root, 'camp-completed', { activity: current.label, next: nextActivity(current)?.label });
    } else {
      const instruction = [...body.querySelectorAll('.camp-instruction')].map((node) => node.textContent).join(' ');
      const blocked = current.key === 'departure' && departureBlockers(data, store.get()).length > 0;
      reportActivity(root, 'camp-guidance', { activity: current.key, instruction, blocked });
    }
  }

  // Sans positions 3D, les boutons restent alignés dans la barre du bas.
  function place(anchors) {
    markers.forEach((node) => {
      const point = anchors?.[node.dataset.zone];
      node.classList.toggle('is-placed', Boolean(point));
      node.style.left = point ? `clamp(4rem, ${point.left}%, calc(100% - 4rem))` : '';
      node.style.top = point ? `${point.top}%` : '';
    });
  }

  function resume() {
    if (!forecast && !weatherRequest) loadWeather();
  }

  function fallback() {
    for (const id of ['solar', 'robot']) running.delete(`${id}:${store.get().tasks[id].occurrence}`);
    running.delete('radio-test');
    place(null);
    render();
  }

  function pause() {
    weatherRequest?.abort();
    weatherRequest = undefined;
    clearTimeout(advanceTimer);
    clearTimeout(departureTimer);
    launching = false;
    root.classList.remove('is-leaving');
    root.querySelectorAll('.is-held').forEach((button) => button.dispatchEvent(new Event('camp:pause')));
  }

  render();
  return { refresh: render, place, seed, resume, pause, fallback, current: () => current?.focus ?? null };
}
