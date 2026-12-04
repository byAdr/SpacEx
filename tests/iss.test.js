import { describe, expect, it } from 'vitest';
import data from '../src/data/iss.json';
import {
  bluffProbability, cardTokens, chooseIncident, dealCard, explain, levelFor, mastery, oddsLabel, protocolOdds, updateMastery,
} from '../src/mission/croupier.js';
import { createIssStore, jackpotReady, namibRadio, readShared, SHARED_KEY, writeProtocol } from '../src/mission/issStore.js';
import {
  betOdds, cargoStep, CLAW_RANGE, clawHit, clawSetup, clawSweep, createRandom, reelSymbol, rouletteSetup, sectorColor, slotPower, slotSetup, spinGravity,
} from '../src/features/iss/scenario.js';

const i0 = (seed) => seed.length * 0.37;
const seeds = Array.from({ length: 200 }, (_, i) => `iss-${i}`);

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), values };
}

describe('données des incidents', () => {
  it('chaque incident a deux situations, deux bonnes réponses, des pièges de niveau 1 à 3 et un protocole valide', () => {
    for (const incident of data.incidents) {
      expect(incident.situations.length).toBeGreaterThanOrEqual(2);
      expect(incident.good.length).toBeGreaterThanOrEqual(2);
      expect(incident.traps.filter((trap) => trap.level === 1).length).toBeGreaterThanOrEqual(2);
      expect(incident.traps.some((trap) => trap.level === 2)).toBe(true);
      expect(incident.traps.some((trap) => trap.level === 3)).toBe(true);
      expect(data.protocols[incident.supports]).toBeTruthy();
      expect(data.topics[incident.topic]).toBeTruthy();
      incident.traps.forEach((trap) => expect(data.mistakes[trap.mistake]).toBeTruthy());
    }
  });
});

describe('croupier : traçage bayésien des connaissances', () => {
  it('une bonne réponse fait monter la maîtrise, une erreur la fait baisser', () => {
    expect(updateMastery(0.5, true)).toBeGreaterThan(0.5);
    expect(updateMastery(0.5, false)).toBeLessThan(0.5);
    expect(updateMastery(0.99, true)).toBeLessThanOrEqual(1);
    expect(updateMastery(0, false)).toBeGreaterThanOrEqual(0);
  });

  it('commence à la maîtrise de départ et choisit un niveau cohérent', () => {
    expect(mastery({}, 'eva')).toBe(0.3);
    expect(levelFor(0.3)).toBe(1);
    expect(levelFor(0.6)).toBe(2);
    expect(levelFor(0.9)).toBe(3);
  });

  it('va chercher le thème le moins maîtrisé', () => {
    const knowledge = Object.fromEntries(Object.keys(data.topics).map((topic) => [topic, 0.9]));
    knowledge.debris = 0.1;
    const seen = Object.fromEntries(data.incidents.map((incident) => [incident.id, 1]));
    for (const seed of seeds.slice(0, 30)) {
      const { incident, reason } = chooseIncident(data, { knowledge, seen }, createRandom(seed));
      expect(incident.topic).toBe('debris');
      expect(reason).toContain('10 %');
    }
  });

  it('ne rejoue pas deux fois de suite le même incident', () => {
    for (const seed of seeds) {
      const { incident } = chooseIncident(data, { last: 'debris' }, createRandom(seed));
      expect(incident.id).not.toBe('debris');
    }
  });
});

