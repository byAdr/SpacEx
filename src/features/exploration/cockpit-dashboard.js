import { checkpoints, fetchNamibWeather, namibDay, namibTime, weatherAlert, weatherRefresh, weatherValue } from './cockpit-weather.js';

const legDuration = 45000;
const coordinates = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 });

function raidPosition(elapsed) {
  const progress = Math.min(2, elapsed / legDuration);
  const leg = Math.min(1, Math.floor(progress));
  const fraction = progress - leg;
  const start = checkpoints[leg];
  const end = checkpoints[leg + 1];
  const lat = start.lat + (end.lat - start.lat) * fraction;
  const lon = start.lon + (end.lon - start.lon) * fraction;
  const here = progress >= 2 ? checkpoints[2].name
    : fraction > .015 ? start.name + ' → ' + end.name : start.name;
  return {
    here, coordinates: coordinates.format(-lat) + '° S · ' + coordinates.format(lon) + '° E',
    next: progress >= 2 ? 'Parcours terminé' : end.name,
    progress, weatherPoint: Math.round(progress),
  };
}

function earthPanels(position, weather, waiting) {
  const station = checkpoints[position.weatherPoint].name;
  const alert = weatherAlert(weather);
  const meteorology = weather?.current;
  return [
    {
      title: 'Météo du Namib',
      summary: ['Météo', meteorology ? [
        weatherValue(meteorology.temperature_2m, '°C'),
        weatherValue(meteorology.relative_humidity_2m, '%'),
        weatherValue(meteorology.wind_speed_10m, 'km/h'),
      ].join(' · ') : waiting ? 'Chargement…' : 'Indisponible'],
      rows: meteorology ? [
        ['Température', weatherValue(meteorology.temperature_2m, '°C')],
        ['Humidité', weatherValue(meteorology.relative_humidity_2m, '%')],
        ['Vent', weatherValue(meteorology.wind_speed_10m, 'km/h')],
      ] : [['Conditions', waiting ? 'Chargement…' : 'Indisponibles']],
      note: weather ? 'Open-Meteo · ' + namibTime(meteorology.time) + ' (Namib)' : station,
      detail: station,
    },
    {
      title: 'Navigation du raid',
      summary: ['Étape suivante', position.next],
      rows: [['Position', position.here], ['GPS simulé', position.coordinates], ['Prochaine étape', position.next]],
      route: { progress: position.progress, names: ['Sesriem', 'Dune 45', 'Sossusvlei'] },
      note: 'Scénario simulé · Tracé schématique',
    },
    {
      title: 'Prévisions du raid',
      summary: ['Prévisions', weather?.days.length
        ? weatherValue(weather.days[0].low, '°C') + ' à ' + weatherValue(weather.days[0].high, '°C')
        : waiting ? 'Chargement…' : 'Indisponibles'],
      rows: weather?.days.length ? weather.days.map(({ time, low, high }) => [
        namibDay(time), weatherValue(low, '°C') + ' / ' + weatherValue(high, '°C'),
      ]) : [['Min. / max.', waiting ? 'Chargement…' : 'Indisponibles']],
      note: alert || (weather ? 'Open-Meteo · Min. et max. quotidiens' : 'Open-Meteo'),
      detail: weather?.hours.map(({ time, temperature }) => (
        namibTime(time) + ' · ' + weatherValue(temperature, '°C')
      )).join('  /  '),
      alert: Boolean(alert),
    },
  ];
}

function renderPanels(container, panels) {
  for (const [index, panel] of panels.entries()) {
    const card = container.children[index];
    card.querySelector('h3, h4').textContent = panel.title;
    const rows = panel.rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      return [term, definition];
    });
    card.querySelector('dl').replaceChildren(...rows);
    card.querySelector('[data-panel-note]').textContent = panel.note || '';
    const detail = card.querySelector('[data-panel-detail]');
    if (detail) detail.textContent = panel.detail || panel.route?.names.join(' → ') || '';
    card.toggleAttribute('data-alert', Boolean(panel.alert));
  }
}

