// Repères publiés par https://www.sossusvlei.org/attractions/.
export const checkpoints = [
  { name: 'Canyon de Sesriem', lat: -24.5192, lon: 15.7989 },
  { name: 'Dune 45', lat: -24.7296, lon: 15.4719 },
  { name: 'Sossusvlei', lat: -24.7398, lon: 15.2876 },
];

export const weatherRefresh = 15 * 60 * 1000;
const weatherCache = new Map();
const localTime = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Windhoek', hour: '2-digit', minute: '2-digit',
});
const localDay = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Windhoek', weekday: 'short',
});

export function namibTime(seconds) {
  return Number.isFinite(seconds) ? localTime.format(seconds * 1000) : '—';
}

export function namibDay(seconds) {
  return Number.isFinite(seconds) ? localDay.format(seconds * 1000) : '—';
}

export function weatherValue(value, unit) {
  return Number.isFinite(value) ? Math.round(value) + ' ' + unit : '—';
}

export async function fetchNamibWeather(index, signal) {
  const cached = weatherCache.get(index);
  if (cached && Date.now() - cached.received < weatherRefresh) return cached;

  const { lat, lon } = checkpoints[index];
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    timeformat: 'unixtime',
    timezone: 'Africa/Windhoek',
    forecast_days: '4',
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    hourly: 'temperature_2m,weather_code',
    daily: 'temperature_2m_min,temperature_2m_max',
  });
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]) });
  if (!response.ok) throw new Error('Données météo indisponibles');
  const { current, hourly, daily } = await response.json();
  if (!Number.isFinite(current?.time) || !Number.isFinite(current.temperature_2m)) {
    throw new Error('Conditions actuelles manquantes');
  }
  const hours = (hourly?.time ?? []).map((time, i) => ({
    time, temperature: hourly.temperature_2m?.[i], code: hourly.weather_code?.[i],
  })).filter(({ time }) => time > current.time && time <= current.time + 6 * 3600);
  const data = {
    current,
    hours,
    days: (daily?.time ?? []).map((time, i) => ({
      time, low: daily.temperature_2m_min?.[i], high: daily.temperature_2m_max?.[i],
    })),
    received: Date.now(),
  };
  if (!signal.aborted) weatherCache.set(index, data);
  return data;
}

export function weatherAlert(weather) {
  if (!weather) return null;
  const storm = (code) => [95, 96, 99].includes(code);
  if (storm(weather.current.weather_code)) return 'Orage modélisé. Vérifier les conditions du raid.';
  const expected = weather.hours.find(({ code }) => storm(code));
  if (expected) return 'Orage prévu vers ' + namibTime(expected.time) + '. Revoir le départ.';
  return null;
}
