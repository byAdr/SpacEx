import { createRandom, healthMeasures, perimeterReadings, survivalReadings, tuningTarget } from './scenario.js';

// Mini-jeux du camp. Chaque fonction renvoie un élément et appelle onWin une fois réussi.
// Avec la 3D, les actions sont des bulles accrochées aux objets du camp : on touche, on maintient, on frotte
// directement dans la scène. Ces bulles restent de vrais boutons (clavier, lecteur d'écran) et, sans 3D,
// elles s'alignent simplement dans la barre du bas.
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

function frame(instruction) {
  const box = element('div', '', 'camp-game');
  const message = element('p', '', 'camp-feedback');
  message.setAttribute('role', 'status');
  box.append(element('p', instruction, 'camp-instruction'));
  return { box, message };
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
  button.addEventListener('camp:pause', up);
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

function spots(list) {
  const zone = element('div', '', 'camp-spots');
  zone.append(...list.map(({ spot: item }) => item.wrap));
  return zone;
}

// Santé : trois capteurs autour de la tente. On maintient le thermomètre et la gourde,
// on tape le rythme du cœur, puis on dit si chaque valeur est normale.
function health(onWin, world, random = createRandom('demo')) {
  const { box, message } = frame('Maintenez 🌡️ et 💧 jusqu’à la fin de la mesure, tapez ❤️ à chaque battement, puis dites si la valeur est normale.');
  const measures = healthMeasures(random);
  let left = measures.length;
  let errors = 0;
  const list = measures.map((measure) => {
    const item = spot(measure.id, measure.icon, measure.how === 'tap' ? 'Pouls : touchez à chaque battement' : `${measure.name} : maintenir`);
    item.wrap.classList.add('is-compact');
    let read = false;
    const answer = (normal) => {
      if (normal !== measure.normal) {
        errors += 1;
        item.flash('bad');
        world.burst?.(measure.id, false);
        message.textContent = `Relisez : ${measure.value}, normal ${measure.range}.`;
        return;
      }
      item.choices([]);
      item.set('✔', `${measure.name} : ${measure.value}`);
      item.state(measure.normal ? 'ok' : 'flagged');
      item.flash('good');
      world.burst?.(measure.id, true);
      left -= 1;
      message.textContent = left ? `Bonne lecture. Encore ${left} mesure${left > 1 ? 's' : ''}.` : 'Bilan noté.';
      if (!left) onWin(errors === 0 ? 3 : errors === 1 ? 2 : 1);
      else box.querySelector('.camp-spot:not([data-state]) .camp-chip')?.focus();
    };
    const reveal = () => {
      read = true;
      item.wrap.classList.remove('is-compact');
      item.set(measure.icon, `${measure.name} : ${measure.value}`);
      item.state('read');
      message.textContent = `${measure.name} : ${measure.value}. Normal : ${measure.range}. Valeurs simulées.`;
      item.choices([['✔ Normal', () => answer(true), 'is-yes'], ['⚠ À surveiller', () => answer(false), 'is-no']]);
      item.wrap.querySelector('.camp-chip-option')?.focus();
    };
    if (measure.how === 'tap') {
      let taps = 0;
      item.button.classList.add('is-beating');
      item.button.addEventListener('click', () => {
        if (read) return;
        taps += 1;
        item.progress(taps / 5);
        item.flash('tick');
        item.set(measure.icon, `Pouls : battement ${taps}/5`);
        message.textContent = 'Comptez avec le cœur…';
        if (taps < 5) return;
        item.button.classList.remove('is-beating');
        reveal();
      });
    } else {
      let filled = 0;
      let timer;
      holdable(item.button, () => {
        if (read) return;
        message.textContent = 'Mesure en cours, ne lâchez pas…';
        timer = setInterval(() => {
          filled = Math.min(1, filled + 0.08);
          item.progress(filled);
          item.set(measure.icon, `${measure.name} : mesure ${Math.round(filled * 100)} %`);
          if (filled < 1) return;
          clearInterval(timer);
          reveal();
        }, 120);
      }, () => {
        clearInterval(timer);
        if (!read && filled > 0) message.textContent = 'Gardez appuyé jusqu’au bout de la mesure.';
      });
    }
    return { spot: item, at: measure.at, color: '#ff8d82' };
  });
  box.activate = () => anchor(world, list);
  box.append(spots(list), message);
  return box;
}

// Panneau : on frotte directement le panneau 3D avec l'éponge.
function solar(onWin, world) {
  if (!world.has3D?.()) return solarCanvas(onWin, world);
  const { box, message } = frame('Frottez le panneau dans la scène : maintenez et balayez le sable avec l’éponge.');
  const meter = element('progress', '', 'camp-meter');
  meter.max = 100;
  meter.setAttribute('aria-label', 'Propreté du panneau');
  let done = false;
  let stripe = 0;
  const progress = (fraction) => {
    if (done) return;
    const clean = Math.min(100, Math.round(fraction * 103));
    meter.value = clean;
    message.textContent = `Production solaire : ${clean} % (simulée)`;
    if (clean < 100) return;
    done = true;
    world.gesture(null);
    onWin();
  };
  const sweep = action('Passer l’éponge sur une bande', () => world.wipeBand(stripe++ % 6, 6));
  box.append(meter, message, keys(world, sweep));
  box.activate = () => { if (!done) world.gesture({ mode: 'scrub', onProgress: progress }); };
  return box;
}

// Repli sans 3D : une couche de sable dessinée qu'on efface pixel par pixel.
function solarCanvas(onWin, world) {
  const { box, message } = frame('Frottez le panneau avec l’éponge : maintenez le clic ou le doigt et balayez le sable.');
  const width = 320;
  const height = 200;
  const surface = element('div', '', 'camp-solar');
  const canvas = element('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('aria-hidden', 'true');
  const hand = element('span', '', 'camp-hand');
  hand.setAttribute('aria-hidden', 'true');
  hand.append(element('b', '✋'), element('i', '🧽'));
  surface.append(canvas, hand);
  const meter = element('progress', '', 'camp-meter');
  meter.max = 100;
  meter.setAttribute('aria-label', 'Propreté du panneau');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let done = false;
  let last = null;
  let stripe = 0;

  // Couche de sable déterministe : même rendu à chaque partie.
  if (context) {
    context.fillStyle = '#d9a45f';
    context.fillRect(0, 0, width, height);
    const colors = ['#e7b164', '#f3d3a2', '#c98b52', '#b5754a'];
    for (let i = 0; i < 1400; i += 1) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * width;
      const y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1 * height;
      context.fillStyle = colors[i % colors.length];
      context.beginPath();
      context.arc(x, y, 1 + (i % 4), 0, Math.PI * 2);
      context.fill();
    }
  }

  function cleanliness() {
    if (!context) return 100;
    const pixels = context.getImageData(0, 0, width, height).data;
    let cleared = 0;
    let total = 0;
    for (let i = 3; i < pixels.length; i += 32) {
      total += 1;
      if (pixels[i] < 40) cleared += 1;
    }
    return Math.min(100, Math.round((cleared / total) * 104));
  }

  function update() {
    const clean = cleanliness();
    meter.value = clean;
    message.textContent = `Production solaire : ${clean} % (simulée)`;
    world.dirt(1 - clean / 100);
    if (clean >= 100 && !done) {
      done = true;
      if (context) context.clearRect(0, 0, width, height);
      world.sponge?.(null);
      hand.hidden = true;
      onWin();
    }
  }

  function place(x, y) {
    hand.style.left = `${x}px`;
    hand.style.top = `${y}px`;
  }

  function dust(x, y) {
    if (reduced || surface.childElementCount > 40) return;
    const grain = element('span', '', 'camp-dust');
    grain.style.left = `${x}px`;
    grain.style.top = `${y}px`;
    grain.style.setProperty('--dx', `${(Math.random() - 0.5) * 60}px`);
    grain.addEventListener('animationend', () => grain.remove());
    surface.append(grain);
  }

  function erase(from, to) {
    if (!context) return;
    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.lineCap = 'round';
    context.lineWidth = 34;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.restore();
  }

  function scrub(event) {
    if (done) return;
    const area = surface.getBoundingClientRect();
    const local = { x: event.clientX - area.left, y: event.clientY - area.top };
    const point = { x: (local.x / area.width) * width, y: (local.y / area.height) * height };
    place(local.x, local.y);
    hand.style.transform = `rotate(${Math.sin(event.timeStamp / 60) * 12}deg)`;
    world.sponge?.(local.x / area.width, local.y / area.height);
    erase(last ?? point, point);
    last = point;
    dust(local.x, local.y);
    update();
  }

  surface.addEventListener('pointerdown', (event) => {
    surface.setPointerCapture(event.pointerId);
    surface.classList.add('is-scrubbing');
    last = null;
    scrub(event);
  });
  surface.addEventListener('pointermove', (event) => {
    if (surface.hasPointerCapture(event.pointerId)) scrub(event);
    else if (!done) {
      const area = surface.getBoundingClientRect();
      place(event.clientX - area.left, event.clientY - area.top);
    }
  });
  const release = () => {
    surface.classList.remove('is-scrubbing');
    last = null;
    world.sponge?.(null);
  };
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);

  // Équivalent clavier : chaque appui passe l'éponge sur une bande horizontale.
  const sweep = action('Passer l’éponge sur une bande', () => {
    const y = ((stripe % 6) + 0.5) * (height / 6);
    stripe += 1;
    erase({ x: 0, y }, { x: width, y });
    update();
  });
  update();
  box.append(surface, meter, message, keys(world, sweep));
  return box;
}

