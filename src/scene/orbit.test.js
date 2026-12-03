import { readFile } from 'node:fs/promises';
import { Box3, Vector3 } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { fitModel, orbitPose } from './orbit.js';

it('charge et centre les modèles de la Terre et de la Lune fournis dans Assets', async () => {
  const [earthFile, moonFile] = await Promise.all([
    readFile(new URL('../../Assets/earth.glb', import.meta.url)),
    readFile(new URL('../../Assets/moon.fbx', import.meta.url)),
  ]);
  const asBuffer = ({ buffer, byteOffset, byteLength }) => buffer.slice(byteOffset, byteOffset + byteLength);
  const earth = (await new GLTFLoader().parseAsync(asBuffer(earthFile), '')).scene;
  const moon = new FBXLoader().parse(asBuffer(moonFile), '');

  for (const [body, diameter] of [[earth, 3.04], [moon, 2.03]]) {
    const bounds = new Box3().setFromObject(fitModel(body, diameter));
    expect(bounds.getCenter(new Vector3()).length()).toBeCloseTo(0);
    expect(Math.max(...bounds.getSize(new Vector3()).toArray())).toBeCloseTo(diameter);
  }
});

it('recentre le modèle après un demi-tour et respecte le sens de rotation', () => {
  expect(orbitPose(0)).toEqual({ x: 0, z: 0, visible: true });
  expect(orbitPose(Math.PI).visible).toBe(false);
  expect(orbitPose(Math.PI / 4).x).toBeGreaterThan(0);
  expect(orbitPose(-Math.PI / 4).x).toBeLessThan(0);
  expect(orbitPose(2 * Math.PI).x).toBeCloseTo(0);
  expect(orbitPose(2 * Math.PI).visible).toBe(true);
});
