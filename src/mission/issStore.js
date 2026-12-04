// État du niveau ISS. Il vit dans sa propre clé pour ne jamais casser la sauvegarde des autres niveaux.
// L'état de mission partagé est lu (test radio du Namib) et reçoit une seule valeur : le protocole lunaire.
const KEY = 'mission-namib:iss';
export const SHARED_KEY = 'mission-namib:state';
const PROTOCOL_ID = /^[a-z-]{1,32}$/;

export function readShared(storage) {
  try {
    return JSON.parse(storage?.getItem(SHARED_KEY) ?? 'null');
  } catch {
    return null;
  }
}

// Test radio du Namib, tel que le camp l'a écrit (même navigateur).
// « ?radio=recu » ou « ?radio=absent » simule le camp pour une démo.
export function namibRadio(shared, search = '') {
  const forced = new URLSearchParams(search).get('radio');
  if (forced === 'recu') return { status: 'received', at: null, simulated: true };
  if (forced === 'absent') return { status: 'absent', at: null, simulated: true };
  if (!shared) return { status: 'absent', at: null };
  const entry = Array.isArray(shared.journal) ? shared.journal.find((event) => event?.id === 'radio-test') : null;
  if (shared.radioTest === 'received') return { status: 'received', at: Number.isFinite(entry?.at) ? entry.at : null };
  return { status: 'pending', at: null };
}

// Écrit le protocole choisi dans l'état partagé, en relisant juste avant pour ne toucher aucune autre clé.
export function writeProtocol(storage, data, id, now = Date.now) {
  if (!PROTOCOL_ID.test(id) || !data.protocols[id]) return false;
  try {
    const shared = readShared(storage);
    const next = shared && typeof shared === 'object' && !Array.isArray(shared) ? shared : {};
    next.lunarProtocol = { id, at: now() };
    storage?.setItem(SHARED_KEY, JSON.stringify(next));
    return Boolean(storage);
  } catch {
    return false;
  }
}

export function createIssStore(data, { storage, now = Date.now } = {}) {
  let persistent = Boolean(storage);
  let state;

  function initial() {
    return {
      version: data.version,
      seed: null,
      tokens: data.startTokens,
      avatar: 0,
      done: Object.fromEntries(data.machines.map((machine) => [machine.id, false])),
      stars: {},
      knowledge: {},
      seen: {},
      answers: [],
      hands: 0,
      power: null,
      claw: false,
      protocol: null,
      jackpot: false,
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

  function log(id, message) {
    if (!state.journal.some((event) => event.id === id)) state.journal.push({ id, message, at: now() });
  }

  return {
    get: () => state,
    isPersistent: () => persistent,

    useSeed(asked, fresh) {
      if (asked) state.seed = asked;
      state.seed ??= fresh;
      save();
      return state.seed;
    },

    // Jetons d'entraînement : jamais négatifs. À zéro, le croupier en redonne quelques-uns.
    addTokens(amount) {
      state.tokens = Math.max(0, state.tokens + Math.round(amount));
      let rescued = false;
      if (state.tokens === 0) {
        state.tokens = data.rescueTokens;
        rescued = true;
      }
      save();
      return { tokens: state.tokens, rescued };
    },

    pay(amount = 1) {
      if (state.tokens < amount) return false;
      state.tokens -= amount;
      save();
      return true;
    },

    complete(id, stars = null) {
      const machine = data.machines.find((entry) => entry.id === id);
      if (!machine) return;
      if (Number.isInteger(stars)) state.stars[id] = Math.max(state.stars[id] ?? 0, Math.min(3, Math.max(1, stars)));
      if (state.done[id]) {
        save();
        return;
      }
      state.done[id] = true;
      log(`iss:${id}`, `ISS : ${machine.label}`);
      save();
    },

    answer({ incident, topic, correct, level, mastery: value }) {
      state.knowledge[topic] = value;
      state.seen[incident] = (state.seen[incident] ?? 0) + 1;
      state.answers.push({ incident, correct, level, at: now() });
      if (state.answers.length > 60) state.answers.shift();
      save();
    },

    finishHand() {
      state.hands += 1;
      save();
    },

    setPower(value) {
      state.power = Math.max(state.power ?? 0, value);
      save();
    },

    setClaw() {
      state.claw = true;
      save();
    },

    setAvatar(index) {
      state.avatar = index;
      save();
    },

    chooseProtocol(id, written) {
      state.protocol = { id, at: now(), shared: written };
      log('iss:protocole', `ISS : protocole lunaire « ${data.protocols[id].label} » choisi`);
      save();
    },

    hitJackpot() {
      if (state.jackpot) return false;
      state.jackpot = true;
      log('iss:jackpot', 'ISS : jackpot orbital');
      save();
      return true;
    },

    reset() {
      state = initial();
      save();
    },
  };
}

// Le jackpot tombe quand les cinq machines sont faites (le protocole compris).
export const jackpotReady = (data, state) => data.machines.every((machine) => state.done[machine.id]);
