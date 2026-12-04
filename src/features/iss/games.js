import {
  betOdds, cargoStep, clawHit, clawSetup, clawSweep, createRandom, formatG, reelSymbol, rouletteSetup, sectorColor, slotPower, slotSetup,
  spinGravity,
} from './scenario.js';
import { cardTokens, dealCard, explain, hintLine, percent, protocolOdds } from '../../mission/croupier.js';
import { fetchCard, mergeAiCard, reasonLabel } from './aiCards.js';

// Machines du casino orbital. Chacune tient en un geste : un gros bouton dans le panneau, la scène
// 3D montre le résultat. Chaque machine renvoie un élément .camp-game et appelle onWin(étoiles)
// à sa première réussite ; on peut ensuite continuer à jouer : c'est une salle d'arcade.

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

// Gabarit commun : une consigne courte, le jeu, un message de résultat, un fait sur l'ISS en bas.
function frame(instruction, fact) {
  const box = element('div', '', 'camp-game');
  const message = element('p', '', 'camp-feedback');
  message.setAttribute('role', 'status');
  box.append(element('p', instruction, 'camp-instruction'));
  const footer = fact ? element('p', `🔭 ${fact}`, 'iss-fact') : null;
  const fill = (...nodes) => box.append(...nodes, message, ...(footer ? [footer] : []));
  return { box, message, fill };
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Boucle d'animation d'une machine : s'arrête quand la machine est quittée.
function loop(step) {
  let id = null;
  let last = 0;
  const tick = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (step(dt, now) === false) {
      id = null;
      return;
    }
    id = requestAnimationFrame(tick);
  };
  return {
    start() {
      if (id !== null) return;
      last = 0;
      id = requestAnimationFrame(tick);
    },
    stop() {
      if (id !== null) cancelAnimationFrame(id);
      id = null;
    },
  };
}

function later() {
  const list = new Set();
  return {
    after(ms, step) {
      const id = setTimeout(() => {
        list.delete(id);
        step();
      }, ms);
      list.add(id);
    },
    clear() {
      list.forEach((id) => clearTimeout(id));
      list.clear();
    },
  };
}

function gain(ctx, amount) {
  if (!amount) return '';
  ctx.store.addTokens(amount);
  ctx.onTokens?.(amount);
  ctx.sound?.play('coin');
  return ` +${amount} jeton${amount > 1 ? 's' : ''} !`;
}

// Payer une partie. Sans jeton, le croupier en redonne : on ne reste jamais bloqué.
function pay(ctx) {
  if (!ctx.store.pay(1)) {
    ctx.store.addTokens(ctx.data.rescueTokens);
    ctx.store.pay(1);
  }
  ctx.onTokens?.(-1);
  ctx.sound?.play('coin');
}

