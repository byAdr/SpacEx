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

export function createChecklist(root, { onFocus } = {}) {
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
    card.append(play(`${task.id}:${current.occurrence}`, games[task.id], () => store.completeTask(task.id), `${task.label} : réussi.`));
    return card;
  }

  function itemRow(item) {
    const current = store.get().items[item.id];
    const problem = problemOf(item);
    const detail = `${item.critical ? 'Critique' : 'Facultatif'} · ${problem ?? 'prêt'}`;
    if (!current.checked) {
      return row(item.label, detail, false, button(`item-${item.id}`, 'Contrôler', () => store.checkItem(item.id), `${item.label} : contrôle effectué.`));
    }
    const node = row(item.label, detail, !problem);
    if (problem) {
      const build = item.perDay
        ? (win) => quantity(item, current.quantity, store.get().durationDays, win)
        : (win) => charger(current.battery, win);
      node.append(play(`item:${item.id}`, build, () => store.fixItem(item.id), `${item.label} : prêt.`));
    }
    return node;
  }

  function content(zone) {
    const list = element('ul', '', 'camp-list');
    if (zone.tasks) {
      list.append(...data.tasks.filter((task) => zone.tasks.includes(task.id)).map(taskCard));
    } else if (zone.id === 'pack') {
      list.append(...data.items.map(itemRow));
    } else if (zone.id === 'radio') {
      const radio = data.items.find((item) => item.id === 'radio');
      const done = store.get().radioTest === 'received';
      const blocked = Boolean(problemOf(radio));
      const detail = done ? 'Signal reçu (simulé)' : blocked ? 'Ouvrez le sac : la radio doit être contrôlée et rechargée.' : 'Prêt à régler';
      const node = row('Test radio', detail, done);
      if (!done && !blocked) node.append(play('radio-test', tuning, () => store.testRadio(), 'Signal radio reçu.'));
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
      list.append(button('reset', 'Recommencer la mission', () => { store.reset(); running.clear(); }, 'Mission réinitialisée.'));
    }
    return list;
  }

  function render() {
    zones.forEach((zone, index) => {
      const ok = zoneOk(zone);
      markers[index].textContent = `${ok ? '✔' : '⚠'} ${zone.label}`;
      markers[index].classList.toggle('is-ok', ok);
    });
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
