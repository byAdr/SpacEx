import { missionActivity } from '../../mission/activity.js';
import { mascotMessage, mascotPreferences, shouldAnnounce } from './messages.js';

const storageKey = 'mission-spacex-mascot';

export function mountMascot(root, actions = {}) {
  const toggle = root.querySelector('[data-mascot-toggle]');
  const avatar = toggle.querySelector('img');
  const artwork = new URL('.', avatar.src);
  const panel = root.querySelector('[data-mascot-panel]');
  const text = root.querySelector('[data-mascot-text]');
  const action = root.querySelector('[data-mascot-action]');
  const reduce = root.querySelector('[data-mascot-reduce]');
  const frequency = root.querySelector('[data-mascot-frequency]');
  const mute = root.querySelector('[data-mascot-mute]');
  const announcement = root.querySelector('[data-mascot-announcement]');
  const shown = new Set();
  let current = mascotMessage({ type: 'exploration-ready' });
  let presented;
  let active = false;
  let saved;

  try { saved = JSON.parse(window.localStorage.getItem(storageKey)); } catch { saved = null; }
  const preferences = mascotPreferences(saved);
  frequency.value = preferences.frequency;
  mute.checked = preferences.muted;

  function save() {
    try { window.localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch {
      // Preferences still apply for the current visit.
    }
  }

  function setOpen(open) {
    const restoreFocus = !open && panel.contains(document.activeElement);
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    root.toggleAttribute('data-mascot-guidance', open && current.guidance === true);
    if (!open) announcement.textContent = '';
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  function setMinimized(minimized) {
    preferences.minimized = minimized;
    save();
    setOpen(!minimized);
  }

  function present() {
    if (!active || presented === current || root.closest('[inert]')) return;
    const firstMessage = !presented;
    presented = current;
    const pose = new URL(`robot-${current.pose}.webp`, artwork).href;
    if (avatar.src !== pose) avatar.src = pose;
    text.textContent = current.text;
    action.hidden = !actions[current.action?.id];
    action.textContent = current.action?.label ?? '';

    const key = current.id ?? current;
    const announce = shouldAnnounce(current, preferences, shown.has(key));
    const openByDefault = firstMessage && !preferences.minimized && !preferences.muted;
    setOpen(openByDefault || !panel.hidden || announce);
    if (announce) {
      shown.add(key);
      announcement.textContent = `Compagnon de mission. ${current.text}`;
    }
  }

  document.addEventListener(missionActivity, ({ detail }) => {
    const next = mascotMessage(detail ?? {});
    if (!next || next === current || (next.id && next.id === current.id)) return;
    current = next;
    present();
  });
  toggle.addEventListener('click', () => setMinimized(!panel.hidden));
  reduce.addEventListener('click', () => setMinimized(true));
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMinimized(true);
  });
  action.addEventListener('click', () => actions[current.action?.id]?.());
  frequency.addEventListener('change', () => {
    preferences.frequency = frequency.value;
    save();
  });
  mute.addEventListener('change', () => {
    preferences.muted = mute.checked;
    save();
  });

  return function start() {
    active = true;
    present();
  };
}
