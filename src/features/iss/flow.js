import data from '../../data/iss.json';
import { createIssStore, jackpotReady, namibRadio, readShared, writeProtocol } from '../../mission/issStore.js';
import { createKeyStore, isGroqKey } from './aiCards.js';
import { cards, claw, protocol, roulette, slot } from './games.js';
import { createRandom, seedFrom } from './scenario.js';
import { createSound } from './sound.js';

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

function button(label, onClick, className = 'camp-button') {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function formatTime(at) {
  if (!Number.isFinite(at)) return '';
  const date = new Date(at);
  return `le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${String(date.getHours()).padStart(2, '0')} h ${String(date.getMinutes()).padStart(2, '0')}`;
}

const GAMES = { cards, slot, roulette, claw, protocol };
// Jetons-avatars : la couleur et l'emblème du pion du joueur sur la table du protocole.
export const AVATARS = [
  { icon: '🚀', label: 'Fusée', color: '#f08a3c' },
  { icon: '🌍', label: 'Terre', color: '#4a90d9' },
  { icon: '🌙', label: 'Lune', color: '#c9ced8' },
  { icon: '🛰️', label: 'Satellite', color: '#79dfc8' },
  { icon: '👩‍🚀', label: 'Astronaute', color: '#f2c46a' },
];
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

export const idleWorld = {
  gesture() {}, targets() {}, focus() {}, burst() {}, celebrate() {}, cards() {}, reels() {}, lever() {}, night() {}, wheel() {}, arm() {},
  table() {}, board() {}, croupier() {}, tokens() {}, avatar() {}, gold() {}, zeroG() {}, jackpot() {}, reset() {}, die() {},
  has3D: () => false,
};

// Salle d'arcade en accès libre : chaque machine s'ouvre quand on veut, dans l'ordre qu'on veut.
export function createFlow(root, { world = idleWorld, onFinish = () => {}, onRestart = () => {} }) {
  const storage = browserStorage();
  const store = createIssStore(data, { storage });
  const asked = new URLSearchParams(window.location.search).get('seed');
  const seed = store.useSeed(asked && /^[\w-]{1,32}$/.test(asked) ? asked : null, seedFrom(''));
  const sound = createSound(storage);
  const keyStore = createKeyStore();
  const shared = () => readShared(storage);
  const namib = () => namibRadio(shared(), window.location.search);

  const header = root.querySelector('.camp-header') ?? root;
  const tools = element('div', '', 'iss-tools');
  // Le badge des jetons change aussi l'avatar du jeton du joueur (fusée, Terre, Lune…).
  const tokenBadge = button('', () => {
    store.setAvatar((store.get().avatar + 1) % AVATARS.length);
    sound.play('click');
    renderTokens();
    renderBoard();
  }, 'iss-tokens');
  const soundButton = button('', () => {
    const muted = sound.toggle();
    renderSound();
    if (!muted) sound.play('coin');
  }, 'camp-button camp-button-soft iss-tool');
  const keyButton = button('', () => openKey(), 'camp-button camp-button-soft iss-tool');
  tools.append(tokenBadge, keyButton, soundButton);
  const progress = element('div', '', 'camp-progress');
  const progressLabel = element('p', '', 'camp-progress-label');
  progressLabel.id = 'iss-progress-label';
  const meter = element('progress');
  meter.max = data.machines.length;
  meter.setAttribute('aria-labelledby', progressLabel.id);
  progress.append(progressLabel, meter);
  header.append(tools, progress);

  const hotspots = element('nav', '', 'camp-hotspots');
  hotspots.setAttribute('aria-label', 'Machines du casino');
  const lucky = button('🎲 Machine au hasard', () => {
    const pool = data.machines.filter((machine) => !store.get().done[machine.id]);
    const list = pool.length ? pool : data.machines;
    sound.play('whoosh');
    open(list[Math.floor(Math.random() * list.length)]);
  }, 'camp-button camp-start iss-lucky');

  const panel = element('section', '', 'camp-panel');
  panel.hidden = true;
  panel.setAttribute('aria-labelledby', 'iss-panel-title');
  const top = element('div', '', 'camp-panel-top');
  const dots = element('nav', '', 'camp-dots');
  dots.setAttribute('aria-label', 'Machines');
  const close = button('✕', () => hide(), 'camp-icon-button');
  close.setAttribute('aria-label', 'Fermer et revenir à la salle');
  top.append(dots, close);
  const title = element('h2');
  title.id = 'iss-panel-title';
  title.tabIndex = -1;
  const announce = element('p', '', 'camp-announce');
  announce.setAttribute('role', 'status');
  const body = element('div', '', 'camp-panel-body');
  panel.append(top, title, announce, body);
  root.append(hotspots, lucky, panel);

  const games = new Map();
  let plays = {};
  let current = null;
  let stars = null;
  let justWon = false;

  const isDone = (machine) => store.get().done[machine.id];
  const markers = data.machines.map((machine) => {
    const node = button('', () => open(machine), 'camp-hotspot');
    node.dataset.zone = machine.id;
    hotspots.append(node);
    return node;
  });
  // Dé flottant : un fait sur l'ISS à chaque lancer.
  const die = button('🎲', () => rollDie(), 'camp-hotspot iss-die');
  die.dataset.zone = 'die';
  die.setAttribute('aria-label', 'Dé flottant : un fait sur l’ISS');
  hotspots.append(die);
  const status = root.querySelector('[data-iss-status]');
  function rollDie() {
    const fact = data.facts[Math.floor(Math.random() * data.facts.length)];
    sound.play('card');
    world.die?.();
    if (status) status.textContent = `🎲 ${fact}`;
  }
  const dotButtons = data.machines.map((machine) => {
    const node = button(machine.icon, () => open(machine), 'camp-dot');
    dots.append(node);
    return node;
  });

  function ctx(machine) {
    plays[machine.id] = (plays[machine.id] ?? 0) + 1;
    return {
      data,
      store,
      seed,
      sound,
      keyStore,
      random: createRandom(`${seed}:${machine.id}:${plays[machine.id]}`),
      namib,
      formatTime,
      writeProtocol: (id) => writeProtocol(storage, data, id),
      onTokens: () => renderTokens(),
      onAi: () => renderKey(),
      openKey,
    };
  }

  function game(machine) {
    if (!games.has(machine.id)) {
      const made = GAMES[machine.id]((score) => {
        stars = Number.isInteger(score) ? score : null;
        store.complete(machine.id, stars ?? undefined);
        world.celebrate?.(machine.id);
        justWon = true;
        renderHub();
        renderBoard();
        if (jackpotReady(data, store.get()) && store.hitJackpot()) setTimeout(jackpot, 900);
      }, world, ctx(machine));
      games.set(machine.id, made);
    }
    return games.get(machine.id);
  }

  function open(machine) {
    if (!machine) return;
    deactivate();
    current = machine;
    justWon = false;
    stars = null;
    panel.hidden = false;
    root.classList.add('is-zoomed');
    announce.textContent = '';
    world.focus?.(machine.id);
    render();
    title.focus();
  }

  function hide() {
    deactivate();
    current = null;
    world.gesture?.(null);
    world.targets?.(null);
    panel.hidden = true;
    root.classList.remove('is-zoomed');
    world.focus?.(null);
    renderHub();
    lucky.focus();
  }
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && keyDialog && !keyDialog.hidden) closeKey();
    else if (event.key === 'Escape' && ending) ending.querySelector('.camp-button-soft')?.click();
    else if (event.key === 'Escape' && current) hide();
  });

  let active = null;
  function deactivate() {
    active?.deactivate?.();
    active = null;
  }

  function render() {
    renderHub();
    if (!current) return;
    title.textContent = `${current.icon} ${current.label}`;
    const warning = store.isPersistent() ? [] : [element('p', 'Sauvegarde indisponible : la reprise après fermeture ne sera pas possible.', 'camp-hint')];
    deactivate();
    const content = game(current);
    const top = [];
    if (isDone(current)) {
      const done = element('p', `✔ Réussie ${'★'.repeat(store.get().stars[current.id] ?? 1)}${'☆'.repeat(3 - (store.get().stars[current.id] ?? 1))} · rejoue autant que tu veux`, 'iss-done');
      top.push(done);
    }
    body.replaceChildren(...warning, ...top, content);
    world.gesture?.(null);
    world.targets?.(null);
    content.activate?.();
    active = content;
  }

  function renderHub() {
    const state = store.get();
    const count = data.machines.filter(isDone).length;
    markers.forEach((marker, index) => {
      const machine = data.machines[index];
      const ok = isDone(machine);
      marker.textContent = `${ok ? '✔' : machine.icon} ${machine.short}`;
      marker.setAttribute('aria-label', `${machine.label} : ${ok ? 'réussie' : 'à jouer'}`);
      marker.classList.toggle('is-ok', ok);
    });
    dotButtons.forEach((node, index) => {
      const machine = data.machines[index];
      node.classList.toggle('is-ok', isDone(machine));
      node.classList.toggle('is-current', machine === current);
      node.setAttribute('aria-label', `${machine.label} : ${isDone(machine) ? 'réussie' : 'à jouer'}`);
      if (machine === current) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    });
    meter.value = count;
    progressLabel.textContent = state.jackpot ? `Jackpot orbital ! ${count}/${data.machines.length} machines réussies` : `${count}/${data.machines.length} machines réussies : réussis-les toutes pour le jackpot`;
    if (current && justWon) {
      const header2 = body.querySelector('.iss-done');
      if (!header2) {
        const node = element('p', `✔ Réussie ${'★'.repeat(stars ?? 1)}${'☆'.repeat(3 - (stars ?? 1))} · rejoue autant que tu veux`, 'iss-done');
        node.setAttribute('role', 'status');
        body.prepend(node);
      }
    }
    renderTokens();
  }

  function renderTokens() {
    const { tokens, avatar } = store.get();
    const icon = AVATARS[avatar] ?? AVATARS[0];
    tokenBadge.textContent = `${icon.icon} ${tokens} jeton${tokens > 1 ? 's' : ''}`;
    tokenBadge.title = 'Jetons sans valeur, rien à acheter. Touche pour changer d’avatar.';
    tokenBadge.setAttribute('aria-label', `${tokens} jetons sans valeur. Avatar : ${icon.label}. Toucher pour changer d’avatar.`);
    world.tokens?.(tokens);
  }

  function renderSound() {
    soundButton.textContent = sound.muted() ? '🔇' : '🔊';
    soundButton.setAttribute('aria-label', sound.muted() ? 'Activer les sons' : 'Couper les sons');
  }

  function renderKey() {
    const has = Boolean(keyStore.get());
    keyButton.textContent = has ? '🔑 IA Groq' : '🔑 Clé Groq';
    keyButton.classList.toggle('is-on', has);
    keyButton.setAttribute('aria-label', has ? 'Clé Groq enregistrée : gérer la clé' : 'Coller une clé Groq pour que l’IA écrive les cartes');
  }

  // Le tableau 3D de la salle : jetons, machines réussies, protocole misé.
  function renderBoard() {
    const state = store.get();
    world.avatar?.(AVATARS[state.avatar] ?? AVATARS[0]);
    world.board?.({
      namib: namib().status,
      protocol: state.protocol ? data.protocols[state.protocol.id].short : null,
      tokens: state.tokens,
      done: data.machines.filter(isDone).length,
      total: data.machines.length,
    });
  }

  // Fenêtre de la clé Groq : la clé reste dans cet onglet et ne part que vers notre serveur.
  let keyDialog = null;
  function openKey() {
    keyDialog ??= buildKeyDialog();
    keyDialog.hidden = false;
    root.classList.add('is-modal');
    keyDialog.querySelector('input').focus();
  }
  function closeKey() {
    if (!keyDialog) return;
    keyDialog.hidden = true;
    root.classList.remove('is-modal');
    keyButton.focus();
  }
  function buildKeyDialog() {
    const dialog = element('section', '', 'iss-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'iss-key-title');
    const card = element('div', '', 'iss-dialog-card');
    const heading = element('h2', '🔑 Ta clé Groq pour le croupier');
    heading.id = 'iss-key-title';
    const intro = element('p', 'Avec une clé Groq, l’IA réécrit chaque carte d’incident à ton niveau. Sans clé, le croupier joue avec son IA locale : le jeu reste complet.');
    const privacy = element('ul', '', 'iss-dialog-list');
    [
      'La clé reste dans ce navigateur : dans cet onglet, ou seulement en mémoire si tu décoches la case.',
      'Elle part uniquement vers le serveur de ce site, qui la transmet à Groq pour chaque carte, sans la garder ni l’écrire dans un journal.',
      'Ne colle jamais une clé sur un site en qui tu n’as pas confiance. Tu peux la supprimer ici à tout moment.',
    ].forEach((text) => privacy.append(element('li', text)));
    const label = element('label', 'Clé Groq (commence par gsk_)', 'iss-dialog-label');
    const input = element('input');
    input.type = 'password';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = 'gsk_…';
    label.append(input);
    const remember = element('label', '', 'iss-dialog-check');
    const box = element('input');
    box.type = 'checkbox';
    box.checked = true;
    remember.append(box, ' Garder la clé jusqu’à la fermeture de l’onglet');
    const feedback = element('p', '', 'camp-feedback');
    feedback.setAttribute('role', 'status');
    const actions = element('div', '', 'iss-dialog-actions');
    const save = button('Enregistrer', () => {
      if (!isGroqKey(input.value)) {
        feedback.textContent = 'Ce n’est pas une clé Groq valide (gsk_ suivi de lettres et de chiffres).';
        return;
      }
      keyStore.set(input.value, box.checked);
      input.value = '';
      feedback.textContent = 'Clé enregistrée : la prochaine carte sera écrite par l’IA Groq.';
      sound.play('coin');
      renderKey();
    });
    const remove = button('Supprimer la clé', () => {
      keyStore.clear();
      input.value = '';
      feedback.textContent = 'Clé supprimée de ce navigateur.';
      renderKey();
    }, 'camp-button camp-danger');
    const leave = button('Fermer', closeKey, 'camp-button camp-button-soft');
    actions.append(save, remove, leave);
    const get = element('p', '', 'iss-dialog-note');
    const link = element('a', 'console.groq.com');
    link.href = 'https://console.groq.com/keys';
    link.target = '_blank';
    link.rel = 'noopener';
    get.append('Pas de clé ? Elle se crée gratuitement sur ', link, '.');
    card.append(heading, intro, privacy, label, remember, actions, feedback, get);
    dialog.append(card);
    dialog.addEventListener('click', (event) => { if (event.target === dialog) closeKey(); });
    root.append(dialog);
    return dialog;
  }

  // Recommencer : efface la progression de l'ISS seulement (pas le Namib, pas le protocole déjà envoyé).
  const restart = button('↺ Recommencer', () => {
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
  }, 'camp-button camp-button-soft iss-restart');
  let restartTimer;
  const backButton = header.querySelector('[data-iss-back]');
  if (backButton) backButton.after(restart);
  else header.prepend(restart);

  function restartLevel() {
    clearTimeout(restartTimer);
    restart.classList.remove('is-confirm');
    restart.textContent = '↺ Recommencer';
    deactivate();
    store.reset();
    store.useSeed(seed);
    games.clear();
    plays = {};
    ending?.remove();
    ending = null;
    world.reset?.();
    onRestart();
    current = null;
    panel.hidden = true;
    root.classList.remove('is-zoomed', 'is-ended');
    world.gesture?.(null);
    world.targets?.(null);
    world.focus?.(null);
    renderHub();
    renderBoard();
    lucky.focus();
  }

  // Jackpot : les cinq machines sont réussies. Pluie de jetons, puis le bilan et la suite vers la Lune.
  let ending = null;
  function jackpot() {
    sound.play('jackpot');
    world.jackpot?.();
    showEnding();
    onFinish(store.get());
  }
  function showEnding() {
    ending?.remove();
    const state = store.get();
    const radio = namib();
    ending = element('section', '', 'iss-ending');
    ending.setAttribute('role', 'dialog');
    ending.setAttribute('aria-modal', 'true');
    ending.setAttribute('aria-labelledby', 'iss-ending-title');
    const card = element('div', '', 'iss-ending-card');
    const heading = element('h2', 'JACKPOT ORBITAL !');
    heading.id = 'iss-ending-title';
    heading.tabIndex = -1;
    const report = element('ol', '', 'iss-report');
    const protocolLine = state.protocol ? data.protocols[state.protocol.id] : null;
    const right = state.answers.filter((answer) => answer.correct).length;
    [
      ['Namib', radio.status === 'received' ? 'Signal radio reçu au camp' : 'Camp du Namib non joué', radio.status === 'received' ? 'Le test radio du Namib a nourri les cotes du croupier.' : 'Sans signal enregistré, la balise automatique gagnait en cote.', radio.status === 'received'],
      ['ISS', `${right} carte${right > 1 ? 's' : ''} d’incident réussie${right > 1 ? 's' : ''} · ${state.tokens} jetons`, `Machines réussies : ${data.machines.map((machine) => `${machine.icon} ${'★'.repeat(state.stars[machine.id] ?? 1)}`).join('  ')}`, true],
      ['Lune', protocolLine ? `Protocole misé : ${protocolLine.label}` : 'Protocole non choisi', protocolLine ? `À vérifier sur la base : ${protocolLine.check.toLowerCase()}.` : '', Boolean(protocolLine)],
    ].forEach(([step, line, detail, ok]) => {
      const item = element('li', '', ok ? 'is-ok' : '');
      item.append(element('small', step), element('strong', `${ok ? '✔' : '⚠'} ${line}`), element('span', detail));
      report.append(item);
    });
    const actions = element('div', '', 'iss-ending-actions');
    actions.append(button('↺ Recommencer le casino', restartLevel), button('Rester dans la salle', () => {
      ending.remove();
      ending = null;
      root.classList.remove('is-ended');
      hide();
    }, 'camp-button camp-button-soft'));
    card.append(element('p', '🎰 7️⃣ 7️⃣ 7️⃣', 'iss-ending-kicker'), heading, element('p', 'Les cinq machines du casino orbital sont réussies. Prochaine destination : la base lunaire.', 'iss-ending-lead'), report, actions);
    const rain = element('div', '', 'iss-ending-rain');
    rain.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 24; i += 1) {
      const coin = element('i', '🪙');
      coin.style.left = `${(i * 37) % 100}%`;
      coin.style.animationDelay = `${(i % 8) * 0.25}s`;
      rain.append(coin);
    }
    ending.append(rain, card);
    root.append(ending);
    root.classList.add('is-ended');
    heading.focus();
  }

  // Easter eggs : code Konami (gravité zéro pour l'interface), graine 777 (salle dorée).
  let konami = 0;
  document.addEventListener('keydown', (event) => {
    if (root.hidden) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    // Un ↑ de trop après ↑↑ garde la séquence ↑↑ au lieu de tout recommencer.
    if (key === KONAMI[konami]) konami += 1;
    else if (key === KONAMI[0]) konami = konami === 2 ? 2 : 1;
    else konami = 0;
    if (konami < KONAMI.length) return;
    konami = 0;
    const on = !root.classList.contains('is-zero-g');
    root.classList.toggle('is-zero-g', on);
    world.zeroG?.(on);
    sound.play('whoosh');
    if (status) status.textContent = on ? '⬆⬆⬇⬇⬅➡⬅➡ B A : gravité zéro pour tout le casino !' : 'Gravité de retour… enfin, façon de parler.';
  });
  const golden = seed === '777';
  if (golden) {
    root.classList.add('is-gold');
    world.gold?.(true);
  }

  renderSound();
  renderKey();
  renderHub();
  renderBoard();

  function place(anchors) {
    [...markers, die].forEach((node) => {
      const point = anchors?.[node.dataset.zone];
      node.classList.toggle('is-placed', Boolean(point));
      node.style.left = point ? `${point.left}%` : '';
      node.style.top = point ? `${point.top}%` : '';
    });
  }

  return {
    refresh: () => (current ? render() : renderHub()),
    // Quand le niveau est masqué, la machine ouverte arrête ses animations.
    pause: deactivate,
    place,
    current: () => current?.id ?? null,
    store,
    seed,
    golden,
    restart: restartLevel,
    showEnding,
    zeroG: () => root.classList.contains('is-zero-g'),
  };
}
