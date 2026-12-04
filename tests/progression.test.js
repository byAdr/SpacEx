import { expect, it } from 'vitest';
import data from '../src/data/camp.json';
import { createStore } from '../src/mission/store.js';
import { canEnterRoute } from '../src/mission/progression.js';

it('verrouille l’orbite lunaire et la base tant que le Namib n’est pas terminé', () => {
  const store = createStore(data);
  expect(canEnterRoute('#/lune', store.hasDeparted())).toBe(false);
  expect(canEnterRoute('#/base-lunaire', store.hasDeparted())).toBe(false);
  expect(canEnterRoute('#/espace', store.hasDeparted())).toBe(true);
  expect(canEnterRoute('#/camp', store.hasDeparted())).toBe(true);
  expect(canEnterRoute('#/iss', store.hasDeparted())).toBe(true);
  // Préparer le départ ne suffit pas : il faut terminer le niveau en partant.
  data.items.forEach((item) => store.fixItem(item.id));
  store.testRadio();
  expect(canEnterRoute('#/base-lunaire', store.hasDeparted())).toBe(false);
  expect(store.depart()).toBe(true);
  expect(canEnterRoute('#/lune', store.hasDeparted())).toBe(true);
  expect(canEnterRoute('#/base-lunaire', store.hasDeparted())).toBe(true);
});

it('conserve le déblocage après actualisation et reverrouille après une nouvelle partie', () => {
  const saved = new Map();
  const storage = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const store = createStore(data, { storage });
  data.items.forEach((item) => store.fixItem(item.id));
  store.testRadio();
  store.depart();
  const resumed = createStore(data, { storage });
  expect(canEnterRoute('#/base-lunaire', resumed.hasDeparted())).toBe(true);
  resumed.reset();
  expect(canEnterRoute('#/base-lunaire', resumed.hasDeparted())).toBe(false);
});
