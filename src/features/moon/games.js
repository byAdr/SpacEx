import { anchor, holdable, keys, spot } from './ui.js';
import {
  beaconDelay, createRandom, DOME_POINTS, earthSetup, leakPoint, meteorSetup, relaySetup, rocks, ROCK_TYPES, solarOutput, solarSetup, SUIT_LEAKS, suitLeak,
} from './scenario.js';

// Mini-jeux de la base lunaire. Même principe que le camp : chaque action est une bulle accrochée
// à un objet de la scène (vrai bouton, utilisable au clavier), et un panneau « ⌨ » garde des commandes de secours.
// Chaque fonction renvoie un élément et appelle onWin(étoiles) une fois réussi.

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

function frame(instruction, fact) {
  const box = element('div', '', 'camp-game');
  const message = element('p', '', 'camp-feedback');
  message.setAttribute('role', 'status');
  box.append(element('p', instruction, 'camp-instruction'));
  if (fact) box.append(element('p', `🔭 ${fact}`, 'moon-fact'));
  return { box, message };
}

function spots(list) {
  const zone = element('div', '', 'camp-spots');
  zone.append(...list.map(({ spot: item }) => item.wrap));
  return zone;
}

const stars = (errors) => Math.max(1, 3 - errors);
const decimal = (value) => value.toFixed(1).replace('.', ',');
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Minuteurs d'un jeu, arrêtés ensemble quand il est gagné.
function timers(box) {
  const list = new Set();
  const stop = () => {
    list.forEach((id) => { clearInterval(id); clearTimeout(id); });
    list.clear();
  };
  box.dispose = stop;
  return {
    every(ms, step) {
      const id = setInterval(step, ms);
      list.add(id);
      return id;
    },
    after(ms, step) {
      const id = setTimeout(step, ms);
      list.add(id);
      return id;
    },
    clear(id) {
      clearInterval(id);
      clearTimeout(id);
      list.delete(id);
    },
    stop,
  };
}

// Jauge de pression : aiguille, zone verte et valeur écrite.
function gauge(min, max, top, unit) {
  const node = element('div', '', 'moon-gauge');
  node.setAttribute('aria-hidden', 'true');
  const zone = element('span', '', 'moon-gauge-zone');
  zone.style.left = `${(min / top) * 100}%`;
  zone.style.width = `${((max - min) / top) * 100}%`;
  const needle = element('i');
  const label = element('b');
  node.append(zone, needle, label);
  return {
    node,
    set(value) {
      needle.style.left = `${Math.min(100, (value / top) * 100)}%`;
      label.textContent = `${decimal(value)} ${unit}`;
      node.classList.toggle('is-ok', value >= min && value <= max);
    },
  };
}

