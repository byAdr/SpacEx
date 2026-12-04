import { readFile } from 'node:fs/promises';
import { Box3, Raycaster, Vector3 } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { expect, it } from 'vitest';
import { orbitDestinations } from '../features/exploration/index.js';
import { earthSites, fitModel, flightPose, jumpPose } from './orbit.js';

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

  const fittedEarth = fitModel(earth, 1);
  for (const body of [fittedEarth, fitModel(moon, 1), fitModel(spaceship, 1)]) {
    const bounds = new Box3().setFromObject(body);
    expect(bounds.getCenter(new Vector3()).length()).toBeCloseTo(0);
    expect(Math.max(...bounds.getSize(new Vector3()).toArray())).toBeCloseTo(1);
  }

  const sites = earthSites(fittedEarth);
  expect(sites.map(({ id }) => id)).toEqual(['namib', 'chartres', 'namibia']);
  const ray = new Raycaster();
  for (const { position } of sites) {
    const outward = fittedEarth.localToWorld(position.clone()).normalize();
    ray.set(outward.clone().multiplyScalar(2), outward.negate());
    expect(ray.intersectObject(fittedEarth, true)[0]?.object.material.name).toBe('green');
  }
  fittedEarth.rotation.set(-0.15, -1.4, -0.07);
  fittedEarth.updateMatrixWorld(true);
  const [namib, chartres, namibia] = sites.map(({ position }) => fittedEarth.localToWorld(position.clone()));
  expect(namib.y).toBeLessThan(0);
  expect(chartres.y).toBeGreaterThan(0);
  expect(namib.z).toBeGreaterThan(0.25);
  expect(chartres.z).toBeGreaterThan(0.25);
  expect(namibia.y).toBeLessThan(0);
  expect(namibia.z).toBeGreaterThan(0.25);
});

it('garde une destination accessible depuis chaque orbite', () => {
  expect(orbitDestinations.get('earth')).toEqual(['station', 'moon']);
  expect(orbitDestinations.get('station')).toContain('earth');
  expect(orbitDestinations.get('moon')).toEqual(['earth']);
});

it('accélère, avance vers la destination, puis ralentit avant l’arrivée', () => {
  expect(jumpPose(0)).toEqual({ approach: 0, speed: 0, phase: 'charge' });
  expect(jumpPose(340)).toEqual({ approach: 0.07, speed: 1, phase: 'warp' });
  expect(jumpPose(730).approach).toBeCloseTo(0.46);
  expect(jumpPose(1410).speed).toBeCloseTo(0.5);
  expect(jumpPose(1410).phase).toBe('brake');
  expect(jumpPose(1700)).toEqual({ approach: 1, speed: 0, phase: 'arrival' });
});

it('termine le virage avant de prendre de la vitesse et conserve le cap jusqu’au freinage', () => {
  const alignment = 600;
  expect(flightPose(300, alignment)).toMatchObject({ phase: 'align', speed: 0, approach: 0, settle: 0 });
  expect(flightPose(300, alignment).align).toBeCloseTo(0.5);
  expect(flightPose(600, alignment)).toMatchObject({ phase: 'charge', align: 1, speed: 0 });
  expect(flightPose(1200, alignment)).toMatchObject({ phase: 'warp', align: 1, settle: 0 });
  expect(flightPose(2010, alignment).settle).toBeCloseTo(0.5);
  expect(flightPose(2300, alignment)).toMatchObject({ phase: 'arrival', settle: 1 });
});
