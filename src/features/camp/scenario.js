// Valeurs des mini-jeux : tirées au hasard, mais toujours cohérentes avec les seuils affichés.
// Le tirage dépend d'une graine : « ?seed=1234 » dans l'adresse rejoue exactement la même partie
// (démo du jury, tests). Sans graine, chaque visite tire une nouvelle partie.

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

// Au moins une anomalie et au moins une valeur normale : la manche a toujours quelque chose à trouver.
function faults(random, count) {
  const flags = Array.from({ length: count }, () => random.chance(0.45));
  if (!flags.some(Boolean)) flags[random.int(0, count - 1)] = true;
  if (flags.every(Boolean)) flags[random.int(0, count - 1)] = false;
  return flags;
}

// Bilan de santé : valeur dans la plage normale, ou nettement en dehors.
export function healthMeasures(random) {
  const [temp, pulse, hydra] = faults(random, 3);
  return [
    {
      id: 'temp', icon: '🌡️', name: 'Température', range: 'de 36,5 à 37,8 °C', normal: !temp, at: 'tent-thermo', how: 'hold',
      value: `${temp ? (random.chance(0.7) ? random.decimal(38.3, 39.6) : random.decimal(35.0, 35.9)) : random.decimal(36.6, 37.6)} °C`,
    },
    {
      id: 'pulse', icon: '❤️', name: 'Pouls au repos', range: 'de 55 à 90 bpm', normal: !pulse, at: 'tent-heart', how: 'tap',
      value: `${pulse ? (random.chance(0.75) ? random.int(100, 128) : random.int(38, 48)) : random.int(58, 86)} bpm`,
    },
    {
      id: 'hydra', icon: '💧', name: 'Hydratation', range: 'de 70 à 100', normal: !hydra, at: 'tent-water', how: 'hold',
      value: `indice ${hydra ? random.int(40, 64) : random.int(72, 98)}`,
    },
  ];
}

// Ronde de survie : [point, icône, nom, relevé, anomalie ?].
export function survivalReadings(random) {
  const [barrel, bucket, shelter, bedroll, beacon] = faults(random, 5);
  return [
    ['barrel', '🛢️', 'Tonneau d’eau', `${barrel ? random.int(3, 10) : random.int(14, 30)} L restants (minimum 12 L)`, barrel],
    ['bucket', '🪣', 'Seau de filtration', bucket ? random.pick(['eau trouble, filtre saturé', 'filtre fendu, l’eau passe sans filtrer']) : random.pick(['eau claire, filtre changé hier', 'filtre propre, débit normal']), bucket],
    ['shelter', '⛱️', 'Abri de toile', shelter ? random.pick(['une corde a lâché, la toile claque au vent', 'toile déchirée sur 30 cm']) : 'toile tendue, cordes solides', shelter],
    ['bedroll', '🛌', 'Couchage de survie', bedroll ? random.pick(['plein de sable et humide', 'fermeture éclair cassée']) : 'roulé, sec et complet', bedroll],
    ['beacon', '📡', 'Balise de détresse au pied de l’antenne', `batterie ${beacon ? random.int(5, 45) : random.int(55, 100)} % (minimum 50 %)`, beacon],
  ];
}

// Tour du camp. Le câble arraché et le feu allumé se voient dans la scène : ils restent des anomalies.
export function perimeterReadings(random) {
  const [stakes, crate, crates] = Array.from({ length: 3 }, () => random.chance(0.4));
  return [
    ['stakes', '⛺', 'Piquets de la tente', stakes ? `${random.int(2, 3)} piquets arrachés par le vent` : 'bien enfoncés', stakes],
    ['crate', '🐍', 'Caisse ouverte', crate ? 'traces de serpent dans le sable' : 'aucune trace autour', crate],
    ['crates', '📦', 'Caisses de vivres', crates ? 'couvercle ouvert, sable dans les vivres' : 'fermées et calées', crates],
    ['cable', '🔌', 'Câble du panneau', 'arraché, bout dénudé au sol', true],
    ['campfire', '🔥', 'Feu de camp', 'encore allumé, personne autour', true],
  ];
}

// Antenne : orientation à trouver, entre 20 et 80 sur le cadran.
export const tuningTarget = (random) => 20 + 5 * random.int(0, 12);

// Point de départ du sac : il manque toujours de l'eau et la radio est toujours à recharger.
export function withRandomStart(data, random) {
  return {
    ...data,
    items: data.items.map((item) => {
      if (item.id === 'water') return { ...item, quantity: 2 * random.int(4, Math.floor((item.perDay * data.durationDays) / 2) - 2) };
      if (item.id === 'radio') return { ...item, battery: 5 * random.int(3, Math.floor((item.minBattery - 10) / 5)) };
      if (item.id === 'phone') return { ...item, battery: random.int(item.minBattery + 2, 99) };
      return item;
    }),
  };
}