// 1. Combinaison : on maintient la valve du module de poitrine, on relâche dans la zone verte,
// puis on surveille. Une fois sur deux, un joint fuit : il faut le trouver et le resserrer.
export function suit(onWin, world, { random = createRandom('demo'), data }) {
  const { min, max, reference } = data.suit;
  const top = 36;
  const { box, message } = frame(
    `Maintenez la valve du module de poitrine. Relâchez quand l’aiguille est dans la zone verte (de ${decimal(min)} à ${decimal(max)} kPa).`,
    `Les combinaisons de sortie de la NASA sont gonflées à environ ${decimal(reference)} kPa d’oxygène pur, bien moins que l’air de l’habitat (environ 101 kPa).`,
  );
  const clock = timers(box);
  const leak = suitLeak(random);
  const meter = gauge(min, max, top, 'kPa');
  let pressure = 0;
  let phase = 'inflate';
  let errors = 0;
  let leaking = false;
  let fixed = false;
  let watch;
  const valve = spot('valve', '🫁', '');
  const joints = SUIT_LEAKS.map(({ id, label }) => {
    const chip = spot(`joint-${id}`, '🔧', label, () => {
      if (!leaking) return;
      if (id !== leak) {
        errors += 1;
        chip.flash('bad');
        world.burst?.(chip.id, false);
        message.textContent = `${label} : bien serré. Cherchez les petites bouffées de gaz.`;
        return;
      }
      leaking = false;
      fixed = true;
      chip.flash('good');
      world.burst?.(chip.id, true);
      world.suit?.(pressure / top, null);
      clock.clear(watch);
      show();
      if (pressure < min) {
        phase = 'inflate';
        message.textContent = `${label} resserré : la fuite est arrêtée. Regonflez jusqu’à la zone verte.`;
        show();
        return;
      }
      message.textContent = `${label} resserré : la fuite est arrêtée.`;
      startWatch(3);
    });
    // Bulle décalée : on voit les bouffées de gaz sur le joint lui-même.
    return { spot: chip, at: id, color: '#f2c46a', id, offset: { 'glove-left': [-80, 10], 'glove-right': [80, 10], helmet: [0, -55] }[id] };
  });
  const show = () => {
    meter.set(pressure);
    valve.progress(pressure / top);
    const inZone = pressure >= min && pressure <= max;
    valve.set(phase === 'watch' ? '⏱️' : '🫁', phase === 'watch' ? `Surveillance : ${decimal(pressure)} kPa` : `Valve : ${decimal(pressure)} kPa${phase === 'inflate' ? ' · maintenir' : ''}`);
    valve.state(inZone ? 'ok' : pressure > max ? 'flagged' : 'read');
    world.suit?.(pressure / top, leaking ? leak : null);
  };
  function startWatch(seconds) {
    phase = 'watch';
    let left = seconds * 10;
    clock.clear(watch);
    watch = clock.every(100, () => {
      if (leaking) pressure = Math.max(0, pressure - 0.015);
      // Petite marge sous la zone verte avant de demander de regonfler.
      if (pressure < min - 1.5) {
        clock.clear(watch);
        phase = 'inflate';
        message.textContent = 'La pression baisse sous la zone verte : trouvez le joint qui fuit, puis regonflez.';
        show();
        return;
      }
      left -= 1;
      // Une fois sur deux, un joint lâche peu après la mise en pression.
      if (leak && !fixed && !leaking && left === seconds * 10 - 12) {
        leaking = true;
        message.textContent = 'Alerte : la pression chute ! Un joint fuit. Touchez celui qui souffle.';
        anchor(world, [{ spot: valve, at: 'valve', color: '#79dfc8' }, ...joints]);
        joints.forEach(({ spot: chip }) => {
          chip.wrap.hidden = false;
          chip.state('read');
        });
      }
      show();
      if (left <= 0 && !leaking) {
        clock.clear(watch);
        joints.forEach(({ spot: chip }) => { chip.wrap.hidden = true; });
        valve.set('✔', `Étanche : ${decimal(pressure)} kPa`);
        world.burst?.('valve', true);
        onWin(stars(errors));
      } else if (left > 0) {
        valve.set('⏱️', `Surveillance : ${Math.ceil(left / 10)} s`);
      }
    });
  }
  let pump;
  holdable(valve.button, () => {
    if (phase === 'watch' && !leaking) return;
    pump = clock.every(60, () => {
      // Gonflage rapide au début, puis plus fin près de la zone verte.
      pressure = Math.min(top, pressure + (pressure < min - 6 ? 0.5 : 0.22));
      if (pressure >= top - 0.5) {
        // Surpression : la soupape de sécurité vide une partie de la combinaison.
        clock.clear(pump);
        pressure = 18;
        errors += 1;
        valve.flash('bad');
        world.puff?.('valve', '#ffd2cc');
        message.textContent = 'Surpression : la soupape de sécurité a purgé la combinaison. Relâchez plus tôt.';
      }
      show();
    });
  }, () => {
    clock.clear(pump);
    if (pressure >= min && pressure <= max) {
      if (leaking) {
        message.textContent = 'Pression rétablie, mais la fuite continue : trouvez le joint.';
        startWatch(3);
        return;
      }
      message.textContent = 'Dans la zone verte. Ne touchez plus à rien : contrôle d’étanchéité…';
      startWatch(leak && !fixed ? 4 : 3);
      return;
    }
    if (pressure > max) {
      errors += 1;
      pressure = Math.max(0, pressure - 6);
      valve.flash('bad');
      world.puff?.('valve');
      message.textContent = 'Trop haut : la valve relâche un peu de pression. Recommencez.';
    } else if (pressure > 0) {
      message.textContent = 'Pas assez gonflée : maintenez encore.';
    }
    show();
  });
  // Les joints n'apparaissent qu'en cas de fuite.
  joints.forEach(({ spot: chip }) => { chip.wrap.hidden = true; });
  const list = [{ spot: valve, at: 'valve', color: '#79dfc8' }];
  box.activate = () => anchor(world, leaking ? [...list, ...joints] : list);
  show();
  message.textContent = '';
  box.append(meter.node, spots([...list, ...joints]), message, keys(world, element('p', 'Gardez Espace ou Entrée enfoncé sur la valve pour gonfler, relâchez pour arrêter. Tabulation pour atteindre les joints.', 'camp-hint')));
  return box;
}

