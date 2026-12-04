export function mountMissionCockpit(dialog, reducedMotion) {
  const viewport = dialog.querySelector('[data-cockpit-viewport]');
  const title = dialog.querySelector('[data-cockpit-title]');
  const stage = viewport.parentElement;
  let active;

  function close(confirmed = false) {
    if (!active) return;
    const entry = active;
    active = undefined;
    entry.controller.abort();
    dialog.close();
    entry.resolve(confirmed);
  }

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    close(event.submitter?.value === 'launch');
  });

  async function showCabin({ board, releaseOrbit, target, signal }) {
    let snapshot;
    try { snapshot = await board(); } catch { /* Continue with the cabin. */ }
    if (signal.aborted) return;
    releaseOrbit();
    delete dialog.dataset.boarding;

    const scene = new AbortController();
    signal.addEventListener('abort', () => scene.abort(), { once: true });
    const clearEntry = () => {
      snapshot?.remove();
      stage.getAnimations().forEach((animation) => animation.cancel());
    };
    if (snapshot && !reducedMotion.matches) {
      snapshot.className = 'mission-cockpit-entry';
      snapshot.setAttribute('aria-hidden', 'true');
      dialog.append(snapshot);
      signal.addEventListener('abort', clearEntry, { once: true });
      reducedMotion.addEventListener('change', clearEntry, { once: true, signal });
    }

    function reveal() {
      if (!snapshot?.isConnected || reducedMotion.matches) return;
      const options = { duration: 650, easing: 'cubic-bezier(.22,.65,.3,1)', fill: 'both' };
      const dissolve = snapshot.animate([
        { opacity: 1, transform: 'scale(1)', filter: 'blur(0px) brightness(1)' },
        { opacity: .8, transform: 'scale(1.07)', filter: 'blur(2px) brightness(1.35)', offset: .35 },
        { opacity: 0, transform: 'scale(1.2)', filter: 'blur(7px) brightness(1.2)' },
      ], options);
      const settle = stage.animate([
        { transform: 'scale(1.11)', opacity: .15, filter: 'blur(4px)' },
        { transform: 'scale(1.035)', opacity: .9, filter: 'blur(1px)', offset: .65 },
        { transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' },
      ], options);
      Promise.allSettled([dissolve.finished, settle.finished]).then(() => {
        if (!signal.aborted) clearEntry();
      });
    }

    function useLightView() {
      if (scene.signal.aborted) return;
      scene.abort();
      delete dialog.dataset.rendered;
      reveal();
    }

    const timeout = setTimeout(useLightView, 8000);
    scene.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    try {
      const { mountCockpit } = await import('../../scene/cockpit.js');
      if (scene.signal.aborted) return;
      await mountCockpit({
        viewport, targetId: target, signal: scene.signal, reducedMotion, onContextLost: useLightView,
        onReady: () => {
          clearTimeout(timeout);
          dialog.dataset.rendered = '';
          reveal();
        },
      });
    } catch {
      useLightView();
    }
  }

  function open({ name, target, board, releaseOrbit }) {
    title.textContent = name;
    dialog.dataset.target = target;
    dialog.dataset.boarding = '';
    delete dialog.dataset.rendered;
    return new Promise((resolve) => {
      const controller = new AbortController();
      active = { controller, resolve };
      dialog.showModal();
      void showCabin({ board, releaseOrbit, target, signal: controller.signal });
    });
  }

  return { open, close };
}
