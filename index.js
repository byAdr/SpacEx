// Loader Litha Espresso : une machine à café remplit une tasse pendant un chargement.
// Composant autonome, sans dépendance ni framework. Le style vit dans loader.css.

const DEFAULT_MESSAGES = [
  'Mouture des grains en cours…',
  'Préchauffage de la tasse…',
  'On tasse le café, pas vos données.',
  'Torréfaction des octets…',
  'Le serveur fait une pause-café, il revient vite.',
  'Un sucre ou deux ?',
  'Extraction à 9 bars de pression…',
];

// level : hauteur atteinte dans la tasse quand la boisson est prête.
const DRINKS = {
  espresso: { name: 'Espresso', level: 55 },
  long: { name: 'Café long', level: 100 },
  cappuccino: { name: 'Cappuccino', level: 100 },
};

export const drinks = Object.keys(DRINKS);

const ARTWORK = ['.litha-machine-image', '.litha-cup-image', '.litha-coffee-image'];
const INTRODUCTION_MS = 580;

export const clampProgress = (value) => (Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null);

// Fait avancer le remplissage vers la cible sans dépasser `rate` % par milliseconde. Il ne redescend jamais.
export function nextFill(current, target, elapsedMs, rate) {
  if (target <= current) return current;
  return Math.min(target, current + Math.max(0, elapsedMs) * rate);
}

// Sans progression connue, la tasse monte vite puis ralentit, sans jamais déborder avant la fin.
export function indeterminateFill(elapsedMs, ceiling = 92, halfLifeMs = 2500) {
  return ceiling * (1 - 0.5 ** (Math.max(0, elapsedMs) / halfLifeMs));
}

function element(tag, className, attributes = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function buildView(settings, drink) {
  const root = element('div', 'litha-loader', {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': settings.label,
    tabindex: '-1',
  });
  root.dataset.drink = settings.drink;
  for (const [name, value] of Object.entries(settings.colors ?? {})) {
    if (value) root.style.setProperty(`--litha-${name}`, value);
  }

  const machine = element('div', 'litha-machine', {
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-label': `Machine Litha préparant un ${drink.name.toLowerCase()}`,
  });
  machine.append(
    element('div', 'litha-machine-image'),
    element('div', 'litha-stream litha-stream-left'),
    element('div', 'litha-stream litha-stream-right'),
  );
  const cup = element('div', 'litha-cup');
  const coffee = element('div', 'litha-coffee-window', { 'aria-hidden': 'true' });
  coffee.append(element('div', 'litha-coffee-image'));
  cup.append(coffee, element('div', 'litha-cup-image'));
  machine.append(cup);

  const caption = element('div', 'litha-caption');
  const message = element('p', 'litha-message', { 'aria-live': 'polite' });
  const percent = element('span', 'litha-percent', { 'aria-hidden': 'true' });
  const close = element('button', 'litha-close', { type: 'button' });
  close.textContent = settings.closeLabel;
  close.hidden = true;
  percent.hidden = true;
  caption.append(message, percent, close);

  root.append(machine, caption);
  return { root, machine, message, percent, close, streams: machine.querySelectorAll('.litha-stream') };
}

function preloadArtwork(root) {
  const backgrounds = ARTWORK.map((selector) => root.querySelector(selector))
    .filter(Boolean)
    .map((node) => getComputedStyle(node).backgroundImage);
  const machine = root.querySelector('.litha-machine-image');
  if (machine) backgrounds.push(getComputedStyle(machine, '::after').backgroundImage);
  return Promise.all(backgrounds.map((background) => {
    const url = background.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!url) return undefined;
    const image = new Image();
    image.src = url;
    return image.decode().catch(() => {});
  }));
}

const asList = (value) => (value ? [].concat(value).filter(Boolean) : []);

/**
 * Crée un loader. Rien n'apparaît avant show().
 * Voir README.md pour la liste des options.
 */
