import './camp.css';

export function createCamp(parent) {
  const section = document.createElement('section');
  section.hidden = true;
  section.className = 'camp';
  section.innerHTML = `
    <a class="camp-button" href="#/exploration">← Retour au globe</a>
    <header>
      <p class="camp-kicker">Mission Namib</p>
      <h1>Camp dans le Namib</h1>
      <p>Préparer le raid de 4 jours : Sesriem → Dune 45 → Sossusvlei.</p>
    </header>
    <div class="camp-viewport" data-camp-viewport></div>
    <p data-camp-status role="status"></p>
    <button class="camp-button" type="button" data-camp-retry hidden>Réessayer</button>
    <p class="camp-note">Représentation hors échelle</p>`;
  parent.append(section);

  const viewport = section.querySelector('[data-camp-viewport]');
  const status = section.querySelector('[data-camp-status]');
  const retry = section.querySelector('[data-camp-retry]');
  let controller;

  async function show() {
    controller?.abort();
    const attempt = new AbortController();
    controller = attempt;
    section.hidden = false;
    retry.hidden = true;
    status.textContent = 'Chargement du camp…';

    function fail() {
      if (attempt.signal.aborted) return;
      attempt.abort();
      status.textContent = 'La vue 3D du camp est indisponible.';
      retry.hidden = false;
    }

    try {
      const { mountCamp } = await import('../../scene/camp.js');
      if (attempt.signal.aborted) return;
      await mountCamp({ viewport, signal: attempt.signal, onContextLost: fail });
      if (!attempt.signal.aborted) status.textContent = '';
    } catch {
      fail();
    }
  }

  function hide() {
    controller?.abort();
    section.hidden = true;
  }

  retry.addEventListener('click', show);
  return { show, hide };
}
