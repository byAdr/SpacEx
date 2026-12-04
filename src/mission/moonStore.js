// État du niveau Lune. Il vit dans sa propre clé pour ne jamais casser la sauvegarde du camp ;
// l'état de mission partagé (test radio du Namib, protocole choisi à l'ISS) est seulement lu.
const KEY = 'mission-namib:lune';
export const SHARED_KEY = 'mission-namib:state';

export function readShared(storage) {
  try {
    return JSON.parse(storage?.getItem(SHARED_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function createMoonStore(data, { storage, now = Date.now } = {}) {
  let persistent = Boolean(storage);
  let state;

  function initial() {
    return {
      version: data.version,
      done: Object.fromEntries(data.activities.map((activity) => [activity.id, false])),
      protocolCheck: null,
      launched: false,
      seed: null,
      journal: [],
    };
  }

  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null');
    state = saved?.version === data.version ? saved : initial();
  } catch {
    persistent = false;
    state = initial();
  }

  function save() {
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      persistent = false;
    }
  }

  // Un identifiant d'événement n'est inscrit qu'une fois au journal.
  function log(id, message) {
    if (!state.journal.some((event) => event.id === id)) state.journal.push({ id, message, at: now() });
  }

  return {
    get: () => state,
    isPersistent: () => persistent,

    complete(id, protocol) {
      const activity = data.activities.find((entry) => entry.id === id);
      if (!activity || state.done[id]) return;
      state.done[id] = true;
      if (id === 'protocol' && protocol) {
        state.protocolCheck = { id: protocol.id, ok: true, at: now() };
        log('lune:protocole', `Lune : ${protocol.check} (protocole ${protocol.label}) réussi`);
      } else {
        log(`lune:${id}`, `Lune : ${activity.label}`);
      }
      save();
    },

    // Graine de la partie : celle de l'adresse si elle est donnée, sinon celle de la sauvegarde.
    useSeed(asked, fresh) {
      if (asked) state.seed = asked;
      state.seed ??= fresh;
      save();
      return state.seed;
    },

    launch() {
      if (state.launched) return;
      state.done.launch = true;
      state.launched = true;
      log('lune:decollage', 'Décollage du module de remontée');
      save();
    },

    reset() {
      state = initial();
      save();
    },
  };
}
