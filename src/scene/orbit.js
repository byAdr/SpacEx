import {
  AmbientLight, Box3, DirectionalLight, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';

export function fitModel(model, diameter) {
  const bounds = new Box3().setFromObject(model);
  const { x, y, z } = bounds.getSize(new Vector3());
  const container = new Group();
  model.position.sub(bounds.getCenter(new Vector3()));
  container.add(model);
  container.scale.setScalar(diameter / Math.max(x, y, z));
  return container;
}

export function orbitPose(angle) {
  const depth = Math.cos(angle);
  return { x: 2.85 * Math.sin(angle), z: 1.65 * (depth - 1), visible: depth >= -0.035 };
}

function disposeModels(models) {
  const resources = new Set();
  for (const model of models) {
    model.traverse(({ geometry, material }) => {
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

export async function mountOrbit({ viewport, signal, onContextLost, selected }) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 45);
  camera.position.z = 6.4;
  let angle = selected * Math.PI;
  let resize;
  let frame;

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

  const [earthData, moonData] = await Promise.all([
    fetchModel(earthUrl, signal),
    fetchModel(moonUrl, signal),
  ]);
  if (signal.aborted) return;
  const { scene: earthModel } = await new GLTFLoader().parseAsync(earthData, '');
  if (signal.aborted) {
    disposeModels([earthModel]);
    return;
  }

  const earth = fitModel(earthModel, 3.04);
  scene.add(earth);
  const moonModel = new FBXLoader().parse(moonData, '');
  const moonSurfaces = new Set();
  moonModel.traverse(({ material }) => {
    for (const surface of [material].flat()) {
      if (surface?.color) moonSurfaces.add(surface);
    }
  });
  moonSurfaces.forEach(({ color }) => color.multiplyScalar(4));
  const moon = fitModel(moonModel, 2.03);
  moon.rotation.set(0.12, -0.55, -0.3);

  const sun = new DirectionalLight('#fff0df', 2.4);
  sun.position.set(-4, 5, 6);
  scene.add(moon, new AmbientLight('#bcccee', 1.1), sun);

  function draw() {
    if (document.hidden || signal.aborted) return;
    const earthPose = orbitPose(angle);
    const moonPose = orbitPose(angle + Math.PI);
    earth.position.set(earthPose.x, 0, earthPose.z);
    moon.position.set(moonPose.x, 0, moonPose.z);
    earth.visible = earthPose.visible;
    moon.visible = moonPose.visible;
    earth.rotation.set(-0.15, -1.4 - earthPose.x * 0.23, -0.07);
    moon.rotation.y = -0.55 - moonPose.x * 0.23;
    renderer.render(scene, camera);
  }

  function resizeViewport() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    if (!width || !height) return;

    camera.aspect = width / height;
    camera.position.z = Math.max(6.4, 5.7 / camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }

  resize = new ResizeObserver(resizeViewport);
  resize.observe(viewport);
  document.addEventListener('visibilitychange', draw, { signal });
  resizeViewport();

  return {
    turn(direction, immediate, onDone) {
      const start = angle;
      const target = start + direction * Math.PI;
      const started = performance.now();

      function finish() {
        angle = target % (2 * Math.PI);
        draw();
        onDone();
      }

      function advance(now) {
        const progress = Math.min(1, (now - started) / 650);
        if (progress === 1) {
          finish();
          return;
        }
        const ease = (1 - Math.cos(progress * Math.PI)) / 2;
        angle = start + (target - start) * ease;
        draw();
        frame = requestAnimationFrame(advance);
      }

      if (immediate) finish();
      else frame = requestAnimationFrame(advance);
    },
  };
}
