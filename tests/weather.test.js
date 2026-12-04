import { expect, it } from 'vitest';
import { advice, fetchForecast, parseForecast } from '../src/features/camp/weather.js';

const sample = {
  current: { time: '2026-12-04T14:00', temperature_2m: 36.4, relative_humidity_2m: 9, wind_speed_10m: 31.2, weather_code: 0 },
  daily: { temperature_2m_max: [38.1], temperature_2m_min: [17.6] },
};

it('lit une prévision Open-Meteo valide', () => {
  expect(parseForecast(sample)).toMatchObject({ temperature: 36, max: 38, wind: 31, humidity: 9, time: '2026-12-04T14:00' });
});

it('rejette une réponse incomplète', () => {
  expect(parseForecast({ current: { temperature_2m: 'chaud' } })).toBeNull();
  expect(parseForecast(null)).toBeNull();
});

it('conseille selon la chaleur et le vent', () => {
  expect(advice(parseForecast(sample))).toHaveLength(2);
});

it('renvoie null quand le réseau échoue', async () => {
  const fetcher = () => Promise.reject(new Error('hors ligne'));
  expect(await fetchForecast({ fetcher })).toBeNull();
});
