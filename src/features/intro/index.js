const seenKey = 'mission-spacex-intro-seen';

export function mountIntro(root) {
  const briefing = root.querySelector('[data-briefing]');
  const launch = root.querySelector('[data-launch]');
  const forceIntro = new URLSearchParams(window.location.search).get('intro') === '1';
  const isReload = window.performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let skipIntro = false;
  let started = false;
  let launchedByClick = false;

  if (forceIntro) root.dataset.forceMotion = 'true';
  try {
    const seen = window.localStorage.getItem(seenKey) ?? window.localStorage.getItem('mission-namib-intro-seen');
    skipIntro = Boolean(window.location.hash) && !forceIntro && !isReload && seen === 'true';
    window.localStorage.setItem(seenKey, 'true');
  } catch {
    // Storage can be unavailable in private or restricted browsing contexts.
  }

  function finishIntro(event) {
    if (event && event.target !== briefing) return;
    briefing.removeEventListener('animationend', finishIntro);
    briefing.hidden = true;
    root.dispatchEvent(new CustomEvent('missionspacex:launch', {
      bubbles: true,
      detail: { source: 'mission-intro', launchedByClick },
    }));
  }

  function launchMission(byClick = true) {
    if (started) return;
    started = true;
    launchedByClick = byClick;
    launch.disabled = true;
    if (!byClick || (reducedMotion.matches && !forceIntro)) finishIntro();
    else {
      briefing.classList.add('is-launching');
      briefing.addEventListener('animationend', finishIntro);
    }
  }

  launch.addEventListener('click', () => launchMission());
  briefing.addEventListener('dblclick', () => {
    const reveal = launch.closest('.briefing-actions').getAnimations()
      .find(({ animationName }) => animationName === 'launch-control-reveal');
    reveal?.finish();
  }, { once: true });
  if (skipIntro) launchMission(false);
}
