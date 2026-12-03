import { describe, expect, it, vi } from 'vitest';
import { createMission } from '../src/mission/store.js';

function sharedStorage() {
  const entries = new Map();
  return () => ({
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
  });
}

describe('mission', () => {
  it('valide le départ, transmet le test à l’ISS et reprend la vérification lunaire', () => {
    const getStorage = sharedStorage();
    const { actions, getSnapshot } = createMission({ getStorage, now: () => 100 });
    expect(actions.depart()).toBe(false);
    expect(actions.chooseProtocol('canal-secours')).toBe(false);
    expect(actions.setCheck('radio', true)).toBe(true);
    expect(actions.depart()).toBe(true);
    expect(actions.recordRadioTest('radio-demo', 'missed')).toBe(true);
    expect(actions.recordRadioTest('radio-demo', 'received')).toBe(false);
    expect(actions.chooseProtocol('canal-secours')).toBe(true);
    expect(actions.completeLunarCheck()).toBe(true);
    expect(getSnapshot().state.journal.map(({ type }) => type)).toEqual([
      'check.changed', 'stage.changed', 'radio.tested', 'protocol.chosen', 'lunar.check.completed',
    ]);

    expect(createMission({ getStorage }).getSnapshot().state).toMatchObject({
      stage: 'lune',
      radioTest: { result: 'missed' },
      lunarProtocol: 'canal-secours',
      lunarCheckDone: true,
    });
  });

  it('conserve les préférences et revient au camp en écrivant une nouvelle sauvegarde', () => {
    const getStorage = sharedStorage();
    const mission = createMission({ getStorage });
    mission.actions.setLightView(true);
    mission.actions.setCheck('radio', true);
    mission.actions.depart();
    mission.actions.reset();
    expect(createMission({ getStorage }).getSnapshot()).toMatchObject({
      state: { stage: 'camp', journal: [], checks: {}, radioTest: null, lunarProtocol: null },
      preferences: { lightView: true },
    });
  });

  it('se replie en mémoire et arrête les notifications au signal d’annulation', () => {
    const getStorage = () => ({
      getItem: () => '{',
      setItem() { throw new Error('Stockage bloqué'); },
    });
    const mission = createMission({ getStorage, now: () => 10 });
    const controller = new AbortController();
    const listener = vi.fn();
    mission.subscribe(listener, { signal: controller.signal });
    mission.actions.setCheck('radio', true);
    controller.abort();
    mission.actions.depart();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(mission.getSnapshot()).toMatchObject({ state: { stage: 'namib' }, persistent: false });
  });

  it('reprend les écritures après une sauvegarde illisible', () => {
    const getStorage = sharedStorage();
    getStorage().setItem('mission-namib:mission', '{');
    const mission = createMission({ getStorage });
    expect(mission.getSnapshot()).toMatchObject({ state: { stage: 'camp' }, persistent: true });
    mission.actions.setCheck('radio', true);
    expect(createMission({ getStorage }).getSnapshot().state.checks.radio).toBe(true);
  });

  it('déduplique les alertes et distingue chaque échéance d’une tâche', () => {
    const mission = createMission({ getStorage: sharedStorage(), now: () => 10 });
    expect(mission.actions.reportAlert('contact-perdu', 'Relancer la radio', 10)).toBe(true);
    expect(mission.actions.reportAlert('contact-perdu', 'Relancer la radio', 11)).toBe(false);
    expect(mission.actions.recordTask('radio', 15, 'pending')).toBe(true);
    expect(mission.actions.recordTask('radio', 15, 'pending')).toBe(false);
    expect(mission.actions.recordTask('radio', 15, 'done')).toBe(true);
    expect(mission.actions.recordTask('radio', 30, 'pending')).toBe(true);
    expect(mission.getSnapshot().state.tasks).toMatchObject({
      'radio:15': { status: 'done' },
      'radio:30': { status: 'pending' },
    });
  });
});