// 1. Cartes d'incident : le croupier (IA locale, et Groq avec une clé) distribue une carte adaptée
// au joueur et donne un conseil… qui est parfois un bluff.
export function cards(onWin, world, ctx) {
  const { data, store, keyStore, sound } = ctx;
  const { box, message, fill } = frame('Lis la situation et choisis la bonne réponse. Attention : le croupier bluffe parfois.');
  const badge = element('p', '', 'iss-badge');
  const count = element('p', '', 'iss-card-meta');
  const situation = element('p', '', 'iss-situation');
  const tip = element('p', '', 'iss-croupier');
  const answers = element('div', '', 'iss-answers');
  const result = element('div', '', 'iss-result');
  const next = action('Carte suivante →', () => deal(), 'camp-button iss-main');

  let hand = 0;
  let right = 0;
  let card = null;
  let phase = 'idle';
  let won = false;
  let request = null;
  let handNumber = store.get().hands;

  function setBadge(mode, reason) {
    badge.dataset.mode = mode;
    badge.textContent = mode === 'ia' ? '✨ Carte écrite par l’IA Groq' : mode === 'wait' ? '⏳ L’IA Groq écrit la carte…' : `🎴 IA locale${reason ? ` (${reason})` : ''}`;
  }

  function show3D() {
    const flipped = phase === 'reveal';
    world.cards?.({
      title: card?.title ?? '',
      situation: card?.situation ?? '',
      phase,
      choices: card ? card.choices.map((choice) => ({ letter: choice.letter, text: choice.text, correct: choice.correct, flipped })) : [],
      picked: card?.picked ?? null,
    });
  }

  function renderAnswers() {
    answers.replaceChildren(...card.choices.map((choice) => {
      const button = action('', () => choose(choice.letter), 'iss-answer');
      button.append(element('b', choice.letter), element('span', choice.text));
      button.disabled = phase !== 'choose';
      if (phase === 'reveal') button.classList.add(choice.correct ? 'is-good' : choice.letter === card.picked ? 'is-bad' : 'is-dim');
      return button;
    }));
  }

  async function deal() {
    if (phase === 'loading') return;
    if (hand >= data.handSize) {
      hand = 0;
      right = 0;
      handNumber += 1;
    }
    request?.abort();
    phase = 'loading';
    result.replaceChildren();
    message.textContent = '';
    next.hidden = true;
    const cardRandom = createRandom(`${ctx.seed}:carte:${handNumber}:${hand}`);
    let drawn = { ...dealCard(data, { ...store.get(), last: card?.incident ?? null }, cardRandom), author: 'local' };
    world.croupier?.('deal');
    sound?.play('card');
    const key = keyStore?.get();
    if (key) {
      setBadge('wait');
      situation.textContent = 'Le croupier mélange…';
      answers.replaceChildren();
      const attempt = new AbortController();
      request = attempt;
      try {
        const ai = await fetchCard({ incident: drawn.incident, level: drawn.level, seed: Math.floor(cardRandom.next() * 2147483647) }, key, { signal: attempt.signal, endpoint: `${document.documentElement.dataset.appBase ?? ''}/api/cards.php` });
        if (attempt.signal.aborted) return;
        drawn = mergeAiCard(drawn, ai, cardRandom);
        setBadge('ia');
        ctx.onAi?.('ia');
      } catch (error) {
        if (attempt.signal.aborted) return;
        setBadge('local', reasonLabel(error.code));
        ctx.onAi?.('local', error.code);
      }
    } else {
      setBadge('local');
    }
    card = drawn;
    phase = 'choose';
    count.textContent = `Carte ${hand + 1} sur ${data.handSize} · ${card.title}, ${card.when}`;
    situation.textContent = card.situation;
    tip.textContent = `🤵 « ${hintLine(card, cardRandom)} »`;
    renderAnswers();
    show3D();
  }

  function choose(letter) {
    if (phase !== 'choose') return;
    phase = 'reveal';
    card.picked = letter;
    const outcome = explain(data, card, letter);
    store.answer({ incident: card.incident, topic: card.topic, correct: outcome.correct, level: card.level, mastery: outcome.mastery });
    hand += 1;
    if (outcome.correct) right += 1;
    sound?.play(outcome.correct ? 'good' : 'bad');
    world.croupier?.(outcome.correct ? 'lose' : 'win');
    world.burst?.(`card-${letter}`, outcome.correct);
    const tokens = gain(ctx, cardTokens(outcome.correct, card.bluff && letter !== card.hint));
    const lesson = element('p', `📚 ${outcome.lesson}`, 'iss-lesson');
    const source = data.incidents.find((entry) => entry.id === card.incident)?.source;
    if (source?.url) {
      const link = element('a', 'Source');
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener';
      lesson.append(' ', link);
    }
    result.replaceChildren(element('p', `${outcome.correct ? '✔' : '✘'} ${outcome.text}${tokens}`, outcome.correct ? 'iss-verdict is-good' : 'iss-verdict is-bad'), lesson);
    renderAnswers();
    show3D();
    if (hand >= data.handSize) {
      store.finishHand();
      result.append(element('p', `Main terminée : ${right} sur ${data.handSize}.`, 'camp-hint'));
      next.textContent = 'Nouvelle main →';
      if (!won) {
        won = true;
        onWin(right === data.handSize ? 3 : right >= 2 ? 2 : 1);
      }
    } else {
      next.textContent = 'Carte suivante →';
    }
    next.hidden = false;
    next.focus();
  }

  box.activate = () => {
    if (phase === 'idle') deal();
    else show3D();
  };
  box.deactivate = () => {
    if (phase !== 'loading') return;
    request?.abort();
    phase = 'idle';
  };
  setBadge('local');
  next.hidden = true;
  fill(badge, count, situation, tip, answers, result, next);
  return box;
}

