export function createRouter({ routes, root, error, mission }) {
  let active;

  return {
    async show(hash, { focus = true } = {}) {
      active?.abort();
      const controller = new AbortController();
      active = controller;
      const { signal } = controller;
      const route = hash ? hash.slice(2) : 'exploration';
      const known = (!hash || hash.startsWith('#/')) && Object.hasOwn(routes, route);
      const view = routes[known ? route : 'exploration'];

      for (const { link } of Object.values(routes)) {
        link.removeAttribute('aria-current');
      }
      if (known) view.link.setAttribute('aria-current', 'page');
      error.textContent = known ? '' : 'Destination inconnue. Les liens de l’exploration restent disponibles.';
      root.replaceChildren(view.template.content.cloneNode(true));
      const heading = root.querySelector('h2');
      if (focus) heading?.focus();

      try {
        const { mount } = await view.load();
        if (!signal.aborted) mount({ root, mission, signal });
      } catch {
        if (signal.aborted) return;
        controller.abort();
        error.textContent = 'Cette vue n’a pas pu démarrer. Choisissez une destination dans la navigation ou rechargez la page.';
      }
    },
  };
}
