import {
  AmbientLight, Box3, BoxGeometry, CircleGeometry, DirectionalLight, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';
import spaceshipUrl from '../../Assets/spaceship.obj?url';

const chargeDuration = 340;
const warpDuration = 780;
const brakeDuration = 580;
const jumpDuration = chargeDuration + warpDuration + brakeDuration;

export function fitModel(model, diameter) {
  const bounds = new Box3().setFromObject(model);
  const { x, y, z } = bounds.getSize(new Vector3());
  const container = new Group();
  model.position.sub(bounds.getCenter(new Vector3()));
  container.add(model);
  container.scale.setScalar(diameter / Math.max(x, y, z));
  return container;
}

function ease(progress) {
  return (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, progress)))) / 2;
}

export function jumpPose(elapsed) {
  const charge = ease(elapsed / chargeDuration);
  const warp = ease((elapsed - chargeDuration) / warpDuration);
  const brake = ease((elapsed - chargeDuration - warpDuration) / brakeDuration);
  let phase = 'charge';
  if (elapsed >= jumpDuration) phase = 'arrival';
  else if (elapsed >= chargeDuration + warpDuration) phase = 'brake';
  else if (elapsed >= chargeDuration) phase = 'warp';
  return {
    approach: 0.07 * charge + 0.78 * warp + 0.15 * brake,
    speed: charge * (1 - brake),
    phase,
  };
}

function disposeModels(models) {
  const resources = new Set();
  for (const model of models) {
    model.traverse((object) => {
      const { geometry, material } = object;
      if (object.isInstancedMesh) resources.add(object);
      if (geometry) resources.add(geometry);
      for (const surface of [material].flat()) {
        if (!surface) continue;
        if (surface.map) resources.add(surface.map);
        resources.add(surface);
      }
    });
  }
  resources.forEach((resource) => resource.dispose());
}

