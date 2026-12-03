// Mini-jeux du camp. Chaque fonction renvoie un élément et appelle onWin une fois réussi.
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
  box.append(element('p', instruction));
  return { box, message };
}

// Santé : mesurer, puis interpréter la valeur.
function health(onWin) {
  const { box, message } = frame('Lancez chaque mesure, attendez, puis dites si la valeur est normale. Plages d’exercice simulées.');
  const measures = [
    { name: 'Température', value: '37,1 °C', range: 'de 36,5 à 37,8 °C', normal: true },
    { name: 'Pouls au repos', value: '112 bpm', range: 'de 55 à 90 bpm', normal: false },
    { name: 'Hydratation (indice)', value: '78', range: 'de 70 à 100', normal: true },
  ];
  let index = 0;
  const zone = element('div', '', 'camp-choices');

  function next() {
    const measure = measures[index];
    const start = action(`Mesurer : ${measure.name} (${index + 1}/${measures.length})`, () => {
      let left = 4;
      start.disabled = true;
      message.textContent = 'Mesure en cours, restez immobile…';
      const timer = setInterval(() => {
        left -= 1;
        start.textContent = `Mesure… ${left} s`;
        if (left > 0) return;
        clearInterval(timer);
        message.textContent = `${measure.name} : ${measure.value}. Plage : ${measure.range}.`;
        const answer = (normal) => action(normal ? 'Normal' : 'À surveiller', () => {
          if (normal !== measure.normal) {
            message.textContent = `Relisez : ${measure.value}, plage ${measure.range}.`;
            return;
          }
          message.textContent = 'Bonne lecture, valeur notée.';
          index += 1;
          if (index === measures.length) onWin();
          else next();
        });
        zone.replaceChildren(answer(true), answer(false));
      }, 1000);
    });
    zone.replaceChildren(start);
  }

  next();
  box.append(zone, message);
  return box;
}

// Panneau : frotter le sable à la souris ou au doigt. Le panneau 3D se nettoie en même temps.
function solar(onWin, world) {
  const { box, message } = frame('Frottez le panneau avec la souris ou le doigt pour retirer le sable.');
  const columns = 8;
  const rows = 5;
  const sand = new Array(columns * rows).fill(2);
  const surface = element('div', '', 'camp-solar');
  const cells = sand.map(() => element('i'));
  surface.append(...cells);
  surface.setAttribute('aria-hidden', 'true');
  const meter = element('progress');
  meter.max = 100;
  let done = false;
  let last = -1;

  function update() {
    const clean = Math.round((1 - sand.reduce((sum, value) => sum + value, 0) / (sand.length * 2)) * 100);
    meter.value = clean;
    message.textContent = `Production solaire : ${clean} % (simulée)`;
    cells.forEach((cell, index) => { cell.style.opacity = sand[index] / 2; });
    world.dirt(1 - clean / 100);
    if (clean === 100 && !done) {
      done = true;
      onWin();
    }
  }
  function brush(index) {
    if (done || !sand[index]) return;
    sand[index] -= 1;
    update();
  }
  function rub(event) {
    const area = surface.getBoundingClientRect();
    const x = Math.floor(((event.clientX - area.left) / area.width) * columns);
    const y = Math.floor(((event.clientY - area.top) / area.height) * rows);
    const index = x < 0 || y < 0 || x >= columns || y >= rows ? -1 : y * columns + x;
    if (index !== last && index >= 0) brush(index);
    last = index;
  }
  surface.addEventListener('pointerdown', (event) => {
    surface.setPointerCapture(event.pointerId);
    last = -1;
    rub(event);
  });
  surface.addEventListener('pointermove', (event) => {
    if (surface.hasPointerCapture(event.pointerId)) rub(event);
  });
  const sweep = action('Brosser une bande (clavier)', () => {
    const row = Math.floor(sand.findIndex((value) => value) / columns);
    for (let x = 0; x < columns; x += 1) brush(row * columns + x);
  });
  update();
  box.append(surface, meter, sweep, message);
  return box;
}

// Robot : le piloter jusqu’à la balise en évitant les rochers. Le robot 3D suit.
function robot(onWin, world) {
  const { box, message } = frame('Pilotez QrX16 jusqu’à la balise 🚩 en évitant les rochers. Les flèches du clavier fonctionnent aussi.');
  const size = 5;
  const rocks = ['1,3', '2,2', '3,2', '1,1'];
  const goal = '3,0';
  const headings = [[0, -1, '▲'], [1, 0, '▶'], [0, 1, '▼'], [-1, 0, '◀']];
  let pose = { x: 2, y: 4, turn: 0 };
  let done = false;
  const map = element('div', '', 'camp-map');
  map.setAttribute('role', 'img');
  const cells = Array.from({ length: size * size }, () => element('span'));
  map.append(...cells);

  function paint() {
    cells.forEach((cell, index) => {
      const x = index % size;
      const y = Math.floor(index / size);
      const here = x === pose.x && y === pose.y;
      const key = `${x},${y}`;
      cell.textContent = here ? headings[((pose.turn % 4) + 4) % 4][2] : rocks.includes(key) ? '🪨' : key === goal ? '🚩' : '';
      cell.className = here ? 'is-robot' : '';
    });
    map.setAttribute('aria-label', `Robot colonne ${pose.x + 1}, ligne ${pose.y + 1}. Balise colonne 4, ligne 1.`);
    world.robot(pose);
  }
  function drive(step, turn) {
    if (done) return;
    if (turn) {
      pose = { ...pose, turn: pose.turn + turn };
      message.textContent = turn > 0 ? 'Rotation à droite.' : 'Rotation à gauche.';
    } else {
      const [dx, dy] = headings[((pose.turn % 4) + 4) % 4];
      const x = pose.x + dx * step;
      const y = pose.y + dy * step;
      if (x < 0 || y < 0 || x >= size || y >= size || rocks.includes(`${x},${y}`)) {
        message.textContent = 'Obstacle ! Le robot s’arrête.';
        return;
      }
      pose = { ...pose, x, y };
      message.textContent = step > 0 ? 'Le robot avance.' : 'Le robot recule.';
    }
    paint();
    if (`${pose.x},${pose.y}` === goal) {
      done = true;
      onWin();
    }
  }
  const controls = [
    ['↑ Avancer', 'ArrowUp', 1, 0], ['↶ Gauche', 'ArrowLeft', 0, -1],
    ['↷ Droite', 'ArrowRight', 0, 1], ['↓ Reculer', 'ArrowDown', -1, 0],
  ];
  const pad = element('div', '', 'camp-pad');
  pad.append(...controls.map(([label, , step, turn]) => action(label, () => drive(step, turn))));
  box.addEventListener('keydown', (event) => {
    const control = controls.find(([, key]) => key === event.key);
    if (!control) return;
    event.preventDefault();
    drive(control[2], control[3]);
  });
  paint();
  box.append(map, pad, message);
  return box;
}

