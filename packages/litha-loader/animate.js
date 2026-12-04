function preloadArtwork(root) {
  const artwork = root.querySelectorAll('.machine-image, .cup-image, .coffee-image');
  const backgrounds = [...artwork].map((element) => getComputedStyle(element).backgroundImage);
  backgrounds.push(getComputedStyle(root.querySelector('.machine-image'), '::after').backgroundImage);
  return Promise.all(backgrounds.map((background) => {
    const url = background.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!url) return Promise.resolve();
    const image = new Image();
    image.src = url;
    return image.decode().catch(() => {});
  }));
}

export async function playLitha(root, { signal } = {}) {
  const machine = root.querySelector('.machine');
  const streams = root.querySelectorAll('.stream');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const durationMs = 2000;
  const introductionMs = reducedMotion.matches ? 0 : 580;
  await preloadArtwork(root);
  if (signal?.aborted) return;
  root.dataset.ready = '';
  const started = performance.now();

  return new Promise((resolve) => {
    let frame;
    let timer;

    function finish() {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    }

    function advance(now) {
      const elapsed = Math.min(durationMs, now - started);
      if (elapsed >= introductionMs) root.dataset.pouring = '';
      const percent = Math.min(100, Math.floor((Math.max(0, elapsed - introductionMs) / (durationMs - introductionMs)) * 100));
      machine.style.setProperty('--fill', `${reducedMotion.matches ? (percent === 100 ? 100 : 0) : percent}%`);
      if (elapsed < durationMs) {
        frame = requestAnimationFrame(advance);
        return;
      }
      streams.forEach((stream) => { stream.hidden = true; });
      machine.setAttribute('aria-label', 'Café prêt');
      root.dataset.done = '';
      timer = window.setTimeout(finish, 1000);
    }

    signal?.addEventListener('abort', finish, { once: true });
    frame = requestAnimationFrame(advance);
  });
}
