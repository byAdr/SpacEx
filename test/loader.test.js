import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { clampProgress, drinks, indeterminateFill, nextFill } from '../index.js';

test('borne la progression entre 0 et 100 et ignore les valeurs invalides', () => {
  assert.equal(clampProgress(-5), 0);
  assert.equal(clampProgress(42), 42);
  assert.equal(clampProgress(180), 100);
  assert.equal(clampProgress(Number.NaN), null);
  assert.equal(clampProgress(undefined), null);
});

test('remplit la tasse à vitesse limitée sans jamais la vider', () => {
  assert.equal(nextFill(0, 100, 500, 0.05), 25);
  assert.equal(nextFill(90, 100, 1000, 0.05), 100);
  assert.equal(nextFill(60, 40, 1000, 0.05), 60);
  assert.equal(nextFill(10, 50, -100, 0.05), 10);
});

test('ralentit en durée indéterminée sans atteindre le plafond', () => {
  assert.equal(indeterminateFill(0), 0);
  assert.ok(Math.abs(indeterminateFill(2500) - 46) < 1e-9);
  assert.ok(indeterminateFill(5000) - indeterminateFill(2500) < indeterminateFill(2500));
  assert.ok(indeterminateFill(600000) <= 92);
});

test('propose les trois boissons documentées', () => {
  assert.deepEqual(drinks, ['espresso', 'long', 'cappuccino']);
});

test('publie tous les fichiers référencés par le CSS', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const css = readFileSync(new URL('../loader.css', import.meta.url), 'utf8');
  const used = [...css.matchAll(/url\('\.\/(assets\/[^']+)'\)/g)].map(([, file]) => file);
  assert.ok(used.length > 0);
  for (const file of used) {
    assert.ok(pkg.files.includes(file), `${file} absent de package.json#files`);
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} introuvable`);
  }
});