describe('croupier : cartes générées par règles', () => {
  it('donne toujours trois choix, une seule bonne réponse et un conseil qui pointe un vrai choix', () => {
    for (const seed of seeds) {
      const card = dealCard(data, { knowledge: {}, seen: {} }, createRandom(seed));
      expect(card.choices).toHaveLength(3);
      expect(card.choices.filter((choice) => choice.correct)).toHaveLength(1);
      expect(card.choices.map((choice) => choice.letter)).toEqual(['A', 'B', 'C']);
      expect(card.situation).not.toMatch(/[{}]/);
      const hinted = card.choices.find((choice) => choice.letter === card.hint);
      expect(hinted.correct).toBe(!card.bluff);
    }
  });

  it('adapte la difficulté : pièges grossiers pour débuter, pièges fins pour un joueur à l’aise', () => {
    const easy = dealCard(data, { knowledge: {} }, createRandom('a'));
    expect(easy.level).toBe(1);
    expect(easy.choices.filter((choice) => !choice.correct).every((choice) => choice.level === 1)).toBe(true);
    const knowledge = Object.fromEntries(Object.keys(data.topics).map((topic) => [topic, 0.9]));
    const hard = dealCard(data, { knowledge }, createRandom('a'));
    expect(hard.level).toBe(3);
    expect(hard.choices.filter((choice) => !choice.correct).map((choice) => choice.level).sort()).toEqual([2, 3]);
  });

  it('bluffe plus souvent face à un joueur qui maîtrise', () => {
    expect(bluffProbability(0.9)).toBeGreaterThan(bluffProbability(0.2));
    const count = (value) => seeds.filter((seed) => dealCard(data, { knowledge: Object.fromEntries(Object.keys(data.topics).map((t) => [t, value])) }, createRandom(seed)).bluff).length;
    expect(count(0.95)).toBeGreaterThan(count(0.05));
  });

  it('rejoue la même carte avec la même graine', () => {
    expect(dealCard(data, {}, createRandom('777'))).toEqual(dealCard(data, {}, createRandom('777')));
  });

  it('explique selon la réponse choisie et met à jour la maîtrise', () => {
    const card = dealCard(data, { knowledge: {} }, createRandom('explique'));
    const good = card.choices.find((choice) => choice.correct);
    const wrong = card.choices.find((choice) => !choice.correct);
    const win = explain(data, card, good.letter);
    expect(win.correct).toBe(true);
    expect(win.mastery).toBeGreaterThan(card.mastery);
    const lose = explain(data, card, wrong.letter);
    expect(lose.correct).toBe(false);
    expect(lose.text).toContain(wrong.why);
    expect(lose.text).toContain(`La bonne réponse était ${good.letter}`);
    expect(lose.mastery).toBeLessThan(win.mastery);
  });

  it('compte les jetons d’une carte', () => {
    expect(cardTokens(true, false)).toBe(2);
    expect(cardTokens(true, true)).toBe(3);
    expect(cardTokens(false, true)).toBe(0);
  });
});

describe('croupier : cotes bayésiennes du protocole', () => {
  it('les probabilités font 1 et le test du Namib reçu favorise le double canal', () => {
    const odds = protocolOdds(data, { namib: 'received', power: 100 });
    expect(odds.list.reduce((sum, item) => sum + item.p, 0)).toBeCloseTo(1);
    expect(odds.best).toBe('double-canal');
  });

  it('sans test du Namib, la balise automatique prend l’avantage', () => {
    expect(protocolOdds(data, { namib: 'absent', power: 40 }).best).toBe('balise-auto');
  });

  it('les cartes de débris et la pince font monter le relais orbital', () => {
    const answers = [{ incident: 'debris', correct: true }, { incident: 'soyouz-fuite', correct: true }];
    const odds = protocolOdds(data, { namib: 'received', answers, claw: true });
    expect(odds.best).toBe('relais-orbital');
    expect(odds.list.find((item) => item.id === 'relais-orbital').reasons.length).toBeGreaterThanOrEqual(3);
  });

  it('écrit les cotes comme sur un tapis de jeu', () => {
    expect(oddsLabel(0.25)).toBe('3 contre 1');
    expect(oddsLabel(0.5)).toBe('1 contre 1');
    expect(oddsLabel(0.6)).toBe('1,5 pour 1');
  });
});