// 2. Panneau solaire : on le fait pivoter en glissant jusqu'à faire face au Soleil rasant.
export function solar(onWin, world, { random = createRandom('demo') }) {
  const { sun, start } = solarSetup(random);
  const { box, message } = frame(
    world.has3D?.() ? 'Glissez dans la scène pour faire pivoter le panneau face au Soleil. Au-dessus de 95 %, touchez-le pour le verrouiller.' : 'Tournez le panneau face au Soleil (au-dessus de 95 %), puis verrouillez.',
    'Au pôle sud lunaire, le Soleil reste près de l’horizon et fait le tour du ciel en un mois lunaire : les panneaux y sont verticaux et pivotent pour le suivre.',
  );
  let angle = start;
  let errors = 0;
  const slider = element('input');
  slider.type = 'range';
  slider.min = -180;
  slider.max = 180;
  slider.step = 1;
  slider.setAttribute('aria-label', 'Orientation du panneau (degrés)');
  const panel = spot('panel', '☀️', '', () => {
    if (solarOutput(angle, sun) >= 95) {
      world.gesture?.(null);
      panel.flash('good');
      world.burst?.('panel', true);
      onWin(stars(errors));
      return;
    }
    errors += 1;
    panel.flash('bad');
    message.textContent = 'Pas assez de lumière : continuez à tourner.';
  });
  const wrap = (value) => ((((value + 180) % 360) + 360) % 360) - 180;
  const update = () => {
    const output = solarOutput(angle, sun);
    panel.set(output >= 95 ? '🔒' : '☀️', output >= 95 ? `Production ${output} % : verrouiller` : `Production ${output} %`);
    panel.progress(output / 100);
    panel.state(output >= 95 ? 'ok' : output > 60 ? 'read' : 'idle');
    message.textContent = output >= 95 ? 'Face au Soleil ! Touchez le panneau pour le verrouiller.' : output > 60 ? 'Ça chauffe, encore un peu…' : output === 0 ? 'Le panneau tourne le dos au Soleil.' : '';
    slider.value = wrap(angle);
    world.panel?.(angle, output);
  };
  slider.addEventListener('input', () => {
    angle = Number(slider.value);
    update();
  });
  const list = [{ spot: panel, at: 'panel', color: '#f2c46a' }];
  box.activate = () => {
    anchor(world, list);
    world.gesture?.({
      mode: 'aim',
      value: (wrap(angle - sun) + 180) / 360,
      onAim(value) {
        angle = sun - 180 + value * 360;
        update();
      },
    });
  };
  update();
  message.textContent = '';
  box.append(spots(list), message, keys(world, slider));
  return box;
}

// 3. Fuite de l'habitat : un détecteur « chaud / froid » guide vers le point qui fuit.
export function leak(onWin, world, { random = createRandom('demo') }) {
  const target = leakPoint(random);
  const { box, message } = frame(
    world.has3D?.() ? 'Promenez le détecteur sur la coque de l’habitat. Quand il devient rouge, touchez la coque pour poser la rustine.' : 'Sondez les points de la coque, puis colmatez celui qui fuit.',
    'Dans le vide, aucun air ne porte le sifflement d’une fuite : on la cherche avec un détecteur, pas à l’oreille.',
  );
  const clock = timers(box);
  let pressure = 101.3;
  let errors = 0;
  let probed = null;
  const detector = spot('detector', '📟', 'Détecteur : approchez de la coque');
  const readout = element('p', '', 'moon-readout');
  const show = () => { readout.textContent = `Pression de l’habitat : ${decimal(pressure)} kPa (normale : 101,3 kPa)`; };
  const drop = clock.every(400, () => {
    pressure = Math.max(92, pressure - 0.1);
    show();
  });
  const say = (heat) => {
    const [icon, word] = heat > 0.85 ? ['🔥', 'brûlant'] : heat > 0.6 ? ['♨️', 'chaud'] : heat > 0.35 ? ['🌡️', 'tiède'] : ['🧊', 'froid'];
    detector.set(icon, `Détecteur : ${word}`);
    detector.progress(heat);
    detector.state(heat > 0.85 ? 'ok' : heat > 0.35 ? 'read' : 'idle');
    // Les bouffées de gaz n'apparaissent que tout près de la fuite.
    world.leak?.(heat > 0.85 ? target : null);
  };
  function patch(index) {
    if (index === null) return;
    if (index !== target) {
      errors += 1;
      detector.flash('bad');
      message.textContent = 'Rien ne fuit ici : suivez le détecteur vers le rouge.';
      return;
    }
    clock.clear(drop);
    world.gesture?.(null);
    world.patch?.(target);
    detector.set('✔', 'Fuite colmatée');
    detector.flash('good');
    message.textContent = 'Rustine posée : la pression remonte.';
    const refill = clock.every(80, () => {
      pressure = Math.min(101.3, pressure + 0.4);
      show();
      if (pressure < 101.3) return;
      clock.clear(refill);
      onWin(stars(errors));
    });
  }
  // Commandes de secours : six points numérotés, deux rangées de trois.
  const heatOf = (index) => {
    const gap = Math.abs((index % 3) - (target % 3)) * 0.35 + Math.abs(Math.floor(index / 3) - Math.floor(target / 3)) * 0.25;
    return Math.max(0, 1 - gap);
  };
  const pointButtons = Array.from({ length: 6 }, (_, index) => action(`Sonder le point ${index + 1}`, () => {
    probed = index;
    say(heatOf(index));
    fix.disabled = false;
    fix.textContent = `🩹 Colmater le point ${index + 1}`;
  }, 'camp-button camp-button-soft'));
  const fix = action('🩹 Colmater le point sondé', () => patch(probed));
  fix.disabled = true;
  const list = [{ spot: detector, at: 'habitat', color: '#f2c46a', offset: [0, -40] }];
  box.activate = () => {
    anchor(world, list);
    world.gesture?.({
      mode: 'probe',
      leak: target,
      onProbe: ({ heat }) => say(heat),
      onTap: ({ index }) => patch(index),
    });
  };
  show();
  const grid = element('div', '', 'moon-points');
  grid.append(...pointButtons);
  box.append(readout, spots(list), message, keys(world, grid, fix));
  return box;
}

