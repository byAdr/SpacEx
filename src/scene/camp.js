import {
  AmbientLight, Box3, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import aloeUrl from '../../Assets/aloe.obj?url';
import cactusUrl from '../../Assets/Cactus.obj?url';
import bigRockUrl from '../../Assets/GrossePiere.obj?url';
import sandRockUrl from '../../Assets/pierrecouleursable.obj?url';
import rock1Url from '../../Assets/rock01.obj?url';
import rock2Url from '../../Assets/rock02.obj?url';
import rock3Url from '../../Assets/rock03.obj?url';

// size : plus grande dimension voulue ; at : positions [x, z, rotation]
// Si un modèle apparaît couché, ajouter rx: -Math.PI / 2 sur sa ligne.
const MODELS = [
  { url: bigRockUrl, color: '#a8603c', size: 2.2, at: [[-4.2, -2.5, 0.4]] },
  { url: sandRockUrl, color: '#c98b52', size: 1.3, at: [[3.6, -1.8, 1.2]] },
  { url: rock1Url, color: '#9c5a3a', size: 0.7, at: [[-2.4, 1.6, 0], [4.4, 0.8, 2]] },
  { url: rock2Url, color: '#b5754a', size: 0.5, at: [[1.9, 2.1, 1], [-3.5, 0.5, 3]] },
  { url: rock3Url, color: '#8d5236', size: 0.4, at: [[0.4, 2.5, 0], [2.8, 1.5, 4]] },
  { url: aloeUrl, color: '#6f9a6a', size: 0.9, at: [[-3, 1.9, 0], [3.2, 0.2, 2.2]] },
  { url: cactusUrl, color: '#4f8758', size: 1.6, at: [[4.6, -3, 0]] },
];

function groundHeight(x, z) {
  const distance = Math.hypot(x, z);
  const blend = Math.min(1, Math.max(0, (distance - 4) / 5));
  return blend * Math.max(0, Math.sin(x * 0.45) + Math.cos(z * 0.38 + x * 0.15)) * 1.1;
}

function paint(object, material) {
  object.traverse((child) => {
    if (!child.isMesh) return;
    for (const old of [child.material].flat()) old.dispose();
    child.material = material;
  });
}

function normalize(model, size, rx = 0) {
  model.rotation.x = rx;
  const bounds = new Box3().setFromObject(model);
  const dimensions = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  model.position.x -= center.x;
  model.position.y -= bounds.min.y;
  model.position.z -= center.z;
  const container = new Group();
  container.add(model);
  container.scale.setScalar(size / (Math.max(dimensions.x, dimensions.y, dimensions.z) || 1));
  return container;
}

function dispose(scene) {
  const resources = new Set();
  scene.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (material) [material].flat().forEach((item) => resources.add(item));
  });
  resources.forEach((resource) => resource.dispose());
}

function buildDecor(scene) {
  const solid = (color) => new MeshLambertMaterial({ color, flatShading: true });

  const ground = new PlaneGeometry(40, 30, 40, 30);
  ground.rotateX(-Math.PI / 2);
  const points = ground.attributes.position;
  for (let i = 0; i < points.count; i += 1) {
    points.setY(i, groundHeight(points.getX(i), points.getZ(i)));
  }
  ground.computeVertexNormals();
  scene.add(new Mesh(ground, solid('#e7b164')));

  // Tente canadienne : un prisme à trois faces couché.
  const tent = new Mesh(new CylinderGeometry(1, 1, 1.9, 3), solid('#f6f4ed'));
  tent.rotation.set(-Math.PI / 2, 0, 0);
  const shelter = new Group();
  tent.position.y = 0.5;
  const door = new Mesh(new CylinderGeometry(0.5, 0.5, 0.05, 3), solid('#18243c'));
  door.rotation.x = -Math.PI / 2;
  door.position.set(0, 0.25, 0.97);
  shelter.add(tent, door);
  shelter.position.set(-0.9, 0, -0.6);
  shelter.rotation.y = 0.45;

  const panel = new Mesh(new BoxGeometry(1.2, 0.06, 0.8), solid('#2f5f9e'));
  panel.position.set(1.5, 0.45, 1);
  panel.rotation.set(0.5, -0.35, 0);
  const stand = new Mesh(new CylinderGeometry(0.05, 0.05, 0.45, 6), solid('#18243c'));
  stand.position.set(1.5, 0.2, 1);

  const sunDisc = new Mesh(new SphereGeometry(1.1, 12, 8), new MeshBasicMaterial({ color: '#fff3cf' }));
  sunDisc.position.set(-7, 6, -16);
  scene.add(panel, stand, sunDisc);

  const mast = new Mesh(new CylinderGeometry(0.05, 0.08, 2, 6), solid('#18243c'));
  mast.position.set(1.4, 1, -0.4);
  const light = new Mesh(new SphereGeometry(0.17, 8, 6), solid('#79dfc8'));
  light.material.emissive = new Color('#2f8f7c');
  light.position.set(1.4, 2.1, -0.4);

  scene.add(shelter, mast, light);
}

export async function mountCamp({ viewport, signal, onContextLost }) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';

  const scene = new Scene();
  scene.background = new Color('#f3d3a2');
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  let observer;

  signal.addEventListener('abort', () => {
    observer?.disconnect();
    dispose(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.append(canvas);

  const sun = new DirectionalLight('#ffe2b8', 2.2);
  sun.position.set(-5, 6, 4);
  scene.add(new AmbientLight('#c4ccee', 1.2), sun);
  buildDecor(scene);

  const draw = () => {
    if (!signal.aborted) renderer.render(scene, camera);
  };

  function resize() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    const pull = Math.max(1, 1.4 / camera.aspect);
    camera.position.set(0, 4.2 * pull, 10 * pull);
    camera.lookAt(0, 0.6, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }

  observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();

  // Un modèle en échec n'empêche pas d'afficher le reste du camp.
  const loader = new OBJLoader();
  const results = await Promise.allSettled(MODELS.map(async ({ url, color, size, rx, at }) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Modèle indisponible : ${url}`);
    const model = loader.parse(await response.text());
    if (signal.aborted) return;
    const material = new MeshLambertMaterial({ color, flatShading: true });
    paint(model, material);
    const base = normalize(model, size, rx);
    for (const [x, z, angle] of at) {
      const copy = base.clone();
      copy.position.set(x, groundHeight(x, z), z);
      copy.rotation.y = angle;
      scene.add(copy);
    }
    draw();
  }));
  if (!signal.aborted) {
    results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
  }
}
