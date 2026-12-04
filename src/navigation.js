// Les anciens fragments restent acceptés, mais la barre d'adresse utilise des chemins.
const paths = new Map([
  ['#/espace', ['/espace', null]],
  ['#/iss', ['/espace', 'iss']],
  ['#/lune', ['/espace', 'lune']],
  ['#/camp', ['/desert', null]],
  ['#/base-lunaire', ['/lune', null]],
  ['#/station', ['/iss', null]],
]);

const appBase = () => document.documentElement.dataset.appBase ?? '';

export function routeFromURL(url, base = '') {
  const address = new URL(url, 'http://localhost');
  if (paths.has(address.hash)) return address.hash;
  const path = address.pathname.replace(/\/+$/, '') || '/';
  if (path === `${base}/desert` || path === `${base}/namib`) return '#/camp';
  if (path === `${base}/lune`) return '#/base-lunaire';
  if (path === `${base}/iss`) return '#/station';
  if (path === `${base}/espace`) {
    const destination = address.searchParams.get('destination');
    return destination === 'lune' ? '#/lune' : destination === 'iss' ? '#/iss' : '#/espace';
  }
  return '';
}

export const currentRoute = () => routeFromURL(window.location.href, appBase());

export function routeURL(route, address, base = '') {
  const [path, destination] = paths.get(route);
  const url = new URL(address);
  url.pathname = base + path;
  url.hash = '';
  url.searchParams.delete('destination');
  url.searchParams.delete('intro');
  if (destination) url.searchParams.set('destination', destination);
  return url;
}

export function navigate(route, { replace = false, notify = true } = {}) {
  const url = routeURL(route, window.location.href, appBase());
  window.history[replace ? 'replaceState' : 'pushState'](window.history.state, '', url);
  if (notify) window.dispatchEvent(new Event('mission:navigate'));
}

export function normalizeLegacyRoute() {
  if (paths.has(window.location.hash)) navigate(window.location.hash, { replace: true, notify: false });
}
