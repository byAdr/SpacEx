// Météo réelle du camp : Open-Meteo aux coordonnées de Sesriem (24° 29′ S, 15° 48′ E).
export const SESRIEM = { name: 'Sesriem', latitude: -24.487, longitude: 15.801 };

const URL_BASE = 'https://api.open-meteo.com/v1/forecast';
const LABELS = [
  [0, '☀️', 'Ciel dégagé'], [3, '⛅', 'Nuageux'], [48, '🌫️', 'Brouillard'],
  [67, '🌧️', 'Pluie'], [77, '🌨️', 'Neige'], [82, '🌦️', 'Averses'], [99, '⛈️', 'Orage'],
];

export function describe(code) {
  const [, icon, label] = LABELS.find(([max]) => code <= max) ?? LABELS[0];
  return { icon, label };
}

// Retourne null si la réponse n'a pas la forme attendue : les données externes sont validées.
export function parseForecast(json) {
  const current = json?.current;
  const daily = json?.daily;
  const numbers = [current?.temperature_2m, current?.wind_speed_10m, current?.relative_humidity_2m, daily?.temperature_2m_max?.[0]];
  if (!numbers.every(Number.isFinite) || typeof current.time !== 'string') return null;
  return {
    time: current.time,
    temperature: Math.round(current.temperature_2m),
    wind: Math.round(current.wind_speed_10m),
    humidity: Math.round(current.relative_humidity_2m),
    code: Number.isFinite(current.weather_code) ? current.weather_code : 0,
    direction: Number.isFinite(current.wind_direction_10m) ? Math.round(current.wind_direction_10m) : null,
    max: Math.round(daily.temperature_2m_max[0]),
    min: Number.isFinite(daily.temperature_2m_min?.[0]) ? Math.round(daily.temperature_2m_min[0]) : null,
  };
}

// Conseils concrets tirés de la prévision du jour.
export function advice(forecast) {
  const tips = [];
  if (forecast.max >= 35) tips.push(`Forte chaleur prévue (${forecast.max} °C) : l’eau est la priorité du sac.`);
  if (forecast.wind >= 30) tips.push(`Vent à ${forecast.wind} km/h : le sable va encrasser le panneau solaire plus vite.`);
  if (forecast.code >= 95) tips.push('Orage annoncé : repoussez le départ.');
  return tips;
}

export async function fetchForecast({ signal, timeout = 6000, fetcher = fetch } = {}) {
  const params = new URLSearchParams({
    latitude: SESRIEM.latitude,
    longitude: SESRIEM.longitude,
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'Africa/Windhoek',
    forecast_days: '1',
  });
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, timeout);
  try {
    const response = await fetcher(`${URL_BASE}?${params}`, { signal: controller.signal });
    if (!response.ok) return null;
    return parseForecast(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