// 2. Machine à sous solaire : chaque rouleau est une aile solaire. Un seul bouton : « Jouer »,
// puis « Stop » arrête les rouleaux un par un. Deux soleils sur la ligne : gagné.
export function slot(onWin, world, ctx) {
  const { data, store, random, sound } = ctx;
  const setup = slotSetup(random);
  const symbols = data.slot.symbols;
  const sun = symbols[data.slot.sun];
  const { box, message, fill } = frame(
    `Appuie sur Jouer, puis sur Stop quand ${sun} passe sur la ligne. Deux ${sun} : gagné !`,
    'L’ISS fait le tour de la Terre en 90 minutes : 45 minutes de jour, 45 de nuit. Ses ailes solaires tournent pour suivre le Soleil.',
  );
  const line = element('p', '', 'iss-reels');
  line.setAttribute('aria-label', 'Ligne de la machine');
  const main = action('', () => press(), 'camp-button iss-main');
  let positions = [...setup.starts];
  let spinning = [false, false, false];
  let won = false;

  const show = () => world.reels?.({ positions, spinning: [...spinning] });
  const draw = () => {
    line.replaceChildren(...positions.map((position, index) => element('span', symbols[reelSymbol(position)], spinning[index] ? 'is-spinning' : '')));
  };
  const motion = loop((dt) => {
    positions = positions.map((position, index) => (spinning[index] ? position + setup.speeds[index] * dt * (reduced() ? 0.6 : 1) : position));
    draw();
    show();
    return spinning.some(Boolean);
  });

  function render() {
    const index = spinning.indexOf(true);
    main.textContent = index < 0 ? '🎰 Jouer (1 jeton)' : `✋ Stop (rouleau ${index + 1})`;
    draw();
  }

  function press() {
    const index = spinning.indexOf(true);
    if (index < 0) {
      pay(ctx);
      sound?.play('lever');
      world.lever?.();
      spinning = [true, true, true];
      message.textContent = '';
      render();
      motion.start();
      return;
    }
    spinning[index] = false;
    positions[index] = Math.round(positions[index]);
    sound?.play('stop');
    show();
    render();
    if (spinning.some(Boolean)) return;
    const shown = positions.map(reelSymbol);
    const suns = shown.filter((symbol) => symbol === data.slot.sun).length;
    store.setPower(slotPower(shown, data.slot.sun));
    if (suns === 3) {
      message.textContent = `JACKPOT SOLAIRE ! Les trois ailes sont au Soleil.${gain(ctx, 5)}`;
      sound?.play('jackpot');
      world.celebrate?.('slot');
    } else if (suns === 2) {
      message.textContent = `Gagné : deux ailes au Soleil !${gain(ctx, 2)}`;
      world.burst?.('lever', true);
    } else {
      message.textContent = `Perdu : vise le ${sun} et rejoue.`;
    }
    if (suns >= 2 && !won) {
      won = true;
      onWin(suns === 3 ? 3 : 2);
    }
  }

  box.activate = () => {
    render();
    show();
    if (spinning.some(Boolean)) motion.start();
  };
  box.deactivate = () => motion.stop();
  render();
  fill(line, main);
  return box;
}

