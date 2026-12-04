import { expect, test } from 'vitest';
import { mascotMessage, mascotPreferences, shouldAnnounce } from './messages.js';

const earth = mascotMessage({ type: 'orbit-arrived', body: 'earth' });
const flight = mascotMessage({ type: 'orbit-travel' });
const fallback = mascotMessage({ type: 'render-unavailable' });
const transmission = mascotMessage({ type: 'transmission-received' });

test('uses the real context to select a pose and the relevant shortcut', () => {
  expect(earth).toMatchObject({ pose: 'bonjour', action: { id: 'namib' } });
  expect(fallback).toMatchObject({ pose: 'reflexion', action: { id: 'retry' } });
  expect(transmission.pose).toBe('dab');
  expect(mascotMessage({ type: 'transmission-received', site: 'namibia' }).text).toContain('Namibie');
  expect(mascotMessage({ type: 'orbit-arrived', body: 'moon' }).pose).toBe('idee');
  expect(mascotMessage({ type: 'orbit-arrived', body: 'earth', namibCompleted: true }).text).toContain('Lune');
  expect(mascotMessage({ type: 'unknown' })).toBeUndefined();
});

test('announces different situations at each frequency and limits repeats', () => {
  const balanced = mascotPreferences(null);
  expect(shouldAnnounce(earth, balanced, false)).toBe(true);
  expect(shouldAnnounce(earth, balanced, true)).toBe(false);
  expect(shouldAnnounce(flight, balanced, false)).toBe(false);
  expect(shouldAnnounce(transmission, balanced, false)).toBe(true);

  const discreet = mascotPreferences({ frequency: 'discreet' });
  expect(shouldAnnounce(earth, discreet, false)).toBe(false);
  expect(shouldAnnounce(fallback, discreet, false)).toBe(true);

  const chatty = mascotPreferences({ frequency: 'chatty' });
  expect(shouldAnnounce(flight, chatty, true)).toBe(true);
});

test('honors silence and minimization independently and validates saved settings', () => {
  expect(mascotPreferences({ frequency: 'bad', muted: 'true', minimized: 1 })).toEqual(mascotPreferences(null));
  expect(shouldAnnounce(fallback, mascotPreferences({ muted: true }), false)).toBe(false);
  expect(shouldAnnounce(fallback, mascotPreferences({ minimized: true }), false)).toBe(false);
});

test('guides the current camp activity and prioritizes a blocked departure', () => {
  const overview = mascotMessage({ type: 'camp-overview', next: 'Faire le bilan de santé' });
  const solar = mascotMessage({ type: 'camp-guidance', activity: 'solar', instruction: 'Frottez le panneau.' });
  const blocked = mascotMessage({ type: 'camp-guidance', activity: 'departure', instruction: 'Vérifiez la radio.', blocked: true });
  expect(overview.action.id).toBe('camp-guide');
  expect(overview.text).toContain('Faire le bilan de santé');
  expect(solar).toMatchObject({ text: 'Frottez le panneau.', guidance: true, pose: 'idee' });
  expect(shouldAnnounce(solar, mascotPreferences({ frequency: 'discreet' }), false)).toBe(false);
  expect(shouldAnnounce(blocked, mascotPreferences({ frequency: 'discreet' }), false)).toBe(true);
  expect(shouldAnnounce(blocked, mascotPreferences({ muted: true }), false)).toBe(false);
  expect(mascotMessage({ type: 'camp-completed', activity: 'solar' }).pose).toBe('dab');
});
