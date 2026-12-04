import data from '../../data/moon.json';
import { launchBlockers, missionReport, resolveProtocol } from '../../mission/lunar.js';
import { createMoonStore, readShared } from '../../mission/moonStore.js';
import { anchor, spot } from './ui.js';
import { antenna, leak, meteor, protocolCheck, samples, solar, suit } from './games.js';
import { createRandom, seedFrom } from './scenario.js';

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

// Zones de la base : un bouton par zone dans la vue d'ensemble, posé sur son objet en 3D.
const ZONES = {
  suit: 'Combinaison',
  solar: 'Panneau',
  habitat: 'Habitat',
  greenhouse: 'Serre',
  antenna: 'Antenne',
  samples: 'Échantillons',
  lander: 'Module',
};
const GAMES = { suit, solar, leak, meteor, antenna, samples, protocol: protocolCheck };

export const idleWorld = {
  gesture() {}, targets() {}, focus() {}, burst() {}, celebrate() {}, suit() {}, puff() {}, panel() {}, dish() {}, pulse() {},
  leak() {}, patch() {}, dome() {}, meteor() {}, beacon() {}, relay() {}, rocks() {}, store() {}, bounceRock() {}, reset() {},
  launch(done) { done(); },
  has3D: () => false,
};

// Déroulé guidé du niveau Lune : une activité à la fois, la suivante s'ouvre toute seule.
export function createFlow(root, { world = idleWorld, protocolOption, onFinish = () => {}, onRestart = () => {} }) {
  const storage = browserStorage();
  const store = createMoonStore(data, { storage });
  // « ?seed=… » rejoue une partie précise ; sinon la partie sauvegardée garde sa graine.
  const asked = new URLSearchParams(window.location.search).get('seed');
  const seed = store.useSeed(asked && /^[\w-]{1,32}$/.test(asked) ? asked : null, seedFrom(''));
  const shared = () => readShared(storage);
  const protocol = () => resolveProtocol(data, { option: protocolOption, shared: shared(), search: window.location.search });
  const activities = data.activities.map((activity) => ({
    ...activity,
    // Le relais orbital se joue en levant les yeux vers le ciel.
    focus: activity.id === 'protocol' ? (protocol().id === 'relais-orbital' ? 'sky' : protocol().id === 'balise-auto' ? 'base' : 'antenna') : activity.zone,
  }));

  const header = root.querySelector('.camp-header') ?? root;
  const progress = element('div', '', 'camp-progress');
  const progressLabel = element('p', '', 'camp-progress-label');
  progressLabel.id = 'moon-progress-label';
  const meter = element('progress');
  meter.max = activities.length;
  meter.setAttribute('aria-labelledby', progressLabel.id);
  progress.append(progressLabel, meter);
  header.append(progress);
  const guide = element('button', '', 'camp-button camp-start');
  guide.type = 'button';

  const hotspots = element('nav', '', 'camp-hotspots');
  hotspots.setAttribute('aria-label', 'Éléments de la base');
  const panel = element('section', '', 'camp-panel');
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'moon-panel-title');
  const top = element('div', '', 'camp-panel-top');
  const dots = element('nav', '', 'camp-dots');
  dots.setAttribute('aria-label', 'Activités de la base');
  const close = element('button', '✕', 'camp-icon-button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Fermer et revenir à la vue de la base');
  top.append(dots, close);
  const title = element('h2');
  title.id = 'moon-panel-title';
  title.tabIndex = -1;
  const announce = element('p', '', 'camp-announce');
  announce.setAttribute('role', 'status');
  const body = element('div', '', 'camp-panel-body');
  panel.append(top, title, announce, body);
  root.append(hotspots, guide, panel);

  const running = new Map();
  let current = null;
  let stars = null;
  let justWon = false;
  let launching = false;
  let advanceTimer;
  let launchTimer;
  let launchVersion = 0;

  const isDone = (activity) => store.get().done[activity.id];
  const nextActivity = (after) => {
    const from = after ? activities.indexOf(after) + 1 : 0;
    return activities.slice(from).concat(activities.slice(0, from)).find((activity) => activity !== after && !isDone(activity)) ?? null;
  };

  const markers = Object.entries(ZONES).map(([zone, label]) => {
    const node = element('button', '', 'camp-hotspot');
    node.type = 'button';
    node.dataset.zone = zone;
    node.dataset.label = label;
    node.addEventListener('click', () => {
      const list = activities.filter((activity) => activity.zone === zone);
      open(list.find((activity) => !isDone(activity)) ?? list[0]);
    });
    hotspots.append(node);
    return node;
  });
  const dotButtons = activities.map((activity) => {
    const node = element('button', '', 'camp-dot');
    node.type = 'button';
    node.addEventListener('click', () => open(activity));
    dots.append(node);
    return node;
  });

  function open(activity) {
    if (!activity) return;
    clearTimeout(advanceTimer);
    current = activity;
    justWon = false;
    stars = null;
    panel.hidden = false;
    root.classList.add('is-zoomed');
    announce.textContent = '';
    world.focus?.(activity.focus);
    render();
    title.focus();
  }
  guide.addEventListener('click', () => open(nextActivity()));

  function hide() {
    clearTimeout(advanceTimer);
    current = null;
    deactivate();
    world.gesture?.(null);
    world.targets?.(null);
    panel.hidden = true;
    root.classList.remove('is-zoomed');
    world.focus?.(null);
    guide.focus();
  }
  close.addEventListener('click', hide);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current) hide();
  });

  function play(activity) {
    const key = activity.id;
    if (!running.has(key)) {
      const game = GAMES[key]((score) => {
        if (running.get(key) !== game) return;
        running.delete(key);
        stars = Number.isInteger(score) ? Math.min(3, Math.max(1, score)) : null;
        store.complete(key, protocol());
        world.celebrate?.(activity.zone);
        announce.textContent = `${activity.label} : réussi.`;
        justWon = true;
        render();
        if (!current) return;
        (body.querySelector('.camp-done .camp-button') ?? title).focus();
      }, world, { random: createRandom(`${seed}:${key}`), data, protocol: protocol() });
      running.set(key, game);
    }
    return running.get(key);
  }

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
      const go = element('button', `Suivant : ${next.label} →`, 'camp-button camp-start-inline');
      go.type = 'button';
      go.addEventListener('click', () => open(next));
      box.append(go);
      if (justWon) advanceTimer = setTimeout(() => { if (current === activity) open(next); }, 1800);
    }
    return box;
  }

  // La vérification du protocole demande une antenne déjà pointée vers la Terre.
  function protocolView(activity) {
    if (!store.get().done.antenna && protocol().id !== 'balise-auto') {
      const view = element('div', '', 'camp-game');
      const go = element('button', 'Pointer l’antenne d’abord →', 'camp-button');
      go.type = 'button';
      go.addEventListener('click', () => open(activities.find((entry) => entry.id === 'antenna')));
      view.append(element('p', `Protocole ISS : ${protocol().label}. ${protocol().check} : il faut d’abord une antenne tournée vers la Terre.`, 'camp-instruction'), go);
      return view;
    }
    return play(activity);
  }

  // Bilan Namib → ISS → Lune, puis décollage du module de remontée.
  function launchView() {
    const view = element('div', '', 'camp-game');
    const message = element('p', '', 'camp-feedback');
    message.setAttribute('role', 'status');
    const report = element('ol', '', 'moon-report');
    report.setAttribute('aria-label', 'Bilan de mission');
    missionReport({ shared: shared(), protocol: protocol(), check: store.get().protocolCheck }).forEach((line) => {
      const item = element('li', '', line.ok ? 'is-ok' : '');
      item.append(element('small', line.step), element('strong', `${line.ok ? '✔' : '⚠'} ${line.title}`), element('span', line.detail));
      report.append(item);
    });
    view.append(element('p', 'Bilan de mission : du test radio du Namib à la vérification sur la Lune.', 'camp-instruction'), report);
    const blockers = launchBlockers(data, store.get());
    const list = [];
    if (store.get().launched) {
      view.append(element('p', '✔ Module en orbite. Mission lunaire terminée !', 'camp-hint'));
    } else {
      const module = spot('lander', '🚀', blockers.length ? `Décollage bloqué : ${blockers.length} à faire` : 'Décoller !', () => {
        if (launchBlockers(data, store.get()).length) {
          module.flash('bad');
          message.textContent = `Avant de décoller : ${launchBlockers(data, store.get()).join(', ')}.`;
          return;
        }
        if (launching) return;
        launching = true;
        const version = ++launchVersion;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        let count = 3;
        const tickDown = () => {
          if (version !== launchVersion) return;
          if (count > 0) {
            module.set('🚀', `Décollage dans ${count}…`);
            module.flash('tick');
            message.textContent = `${count}…`;
            count -= 1;
            launchTimer = setTimeout(tickDown, reduced ? 0 : 700);
            return;
          }
          store.launch();
          announce.textContent = 'Décollage ! Cap sur l’orbite lunaire.';
          world.targets?.(null);
          // Le panneau s'efface pendant le décollage : on voit la poussière soulevée au sol.
          root.classList.add('is-launching');
          world.launch((() => {
            if (version !== launchVersion) return;
            launching = false;
            root.classList.remove('is-launching');
            render();
            showEnding();
            onFinish(store.get());
          }));
        };
        tickDown();
      });
      module.state(blockers.length ? 'idle' : 'ok');
      list.push({ spot: module, at: 'lander', color: blockers.length ? '#9aa3b8' : '#79dfc8' });
      const zone = element('div', '', 'camp-spots');
      zone.append(module.wrap);
      view.append(zone, message);
    }
    if (store.get().launched) {
      const again = element('button', 'Revoir l’écran de fin', 'camp-button camp-button-soft');
      again.type = 'button';
      again.addEventListener('click', showEnding);
      view.append(again);
    }
    view.activate = () => anchor(world, list);
    return view;
  }

  // Recommencer le niveau : toujours disponible dans l'en-tête, avec une confirmation en deux temps.
  const restart = element('button', '↺ Recommencer', 'camp-button camp-button-soft moon-restart');
  restart.type = 'button';
  let restartTimer;
  restart.addEventListener('click', () => {
    if (!restart.classList.contains('is-confirm')) {
      restart.classList.add('is-confirm');
      restart.textContent = 'Tout effacer ? Confirmer';
      restartTimer = setTimeout(() => {
        restart.classList.remove('is-confirm');
        restart.textContent = '↺ Recommencer';
      }, 4000);
      return;
    }
    restartLevel();
  });
  const backButton = header.querySelector('[data-moon-back]');
  if (backButton) backButton.after(restart);
  else header.prepend(restart);

  function restartLevel() {
    pause();
    restart.classList.remove('is-confirm');
    restart.textContent = '↺ Recommencer';
    store.reset();
    store.useSeed(seed);
    launching = false;
    ending?.remove();
    ending = null;
    world.reset?.();
    onRestart();
    current = null;
    panel.hidden = true;
    root.classList.remove('is-zoomed', 'is-ended', 'is-launching');
    world.gesture?.(null);
    world.targets?.(null);
    world.focus?.(null);
    render();
    guide.focus();
  }

  // Écran de fin : le module rejoint l'orbite, le bilan Namib → ISS → Lune s'affiche en grand.
  let ending = null;
  function showEnding() {
    ending?.remove();
    ending = element('section', '', 'moon-ending');
    ending.setAttribute('role', 'dialog');
    ending.setAttribute('aria-modal', 'true');
    ending.setAttribute('aria-labelledby', 'moon-ending-title');
    const card = element('div', '', 'moon-ending-card');
    const heading = element('h2', 'Mission accomplie !');
    heading.id = 'moon-ending-title';
    heading.tabIndex = -1;
    const report = element('ol', '', 'moon-report');
    missionReport({ shared: shared(), protocol: protocol(), check: store.get().protocolCheck }).forEach((line) => {
      const item = element('li', '', line.ok ? 'is-ok' : '');
      item.append(element('small', line.step), element('strong', `${line.ok ? '✔' : '⚠'} ${line.title}`), element('span', line.detail));
      report.append(item);
    });
    const actions = element('div', '', 'moon-ending-actions');
    const again = element('button', '↺ Recommencer le niveau', 'camp-button');
    again.type = 'button';
    again.addEventListener('click', restartLevel);
    const stay = element('button', 'Revoir la base', 'camp-button camp-button-soft');
    stay.type = 'button';
    stay.addEventListener('click', () => {
      ending.remove();
      ending = null;
      root.classList.remove('is-ended');
      hide();
    });
    actions.append(again, stay);
    card.append(element('p', '🚀 Le module de remontée a rejoint l’orbite lunaire.', 'moon-ending-kicker'), heading,
      element('p', 'Du désert du Namib à la Lune, chaque étape a préparé la suivante :', 'moon-ending-lead'), report, actions);
    ending.append(element('div', '', 'moon-ending-stars'), card);
    root.append(ending);
    root.classList.add('is-ended');
    heading.focus();
  }
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && ending) ending.querySelector('.camp-button-soft')?.click();
  });

  let active = [];
  function deactivate() {
    active.forEach((game) => game.deactivate?.());
    active = [];
  }

  // Le site hôte quitte le niveau sans garder ses jeux ou son compte à rebours actifs.
  // Les activités terminées restent sauvegardées ; une activité interrompue repart au retour.
  function pause() {
    clearTimeout(advanceTimer);
    clearTimeout(restartTimer);
    clearTimeout(launchTimer);
    launchVersion += 1;
    launching = false;
    root.classList.remove('is-launching');
    restart.classList.remove('is-confirm');
    restart.textContent = '↺ Recommencer';
    deactivate();
    running.forEach((game) => game.dispose?.());
    running.clear();
    world.gesture?.(null);
    world.targets?.(null);
  }

  function render() {
    const next = nextActivity();
    const ready = activities.filter(isDone).length;
    markers.forEach((marker) => {
      const zone = marker.dataset.zone;
      const list = activities.filter((activity) => activity.zone === zone);
      const ok = list.every(isDone);
      const isNext = next?.zone === zone;
      marker.textContent = `${ok ? '✔' : isNext ? '➜' : '○'} ${marker.dataset.label}`;
      marker.setAttribute('aria-label', `${marker.dataset.label} : ${ok ? 'fait' : isNext ? 'prochaine étape' : 'à faire'}`);
      marker.classList.toggle('is-ok', ok);
      marker.classList.toggle('is-next', isNext);
    });
    meter.value = ready;
    progressLabel.textContent = `Base lunaire : ${ready}/${activities.length} activités faites`;
    guide.textContent = next ? `▶ ${ready ? 'Continuer' : 'Commencer'} : ${next.label}` : '✔ Mission lunaire terminée';
    guide.disabled = !next;
    activities.forEach((activity, index) => {
      const ok = isDone(activity);
      const node = dotButtons[index];
      node.textContent = ok ? '✔' : String(index + 1);
      node.classList.toggle('is-ok', ok);
      node.classList.toggle('is-current', activity === current);
      node.setAttribute('aria-label', `Activité ${index + 1} : ${activity.label}, ${ok ? 'faite' : 'à faire'}`);
      if (activity === current) node.setAttribute('aria-current', 'step');
      else node.removeAttribute('aria-current');
    });
    if (!current) return;

    title.textContent = current.id === 'protocol' ? `${current.label} : ${protocol().label}` : current.label;
    const warning = store.isPersistent() ? [] : [element('p', 'Sauvegarde indisponible : la reprise après fermeture ne sera pas possible.', 'camp-hint')];
    const finished = isDone(current) && current.id !== 'launch';
    deactivate();
    let content;
    if (finished) content = doneBox(current);
    else if (current.id === 'launch') content = launchView();
    else if (current.id === 'protocol') content = protocolView(current);
    else content = play(current);
    body.replaceChildren(...warning, content);
    justWon = false;
    world.gesture?.(null);
    world.targets?.(null);
    body.querySelectorAll('.camp-game').forEach((game) => {
      game.activate?.();
      active.push(game);
    });
  }

  function place(anchors) {
    markers.forEach((node) => {
      const point = anchors?.[node.dataset.zone];
      node.classList.toggle('is-placed', Boolean(point));
      node.style.left = point ? `${point.left}%` : '';
      node.style.top = point ? `${point.top}%` : '';
    });
  }

  render();
  return { refresh: render, resume: render, pause, place, current: () => current?.focus ?? null, protocol, store, seed, restart: restartLevel };
}
