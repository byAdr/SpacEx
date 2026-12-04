import { describe, expect, it } from 'vitest';
import data from '../src/data/moon.json';
import { launchBlockers, missionReport, namibRecord, resolveProtocol } from '../src/mission/lunar.js';
import { createMoonStore } from '../src/mission/moonStore.js';
import { createRandom, earthSetup, rocks, solarOutput, solarSetup, suitLeak } from '../src/features/moon/scenario.js';

const seeds = Array.from({ length: 200 }, (_, i) => `lune-${i}`);

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

describe('protocole venu de l’ISS', () => {
  it('prend d’abord l’option du site, puis l’état partagé, puis l’adresse', () => {
    const shared = { lunarProtocol: 'balise-auto' };
    expect(resolveProtocol(data, { option: 'relais-orbital', shared, search: '?protocole=double-canal' })).toMatchObject({ id: 'relais-orbital', source: 'site' });
    expect(resolveProtocol(data, { shared, search: '?protocole=double-canal' })).toMatchObject({ id: 'balise-auto', source: 'iss' });
    expect(resolveProtocol(data, { search: '?protocole=relais-orbital' })).toMatchObject({ id: 'relais-orbital', source: 'adresse' });
  });

  it('accepte un objet { id, at } écrit par l’ISS et garde son heure', () => {
    const protocol = resolveProtocol(data, { shared: { lunarProtocol: { id: 'relais-orbital', at: 1700000000000 } } });
    expect(protocol).toMatchObject({ id: 'relais-orbital', source: 'iss', at: 1700000000000 });
  });

  it('retombe sur le protocole par défaut et le dit', () => {
    expect(resolveProtocol(data, {})).toMatchObject({ id: 'double-canal', source: 'defaut' });
    expect(resolveProtocol(data, { option: 'inconnu', search: '?protocole=<script>' })).toMatchObject({ id: 'double-canal', source: 'defaut' });
  });
});

describe('bilan de mission', () => {
  it('retrouve le test radio du Namib dans l’état du camp', () => {
    expect(namibRecord(null).status).toBe('absent');
    expect(namibRecord({ radioTest: null, journal: [] }).status).toBe('pending');
    expect(namibRecord({ radioTest: 'received', journal: [{ id: 'radio-test', at: 5 }] })).toEqual({ status: 'received', at: 5 });
  });

  it('relie Namib, ISS et Lune en trois lignes', () => {
    const shared = { radioTest: 'received', journal: [], lunarProtocol: 'balise-auto' };
    const protocol = resolveProtocol(data, { shared });
    const report = missionReport({ shared, protocol, check: { ok: true, at: Date.now() } });
    expect(report.map((line) => line.step)).toEqual(['Namib', 'ISS', 'Lune']);
    expect(report.every((line) => line.ok)).toBe(true);
    expect(report[1].title).toContain('Balise automatique');
    expect(report[2].title).toBe(data.protocols['balise-auto'].check);
  });
});

describe('état du niveau Lune', () => {
  it('bloque le décollage tant qu’une activité manque, et note la vérification du protocole', () => {
    const store = createMoonStore(data, { storage: memoryStorage(), now: () => 42 });
    expect(launchBlockers(data, store.get())).toHaveLength(data.activities.length - 1);
    const protocol = resolveProtocol(data, {});
    data.activities.forEach((activity) => store.complete(activity.id, protocol));
    expect(launchBlockers(data, store.get())).toEqual([]);
    expect(store.get().protocolCheck).toEqual({ id: 'double-canal', ok: true, at: 42 });
    store.complete('protocol', protocol);
    expect(store.get().journal.filter((event) => event.id === 'lune:protocole')).toHaveLength(1);
  });

  it('reprend la partie sauvegardée et repart de zéro après « Recommencer »', () => {
    const storage = memoryStorage();
    createMoonStore(data, { storage }).complete('suit');
    const store = createMoonStore(data, { storage });
    expect(store.get().done.suit).toBe(true);
    store.reset();
    expect(createMoonStore(data, { storage }).get().done.suit).toBe(false);
  });
});

describe('tirage des valeurs lunaires', () => {
  it('rejoue la même partie avec la même graine', () => {
    expect(rocks(createRandom('7'))).toEqual(rocks(createRandom('7')));
    expect(solarSetup(createRandom('7'))).toEqual(solarSetup(createRandom('7')));
  });

  it('donne toujours au moins une roche de chaque sorte, à des places différentes', () => {
    for (const seed of seeds) {
      const list = rocks(createRandom(seed));
      expect(new Set(list.map((rock) => rock.type)).size).toBe(2);
      expect(new Set(list.map((rock) => `${rock.x},${rock.z}`)).size).toBe(list.length);
    }
  });

  it('place le panneau loin du Soleil au départ, et le rendement suit le cosinus', () => {
    for (const seed of seeds) {
      const { sun, start } = solarSetup(createRandom(seed));
      expect(solarOutput(start, sun)).toBeLessThan(35);
    }
    expect(solarOutput(10, 10)).toBe(100);
    expect(solarOutput(70, 10)).toBe(50);
    expect(solarOutput(190, 10)).toBe(0);
  });

  it('fait fuir la combinaison environ une fois sur deux, et vise une Terre devant la base', () => {
    const leaks = seeds.filter((seed) => suitLeak(createRandom(seed))).length;
    expect(leaks).toBeGreaterThan(70);
    expect(leaks).toBeLessThan(130);
    for (const seed of seeds) {
      const { earth } = earthSetup(createRandom(seed));
      expect(Math.abs(earth)).toBeLessThanOrEqual(50);
    }
  });
});

describe('décor lunaire', () => {
  it('tire le même paysage avec la même graine, sans toucher les zones de jeu', async () => {
    const { boulderSpots, craterField } = await import('../src/scene/moonDecor.js');
    const { createRandom } = await import('../src/features/moon/scenario.js');
    const clear = [[0, 0, 3], [3.6, -2.7, 1.8]];
    const a = craterField(createRandom('42:decor'), clear);
    const b = craterField(createRandom('42:decor'), clear);
    expect(a).toEqual(b);
    expect(craterField(createRandom('43:decor'), clear)).not.toEqual(a);
    for (const [x, z, radius] of a) for (const [cx, cz, room] of clear) expect(Math.hypot(x - cx, z - cz)).toBeGreaterThan(radius + room);
    const spots = boulderSpots(createRandom('42:decor'), clear);
    expect(spots.length).toBeGreaterThan(30);
    for (const spot of spots) for (const [cx, cz, room] of clear) expect(Math.hypot(spot.x - cx, spot.z - cz)).toBeGreaterThan(room);
  });
});

describe('micrométéorite', () => {
  it('perce un ou deux points différents du dôme, toujours le même tirage pour une graine', async () => {
    const { DOME_POINTS, meteorSetup } = await import('../src/features/moon/scenario.js');
    let doubles = 0;
    for (let seed = 0; seed < 200; seed += 1) {
      const { holes } = meteorSetup(createRandom(`${seed}:meteor`));
      expect(holes.length === 1 || holes.length === 2).toBe(true);
      holes.forEach((hole) => expect(hole >= 0 && hole < DOME_POINTS).toBe(true));
      if (holes.length === 2) {
        doubles += 1;
        expect(holes[0]).not.toBe(holes[1]);
      }
      expect(meteorSetup(createRandom(`${seed}:meteor`))).toEqual({ holes });
    }
    expect(doubles).toBeGreaterThan(40);
  });
});
