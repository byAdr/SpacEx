import {
  AmbientLight, BoxGeometry, CylinderGeometry, DirectionalLight, Group, MathUtils,
  Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, TorusGeometry, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';
import { createCabin } from './cabin.js';
import { fitModel } from './orbit.js';

function disposeTree(group) {
  const resources = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    for (const surface of [material].flat()) {
      if (!surface) continue;
      resources.add(surface);
      for (const value of Object.values(surface)) {
        if (value?.isTexture) resources.add(value);
      }
    }
  });
  for (const resource of resources) resource.dispose();
}

async function fetchModel(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Modèle 3D indisponible (' + response.status + ')');
  return response.arrayBuffer();
}

function addPart(group, geometry, material, x, y, z) {
  const part = new Mesh(geometry, material);
  part.position.set(x, y, z);
  group.add(part);
  return part;
}

function createStation() {
  const station = new Group();
  const hull = new MeshStandardMaterial({ color: '#b7c5cf', roughness: .48 });
  const panels = new MeshStandardMaterial({ color: '#315b85', emissive: '#102335', roughness: .55 });
  const braces = new MeshStandardMaterial({ color: '#7890a3', roughness: .48 });
  addPart(station, new BoxGeometry(6.6, .18, .19), braces, 0, 0, 0);
  const panel = new BoxGeometry(1.05, 2.4, .045);
  for (const x of [-2.7, -1.5, 1.5, 2.7]) addPart(station, panel, panels, x, .12, 0);
  addPart(station, new CylinderGeometry(.39, .39, 2, 16), hull, 0, .1, 0).rotation.z = Math.PI / 2;
  addPart(station, new CylinderGeometry(.34, .34, 1.65, 16), hull, 0, .1, .53).rotation.x = Math.PI / 2;
  addPart(station, new TorusGeometry(.31, .06, 8, 24), braces, 0, .1, 1.39);
  return station;
}

export async function mountCockpit({
  viewport, targetId, signal, reducedMotion, onContextLost, onReady,
}) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  viewport.append(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(52, 1, 0.06, 160);
  camera.lookAt(0, 0, -1);
  const sun = new DirectionalLight('#e5f3ff', 2.6);
  sun.position.set(-5, 6, 2.5);
  scene.add(sun, new AmbientLight('#d5e8ff', 1.25));
  const cabin = createCabin();
  scene.add(cabin);
  const docking = targetId === 'station';
  let exterior;
  let resize;
  let frame;
  let previousTime;
  let rotation = targetId === 'earth' ? -1.4 : 0;
  let width = 0;
  let height = 0;
  let stopped = false;
  let ready = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeTree(scene);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }
  signal.addEventListener('abort', stop, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });

  function refresh() {
    if (width && frame === undefined && !stopped && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = undefined;
    if (stopped || document.hidden) return;
    const elapsed = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, .05);
    previousTime = now;
    if (!reducedMotion.matches) rotation += elapsed * (docking ? .11 : .18);
    if (docking) {
      exterior.rotation.set(.1, .22 + Math.sin(rotation) * .17, .14);
    } else {
      exterior.rotation.y = rotation;
    }
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady?.();
    }
    if (!reducedMotion.matches) refresh();
  }

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    frame = undefined;
    previousTime = undefined;
    refresh();
  }, { signal });
  reducedMotion.addEventListener('change', refresh, { signal });

  try {
    if (docking) {
      exterior = fitModel(createStation(), 5.2);
      exterior.position.set(0, 3.1, -18);
    } else {
      const file = await fetchModel(targetId === 'moon' ? moonUrl : earthUrl, signal);
      const model = targetId === 'moon'
        ? new FBXLoader().parse(file, '')
        : (await new GLTFLoader().parseAsync(file, '')).scene;
      if (signal.aborted) {
        disposeTree(model);
        return;
      }
      exterior = fitModel(model, targetId === 'moon' ? 3.9 : 5.1);
      exterior.position.set(0, 3.4, -17);
    }
    scene.add(exterior);

    resize = new ResizeObserver(() => {
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      cabin.scale.x = MathUtils.clamp(camera.aspect / 1.6, .25, 2.8);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      refresh();
    });
    resize.observe(viewport);

  } catch (error) {
    stop();
    throw error;
  }
}
