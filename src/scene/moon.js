import {
  Box3, CircleGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap,
  PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  antenna, astronaut, clearMaterials, earth as buildEarth, habitat, hullPoints, lander, relaySatellite,
  rover, sampleBin, sampleRock, solarPanel, solid,
} from './moonModels.js';
import {
  boulderMaterial, boulderSpots, cable, craterField, crates, domePoints, flag, footprints, greenhouse, lamp, horizon, orbiter, panelRow,
  pebbles, sky, station, tanks,
} from './moonDecor.js';
import { createRandom, ROCK_SPOTS } from '../features/moon/scenario.js';

// Modèles GLB fournis par l'équipe : chacun remplace la forme générée du même rôle dès qu'il est chargé.
// Si un fichier manque ou échoue, la forme générée reste en place (le niveau reste jouable).
// role : [fichier dans Assets/, taille (plus grande dimension, en mètres), pièce mobile ou corps qui prend le relais]
const FILES = import.meta.glob([
  '../../Assets/{earth,astronaute-leger}.glb',
  '../../Assets/{Antenna 1 by Ryan Murray - 6lAawwD0f4F,Solar Panel Structure by Quaternius - snXloZEimW,Rocketship by jeremy - ah8WSBbizA6}.glb',
  '../../Assets/{Sun by Poly by Google - 77wHkzwlpOq,Rock by Daniel Van Strien - eKvf58ik1IA,Rocks by Don Carson - kCmxD1l2Qu}.glb',
], { query: '?url', import: 'default', eager: true });
const MODELS = {
  suit: ['astronaute-leger.glb', 1.85, 'torso'],
  antenna: ['Antenna 1 by Ryan Murray - 6lAawwD0f4F.glb', 3.2, 'dish'],
  solar: ['Solar Panel Structure by Quaternius - snXloZEimW.glb', 2.4, 'panel'],
  lander: ['Rocketship by jeremy - ah8WSBbizA6.glb', 3.4, 'ascent'],
};

const D = Math.PI / 180;
// Rotation propre à chaque GLB pour que sa face utile regarde vers -z (vers le Soleil, la Terre…).
const TURN = { solar: Math.PI, antenna: Math.PI, suit: 0, lander: 0 };
// Direction autour de la base : 0° = droit devant la caméra, vers le fond ; angle positif = vers la droite.
const direction = (degrees) => new Vector3(Math.sin(degrees * D), 0, -Math.cos(degrees * D));

const PLACES = {
  habitat: [-2.6, 0, -1.9],
  suit: [0.3, 0, 1.7],
  antenna: [3.6, 0, -2.7],
  solar: [-7.6, 0, -3.4],
  lander: [-6.2, 0, 3.0],
  rover: [-4.2, 0, 1.0],
  greenhouse: [6.4, 0, -4.4],
  'bin-basalt': [1.2, 0, 3.5],
  'bin-anorthosite': [2.7, 0, 3.5],
};
// Repères des zones (boutons de la vue d'ensemble).
const ANCHORS = {
  suit: [PLACES.suit[0], 2.3, PLACES.suit[2]],
  habitat: [PLACES.habitat[0], 3.3, PLACES.habitat[2]],
  antenna: [PLACES.antenna[0], 3, PLACES.antenna[2]],
  solar: [PLACES.solar[0], 2.4, PLACES.solar[2]],
  greenhouse: [PLACES.greenhouse[0], 2.2, PLACES.greenhouse[2]],
  samples: [(PLACES['bin-basalt'][0] + PLACES['bin-anorthosite'][0]) / 2, 1.2, PLACES['bin-basalt'][2]],
  lander: [PLACES.lander[0], 4.2, PLACES.lander[2]],
};
const HULL = hullPoints().map(([x, y, z]) => [x + PLACES.habitat[0], y, z + PLACES.habitat[2]]);
// Obstacles que le rover contourne : [x, z, rayon].
const OBSTACLES = [
  [PLACES.habitat[0] - 1.3, PLACES.habitat[2], 1.5], [PLACES.habitat[0] + 1.3, PLACES.habitat[2] + 0.3, 1.6],
  [PLACES.suit[0], PLACES.suit[2], 0.7], [PLACES.antenna[0], PLACES.antenna[2], 0.8],
  [PLACES.solar[0], PLACES.solar[2], 1.2], [PLACES.lander[0], PLACES.lander[2], 1.7],
  [PLACES.greenhouse[0], PLACES.greenhouse[2], 1.4],
];
// Les deux bacs forment un bloc que le rover contourne par ses coins, sans jamais passer dessus.
// Marge : demi-largeur du rover (0,45 m) plus un peu d'espace.
const BINS_ZONE = (() => {
  const [ax, , az] = PLACES['bin-basalt'];
  const [bx, , bz] = PLACES['bin-anorthosite'];
  const margin = 0.5 + 0.55;
  return { x0: Math.min(ax, bx) - margin, x1: Math.max(ax, bx) + margin, z0: Math.min(az, bz) - margin, z1: Math.max(az, bz) + margin };
})();

// Cratères tirés avec la graine de la partie (voir craterField), fixés au montage de la scène.
let CRATERS = [];
function groundHeight(x, z) {
  const distance = Math.hypot(x, z);
  const blend = Math.min(1, Math.max(0, (distance - 6.5) / 6));
  let height = blend * 0.35 * (Math.sin(x * 0.27) + Math.cos(z * 0.23 + x * 0.1));
  for (const [cx, cz, radius, depth] of CRATERS) {
    const d = Math.hypot(x - cx, z - cz) / radius;
    if (d < 1) height -= depth * (1 - d * d);
    if (d > 0.75 && d < 1.4) height += depth * 0.4 * Math.cos(((d - 1.05) / 0.35) * (Math.PI / 2));
  }
  return height;
}
function inCrater(x, z) {
  return CRATERS.some(([cx, cz, radius]) => Math.hypot(x - cx, z - cz) < radius * 0.95);
}

function dispose(root) {
  const resources = new Set();
  root.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    [material].flat().filter(Boolean).forEach((item) => {
      resources.add(item);
      if (item.map) resources.add(item.map);
    });
  });
  resources.forEach((resource) => resource.dispose());
}