// 3. Roulette sans gravité : on choisit une couleur, la roue se lance, la bille décide.
// En apesanteur, c'est la rotation (g = ω²·r) qui plaque la bille au bord.
export function roulette(onWin, world, ctx) {
  const { data, random, sound } = ctx;
  const config = data.roulette;
  const { rpm } = rouletteSetup(random);
  const gravity = spinGravity(rpm, config.radius);
  const edge = Math.round(-betOdds('rouge', config).expected * 100);
  const { box, message, fill } = frame(
    'Choisis une couleur (1 jeton) : la roue tourne et la bille décide.',
    `Sans gravité, la bille flotterait. La roue tourne à ${rpm} tours par minute : ${formatG(gravity)} au bord, assez pour plaquer la bille.`,
  );
  const bets = element('div', '', 'iss-bets');
  const house = element('p', `🏦 La banque gagne ${edge} % en moyenne sur chaque mise : c’est pour ça qu’on joue ici sans argent.`, 'iss-odds');
  let angle = 0;
  let speed = 0;
  let state = 'ready';
  let ball = { mode: 'float', angle: 0 };
  let bet = null;
  let pocket = null;
  let won = false;
  const wait = later();

  const buttons = ['rouge', 'noir', 'vert'].map((color) => {
    const odds = betOdds(color, config);
    const button = action('', () => spin(color), `iss-bet is-${color}`);
    button.append(element('b', { rouge: '🔴 Rouge', noir: '⚫ Noir', vert: '🟢 Vert' }[color]), element('span', `${odds.count} cases sur ${config.sectors} · paie ×${config.payout[color]}`));
    bets.append(button);
    return button;
  });
  const render = () => buttons.forEach((button) => { button.disabled = state !== 'ready'; });

  const show = () => world.wheel?.({ angle, ball, bet, pocket });
  const motion = loop((dt) => {
    angle += speed * dt;
    if (state === 'riding') {
      speed *= Math.exp(-dt * (reduced() ? 2.5 : 0.6));
      ball.angle = angle + 0.4;
      const passed = Math.floor((angle / (Math.PI * 2)) * config.sectors);
      if (passed !== ball.tick) {
        ball.tick = passed;
        sound?.tick();
      }
      if (speed < 0.9) settle();
    } else {
      speed *= Math.exp(-dt * 1.2);
    }
    show();
    return state !== 'ready' || Math.abs(speed) > 0.05;
  });

  function spin(color) {
    if (state !== 'ready') return;
    pay(ctx);
    bet = color;
    sound?.play('whoosh');
    speed = (rpm * 2 * Math.PI) / 60;
    pocket = null;
    state = 'riding';
    ball = { mode: 'rim', angle, tick: 0 };
    message.textContent = `Mise sur ${color}. Rien ne va plus…`;
    world.croupier?.('deal');
    render();
    motion.start();
  }

  function settle() {
    state = 'landing';
    pocket = random.int(0, config.sectors - 1);
    ball = { mode: 'pocket', angle, sector: pocket };
    const color = sectorColor(pocket, config.greens);
    const win = color === bet;
    const label = { rouge: 'rouge', noir: 'noire', vert: 'verte' }[color];
    message.textContent = `Case ${pocket} (${label}) : ${win ? `gagné !${gain(ctx, config.payout[bet])}` : 'perdu cette fois.'}`;
    sound?.play(win ? 'good' : 'stop');
    world.croupier?.(win ? 'lose' : 'win');
    if (!won) {
      won = true;
      onWin(win ? 3 : 2);
    }
    wait.after(reduced() ? 300 : 1200, () => {
      state = 'ready';
      render();
    });
  }

  box.activate = () => {
    show();
    if (state !== 'ready') motion.start();
  };
  box.deactivate = () => {
    motion.stop();
    wait.clear();
    if (state === 'riding') settle();
    state = 'ready';
    render();
  };
  render();
  fill(bets, house);
  return box;
}

