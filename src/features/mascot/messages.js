const messages = new Map([
  ['exploration-ready', {
    pose: 'bonjour', frequency: 'balanced',
    text: 'Bienvenue à bord ! Choisis la Terre ou la Lune pour tracer notre prochain cap.',
  }],
  ['orbit-arrived:earth', {
    pose: 'bonjour', frequency: 'balanced',
    text: 'Bienvenue en orbite ! Le camp du Namib est notre première étape. Je peux t’y emmener.',
    action: { id: 'namib', label: 'Se rendre au désert du Namib' },
  }],
  ['orbit-arrived:station', {
    pose: 'idee', frequency: 'balanced',
    text: 'ISS en vue ! Le poste d’analyse est notre point d’entrée à bord.',
    action: { id: 'analysis', label: "Se rendre au poste d'analyse" },
  }],
  ['orbit-arrived:moon', {
    pose: 'idee', frequency: 'balanced',
    text: 'Orbite lunaire stabilisée. On peut rejoindre la base depuis son repère.',
    action: { id: 'lunar-base', label: 'Se rendre sur la base lunaire' },
  }],
  ['orbit-travel', {
    pose: 'reflexion', frequency: 'chatty',
    text: 'Cap verrouillé. Je garde l’antenne stable pendant le saut.',
  }],
  ['render-unavailable', {
    pose: 'reflexion', frequency: 'discreet',
    text: 'Les capteurs 3D sont hors ligne. Les boutons de destination restent utilisables. Tu peux aussi relancer la vue.',
    action: { id: 'retry', label: 'Relancer la 3D' },
  }],
  ['render-retry', {
    pose: 'reflexion', frequency: 'chatty',
    text: 'Je relance les capteurs. Les commandes de mission restent disponibles.',
  }],
  ['transmission-received', {
    pose: 'dab', frequency: 'balanced',
    text: 'Signal décodé ! La photo que tu as reçue à Chartres est celle de notre équipage.',
  }],
]);

const frequencyLevels = new Map([['discreet', 0], ['balanced', 1], ['chatty', 2]]);

export function mascotPreferences(saved) {
  return {
    frequency: frequencyLevels.has(saved?.frequency) ? saved.frequency : 'balanced',
    minimized: saved?.minimized === true,
    muted: saved?.muted === true,
  };
}

export function mascotMessage({ type, body }) {
  const id = body ? `${type}:${body}` : type;
  return messages.get(id);
}

export function shouldAnnounce(message, preferences, alreadyShown) {
  return !preferences.muted && !preferences.minimized
    && frequencyLevels.get(preferences.frequency) >= frequencyLevels.get(message.frequency)
    && (!alreadyShown || preferences.frequency === 'chatty');
}
