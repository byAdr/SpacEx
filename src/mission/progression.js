export const moonLockMessage = 'Base lunaire verrouillée : terminez le Désert du Namib pour débloquer la Lune.';

export function canEnterRoute(route, namibComplete) {
  return !['#/lune', '#/base-lunaire'].includes(route) || namibComplete === true;
}
