// Valeurs aléatoires du casino orbital, toujours cohérentes avec les consignes affichées.
// « ?seed=1234 » rejoue exactement la même partie ; même générateur que le Namib et la Lune.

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
  };
}

export function seedFrom(search = '') {
  const asked = new URLSearchParams(search).get('seed');
  if (asked && /^[\w-]{1,32}$/.test(asked)) return asked;
  return String(Math.floor(1000 + Math.random() * 9000));
}

const decimal = (value, digits = 1) => value.toFixed(digits).replace('.', ',');

// Bandit manchot : chaque rouleau est l'angle d'une aile solaire. Vitesse propre à chaque rouleau
// (en symboles par seconde). Un seul bouton : « Jouer », puis « Stop » arrête les rouleaux un par un.
export const SYMBOLS = 6;
export function slotSetup(random) {
  return {
    speeds: [random.int(16, 20) / 10, random.int(21, 25) / 10, random.int(26, 30) / 10],
    starts: [random.next() * SYMBOLS, random.next() * SYMBOLS, random.next() * SYMBOLS],
  };
}
// Symbole sous la ligne de paiement pour une position de rouleau (en symboles).
export const reelSymbol = (position) => ((Math.round(position) % SYMBOLS) + SYMBOLS) % SYMBOLS;
export const slotPower = (symbols, sun = 0) => Math.round((symbols.filter((symbol) => symbol === sun).length / symbols.length) * 100);

// Roulette : en apesanteur, la bille ne tombe pas. La rotation du cylindre la plaque au bord avec
// une « gravité » g = ω²·r. La vitesse du lancer est tirée par la graine.
export const g0 = 9.81;
export const rouletteSetup = (random) => ({ rpm: random.int(24, 32) });
// Gravité artificielle (en g) pour une vitesse en tours par minute et un rayon en mètres.
export function spinGravity(rpm, radius) {
  const omega = (rpm * 2 * Math.PI) / 60;
  return (omega * omega * radius) / g0;
}
export const formatG = (value) => `${decimal(value, 2)} g`;
export function sectorColor(index, greens = [0, 6]) {
  if (greens.includes(index)) return 'vert';
  return index % 2 === 0 ? 'rouge' : 'noir';
}
// Probabilité de chaque mise et espérance de gain, pour expliquer pourquoi la banque gagne.
export function betOdds(color, { sectors, greens, payout }) {
  const count = color === 'vert' ? greens.length : (sectors - greens.length) / 2;
  const p = count / sectors;
  return { p, count, expected: p * payout[color] - 1 };
}

// Pince Canadarm, comme une machine à pince : la pince va et vient toute seule au-dessus du cargo
// qui dérive. Un seul bouton : « Attraper » la fait descendre. Coordonnées du plan entre -1 et 1.
export const CLAW_RANGE = 0.6;
export const CAPTURE_RADIUS = 0.12;
export function clawSetup(random) {
  return {
    cargo: (random.int(0, 50) / 100) * (random.chance(0.5) ? 1 : -1),
    drift: (random.int(8, 14) / 100) * (random.chance(0.5) ? 1 : -1),
    sweep: random.int(10, 14) / 10,
  };
}
// Position de la pince après t secondes de va-et-vient.
export const clawSweep = (t, sweep) => CLAW_RANGE * Math.sin(t * sweep);
// Le cargo glisse de gauche à droite et rebondit sur les bords du cadre.
export function cargoStep(x, drift, dt, bound = CLAW_RANGE) {
  const next = x + drift * dt;
  if (Math.abs(next) > bound) return { x: Math.sign(next) * bound, drift: -drift };
  return { x: next, drift };
}
export const clawHit = (clawX, cargoX) => Math.abs(clawX - cargoX) <= CAPTURE_RADIUS;