export function startCockpitDashboard(root, target) {
  const cards = root.querySelector('[data-cockpit-panels]');
  const summary = root.querySelector('[data-cockpit-summary]');
  const holograms = root.querySelector('[data-cockpit-holograms]');
  const raidButton = root.querySelector('[data-raid-track]');
  const raidAlert = root.querySelector('[data-raid-alert]');
  root.querySelector('[data-weather-credit]').hidden = target.model !== 'earth';
  const earth = target.model === 'earth';
  const active = new AbortController();
  let flight = {};
  let weather;
  let requestedPoint;
  let requestedAt = 0;
  let weatherRequest;
  let weatherWaiting = false;
  let position = raidPosition(0);
  let elapsed = 0;
  let running = false;
  let lastTick;
  let display;

  raidButton.hidden = !earth;
  raidButton.textContent = 'Démarrer le suivi simulé';
  raidAlert.textContent = '';
  raidAlert.hidden = true;

  function render() {
    const panels = earth ? earthPanels(position, weather, weatherWaiting) : [
      {
        title: 'Environnement',
        summary: ['Environnement', target.docking ? 'Orbite terrestre' : 'Surface lunaire'],
        rows: [[target.heading, target.docking ? 'Orbite terrestre' : 'Surface lunaire'], ['Météo locale', 'Non applicable']],
        note: 'Données de mission simulées',
      },
      {
        title: 'Navigation',
        summary: ['Destination', target.heading],
        rows: [['Destination', target.heading], ['Arrivée', target.site], ['État', flight.state || 'Saut terminé']],
        note: 'Trajectoire simulée',
      },
      {
        title: 'Télémétrie',
        summary: ['État', flight.state || 'Saut terminé'],
        rows: [[target.docking ? 'Distance du sas' : 'Altitude', flight.distance || '—'],
          ['Vitesse', flight.speed || '—'], ['Carburant', flight.fuel || '—']],
        note: 'Instruments de vol simulés',
      },
    ];
    const signature = JSON.stringify(panels);
    if (signature === display) return;
    display = signature;
    renderPanels(cards, panels);
    renderPanels(holograms, panels);
    for (const [index, panel] of panels.entries()) {
      if (!summary.children[index]) {
        const row = document.createElement('div');
        row.append(document.createElement('dt'), document.createElement('dd'));
        summary.append(row);
      }
      const [term, definition] = summary.children[index].children;
      term.textContent = panel.summary[0];
      definition.textContent = panel.summary[1];
    }
    const alert = earth && weatherAlert(weather);
    if (raidAlert.textContent !== (alert || '')) raidAlert.textContent = alert || '';
    raidAlert.hidden = !alert;
  }

  function refreshWeather() {
    if (document.hidden) return;
    const point = position.weatherPoint;
    if (point === requestedPoint && Date.now() - requestedAt < weatherRefresh) return;
    weatherRequest?.abort();
    weatherRequest = new AbortController();
    const request = weatherRequest;
    if (point !== requestedPoint) weather = undefined;
    requestedPoint = point;
    requestedAt = Date.now();
    weatherWaiting = true;
    render();
    fetchNamibWeather(point, request.signal).then((data) => {
      if (!request.signal.aborted) weather = data;
    }).catch(() => {
      if (!request.signal.aborted) weather = undefined;
    }).finally(() => {
      if (request.signal.aborted) return;
      weatherWaiting = false;
      render();
    });
  }

  function tick() {
    if (document.hidden) return;
    const now = performance.now();
    if (running) {
      elapsed += lastTick === undefined ? 0 : now - lastTick;
      position = raidPosition(elapsed);
      if (position.progress === 2) {
        running = false;
        raidButton.textContent = 'Relancer le suivi simulé';
      }
    }
    lastTick = now;
    refreshWeather();
    render();
  }

  raidButton.addEventListener('click', () => {
    if (running) {
      running = false;
      raidButton.textContent = 'Reprendre le suivi simulé';
      return;
    }
    if (position.progress === 2) elapsed = 0;
    running = true;
    lastTick = performance.now();
    raidButton.textContent = 'Mettre le suivi en pause';
    tick();
  }, { signal: active.signal });

  let timer;
  if (earth) {
    timer = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', () => {
      lastTick = undefined;
      tick();
    }, { signal: active.signal });
    tick();
  } else render();

  return {
    setFlight(values) {
      if (earth) return;
      flight = values;
      render();
    },
    dispose() {
      active.abort();
      clearInterval(timer);
      weatherRequest?.abort();
    },
  };
}
