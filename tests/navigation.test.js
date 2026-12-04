import { expect, it } from 'vitest';
import { routeFromURL, routeURL } from '../src/navigation.js';

it('sépare l’introduction, l’espace, le désert et le niveau lunaire', () => {
  expect(routeFromURL('http://127.0.0.1:8004/')).toBe('');
  expect(routeFromURL('http://127.0.0.1:8004/espace')).toBe('#/espace');
  expect(routeFromURL('http://127.0.0.1:8004/desert')).toBe('#/camp');
  expect(routeFromURL('http://127.0.0.1:8004/lune')).toBe('#/base-lunaire');
  expect(routeFromURL('http://127.0.0.1:8004/lune/')).toBe('#/base-lunaire');
  expect(routeFromURL('http://127.0.0.1:8004/espace?destination=lune')).toBe('#/lune');
  expect(routeFromURL('http://127.0.0.1:8004/espace?destination=iss')).toBe('#/iss');
  expect(routeFromURL('http://127.0.0.1:8004/iss/')).toBe('#/station');
  expect(routeURL('#/station', 'http://127.0.0.1:8004/espace?destination=iss').href).toBe('http://127.0.0.1:8004/iss');
});

it('conserve les paramètres de partie et produit des adresses sans fragment', () => {
  const address = 'http://127.0.0.1:8004/espace?seed=1234&protocole=balise-auto&destination=lune';
  expect(routeURL('#/base-lunaire', address).href).toBe('http://127.0.0.1:8004/lune?seed=1234&protocole=balise-auto');
  expect(routeURL('#/camp', address).pathname).toBe('/desert');
  expect(routeURL('#/lune', address).href).toBe(address);
  expect(routeURL('#/espace', address).searchParams.has('destination')).toBe(false);
});

it('reprend les anciennes adresses et permet un déploiement sous /public', () => {
  expect(routeFromURL('http://127.0.0.1:8004/#/lune')).toBe('#/lune');
  expect(routeURL('#/lune', 'http://127.0.0.1:8004/#/lune').pathname).toBe('/espace');
  expect(routeFromURL('http://127.0.0.1:8004/public/lune', '/public')).toBe('#/base-lunaire');
  expect(routeURL('#/camp', 'http://127.0.0.1:8004/public/espace', '/public').pathname).toBe('/public/desert');
});
