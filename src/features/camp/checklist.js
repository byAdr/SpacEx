import data from '../../data/camp.json';
import { departureBlockers, itemProblem } from '../../mission/departure.js';
import { createStore } from '../../mission/store.js';
import { charger, games, quantity, tuning } from './games.js';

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

const zones = [
  { id: 'tent', label: 'Tente', title: 'Santé et camp', tasks: ['health', 'survival', 'perimeter'] },
  { id: 'solar', label: 'Panneau', title: 'Énergie', tasks: ['solar'] },
  { id: 'robot', label: 'Robot', title: 'Robot QrX16', tasks: ['robot'] },
  { id: 'pack', label: 'Sac', title: `Paquetage pour ${data.durationDays} jours` },
  { id: 'radio', label: 'Antenne', title: 'Liaison radio' },
  { id: 'departure', label: 'Départ', title: 'Départ du raid' },
];

const idleWorld = { dirt() {}, robot() {}, aim() {} };
const icons = { water: '💧', food: '🥫', radio: '📻', phone: '📱', medkit: '⛑️', science: '🔬' };

export function createChecklist(root, { onFocus, world = idleWorld } = {}) {
  const store = createStore(data, { storage: browserStorage() });
  const hotspots = element('nav', '', 'camp-hotspots');
  hotspots.setAttribute('aria-label', 'Éléments du camp');
  const panel = element('aside', '', 'camp-panel');
  panel.hidden = true;
  const announce = element('p', '', 'camp-announce');
  announce.setAttribute('role', 'status');
  const body = element('div');
  const title = element('h2');
  title.tabIndex = -1;
  const close = element('button', 'Fermer', 'camp-button');
  close.type = 'button';
  panel.append(close, title, announce, body);
  const guide = element('button', '', 'camp-button camp-next');
  guide.type = 'button';
  root.append(hotspots, guide, panel);

  // Les mini-jeux sont conservés pour ne pas perdre la progression au réaffichage.
  const running = new Map();
  let openZone = null;

  const markers = zones.map((zone) => {
    const node = element('button', '', 'camp-hotspot');
    node.type = 'button';
    node.dataset.zone = zone.id;
    node.addEventListener('click', () => open(zone));
    hotspots.append(node);
    return node;
  });

  function open(zone) {
    openZone = zone;
    panel.hidden = false;
    root.classList.add('is-zoomed');
    announce.textContent = '';
    render();
    onFocus?.(zone.id);
    title.focus();
  }

  function nextZone() {
    const order = ['tent', 'solar', 'robot', 'pack', 'radio', 'departure'];
    return zones.find((zone) => zone.id === order.find((id) => !zoneOk(zones.find((item) => item.id === id))));
  }
  guide.addEventListener('click', () => {
    const zone = nextZone();
    if (zone) open(zone);
  });

  function hide() {
    const marker = markers.find((node) => node.dataset.zone === openZone?.id);
    openZone = null;
    panel.hidden = true;
    root.classList.remove('is-zoomed');
    onFocus?.(null);
    marker?.focus();
  }
  close.addEventListener('click', hide);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && openZone) hide();
  });

  function button(key, label, action, message) {
    const node = element('button', label, 'camp-button');
    node.type = 'button';
    node.dataset.key = key;
    node.addEventListener('click', () => {
      action();
      announce.textContent = message;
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

  function play(key, build, finish, message) {
    if (!running.has(key)) {
      const game = build(() => {
        if (running.get(key) !== game) return;
        running.delete(key);
        finish();
        announce.textContent = message;
        render();
        if (openZone) title.focus();
      });
      running.set(key, game);
    }
    return running.get(key);
  }

  function taskCard(task) {
    const current = store.get().tasks[task.id];
    const time = new Date(current.dueAt).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    if (!isDue(task.id)) {
      return row(task.label, current.done ? 'Terminée' : `Fait. Prochaine échéance : ${time}`, true);
    }
    const card = row(task.label, `Échéance : ${time}`, false);
    card.append(play(`${task.id}:${current.occurrence}`, (win) => games[task.id](win, world), () => store.completeTask(task.id), `${task.label} : réussi.`));
    return card;
  }

  function itemRow(item) {
    const current = store.get().items[item.id];
    const problem = problemOf(item);
    const detail = `${item.critical ? 'Critique' : 'Facultatif'} · ${problem ?? 'prêt'}`;
    const node = row(item.label, detail, !problem);
    if (problem) {
      const build = item.perDay
        ? (win) => quantity(item, current.quantity, store.get().durationDays, win)
        : (win) => charger(current.battery, win);
      node.append(play(`item:${item.id}`, build, () => store.fixItem(item.id), `${item.label} : prêt.`));
    }
    return node;
  }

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
      announce.textContent = `${data.items.find((item) => item.id === id).label} rangé dans le sac.`;
      render();
      (body.querySelector(`[data-item="${id}"]`) ?? title).focus();
    };
    data.items.forEach((item) => {
      const packed = state.items[item.id].checked;
      const node = element('button', '', 'camp-object');
      node.type = 'button';
      node.dataset.item = item.id;
      node.append(element('b', icons[item.id]), element('span', packed ? `${problemOf(item) ? '⚠' : '✔'} ${item.label}` : item.label));
      if (packed) {
        node.addEventListener('click', () => body.querySelector(`[data-detail="${item.id}"]`)?.scrollIntoView({ block: 'nearest' }));
        inside.append(node);
      } else {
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
    const fixes = element('ul', '', 'camp-list');
    data.items.filter((item) => state.items[item.id].checked && problemOf(item)).forEach((item) => {
      const node = itemRow(item);
      node.dataset.detail = item.id;
      fixes.append(node);
    });
    view.append(element('p', 'Glissez les objets dans le sac, ou touchez-les.'), table, sack, fixes);
    return view;
  }

  function content(zone) {
    if (zone.id === 'pack') return bag();
    const list = element('ul', '', 'camp-list');
    if (zone.tasks) {
      list.append(...data.tasks.filter((task) => zone.tasks.includes(task.id)).map(taskCard));
    } else if (zone.id === 'radio') {
      const radio = data.items.find((item) => item.id === 'radio');
      const done = store.get().radioTest === 'received';
      const blocked = Boolean(problemOf(radio));
      const detail = done ? 'Signal reçu (simulé)' : blocked ? 'Ouvrez le sac : la radio doit être contrôlée et rechargée.' : 'Prêt à régler';
      const node = row('Test radio', detail, done);
      if (!done && !blocked) node.append(play('radio-test', (win) => tuning(win, world), () => store.testRadio(), 'Signal radio reçu.'));
      list.append(node);
    } else {
      const done = store.get().step === 'depart-valide';
      const blockers = departureBlockers(data, store.get());
      if (done) {
        list.append(row('Départ validé', 'Le cockpit sera bientôt disponible.', true));
      } else {
        list.append(...blockers.map((reason) => row(reason, 'À régler avant de partir', false)));
        const go = button('depart', 'Partir en raid', () => store.depart(), 'Départ validé.');
        go.disabled = blockers.length > 0;
        list.append(go);
      }
      list.append(button('reset', 'Recommencer la mission', () => { store.reset(); running.clear(); world.robot({ x: 2, y: 4, turn: 0 }); world.aim(0, 0); }, 'Mission réinitialisée.'));
    }
    return list;
  }

  function render() {
    zones.forEach((zone, index) => {
      const ok = zoneOk(zone);
      markers[index].textContent = `${ok ? '✔' : '⚠'} ${zone.label}`;
      markers[index].classList.toggle('is-ok', ok);
    });
    if (!isDue('solar')) world.dirt(0);
    else if (!running.has(`solar:${store.get().tasks.solar.occurrence}`)) world.dirt(1);
    const next = nextZone();
    const index = next ? zones.indexOf(next) + 1 : zones.length;
    guide.textContent = next ? `Prochaine action (${index}/${zones.length}) : ${next.title} →` : '✔ Camp prêt, départ validé';
    if (!openZone) return;
    title.textContent = openZone.title;
    const warning = store.isPersistent() ? [] : [element('p', 'Sauvegarde indisponible : la reprise après fermeture ne sera pas possible.')];
    body.replaceChildren(...warning, content(openZone), element('p', 'Quantités, batteries et signaux sont simulés.', 'camp-note'));
  }

  // Sans positions 3D, les boutons restent alignés dans la barre du bas.
  function place(anchors) {
    markers.forEach((node) => {
      const point = anchors?.[node.dataset.zone];
      node.classList.toggle('is-placed', Boolean(point));
      node.style.left = point ? `${point.left}%` : '';
      node.style.top = point ? `${point.top}%` : '';
    });
  }

  render();
  return { refresh: render, place, current: () => openZone?.id ?? null };
}
