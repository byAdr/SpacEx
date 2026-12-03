import { expect, it, vi } from 'vitest';
import { createRouter } from '../src/router.js';

function fakeView(load) {
  return {
    load,
    link: { setAttribute: vi.fn(), removeAttribute: vi.fn() },
    template: { content: { cloneNode: vi.fn() } },
  };
}

it('annule la vue précédente et ignore un import résolu après la navigation', async () => {
  const stop = vi.fn();
  const lateMount = vi.fn();
  const exploration = fakeView(async () => ({
    mount({ signal }) { signal.addEventListener('abort', stop, { once: true }); },
  }));
  const pending = Promise.withResolvers();
  const camp = fakeView(() => pending.promise);
  const error = {};
  const focus = vi.fn();
  const root = { replaceChildren: vi.fn(), querySelector: () => ({ focus }) };
  const router = createRouter({ routes: { exploration, camp }, root, error, mission: {} });

  await router.show('', { focus: false });
  expect(focus).not.toHaveBeenCalled();
  const openingCamp = router.show('#/camp');
  await router.show('#/inconnue');
  pending.resolve({ mount: lateMount });
  await openingCamp;

  expect(stop).toHaveBeenCalledTimes(1);
  expect(lateMount).not.toHaveBeenCalled();
  expect(error.textContent).toContain('Destination inconnue');
  expect(exploration.template.content.cloneNode).toHaveBeenCalledTimes(2);
  expect(focus).toHaveBeenCalledTimes(2);
});
