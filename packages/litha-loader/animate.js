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

export function start(root, { signal } = {}) {
  const machine = root.querySelector('.machine');
  const streams = root.querySelectorAll('.stream');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const durationMs = 2000;
  const introductionMs = reducedMotion.matches ? 0 : 580;
  let started;
  let progress;
  let stopping = false;
  let frame;
  let timer;
  let resolve;
  const done = new Promise((finish) => { resolve = finish; });

  function finish() {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', finish);
    resolve();
  }

  function schedule() {
    if (started !== undefined && frame === undefined && timer === undefined && !signal?.aborted) {
      frame = requestAnimationFrame(advance);
    }
  }

  function advance(now) {
    frame = undefined;
    const elapsed = Math.min(durationMs, now - started);
    if (elapsed >= introductionMs) root.dataset.pouring = '';
    const brewed = Math.floor(Math.max(0, elapsed - introductionMs) / (durationMs - introductionMs) * 100);
    const percent = Math.min(brewed, stopping ? 100 : Math.min(progress ?? 90, 95));
    machine.style.setProperty('--fill', `${reducedMotion.matches && percent < 100 ? 0 : percent}%`);
    if (elapsed < durationMs) {
      schedule();
    } else if (stopping) {
      streams.forEach((stream) => { stream.hidden = true; });
      machine.setAttribute('aria-label', 'Café prêt');
      root.dataset.done = '';
      timer = window.setTimeout(finish, 1000);
    }
  }

  if (signal?.aborted) finish();
  else {
    signal?.addEventListener('abort', finish, { once: true });
    preloadArtwork(root).then(() => {
      if (signal?.aborted) return;
      root.dataset.ready = '';
      started = performance.now();
      schedule();
    }, finish);
  }

  return {
    setProgress(percent) {
      if (!Number.isFinite(percent)) return;
      progress = Math.max(0, Math.min(100, percent));
      schedule();
    },
    stop() {
      stopping = true;
      schedule();
      return done;
    },
  };
}
