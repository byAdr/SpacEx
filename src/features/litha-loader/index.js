import { playLitha } from '../../../packages/litha-loader/animate.js';

export async function showLitha(content) {
  const template = document.querySelector('[data-litha-template]');
  const view = template.content.firstElementChild.cloneNode(true);
  const focused = document.activeElement;
  content.inert = true;
  template.after(view);

  try {
    await playLitha(view);
    view.dataset.exiting = '';
    const fade = view.getAnimations().find(({ animationName }) => animationName === 'litha-veil-out');
    await fade?.finished;
  } catch {
    // Let navigation continue when the decorative animation fails or is cancelled.
  } finally {
    view.remove();
    content.inert = false;
    if (content.contains(focused)) focused.focus({ preventScroll: true });
  }
}
