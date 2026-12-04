// Le croupier : l'IA locale du casino orbital. Aucune clé, aucun appel réseau, tout tourne dans le
// navigateur et reste rejouable avec la graine de la partie. Trois techniques, toutes testées :
// 1. Traçage bayésien des connaissances (BKT) : une probabilité de maîtrise par thème, mise à jour
//    à chaque réponse en tenant compte de l'erreur d'inattention et de la réponse au hasard.
// 2. Génération de cartes par règles : situation, bonne réponse et pièges tirés dans les faits d'un
//    incident réel, avec une difficulté choisie selon la maîtrise estimée du joueur.
// 3. Inférence bayésienne des cotes du protocole lunaire : chaque indice de la partie (test du Namib,
//    cartes, énergie, pince) multiplie la vraisemblance d'un protocole.

// Paramètres BKT : maîtrise de départ, apprentissage après une carte, erreur malgré la maîtrise,
// bonne réponse au hasard (une chance sur trois avec trois choix).
export const BKT = { start: 0.3, learn: 0.2, slip: 0.1, guess: 1 / 3 };

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const percent = (value) => `${Math.round(clamp(value) * 100)} %`;

export function mastery(knowledge, topic) {
  const value = knowledge?.[topic];
  return Number.isFinite(value) ? clamp(value) : BKT.start;
}

// Une réponse met à jour la maîtrise du thème (règle de Bayes, puis chance d'avoir appris).
export function updateMastery(prior, correct, { learn, slip, guess } = BKT) {
  const p = clamp(prior);
  const known = correct ? p * (1 - slip) : p * slip;
  const unknown = correct ? (1 - p) * guess : (1 - p) * (1 - guess);
  const posterior = known / (known + unknown || 1);
  return clamp(posterior + (1 - posterior) * learn);
}

// Niveau d'une carte : 1 pour découvrir, 2 pour consolider, 3 pour piéger un joueur à l'aise.
export const levelFor = (value) => (value < 0.45 ? 1 : value < 0.75 ? 2 : 3);

// Choix de la prochaine carte : le thème le moins maîtrisé gagne, avec un petit bonus pour un thème
// jamais joué et un léger bruit tiré de la graine (deux thèmes proches s'alternent).
export function chooseIncident(data, { knowledge = {}, seen = {}, last = null }, random) {
  const candidates = data.incidents.filter((incident) => incident.id !== last);
  let best = null;
  for (const incident of candidates) {
    const level = mastery(knowledge, incident.topic);
    const plays = seen[incident.id] ?? 0;
    const score = (1 - level) + (plays === 0 ? 0.25 : 0) - plays * 0.08 + random.next() * 0.12;
    if (!best || score > best.score) best = { incident, score };
  }
  const value = mastery(knowledge, best.incident.topic);
  const reason = (seen[best.incident.id] ?? 0) === 0 && !Number.isFinite(knowledge[best.incident.topic])
    ? `Thème jamais joué : le croupier commence par mesurer ta maîtrise en ${data.topics[best.incident.topic].toLowerCase()}.`
    : `Ta maîtrise estimée en ${data.topics[best.incident.topic].toLowerCase()} est de ${percent(value)} : c’est là que tu as le plus à gagner.`;
  return { incident: best.incident, reason };
}

function fill(template, vars = {}, random) {
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    const range = vars[name];
    return Array.isArray(range) ? String(random.int(range[0], range[1])) : '';
  });
}

// Pièges selon le niveau : deux pièges grossiers, puis un piège plus fin, puis les deux plus fins.
export function trapsFor(incident, level, random) {
  const byLevel = (value) => incident.traps.filter((trap) => trap.level === value);
  const easy = byLevel(1);
  const medium = byLevel(2);
  const hard = byLevel(3);
  if (level === 1) return [...easy];
  if (level === 2) return [random.pick(easy), random.pick(medium)];
  return [random.pick(medium), random.pick(hard)];
}