// Robot : on touche une case de sable voisine pour l'y envoyer, jusqu'à la balise.
const ROBOT = { size: 5, rocks: ['1,3', '2,2', '3,2', '1,1'], goal: '3,0', start: { x: 2, y: 4, turn: 0 }, best: 7, battery: 9 };
const DIRECTIONS = [
  { dx: 0, dy: -1, turn: 0, icon: '⬆', name: 'vers le haut', key: 'ArrowUp' },
  { dx: 1, dy: 0, turn: 1, icon: '➡', name: 'vers la droite', key: 'ArrowRight' },
  { dx: 0, dy: 1, turn: 2, icon: '⬇', name: 'vers le bas', key: 'ArrowDown' },
  { dx: -1, dy: 0, turn: 3, icon: '⬅', name: 'vers la gauche', key: 'ArrowLeft' },
];

function robot(onWin, world) {
  const { box, message } = frame(`Touchez une case verte pour mener QrX16 à la balise 🚩. Sa batterie tient ${ROBOT.battery} déplacements : trouvez le bon chemin !`);
  const energy = element('progress', '', 'camp-meter');
  energy.max = ROBOT.battery;
  energy.value = ROBOT.battery;
  energy.setAttribute('aria-label', 'Batterie du robot');
  let pose = { ...ROBOT.start };
  let moves = 0;
  let resets = 0;
  let done = false;
  const zone = element('div', '', 'camp-spots');
  // Petite carte uniquement sans 3D : avec la 3D, les cases sont dans la scène.
  const map = world.has3D?.() ? null : element('div', '', 'camp-map');
  const cells = map ? Array.from({ length: ROBOT.size ** 2 }, () => element('span')) : [];
  if (map) {
    map.setAttribute('role', 'img');
    map.append(...cells);
  }
  const free = (x, y) => x >= 0 && y >= 0 && x < ROBOT.size && y < ROBOT.size && !ROBOT.rocks.includes(`${x},${y}`);

  function paint() {
    cells.forEach((cell, index) => {
      const key = `${index % ROBOT.size},${Math.floor(index / ROBOT.size)}`;
      const here = key === `${pose.x},${pose.y}`;
      cell.textContent = here ? '🤖' : ROBOT.rocks.includes(key) ? '🪨' : key === ROBOT.goal ? '🚩' : '';
      cell.className = here ? 'is-robot' : '';
    });
    map?.setAttribute('aria-label', `Robot colonne ${pose.x + 1}, ligne ${pose.y + 1}. Balise colonne 4, ligne 1.`);
    world.robot(pose);
    const list = done ? [] : DIRECTIONS.filter(({ dx, dy }) => free(pose.x + dx, pose.y + dy)).map((direction) => {
      const x = pose.x + direction.dx;
      const y = pose.y + direction.dy;
      const goal = `${x},${y}` === ROBOT.goal;
      const item = spot(`cell-${direction.turn}`, goal ? '🚩' : direction.icon, `Avancer ${direction.name}`, () => drive(direction));
      item.wrap.classList.add('is-compact');
      return { spot: item, at: `cell:${x},${y}`, flat: true, color: goal ? '#ff5d52' : '#79dfc8' };
    });
    zone.replaceChildren(...list.map(({ spot: item }) => item.wrap));
    anchor(world, list);
    return list;
  }

  function drive(direction) {
    if (done) return;
    const x = pose.x + direction.dx;
    const y = pose.y + direction.dy;
    if (!free(x, y)) {
      message.textContent = 'Rocher ou bord du terrain : le robot refuse d’y aller.';
      return;
    }
    pose = { x, y, turn: direction.turn };
    moves += 1;
    energy.value = ROBOT.battery - moves;
    world.burst?.(`cell-${direction.turn}`, true);
    message.textContent = `Batterie : ${ROBOT.battery - moves}/${ROBOT.battery} déplacements.`;
    if (`${x},${y}` !== ROBOT.goal && moves >= ROBOT.battery) {
      // Batterie vide : le robot rentre au camp et on recommence.
      message.textContent = 'Batterie vide ! QrX16 rentre au camp se recharger. Cherchez un chemin plus court.';
      pose = { ...ROBOT.start };
      moves = 0;
      resets += 1;
      energy.value = ROBOT.battery;
    } else if (`${x},${y}` === ROBOT.goal) {
      done = true;
      message.textContent = moves <= ROBOT.best ? `Balise atteinte en ${moves} déplacements : parcours parfait !` : `Balise atteinte en ${moves} déplacements (meilleur : ${ROBOT.best}).`;
    }
    paint();
    if (done) onWin(resets ? 1 : moves <= ROBOT.best ? 3 : 2);
    else zone.querySelector(`[data-spot="cell-${direction.turn}"] .camp-chip`)?.focus();
  }

  box.addEventListener('keydown', (event) => {
    const direction = DIRECTIONS.find(({ key }) => key === event.key);
    if (!direction) return;
    event.preventDefault();
    drive(direction);
  });
  box.activate = paint;
  if (map) box.append(map);
  box.append(energy, zone, message);
  paint();
  return box;
}

