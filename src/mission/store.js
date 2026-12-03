import camp from '../features/camp/data.json';
import iss from '../features/iss/protocols.json';

const version = 1;
const missionKey = 'mission-namib:mission';
const preferencesKey = 'mission-namib:preferences';
const stages = ['camp', 'namib', 'iss', 'lune'];
const radioResults = ['received', 'missed'];
const contactStatuses = ['active', 'paused', 'pending', 'answered', 'unanswered'];
const protocolIds = iss.protocols.map(({ id }) => id);
const criticalChecks = camp.checks.filter((item) => item.critical);
const isId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);
const isTime = (value) => Number.isSafeInteger(value) && value >= 0;
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNullable = (predicate, value) => value === null || predicate(value);
const isTask = (task) => isRecord(task) && isId(task.id) && isTime(task.dueAt) &&
  ['pending', 'done', 'missed'].includes(task.status);
const isPosition = (position) => isRecord(position) && isId(position.locationId) &&
  isTime(position.at) && position.source === 'scenario';
const isContact = (contact) => isRecord(contact) && contactStatuses.includes(contact.status) && isTime(contact.at);
const isAlert = (alert) => isRecord(alert) && isId(alert.id) && typeof alert.message === 'string' && isTime(alert.at);
const isRadioTest = (test) => isRecord(test) && isId(test.incidentId) &&
  radioResults.includes(test.result) && isTime(test.at);
const isEvent = (event) => isRecord(event) && typeof event.id === 'string' &&
  typeof event.type === 'string' && isTime(event.at) && isRecord(event.detail);

function isMission(state) {
  return isRecord(state) && state.version === version && stages.includes(state.stage) &&
    Number.isSafeInteger(state.durationMinutes) && state.durationMinutes > 0 &&
    isRecord(state.checks) && Object.values(state.checks).every((check) => typeof check === 'boolean') &&
    isRecord(state.tasks) && Object.values(state.tasks).every(isTask) &&
    isNullable(isPosition, state.position) && isNullable(isTime, state.lastSignalAt) &&
    isContact(state.contact) && isRecord(state.alerts) && Object.values(state.alerts).every(isAlert) &&
    Array.isArray(state.journal) && state.journal.every(isEvent) &&
    isNullable(isRadioTest, state.radioTest) &&
    (state.lunarProtocol === null || protocolIds.includes(state.lunarProtocol)) &&
    typeof state.lunarCheckDone === 'boolean';
}

function freeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function initialState(at) {
  return {
    version,
    stage: 'camp',
    durationMinutes: camp.durationMinutes,
    checks: {},
    tasks: {},
    position: null,
    lastSignalAt: null,
    contact: { status: 'paused', at },
    alerts: {},
    journal: [],
    radioTest: null,
    lunarProtocol: null,
    lunarCheckDone: false,
  };
}

