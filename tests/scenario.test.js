import { describe, expect, it } from 'vitest';
import data from '../src/data/camp.json';
import { itemProblem } from '../src/mission/departure.js';
import { createRandom, healthMeasures, perimeterReadings, seedFrom, survivalReadings, tuningTarget, withRandomStart } from '../src/features/camp/scenario.js';

const number = (text) => Number(text.match(/-?\d+(,\d+)?/)[0].replace(',', '.'));
const seeds = Array.from({ length: 200 }, (_, i) => `test-${i}`);

describe('tirage des valeurs', () => {
  it('rejoue exactement la même partie avec la même graine', () => {
    const a = createRandom('1234');
    const b = createRandom('1234');
    expect(healthMeasures(a)).toEqual(healthMeasures(b));
    expect(survivalReadings(a)).toEqual(survivalReadings(b));
    expect(healthMeasures(createRandom('1234'))).not.toEqual(healthMeasures(createRandom('4321')));
  });

  it('lit la graine dans l’adresse et refuse les valeurs bizarres', () => {
    expect(seedFrom('?seed=demo-jury')).toBe('demo-jury');
    expect(seedFrom('?seed=<script>')).toMatch(/^\d{4}$/);
  });

  it('donne des mesures de santé cohérentes avec les plages normales', () => {
    for (const seed of seeds) {
      const measures = healthMeasures(createRandom(seed));
      const [temp, pulse, hydra] = measures.map((measure) => number(measure.value));
      expect(temp >= 36.5 && temp <= 37.8).toBe(measures[0].normal);
      expect(pulse >= 55 && pulse <= 90).toBe(measures[1].normal);
      expect(hydra >= 70 && hydra <= 100).toBe(measures[2].normal);
      expect(measures.some((measure) => !measure.normal)).toBe(true);
      expect(measures.some((measure) => measure.normal)).toBe(true);
    }
  });

  it('donne des relevés de ronde cohérents avec leurs seuils', () => {
    for (const seed of seeds) {
      const random = createRandom(seed);
      const survival = survivalReadings(random);
      expect(number(survival[0][3]) < 12).toBe(survival[0][4]);
      expect(number(survival[4][3]) < 50).toBe(survival[4][4]);
      expect(survival.some((reading) => reading[4])).toBe(true);
      const perimeter = perimeterReadings(random);
      expect(perimeter.filter((reading) => ['cable', 'campfire'].includes(reading[0])).every((reading) => reading[4])).toBe(true);
      const target = tuningTarget(random);
      expect(target >= 20 && target <= 80 && target % 5 === 0).toBe(true);
    }
  });

  it('commence toujours avec un sac à régler : eau en gourdes de 2 L, radio à recharger', () => {
    for (const seed of seeds) {
      const start = withRandomStart(data, createRandom(seed));
      const water = start.items.find((item) => item.id === 'water');
      const radio = start.items.find((item) => item.id === 'radio');
      const phone = start.items.find((item) => item.id === 'phone');
      expect(water.quantity % 2).toBe(0);
      expect(itemProblem(water, { checked: true, quantity: water.quantity }, start.durationDays)).not.toBeNull();
      expect(itemProblem(radio, { checked: true, battery: radio.battery }, start.durationDays)).not.toBeNull();
      expect(itemProblem(phone, { checked: true, battery: phone.battery }, start.durationDays)).toBeNull();
    }
  });
});
