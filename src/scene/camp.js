import {
  AmbientLight, Box3, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight,
  DodecahedronGeometry, Group, InstancedMesh, LoadingManager, Mesh, Raycaster, TorusGeometry, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
const FILES = import.meta.glob(
  '../../Assets/{aloe,Cactus,GrossePiere,pierrecouleursable,rock01,rock02,rock03,rock04,rock05,SatelliteDish,SpaceRover,SolarPanel_Roof,backpack2,Tent}.{obj,fbx}',
  { query: '?url', import: 'default', eager: true },
);

// size : plus grande dimension ; at : [x, z, rotation].
// colors : palette utilisée quand le modèle n’a ni .mtl ni texture. Modèle couché : rx: -Math.PI / 2.
const MODELS = [
  { file: 'Tent.fbx', gear: 'tent', colors: ['#e8823f', '#f6f4ed', '#8a4b2f', '#18243c'], size: 2.8, at: [[-3.2, -1.6, 0.5]] },
  { file: 'SatelliteDish.obj', gear: 'radio', colors: ['#dfe6ee', '#e8823f', '#52648a', '#18243c'], size: 2.1, at: [[1.4, -3.2, -0.4]] },
  { file: 'SolarPanel_Roof.fbx', gear: 'solar', colors: ['#2f5f9e', '#cfd8e6', '#18243c'], size: 1.9, at: [[1.9, 0.5, -0.35]] },
  { file: 'backpack2.fbx', gear: 'pack', colors: ['#d9603f', '#f2c46a', '#2f8f7c', '#52382a'], size: 1, at: [[-2.2, 2.2, 0.3]] },
  { file: 'SpaceRover.obj', gear: 'robot', colors: ['#f6f4ed', '#e8823f', '#2f5f9e', '#3a4566'], size: 1.8, at: [[5.3, 1.9, -0.7]] },
  { file: 'GrossePiere.obj', colors: ['#a8603c'], size: 2.2, at: [[-7.5, -4.5, 0.4], [8.5, -5.5, 2], [-11, -7, 1]] },
  { file: 'pierrecouleursable.obj', colors: ['#c98b52'], size: 1.3, at: [[5.6, -3, 1.2], [-8.5, 0, 3], [9.5, 1, 0.5]] },
  { file: 'rock01.obj', colors: ['#9c5a3a'], size: 0.7, at: [[-5.6, 1.4, 0], [8, -1, 2]] },
  { file: 'rock02.obj', colors: ['#b5754a'], size: 0.5, at: [[3.4, 3.4, 1], [-4.5, 3.8, 3]] },
  { file: 'rock03.obj', colors: ['#8d5236'], size: 0.4, at: [[0.8, 3.5, 0], [7, 3, 4]] },
  { file: 'rock04.obj', colors: ['#a2613f'], size: 1, at: [[-5.5, -5, 1]] },
  { file: 'rock05.obj', colors: ['#b0704a'], size: 0.9, at: [[-1.2, -5.5, 2]] },
  { file: 'aloe.obj', colors: ['#6f9a6a'], size: 0.9, at: [[-6, 2.6, 0], [4, -1.3, 2.2], [-6.8, -1.5, 1], [7.2, 4, 4], [-0.6, -4.5, 3]] },
  { file: 'Cactus.obj', colors: ['#4f8758'], size: 1.6, at: [[6.2, -5, 0]] },
];

// Fichiers de couleurs facultatifs : .mtl (même nom que le .obj) et textures.
const EXTRAS = import.meta.glob('../../Assets/**/*.{mtl,png,jpg,jpeg}', { query: '?url', import: 'default', eager: true });
const extraUrl = (name) => Object.entries(EXTRAS)
  .find(([path]) => path.split('/').pop().toLowerCase() === name.toLowerCase())?.[1];

async function loadModel(file, response, signal, onTextures) {
  let textured = false;
  const manager = new LoadingManager(onTextures);
  manager.setURLModifier((url) => {
    const found = extraUrl(decodeURIComponent(url).split(/[\\/]/).pop());
    if (found) textured = true;
    return found ?? url;
  });
  if (file.endsWith('.fbx')) {
    const model = new FBXLoader(manager).parse(await response.arrayBuffer(), '');
    return { model, textured };
  }
  const loader = new OBJLoader(manager);
  const mtl = extraUrl(file.replace(/obj$/i, 'mtl'));
  if (mtl) {
    const text = await (await fetch(mtl, { signal })).text();
    const materials = new MTLLoader(manager).parse(text, '');
    materials.preload();
    loader.setMaterials(materials);
  }
  return { model: loader.parse(await response.text()), textured: Boolean(mtl) };
}

function groundHeight(x, z) {
  const distance = Math.hypot(x, z);
  const blend = Math.min(1, Math.max(0, (distance - 4) / 5));
  return blend * Math.max(0, Math.sin(x * 0.45) + Math.cos(z * 0.38 + x * 0.15)) * 1.1;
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
    if (material) {
      [material].flat().forEach((item) => {
        resources.add(item);
        if (item.map) resources.add(item.map);
      });
    }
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

  const sunDisc = new Mesh(new SphereGeometry(1.1, 12, 8), new MeshBasicMaterial({ color: '#fff3cf' }));
  sunDisc.position.set(-7, 6, -16);
  scene.add(sunDisc);

  // Cailloux : un seul appel de dessin grâce à l'instanciation.
  const pebbles = new InstancedMesh(new DodecahedronGeometry(0.09), solid('#9a6844'), 70);
  const dummy = new Object3D();
  for (let i = 0; i < 70; i += 1) {
    const x = Math.sin(i * 12.9898) * 11;
    const z = Math.cos(i * 78.233) * 6 - 1;
    dummy.position.set(x, groundHeight(x, z) + 0.03, z);
    dummy.rotation.set(i, i * 2, i * 3);
    dummy.scale.setScalar(0.5 + (i % 5) * 0.25);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  }
  scene.add(pebbles);

  const wood = solid('#6b4128');
  const crate = new BoxGeometry(0.55, 0.45, 0.55);
  for (const [x, y, z] of [[-5.2, 0.23, -1], [-5.4, 0.23, -0.3], [-5.28, 0.68, -0.7]]) {
    const box = new Mesh(crate, wood);
    box.position.set(x, y, z);
    box.rotation.y = x;
    scene.add(box);
  }
  const log = new CylinderGeometry(0.07, 0.07, 0.7, 6);
  for (let i = 0; i < 3; i += 1) {
    const branch = new Mesh(log, wood);
    branch.position.set(-0.4, 0.1, 0.9);
    branch.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 3);
    scene.add(branch);
  }
  const flame = new Mesh(new ConeGeometry(0.18, 0.45, 5), new MeshBasicMaterial({ color: '#ff9d3c' }));
  flame.position.set(-0.4, 0.33, 0.9);
  scene.add(flame);
}

