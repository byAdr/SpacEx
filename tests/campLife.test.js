import { expect, it } from 'vitest';
import { namibiaHour, nightFactor, skyColor } from '../src/scene/campLife.js';

it('lit l’heure de Namibie (UTC+2)', () => {
  expect(namibiaHour(new Date('2026-12-04T20:30:00Z'))).toBeCloseTo(22.5);
});

it('passe du jour à la nuit', () => {
  expect(nightFactor(12)).toBe(0);
  expect(nightFactor(23)).toBe(1);
  expect(nightFactor(19)).toBeGreaterThan(0);
  expect(nightFactor(19)).toBeLessThan(1);
});

it('donne un ciel sombre la nuit et clair le midi', () => {
  const night = skyColor(1);
  expect(night.r + night.g + night.b).toBeLessThan(0.5);
  expect(skyColor(12).getHexString()).toBe('f3d3a2');
});