// 4. Micrométéorite : un grain de poussière perce le dôme de la serre. Repérer le trou qui givre,
// maintenir la rustine le temps que la résine prenne, avant que les plantes ne manquent d'air.
export function meteor(onWin, world, { random = createRandom('demo') }) {
  const { holes } = meteorSetup(random);
  const { box, message } = frame(
    world.has3D?.()
      ? 'Une micrométéorite arrive sur la serre ! Touchez le point du dôme qui souffle et givre, puis maintenez la rustine jusqu’à ce que la résine prenne.'
      : 'Une micrométéorite a percé la serre. Touchez le point qui givre, puis maintenez la rustine jusqu’à ce que la résine prenne.',
    'Sans atmosphère pour les freiner, les micrométéorites frappent la Lune à plus de 20 km/s. L’air qui s’échappe dans le vide se refroidit d’un coup : le trou se couvre de givre.',
  );
  const clock = timers(box);
  let pressure = 101.3;
  let errors = 0;
  let hit = 0;
  let phase = 'wait';
  let progress = 0;
  let suffered = false;
  let started = false;
  let leakTimer;
  let setTimer;
  const sealed = [];
  const readout = element('p', '', 'moon-readout');
  const health = () => Math.max(0, Math.min(1, (pressure - 78) / 23.3));
  const hole = () => holes[hit];
  const sync = () => world.dome?.({
    leak: phase === 'find' || phase === 'seal' ? hole() : null,
    sealed: [...sealed],
    seal: phase === 'seal' ? { index: hole(), progress } : null,
    health: health(),
  });
  const show = () => {
    const plants = health() > 0.8 ? 'en forme' : health() > 0.45 ? 'fatiguées' : 'en danger';
    readout.textContent = `Pression de la serre : ${decimal(pressure)} kPa · Plantes : ${plants}`;
    sync();
  };
  const points = Array.from({ length: DOME_POINTS }, (_, index) => {
    const chip = spot(`dome-${index}`, '🔍', '', () => tap(index));
    chip.wrap.classList.add('is-compact');
    return { spot: chip, at: `dome-${index}`, color: '#cfe8ff' };
  });
  const seal = spot('dome-seal', '🩹', 'Maintenir la rustine');
  const sealSpot = { spot: seal, at: 'dome-0', color: '#79dfc8', offset: [0, -46] };
  seal.wrap.hidden = true;
  const visible = () => (phase === 'find' ? points : phase === 'seal' ? [sealSpot] : []);
  const place = () => {
    points.forEach(({ spot: chip }) => { chip.wrap.hidden = phase !== 'find'; });
    anchor(world, visible());
  };
  function impact() {
    phase = 'wait';
    message.textContent = hit === 0 ? 'Alerte : impact de micrométéorite imminent !' : 'Encore un impact ! Une deuxième micrométéorite arrive…';
    world.meteor?.(hole());
    clock.after(reduced() ? 50 : 900, () => {
      phase = 'find';
      message.textContent = 'Le dôme est percé, l’air s’échappe ! Touchez le point qui souffle et givre.';
      clock.clear(leakTimer);
      leakTimer = clock.every(200, () => {
        pressure = Math.max(70, pressure - 0.18);
        if (pressure < 86 && !suffered) {
          suffered = true;
          errors += 1;
          message.textContent = 'Les plantes manquent d’air : faites vite !';
        }
        show();
      });
      place();
      show();
    });
  }
  function tap(index) {
    if (phase !== 'find') return;
    const chip = points[index].spot;
    if (index !== hole()) {
      errors += 1;
      chip.flash('bad');
      world.burst?.(chip.id, false);
      message.textContent = 'Pas de givre ici : cherchez le point qui souffle.';
      return;
    }
    chip.flash('good');
    phase = 'seal';
    progress = 0;
    sealSpot.at = `dome-${index}`;
    seal.wrap.hidden = false;
    seal.set('🩹', 'Maintenir la rustine');
    seal.progress(0);
    message.textContent = 'Trou trouvé ! Maintenez la rustine appuyée : la résine doit prendre.';
    place();
    show();
  }
  holdable(seal.button, () => {
    if (phase !== 'seal') return;
    clock.clear(setTimer);
    setTimer = clock.every(60, () => {
      progress = Math.min(1, progress + 0.028);
      seal.progress(progress);
      sync();
      if (progress < 1) return;
      clock.clear(setTimer);
      sealed.push(hole());
      clock.clear(leakTimer);
      seal.wrap.hidden = true;
      world.burst?.(seal.id, true);
      hit += 1;
      if (hit < holes.length) {
        phase = 'wait';
        show();
        place();
        message.textContent = 'Rustine posée. Attention, le radar signale un autre grain !';
        clock.after(1500, impact);
        return;
      }
      phase = 'refill';
      show();
      place();
      message.textContent = 'Serre étanche : les réserves d’air remettent la pression.';
      const refill = clock.every(80, () => {
        pressure = Math.min(101.3, pressure + 0.6);
        show();
        if (pressure < 101.3) return;
        clock.clear(refill);
        message.textContent = 'Pression rétablie : les plantes sont sauvées.';
        onWin(stars(errors));
      });
    });
  }, () => {
    clock.clear(setTimer);
    if (phase !== 'seal' || progress >= 1) return;
    message.textContent = 'Relâchée trop tôt : la résine n’a pas pris. Maintenez plus longtemps.';
    // La résine pas encore prise se décolle peu à peu.
    setTimer = clock.every(60, () => {
      progress = Math.max(0, progress - 0.02);
      seal.progress(progress);
      sync();
      if (progress === 0) clock.clear(setTimer);
    });
  });
  box.activate = () => {
    place();
    sync();
    if (started) return;
    started = true;
    clock.after(reduced() ? 50 : 1200, impact);
  };
  const grid = element('div', '', 'moon-points');
  grid.append(...points.map((_, index) => action(`Point ${index + 1}`, () => tap(index), 'camp-button camp-button-soft')));
  points.forEach(({ spot: chip }) => { chip.wrap.hidden = true; });
  show();
  message.textContent = 'Surveillance du ciel…';
  box.append(readout, spots([...points, sealSpot]), message, keys(world, grid, element('p', 'Tabulation jusqu’à la rustine, puis gardez Espace ou Entrée enfoncé.', 'camp-hint')));
  return box;
}

