import { readFile } from 'node:fs/promises';
import { Box3, Vector3 } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { expect, it } from 'vitest';
import { fitModel, flightPose, makeFlightPath } from './orbit.js';

it('charge et centre les modèles de la Terre, de la Lune et du vaisseau', async () => {
  const [earthFile, moonFile, spaceshipFile] = await Promise.all([
    readFile(new URL('../../Assets/earth.glb', import.meta.url)),
    readFile(new URL('../../Assets/moon.fbx', import.meta.url)),
    readFile(new URL('../../Assets/spaceship.obj', import.meta.url), 'utf8'),
  ]);
  const asBuffer = ({ buffer, byteOffset, byteLength }) => buffer.slice(byteOffset, byteOffset + byteLength);
  const earth = (await new GLTFLoader().parseAsync(asBuffer(earthFile), '')).scene;
  const moon = new FBXLoader().parse(asBuffer(moonFile), '');
  const spaceship = new OBJLoader().parse(spaceshipFile);

  for (const [body, diameter] of [[earth, 3.04], [moon, 3.25], [spaceship, 1]]) {
    const bounds = new Box3().setFromObject(fitModel(body, diameter));
    expect(bounds.getCenter(new Vector3()).length()).toBeCloseTo(0);
    expect(Math.max(...bounds.getSize(new Vector3()).toArray())).toBeCloseTo(diameter);
  }
});

it('garde le départ, la Terre, l’ISS et la Lune dans l’ordre en portrait et en paysage', () => {
  for (const [width, height] of [[360, 800], [1280, 900]]) {
    const path = makeFlightPath(width, height);
    const stops = path.points.map((_, index) => path.getPoint(index / 3).x);
    expect(stops).toEqual([...stops].sort((a, b) => a - b));
    expect(stops[3] - stops[2]).toBeLessThan(stops[2] - stops[1]);
    expect(path.getPoint(2 / 3).distanceTo(path.points[2])).toBeCloseTo(0);
  }
});

it('termine le vol avant de zoomer et reprend le trajet dans les deux sens', () => {
  expect(flightPose(90, 0, 3, 0, 900).position).toBeGreaterThan(0);
  expect(flightPose(900, 0, 3, 0, 900)).toEqual({ overview: 1, position: 3, approach: 0 });
  expect(flightPose(1225, 0, 3, 0, 900).approach).toBeCloseTo(0.5);
  expect(flightPose(1550, 0, 3, 0, 900).approach).toBe(1);
  expect(flightPose(150, 2.5, 1, 300, 600).position).toBe(2.5);
  expect(flightPose(600, 2.5, 1, 300, 600).position).toBeCloseTo(1.75);
});
