import { readFile } from 'node:fs/promises';
import { Box3, Vector3 } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { expect, it } from 'vitest';
import { flightPlan } from '../features/exploration/index.js';
import { fitModel, jumpPose } from './orbit.js';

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

it('prévoit un aller-retour entre la Terre et l’ISS', () => {
  expect(flightPlan).toEqual(['#/camp', '#/iss', '#/camp']);
});

it('accélère, avance vers la destination, puis ralentit avant l’arrivée', () => {
  expect(jumpPose(0)).toEqual({ approach: 0, speed: 0, phase: 'charge' });
  expect(jumpPose(340)).toEqual({ approach: 0.07, speed: 1, phase: 'warp' });
  expect(jumpPose(730).approach).toBeCloseTo(0.46);
  expect(jumpPose(1410).speed).toBeCloseTo(0.5);
  expect(jumpPose(1410).phase).toBe('brake');
  expect(jumpPose(1700)).toEqual({ approach: 1, speed: 0, phase: 'arrival' });
});