// Écho radio : un message vers la Terre revient après l'aller-retour à la vitesse de la lumière.
function echo({ world, seconds, to = 'earth', chip, message, clock, onEcho, onJam }) {
  let waiting = null;
  return {
    get busy() { return waiting !== null; },
    send(label) {
      if (waiting !== null) {
        chip.flash('bad');
        world.burst?.(chip.id, false);
        message.textContent = 'Ligne brouillée : le message précédent n’est pas encore revenu. Attendez l’écho !';
        onJam?.();
        return;
      }
      const started = performance.now();
      world.pulse?.(to, seconds);
      chip.state('read');
      waiting = clock.every(100, () => {
        const elapsed = (performance.now() - started) / 1000;
        chip.set('📡', `${label} · ${decimal(Math.min(seconds, elapsed))} s`);
        chip.progress(elapsed / seconds);
        if (elapsed < seconds) return;
        clock.clear(waiting);
        waiting = null;
        onEcho();
      });
    },
  };
}

// 4. Antenne : on la tourne vers la Terre, puis on mesure l'écho de 2,6 s.
export function antenna(onWin, world, { random = createRandom('demo'), data }) {
  const { earth, start } = earthSetup(random);
  const { box, message } = frame(
    world.has3D?.() ? 'Glissez dans la scène pour tourner l’antenne vers la Terre. À 100 %, touchez-la pour envoyer un message et attendez la réponse.' : 'Tournez l’antenne vers la Terre (100 %), puis envoyez un message et attendez la réponse.',
    'La Lune garde toujours la même face tournée vers la Terre : depuis la base, la Terre reste presque immobile dans le ciel. Distance moyenne : 384 400 km.',
  );
  const clock = timers(box);
  let angle = start;
  let errors = 0;
  let locked = false;
  const slider = element('input');
  slider.type = 'range';
  slider.min = -90;
  slider.max = 90;
  slider.step = 1;
  slider.setAttribute('aria-label', 'Orientation de l’antenne (degrés)');
  const strength = () => Math.max(0, Math.round(100 - Math.max(0, Math.abs(angle - earth) - 2) * 2.2));
  const dish = spot('dish', '📶', '', () => {
    if (!locked) {
      if (strength() < 100) {
        dish.flash('bad');
        message.textContent = 'Signal trop faible : continuez à tourner vers la Terre.';
        return;
      }
      locked = true;
      world.gesture?.(null);
      dish.flash('good');
      message.textContent = 'Antenne verrouillée sur la Terre. Touchez-la pour envoyer « Base Lune, me recevez-vous ? ».';
      update();
      return;
    }
    line.send('Message en route');
  });
  const line = echo({
    world, seconds: data.echoSeconds, chip: dish, message, clock,
    onJam: () => { errors += 1; },
    onEcho: () => {
      dish.set('✔', `Réponse reçue après ${decimal(data.echoSeconds)} s`);
      dish.state('ok');
      world.burst?.('dish', true);
      message.textContent = `« Ici la Terre, on vous reçoit ! » L’onde radio a fait l’aller-retour en ${decimal(data.echoSeconds)} s, à la vitesse de la lumière.`;
      clock.after(reduced() ? 0 : 900, () => onWin(stars(errors)));
    },
  });
  function update() {
    if (locked) {
      if (!line.busy) {
        dish.set('📨', 'Envoyer le message');
        dish.state('ok');
        dish.progress(0);
      }
      world.dish?.(angle, 1);
      return;
    }
    const value = strength();
    dish.set(value === 100 ? '🔒' : '📶', value === 100 ? 'Signal 100 % : verrouiller' : `Signal ${value} %`);
    dish.progress(value / 100);
    dish.state(value === 100 ? 'ok' : value > 60 ? 'read' : 'idle');
    message.textContent = value === 100 ? 'Terre en vue ! Touchez l’antenne pour verrouiller.' : value > 60 ? 'Ça chauffe, continuez doucement…' : '';
    slider.value = angle;
    world.dish?.(angle, value / 100);
  }
  slider.addEventListener('input', () => {
    if (locked) return;
    angle = Number(slider.value);
    update();
  });
  const list = [{ spot: dish, at: 'dish', color: '#79dfc8', offset: [0, 50] }];
  box.activate = () => {
    anchor(world, list);
    if (locked) return;
    world.gesture?.({
      mode: 'aim',
      value: (angle + 90) / 180,
      onAim(value) {
        if (locked) return;
        angle = Math.round(-90 + value * 180);
        update();
      },
    });
  };
  update();
  message.textContent = '';
  box.append(spots(list), message, keys(world, slider));
  return box;
}