async function fetchModel(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Modèle 3D indisponible (${response.status})`);
  return response.arrayBuffer();
}

function makeStation() {
  const station = new Group();
  const geometry = new BoxGeometry();
  const hull = new MeshLambertMaterial({ color: '#d8e2eb' });
  const solar = new MeshLambertMaterial({ color: '#4673b8' });
  for (const [material, x, width, height, depth] of [
    [hull, 0, 1.7, 0.08, 0.1],
    [hull, 0, 0.32, 0.25, 0.67],
    [solar, -0.59, 0.41, 0.055, 0.82],
    [solar, 0.59, 0.41, 0.055, 0.82],
  ]) {
    const part = new Mesh(geometry, material);
    part.position.x = x;
    part.scale.set(width, height, depth);
    station.add(part);
  }
  station.rotation.set(0.52, -0.35, -0.24);
  return station;
}

export async function mountOrbit({ viewport, signal, onContextLost, onFrame, reducedMotion }) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new Scene();
  const camera = new PerspectiveCamera(44, 1, 0.1, 150);
  let frame;
  let resize;

  signal.addEventListener('abort', () => {
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeModels([scene]);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.prepend(canvas);

  const [earthData, moonData] = await Promise.all([fetchModel(earthUrl, signal), fetchModel(moonUrl, signal)]);
  if (signal.aborted) return;
  const { scene: earthModel } = await new GLTFLoader().parseAsync(earthData, '');
  if (signal.aborted) {
    disposeModels([earthModel]);
    return;
  }

  const earth = fitModel(earthModel, 1);
  earth.rotation.set(-0.15, -1.4, -0.07);
  scene.add(earth);
  const moonModel = new FBXLoader().parse(moonData, '');
  const moonSurfaces = new Set();
  moonModel.traverse(({ material }) => {
    for (const surface of [material].flat()) {
      if (surface?.color) moonSurfaces.add(surface);
    }
  });
  moonSurfaces.forEach(({ color }) => color.multiplyScalar(5));
  const moon = fitModel(moonModel, 1);
  moon.rotation.set(0.12, -0.55, -0.3);
  const station = fitModel(makeStation(), 1);
  const models = new Map([
    ['earth', { model: earth, scale: earth.scale.x, size: 5.3 }],
    ['station', { model: station, scale: station.scale.x, size: 4.6 }],
    ['moon', { model: moon, scale: moon.scale.x, size: 5.1 }],
  ]);
  let target = models.get('earth');

  const ship = new Group();
  const starMaterial = new MeshBasicMaterial({ color: '#b8dcff' });
  const stars = new InstancedMesh(new BoxGeometry(), starMaterial, 144);
  stars.frustumCulled = false;
  const seeds = Array.from({ length: stars.count }, () => ({
    x: (Math.random() - 0.5) * 90,
    y: (Math.random() - 0.5) * 65,
    depth: Math.random() * 98,
    size: 0.025 + Math.random() * 0.065,
  }));
  const sun = new DirectionalLight('#e5f3ff', 2.4);
  sun.position.set(-4, 5, 6);
  scene.add(station, moon, ship, stars, new AmbientLight('#b7c8f5', 1.15), sun);

  const fovSlope = Math.tan(camera.fov * Math.PI / 360);
  const starTransform = new Matrix4();
  const projected = new Vector3();
  const swaySeed = Math.random() * Math.PI * 2;
  let width = 0;
  let height = 0;
  let previousTime;
  let elapsedTime = 0;
  let distance = 0;
  let flight;
  let arrived = false;

  function schedule() {
    if (frame === undefined && !document.hidden && !signal.aborted) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = undefined;
    if (!width || !height || document.hidden || signal.aborted) return;
    const reduced = reducedMotion.matches;
    const delta = reduced || previousTime === undefined ? 0 : Math.min(0.06, (now - previousTime) / 1000);
    previousTime = now;
    elapsedTime += delta;
    const pose = flight ? jumpPose(reduced ? jumpDuration : now - flight.started) : {
      approach: arrived ? 1 : 0,
      speed: 0,
      phase: arrived ? 'arrival' : 'cruise',
    };
    const t = elapsedTime + swaySeed;
    const sway = reduced ? 0 : (Math.sin(t * 0.83) + 0.42 * Math.sin(t * 1.49)) * (1 - 0.67 * pose.speed);
    camera.position.x = sway * 0.12;
    camera.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.05;

    distance += delta * (5.5 + 150 * pose.speed);
    seeds.forEach(({ x, y, depth, size }, index) => {
      const z = 2.2 + ((depth - distance) % 98 + 98) % 98;
      const length = Math.min(z * 0.88, 0.10 + 26 * pose.speed);
      starTransform.makeScale(size, size, length).setPosition(x, y, -z);
      stars.setMatrixAt(index, starTransform);
    });
    stars.instanceMatrix.needsUpdate = true;

    const shipDepth = 4.1 + 1.0 * pose.speed;
    const shipHeight = shipDepth * 2 * fovSlope;
    const shipSpan = shipHeight * Math.min(camera.aspect, 1);
    const shipAltitude = 0.275 - 0.145 * pose.approach;
    ship.position.set(sway * shipSpan * 0.075, -shipHeight * shipAltitude + sway * shipSpan * 0.03, -shipDepth);
    ship.rotation.set(-0.10 + 0.04 * sway, 0.12 * sway, -0.12 * sway);
    ship.scale.setScalar(shipSpan * (0.52 - 0.10 * pose.speed));

    const depth = 60 - 46.5 * pose.approach;
    const viewHeight = depth * 2 * fovSlope;
    const size = target.size * Math.min(1, camera.aspect * 1.35);
    target.model.position.set(
      viewHeight * camera.aspect * 0.12 * pose.approach, viewHeight * (0.15 + 0.035 * pose.approach), -depth,
    );
    target.model.scale.setScalar(size * target.scale);

    renderer.render(scene, camera);
    projected.copy(target.model.position).project(camera);
    onFrame({
      x: (projected.x / 2 + 0.5) * width,
      y: (0.5 - projected.y / 2) * height,
      diameter: size / viewHeight * height,
      phase: pose.phase,
      speed: pose.speed,
    });

    if (flight && pose.phase === 'arrival') {
      const { onDone } = flight;
      flight = undefined;
      arrived = true;
      onDone?.();
    }
    if (!reduced) schedule();
  }

  function resetFrame() {
    cancelAnimationFrame(frame);
    frame = undefined;
    previousTime = undefined;
    schedule();
  }

  function aimAt(id) {
    target = models.get(id);
    models.forEach(({ model }) => { model.visible = model === target.model; });
    flight = undefined;
    arrived = false;
    resetFrame();
  }

  function navigate(immediate, onDone) {
    flight = { started: performance.now() - (immediate ? jumpDuration : 0), onDone };
    resetFrame();
  }

  resize = new ResizeObserver(() => {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    schedule();
  });
  resize.observe(viewport);
  document.addEventListener('visibilitychange', resetFrame, { signal });
  reducedMotion.addEventListener('change', resetFrame, { signal });
  aimAt('earth');

  fetchModel(spaceshipUrl, signal).then((data) => {
    if (signal.aborted) return;
    const model = new OBJLoader().parse(new TextDecoder().decode(data));
    const colors = new Map([
      ['lambert2SG', '#a8bed9'],
      ['lambert3SG', '#79dfc8'],
      ['lambert4SG', '#425779'],
    ]);
    model.traverse(({ material }) => {
      for (const surface of [material].flat()) {
        if (surface?.color) surface.color.set(colors.get(surface.name) ?? '#a8bed9');
      }
    });
    const fitting = fitModel(model, 1);
    // The OBJ's nose points along +Z and the camera looks along -Z.
    fitting.rotation.y = Math.PI;
    ship.add(fitting);

    const engine = new CircleGeometry(0.034, 12);
    const engineLight = new MeshBasicMaterial({ color: '#a9eeff' });
    for (const side of [-1, 1]) {
      const glow = new Mesh(engine, engineLight);
      glow.position.set(side * 0.116, 0, 0.505);
      ship.add(glow);
    }
    schedule();
  }).catch(() => {
    // The destination links still work if the spaceship asset fails.
  });

  return { aimAt, navigate };
}
