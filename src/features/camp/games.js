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

// Panneau : chaque plaque de sable demande un à trois coups de brosse.
function solar(onWin) {
  const { box, message } = frame('Brossez toutes les plaques jusqu’à retirer le sable.');
  const grid = element('div', '', 'camp-grid');
  const layers = [2, 1, 3, 2, 3, 2, 1, 3, 2, 1, 3, 2];
  const total = layers.reduce((sum, value) => sum + value, 0);
  let left = total;
  layers.forEach((start, index) => {
    let layer = start;
    const tile = action('', () => {
      if (!layer) return;
      layer -= 1;
      left -= 1;
      paint();
      message.textContent = `Panneau propre à ${Math.round((1 - left / total) * 100)} %`;
      if (!left) onWin();
    }, 'camp-tile');
    function paint() {
      tile.dataset.layer = layer;
      tile.textContent = layer ? '░'.repeat(layer) : '✔';
      tile.setAttribute('aria-label', `Plaque ${index + 1} : ${layer ? `${layer} couche(s) de sable` : 'propre'}`);
    }
    paint();
    grid.append(tile);
  });
  box.append(grid, message);
  return box;
}

// Robot : mémoriser puis refaire la séquence de retour au camp.
function robot(onWin) {
  const { box, message } = frame('Test du retour automatique : mémorisez la séquence, puis refaites-la. 3 manches.');
  const moves = ['↑', '←', '→', '↓'];
  const names = ['Avancer', 'Gauche', 'Droite', 'Reculer'];
  const screen = element('p', '?', 'camp-screen');
  const pad = element('div', '', 'camp-choices');
  let round = 1;
  let sequence = [];
  let position = 0;

  const show = action('Voir la séquence', () => {
    sequence = Array.from({ length: round + 2 }, () => Math.floor(Math.random() * moves.length));
    position = 0;
    show.disabled = true;
    keys.forEach((key) => { key.disabled = true; });
    message.textContent = `Manche ${round}/3 : regardez.`;
    let step = 0;
    const timer = setInterval(() => {
      if (step === sequence.length * 2) {
        clearInterval(timer);
        screen.textContent = '?';
        keys.forEach((key) => { key.disabled = false; });
        message.textContent = 'À vous.';
        return;
      }
      screen.textContent = step % 2 ? '·' : `${moves[sequence[step / 2]]} ${names[sequence[step / 2]]}`;
      step += 1;
    }, 450);
  });
  const keys = moves.map((move, index) => {
    const key = action(`${move} ${names[index]}`, () => {
      if (index !== sequence[position]) {
        message.textContent = 'Erreur. Revoyez une nouvelle séquence.';
      } else {
        position += 1;
        message.textContent = `${position} / ${sequence.length}`;
        if (position < sequence.length) return;
        round += 1;
        if (round > 3) {
          onWin();
          return;
        }
        message.textContent = 'Manche réussie.';
      }
      keys.forEach((other) => { other.disabled = true; });
      show.disabled = false;
    });
    key.disabled = true;
    return key;
  });
  pad.append(...keys);
  box.append(screen, show, pad, message);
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

// Radio : trouver la fréquence où le signal est le plus fort, puis la verrouiller.
export function tuning(onWin) {
  const { box, message } = frame('Déplacez le curseur jusqu’à un signal de 100 %, puis verrouillez. Fréquence simulée.');
  const target = 20 + Math.floor(Math.random() * 61);
  const slider = element('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = 100;
  slider.value = 0;
  slider.setAttribute('aria-label', 'Réglage de la fréquence');
  const meter = element('progress');
  meter.max = 100;
  const read = element('p', '', 'camp-screen');
  const strength = () => Math.max(0, 100 - Math.abs(slider.value - target) * 4);
  const update = () => {
    meter.value = strength();
    read.textContent = `Signal ${strength()} %`;
  };
  slider.addEventListener('input', update);
  const lock = element('button', 'Verrouiller la fréquence', 'camp-button');
  lock.type = 'button';
  lock.addEventListener('click', () => {
    if (strength() === 100) onWin();
    else message.textContent = 'Signal trop faible, affinez le réglage.';
  });
  update();
  box.append(slider, meter, read, lock, message);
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