// Ronde d'inspection : la caméra va d'un objet à l'autre. Sur chaque objet, on touche la loupe,
// l'objet rebondit et son relevé apparaît dans la bulle, puis on répond OK ou Problème.
function inspection(instruction, draw) {
  return (onWin, world, random = createRandom('demo')) => {
    const readings = draw(random);
    const { box, message } = frame(instruction);
    const steps = element('p', '', 'camp-steps-dots');
    steps.setAttribute('aria-hidden', 'true');
    const zone = element('div', '', 'camp-spots');
    let index = 0;
    let errors = 0;
    let done = false;
    const results = [];

    function paintSteps() {
      steps.replaceChildren(...readings.map((_, position) => element('i', '', results[position] ? `is-${results[position]}` : position === index ? 'is-current' : '')));
    }

    function show() {
      const [at, icon, name, reading, faulty] = readings[index];
      const item = spot(`check-${index}`, '🔍', `Inspecter : ${name}`);
      item.wrap.classList.add('is-card');
      let read = false;
      item.button.addEventListener('click', () => {
        if (read) return;
        read = true;
        world.bump?.(at);
        item.set(icon, `${name} : ${reading}`);
        item.state('read');
        item.choices([['✔ OK', () => judge(false), 'is-yes'], ['⚠ Problème', () => judge(true), 'is-no']]);
        item.wrap.querySelector('.camp-chip-option')?.focus();
      });
      const judge = (problem) => {
        if (problem !== faulty) {
          errors += 1;
          item.flash('bad');
          world.burst?.(item.id, false);
          message.textContent = faulty ? 'Regardez le seuil : cette valeur n’est pas bonne.' : 'Tout est dans les normes ici, rien à signaler.';
          return;
        }
        results[index] = faulty ? 'flagged' : 'ok';
        item.choices([]);
        item.set(faulty ? '⚠' : '✔', `${name} : ${faulty ? 'signalé' : 'OK'}`);
        item.state(faulty ? 'flagged' : 'ok');
        item.flash('good');
        world.burst?.(item.id, true);
        message.textContent = faulty ? 'Anomalie notée dans le rapport.' : 'Rien à signaler.';
        index += 1;
        paintSteps();
        if (index === readings.length) {
          done = true;
          world.look?.(null);
          onWin(errors === 0 ? 3 : errors <= 2 ? 2 : 1);
          return;
        }
        // Petite pause pour voir le résultat, puis la caméra file vers le point suivant.
        setTimeout(() => { if (!done && box.isConnected && !box.closest('.camp[hidden]')) show(); }, 700);
      };
      zone.replaceChildren(item.wrap);
      message.textContent = `Point ${index + 1} sur ${readings.length} : ${name}.`;
      world.look?.(at);
      anchor(world, [{ spot: item, at, color: '#f2c46a' }]);
      item.button.focus();
    }

    box.activate = () => { if (!done) show(); };
    paintSteps();
    box.append(steps, zone, message);
    return box;
  };
}

