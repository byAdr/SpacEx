// Valeurs aléatoires du niveau Lune, toujours cohérentes avec les consignes affichées.
// Même générateur que le camp : « ?seed=1234 » rejoue exactement la même partie.
export { createRandom, seedFrom } from '../camp/scenario.js';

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

// Antenne : la Terre est basse sur l'horizon du pôle sud, dans une direction tirée au hasard.
export function earthSetup(random) {
  return { earth: random.int(-50, 50), start: random.int(0, 1) ? 80 : -80 };
}

// Échantillons : cinq roches, au moins une de chaque sorte.
export const ROCK_TYPES = {
  basalt: { label: 'Basalte', origin: 'mers lunaires', tone: 'sombre', color: '#4a505e' },
  anorthosite: { label: 'Anorthosite', origin: 'hautes terres', tone: 'claire', color: '#e4e7ef' },
};
const ROCK_SPOTS = [[-3.8, 3.6], [-1.6, 4.4], [4.6, 3.8], [5.6, 0.4], [-5.6, -0.6], [0.6, 4.8], [3.2, 4.9]];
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