function buildGear(scene) {
  const solid = (color) => new MeshLambertMaterial({ color, flatShading: true });
  const gear = {};
  const part = (id, geometry, color, position, rotation = [0, 0, 0]) => {
    if (!gear[id]) {
      gear[id] = new Group();
      scene.add(gear[id]);
    }
    const mesh = new Mesh(geometry, solid(color));
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    gear[id].add(mesh);
  };
  part('tent', new CylinderGeometry(1, 1, 1.9, 3), '#f6f4ed', [-3.2, 0.5, -1.6], [-Math.PI / 2, 0, 0]);
  part('radio', new CylinderGeometry(0.05, 0.08, 2, 6), '#18243c', [1.4, 1, -3.2]);
  part('radio', new SphereGeometry(0.17, 8, 6), '#79dfc8', [1.4, 2.1, -3.2]);
  part('solar', new BoxGeometry(1.2, 0.06, 0.8), '#2f5f9e', [1.9, 0.45, 0.5], [0.5, -0.35, 0]);
  part('pack', new BoxGeometry(0.55, 0.7, 0.4), '#d9603f', [-2.2, 0.35, 2.2]);
  part('robot', new BoxGeometry(0.9, 0.5, 0.65), '#f6f4ed', [5.3, 0.4, 1.9]);
  return gear;
}

const ANCHORS = {
  tent: [-3.2, 2, -1.6],
  radio: [1.4, 2.5, -3.2],
  solar: [1.9, 1.3, 0.5],
  pack: [-2.2, 1.2, 2.2],
  robot: [5.3, 1.7, 1.9],
};

// Sans fichier de couleurs, chaque matériau du modèle reçoit une teinte de la palette.
function repaint(model, colors) {
  const painted = new Map();
  model.traverse((child) => {
    if (!child.isMesh) return;
    const next = [child.material].flat().map((old) => {
      const key = old.name || old.uuid;
      if (!painted.has(key)) {
        painted.set(key, new MeshLambertMaterial({ color: colors[painted.size % colors.length], flatShading: true }));
      }
      old.dispose();
      return painted.get(key);
    });
    child.material = Array.isArray(child.material) ? next : next[0];
  });
}