export function createMission({ now = Date.now, getStorage = () => window.localStorage } = {}) {
  const changes = new EventTarget();
  let storage;
  let persistent = true;
  try {
    storage = getStorage();
  } catch {
    persistent = false;
  }
  if (!storage) persistent = false;

  function read(key, validate, fallback) {
    try {
      const raw = storage?.getItem(key);
      if (raw != null) {
        const saved = JSON.parse(raw);
        if (validate(saved)) return saved;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) persistent = false;
    }
    return fallback;
  }

  function save(key, value) {
    try {
      storage?.setItem(key, JSON.stringify(value));
    } catch {
      persistent = false;
    }
  }

  let state = freeze(read(missionKey, isMission, initialState(now())));
  let preferences = freeze(read(preferencesKey,
    (value) => isRecord(value) && value.version === version && typeof value.lightView === 'boolean',
    { version, lightView: false },
  ));

  const canDepart = () => state.stage === 'camp' && criticalChecks.every(({ id }) => state.checks[id]);
  const getSnapshot = () => Object.freeze({ state, preferences, persistent, canDepart: canDepart() });

  function notify(event) {
    changes.dispatchEvent(new CustomEvent('change', { detail: { snapshot: getSnapshot(), event } }));
  }

  function update(patch, type, detail = {}) {
    const event = { id: `${type}:${state.journal.length + 1}`, type, at: now(), detail };
    state = freeze({ ...state, ...patch, journal: [...state.journal, event] });
    save(missionKey, state);
    notify(event);
    return true;
  }

  const actions = {
    setDuration(minutes) {
      if (state.stage !== 'camp' || !Number.isSafeInteger(minutes) || minutes <= 0 ||
          state.durationMinutes === minutes) return false;
      return update({ durationMinutes: minutes }, 'duration.changed', { minutes });
    },
    setCheck(id, checked) {
      if (!isId(id) || typeof checked !== 'boolean' || state.checks[id] === checked) return false;
      return update({ checks: { ...state.checks, [id]: checked } }, 'check.changed', { id, checked });
    },
    recordTask(id, dueAt, status) {
      const task = { id, dueAt, status };
      if (!isTask(task)) return false;
      const occurrenceId = `${id}:${dueAt}`;
      if (state.tasks[occurrenceId]?.status === status) return false;
      return update({ tasks: { ...state.tasks, [occurrenceId]: task } }, 'task.changed', { occurrenceId, ...task });
    },
    updatePosition(locationId, at) {
      const position = { locationId, at, source: 'scenario' };
      if (!isPosition(position) || (state.position && state.position.at >= at)) return false;
      return update({ position }, 'position.updated', position);
    },
    recordSignal(at) {
      if (!isTime(at) || (state.lastSignalAt !== null && state.lastSignalAt >= at)) return false;
      return update({ lastSignalAt: at }, 'signal.received', { at });
    },
    updateContact(status, at) {
      const contact = { status, at };
      if (!isContact(contact) || state.contact.status === status || state.contact.at > at) return false;
      return update({ contact }, 'contact.changed', contact);
    },
    reportAlert(id, message, at) {
      const alert = { id, message, at };
      if (!isAlert(alert) || Object.hasOwn(state.alerts, id)) return false;
      return update({ alerts: { ...state.alerts, [id]: alert } }, 'alert.raised', alert);
    },
    depart() {
      if (!canDepart()) return false;
      return update({ stage: 'namib' }, 'stage.changed', { from: 'camp', to: 'namib' });
    },
    recordRadioTest(incidentId, result) {
      const radioTest = { incidentId, result, at: now() };
      if (state.stage !== 'namib' || !isRadioTest(radioTest)) return false;
      return update({ radioTest, stage: 'iss' }, 'radio.tested', radioTest);
    },
    chooseProtocol(protocolId) {
      if (state.stage !== 'iss' || !protocolIds.includes(protocolId)) return false;
      return update({ lunarProtocol: protocolId, stage: 'lune' }, 'protocol.chosen', { protocolId });
    },
    completeLunarCheck() {
      if (state.stage !== 'lune' || state.lunarCheckDone) return false;
      return update({ lunarCheckDone: true }, 'lunar.check.completed', { protocolId: state.lunarProtocol });
    },
    setLightView(lightView) {
      if (typeof lightView !== 'boolean' || preferences.lightView === lightView) return false;
      preferences = freeze({ ...preferences, lightView });
      save(preferencesKey, preferences);
      notify(null);
      return true;
    },
    reset() {
      const at = now();
      state = freeze(initialState(at));
      save(missionKey, state);
      notify(freeze({ id: 'mission.reset', type: 'mission.reset', at, detail: {} }));
    },
  };

  return {
    getSnapshot,
    subscribe(listener, { signal } = {}) {
      const onChange = ({ detail }) => listener(detail.snapshot, detail.event);
      changes.addEventListener('change', onChange, { signal });
      return () => changes.removeEventListener('change', onChange);
    },
    actions: Object.freeze(actions),
  };
}