// 4. Pince robotique : comme une machine à pince. La pince va et vient toute seule au-dessus du
// cargo qui dérive ; un seul bouton la fait descendre.
export function claw(onWin, world, ctx) {
  const { random, sound } = ctx;
  const setup = clawSetup(random);
  const { box, message, fill } = frame(
    'La pince va et vient. Appuie sur Attraper quand elle est juste au-dessus du cargo.',
    'Le bras canadien Canadarm2 (17,6 m) attrape les cargos Cygnus et Dragon à une dizaine de mètres de la station, puis les amarre.',
  );
  const main = action('🦾 Attraper (1 jeton)', () => grab(), 'camp-button iss-main');
  // Hauteurs dans le hublot : la pince part d'en haut et descend jusqu'au point de capture du
  // cargo, qui flotte plus bas (HANG = écart entre le poignet du bras et le centre du cargo).
  const TOP = 0.55;
  const LOW = 0;
  const HANG = 0.62;
  let cargo = setup.cargo;
  let drift = setup.drift;
  let clock = 0;
  let clawX = 0;
  let clawY = TOP;
  let phase = 'sweep';
  let timer = 0;
  let caught = false;
  let won = false;

  const show = () => world.arm?.({
    effector: [clawX, clawY],
    cargo: caught ? [clawX, clawY - HANG] : [cargo, LOW - HANG],
    closed: phase === 'lift' || phase === 'done',
    progress: caught ? 1 : 0,
    phase,
  });
  const motion = loop((dt) => {
    if (!caught) ({ x: cargo, drift } = cargoStep(cargo, drift, dt));
    if (phase === 'sweep') {
      clock += dt;
      clawX = clawSweep(clock, setup.sweep);
    } else if (phase === 'drop') {
      timer += dt / (reduced() ? 0.2 : 0.7);
      clawY = TOP + (LOW - TOP) * Math.min(1, timer);
      if (timer >= 1) close();
    } else if (phase === 'lift') {
      timer += dt / (reduced() ? 0.2 : 0.9);
      clawY = LOW + (TOP - LOW) * Math.min(1, timer);
      if (timer >= 1) finish();
    }
    show();
    return true;
  });

  function grab() {
    if (phase !== 'sweep') return;
    pay(ctx);
    sound?.play('grab');
    phase = 'drop';
    timer = 0;
    main.disabled = true;
    message.textContent = '';
  }

  function close() {
    caught = clawHit(clawX, cargo);
    phase = 'lift';
    timer = 0;
    sound?.play(caught ? 'good' : 'bad');
    world.burst?.('effector', caught);
  }

  function finish() {
    if (caught) {
      message.textContent = `Cargo attrapé et amarré !${gain(ctx, 3)}`;
      world.celebrate?.('claw');
      if (!won) {
        won = true;
        ctx.store.setClaw();
        onWin(clock < 8 ? 3 : 2);
      }
      cargo = -Math.sign(cargo || 1) * 0.4;
      caught = false;
    } else {
      message.textContent = 'Raté de peu ! Attends que la pince soit pile au-dessus.';
    }
    phase = 'sweep';
    main.disabled = false;
  }

  box.activate = () => {
    show();
    motion.start();
  };
  box.deactivate = () => {
    motion.stop();
    if (phase !== 'sweep') {
      phase = 'sweep';
      clawY = TOP;
      caught = false;
      main.disabled = false;
    }
  };
  fill(main);
  return box;
}

// 5. Protocole lunaire : le seul vrai choix de mission. Le croupier donne ses cotes (calcul
// bayésien sur toute la partie) ; un appui pose le jeton, la base lunaire lira ce choix.
export function protocol(onWin, world, ctx) {
  const { data, store, sound } = ctx;
  const { box, message, fill } = frame('Pose ton jeton sur le protocole radio que la base lunaire testera. Le croupier te donne ses cotes.');
  const namib = element('p', '', 'iss-namib');
  const advice = element('p', '', 'iss-croupier');
  const table = element('div', '', 'iss-cases');

  function render() {
    const radio = ctx.namib();
    namib.textContent = radio.status === 'received'
      ? `📻 Namib : signal radio reçu${radio.simulated ? ' (simulé)' : ''}.`
      : `📻 Namib : pas de signal enregistré${radio.simulated ? ' (simulé)' : ''}.`;
    const state = store.get();
    const picked = state.protocol?.id ?? null;
    const odds = protocolOdds(data, { namib: radio.status, answers: state.answers, power: state.power, claw: state.claw });
    const best = odds.list.find((item) => item.id === odds.best);
    advice.textContent = `🤵 « Ici, je ne bluffe pas : je parie sur ${data.protocols[best.id].label}. »`;
    table.replaceChildren(...odds.list.map((item) => {
      const option = action('', () => pick(item.id), 'iss-case');
      option.classList.toggle('is-on', item.id === picked);
      option.setAttribute('aria-pressed', String(item.id === picked));
      option.append(
        element('b', `${item.id === picked ? '🪙 ' : ''}${data.protocols[item.id].label}`),
        element('strong', `${percent(item.p)} de chances selon le croupier`),
        element('span', data.protocols[item.id].check),
      );
      return option;
    }));
    world.table?.({ odds: odds.list.map((item) => ({ id: item.id, p: item.p })), picked, confirmed: picked });
  }

  function pick(id) {
    const written = ctx.writeProtocol(id);
    store.chooseProtocol(id, written);
    sound?.play('coin');
    world.croupier?.('deal');
    world.burst?.(`case-${id}`, true);
    message.textContent = written
      ? `Les jeux sont faits : la base lunaire testera « ${data.protocols[id].label} ». Tu peux encore changer d’avis.`
      : 'Choix gardé pour cette partie, mais la sauvegarde du navigateur est indisponible : la Lune ne pourra pas le relire.';
    render();
    if (!store.get().done.protocol) onWin(3);
  }

  box.activate = render;
  render();
  fill(namib, advice, table);
  return box;
}