// 5. Échantillons : glisser chaque roche vers le bon bac ; le rover va la chercher.
export function samples(onWin, world, { random = createRandom('demo') }) {
  const list = rocks(random).map((rock) => ({ ...rock, color: ROCK_TYPES[rock.type].color }));
  const { box, message } = frame(
    world.has3D?.() ? 'Glissez chaque roche dans le bon bac (ou touchez-la pour choisir). Sombre : basalte des mers lunaires. Claire : anorthosite des hautes terres.' : 'Rangez chaque roche dans le bon bac : sombre (basalte des mers) ou claire (anorthosite des hautes terres).',
    'Les mers lunaires sont d’anciennes coulées de lave : du basalte sombre. Les hautes terres claires sont surtout faites d’anorthosite.',
  );
  const binOf = { basalt: 'bin-basalt', anorthosite: 'bin-anorthosite' };
  const sorted = new Map();
  let errors = 0;
  let finished = false;
  const clock = timers(box);
  const stop = box.dispose;
  box.dispose = () => { finished = true; stop(); };
  const count = (bin) => [...sorted.values()].filter((value) => value === bin).length;
  const binChips = {
    'bin-basalt': spot('bin-basalt', '⬛', ''),
    'bin-anorthosite': spot('bin-anorthosite', '⬜', ''),
  };
  Object.values(binChips).forEach((chip) => { chip.button.disabled = true; });
  const showBins = () => {
    binChips['bin-basalt'].set('⬛', `Bac sombre · ${count('bin-basalt')}`);
    binChips['bin-anorthosite'].set('⬜', `Bac clair · ${count('bin-anorthosite')}`);
  };
  function drop(id, bin) {
    const rock = list.find((entry) => entry.id === id);
    if (!rock || sorted.has(id)) return false;
    const chip = rockChips.get(id);
    if (binOf[rock.type] !== bin) {
      errors += 1;
      chip.flash('bad');
      world.bounceRock?.(id);
      message.textContent = rock.type === 'basalt'
        ? 'Raté : cette roche sombre est un basalte, elle vient des mers lunaires.'
        : 'Raté : cette roche claire est une anorthosite, elle vient des hautes terres.';
      return false;
    }
    sorted.set(id, bin);
    const delivered = world.store?.(id, bin, count(bin) - 1);
    chip.wrap.hidden = true;
    message.textContent = world.has3D?.()
      ? `${ROCK_TYPES[rock.type].label} : bon bac ! Le rover part la chercher.`
      : `${ROCK_TYPES[rock.type].label} rangé dans le bon bac.`;
    showBins();
    if (sorted.size === list.length) {
      world.gesture?.(null);
      anchor(world, bins);
      // On attend que le rover ait déposé la dernière roche (au plus 15 s) avant de valider.
      const finish = () => {
        if (finished) return;
        finished = true;
        message.textContent = 'Toutes les roches sont dans leur bac, le rover a fini sa tournée.';
        onWin(stars(errors));
      };
      Promise.resolve(delivered).then(finish);
      clock.after(15000, finish);
    } else {
      anchor(world, [...bins, ...rockSpots.filter(({ spot: item }) => !item.wrap.hidden)]);
    }
    return true;
  }
  const rockChips = new Map();
  const rockSpots = list.map((rock, index) => {
    const chip = spot(rock.id, '🪨', `Roche ${index + 1}`, () => {
      chip.choices([
        ['⬛ Bac sombre', () => drop(rock.id, 'bin-basalt'), ''],
        ['⬜ Bac clair', () => drop(rock.id, 'bin-anorthosite'), ''],
      ]);
    });
    chip.wrap.classList.add('is-compact');
    chip.wrap.dataset.tone = rock.type;
    rockChips.set(rock.id, chip);
    return { spot: chip, at: rock.id, color: rock.type === 'basalt' ? '#9aa3b8' : '#f6f4ed', offset: [0, -48], flat: true };
  });
  const bins = Object.entries(binChips).map(([id, chip]) => ({ spot: chip, at: id, color: '#79dfc8', offset: [0, 48], flat: true }));
  box.activate = () => {
    world.rocks?.(list.map((rock) => ({ ...rock })));
    const placed = {};
    sorted.forEach((bin, id) => {
      placed[bin] = (placed[bin] ?? -1) + 1;
      world.store?.(id, bin, placed[bin], true);
    });
    anchor(world, [...bins, ...rockSpots.filter(({ spot: item }) => !item.wrap.hidden)]);
    world.gesture?.({
      mode: 'drag',
      onDrop: drop,
      onTapRock: (id) => rockChips.get(id)?.button.click(),
    });
  };
  showBins();
  box.append(spots([...bins, ...rockSpots]), message);
  return box;
}