// Inspection : lire les relevés et trouver ceux qui sont anormaux.
function inspection(instruction, readings) {
  return (onWin) => {
    const { box, message } = frame(instruction);
    const list = element('div', '', 'camp-readings');
    const inputs = readings.map(([text]) => {
      const label = element('label');
      const input = element('input');
      input.type = 'checkbox';
      label.append(input, element('span', text));
      list.append(label);
      return input;
    });
    const send = action('Envoyer le rapport', () => {
      const errors = readings.filter(([, faulty], index) => inputs[index].checked !== faulty).length;
      if (errors) message.textContent = `${errors} erreur(s) dans le rapport. Relisez les seuils.`;
      else onWin();
    });
    box.append(list, send, message);
    return box;
  };
}

export const games = {
  health,
  solar,
  robot,
  survival: inspection('Cochez uniquement les relevés anormaux.', [
    ['Réserve d’eau : 9 L (minimum 12 L)', true],
    ['Batterie de l’abri : 84 % (minimum 40 %)', false],
    ['Filtre à eau : 130 h (à changer après 100 h)', true],
    ['Couverture de survie : intacte', false],
    ['Balise de détresse : 15 % (minimum 50 %)', true],
  ]),
  perimeter: inspection('Faites le tour du camp et signalez les anomalies.', [
    ['Piquets de la tente : bien fixés', false],
    ['Traces de serpent près des caisses', true],
    ['Caisses de vivres : fermées', false],
    ['Câble du panneau : arraché', true],
    ['Feu de camp : éteint et couvert', false],
  ]),
};

// Antenne : l’orienter jusqu’au signal maximal. La parabole 3D pivote avec le curseur.
export function tuning(onWin, world) {
  const { box, message } = frame('Faites pivoter l’antenne jusqu’à un signal de 100 %, puis verrouillez. Signal simulé.');
  const target = 20 + 5 * Math.floor(Math.random() * 13);
  const slider = element('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = 100;
  slider.step = 1;
  slider.value = 0;
  slider.setAttribute('aria-label', 'Orientation de l’antenne');
  const bars = element('div', '', 'camp-bars');
  bars.setAttribute('aria-hidden', 'true');
  bars.append(...Array.from({ length: 10 }, () => element('i')));
  const read = element('p', '', 'camp-screen');
  const strength = () => Math.max(0, 100 - Math.abs(slider.value - target) * 3);
  const update = () => {
    const value = strength();
    [...bars.children].forEach((bar, index) => bar.classList.toggle('is-on', value > index * 10));
    read.textContent = `Signal ${value} %`;
    world.aim(slider.value / 100, value / 100);
  };
  slider.addEventListener('input', update);
  const lock = action('Verrouiller la liaison', () => {
    if (strength() === 100) onWin();
    else message.textContent = 'Signal trop faible, ajustez l’orientation.';
  });
  update();
  box.append(bars, read, slider, lock, message);
  return box;
}

// Quantité : calculer soi-même le besoin du raid.
export function quantity(item, current, days, onWin) {
  const { box, message } = frame(`Il faut ${item.perDay} ${item.unit} par jour pendant ${days} jours. Chargez la bonne quantité.`);
  let value = current;
  const screen = element('p', '', 'camp-screen');
  const show = () => { screen.textContent = `${value} ${item.unit}`; };
  const change = (delta) => action(delta > 0 ? `+${delta}` : `${delta}`, () => {
    value = Math.max(0, value + delta);
    show();
  });
  const pad = element('div', '', 'camp-choices');
  pad.append(change(-1), change(1), change(5));
  const confirm = action('Fermer le sac', () => {
    const needed = item.perDay * days;
    if (value === needed) onWin();
    else message.textContent = value < needed ? 'Pas assez pour tout le raid.' : 'Trop lourd : n’emportez que le nécessaire.';
  });
  show();
  box.append(screen, pad, confirm, message);
  return box;
}

// Batterie : la charge prend du temps.
export function charger(current, onWin) {
  const { box, message } = frame(`Batterie à ${current} %. Branchez et patientez.`);
  const meter = element('progress');
  meter.max = 100;
  meter.value = current;
  const plug = action('Brancher', () => {
    plug.disabled = true;
    const timer = setInterval(() => {
      meter.value = Math.min(100, meter.value + 5);
      message.textContent = meter.value % 25 ? message.textContent : `Charge : ${meter.value} %`;
      if (meter.value < 100) return;
      clearInterval(timer);
      onWin();
    }, 600);
  });
  box.append(meter, plug, message);
  return box;
}
