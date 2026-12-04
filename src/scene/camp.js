import {
  AmbientLight, Box3, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight,
  DodecahedronGeometry, Group, InstancedMesh, LoadingManager, Mesh, Raycaster, TorusGeometry, MeshBasicMaterial, MeshLambertMaterial,
  DoubleSide, Object3D, PerspectiveCamera, Plane, PlaneGeometry, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { createLife } from './campLife.js';
const FILES = import.meta.glob(
  [
    '../../Assets/{aloe,Cactus,GrossePiere,pierrecouleursable,SolarPanel_Roof,backpack2,Tent}.{obj,fbx}',
    // Kenney Survival Kit (CC0) et objets du sac (Quaternius et Kenney en CC0, Poly by Google en CC BY).
    '../../Assets/{campfire-pit,rock-sand-a,rock-sand-b,rock-sand-c,box-large-open,barrel,bucket,workbench,fence,signpost,structure-canvas,bedroll-packed,tool-shovel,antenne-legere}.glb',
    '../../Assets/{Radio by Quaternius - TPqvwkyWdV,Water Bottle by Quaternius - KpxDpidn1Z,Styrofoam Dinner by Kenney - ZolilLk3ft,Erlenmeyer flask by Poly by Google - eqIGxcsBe1V}.glb',
  ],
  { query: '?url', import: 'default', eager: true },
);

// size : plus grande dimension ; at : [x, z, rotation].
// colors : palette utilisée quand le modèle n’a ni .mtl ni texture. Modèle couché : rx: -Math.PI / 2.
const MODELS = [
  { file: 'Tent.fbx', gear: 'tent', colors: ['#e8823f', '#f6f4ed', '#8a4b2f', '#18243c'], size: 2.8, at: [[-3.2, -1.6, 0.5]] },
  // Antenne Poly by Google (CC BY 3.0), texture réduite de 2048 à 512 px : 1,2 Mo → 72 Ko compressé.
  { file: 'antenne-legere.glb', gear: 'radio', size: 2.3, at: [[1.4, -3.2, 0.3]] },
  { file: 'SolarPanel_Roof.fbx', gear: 'solar', colors: ['#2f5f9e', '#cfd8e6', '#18243c'], size: 1.9, at: [[1.9, 0.5, -0.35]] },
  { file: 'backpack2.fbx', gear: 'pack', colors: ['#d9603f', '#f2c46a', '#2f8f7c', '#52382a'], size: 1, at: [[-2.2, 2.2, 0.3]] },
  { file: 'GrossePiere.obj', colors: ['#a8603c'], size: 2.2, at: [[-7.5, -4.5, 0.4], [8.5, -5.5, 2], [-11, -7, 1]] },
  { file: 'pierrecouleursable.obj', colors: ['#c98b52'], size: 1.3, at: [[5.6, -3, 1.2], [-8.5, 0, 3], [9.5, 1, 0.5]] },
  { file: 'rock-sand-a.glb', size: 0.7, at: [[-5.6, 1.4, 0], [8, -1, 2], [0.8, 3.5, 0]] },
  { file: 'rock-sand-b.glb', size: 0.9, at: [[3.4, 3.4, 1], [-5.5, -5, 1], [7, 3, 4]] },
  { file: 'rock-sand-c.glb', size: 0.8, at: [[-4.5, 3.8, 3], [-1.2, -5.5, 2]] },
  // Vie du camp : modèles Kenney Survival Kit, texture commune colormap.png.
  { file: 'campfire-pit.glb', size: 1, at: [[-0.4, 0.9, 0]] },
  { file: 'box-large-open.glb', size: 0.8, crate: true, at: [[-1.05, 2.7, -0.3]] },
  { file: 'structure-canvas.glb', size: 2.2, at: [[-6.3, -2.9, 1.2]] },
  { file: 'barrel.glb', size: 0.75, at: [[-4.6, 1, 0.3]] },
  { file: 'bucket.glb', size: 0.35, at: [[-4.1, 1.4, 0]] },
  { file: 'workbench.glb', size: 1.3, at: [[-0.3, -2.7, 0]] },
  { file: 'bedroll-packed.glb', size: 0.55, at: [[-1.7, -0.6, 0.5]] },
  { file: 'tool-shovel.glb', size: 0.8, at: [[0.5, -2.1, 1.3]] },
  { file: 'signpost.glb', size: 1.1, at: [[3.4, 4.2, -0.5]] },
  { file: 'fence.glb', size: 1.1, at: [[-7.2, 3.2, 0.3], [-6.2, 4, 0.5], [7.6, 2.4, -0.4]] },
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
  if (file.endsWith('.glb')) {
    const gltf = await new GLTFLoader(manager).parseAsync(await response.arrayBuffer(), '');
    return { model: gltf.scene, textured: true };
  }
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
  // Câble du panneau arraché : il traîne au sol, bout dénudé (anomalie du tour du camp).
  const cableMaterial = solid('#c0392b');
  for (const [x, z, length, angle] of [[2.35, 0.95, 0.5, 0.3], [2.75, 1.15, 0.45, -0.5]]) {
    const cable = new Mesh(new CylinderGeometry(0.025, 0.025, length, 5), cableMaterial);
    cable.position.set(x, groundHeight(x, z) + 0.03, z);
    cable.rotation.set(0, angle, Math.PI / 2);
    scene.add(cable);
  }
  const tip = new Mesh(new SphereGeometry(0.045, 6, 4), new MeshBasicMaterial({ color: '#f2c46a' }));
  tip.position.set(2.98, groundHeight(2.98, 1.27) + 0.04, 1.27);
  scene.add(tip);
  const flame = new Mesh(new ConeGeometry(0.18, 0.45, 5), new MeshBasicMaterial({ color: '#ff9d3c' }));
  flame.position.set(-0.4, 0.33, 0.9);
  scene.add(flame);
  return { sunDisc, flame };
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
    return mesh;
  };
  part('tent', new CylinderGeometry(1, 1, 1.9, 3), '#f6f4ed', [-3.2, 0.5, -1.6], [-Math.PI / 2, 0, 0]);
  part('radio', new CylinderGeometry(0.05, 0.08, 2, 6), '#18243c', [1.4, 1, -3.2]);
  part('radio', new SphereGeometry(0.17, 8, 6), '#79dfc8', [1.4, 2.1, -3.2]);
  part('solar', new BoxGeometry(1.2, 0.06, 0.8), '#2f5f9e', [1.9, 0.45, 0.5], [0.5, -0.35, 0]);
  part('pack', new BoxGeometry(0.55, 0.7, 0.4), '#d9603f', [-2.2, 0.35, 2.2]);
  part('robot', new BoxGeometry(0.9, 0.34, 1.15), '#e7b164', [5.3, 0.39, 1.9]);
  part('robot', new BoxGeometry(0.74, 0.08, 0.94), '#526a96', [5.3, 0.6, 1.9]);
  part('robot', new BoxGeometry(0.26, 0.25, 0.24), '#f6f4ed', [5.3, 0.71, 1.53]);
  for (const x of [4.81, 5.79]) {
    for (const z of [1.5, 1.9, 2.3]) {
      const wheel = new CylinderGeometry(0.2, 0.2, 0.14, 8).rotateZ(Math.PI / 2);
      part('robot', wheel, '#18243c', [x, 0.2, z]).name = 'Wheel';
    }
  }
  return gear;
}