function normalize(model, size) {
  const bounds = new Box3().setFromObject(model);
  const dimensions = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  model.position.x -= center.x;
  model.position.y -= bounds.min.y;
  model.position.z -= center.z;
  const container = new Group();
  container.add(model);
  container.scale.setScalar(size / (Math.max(dimensions.x, dimensions.y, dimensions.z) || 1));
  model.traverse((node) => {
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return container;
}

function buildGround(scene) {
  const plane = new PlaneGeometry(90, 90, 72, 72);
  plane.rotateX(-Math.PI / 2);
  const geometry = plane.toNonIndexed();
  plane.dispose();
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) position.setY(i, groundHeight(position.getX(i), position.getZ(i)));
  // Une teinte par facette : régolithe gris bleuté, fonds de cratères plus sombres.
  const colors = [];
  const base = new Color('#8d97ab');
  const dark = new Color('#6b7489');
  const light = new Color('#a9b2c4');
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    const grain = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    const noise = grain - Math.floor(grain);
    const color = inCrater(x, z) ? dark : noise > 0.82 ? light : base;
    const shade = 0.94 + noise * 0.1;
    for (let k = 0; k < 3; k += 1) colors.push(color.r * shade, color.g * shade, color.b * shade);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new Mesh(geometry, solid('#ffffff', { vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);
}

export async function mountMoon({ viewport, signal, onContextLost, onAnchors, onReady, onProgress, sun: sunAngle = 0, earth: earthAngle = 0, seed = 'base' }) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';

  const scene = new Scene();
  scene.background = new Color('#0b1120');
  const camera = new PerspectiveCamera(42, 1, 0.1, 200);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const eye = new Vector3();
  const look = new Vector3();
  let focused = null;
  let observer;
  let frame;
  let ticking;

  signal.addEventListener('abort', () => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(ticking);
    dispose(scene);
    clearMaterials();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.append(canvas);

  // Une seule lumière qui porte ombre : un Soleil rasant aux ombres longues et nettes.
  const sun = new DirectionalLight('#fff2dc', 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target, new HemisphereLight('#9fb3d9', '#232a3a', 0.55));
  const sunDisc = new Mesh(new SphereGeometry(2.2, 12, 8), new MeshBasicMaterial({ color: '#fff6dc' }));
  const sunHalo = new Mesh(new SphereGeometry(3.6, 12, 8), new MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.18 }));
  scene.add(sunDisc, sunHalo);
  function placeSun(degrees) {
    const dir = direction(degrees);
    sun.position.copy(dir).multiplyScalar(30).setY(7);
    sun.target.position.set(0, 0, 0);
    sunDisc.position.copy(dir).multiplyScalar(70).setY(13);
    sunHalo.position.copy(sunDisc.position);
  }
  placeSun(sunAngle);
  let sunModel = null;

  // Décor tiré avec la graine : les zones de jeu, les roches et les axes des caméras restent dégagés.
  const decorRandom = createRandom(`${seed}:decor`);
  const reserved = [
    ...Object.entries(PLACES).map(([id, [x, , z]]) => [x, z, id === 'habitat' ? 3.4 : ['lander', 'solar', 'greenhouse'].includes(id) ? 2.6 : 1.8]),
    ...ROCK_SPOTS.map(([x, z]) => [x, z, 1.2]),
  ];
  const lanes = [];
  const corridor = ([ax, az], [bx, bz], room) => {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
    for (let i = 1; i <= steps; i += 1) lanes.push([ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps, room]);
  };
  const at = (id) => [PLACES[id][0], PLACES[id][2]];
  corridor([0, 1], [0.6, 14], 2.4);
  for (const [id, degrees, distance] of [['antenna', earthAngle, 7], ['solar', sunAngle, 9]]) {
    const goal = direction(degrees);
    corridor(at(id), [PLACES[id][0] - goal.x * distance, PLACES[id][2] - goal.z * distance], 1.8);
  }
  corridor(at('suit'), [PLACES.suit[0] + 1.5, PLACES.suit[2] + 7], 1.4);
  corridor(at('habitat'), [PLACES.habitat[0] + 1, PLACES.habitat[2] + 9], 1.6);
  corridor(at('lander'), [PLACES.lander[0] + 2.6, PLACES.lander[2] + 9], 1.8);
  corridor(at('greenhouse'), [PLACES.greenhouse[0] - 1.2, PLACES.greenhouse[2] + 7], 1.5);
  // Emplacements possibles du mobilier : la graine choisit lesquels servent.
  const SLOTS = {
    crates: [[0.4, -3.9], [-1.4, -4.6], [6.2, -1.6], [-4.6, 5.6], [5.8, 2.6], [-9.4, -5.6], [7.6, 3.8]],
    tanks: [[-8.6, 5.0], [-8.8, 1.2], [-3.8, 6.4]],
    lamps: [[1.7, -0.6], [-5.4, 2.4], [5.6, 1.6], [-0.6, -4.4], [-8.6, -1.2], [6.8, 4.6], [8.6, -2.4], [-9.6, 2.6]],
    flag: [[1.6, 0.4], [-0.9, 2.5], [-8.8, -0.6]],
    station: [[7, -0.4], [-10, -0.2], [2.4, -6.2], [-3.4, -6.4]],
    panels: [[-11, -2.8], [9.2, -7.6], [-2, -7.6]],
  };
  CRATERS = craterField(decorRandom, [...reserved, ...lanes, ...Object.values(SLOTS).flat().map(([x, z]) => [x, z, 1.8])]);
  buildGround(scene);

  const decor = new Group();
  scene.add(decor);
  const taken = [];
  function settle(node, slots, room = 1.3, turn = decorRandom.next() * Math.PI * 2) {
    const order = [...slots].sort(() => decorRandom.next() - 0.5);
    // Les couloirs des caméras sont un peu rétrécis pour le mobilier bas ; deux meubles ne se touchent jamais.
    const free = order.find(([x, z]) => lanes.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r * 0.55 + room * 0.4)
      && taken.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r + room));
    if (!free) return null;
    const [x, z] = free;
    node.position.set(x, groundHeight(x, z), z);
    node.rotation.y = turn;
    taken.push([x, z, room]);
    decor.add(node);
    return free;
  }
  const sunTurn = Math.atan2(direction(sunAngle).x, direction(sunAngle).z) + Math.PI;
  for (let i = decorRandom.int(2, 3); i > 0; i -= 1) settle(crates(decorRandom), SLOTS.crates, 1.4);
  settle(tanks(), SLOTS.tanks, 1.8);
  const lamps = [];
  for (const color of ['#ff5d52', '#79dfc8', '#f2c46a', '#ff5d52'].slice(0, decorRandom.int(3, 4))) {
    const node = lamp(color);
    if (settle(node, SLOTS.lamps, 0.6)) lamps.push({ node, phase: decorRandom.next() * 6, speed: 300 + decorRandom.next() * 500 });
  }
  const flagAt = settle(flag(), SLOTS.flag, 1, decorRandom.next() * 0.8 - 0.4);
  const stationNode = station();
  settle(stationNode, SLOTS.station, 1.4);
  const row = panelRow();
  settle(row, SLOTS.panels, 2.4, sunTurn);
  // Câbles électriques et traces de pas depuis le sas de l'habitat.
  const [hx, , hz] = PLACES.habitat;
  const door = [hx + 1.0, hz + 2.0];
  decor.add(cable([hx - 1.9, hz - 0.6], [PLACES.solar[0] + 0.4, PLACES.solar[2]], groundHeight, '#f08a3c'));
  decor.add(cable([hx + 2, hz - 0.5], [PLACES.antenna[0] - 0.3, PLACES.antenna[2]], groundHeight));
  decor.add(cable([hx + 2, hz + 0.3], [PLACES.greenhouse[0] - 1.2, PLACES.greenhouse[2] + 0.3], groundHeight, '#f08a3c'));
  const walks = [
    [door, [PLACES.suit[0] - 0.3, PLACES.suit[2] - 0.2], [PLACES['bin-basalt'][0], PLACES['bin-basalt'][2] - 0.7]],
    [door, [PLACES.antenna[0] - 0.8, PLACES.antenna[2] + 0.9]],
    [door, [PLACES.lander[0] + 1.2, PLACES.lander[2] - 0.6]],
  ];
  if (flagAt) walks.push([door, [flagAt[0] - 0.3, flagAt[1] + 0.2]]);
  decor.add(footprints(walks, groundHeight, decorRandom));
  const scatterClear = [...reserved, ...lanes, ...taken];
  decor.add(pebbles(decorRandom, groundHeight, scatterClear));
  decor.add(horizon(decorRandom));
  const stars = sky(decorRandom);
  scene.add(stars.group);
  const boulders = boulderSpots(decorRandom, scatterClear);
  const satellite = orbiter();
  const orbit = { phase: decorRandom.next(), period: 38000 + decorRandom.next() * 20000, tilt: decorRandom.int(-40, 40) };
  scene.add(satellite);

  // Terre basse sur l'horizon du pôle sud : taille et distance hors échelle.
  const earthNode = new Group();
  earthNode.add(buildEarth(2.6));
  earthNode.rotation.z = 0.41;
  scene.add(earthNode);
  const earthPosition = new Vector3();
  function placeEarth(degrees) {
    earthPosition.copy(direction(degrees)).multiplyScalar(30).setY(6.5);
    earthNode.position.copy(earthPosition);
  }
  placeEarth(earthAngle);

  // Équipements : chaque rôle a un pivot posé au sol ; le modèle généré peut être remplacé par un GLB.
  const pivots = {};
  const builders = { habitat, suit: astronaut, antenna, solar: solarPanel, lander, rover, greenhouse };
  for (const [id, build] of Object.entries(builders)) {
    const [x, , z] = PLACES[id];
    pivots[id] = new Group();
    pivots[id].position.set(x, groundHeight(x, z), z);
    pivots[id].add(build());
    scene.add(pivots[id]);
  }
  pivots.suit.rotation.y = -0.35;
  pivots.lander.rotation.y = 0.4;
  pivots.rover.rotation.y = 0.5;
  scene.updateMatrixWorld(true);
  const part = (id, name) => pivots[id].getObjectByName(name);
  const bins = {};
  for (const [id, rim] of [['bin-basalt', '#3a4050'], ['bin-anorthosite', '#f6f4ed']]) {
    bins[id] = sampleBin(rim);
    bins[id].position.set(...PLACES[id]);
    scene.add(bins[id]);
  }

  // Effets : ondes, bouffées de gaz, signal radio.
  const markerGeometry = new TorusGeometry(0.24, 0.035, 6, 28);
  const tweens = new Map();
  function animate(key, step, duration = 350) {
    if (reducedMotion.matches) {
      step(1);
      draw();
      return;
    }
    tweens.set(key, { start: performance.now(), duration, step });
    ticking ??= requestAnimationFrame(tick);
  }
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
  const puffGeometry = new SphereGeometry(0.09, 6, 4);
  function puff(position, color = '#eef4ff', drift = null, duration = 700, grow = 2.5) {
    if (reducedMotion.matches) return;
    const cloud = new Mesh(puffGeometry, new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    cloud.position.copy(position);
    scene.add(cloud);
    drift ??= new Vector3(Math.random() - 0.5, 0.6 + Math.random() * 0.4, Math.random() * 0.6).multiplyScalar(0.7);
    const start = performance.now();
    tweens.set(`puff:${start}:${Math.random()}`, {
      start,
      duration,
      step: (t) => {
        // Sans air, la poussière part en ligne droite et ralentit à peine : on la fait juste s'étaler.
        cloud.position.copy(position).addScaledVector(drift, 1 - (1 - t) ** 2);
        cloud.scale.setScalar(1 + t * grow);
        cloud.material.opacity = 0.9 * (1 - t);
        if (t < 1) return;
        cloud.removeFromParent();
        cloud.material.dispose();
      },
    });
    ticking ??= requestAnimationFrame(tick);
  }

  // Bulles des mini-jeux : anneaux dans la scène, sous les boutons HTML qui portent l'action.
  const rockNodes = new Map();
  const relay = relaySatellite();
  relay.visible = false;
  scene.add(relay);
  function spotPoint(at, target) {
    if (Array.isArray(at)) return target.set(...at);
    if (at.startsWith('hull-')) return target.set(...HULL[Number(at.slice(5))]);
    if (at.startsWith('dome-')) {
      const [point, normal] = DOME[Number(at.slice(5))] ?? DOME[0];
      return pivots.greenhouse.localToWorld(target.copy(point).addScaledVector(normal, 0.05));
    }
    if (at.startsWith('rock-')) {
      const node = rockNodes.get(at);
      if (node) return target.copy(node.position).setY(node.position.y + 0.03);
    }
    if (['glove-left', 'glove-right', 'helmet', 'valve'].includes(at)) {
      part('suit', at)?.getWorldPosition(target);
      if (at === 'valve') target.y += 0.05;
      return target;
    }
    if (at === 'dish' || at === 'panel') {
      const node = part(at === 'dish' ? 'antenna' : 'solar', at);
      node.getWorldPosition(target);
      target.y += node.userData.anchorY ?? 0;
      return target;
    }
    if (at === 'beacon') return part('habitat', 'beacon').getWorldPosition(target);
    if (at === 'radio') return target.set(PLACES.habitat[0] + 1.0, 1.5, PLACES.habitat[2] + 1.9);
    if (at === 'relay') return target.copy(relay.position);
    if (at === 'earth') return target.copy(earthPosition);
    if (PLACES[at]) return target.set(PLACES[at][0], at.startsWith('bin') ? 0.05 : 2.2, PLACES[at][2]);
    return target.set(...(ANCHORS[at] ?? [0, 1, 0]));
  }
  const markers = new Group();
  scene.add(markers);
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
  function layoutTargets(now) {
    if (!markers.children.length) return;
    const beat = alive ? 1 + Math.sin(now / 230) * 0.12 : 1;
    const positions = {};
    markers.children.forEach((mesh) => {
      const { id, at, flat } = mesh.userData;
      spotPoint(at, mesh.position);
      if (flat) mesh.rotation.set(-Math.PI / 2, 0, 0);
      else mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar((flat ? 1.5 : mesh.position.distanceTo(camera.position) * 0.1) * beat);
      projected.copy(mesh.position).project(camera);
      positions[id] = { left: clamp((projected.x + 1) * 50, 4, 96), top: clamp((1 - projected.y) * 50, 8, 92) };
    });
    const key = `${window.innerWidth}x${window.innerHeight}${JSON.stringify(positions)}`;
    if (key === lastTargets) return;
    lastTargets = key;
    onTargets?.(positions);
  }

  // Vie de la base : balise qui clignote, Terre qui tourne, astronaute qui respire.
  let alive = !reducedMotion.matches;
  let beaconMode = 'idle';
  let leakAt = null;
  let lastLeak = 0;
  let relayPhase = null;
  const grow = pivots.greenhouse.getObjectByName('grow');
  const stationLight = stationNode.getObjectByName('light');
  const satelliteLight = satellite.getObjectByName('light');
  function life(now) {
    earthNode.rotation.y = now / 9000;
    stars.twinkle(now);
    if (sunModel) sunModel.children[0].rotation.z = now / 12000;
    lamps.forEach(({ node, phase, speed }) => {
      const on = Math.sin(now / speed + phase) > 0.2;
      node.getObjectByName('light').visible = on;
      node.getObjectByName('glow').visible = on;
    });
    if (grow) grow.material.color.setHSL(0.8, 0.8, 0.62 + Math.sin(now / 900) * 0.12);
    if (stationLight) stationLight.visible = Math.sin(now / 250) > 0.6;
    // Satellite lointain : il traverse le ciel d'un horizon à l'autre, puis repasse.
    const pass = ((now / orbit.period) + orbit.phase) % 1;
    satellite.position.copy(direction(orbit.tilt - 100 + pass * 200)).multiplyScalar(60).setY(6 + Math.sin(pass * Math.PI) * 30);
    satellite.rotation.set(now / 4000, now / 5000, 0);
    if (satelliteLight) satelliteLight.visible = Math.sin(now / 180) > 0.5;
    const torso = part('suit', 'torso');
    if (torso) torso.position.y = (torso.userData.baseY ?? 1.0) + Math.sin(now / 700) * 0.012;
    const beacon = part('habitat', 'beacon');
    if (beacon) beacon.material.color.set(beaconMode === 'emit' && Math.sin(now / 120) > 0 ? '#ff5d52' : beaconMode === 'idle' && Math.sin(now / 600) > 0.6 ? '#c04a44' : '#5a2424');
    if (domeState.leak !== null && now - lastDomeLeak > 130) {
      lastDomeLeak = now;
      const [point, normal] = DOME[domeState.leak];
      const from = pivots.greenhouse.localToWorld(point.clone());
      puff(from, '#e6f4ff', normal.clone().multiplyScalar(0.9).add(new Vector3((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3)), 650, 2);
    }
    if (leakAt && now - lastLeak > 160) {
      lastLeak = now;
      puff(spotPoint(leakAt, new Vector3()));
    }
  }
  function tick(now) {
    tweens.forEach((tween, key) => {
      const progress = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      tween.step(progress);
      if (progress === 1) tweens.delete(key);
    });
    const living = (alive || leakAt || domeState.leak !== null || beaconMode === 'emit') && !document.hidden;
    if (living) life(now);
    if (focused === 'launch' && !travelling) {
      const goal = framing();
      eye.lerp(goal.eye, 0.1);
      look.lerp(goal.look, 0.1);
    }
    draw();
    ticking = tweens.size || living ? requestAnimationFrame(tick) : null;
  }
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
    const view = `${eye.toArray()}|${look.toArray()}|${camera.aspect}`;
    if (view !== lastView) {
      lastView = view;
      onAnchors?.(Object.fromEntries(Object.entries(ANCHORS).map(([id, point]) => {
        const { x, y } = new Vector3(...point).project(camera);
        return [id, { left: (x + 1) * 50, top: (1 - y) * 50 }];
      })));
    }
    layoutTargets(performance.now());
    sunModel?.lookAt(camera.position);
    renderer.render(scene, camera);
  }

  let dishAngle = 80;
  const glow = new Color('#5aa0ff');
  let panelAngle = 0;
  function framing() {
    // Écran étroit (téléphone en portrait) : la caméra recule, mais moins que proportionnellement,
    // et se recentre sur la base pour garder le module et le panneau dans le cadre.
    const pull = Math.max(1, (1.4 / camera.aspect) ** 0.9);
    const shift = camera.aspect < 1 ? -2.2 : 0;
    // Gros plan : un seul objet, étroit, la caméra peut rester plus près.
    const close = Math.max(1, (1.4 / camera.aspect) ** 0.45);
    const near = (target, offset) => ({ eye: target.clone().add(offset.multiplyScalar(close)), look: target });
    if (!focused) return { eye: new Vector3(shift, 4.4 * pull, 12.5 * pull), look: new Vector3(shift, 1.4, -1) };
    if (focused === 'samples') return { eye: new Vector3(0.6, 6.2 * pull, 10.5 * pull), look: new Vector3(0.6, 0, 2.2) };
    if (focused === 'sky') return { eye: new Vector3(0, 2.2 * pull, 11 * pull), look: new Vector3(0, 3.4, -8) };
    if (focused === 'base') return { eye: new Vector3(-0.6, 5.2 * pull, 11 * pull), look: new Vector3(-0.6, 1, -0.6) };
    if (focused === 'suit') return near(new Vector3(PLACES.suit[0], 1.2, PLACES.suit[2]), new Vector3(0.5, 1.9, 6.2));
    if (focused === 'habitat') return near(new Vector3(PLACES.habitat[0] + 0.2, 1.3, PLACES.habitat[2]), new Vector3(0.8, 1.8, 8));
    if (focused === 'greenhouse') return near(new Vector3(PLACES.greenhouse[0], 0.9, PLACES.greenhouse[2]), new Vector3(-1.4, 2.3, 6.4));
    if (focused === 'lander') return near(new Vector3(PLACES.lander[0], 1.4, PLACES.lander[2]), new Vector3(2.2, 2, 8));
    if (focused === 'launch') {
      const ascent = part('lander', 'ascent');
      const top = ascent ? ascent.getWorldPosition(new Vector3()) : new Vector3(...PLACES.lander);
      return { eye: new Vector3(PLACES.lander[0] + 3 * pull, 2 + top.y * 0.35, PLACES.lander[2] + 9 * pull), look: top };
    }
    // Antenne et panneau : la caméra se place derrière l'objet pour voir la Terre ou le Soleil au fond.
    if (focused === 'antenna' || focused === 'solar') {
      const base = new Vector3(PLACES[focused][0], 1.7, PLACES[focused][2]);
      const goal = direction(focused === 'antenna' ? earthAngle : sunAngle);
      const side = new Vector3(-goal.z, 0, goal.x);
      return {
        eye: base.clone().addScaledVector(goal, (focused === 'solar' ? -6.5 : -5) * pull).addScaledVector(side, focused === 'solar' ? -2.4 : 2.6).setY(2.1 + pull * 0.5),
        look: base.clone().addScaledVector(goal, 2).setY(focused === 'solar' ? 1.9 : 2.3),
      };
    }
    return { eye: new Vector3(0, 4.4 * pull, 12.5 * pull), look: new Vector3(0, 1.4, -1) };
  }

  let travelling = false;
  function move(immediate) {
    cancelAnimationFrame(frame);
    travelling = !immediate;
    const goal = framing();
    const from = { eye: eye.clone(), look: look.clone() };
    const started = performance.now();
    function advance(now) {
      const progress = immediate ? 1 : Math.min(1, Math.max(0, (now - started) / 700));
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
    // L'objet zoomé reste visible au-dessus du panneau d'activité, en bas de l'écran.
    if (focused && focused !== 'launch') camera.setViewOffset(width, height, 0, height * (['samples', 'base', 'sky'].includes(focused) ? 0.1 : width > 720 ? 0.18 : 0.22), width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    move(true);
  }

  // Gestes directs dans la scène : tourner (antenne, panneau), sonder la coque, glisser les roches.
  let gesture = null;
  let lastX = 0;
  const pointerRay = new Raycaster();
  const pointer = new Vector2();
  function aimRay(event) {
    const area = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1);
    pointerRay.setFromCamera(pointer, camera);
  }
  // Détecteur de fuite : un petit boîtier qui suit le doigt sur la coque.
  const detector = new Group();
  detector.add(new Mesh(new SphereGeometry(0.12, 8, 6), new MeshBasicMaterial({ color: '#f2c46a' })));
  detector.add(new Mesh(new TorusGeometry(0.2, 0.02, 4, 16), new MeshBasicMaterial({ color: '#f2c46a' })));
  detector.visible = false;
  scene.add(detector);
  const hullPoint = new Vector3();
  function probe(event) {
    aimRay(event);
    const hit = pointerRay.intersectObject(pivots.habitat, true)[0];
    if (!hit) {
      detector.visible = false;
      draw();
      return null;
    }
    detector.position.copy(hit.point).addScaledVector(hit.face?.normal ?? new Vector3(0, 0, 1), 0.08);
    detector.lookAt(camera.position);
    detector.visible = true;
    let best = null;
    HULL.forEach((point, index) => {
      const distance = hullPoint.set(...point).distanceTo(hit.point);
      if (!best || distance < best.distance) best = { index, distance };
    });
    const leak = gesture.leak === null || gesture.leak === undefined ? null : hullPoint.set(...HULL[gesture.leak]).distanceTo(hit.point);
    const heat = leak === null ? 0 : Math.max(0, Math.min(1, 1 - (leak - 0.25) / 2.1));
    detector.children.forEach((child) => child.material.color.set(heat > 0.85 ? '#ff5d52' : heat > 0.5 ? '#f2a93b' : '#79c3ff'));
    draw();
    return { heat, index: best.distance < 0.6 ? best.index : null };
  }

  let dragging = null;
  let dragStart = [0, 0];
  const dragPlane = new Plane(new Vector3(0, 1, 0), -0.45);
  const dragPoint = new Vector3();
  function nearBin(position) {
    return Object.keys(bins).find((id) => Math.hypot(position.x - PLACES[id][0], position.z - PLACES[id][2]) < 0.8) ?? null;
  }
  function handle(event) {
    if (gesture.mode === 'aim') {
      const area = canvas.getBoundingClientRect();
      gesture.value = Math.min(1, Math.max(0, gesture.value + ((event.clientX - lastX) / area.width) * 1.3));
      lastX = event.clientX;
      gesture.onAim(gesture.value);
    } else if (gesture.mode === 'probe') {
      const reading = probe(event);
      if (reading) gesture.onProbe?.(reading);
    } else if (gesture.mode === 'drag') {
      if (event.type === 'pointerdown') {
        aimRay(event);
        const loose = [...rockNodes.values()].filter((node) => node.userData.place === 'ground');
        let target = loose.length ? pointerRay.intersectObjects(loose, true)[0]?.object : null;
        while (target && !target.userData.rock) target = target.parent;
        dragging = target ?? null;
        dragStart = [event.clientX, event.clientY];
        return;
      }
      if (!dragging) return;
      aimRay(event);
      if (!pointerRay.ray.intersectPlane(dragPlane, dragPoint)) return;
      dragging.position.copy(dragPoint);
      dragging.rotation.z = Math.sin(event.timeStamp / 120) * 0.2;
      Object.entries(bins).forEach(([id, bin]) => bin.scale.setScalar(nearBin(dragPoint) === id ? 1.12 : 1));
      draw();
    }
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!gesture) return;
    canvas.setPointerCapture(event.pointerId);
    lastX = event.clientX;
    dragStart = [event.clientX, event.clientY];
    handle(event);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!gesture) return;
    // Le détecteur suit aussi la souris sans clic ; les autres gestes demandent d'appuyer.
    if (gesture.mode === 'probe' || canvas.hasPointerCapture(event.pointerId)) handle(event);
  }, { signal });
  function returnRock(node) {
    const home = node.userData.home;
    const from = node.position.clone();
    animate(`rock:${node.userData.rock}`, (t) => {
      node.position.lerpVectors(from, home, t);
      node.position.y += Math.sin(t * Math.PI) * 0.4;
      node.rotation.z = 0;
    }, 400);
  }
  const release = (event) => {
    const moved = event ? Math.hypot(event.clientX - dragStart[0], event.clientY - dragStart[1]) : 99;
    if (gesture?.mode === 'drag' && dragging) {
      const node = dragging;
      dragging = null;
      Object.values(bins).forEach((bin) => bin.scale.setScalar(1));
      const bin = nearBin(node.position);
      if (moved < 8) {
        returnRock(node);
        gesture.onTapRock?.(node.userData.rock);
      } else if (!bin || !gesture.onDrop(node.userData.rock, bin)) {
        returnRock(node);
      }
      return;
    }
    if (gesture?.mode === 'probe' && event && moved < 10) {
      const reading = probe(event);
      if (reading) gesture.onTap?.(reading);
    }
  };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', () => release(), { signal });
  canvas.addEventListener('pointerleave', () => {
    if (gesture?.mode !== 'probe') return;
    detector.visible = false;
    draw();
  }, { signal });

  // Roches : posées au sol, puis rangées dans le bac choisi.
  function placeRocks(list) {
    stopRover();
    rockNodes.forEach((node) => {
      node.removeFromParent();
    });
    rockNodes.clear();
    for (const rock of list) {
      const node = sampleRock(rock.color);
      node.userData = { rock: rock.id, place: 'ground', home: new Vector3(rock.x, groundHeight(rock.x, rock.z), rock.z) };
      node.position.copy(node.userData.home);
      node.rotation.y = rock.turn * D;
      scene.add(node);
      rockNodes.set(rock.id, node);
    }
    draw();
  }
  function binSpot(bin, index) {
    const [x, , z] = PLACES[bin];
    return new Vector3(x - 0.2 + (index % 3) * 0.2, 0.12 + Math.floor(index / 3) * 0.15, z - 0.1 + (index % 2) * 0.2);
  }

  // Rover : il roule jusqu'à la roche, la charge dans sa benne et la dépose dans le bac.
  const roverNode = pivots.rover;
  const roverHome = { position: roverNode.position.clone(), turn: roverNode.rotation.y };
  const wheels = [];
  roverNode.traverse((node) => { if (node.name === 'wheel') wheels.push(node); });
  const roverQueue = [];
  let roverRun = 0;
  let roverBusy = false;
  let currentJob = null;
  let wheelTurn = 0;
  const play = (key, step, duration) => new Promise((resolve) => {
    animate(key, (t) => {
      step(t);
      if (t === 1) resolve();
    }, duration);
  });
  // Trajet en ligne droite, avec un détour autour de chaque obstacle croisé.
  function route(from, to, depth = 0) {
    for (const [cx, cz, radius] of OBSTACLES) {
      const room = radius + 0.9;
      if (Math.hypot(to.x - cx, to.z - cz) < room || Math.hypot(from.x - cx, from.z - cz) < room) continue;
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const t = Math.max(0, Math.min(1, ((cx - from.x) * dx + (cz - from.z) * dz) / (dx * dx + dz * dz || 1)));
      const px = from.x + dx * t;
      const pz = from.z + dz * t;
      if (depth > 2 || Math.hypot(px - cx, pz - cz) >= room) continue;
      let nx = px - cx;
      let nz = pz - cz;
      if (Math.hypot(nx, nz) < 0.01) [nx, nz] = [-dz, dx];
      const length = Math.hypot(nx, nz);
      const via = new Vector3(cx + (nx / length) * (room + 0.3), 0, cz + (nz / length) * (room + 0.3));
      return [...route(from, via, depth + 1), ...route(via, to, depth + 1)];
    }
    return aroundBins(from, to);
  }
  const insideBins = (x, z) => x > BINS_ZONE.x0 && x < BINS_ZONE.x1 && z > BINS_ZONE.z0 && z < BINS_ZONE.z1;
  function crossesBins(a, b) {
    for (let i = 1; i < 30; i += 1) {
      const t = i / 30;
      if (insideBins(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
    }
    return false;
  }
  // Trajet qui traverse le bloc des bacs : on passe par un ou deux coins, en prenant le plus court.
  function aroundBins(from, to) {
    if (!crossesBins(from, to)) return [to];
    const { x0, x1, z0, z1 } = BINS_ZONE;
    const pad = 0.15;
    const corners = [[x0 - pad, z0 - pad], [x1 + pad, z0 - pad], [x1 + pad, z1 + pad], [x0 - pad, z1 + pad]].map(([x, z]) => new Vector3(x, 0, z));
    const paths = [
      ...corners.map((corner) => [corner]),
      ...corners.map((corner, i) => [corner, corners[(i + 1) % 4]]),
      ...corners.map((corner, i) => [corner, corners[(i + 3) % 4]]),
    ];
    let best = [to];
    let shortest = Infinity;
    for (const via of paths) {
      const points = [from, ...via, to];
      if (points.slice(1).some((point, i) => crossesBins(points[i], point))) continue;
      const length = points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(points[i]), 0);
      if (length < shortest) {
        shortest = length;
        best = [...via, to];
      }
    }
    return best;
  }
  async function drive(points, run) {
    for (const point of points) {
      if (run !== roverRun) return false;
      const from = roverNode.position.clone();
      const dx = point.x - from.x;
      const dz = point.z - from.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.05) continue;
      const startTurn = roverNode.rotation.y;
      let delta = Math.atan2(-dz, dx) - startTurn;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      let dust = 0;
      const wheelStart = wheelTurn;
      await play('rover', (t) => {
        roverNode.rotation.y = startTurn + delta * Math.min(1, t * 3);
        const ease = t * t * (3 - 2 * t);
        roverNode.position.set(from.x + dx * ease, 0, from.z + dz * ease);
        roverNode.position.y = groundHeight(roverNode.position.x, roverNode.position.z) + Math.abs(Math.sin(ease * distance * 4)) * 0.03;
        wheelTurn = wheelStart - ease * distance * 4;
        wheels.forEach((wheel) => { wheel.rotation.y = wheelTurn; });
        if (t - dust > 0.12 && t < 0.9) {
          dust = t;
          puff(roverNode.localToWorld(new Vector3(-0.85, 0.15, (Math.random() - 0.5) * 0.8)), '#aeb7c8');
        }
      }, 500 + distance * 560);
    }
    return run === roverRun;
  }
  const bed = new Vector3(0.2, 0.48, 0);
  async function fetchRock({ node, bin, index, done }, run) {
    const home = node.userData.home;
    const toward = home.clone().sub(roverNode.position).setY(0).normalize();
    if (!await drive(route(roverNode.position, home.clone().addScaledVector(toward, -1.2)), run)) return;
    // Chargement : la roche saute dans la benne.
    const start = node.position.clone();
    await play(`rock:${node.userData.rock}`, (t) => {
      node.position.lerpVectors(start, roverNode.localToWorld(bed.clone()), t);
      node.position.y += Math.sin(t * Math.PI) * 0.7;
    }, 450);
    if (run !== roverRun) return;
    roverNode.attach(node);
    const [bx, , bz] = PLACES[bin];
    // Le rover se gare devant ou derrière le bac (jamais entre les deux bacs), puis se tourne vers lui.
    const side = roverNode.position.z < bz ? -1 : 1;
    const stop = new Vector3(bx, 0, side < 0 ? BINS_ZONE.z0 - 0.45 : BINS_ZONE.z1 + 0.45);
    if (!await drive(route(roverNode.position, stop), run)) return;
    if (!await drive([stop.clone().add(new Vector3(0, 0, -side * 0.1))], run)) return;
    // Déchargement dans le bac.
    scene.attach(node);
    const from = node.position.clone();
    const to = binSpot(bin, index);
    await play(`rock:${node.userData.rock}`, (t) => {
      node.position.lerpVectors(from, to, t);
      node.position.y += Math.sin(t * Math.PI) * 0.6;
      node.rotation.z = 0;
    }, 450);
    if (run !== roverRun) return;
    node.userData.place = bin;
    ripple(to.clone().setY(0.6), '#79dfc8', 0, 0.8);
    done();
  }
  async function roverWork() {
    if (roverBusy) return;
    roverBusy = true;
    const run = roverRun;
    while (run === roverRun) {
      while (roverQueue.length && run === roverRun) {
        currentJob = roverQueue.shift();
        await fetchRock(currentJob, run);
        currentJob = null;
      }
      if (run !== roverRun) return;
      // Retour au garage, puis on regarde si une autre roche attend.
      await drive(route(roverNode.position, roverHome.position), run);
      if (run !== roverRun) return;
      if (!roverQueue.length) break;
    }
    if (run !== roverRun) return;
    const turn = roverNode.rotation.y;
    let delta = roverHome.turn - turn;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    await play('rover', (t) => { roverNode.rotation.y = turn + delta * t; }, 300);
    if (run === roverRun) roverBusy = false;
  }
  function stopRover() {
    roverRun += 1;
    roverBusy = false;
    // Les roches en attente sont tenues pour rangées : la partie peut continuer.
    [currentJob, ...roverQueue.splice(0)].forEach((job) => job?.done());
    currentJob = null;
    tweens.delete('rover');
    roverNode.position.copy(roverHome.position);
    roverNode.rotation.y = roverHome.turn;
  }

  // Signal radio : une petite lueur file vers la Terre (ou le relais) puis revient.
  const pulseBall = new Mesh(new SphereGeometry(0.12, 8, 6), new MeshBasicMaterial({ color: '#79dfc8' }));
  pulseBall.visible = false;
  scene.add(pulseBall);
  function pulse(to = 'earth', seconds = 2.6, color = '#79dfc8') {
    if (reducedMotion.matches) return;
    const from = spotPoint('dish', new Vector3());
    const target = spotPoint(to, new Vector3());
    pulseBall.material.color.set(color);
    pulseBall.visible = true;
    animate('pulse', (t) => {
      const leg = t < 0.5 ? t * 2 : 2 - t * 2;
      pulseBall.position.lerpVectors(from, target, leg);
      pulseBall.scale.setScalar(t < 0.5 ? 1 : 1.4);
      if (t === 1) {
        pulseBall.visible = false;
        ripple(from, color, 0, 1.4);
      }
    }, seconds * 1000);
  }

  // Serre : givre au trou de la micrométéorite, rustine qui prend, plantes qui souffrent du manque d'air.
  const DOME = domePoints();
  let domeState = { leak: null, sealed: [], seal: null, health: 1 };
  let lastDomeLeak = 0;
  const domeMarks = new Group();
  scene.add(domeMarks);
  const markGeometry = new CircleGeometry(0.16, 10);
  const frostMaterial = new MeshBasicMaterial({ color: '#f2f8ff', transparent: true, opacity: 0.9, side: DoubleSide });
  const holeMaterial = new MeshBasicMaterial({ color: '#10182a', side: DoubleSide });
  const patchMaterial = solid('#f2c46a', { side: DoubleSide });
  const leaves = pivots.greenhouse.getObjectByName('plants');
  const leafColor = new Color('#6cc870');
  const wilted = new Color('#a89150');
  function mark(index, material, size, lift) {
    const [point, normal] = DOME[index];
    const node = new Mesh(markGeometry, material);
    const at = pivots.greenhouse.localToWorld(point.clone().addScaledVector(normal, lift));
    node.position.copy(at);
    node.lookAt(at.clone().add(normal));
    node.scale.setScalar(size);
    domeMarks.add(node);
  }
  function applyDome() {
    domeMarks.clear();
    domeState.sealed.forEach((index) => mark(index, patchMaterial, 1.3, 0.03));
    if (domeState.leak !== null) {
      mark(domeState.leak, holeMaterial, 0.35, 0.02);
      mark(domeState.leak, frostMaterial, 1.6, 0.015);
    }
    if (domeState.seal && domeState.seal.progress > 0) mark(domeState.seal.index, patchMaterial, 0.3 + domeState.seal.progress, 0.04);
    if (leaves) {
      leaves.scale.y = 0.55 + 0.45 * domeState.health;
      leaves.children[0]?.material.color.copy(wilted).lerp(leafColor, domeState.health);
    }
    if (domeState.leak !== null) wake();
    draw();
  }
  // Micrométéorite : une traînée lumineuse file du ciel jusqu'au dôme, éclat et débris à l'impact.
  const streak = new Mesh(new SphereGeometry(0.1, 6, 4), new MeshBasicMaterial({ color: '#fff3c4' }));
  streak.visible = false;
  scene.add(streak);
  function meteorStrike(index) {
    const [point, normal] = DOME[index];
    const target = pivots.greenhouse.localToWorld(point.clone());
    const from = target.clone().add(new Vector3(normal.x * 6 - 10, 22, normal.z * 6 - 14));
    streak.visible = true;
    streak.scale.set(1, 1, 9);
    streak.lookAt(target);
    animate('meteor', (t) => {
      streak.position.lerpVectors(from, target, t);
      if (t < 1) return;
      streak.visible = false;
      ripple(target, '#fff3c4', 0, 1.6);
      ripple(target, '#ff8d82', 120, 1.2);
      for (let i = 0; i < 10; i += 1) {
        const drift = normal.clone().multiplyScalar(1.2).add(new Vector3((Math.random() - 0.5) * 1.6, Math.random() * 0.8, (Math.random() - 0.5) * 1.6));
        puff(target.clone(), i % 2 ? '#c9d1e0' : '#fff3c4', drift, 800, 1.5);
      }
    }, 650);
  }

  signal.addEventListener('abort', () => [markGeometry, frostMaterial, holeMaterial].forEach((item) => item.dispose()), { once: true });
  observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();

  onReady?.({
    gesture(spec) {
      gesture = spec ?? null;
      canvas.style.cursor = gesture ? ({ aim: 'ew-resize', probe: 'crosshair', drag: 'grab' })[gesture.mode] : '';
      canvas.style.touchAction = gesture ? 'none' : '';
      if (gesture?.mode !== 'probe') detector.visible = false;
      if (!gesture) release();
      draw();
    },
    targets: setTargets,
    focus(id) {
      const next = ANCHORS[id] || ['samples', 'base', 'sky', 'launch'].includes(id) ? id : null;
      if (next === focused) return;
      const start = { eye: eye.clone(), look: look.clone() };
      focused = next;
      resize();
      eye.copy(start.eye);
      look.copy(start.look);
      move(reducedMotion.matches);
    },
    burst(id, ok = true) {
      const source = markers.children.find((mesh) => mesh.userData.id === id);
      if (!source || reducedMotion.matches) return;
      ripple(source.position, ok ? '#79dfc8' : '#ff5d52', 0, source.scale.x * 1.4);
    },
    celebrate(zone) {
      const point = new Vector3(...(ANCHORS[zone] ?? [0, 1.5, 0]));
      [0, 150, 300].forEach((delay, index) => ripple(point, index === 1 ? '#f2c46a' : '#79dfc8', delay, 1.6));
      const body = { samples: pivots.rover }[zone] ?? pivots[zone];
      if (!body || reducedMotion.matches) return;
      const y = body.position.y;
      animate(`celebrate:${zone}`, (t) => {
        body.position.y = y + Math.sin(t * Math.PI) * 0.3;
        if (t === 1) body.position.y = y;
      }, 600);
    },
    // Combinaison : elle gonfle avec la pression ; un joint qui fuit souffle de petites bouffées.
    suit(level, leak = null) {
      const torso = part('suit', 'torso');
      if (torso) torso.scale.setScalar((torso.userData.scale ?? 1) * (1 + Math.min(1, level) * 0.06));
      leakAt = leak;
      if (leak) wake();
      draw();
    },
    puff(at, color) {
      puff(spotPoint(at, new Vector3()), color);
    },
    panel(degrees, output = 0) {
      const node = part('solar', 'panel') ?? pivots.solar;
      // Les cellules s'illuminent quand le panneau fait face au Soleil.
      node.traverse((child) => { if (child.material?.name === 'cells') child.material.emissive.set('#0b1a33').lerp(glow, output / 100); });
      const from = panelAngle;
      panelAngle = degrees;
      animate('panel', (t) => { node.rotation.y = -(from + (degrees - from) * t) * D; }, 120);
    },
    dish(degrees, strength = 0) {
      const node = part('antenna', 'dish') ?? pivots.antenna;
      const from = dishAngle;
      dishAngle = degrees;
      animate('dish', (t) => { node.rotation.y = -(from + (degrees - from) * t) * D; }, 120);
      pulseBall.material.color.set(strength >= 1 ? '#79dfc8' : '#f2c46a');
    },
    pulse,
    // Fuite : la coque souffle au point de fuite tant qu'elle n'est pas colmatée.
    leak(index) {
      leakAt = index === null || index === undefined ? null : `hull-${index}`;
      if (leakAt) wake();
    },
    dome(state) {
      domeState = { leak: null, sealed: [], seal: null, health: 1, ...state };
      applyDome();
    },
    meteor(index) {
      meteorStrike(index);
    },
    patch(index) {
      const [x, y, z] = HULL[index];
      const patchNode = new Mesh(new SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), solid('#f2c46a'));
      patchNode.position.set(x, y, z);
      patchNode.lookAt(x, y, z + 1);
      patchNode.rotateX(Math.PI / 2);
      patchNode.scale.y = 0.3;
      patchNode.name = 'patch';
      pivots.habitat.attach(patchNode);
      leakAt = null;
      ripple(patchNode.position, '#79dfc8', 0, 1);
      draw();
    },
    beacon(mode) {
      beaconMode = mode;
      wake();
      draw();
    },
    relay(phase) {
      relayPhase = phase;
      relay.visible = phase !== null && phase !== undefined;
      if (relay.visible) {
        // Le satellite se lève à gauche, culmine au-dessus de la base et se couche à droite.
        relay.position.copy(direction(-65 + 130 * phase)).multiplyScalar(22).setY(2 + Math.sin(phase * Math.PI) * 7);
        relay.lookAt(0, 0, 0);
      }
      draw();
      return relayPhase;
    },
    rocks(list) {
      placeRocks(list);
    },
    // Roche rangée : elle retourne à sa place, le rover va la chercher et la dépose dans le bac.
    // Renvoie une promesse tenue quand la roche est dans le bac. instant : sans trajet (reprise de partie).
    store(id, bin, index, instant = false) {
      const node = rockNodes.get(id);
      if (!node) return Promise.resolve();
      if (instant) {
        node.userData.place = bin;
        node.position.copy(binSpot(bin, index));
        draw();
        return Promise.resolve();
      }
      node.userData.place = 'waiting';
      returnRock(node);
      ripple(node.userData.home.clone().setY(0.5), '#79dfc8', 0, 0.8);
      return new Promise((done) => {
        roverQueue.push({ node, bin, index, done });
        roverWork();
      });
    },
    bounceRock(id) {
      const node = rockNodes.get(id);
      if (!node) return;
      returnRock(node);
      ripple(node.userData.home.clone().setY(0.5), '#ff5d52', 0, 0.8);
    },
    // Fin du niveau : le module de remontée décolle, la caméra le suit.
    launch(done) {
      const ascent = part('lander', 'ascent');
      if (!ascent || reducedMotion.matches) {
        setTimeout(done, 400);
        return;
      }
      const flame = ascent.getObjectByName('flame');
      const from = ascent.position.y;
      focused = 'launch';
      resize();
      let lastDust = 0;
      if (flame) flame.visible = true;
      tweens.set('launch', {
        start: performance.now(),
        duration: 3600,
        step: (t) => {
          ascent.position.y = from + t * t * 22;
          ascent.rotation.y = t * 0.6;
          if (flame) flame.scale.set(1, 0.8 + Math.random() * 0.6, 1);
          // Le jet du moteur soulève le régolithe : un anneau de poussière file au ras du sol.
          if (t - lastDust > 0.025 && t < 0.45) {
            lastDust = t;
            const strength = 1 - t / 0.45;
            for (let i = 0; i < 7; i += 1) {
              const angle = Math.random() * Math.PI * 2;
              const reach = (2.5 + Math.random() * 3.5) * strength;
              const origin = new Vector3(PLACES.lander[0] + Math.cos(angle) * 0.6, 0.15, PLACES.lander[2] + Math.sin(angle) * 0.6);
              const drift = new Vector3(Math.cos(angle) * reach, 0.2 + Math.random() * 0.5, Math.sin(angle) * reach);
              puff(origin, Math.random() > 0.5 ? '#b8c0cf' : '#9aa3b6', drift, 1100 + Math.random() * 700, 4 + Math.random() * 3);
            }
            if (t < 0.15) ripple(new Vector3(PLACES.lander[0], 0.2, PLACES.lander[2]), '#c9d1e0', 0, 1.6);
          }
          if (t === 1) done();
        },
      });
      wake();
    },
    reset() {
      const ascent = part('lander', 'ascent');
      if (ascent) {
        ascent.position.y = ascent.userData.baseY ?? 1.3;
        ascent.rotation.y = 0;
      }
      const flame = ascent?.getObjectByName('flame');
      if (flame) flame.visible = false;
      pivots.habitat.children.filter((child) => child.name === 'patch').forEach((child) => child.removeFromParent());
      stopRover();
      domeState = { leak: null, sealed: [], seal: null, health: 1 };
      applyDome();
      leakAt = null;
      beaconMode = 'idle';
      focused = focused === 'launch' ? null : focused;
      resize();
    },
    has3D: () => true,
  });

  // Les GLB remplacent les formes générées. Les pièces nommées de la forme générée (gants, casque,
  // valve, balise) restent en place, invisibles, pour accrocher les bulles des mini-jeux.
  const loader = new GLTFLoader();
  let loaded = 0;
  async function load(file) {
    const url = FILES[`../../Assets/${file}`];
    if (!url) throw new Error(`Modèle absent : ${file}`);
    let gltf;
    try {
      gltf = await loader.loadAsync(url);
    } finally {
      loaded += 1;
      if (!signal.aborted) onProgress?.(loaded / Object.keys(FILES).length * 100);
    }
    if (signal.aborted) {
      dispose(gltf.scene);
      return null;
    }
    return gltf.scene;
  }
  async function swap(id, [file, size, role]) {
    const scene3d = await load(file);
    if (!scene3d) return;
    const model = normalize(scene3d, size);
    const height = new Box3().setFromObject(model).getSize(new Vector3()).y;
    const old = pivots[id].children[0];
    old.visible = false;
    if (role) {
      const previous = old.getObjectByName(role);
      if (previous) previous.name = '';
      // Le modèle entier devient la pièce mobile (il pivote ou décolle d'un bloc).
      const holder = new Group();
      holder.name = role;
      holder.userData = { baseY: 0, anchorY: height * 0.7 };
      holder.add(model);
      // L'antenne fournie a son propre mât, décalé : on la recentre sur ce mât et on l'emboîte
      // dans le moyeu du trépied généré (seuls le mât et la tête générés sont masqués).
      if (role === 'dish' && previous) {
        old.visible = true;
        previous.visible = false;
        const mast = old.getObjectByName('mast');
        if (mast) mast.visible = false;
        const inner = model.children[0];
        model.updateMatrixWorld(true);
        let tallest = null;
        inner.traverse((node) => {
          if (!node.isMesh) return;
          const bounds = new Box3().setFromObject(node);
          if (!tallest || bounds.max.y - bounds.min.y > tallest.max.y - tallest.min.y) tallest = bounds;
        });
        const axis = tallest.getCenter(new Vector3());
        inner.position.x -= axis.x / model.scale.x;
        inner.position.z -= axis.z / model.scale.x;
        inner.position.y -= tallest.min.y / model.scale.x;
        holder.position.y = 0.86;
        holder.userData.anchorY = (tallest.max.y - tallest.min.y) * 0.95;
      }
      if (role === 'ascent') {
        // La flamme générée passe sous la fusée.
        const flame = previous?.getObjectByName('flame');
        if (flame) {
          flame.position.set(0, -0.3, 0);
          holder.add(flame);
        }
      }
      if (role === 'panel') holder.rotation.y = -panelAngle * D;
      if (role === 'dish') holder.rotation.y = -dishAngle * D;
      model.rotation.y = TURN[id] ?? 0;
      pivots[id].add(holder);
    } else {
      pivots[id].add(model);
    }
    draw();
  }
  // Soleil : disque à rayons toujours tourné vers la caméra, qui tourne lentement sur lui-même.
  async function swapSun() {
    const scene3d = await load('Sun by Poly by Google - 77wHkzwlpOq.glb');
    if (!scene3d) return;
    const model = normalize(scene3d, 9);
    model.traverse((node) => {
      node.castShadow = false;
      node.receiveShadow = false;
      if (node.isMesh) {
        node.material.dispose();
        node.material = new MeshBasicMaterial({ color: '#ffd27a' });
      }
    });
    model.children[0].position.y -= new Box3().setFromObject(model).getSize(new Vector3()).y / 2 / model.scale.y;
    const holder = new Group();
    holder.add(model);
    holder.position.copy(sunDisc.position);
    sunDisc.visible = false;
    sunModel = holder;
    scene.add(holder);
    draw();
  }
  // Rochers du décor : deux modèles, recolorés en gris lunaire, posés aux emplacements tirés avec la graine.
  async function scatterBoulders() {
    const [single, cluster] = await Promise.all([
      load('Rock by Daniel Van Strien - eKvf58ik1IA.glb'),
      load('Rocks by Don Carson - kCmxD1l2Qu.glb'),
    ]);
    if (!single || !cluster) return;
    const templates = [single, cluster].map((model) => normalize(model, 1));
    templates.forEach((template) => template.traverse((node) => {
      if (node.isMesh) node.material.dispose();
    }));
    for (const spot of boulders) {
      const template = templates[spot.cluster ? 1 : 0];
      const rock = template.clone();
      rock.traverse((node) => {
        if (node.isMesh) node.material = boulderMaterial(spot.shade);
      });
      rock.scale.multiplyScalar(spot.size * (spot.cluster ? 1.8 : 1));
      rock.position.set(spot.x, groundHeight(spot.x, spot.z) - 0.08 * spot.size, spot.z);
      rock.rotation.set(spot.tilt, spot.turn, spot.tilt * 0.5);
      decor.add(rock);
    }
    draw();
  }
  async function swapEarth() {
    const scene3d = await load('earth.glb');
    if (!scene3d) return;
    const model = normalize(scene3d, 5.2);
    model.traverse((node) => {
      node.castShadow = false;
      node.receiveShadow = false;
    });
    // Centrée sur son repère pour tourner sur elle-même.
    model.position.y = -new Box3().setFromObject(model).getSize(new Vector3()).y / 2;
    earthNode.children[0].visible = false;
    earthNode.add(model);
    draw();
  }
  const results = await Promise.allSettled([...Object.entries(MODELS).map(([id, spec]) => swap(id, spec)), swapEarth(), swapSun(), scatterBoulders()]);
  if (!signal.aborted) results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
}