export function createLithaLoader(options = {}) {
  const settings = {
    container: undefined,
    drink: 'long',
    label: 'Chargement en cours',
    messages: DEFAULT_MESSAGES,
    messageInterval: 2600,
    doneMessage: 'Votre café est prêt !',
    closeLabel: 'Déguster',
    autoClose: true,
    donePause: 700,
    minDuration: 2000,
    colors: {},
    inert: undefined,
    // Une option laissée à undefined garde sa valeur par défaut.
    ...Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)),
  };
  if (!DRINKS[settings.drink]) settings.drink = 'long';
  const drink = DRINKS[settings.drink];
  const messages = settings.messages === false ? [] : asList(settings.messages);

  let view;
  let open = false;
  let progress = null;
  let fill = 0;
  let stopping = false;
  let brewed = false;
  let readyAt;
  let lastFrame;
  let frame;
  let messageTimer;
  let messageIndex = 0;
  let focusBack;
  let inerted = [];
  let closing;
  const waiting = [];
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  function setMessage(text) {
    view.message.textContent = text ?? '';
  }

  function rotateMessages() {
    window.clearInterval(messageTimer);
    if (messages.length === 0) return;
    setMessage(messages[0]);
    if (messages.length < 2) return;
    messageTimer = window.setInterval(() => {
      messageIndex = (messageIndex + 1) % messages.length;
      setMessage(messages[messageIndex]);
    }, settings.messageInterval);
  }

  function render() {
    const shown = reducedMotion() && !brewed ? Math.floor(fill / 10) * 10 : fill;
    view.machine.style.setProperty('--litha-fill', `${(shown * drink.level) / 100}%`);
    if (progress === null && !brewed) {
      view.machine.removeAttribute('aria-valuenow');
      view.machine.setAttribute('aria-valuetext', 'Préparation en cours');
      view.percent.hidden = true;
    } else {
      const value = brewed ? 100 : Math.round(progress);
      view.machine.setAttribute('aria-valuenow', String(value));
      view.machine.setAttribute('aria-valuetext', brewed ? 'Café prêt' : `${value} %`);
      view.percent.hidden = brewed;
      view.percent.textContent = `${value} %`;
    }
  }

  function schedule() {
    if (!open || readyAt === undefined || frame !== undefined || brewed) return;
    // Onglet masqué : requestAnimationFrame est suspendu, un minuteur fait finir le café quand même.
    frame = document.hidden
      ? { timer: window.setTimeout(() => tick(performance.now()), 100) }
      : { raf: requestAnimationFrame(tick) };
  }

  function cancelFrame() {
    if (frame?.raf !== undefined) cancelAnimationFrame(frame.raf);
    if (frame?.timer !== undefined) window.clearTimeout(frame.timer);
    frame = undefined;
  }

  function tick(now) {
    frame = undefined;
    const elapsed = now - readyAt;
    const delta = lastFrame === undefined ? 0 : now - lastFrame;
    lastFrame = now;
    if (elapsed >= INTRODUCTION_MS || reducedMotion()) view.root.dataset.pouring = '';
    const pouring = Math.max(0, elapsed - INTRODUCTION_MS);
    const target = stopping ? 100 : progress ?? indeterminateFill(pouring);
    const rate = 100 / Math.max(1, settings.minDuration - INTRODUCTION_MS);
    fill = reducedMotion() ? target : nextFill(fill, target, elapsed < INTRODUCTION_MS ? 0 : delta, rate);
    if (stopping && fill >= 100) {
      finishBrewing();
      return;
    }
    render();
    schedule();
  }

  function finishBrewing() {
    brewed = true;
    fill = 100;
    window.clearInterval(messageTimer);
    view.streams.forEach((stream) => { stream.hidden = true; });
    view.root.dataset.done = '';
    setMessage(settings.doneMessage);
    render();
    if (settings.autoClose) {
      window.setTimeout(() => api.hide(), reducedMotion() ? 0 : settings.donePause);
    } else {
      view.close.hidden = false;
      view.close.focus({ preventScroll: true });
    }
  }

  function onKeydown(event) {
    if (event.key === 'Tab') {
      // Fenêtre modale : le focus reste dans le loader.
      event.preventDefault();
      (view.close.hidden ? view.root : view.close).focus({ preventScroll: true });
    } else if (event.key === 'Escape' && brewed) {
      api.hide();
    }
  }

  function settle() {
    while (waiting.length) waiting.shift()();
  }

  const api = {
    get isOpen() { return open; },
    get progress() { return progress; },

    show() {
      if (open) return api;
      open = true;
      progress = null;
      fill = 0;
      stopping = false;
      brewed = false;
      readyAt = undefined;
      lastFrame = undefined;
      messageIndex = 0;
      closing = undefined;
      view = buildView(settings, drink);
      view.root.addEventListener('keydown', onKeydown);
      view.close.addEventListener('click', () => api.hide());
      focusBack = document.activeElement;
      inerted = asList(settings.inert).filter((target) => !target.inert);
      inerted.forEach((target) => { target.inert = true; });
      (settings.container ?? document.body).append(view.root);
      view.root.focus({ preventScroll: true });
      rotateMessages();
      render();
      const current = view;
      preloadArtwork(current.root).then(() => {
        if (view !== current || !open) return;
        current.root.dataset.ready = '';
        readyAt = performance.now();
        schedule();
      });
      return api;
    },

    // Progression réelle de 0 à 100. Sans appel, le loader reste en mode indéterminé.
    setProgress(value) {
      const next = clampProgress(value);
      if (next === null) return api;
      progress = Math.max(progress ?? 0, next);
      if (open) {
        render();
        schedule();
      }
      return api;
    },

    // Termine le café (remplissage à 100 %). La promesse se résout quand le loader est fermé.
    done() {
      if (!open) return Promise.resolve();
      const closed = new Promise((resolve) => waiting.push(resolve));
      stopping = true;
      if (readyAt === undefined) {
        readyAt = performance.now() - INTRODUCTION_MS;
        view.root.dataset.ready = '';
      }
      schedule();
      return closed;
    },

    // Ferme le loader, avec un fondu de vapeur sauf si { immediate: true } ou animations réduites.
    hide({ immediate = false } = {}) {
      if (!open) return Promise.resolve();
      if (closing && !immediate) return closing;
      const current = view;
      const fade = immediate || reducedMotion() ? Promise.resolve() : new Promise((resolve) => {
        current.root.dataset.exiting = '';
        const timeout = window.setTimeout(resolve, 1200);
        current.root.addEventListener('animationend', (event) => {
          if (event.target === current.root) {
            window.clearTimeout(timeout);
            resolve();
          }
        });
      });
      closing = fade.then(() => {
        if (view !== current || !open) return;
        open = false;
        cancelFrame();
        window.clearInterval(messageTimer);
        current.root.remove();
        inerted.forEach((target) => { target.inert = false; });
        inerted = [];
        if (focusBack?.isConnected) focusBack.focus({ preventScroll: true });
        settle();
      });
      return closing;
    },
  };

  return api;
}

// Affiche le loader le temps d'une tâche asynchrone. La tâche reçoit setProgress(0..100).
export async function withLithaLoader(task, options = {}) {
  const loader = createLithaLoader(options).show();
  try {
    return await task((value) => loader.setProgress(value));
  } finally {
    await loader.done();
  }
}
