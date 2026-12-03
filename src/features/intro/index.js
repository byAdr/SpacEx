const seenKey = 'mission-namib-intro-seen';

export function mountIntro(root) {
  const briefing = root.querySelector('[data-briefing]');
  const launch = root.querySelector('[data-launch]');
  const forceIntro = new URLSearchParams(window.location.search).get('intro') === '1';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let introAlreadySeen = false;
  let started = false;

  if (forceIntro) root.dataset.forceMotion = 'true';
  try {
    introAlreadySeen = !forceIntro && window.localStorage.getItem(seenKey) === 'true';
    window.localStorage.setItem(seenKey, 'true');
  } catch {
    // Storage can be unavailable in private or restricted browsing contexts.
  }

  function finishIntro(event) {
    if (event && event.target !== briefing) return;
    briefing.removeEventListener('animationend', finishIntro);
    briefing.hidden = true;
    root.dispatchEvent(new CustomEvent('missionnamib:launch', {
      bubbles: true,
      detail: { source: 'mission-intro' },
    }));
  }

  function launchMission(animate = true) {
    if (started) return;
    started = true;
    launch.disabled = true;
    if (!animate || (reducedMotion.matches && !forceIntro)) finishIntro();
    else {
      briefing.classList.add('is-launching');
      briefing.addEventListener('animationend', finishIntro);
    }
  }

  launch.addEventListener('click', () => launchMission());
  if (introAlreadySeen) launchMission(false);
}