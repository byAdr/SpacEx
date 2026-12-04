import { departureBlockers, itemProblem } from './departure.js';

const KEY = 'mission-namib:state';
const HOUR = 3600000;

export function createStore(data, { storage, now = Date.now } = {}) {
  let persistent = Boolean(storage);
  let state;

  function initial() {
    return {
      version: data.version,
      step: 'camp',
      durationDays: data.durationDays,
      radioTest: null,
      tasks: Object.fromEntries(data.tasks.map((task) => [task.id, { occurrence: 1, done: false, dueAt: now() + (task.everyHours ?? 2) * HOUR }])),
      items: Object.fromEntries(data.items.map((item) => [item.id, { checked: false, quantity: item.quantity ?? null, battery: item.battery ?? null }])),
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

  // Le niveau ISS écrit le protocole lunaire dans la même clé : on le garde, sauf au redémarrage.
  function save({ fresh = false } = {}) {
    try {
      if (!fresh) {
        const stored = JSON.parse(storage?.getItem(KEY) ?? 'null');
        if (stored?.lunarProtocol) state.lunarProtocol = stored.lunarProtocol;
      }
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      persistent = false;
    }
  }

  // Un identifiant d'événement n'est inscrit qu'une fois au journal.
  function log(id, message) {
    if (!state.journal.some((event) => event.id === id)) state.journal.push({ id, message, at: now() });
  }

  const find = (list, id) => list.find((entry) => entry.id === id);

  return {
    get: () => state,
    isPersistent: () => persistent,
    hasDeparted: () => state.step === 'depart-valide',

    completeTask(id) {
      const task = find(data.tasks, id);
      const current = state.tasks[id];
      if (!task || current.done) return;
      log(`task:${id}:${current.occurrence}`, `Tâche réalisée : ${task.label}`);
      if (task.everyHours) {
        current.occurrence += 1;
        current.dueAt = now() + task.everyHours * HOUR;
      } else {
        current.done = true;
      }
      save();
    },

    checkItem(id) {
      state.items[id].checked = true;
      save();
    },

    fixItem(id) {
      const item = find(data.items, id);
      const current = state.items[id];
      if (item.perDay) current.quantity = Math.max(current.quantity, item.perDay * state.durationDays);
      if (item.minBattery) current.battery = 100;
      current.checked = true;
      save();
    },

    testRadio() {
      const radio = find(data.items, 'radio');
      if (itemProblem(radio, state.items.radio, state.durationDays)) return false;
      state.radioTest = 'received';
      log('radio-test', 'Test radio du Namib : signal reçu (simulé)');
      save();
      return true;
    },

    depart() {
      if (departureBlockers(data, state).length) return false;
      state.step = 'depart-valide';
      log('departure', 'Départ du raid validé');
      save();
      return true;
    },

    reset() {
      state = initial();
      save({ fresh: true });
    },
  };
}