// Fabrique une carte complète : situation, trois choix mélangés, et le conseil du croupier
// (sincère ou bluff). Le croupier bluffe plus souvent face à un joueur qui maîtrise le thème.
export function dealCard(data, player, random) {
  const { incident, reason } = chooseIncident(data, player, random);
  const value = mastery(player.knowledge, incident.topic);
  const level = levelFor(value);
  const good = { text: random.pick(incident.good), correct: true, level: 0 };
  const traps = trapsFor(incident, level, random).map((trap) => ({ ...trap, correct: false }));
  const choices = [good, ...traps];
  for (let i = choices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random.next() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  const letters = ['A', 'B', 'C'];
  choices.forEach((choice, index) => { choice.letter = letters[index]; });
  const bluffChance = bluffProbability(value);
  const bluff = random.chance(bluffChance);
  const hardest = traps.reduce((best, trap) => (trap.level > best.level ? trap : best), traps[0]);
  const hint = bluff ? hardest : good;
  return {
    incident: incident.id,
    topic: incident.topic,
    title: incident.title,
    when: incident.when,
    situation: fill(random.pick(incident.situations), incident.vars, random),
    choices,
    level,
    mastery: value,
    reason,
    bluff,
    bluffChance,
    hint: hint.letter,
  };
}

export const bluffProbability = (value) => Math.round((0.15 + 0.35 * clamp(value)) * 100) / 100;

const HINTS = [
  (letter) => `Entre nous, je jouerais ${letter}.`,
  (letter) => `Si j’étais toi, je poserais mon jeton sur ${letter}.`,
  (letter) => `${letter}, sans hésiter. Fais-moi confiance.`,
];
export const hintLine = (card, random) => random.pick(HINTS)(card.hint);

// Explication adaptée : à la réponse choisie (le type d'erreur), au bluff éventuel et à la maîtrise
// mise à jour du joueur. Renvoie aussi la nouvelle maîtrise pour la sauvegarde.
export function explain(data, card, letter) {
  const incident = data.incidents.find((entry) => entry.id === card.incident);
  const chosen = card.choices.find((choice) => choice.letter === letter);
  const good = card.choices.find((choice) => choice.correct);
  const correct = Boolean(chosen?.correct);
  const after = updateMastery(card.mastery, correct);
  const topic = data.topics[card.topic].toLowerCase();
  const lines = [];
  if (correct) {
    lines.push(card.level === 3 ? 'Bien joué : même face aux pièges les plus fins, tu as trouvé.' : 'Bonne réponse.');
    if (chosen.why) lines.push(chosen.why);
  } else {
    lines.push(`Raté : ${chosen.why}`);
    lines.push(`La bonne réponse était ${good.letter} : ${good.text.charAt(0).toLowerCase()}${good.text.slice(1)}.`);
  }
  if (card.bluff) lines.push(letter === card.hint ? 'Le croupier bluffait : il a parié sur ta confiance.' : 'Le croupier bluffait, et tu ne l’as pas suivi !');
  const progress = after > card.mastery + 0.05 ? 'en hausse' : after < card.mastery - 0.05 ? 'en baisse' : 'stable';
  return {
    correct,
    mastery: after,
    lesson: card.lesson ?? incident.lesson,
    source: incident.source,
    text: lines.join(' '),
    progress: `Maîtrise estimée en ${topic} : ${percent(after)} (${progress}).`,
  };
}

// Jetons gagnés sur une carte : +2 pour la bonne réponse, +1 de plus si le croupier bluffait
// et que tu ne l'as pas suivi.
export const cardTokens = (correct, bluff) => (correct ? 2 + (bluff ? 1 : 0) : 0);

// Cotes du protocole lunaire. Probabilités a priori égales, puis chaque indice multiplie la
// vraisemblance d'un protocole. Le résultat garde la liste des raisons pour l'afficher.
export function protocolOdds(data, evidence = {}) {
  const ids = Object.keys(data.protocols);
  const weight = Object.fromEntries(ids.map((id) => [id, 1]));
  const reasons = Object.fromEntries(ids.map((id) => [id, []]));
  const add = (id, factor, text) => {
    weight[id] *= factor;
    reasons[id].push(text);
  };

  add('relais-orbital', 1.4, 'Pôle sud lunaire : la Terre y reste basse sur l’horizon.');
  if (evidence.namib === 'received') add('double-canal', 1.8, 'Namib : la radio n’a répondu qu’une fois rechargée.');
  else add('balise-auto', 1.6, 'Namib : pas de signal enregistré, et un silence ne prouve rien.');

  for (const answer of evidence.answers ?? []) {
    const incident = data.incidents.find((entry) => entry.id === answer.incident);
    if (!incident || !weight[incident.supports]) continue;
    add(incident.supports, answer.correct ? 1.3 : 1.1, `${answer.correct ? 'Carte réussie' : 'Carte jouée'} : ${incident.title.toLowerCase()}.`);
  }
  if (Number.isFinite(evidence.power)) {
    if (evidence.power >= 90) add('double-canal', 1.25, `Énergie à ${evidence.power} % : assez pour deux radios.`);
    else if (evidence.power < 60) add('balise-auto', 1.3, `Énergie à ${evidence.power} % : une balise sobre est plus sûre.`);
  }
  if (evidence.claw) add('relais-orbital', 1.2, 'Pince réussie : tu sais viser une cible qui passe en orbite.');

  const total = ids.reduce((sum, id) => sum + weight[id], 0);
  const list = ids.map((id) => {
    const p = weight[id] / total;
    return { id, p, odds: oddsLabel(p), reasons: reasons[id] };
  });
  const best = list.reduce((top, item) => (item.p > top.p ? item : top), list[0]);
  return { list, best: best.id };
}

// « 2 contre 1 » : nombre de chances de perdre pour une chance de gagner, comme sur un tapis de jeu.
export function oddsLabel(p) {
  const value = (1 - p) / Math.max(p, 0.001);
  if (value < 1) return `${(1 / value).toFixed(1).replace('.', ',').replace(',0', '')} pour 1`;
  return `${value.toFixed(1).replace('.', ',').replace(',0', '')} contre 1`;
}