export async function mountCamp({ viewport, signal, onContextLost, onAnchors, onReady }) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';

  const scene = new Scene();
  scene.background = new Color('#f3d3a2');
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const eye = new Vector3();
  const look = new Vector3();
  let focused = null;
  let observer;
  let frame;

  signal.addEventListener('abort', () => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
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
  const gear = buildGear(scene);

  // Chaque équipement a un pivot pour pouvoir bouger avec son modèle.
  const pivots = {};
  for (const [slot, group] of Object.entries(gear)) {
    const [x, , z] = ANCHORS[slot];
    pivots[slot] = new Group();
    pivots[slot].position.set(x, 0, z);
    scene.add(pivots[slot]);
    scene.updateMatrixWorld(true);
    pivots[slot].attach(group);
  }

  // Sable posé sur la surface réelle du panneau, trouvée par lancer de rayons.
  const sand = new Group();
  scene.add(sand);
  let dirtLevel = 1;
  const sandGeometry = new DodecahedronGeometry(0.15);
  const sandMaterial = new MeshLambertMaterial({ color: '#f0cf98', flatShading: true });
  function showSand() {
    sand.children.forEach((grain, index) => { grain.visible = index < Math.ceil(sand.children.length * dirtLevel); });
  }
  function coverPanel() {
    sand.clear();
    scene.updateMatrixWorld(true);
    const ray = new Raycaster();
    const [cx, , cz] = ANCHORS.solar;
    for (let i = 0; i < 90; i += 1) {
      const x = cx + Math.sin(i * 12.9898) * 1;
      const z = cz + Math.cos(i * 78.233) * 0.8;
      ray.set(new Vector3(x, 6, z), new Vector3(0, -1, 0));
      const hit = ray.intersectObject(pivots.solar, true)[0];
      if (!hit) continue;
      const grain = new Mesh(sandGeometry, sandMaterial);
      grain.position.copy(hit.point);
      grain.scale.set(1, 0.3, 1);
      grain.rotation.y = i;
      sand.add(grain);
    }
    showSand();
  }
  coverPanel();

  // Ondes de l’antenne.
  const waves = new Group();
  const waveMaterial = new MeshBasicMaterial({ color: '#ff8d82' });
  for (let i = 1; i <= 3; i += 1) {
    const ring = new Mesh(new TorusGeometry(0.25 * i, 0.03, 6, 24), waveMaterial);
    ring.position.y = 2.3 + i * 0.3;
    ring.rotation.x = Math.PI / 2;
    waves.add(ring);
  }
  waves.position.set(ANCHORS.radio[0], 0, ANCHORS.radio[2]);
  waves.visible = false;
  scene.add(waves);

  // Parcours du robot : mêmes cases que la carte du mini-jeu.
  const cell = (x, y) => [ANCHORS.robot[0] + (x - 2) * 0.8, ANCHORS.robot[2] + (y - 4) * 0.8];
  const course = new Group();
  const stone = new DodecahedronGeometry(0.28);
  const stoneMaterial = new MeshLambertMaterial({ color: '#7d452c', flatShading: true });
  for (const [x, y] of [[1, 3], [2, 2], [3, 2], [1, 1]]) {
    const rock = new Mesh(stone, stoneMaterial);
    const [px, pz] = cell(x, y);
    rock.position.set(px, groundHeight(px, pz) + 0.18, pz);
    course.add(rock);
  }
  const [flagX, flagZ] = cell(3, 0);
  const flag = new Mesh(new ConeGeometry(0.22, 0.8, 4), new MeshBasicMaterial({ color: '#ff5d52' }));
  flag.position.set(flagX, groundHeight(flagX, flagZ) + 0.4, flagZ);
  course.add(flag);
  course.visible = false;
  scene.add(course);

  // Une seule boucle pour les déplacements des équipements.
  const tweens = new Map();
  let ticking;
  function tick(now) {
    tweens.forEach((tween, key) => {
      const progress = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      tween.step(progress);
      if (progress === 1) tweens.delete(key);
    });
    draw();
    ticking = tweens.size ? requestAnimationFrame(tick) : null;
  }
  function animate(key, step) {
    if (reducedMotion.matches) {
      step(1);
      draw();
      return;
    }
    tweens.set(key, { start: performance.now(), duration: 350, step });
    ticking ??= requestAnimationFrame(tick);
  }
  signal.addEventListener('abort', () => cancelAnimationFrame(ticking), { once: true });

  function draw() {
    if (signal.aborted) return;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    onAnchors?.(Object.fromEntries(Object.entries(ANCHORS).map(([id, point]) => {
      const { x, y } = new Vector3(...point).project(camera);
      return [id, { left: (x + 1) * 50, top: (1 - y) * 50 }];
    })));
    renderer.render(scene, camera);
  }

  function framing() {
    const pull = Math.max(1, 1.4 / camera.aspect);
    if (!focused) return { eye: new Vector3(0, 5.2 * pull, 11.5 * pull), look: new Vector3(0, 0.6, 0) };
    const [x, y, z] = ANCHORS[focused];
    if (focused === 'robot') {
      const center = new Vector3(x, 0.2, z - 1.4);
      return { eye: center.clone().add(new Vector3(0, 5 * pull, 4.2 * pull)), look: center };
    }
    const target = new Vector3(x, y * 0.5, z);
    return { eye: target.clone().add(new Vector3(0, 1.5 * pull, 4 * pull)), look: target };
  }

  function move(immediate) {
    cancelAnimationFrame(frame);
    const goal = framing();
    const from = { eye: eye.clone(), look: look.clone() };
    const started = performance.now();
    function advance(now) {
      const progress = immediate ? 1 : Math.min(1, Math.max(0, (now - started) / 600));
      const ease = progress * progress * (3 - 2 * progress);
      eye.lerpVectors(from.eye, goal.eye, ease);
      look.lerpVectors(from.look, goal.look, ease);
      draw();
      if (progress < 1) frame = requestAnimationFrame(advance);
    }
    advance(started);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    // Sur grand écran, l'objet zoomé reste visible à gauche du panneau.
    if (focused && width > 720) camera.setViewOffset(width, height, 208, 0, width, height);
    else if (focused) camera.setViewOffset(width, height, 0, height * 0.28, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    move(true);
  }

  observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();
  onReady?.({
    dirt(level) {
      dirtLevel = level;
      showSand();
      draw();
    },
    robot({ x, y, turn }) {
      const mover = pivots.robot;
      const [px, pz] = cell(x, y);
      const from = { x: mover.position.x, z: mover.position.z, angle: mover.rotation.y };
      const angle = -turn * (Math.PI / 2);
      animate('robot', (t) => {
        mover.position.x = from.x + (px - from.x) * t;
        mover.position.z = from.z + (pz - from.z) * t;
        mover.rotation.y = from.angle + (angle - from.angle) * t;
      });
    },
    aim(value, strength) {
      const dish = pivots.radio;
      const from = dish.rotation.y;
      const angle = (value - 0.5) * Math.PI * 1.6;
      waves.visible = strength > 0;
      waves.children.forEach((ring, index) => { ring.visible = strength > index * 0.33; });
      waveMaterial.color.set(strength === 1 ? '#2fbf8f' : strength > 0.6 ? '#f2a93b' : '#e5554a');
      animate('radio', (t) => { dish.rotation.y = from + (angle - from) * t; });
    },
    focus(id) {
      const next = ANCHORS[id] ? id : null;
      if (next === focused) return;
      const start = { eye: eye.clone(), look: look.clone() };
      focused = next;
      course.visible = next === 'robot';
      resize();
      eye.copy(start.eye);
      look.copy(start.look);
      move(reducedMotion.matches);
    },
  });

  // Un modèle absent ou en échec laisse la forme simple à sa place.
  const results = await Promise.allSettled(MODELS.map(async ({ file, gear: slot, colors, size, rx, at }) => {
    const url = FILES[`../../Assets/${file}`];
    if (!url) throw new Error(`Modèle absent : ${file}`);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Modèle indisponible : ${file}`);
    const { model, textured } = await loadModel(file, response, signal, draw);
    if (signal.aborted) {
      dispose(model);
      return;
    }
    if (!textured) repaint(model, colors);
    const base = normalize(model, size, rx);
    for (const [x, z, angle] of at) {
      const copy = base.clone();
      copy.rotation.y = angle;
      if (slot) {
        copy.position.y = groundHeight(x, z);
        pivots[slot].add(copy);
      } else {
        copy.position.set(x, groundHeight(x, z), z);
        scene.add(copy);
      }
    }
    if (slot) {
      dispose(gear[slot]);
      gear[slot].removeFromParent();
      if (slot === 'solar') coverPanel();
    }
    draw();
  }));
  if (!signal.aborted) {
    results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
  }
}
