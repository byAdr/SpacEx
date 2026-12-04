import {
  AmbientLight, Box3, BoxGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, Group, MathUtils,
  Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, TorusGeometry, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';
import { createCabin } from './cabin.js';
import { projectConsole } from './console-projection.js';

function fit(model, size) {
  const box = new Box3().setFromObject(model);
  const extent = box.getSize(new Vector3());
  model.position.sub(box.getCenter(new Vector3()));
  const group = new Group();
  group.add(model);
  group.scale.setScalar(size / Math.max(extent.x, extent.y, extent.z));
  return group;
}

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

function createSurface(targetId) {
  const moon = targetId === 'moon';
  const surface = new Group();
  const ground = new MeshStandardMaterial({ color: moon ? '#7a7a83' : '#bc8659', roughness: 1 });
  const ridges = new MeshStandardMaterial({ color: moon ? '#656878' : '#916447', roughness: 1, flatShading: true });
  const fabric = new MeshStandardMaterial({ color: moon ? '#d0dbe2' : '#edd4ad', roughness: .78 });
  const panels = new MeshStandardMaterial({ color: moon ? '#42627c' : '#7b5243', roughness: .63 });
  const floor = addPart(surface, new PlaneGeometry(110, 110), ground, 0, -2.8, -56);
  floor.rotation.x = -Math.PI / 2;
  const dune = new ConeGeometry(1, 1, 5);
  for (const [x, z, width, height] of [[-17, -47, 19, 6], [14, -48, 23, 8], [-7, -57, 14, 8], [5, -63, 23, 7]]) {
    const ridge = addPart(surface, dune, ridges, x, -2.8 + height / 2, z);
    ridge.scale.set(width, height, 7);
    ridge.rotation.y = x * .26;
  }
  if (moon) {
    addPart(surface, new CylinderGeometry(.85, .85, 3.8, 8), fabric, 0, -1.97, -14).rotation.z = Math.PI / 2;
    addPart(surface, new BoxGeometry(1.55, .08, .95), panels, 2.8, -1.45, -14).rotation.x = .27;
    addPart(surface, new CylinderGeometry(.04, .07, 1.9, 8), fabric, -2.4, -1.9, -15);
  } else {
    addPart(surface, new BoxGeometry(2.6, .68, 1.65), fabric, 0, -2.46, -13.8);
    const roof = addPart(surface, new CylinderGeometry(1.15, 1.15, 1.85, 3), panels, 0, -2.1, -13.8);
    roof.rotation.set(-Math.PI / 2, 0, 0);
    addPart(surface, new ConeGeometry(.76, 1.15, 4), fabric, 2.15, -2.22, -15);
  }
  return surface;
}

export async function mountCockpit({
  viewport, targetId, signal, reducedMotion, getProgress, onContextLost, onConsoleLayout, onReady,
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
  const { cabin, screens } = createCabin();
  scene.add(cabin);
  const docking = targetId === 'station';
  let exterior;
  let surface;
  let resize;
  let frame;
  let previousTime;
  let rotation = 0;
  let width = 0;
  let height = 0;
  let layoutDirty = true;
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
    const amount = getProgress();
    const approach = MathUtils.smoothstep(amount, 0, 1);
    const elapsed = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, .05);
    previousTime = now;
    if (!reducedMotion.matches && amount < 1) rotation += elapsed * (docking ? .11 : .18);

    if (docking) {
      exterior.rotation.set(.1 * (1 - approach), (.22 + Math.sin(rotation) * .17) * (1 - approach), .14 * (1 - approach));
      exterior.position.set(0, 3.1 - approach * 1.65, -18 + approach * 11);
    } else {
      exterior.rotation.y = rotation;
      exterior.position.set(0, 3.4 + MathUtils.smoothstep(amount, .42, .84) * 13, -17 + approach * 4);
      exterior.visible = amount < .84;
      const descent = MathUtils.smoothstep(amount, .32, 1);
      surface.visible = descent > 0;
      surface.position.y = -7 * (1 - descent);
    }

    if (layoutDirty) {
      camera.updateMatrixWorld();
      cabin.updateMatrixWorld(true);
      onConsoleLayout(projectConsole(screens, cabin.matrixWorld, camera, width, height));
      layoutDirty = false;
    }
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady?.();
    }
    if (!reducedMotion.matches && amount < 1) refresh();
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
      exterior = fit(createStation(), 5.2);
    } else {
      const file = await fetchModel(targetId === 'moon' ? moonUrl : earthUrl, signal);
      const model = targetId === 'moon'
        ? new FBXLoader().parse(file, '')
        : (await new GLTFLoader().parseAsync(file, '')).scene;
      if (signal.aborted) {
        disposeTree(model);
        return;
      }
      exterior = fit(model, targetId === 'moon' ? 3.9 : 5.1);
      surface = createSurface(targetId);
      scene.add(surface);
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
      layoutDirty = true;
      refresh();
    });
    resize.observe(viewport);

  } catch (error) {
    stop();
    throw error;
  }

  return { refresh };
}