// 6. Vérification issue du protocole choisi à l'ISS.
export function protocolCheck(onWin, world, { random = createRandom('demo'), data, protocol }) {
  const builders = { 'double-canal': doubleChannel, 'relais-orbital': orbitalRelay, 'balise-auto': autoBeacon };
  return (builders[protocol.id] ?? doubleChannel)(onWin, world, { random, data, protocol });
}

function protocolIntro(protocol, instruction) {
  const { box, message } = frame(instruction, protocol.why);
  const badge = element('p', `Protocole ISS : ${protocol.label}${protocol.source === 'defaut' ? ' (par défaut, étape ISS non jouée)' : ''}`, 'moon-protocol');
  box.prepend(badge);
  return { box, message };
}

// Double canal : un écho sur le canal principal, puis un sur le canal de secours.
function doubleChannel(onWin, world, { data, protocol }) {
  const { box, message } = protocolIntro(protocol, 'Testez les deux canaux de l’antenne, l’un après l’autre : touchez un canal et attendez son écho.');
  const clock = timers(box);
  const done = new Set();
  let errors = 0;
  const dish = spot('dish-channels', '📡', 'Choisir un canal');
  let channel = null;
  const line = echo({
    world, seconds: data.echoSeconds, chip: dish, message, clock,
    onJam: () => { errors += 1; },
    onEcho: () => {
      done.add(channel);
      world.burst?.(dish.id, true);
      message.textContent = `${channel === 'A' ? 'Canal principal' : 'Canal de secours'} : écho reçu après ${decimal(data.echoSeconds)} s.`;
      if (done.size === 2) {
        dish.set('✔', 'Deux canaux testés');
        dish.state('ok');
        dish.choices([]);
        onWin(stars(errors));
        return;
      }
      offer();
    },
  });
  const test = (id, label) => () => {
    if (done.has(id) && !line.busy) {
      message.textContent = `${label} déjà testé : passez à l’autre canal.`;
      return;
    }
    if (!line.busy) channel = id;
    line.send(label);
  };
  function offer() {
    dish.set('📡', done.size ? 'Encore un canal' : 'Choisir un canal');
    dish.state('read');
    dish.progress(0);
    dish.choices([
      [`${done.has('A') ? '✔' : '①'} Canal principal (bande S)`, test('A', 'Canal principal'), done.has('A') ? 'is-yes' : ''],
      [`${done.has('B') ? '✔' : '②'} Canal de secours (UHF)`, test('B', 'Canal de secours'), done.has('B') ? 'is-yes' : ''],
    ]);
  }
  offer();
  const list = [{ spot: dish, at: 'dish', color: '#79dfc8' }];
  box.activate = () => anchor(world, list);
  box.append(spots(list), message);
  return box;
}

