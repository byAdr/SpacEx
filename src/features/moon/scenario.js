// Valeurs aléatoires du niveau Lune, toujours cohérentes avec les consignes affichées.
// « ?seed=1234 » dans l'adresse rejoue exactement la même partie (démo, tests) ; sans graine,
// chaque visite tire une nouvelle partie. Même générateur que le camp du Namib.

// Générateur pseudo-aléatoire mulberry32 : même graine, même suite de nombres.
export function createRandom(seed) {
  let state = 0;
  for (const char of String(seed)) state = (Math.imul(state ^ char.charCodeAt(0), 2654435761) >>> 0);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (probability) => next() < probability,
    // Nombre à une décimale, écrit à la française (37,1).
    decimal: (min, max) => (int(Math.round(min * 10), Math.round(max * 10)) / 10).toFixed(1).replace('.', ','),
  };
}

export function seedFrom(search = '') {
  const asked = new URLSearchParams(search).get('seed');
  if (asked && /^[\w-]{1,32}$/.test(asked)) return asked;
  return String(Math.floor(1000 + Math.random() * 9000));
}

// Combinaison : une fois sur deux environ, un joint fuit après la mise en pression.
export const SUIT_LEAKS = [
  { id: 'glove-left', label: 'Gant gauche' },
  { id: 'glove-right', label: 'Gant droit' },
  { id: 'helmet', label: 'Joint du casque' },
];
export function suitLeak(random) {
  return random.chance(0.5) ? random.pick(SUIT_LEAKS).id : null;
}

// Panneau solaire : direction du Soleil (en degrés autour de la base) et orientation de départ du panneau.
// Le panneau démarre toujours loin du Soleil (au moins 70°) : il y a toujours quelque chose à tourner.
export function solarSetup(random) {
  const sun = random.int(-60, 60);
  const offset = random.int(70, 130) * (random.chance(0.5) ? 1 : -1);
  return { sun, start: sun + offset };
}

// Rendement d'un panneau vertical face à un Soleil rasant : cosinus de l'écart d'angle.
export function solarOutput(panel, sun) {
  const gap = ((((panel - sun) % 360) + 540) % 360) - 180;
  return Math.max(0, Math.round(Math.cos((gap * Math.PI) / 180) * 100));
}

// Habitat : six points de la coque, un seul fuit.
export const HULL_POINTS = 6;
export const leakPoint = (random) => random.int(0, HULL_POINTS - 1);

// Serre : cinq points du dôme ; une micrométéorite en perce un, parfois deux (jamais le même).
export const DOME_POINTS = 5;
export function meteorSetup(random) {
  const first = random.int(0, DOME_POINTS - 1);
  if (!random.chance(0.4)) return { holes: [first] };
  let second = random.int(0, DOME_POINTS - 2);
  if (second >= first) second += 1;
  return { holes: [first, second] };
}

// Antenne : la Terre est basse sur l'horizon du pôle sud, dans une direction tirée au hasard.
export function earthSetup(random) {
  return { earth: random.int(-50, 50), start: random.int(0, 1) ? 80 : -80 };
}

// Échantillons : cinq roches, au moins une de chaque sorte.
export const ROCK_TYPES = {
  basalt: { label: 'Basalte', origin: 'mers lunaires', tone: 'sombre', color: '#4a505e' },
  anorthosite: { label: 'Anorthosite', origin: 'hautes terres', tone: 'claire', color: '#e4e7ef' },
};
export const ROCK_SPOTS = [[-3.8, 3.6], [-1.6, 4.6], [4.6, 3.8], [5.8, 0.6], [-6.4, 0.6], [0.4, 5.2], [3.4, 5.3]];
export function rocks(random) {
  const types = Array.from({ length: 5 }, () => (random.chance(0.5) ? 'basalt' : 'anorthosite'));
  if (types.every((type) => type === 'basalt')) types[random.int(0, 4)] = 'anorthosite';
  if (types.every((type) => type === 'anorthosite')) types[random.int(0, 4)] = 'basalt';
  const spots = [...ROCK_SPOTS];
  return types.map((type, index) => {
    const [x, z] = spots.splice(random.int(0, spots.length - 1), 1)[0];
    return { id: `rock-${index}`, type, x, z, turn: random.int(0, 359) };
  });
}

// Balise automatique : elle émet entre 2 et 6 s après la coupure de la radio.
export const beaconDelay = (random) => random.int(20, 60) / 10;

// Relais orbital : durée d'un passage du satellite et part de l'orbite où il est visible.
export function relaySetup(random) {
  return { period: random.int(9, 13), window: random.int(22, 30) / 100 };
}
