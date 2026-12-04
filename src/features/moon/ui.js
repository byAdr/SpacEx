// Bulles d'action du niveau : accrochées aux objets 3D, mais toujours de vrais boutons
// (clavier, lecteur d'écran). Sans 3D, elles s'alignent simplement dans la barre du bas.
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function action(label, onClick, className = 'camp-button') {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

// Commandes de secours repliées : curseurs et boutons pour jouer au clavier ou sans 3D.
export function keys(world, ...controls) {
  const details = element('details', '', 'camp-keys');
  details.open = !world.has3D?.();
  details.append(element('summary', '⌨ Commandes clavier'), ...controls);
  return details;
}

// Bulle d'action accrochée à un point de la scène.
export function spot(id, icon, label, onClick) {
  const wrap = element('div', '', 'camp-spot');
  wrap.dataset.spot = id;
  const button = element('button', '', 'camp-chip');
  button.type = 'button';
  const face = element('b', icon);
  face.setAttribute('aria-hidden', 'true');
  const text = element('span', label);
  button.append(face, text);
  const options = element('div', '', 'camp-chip-options');
  wrap.append(button, options);
  if (onClick) button.addEventListener('click', onClick);
  // Quand la bulle change de taille, on la recale pour qu'elle reste entière à l'écran.
  const refit = () => wrap.refit?.();
  return {
    id,
    wrap,
    button,
    set(nextIcon, nextLabel) {
      face.textContent = nextIcon;
      text.textContent = nextLabel;
      refit();
    },
    state(name) {
      wrap.dataset.state = name;
      refit();
    },
    progress(value) {
      button.classList.add('has-progress');
      button.style.setProperty('--p', Math.min(1, Math.max(0, value)));
    },
    choices(list) {
      options.replaceChildren(...list.map(([label, onChoose, kind = '']) => action(label, onChoose, `camp-chip-option ${kind}`)));
      refit();
    },
    // Petit effet visuel : « good » rebondit, « bad » tremble, « tick » bat.
    flash(kind) {
      button.classList.remove('is-good', 'is-bad', 'is-tick');
      void button.offsetWidth;
      button.classList.add(`is-${kind}`);
    },
  };
}

// Maintenir appuyé (souris, doigt, ou Espace/Entrée gardé enfoncé).
export function holdable(button, start, stop) {
  let held = false;
  const down = () => {
    if (held) return;
    held = true;
    button.classList.add('is-held');
    start();
  };
  const up = () => {
    if (!held) return;
    held = false;
    button.classList.remove('is-held');
    stop();
  };
  button.classList.add('is-holdable');
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    down();
  });
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('lostpointercapture', up);
  button.addEventListener('blur', up);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) down();
  });
  button.addEventListener('keyup', (event) => {
    if (event.key === ' ' || event.key === 'Enter') up();
  });
}

// Accroche les bulles à leurs objets 3D ; sans 3D, elles restent dans la barre.
// « layer » permet à plusieurs jeux visibles en même temps (le sac) d'avoir chacun leurs bulles.
// « offset » décale la bulle de quelques pixels, pour éventailler des objets très proches.
export function anchor(world, list, layer = 'main') {
  const placed = list.filter(Boolean);
  world.targets?.(placed.map(({ spot: item, at, flat, color }) => ({ id: item.id, at, flat, color })), (positions) => {
    placed.forEach(({ spot: item, offset = [0, 0] }) => {
      const point = positions?.[item.id];
      item.wrap.classList.toggle('is-placed', Boolean(point));
      if (!point) {
        item.wrap.refit = null;
        item.wrap.style.left = '';
        item.wrap.style.top = '';
        return;
      }
      // La bulle reste entière à l'écran, même quand son objet est près du bord.
      item.wrap.refit = () => {
        const halfWidth = item.wrap.offsetWidth / 2 + 8;
        const halfHeight = item.wrap.offsetHeight / 2 + 8;
        const x = (point.left / 100) * window.innerWidth + offset[0];
        const y = (point.top / 100) * window.innerHeight + offset[1];
        item.wrap.style.left = `${Math.min(window.innerWidth - halfWidth, Math.max(halfWidth, x))}px`;
        item.wrap.style.top = `${Math.min(window.innerHeight - halfHeight, Math.max(halfHeight, y))}px`;
      };
      item.wrap.refit();
    });
  }, layer);
}