// Relais orbital : le satellite traverse le ciel ; on n'envoie que pendant sa fenêtre de visibilité.
function orbitalRelay(onWin, world, { random, protocol }) {
  const { period, window: span } = relaySetup(random);
  const { box, message } = protocolIntro(protocol, 'Le satellite relais traverse le ciel. Touchez-le pour envoyer le message quand il est haut, dans la fenêtre verte.');
  const clock = timers(box);
  let phase = 0.05;
  let errors = 0;
  let sent = false;
  const inWindow = () => Math.abs(phase - 0.5) <= span / 2;
  const satellite = spot('relay', '🛰️', '');
  const show = () => {
    const ok = inWindow();
    satellite.set('🛰️', sent ? 'Message relayé' : ok ? 'Dans la fenêtre : envoyer !' : phase < 0.5 ? 'Satellite encore bas' : 'Satellite trop bas, attendez le prochain passage');
    satellite.state(sent ? 'ok' : ok ? 'ok' : 'idle');
    satellite.progress(1 - Math.min(1, Math.abs(phase - 0.5) * 2));
    world.relay?.(phase);
  };
  // Le satellite ne tourne que pendant que l'activité est affichée.
  let orbit = null;
  const fly = () => {
    if (orbit !== null || sent) return;
    orbit = clock.every(100, () => {
      phase += 0.1 / period;
      if (phase > 1) phase -= 1;
      show();
    });
  };
  satellite.button.addEventListener('click', () => {
    if (sent) return;
    if (!inWindow()) {
      errors += 1;
      satellite.flash('bad');
      world.burst?.('relay', false);
      message.textContent = 'Trop bas : le relief du pôle cache encore le satellite. Attendez qu’il entre dans la fenêtre.';
      return;
    }
    sent = true;
    satellite.flash('good');
    world.pulse?.('relay', 1.2);
    message.textContent = 'Message transmis au relais, qui le renvoie vers la Terre.';
    show();
    clock.after(reduced() ? 0 : 1300, () => {
      box.deactivate();
      onWin(stars(errors));
    });
  });
  const list = [{ spot: satellite, at: 'relay', color: '#79dfc8' }];
  box.activate = () => {
    anchor(world, list);
    show();
    fly();
  };
  box.deactivate = () => {
    clock.clear(orbit);
    orbit = null;
    world.relay?.(null);
  };
  box.append(spots(list), message, keys(world, element('p', 'Le bouton du satellite reste au clavier : appuyez dessus quand il indique « Dans la fenêtre ».', 'camp-hint')));
  return box;
}

// Balise automatique : on coupe la radio, la balise doit émettre seule ; on confirme pendant son clignotement.
function autoBeacon(onWin, world, { random, protocol }) {
  const { box, message } = protocolIntro(protocol, 'Coupez la radio de l’habitat, puis touchez la balise sur le toit pendant qu’elle clignote pour confirmer son signal.');
  const clock = timers(box);
  let errors = 0;
  let emitting = false;
  let cut = false;
  const radio = spot('radio', '📻', 'Couper la radio');
  const beacon = spot('beacon', '🚨', 'Balise : en attente');
  beacon.state('idle');
  function cycle() {
    beacon.set('🚨', 'Balise : en attente…');
    beacon.state('idle');
    clock.after(beaconDelay(random) * 1000, () => {
      emitting = true;
      world.beacon?.('emit');
      beacon.set('🚨', 'Elle clignote : confirmer !');
      beacon.state('ok');
      beacon.flash('tick');
      message.textContent = 'La balise émet !';
      clock.after(1800, () => {
        if (!emitting) return;
        emitting = false;
        world.beacon?.('idle');
        message.textContent = 'Signal manqué : la balise réémettra bientôt.';
        cycle();
      });
    });
  }
  radio.button.addEventListener('click', () => {
    if (cut) return;
    cut = true;
    radio.set('🔇', 'Radio coupée');
    radio.state('ok');
    world.beacon?.('wait');
    message.textContent = 'Radio coupée. Surveillez la balise sur le toit.';
    anchor(world, list);
    cycle();
  });
  beacon.button.addEventListener('click', () => {
    if (!cut) {
      beacon.flash('bad');
      message.textContent = 'Coupez d’abord la radio : la balise ne prend le relais que sans opérateur.';
      return;
    }
    if (!emitting) {
      errors += 1;
      beacon.flash('bad');
      world.burst?.('beacon', false);
      message.textContent = 'Pas encore : attendez qu’elle clignote.';
      return;
    }
    emitting = false;
    world.beacon?.('idle');
    beacon.set('✔', 'Signal de balise reçu');
    beacon.flash('good');
    world.burst?.('beacon', true);
    message.textContent = 'Signal de balise reçu sans opérateur. Radio rallumée.';
    clock.stop();
    onWin(stars(errors));
  });
  const list = [{ spot: radio, at: 'radio', color: '#f2c46a' }, { spot: beacon, at: 'beacon', color: '#ff8d82' }];
  box.activate = () => anchor(world, list);
  box.append(spots(list), message);
  return box;
}
