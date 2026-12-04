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
    if (!open) announcement.textContent = '';
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  function setMinimized(minimized) {
    preferences.minimized = minimized;
    save();
    setOpen(!minimized);
  }

  function present() {
    const pose = new URL(`robot-${current.pose}.webp`, artwork).href;
    if (avatar.src !== pose) avatar.src = pose;
    text.textContent = current.text;
    action.hidden = !actions[current.action?.id];
    action.textContent = current.action?.label ?? '';

    const announce = shouldAnnounce(current, preferences, shown.has(current));
    setOpen(announce);
    if (announce) {
      shown.add(current);
      announcement.textContent = `Compagnon de mission. ${current.text}`;
    }
  }

  document.addEventListener(missionActivity, ({ detail }) => {
    const next = mascotMessage(detail ?? {});
    if (!next || next === current) return;
    current = next;
    if (active) present();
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