const ANCHORS = {
  tent: [-3.2, 2, -1.6],
  radio: [1.4, 2.5, -3.2],
  solar: [1.9, 1.3, 0.5],
  pack: [-2.2, 1.2, 2.2],
  robot: [5.3, 1.7, 1.9],
};

// Points d'action des mini-jeux (x, y, z) : les bulles HTML s'y accrochent.
const SPOTS = {
  'tent-heart': [-3.2, 1.45, -0.1], 'tent-thermo': [-2, 0.8, 0], 'tent-water': [-4.4, 0.8, 0],
  barrel: [-4.6, 1.1, 1], bucket: [-4.1, 0.55, 1.4], shelter: [-6.3, 1.6, -2.9], workbench: [-0.3, 1.1, -2.7], bedroll: [-1.7, 0.6, -0.6], signpost: [3.4, 1.3, 4.2],
  stakes: [-2.1, 0.4, -0.4], crates: [-5.3, 1, -0.7], crate: [-1.05, 0.9, 2.7], cable: [2.75, 0.35, 1.15], campfire: [-0.4, 0.8, 0.9], beacon: [1.4, 0.9, -2.7],
  dish: [1.4, 1.3, -2.7], pack: [-2.2, 1.4, 2.2],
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

export async function mountCamp({ viewport, signal, onContextLost, onAnchors, onReady, onProgress }) {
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
  const ambient = new AmbientLight('#c4ccee', 1.2);
  scene.add(ambient, sun);
  const decor = buildDecor(scene);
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
  const life = createLife(scene, { groundHeight, pivots, lights: { sun, ambient }, sunDisc: decor.sunDisc, flame: decor.flame });

  // Sable posé sur la surface réelle du panneau, trouvée par lancer de rayons.
  const sand = new Group();
  scene.add(sand);
  let dirtLevel = 1;
  const sandGeometry = new DodecahedronGeometry(0.15);
  const sandMaterial = new MeshLambertMaterial({ color: '#f0cf98', flatShading: true });
  function showSand() {
    sand.children.forEach((grain, index) => { grain.visible = index < Math.ceil(sand.children.length * dirtLevel) && !wiped.has(index); });
  }
  const wiped = new Set();
  function coverPanel() {
    sand.clear();
    wiped.clear();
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

  // Éponge qui suit le geste du mini-jeu au-dessus du vrai panneau.
  const sponge = new Group();
  const spongeBody = new Mesh(new BoxGeometry(0.34, 0.12, 0.22), new MeshLambertMaterial({ color: '#f2c46a', flatShading: true }));
  const spongeGrip = new Mesh(new BoxGeometry(0.34, 0.05, 0.22), new MeshLambertMaterial({ color: '#2f8f7c', flatShading: true }));
  spongeGrip.position.y = 0.085;
  sponge.add(spongeBody, spongeGrip);
  sponge.visible = false;
  scene.add(sponge);
  const spongeRay = new Raycaster();

  // Objets rangés : de vraies formes simples posées à côté du sac.
  const solidCache = new Map();
  const tint = (color) => {
    if (!solidCache.has(color)) solidCache.set(color, new MeshLambertMaterial({ color, flatShading: true }));
    return solidCache.get(color);
  };
  const piece = (geometry, color, [x, y, z], [rx, ry, rz] = [0, 0, 0]) => {
    const mesh = new Mesh(geometry, tint(color));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    return mesh;
  };
  const ITEM_SHAPES = {
    water: () => [piece(new CylinderGeometry(0.09, 0.09, 0.34, 8), '#5b9be6', [0, 0.17, 0]), piece(new CylinderGeometry(0.04, 0.04, 0.06, 6), '#f6f4ed', [0, 0.37, 0])],
    food: () => [piece(new CylinderGeometry(0.07, 0.07, 0.13, 8), '#c98b52', [0, 0.065, 0]), piece(new CylinderGeometry(0.07, 0.07, 0.13, 8), '#e8823f', [0.16, 0.065, 0.02])],
    radio: () => [piece(new BoxGeometry(0.2, 0.13, 0.08), '#18243c', [0, 0.065, 0]), piece(new CylinderGeometry(0.008, 0.008, 0.22, 4), '#cfd8e6', [0.07, 0.24, 0]), piece(new BoxGeometry(0.06, 0.04, 0.01), '#79dfc8', [-0.04, 0.08, 0.042])],
    phone: () => [piece(new BoxGeometry(0.09, 0.016, 0.16), '#3a4566', [0, 0.008, 0]), piece(new BoxGeometry(0.075, 0.004, 0.13), '#79dfc8', [0, 0.018, 0])],
    medkit: () => [piece(new BoxGeometry(0.22, 0.13, 0.15), '#f6f4ed', [0, 0.065, 0]), piece(new BoxGeometry(0.1, 0.03, 0.01), '#ff5d52', [0, 0.07, 0.076]), piece(new BoxGeometry(0.03, 0.1, 0.01), '#ff5d52', [0, 0.07, 0.076])],
    science: () => [piece(new BoxGeometry(0.16, 0.03, 0.12), '#52648a', [0, 0.015, 0]), piece(new CylinderGeometry(0.02, 0.02, 0.22, 6), '#cfd8e6', [0.03, 0.13, 0], [0, 0, 0.35]), piece(new CylinderGeometry(0.035, 0.03, 0.07, 6), '#79dfc8', [-0.02, 0.24, 0])],
  };
  const ITEM_SPOTS = { water: [0.55, 0.15], food: [0.6, 0.5], radio: [0.25, 0.65], phone: [-0.15, 0.7], medkit: [-0.5, 0.5], science: [-0.6, 0.1] };
  // Objets pas encore rangés : posés sur la caisse ouverte, à côté du sac.
  const CRATE = [-1.05, 2.7];
  let crateTop = 0.55;
  const CRATE_SPOTS = { water: [-0.2, -0.12], food: [0, -0.12], radio: [0.2, -0.12], phone: [-0.2, 0.12], medkit: [0, 0.12], science: [0.2, 0.12] };
  const ITEM_MODELS = {
    water: ['Water Bottle by Quaternius - KpxDpidn1Z.glb', 0.34],
    food: ['Styrofoam Dinner by Kenney - ZolilLk3ft.glb', 0.24],
    radio: ['Radio by Quaternius - TPqvwkyWdV.glb', 0.26],
    science: ['Erlenmeyer flask by Poly by Google - eqIGxcsBe1V.glb', 0.24],
  };
  const templates = new Map();
  const itemNodes = new Map();
  // packed : dans le sac (caché), beside : refusé au contrôle et posé à côté, unpacked : sur la caisse.
  let itemState = { packed: [], beside: [], unpacked: [] };
  function itemBody(id) {
    const template = templates.get(id);
    return template ? [template.clone()] : ITEM_SHAPES[id]();
  }
  function bagMouth() {
    const [px, , pz] = ANCHORS.pack;
    return new Vector3(px, groundHeight(px, pz) + 0.95, pz);
  }
  function itemTarget(id, where) {
    if (where === 'inside') return bagMouth();
    if (where === 'beside') {
      const [px, , pz] = ANCHORS.pack;
      const [dx, dz] = ITEM_SPOTS[id];
      return new Vector3(px + dx, groundHeight(px + dx, pz + dz), pz + dz);
    }
    const [dx, dz] = CRATE_SPOTS[id];
    return new Vector3(CRATE[0] + dx, crateTop, CRATE[1] + dz);
  }
  // Vol en cloche d'un objet ; s'il entre dans le sac, il rétrécit, disparaît et le sac rebondit.
  function fly(id, node, where) {
    const target = itemTarget(id, where);
    const from = node.group.position.clone();
    const height = where === 'crate' ? 0.4 : 1.1;
    node.group.visible = true;
    tweens.delete(`item:${id}`);
    tweens.set(`item:${id}`, {
      start: performance.now(),
      duration: reducedMotion.matches ? 0 : 700,
      step: (t) => {
        node.group.position.lerpVectors(from, target, t);
        node.group.position.y += Math.sin(t * Math.PI) * height;
        node.group.rotation.y = from.x + t * Math.PI * 2;
        const shrink = where === 'inside' ? Math.max(0, (t - 0.65) / 0.35) : 0;
        node.group.scale.setScalar(Math.max(0.01, 1 - shrink));
        if (t < 1) return;
        if (where === 'inside') {
          node.group.visible = false;
          bump('pack');
          ripple(target, '#79dfc8', 0, 0.8);
        } else if (where === 'beside') {
          ripple(target.clone().setY(target.y + 0.3), '#ff5d52', 0, 0.8);
        }
      },
    });
    ticking ??= requestAnimationFrame(tick);
  }
  function placeItems() {
    const where = (id) => (itemState.packed.includes(id) ? 'inside' : itemState.beside.includes(id) ? 'beside' : 'crate');
    const all = [...itemState.packed, ...itemState.beside, ...itemState.unpacked];
    for (const [id, node] of itemNodes) {
      if (all.includes(id)) continue;
      node.group.removeFromParent();
      node.group.traverse((child) => { if (!templates.has(id)) child.geometry?.dispose(); });
      itemNodes.delete(id);
    }
    for (const id of all) {
      if (!ITEM_SHAPES[id]) continue;
      const place = where(id);
      let node = itemNodes.get(id);
      if (!node) {
        const group = new Group();
        group.userData.item = id;
        group.add(...itemBody(id));
        group.position.copy(itemTarget(id, place));
        group.rotation.y = CRATE_SPOTS[id][0] * 4;
        group.scale.setScalar(0.01);
        group.visible = place !== 'inside';
        scene.add(group);
        node = { group, place };
        itemNodes.set(id, node);
        if (place !== 'inside') animate(`item:${id}`, (t) => { group.scale.setScalar(Math.max(0.01, t * (1 + 0.25 * Math.sin(t * Math.PI)))); });
        continue;
      }
      if (node.place === place) {
        if (!tweens.has(`item:${id}`) && node !== dragging) node.group.position.copy(itemTarget(id, place));
        continue;
      }
      node.place = place;
      fly(id, node, place);
    }
    draw();
  }
  function refreshItem(id) {
    const node = itemNodes.get(id);
    if (!node) return;
    node.group.traverse((child) => child.geometry?.dispose());
    node.group.clear();
    node.group.add(...itemBody(id));
    draw();
  }
  signal.addEventListener('abort', () => solidCache.forEach((material) => material.dispose()), { once: true });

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
  // Balise d'arrivée bien visible : grand mât, fanion rouge et disque au sol.
  const flagBase = groundHeight(flagX, flagZ);
  const mast = new Mesh(new CylinderGeometry(0.035, 0.045, 1.6, 6), new MeshLambertMaterial({ color: '#f6f4ed', flatShading: true }));
  mast.position.set(flagX, flagBase + 0.8, flagZ);
  const cloth = new Mesh(new PlaneGeometry(0.7, 0.42), new MeshBasicMaterial({ color: '#ff5d52', side: DoubleSide }));
  cloth.position.set(flagX + 0.36, flagBase + 1.35, flagZ);
  const pad = new Mesh(new CylinderGeometry(0.38, 0.38, 0.03, 20), new MeshBasicMaterial({ color: '#ff8d82', transparent: true, opacity: 0.55 }));
  pad.position.set(flagX, flagBase + 0.02, flagZ);
  course.add(mast, cloth, pad);
  course.visible = false;
  scene.add(course);

  // Cibles des mini-jeux : anneaux lumineux dans la scène, sous les bulles HTML qui portent l'action.
  function spotPoint(at, target) {
    if (Array.isArray(at)) return target.set(...at);
    if (at.startsWith('cell:')) {
      const [px, pz] = cell(...at.slice(5).split(',').map(Number));
      return target.set(px, groundHeight(px, pz) + 0.06, pz);
    }
    if (at.startsWith('item:')) {
      const node = itemNodes.get(at.slice(5));
      if (node?.place === 'inside') return target.copy(bagMouth());
      if (node) return target.copy(node.group.position).setY(node.group.position.y + 0.45);
    }
    if (at === 'rover') return target.copy(pivots.robot.position).setY(1.5);
    return target.set(...(SPOTS[at] ?? [0, 1, 0]));
  }
  const markers = new Group();
  scene.add(markers);
  const markerGeometry = new TorusGeometry(0.24, 0.035, 6, 28);
  let onTargets = null;
  let lastTargets = '';
  function setTargets(items, onLayout) {
    markers.children.forEach((mesh) => mesh.material.dispose());
    markers.clear();
    onTargets = items ? onLayout : null;
    lastTargets = '';
    for (const item of items ?? []) {
      const mesh = new Mesh(markerGeometry, new MeshBasicMaterial({ color: item.color ?? '#f2c46a', transparent: true, opacity: 0.85, depthTest: false }));
      mesh.renderOrder = 10;
      mesh.userData = item;
      markers.add(mesh);
    }
    draw();
  }
  const projected = new Vector3();
  const clamp = (value, min, max) => Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;
  // Positions à l'écran des cibles, envoyées aux bulles seulement quand elles changent.
  function layoutTargets(now) {
    if (!markers.children.length) return;
    const beat = alive ? 1 + Math.sin(now / 230) * 0.12 : 1;
    const positions = {};
    markers.children.forEach((mesh) => {
      const { id, at, flat } = mesh.userData;
      spotPoint(at, mesh.position);
      if (flat) mesh.rotation.set(-Math.PI / 2, 0, 0);
      else mesh.quaternion.copy(camera.quaternion);
      // Anneau debout : taille constante à l'écran, quelle que soit la distance.
      mesh.scale.setScalar((flat ? 1.5 : mesh.position.distanceTo(camera.position) * 0.12) * beat);
      projected.copy(mesh.position).project(camera);
      positions[id] = { left: clamp((projected.x + 1) * 50, 4, 96), top: clamp((1 - projected.y) * 50, 8, 92) };
    });
    // La taille de la fenêtre compte aussi : après un zoom du navigateur, les bulles se recalent.
    const key = `${window.innerWidth}x${window.innerHeight}${JSON.stringify(positions)}`;
    if (key === lastTargets) return;
    lastTargets = key;
    onTargets?.(positions);
  }

  const robotWheels = gear.robot.children.filter(({ name }) => name === 'Wheel');

  // Petits effets : un objet qui rebondit, une onde qui s'élargit.
  function ripple(position, color, delay = 0, size = 1) {
    if (reducedMotion.matches) return;
    const ring = new Mesh(markerGeometry, new MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false }));
    ring.renderOrder = 11;
    ring.position.copy(position);
    ring.quaternion.copy(camera.quaternion);
    scene.add(ring);
    const start = performance.now() + delay;
    tweens.set(`ripple:${start}:${Math.random()}`, {
      start,
      duration: 650,
      step: (t) => {
        ring.scale.setScalar(size * (0.5 + t * 3));
        ring.material.opacity = t > 0 ? 1 - t : 0;
        if (t < 1) return;
        ring.removeFromParent();
        ring.material.dispose();
      },
    });
    ticking ??= requestAnimationFrame(tick);
  }
  function bodyOf(id) {
    if (id?.startsWith('item:')) return itemNodes.get(id.slice(5))?.group;
    return pivots[id];
  }
  function bump(id) {
    const body = bodyOf(id);
    // Point du décor sans pivot : une double onde dorée le met en valeur.
    if (!body && SPOTS[id]) {
      const point = new Vector3(...SPOTS[id]);
      ripple(point, '#f2c46a', 0, 1.2);
      ripple(point, '#f6f4ed', 180, 1.2);
      return;
    }
    if (!body || tweens.has(`bump:${id}`)) return;
    animate(`bump:${id}`, (t) => {
      const squash = Math.sin(t * Math.PI) * 0.22;
      body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      if (t === 1) body.scale.set(1, 1, 1);
    }, 260);
  }

  // Gourdes alignées à côté du sac : une gourde par tranche de 2 L.
  const stock = new Group();
  scene.add(stock);
  function showStock(liters) {
    const count = Math.min(16, Math.ceil(Math.max(0, liters) / 2));
    while (stock.children.length > count) {
      const bottle = stock.children[stock.children.length - 1];
      bottle.removeFromParent();
      bottle.traverse((child) => { if (!templates.has('water')) child.geometry?.dispose(); });
    }
    const [px, , pz] = ANCHORS.pack;
    while (stock.children.length < count) {
      const index = stock.children.length;
      const bottle = new Group();
      bottle.add(...itemBody('water'));
      const x = px - 0.75 - (index % 4) * 0.14;
      const z = pz - 0.3 + Math.floor(index / 4) * 0.16;
      bottle.rotation.y = index;
      stock.add(bottle);
      // Chaque gourde arrive en cloche depuis le tonneau d'eau.
      const from = new Vector3(...SPOTS.barrel);
      const to = new Vector3(x, groundHeight(x, z), z);
      bottle.position.copy(to);
      bottle.scale.setScalar(0.7);
      animate(`stock:${index}`, (t) => {
        bottle.position.lerpVectors(from, to, t);
        bottle.position.y += Math.sin(t * Math.PI) * 0.8;
        bottle.rotation.z = (1 - t) * Math.PI;
        bottle.scale.setScalar(0.7 * (0.5 + t * 0.5));
        if (t === 1) ripple(to.clone().setY(to.y + 0.2), '#5b9be6', 0, 0.5);
      }, 550);
    }
    draw();
  }

  // Une seule boucle pour les déplacements des équipements.
  const tweens = new Map();
  let ticking;
  function tick(now) {
    tweens.forEach((tween, key) => {
      const progress = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      tween.step(progress);
      if (progress === 1) tweens.delete(key);
    });
    const living = alive && !document.hidden;
    if (living) life.update(now);
    // La caméra suit le rover en douceur pendant qu'il roule.
    if ((focused === 'robot' || focused === 'rover') && !travelling) {
      const goal = framing();
      eye.lerp(goal.eye, 0.08);
      look.lerp(goal.look, 0.08);
    }
    draw();
    ticking = tweens.size || living ? requestAnimationFrame(tick) : null;
  }
  function animate(key, step, duration = 350) {
    if (reducedMotion.matches) {
      step(1);
      draw();
      return;
    }
    tweens.set(key, { start: performance.now(), duration, step });
    ticking ??= requestAnimationFrame(tick);
  }
  signal.addEventListener('abort', () => cancelAnimationFrame(ticking), { once: true });
  // Une seule boucle : décor vivant et déplacements. Pause si l'onglet est masqué, arrêt en mouvement réduit.
  let alive = !reducedMotion.matches;
  const wake = () => { ticking ??= requestAnimationFrame(tick); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }, { signal });
  reducedMotion.addEventListener('change', () => {
    alive = !reducedMotion.matches;
    if (alive) wake();
  }, { signal });
  if (alive) wake();

  let lastView = '';
  function draw() {
    if (signal.aborted) return;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    // Les repères HTML ne bougent qu'avec la caméra : inutile de les recalculer à chaque image.
    const view = `${eye.toArray()}|${look.toArray()}|${camera.aspect}`;
    if (view !== lastView) {
      lastView = view;
      onAnchors?.(Object.fromEntries(Object.entries(ANCHORS).map(([id, point]) => {
      const { x, y } = new Vector3(...point).project(camera);
      return [id, { left: (x + 1) * 50, top: (1 - y) * 50 }];
    })));
    }
    layoutTargets(performance.now());
    renderer.render(scene, camera);
  }

  function framing() {
    const pull = Math.max(1, 1.4 / camera.aspect);
    if (!focused) return { eye: new Vector3(0, 5.2 * pull, 11.5 * pull), look: new Vector3(0, 0.6, 0) };
    // Départ : la caméra file derrière le rover qui s'éloigne vers les dunes.
    if (focused === 'rover') {
      const rover = pivots.robot.position;
      const center = new Vector3(rover.x, 0.6, rover.z);
      return { eye: center.clone().add(new Vector3(1.5 * pull, 2.6 * pull, 6 * pull)), look: center };
    }
    // Vue d'ensemble rapprochée pour les inspections : tout le camp au-dessus de la barre du bas.
    if (focused === 'camp') return { eye: new Vector3(0, 6.8 * pull, 10.5 * pull), look: new Vector3(0, 0.3, -0.3) };
    // Ronde d'inspection : gros plan sur un point précis du camp.
    if (focused.startsWith('spot:')) {
      const target = new Vector3(...SPOTS[focused.slice(5)]);
      target.y *= 0.7;
      return { eye: target.clone().add(new Vector3(1.2 * pull, 2.8 * pull, 5.4 * pull)), look: target };
    }
    const [x, y, z] = ANCHORS[focused];
    if (focused === 'robot') {
      // Entre le centre du parcours et la position du rover : on voit la balise et le rover reste au centre.
      const rover = pivots.robot.position;
      // Vue plongeante centrée sur la grille : le rover et le drapeau d'arrivée restent visibles.
      const center = new Vector3(x * 0.85 + rover.x * 0.15, 0.2, (z - 2) * 0.85 + rover.z * 0.15);
      return { eye: center.clone().add(new Vector3(0, 7.8 * pull, 4.4 * pull)), look: center };
    }
    const target = new Vector3(x, y * 0.5, z);
    return { eye: target.clone().add(new Vector3(0, 2.2 * pull, 5.4 * pull)), look: target };
  }

  let travelling = false;
  function move(immediate) {
    cancelAnimationFrame(frame);
    travelling = !immediate;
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
      else travelling = false;
    }
    advance(started);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    // L'objet zoomé reste visible au-dessus de la bulle d'activité, en bas de l'écran.
    if (focused) camera.setViewOffset(width, height, 0, height * (focused === 'camp' || focused === 'robot' ? 0.1 : width > 720 ? 0.2 : 0.22), width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    move(true);
  }

  // Gestes directs dans la scène : frotter le panneau, faire tourner la parabole.
  let gesture = null;
  let lastX = 0;
  let lastPuff = 0;
  const pointerRay = new Raycaster();
  const pointer = new Vector2();
  function pick(event, target) {
    const area = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1);
    pointerRay.setFromCamera(pointer, camera);
    return (Array.isArray(target) ? pointerRay.intersectObjects(target, true) : pointerRay.intersectObject(target, true))[0];
  }
  function cleaned() {
    return sand.children.length ? wiped.size / sand.children.length : 1;
  }
  function wipe(test) {
    sand.children.forEach((grain, index) => { if (test(grain.position)) wiped.add(index); });
    showSand();
    gesture?.onProgress?.(cleaned());
  }
  function handle(event) {
    if (gesture.mode === 'scrub') {
      const hit = pick(event, pivots.solar);
      if (!hit) {
        sponge.visible = false;
        draw();
        return;
      }
      sponge.position.copy(hit.point).setY(hit.point.y + 0.08);
      sponge.rotation.y = Math.sin(event.timeStamp / 90) * 0.4;
      sponge.visible = true;
      const before = wiped.size;
      wipe((position) => position.distanceTo(hit.point) < 0.3);
      // Petit nuage de sable quand l'éponge enlève des grains.
      if (wiped.size > before && event.timeStamp - lastPuff > 140) {
        lastPuff = event.timeStamp;
        ripple(hit.point, '#f0cf98', 0, 0.6);
      }
      draw();
    } else if (gesture.mode === 'pick') {
      // Glisser-déposer : l'objet suit le doigt au-dessus du sol ; lâché sur le sac, il y entre.
      if (event.type === 'pointerdown') {
        const loose = [...itemNodes.values()].filter((node) => node.place === 'crate').map((node) => node.group);
        const hit = loose.length ? pick(event, loose) : null;
        let target = hit?.object;
        while (target && !target.userData.item) target = target.parent;
        dragging = target ? itemNodes.get(target.userData.item) : null;
        dragStart = [event.clientX, event.clientY];
        if (dragging) tweens.delete(`item:${target.userData.item}`);
        return;
      }
      if (!dragging) return;
      const area = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1);
      pointerRay.setFromCamera(pointer, camera);
      dragPlane.constant = -(crateTop + 0.35);
      if (!pointerRay.ray.intersectPlane(dragPlane, dragPoint)) return;
      dragging.group.position.copy(dragPoint);
      dragging.group.rotation.z = Math.sin(event.timeStamp / 120) * 0.15;
      const near = Math.hypot(dragPoint.x - ANCHORS.pack[0], dragPoint.z - ANCHORS.pack[2]) < 0.8;
      pivots.pack.scale.setScalar(near ? 1.12 : 1);
      draw();
    } else if (gesture.mode === 'aim') {
      const area = canvas.getBoundingClientRect();
      gesture.value = Math.min(1, Math.max(0, gesture.value + ((event.clientX - lastX) / area.width) * 1.4));
      lastX = event.clientX;
      gesture.onAim(gesture.value);
    }
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!gesture) return;
    canvas.setPointerCapture(event.pointerId);
    lastX = event.clientX;
    handle(event);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (gesture && canvas.hasPointerCapture(event.pointerId)) handle(event);
  }, { signal });
  let dragging = null;
  let dragStart = [0, 0];
  const dragPlane = new Plane(new Vector3(0, 1, 0), 0);
  const dragPoint = new Vector3();
  const release = (event) => {
    if (gesture?.mode === 'pick' && dragging) {
      const node = dragging;
      const id = node.group.userData.item;
      dragging = null;
      node.group.rotation.z = 0;
      pivots.pack.scale.setScalar(1);
      const moved = event ? Math.hypot(event.clientX - dragStart[0], event.clientY - dragStart[1]) : 0;
      const near = Math.hypot(node.group.position.x - ANCHORS.pack[0], node.group.position.z - ANCHORS.pack[2]) < 0.8;
      // Un simple toucher range aussi l'objet ; lâché loin du sac, il retourne sur la caisse.
      if (moved < 8 || near) gesture.onPick(id);
      else fly(id, node, 'crate');
      return;
    }
    if (gesture?.mode !== 'scrub') return;
    sponge.visible = false;
    draw();
  };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });

  observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();
  onReady?.({
    gesture(spec) {
      gesture = spec ?? null;
      canvas.style.cursor = gesture ? ({ scrub: 'crosshair', aim: 'ew-resize', pick: 'pointer' })[gesture.mode] : '';
      canvas.style.touchAction = gesture ? 'none' : '';
      if (gesture?.mode === 'scrub') gesture.onProgress?.(cleaned());
      if (!gesture) release();
      if (gesture?.mode === 'pick') canvas.style.cursor = 'grab';
    },
    // Équivalent clavier : nettoie une bande du panneau, d'avant en arrière.
    wipeBand(index, count) {
      const [, , cz] = ANCHORS.solar;
      const from = cz - 0.9 + (1.8 * index) / count;
      wipe((position) => position.z >= from && position.z < from + 1.8 / count + 0.01);
      draw();
    },
    weather(forecast) {
      if (!forecast) return;
      life.setWind(forecast.wind, forecast.direction);
      if (!alive) life.update(performance.now());
      draw();
    },
    targets: setTargets,
    // Départ du raid : le rover roule vers les dunes, la caméra le suit, puis on passe à la suite.
    launch(done) {
      const mover = pivots.robot;
      if (reducedMotion.matches) {
        setTimeout(done, 400);
        return;
      }
      const from = mover.position.clone();
      const to = from.clone().add(new Vector3(0, 0, -14));
      const spins = robotWheels.map((wheel) => wheel.rotation.x);
      const start = mover.rotation.y;
      focused = 'rover';
      course.visible = false;
      resize();
      let lastDust = 0;
      tweens.set('launch', {
        start: performance.now(),
        duration: 3200,
        step: (t) => {
          mover.rotation.y = start + (Math.round(start / (Math.PI * 2)) * Math.PI * 2 - start) * Math.min(1, t * 4);
          const ease = t * t;
          mover.position.lerpVectors(from, to, ease);
          mover.position.y = groundHeight(mover.position.x, mover.position.z) + Math.abs(Math.sin(t * 40)) * 0.04;
          robotWheels.forEach((wheel, index) => { wheel.rotation.x = spins[index] - ease * 14 * 9; });
          // Traînée de sable derrière le rover.
          if (t - lastDust > 0.05) {
            lastDust = t;
            ripple(mover.position.clone().add(new Vector3(0, 0.1, 0.8)), '#f0cf98', 0, 0.9);
          }
          if (t === 1) done();
        },
      });
      ticking ??= requestAnimationFrame(tick);
    },
    bump,
    stock: showStock,
    // Activité réussie : l'équipement saute de joie et des ondes vertes s'en échappent.
    celebrate(id) {
      const body = pivots[id];
      const point = new Vector3(...(ANCHORS[id] ?? [0, 1.5, 0]));
      [0, 150, 300].forEach((delay, index) => ripple(point, index === 1 ? '#f2c46a' : '#79dfc8', delay, 1.4));
      if (!body || reducedMotion.matches) return;
      const base = body.rotation.y;
      animate(`celebrate:${id}`, (t) => {
        body.position.y = Math.sin(t * Math.PI) * 0.35;
        body.rotation.y = base + Math.sin(t * Math.PI * 2) * 0.15;
        if (t === 1) {
          body.position.y = 0;
          body.rotation.y = base;
        }
      }, 650);
    },
    // Onde qui s'élargit sur une cible : verte si réussi, rouge si raté.
    burst(id, ok = true) {
      const source = markers.children.find((mesh) => mesh.userData.id === id);
      if (!source || reducedMotion.matches) return;
      const ring = new Mesh(markerGeometry, new MeshBasicMaterial({ color: ok ? '#79dfc8' : '#ff5d52', transparent: true, depthTest: false }));
      ring.renderOrder = 11;
      ring.position.copy(source.position);
      ring.quaternion.copy(source.quaternion);
      scene.add(ring);
      tweens.set(`burst:${id}:${performance.now()}`, {
        start: performance.now(),
        duration: 550,
        step: (t) => {
          ring.scale.setScalar(source.scale.x * (1 + t * 1.6));
          ring.material.opacity = 1 - t;
          if (t < 1) return;
          ring.removeFromParent();
          ring.material.dispose();
        },
      });
      ticking ??= requestAnimationFrame(tick);
    },
    hour(value) {
      life.setHour(value);
      draw();
    },
    sponge(u, v) {
      if (u === null || u === undefined) {
        sponge.visible = false;
        draw();
        return;
      }
      const [cx, , cz] = ANCHORS.solar;
      const x = cx - 1 + 2 * u;
      const z = cz - 0.8 + 1.6 * v;
      spongeRay.set(new Vector3(x, 6, z), new Vector3(0, -1, 0));
      const hit = spongeRay.intersectObject(pivots.solar, true)[0];
      sponge.position.set(x, (hit?.point.y ?? 0.6) + 0.08, z);
      sponge.rotation.y = Math.sin(performance.now() / 90) * 0.4;
      sponge.visible = true;
      draw();
    },
    items(state) {
      itemState = { packed: state.packed ?? [], beside: state.beside ?? [], unpacked: state.unpacked ?? [] };
      placeItems();
    },
    dirt(level) {
      if (level >= 1 && dirtLevel < 1) wiped.clear();
      dirtLevel = level;
      showSand();
      draw();
    },
    robot({ x, y, turn }) {
      const mover = pivots.robot;
      const [px, pz] = cell(x, y);
      const from = { x: mover.position.x, z: mover.position.z, angle: mover.rotation.y };
      // Le rover prend le chemin le plus court pour tourner, ses roues tournent et il cahote un peu.
      let angle = -turn * (Math.PI / 2);
      angle = from.angle + Math.atan2(Math.sin(angle - from.angle), Math.cos(angle - from.angle));
      const distance = Math.hypot(px - from.x, pz - from.z);
      const spins = robotWheels.map((wheel) => wheel.rotation.x);
      animate('robot', (t) => {
        const turnPart = Math.min(1, t * 2.5);
        mover.rotation.y = from.angle + (angle - from.angle) * turnPart;
        const drive = Math.max(0, (t - 0.25) / 0.75);
        const ease = drive * drive * (3 - 2 * drive);
        mover.position.x = from.x + (px - from.x) * ease;
        mover.position.z = from.z + (pz - from.z) * ease;
        mover.position.y = Math.abs(Math.sin(drive * Math.PI * 3)) * 0.04 * Math.min(1, distance * 4);
        robotWheels.forEach((wheel, index) => { wheel.rotation.x = spins[index] - ease * distance * 9; });
      }, distance > 0.01 ? 700 : 350);
      if (reducedMotion.matches && focused === 'robot') move(true);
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
      const next = ANCHORS[id] || id === 'camp' || id === 'rover' || SPOTS[id?.replace?.('spot:', '')] ? id : null;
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

  // Les vrais objets du sac remplacent leurs formes simples dès qu'ils sont chargés.
  const itemLoads = Object.entries(ITEM_MODELS).map(async ([id, [file, size]]) => {
    const url = FILES[`../../Assets/${file}`];
    if (!url) throw new Error(`Modèle absent : ${file}`);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Modèle indisponible : ${file}`);
    const { model } = await loadModel(file, response, signal, draw);
    if (signal.aborted) {
      dispose(model);
      return;
    }
    templates.set(id, normalize(model, size));
    refreshItem(id);
  });
  signal.addEventListener('abort', () => templates.forEach((template) => dispose(template)), { once: true });

  // Un modèle absent ou en échec laisse la forme simple à sa place.
  const modelLoads = MODELS.map(async ({ file, gear: slot, colors, size, rx, at, crate }) => {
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
    if (crate) {
      crateTop = new Box3().setFromObject(base).max.y * 0.9 + groundHeight(...at[0].slice(0, 2));
      placeItems();
    }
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
  });
  const loads = [...itemLoads, ...modelLoads];
  let settled = 0;
  onProgress?.(0);
  const results = await Promise.allSettled(loads.map((load) => load.finally(() => {
    settled += 1;
    if (!signal.aborted) onProgress?.(settled * 100 / loads.length);
  })));
  if (!signal.aborted) {
    results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
  }
}
