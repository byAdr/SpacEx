import { expect, it } from 'vitest';
import data from '../src/data/camp.json';
import { departureBlockers } from '../src/mission/departure.js';
import { createStore } from '../src/mission/store.js';

function prepare(store) {
  data.items.forEach((item) => store.fixItem(item.id));
  store.testRadio();
}

it('bloque le départ puis l’autorise après correction', () => {
  const store = createStore(data);
  expect(store.depart()).toBe(false);
  expect(store.hasDeparted()).toBe(false);
  prepare(store);
  expect(departureBlockers(data, store.get())).toEqual([]);
  expect(store.depart()).toBe(true);
});

it('retrouve le Namib terminé après rechargement et efface cet état à la réinitialisation', () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const camp = createStore(data, { storage });
  prepare(camp);
  expect(camp.depart()).toBe(true);
  const resumed = createStore(data, { storage });
  expect(resumed.hasDeparted()).toBe(true);
  resumed.reset();
  expect(createStore(data, { storage }).hasDeparted()).toBe(false);
});

it('refuse le test radio tant que la batterie est faible', () => {
  const store = createStore(data);
  store.checkItem('radio');
  expect(store.testRadio()).toBe(false);
});

it('crée une nouvelle échéance pour une tâche répétitive', () => {
  let time = 0;
  const store = createStore(data, { now: () => time });
  time = 1000;
  store.completeTask('health');
  expect(store.get().tasks.health).toMatchObject({ occurrence: 2, dueAt: 1000 + 12 * 3600000 });
});

it('garde la session en mémoire si le stockage échoue', () => {
  const broken = { getItem: () => null, setItem: () => { throw new Error('plein'); } };
  const store = createStore(data, { storage: broken });
  store.checkItem('water');
  expect(store.isPersistent()).toBe(false);
  expect(store.get().items.water.checked).toBe(true);
});
