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
  expect(mascotMessage({ type: 'orbit-arrived', body: 'moon' }).pose).toBe('idee');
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
