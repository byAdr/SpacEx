import { start } from '../../../packages/litha-loader/animate.js';

export async function showLitha(content, load = () => {}, { signal } = {}) {
  const template = document.querySelector('[data-litha-template]');
  const view = template.content.firstElementChild.cloneNode(true);
  const focused = document.activeElement;
  content.inert = true;
  template.after(view);

  let abort;
  const interrupted = signal && new Promise((resolve) => {
    abort = resolve;
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', abort, { once: true });
  });
  const wait = (task) => interrupted ? Promise.race([task, interrupted]) : task;

  try {
    const coffee = start(view, { signal });
    try { await wait(load(coffee.setProgress)); } finally { await coffee.stop(); }
    if (signal?.aborted) return;
    view.dataset.exiting = '';
    const fade = view.getAnimations().find(({ animationName }) => animationName === 'litha-veil-out');
    await wait(fade?.finished);
  } catch {
    // Let navigation continue when the decorative animation fails or is cancelled.
  } finally {
    signal?.removeEventListener('abort', abort);
    view.remove();
    content.inert = false;
    if (content.contains(focused)) focused.focus({ preventScroll: true });
  }
}