export const games = {
  health,
  solar,
  robot,
  survival: inspection('Ronde de survie : touchez la loupe sur chaque objet, lisez le relevé, puis dites s’il est OK.', survivalReadings),
  perimeter: inspection('Tour du camp : touchez la loupe sur chaque point et signalez les anomalies.', perimeterReadings),
};

// Antenne : on fait tourner la parabole en glissant dans la scène, puis on touche la parabole pour verrouiller.
export function tuning(onWin, world, random = createRandom('demo')) {
  const { box, message } = frame(world.has3D?.()
    ? 'Glissez dans la scène pour tourner la parabole. À 100 %, touchez-la pour verrouiller. Signal simulé.'
    : 'Tournez l’antenne jusqu’à 100 %, puis verrouillez. Signal simulé.');
  const target = tuningTarget(random);
  const slider = element('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = 100;
  slider.step = 1;
  slider.value = 0;
  slider.setAttribute('aria-label', 'Orientation de l’antenne');
  const strength = () => Math.max(0, 100 - Math.max(0, Math.abs(slider.value - target) - 1) * 3);
  const dish = spot('dish', '📶', 'Signal 0 %', () => {
    if (strength() === 100) {
      world.gesture?.(null);
      dish.flash('good');
      world.burst?.('dish', true);
      onWin();
      return;
    }
    dish.flash('bad');
    message.textContent = 'Signal trop faible : continuez à tourner la parabole.';
  });
  const update = () => {
    const value = strength();
    dish.set(value === 100 ? '🔒' : '📶', value === 100 ? 'Signal 100 % : verrouiller' : `Signal ${value} %`);
    dish.progress(value / 100);
    dish.state(value === 100 ? 'ok' : value > 60 ? 'read' : 'idle');
    message.textContent = value === 100 ? 'Signal maximal ! Touchez la parabole pour verrouiller.' : value > 60 ? 'Ça chauffe, continuez doucement…' : '';
    world.aim(slider.value / 100, value / 100);
  };
  slider.addEventListener('input', update);
  const list = [{ spot: dish, at: 'dish', color: '#79dfc8' }];
  box.activate = () => {
    anchor(world, list);
    world.gesture?.({
      mode: 'aim',
      value: slider.value / 100,
      onAim(value) {
        slider.value = Math.round(value * 100);
        update();
      },
    });
  };
  update();
  box.append(spots(list), message, keys(world, slider));
  return box;
}

// Eau : on ajoute ou retire des gourdes de 2 L. Chaque gourde vole du tonneau jusqu'à côté du sac.
export function quantity(item, current, days, onWin, world) {
  const water = item.id === 'water';
  const step = water ? 2 : 1;
  const unitName = water ? 'gourde' : 'repas';
  const { box, message } = frame(water
    ? `Il faut ${item.perDay} L par jour pendant ${days} jours, soit ${item.perDay * days} L. Une gourde = 2 L : remplissez jusqu’à l’objectif, puis validez.`
    : `Il faut ${item.perDay} ${item.unit} par jour pendant ${days} jours. Ajoutez ce qui manque, puis validez.`);
  let value = current;
  const icon = water ? '💧' : '🥫';
  const tank = spot(`fill-${item.id}`, icon, '', () => add(step));
  tank.wrap.classList.add('is-card');
  const needed = item.perDay * days;
  // Jauge visible : on voit l'objectif, ce qui manque, et le surplus est signalé en rouge.
  const gauge = element('div', '', 'camp-gauge');
  const fill = element('i');
  const goal = element('span', `Objectif : ${needed} ${item.unit} (${item.perDay} × ${days} jours)`);
  gauge.append(fill, goal);
  gauge.setAttribute('aria-hidden', 'true');
  const show = () => {
    const count = Math.round(value / step);
    const gap = needed - value;
    tank.set(icon, `${value} / ${needed} ${item.unit}${water ? ` · ${count} gourde${count > 1 ? 's' : ''}` : ''}${gap > 0 ? ` · il manque ${gap} ${item.unit}` : gap < 0 ? ' · trop lourd !' : ' · parfait'}`);
    tank.state(gap === 0 ? 'ok' : gap < 0 ? 'flagged' : 'read');
    fill.style.width = `${Math.min(100, (value / needed) * 100)}%`;
    gauge.classList.toggle('is-over', gap < 0);
    if (water) world.stock?.(value);
    world.bump?.(`item:${item.id}`);
  };
  const add = (delta) => {
    // Au-delà de l'objectif + 2 gourdes, le sac est plein.
    if (delta > 0 && value + delta > needed + 2 * step) {
      tank.flash('bad');
      message.textContent = 'Le sac est plein : retirez des gourdes.';
      return;
    }
    value = Math.max(0, value + delta);
    tank.flash('tick');
    message.textContent = delta > 0 ? `+ 1 ${unitName}.` : `− 1 ${unitName}.`;
    show();
  };
  tank.choices([
    [`➕ ${step} ${item.unit}`, () => add(step), 'is-add'],
    [`➖ ${step} ${item.unit}`, () => add(-step)],
    ['✔ Valider', () => {
      if (value === needed) {
        world.burst?.(tank.id, true);
        onWin(3);
        return;
      }
      tank.flash('bad');
      world.burst?.(tank.id, false);
      message.textContent = value < needed
        ? `Pas assez : ${value} ${item.unit} ne tiendront pas ${days} jours. Calculez ${item.perDay} × ${days}.`
        : `Trop lourd : ${value} ${item.unit}, n’emportez que le nécessaire.`;
    }, 'is-yes'],
  ]);
  show();
  message.textContent = '';
  const list = [{ spot: tank, at: `item:${item.id}`, color: '#5b9be6', offset: [0, -90] }];
  box.activate = () => anchor(world, list, tank.id);
  box.append(gauge, spots(list), message);
  return box;
}

// Batterie : maintenir l'appareil branché jusqu'à 100 %.
export function charger(item, current, onWin, world, at = `item:${item.id}`) {
  const { box, message } = frame(`${item.label} à ${current} % : maintenez-la branchée jusqu’à 100 %.`);
  let value = current;
  let timer;
  const plug = spot(`charge-${item.id}`, '🔋', '');
  const show = () => {
    plug.set(value >= 100 ? '✔' : '🔋', `${item.label} ${value} %${value < 100 ? ' : maintenir' : ''}`);
    plug.progress(value / 100);
  };
  holdable(plug.button, () => {
    if (value >= 100) return;
    message.textContent = 'Charge en cours…';
    timer = setInterval(() => {
      value = Math.min(100, value + 3);
      world.bump?.(`item:${item.id}`);
      show();
      if (value < 100) return;
      clearInterval(timer);
      world.burst?.(plug.id, true);
      onWin();
    }, 90);
  }, () => {
    clearInterval(timer);
    if (value < 100) message.textContent = `Charge : ${value} %. Gardez appuyé.`;
  });
  show();
  const list = [{ spot: plug, at, color: '#79dfc8', offset: at.startsWith('item:') ? [0, -60] : [0, 0] }];
  box.activate = () => anchor(world, list, plug.id);
  box.append(spots(list), message);
  return box;
}