describe('sauvegarde de l’ISS et contrat avec la Lune', () => {
  it('écrit lunarProtocol { id, at } sans toucher au reste de l’état partagé', () => {
    const camp = { version: 3, radioTest: 'received', journal: [{ id: 'radio-test', at: 5 }] };
    const storage = memoryStorage({ [SHARED_KEY]: JSON.stringify(camp) });
    expect(writeProtocol(storage, data, 'balise-auto', () => 42)).toBe(true);
    expect(readShared(storage)).toEqual({ ...camp, lunarProtocol: { id: 'balise-auto', at: 42 } });
  });

  it('refuse un protocole inconnu', () => {
    const storage = memoryStorage();
    expect(writeProtocol(storage, data, 'balise-automatique')).toBe(false);
    expect(writeProtocol(storage, data, '<script>')).toBe(false);
    expect(storage.values.size).toBe(0);
  });

  it('lit le test radio du Namib et accepte une simulation par l’adresse', () => {
    expect(namibRadio(null).status).toBe('absent');
    expect(namibRadio({ radioTest: null }).status).toBe('pending');
    expect(namibRadio({ radioTest: 'received', journal: [{ id: 'radio-test', at: 9 }] })).toEqual({ status: 'received', at: 9 });
    expect(namibRadio(null, '?radio=recu')).toMatchObject({ status: 'received', simulated: true });
  });

  it('garde des jetons positifs et dépanne le joueur à zéro', () => {
    const store = createIssStore(data, { storage: memoryStorage() });
    expect(store.get().tokens).toBe(data.startTokens);
    expect(store.addTokens(-50)).toEqual({ tokens: data.rescueTokens, rescued: true });
    expect(store.pay(99)).toBe(false);
  });

  it('déclenche le jackpot quand les cinq machines sont faites', () => {
    const store = createIssStore(data, { storage: memoryStorage() });
    data.machines.slice(0, 4).forEach((machine) => store.complete(machine.id, 2));
    expect(jackpotReady(data, store.get())).toBe(false);
    store.complete('protocol');
    expect(jackpotReady(data, store.get())).toBe(true);
    expect(store.hitJackpot()).toBe(true);
    expect(store.hitJackpot()).toBe(false);
  });

  it('reprend une partie sauvegardée et recommence proprement', () => {
    const storage = memoryStorage();
    const store = createIssStore(data, { storage });
    store.useSeed('1234', '9999');
    store.addTokens(5);
    const again = createIssStore(data, { storage });
    expect(again.get()).toMatchObject({ seed: '1234', tokens: data.startTokens + 5 });
    again.reset();
    expect(again.get().tokens).toBe(data.startTokens);
  });
});

describe('machines : tirages cohérents', () => {
  it('bandit manchot : trois vitesses croissantes et une puissance par soleils alignés', () => {
    for (const seed of seeds) {
      const { speeds } = slotSetup(createRandom(seed));
      expect(speeds[0]).toBeLessThan(speeds[1]);
      expect(speeds[1]).toBeLessThan(speeds[2]);
    }
    expect(reelSymbol(5.6)).toBe(0);
    expect(reelSymbol(-0.4)).toBe(0);
    expect(slotPower([0, 0, 3])).toBe(67);
  });

  it('roulette : la vitesse tirée plaque la bille et g = ω²r', () => {
    for (const seed of seeds) {
      const { rpm } = rouletteSetup(createRandom(seed));
      const g = spinGravity(rpm, data.roulette.radius);
      expect(g).toBeGreaterThan(0.25);
      expect(g).toBeLessThan(0.6);
    }
    expect(spinGravity(60 / (2 * Math.PI), 9.81)).toBeCloseTo(1);
    expect(sectorColor(0)).toBe('vert');
    expect(sectorColor(3)).toBe('noir');
    const red = betOdds('rouge', data.roulette);
    const green = betOdds('vert', data.roulette);
    expect(red.p).toBeCloseTo(5 / 12);
    expect(red.expected).toBeLessThan(0);
    expect(green.expected).toBeCloseTo(red.expected);
  });

  it('pince : le cargo reste sous la pince et la capture demande d’être bien placé', () => {
    for (const seed of seeds.slice(0, 40)) {
      const setup = clawSetup(createRandom(seed));
      let { cargo: x, drift } = setup;
      for (let i = 0; i < 600; i += 1) ({ x, drift } = cargoStep(x, drift, 0.1));
      expect(Math.abs(x)).toBeLessThanOrEqual(CLAW_RANGE);
      expect(Math.abs(clawSweep(i0(seed), setup.sweep))).toBeLessThanOrEqual(CLAW_RANGE);
    }
    expect(clawHit(0.3, 0.38)).toBe(true);
    expect(clawHit(0.3, 0.5)).toBe(false);
  });
});
