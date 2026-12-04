import {
  Box3, BufferGeometry, Color, DirectionalLight, DodecahedronGeometry, Float32BufferAttribute, Group, HemisphereLight,
  InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Points,
  PointsMaterial, Raycaster, Scene, SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  antenna, astronaut, clearMaterials, earth as buildEarth, habitat, hullPoints, lander, relaySatellite, robotFallback,
  rover, sampleBin, sampleRock, solarPanel, solid,
} from './moonModels.js';

// Modèles GLB fournis par l'équipe : chacun remplace la forme générée du même rôle dès qu'il est chargé.
// Si un fichier manque ou échoue, la forme générée reste en place (le niveau reste jouable).
// role : [fichier dans Assets/, taille (plus grande dimension, en mètres), pièce mobile ou corps qui prend le relais]
const FILES = import.meta.glob([
  '../../Assets/{earth,robot-color,astronaute-leger}.glb',
  '../../Assets/{Antenna 1 by Ryan Murray - 6lAawwD0f4F,Solar Panel Structure by Quaternius - snXloZEimW,Rocketship by jeremy - ah8WSBbizA6}.glb',
], { query: '?url', import: 'default', eager: true });
const MODELS = {
  suit: ['astronaute-leger.glb', 1.85, 'torso'],
  antenna: ['Antenna 1 by Ryan Murray - 6lAawwD0f4F.glb', 2.2, 'dish'],
  solar: ['Solar Panel Structure by Quaternius - snXloZEimW.glb', 2.4, 'panel'],
  lander: ['Rocketship by jeremy - ah8WSBbizA6.glb', 3.4, 'ascent'],
  robot: ['robot-color.glb', 1.1, null],
};

const D = Math.PI / 180;
// Rotation propre à chaque GLB pour que sa face utile regarde vers -z (vers le Soleil, la Terre…).
const TURN = { solar: Math.PI, antenna: Math.PI / 2, suit: 0, lander: 0 };
// Direction autour de la base : 0° = droit devant la caméra, vers le fond ; angle positif = vers la droite.
const direction = (degrees) => new Vector3(Math.sin(degrees * D), 0, -Math.cos(degrees * D));

const PLACES = {
  habitat: [-2.4, 0, -1.6],
  suit: [0.3, 0, 1.7],
  antenna: [3.1, 0, -2.4],
  solar: [-7.6, 0, -3.4],
  lander: [-6.2, 0, 3.0],
  rover: [-0.2, 0, -5],
  robot: [-1.2, 0, 3.2],
  'bin-basalt': [1.1, 0, 3.4],
  'bin-anorthosite': [2.5, 0, 3.4],
};
// Repères des zones (boutons de la vue d'ensemble).
const ANCHORS = {
  suit: [0.3, 2.3, 1.7],
  habitat: [-2.4, 3.3, -1.6],
  antenna: [3.1, 3, -2.4],
  solar: [-7.6, 2.4, -3.4],
  samples: [1.8, 1.2, 3.4],
  lander: [-6.2, 4.2, 3.0],
};
const HULL = hullPoints().map(([x, y, z]) => [x + PLACES.habitat[0], y, z + PLACES.habitat[2]]);

const CRATERS = [[-13, -9, 3, 0.9], [9, -12, 4, 1.1], [15, 2, 2.5, 0.6], [-16, 5, 3.4, 0.8], [4, -19, 5, 1.3], [-6, -15, 3.5, 0.9], [-1, 13, 3, 0.5], [12, 10, 3.6, 0.8], [-10, 11, 2.2, 0.5], [8.5, 6.5, 1.3, 0.35], [-9, -3.5, 1.4, 0.35]];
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

  // Cailloux du décor : un seul appel de dessin grâce à l'instanciation.
  const pebbles = new InstancedMesh(new DodecahedronGeometry(0.16), solid('#7c869b'), 90);
  pebbles.castShadow = true;
  pebbles.receiveShadow = true;
  const dummy = new Object3D();
  for (let i = 0; i < 90; i += 1) {
    const angle = i * 2.399;
    const radius = 7 + ((i * 37) % 19);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.8;
    dummy.position.set(x, groundHeight(x, z) + 0.05, z);
    dummy.rotation.set(i, i * 2, i * 3);
    dummy.scale.set(0.6 + (i % 5) * 0.5, 0.4 + (i % 3) * 0.3, 0.6 + (i % 4) * 0.4);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  }
  scene.add(pebbles);

  // Étoiles : un seul nuage de points, uniquement au-dessus de l'horizon.
  const stars = [];
  for (let i = 0; i < 700; i += 1) {
    const a = Math.sin(i * 91.7) * 43758.5453;
    const b = Math.sin(i * 47.3) * 12345.6789;
    const theta = (a - Math.floor(a)) * Math.PI * 2;
    const height = 0.04 + (b - Math.floor(b)) * 0.96;
    const flat = Math.sqrt(1 - height * height);
    stars.push(Math.cos(theta) * flat * 85, height * 85, Math.sin(theta) * flat * 85);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute('position', new Float32BufferAttribute(stars, 3));
  scene.add(new Points(starGeometry, new PointsMaterial({ color: '#f6f4ed', size: 1.6, sizeAttenuation: false })));
}

export async function mountMoon({ viewport, signal, onContextLost, onAnchors, onReady, sun: sunAngle = 0, earth: earthAngle = 0 }) {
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

  buildGround(scene);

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
  const builders = { habitat, suit: astronaut, antenna, solar: solarPanel, lander, rover, robot: robotFallback };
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
  pivots.robot.rotation.y = 0.6;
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
  function puff(position, color = '#eef4ff') {
    if (reducedMotion.matches) return;
    const cloud = new Mesh(puffGeometry, new MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    cloud.position.copy(position);
    scene.add(cloud);
    const drift = new Vector3(Math.random() - 0.5, 0.6 + Math.random() * 0.4, Math.random() * 0.6).multiplyScalar(0.7);
    const start = performance.now();
    tweens.set(`puff:${start}:${Math.random()}`, {
      start,
      duration: 700,
      step: (t) => {
        cloud.position.copy(position).addScaledVector(drift, t);
        cloud.scale.setScalar(1 + t * 2.5);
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
    if (at === 'robot') return target.copy(pivots.robot.position).setY(1.2);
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
  function life(now) {
    earthNode.rotation.y = now / 9000;
    const torso = part('suit', 'torso');
    if (torso) torso.position.y = (torso.userData.baseY ?? 1.0) + Math.sin(now / 700) * 0.012;
    const beacon = part('habitat', 'beacon');
    if (beacon) beacon.material.color.set(beaconMode === 'emit' && Math.sin(now / 120) > 0 ? '#ff5d52' : beaconMode === 'idle' && Math.sin(now / 600) > 0.6 ? '#c04a44' : '#5a2424');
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
    const living = (alive || leakAt || beaconMode === 'emit') && !document.hidden;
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
    renderer.render(scene, camera);
  }

  let dishAngle = 80;
  const glow = new Color('#5aa0ff');
  let panelAngle = 0;
  function framing() {
    const pull = Math.max(1, 1.4 / camera.aspect);
    const near = (target, offset) => ({ eye: target.clone().add(offset.multiplyScalar(pull)), look: target });
    if (!focused) return { eye: new Vector3(0, 4.4 * pull, 12.5 * pull), look: new Vector3(0, 1.4, -1) };
    if (focused === 'samples') return { eye: new Vector3(0.6, 6.2 * pull, 10.5 * pull), look: new Vector3(0.6, 0, 2.2) };
    if (focused === 'sky') return { eye: new Vector3(0, 2.2 * pull, 11 * pull), look: new Vector3(0, 3.4, -8) };
    if (focused === 'base') return { eye: new Vector3(-0.6, 5.2 * pull, 11 * pull), look: new Vector3(-0.6, 1, -0.6) };
    if (focused === 'suit') return near(new Vector3(PLACES.suit[0], 1.2, PLACES.suit[2]), new Vector3(1.2, 1.1, 6.2));
    if (focused === 'habitat') return near(new Vector3(PLACES.habitat[0] + 0.2, 1.3, PLACES.habitat[2]), new Vector3(0.8, 1.8, 8));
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
  const robotHome = pivots.robot.position.clone();
  function robotTo(x, z, back = true) {
    const mover = pivots.robot;
    const from = mover.position.clone();
    const to = new Vector3(x, 0, z);
    const angle = Math.atan2(to.x - from.x, to.z - from.z);
    animate('robot', (t) => {
      const there = Math.min(1, t * 2);
      const home = Math.max(0, t * 2 - 1);
      mover.rotation.y = angle;
      mover.position.lerpVectors(from, to, there * there * (3 - 2 * there));
      if (back) mover.position.lerp(robotHome, home * home * (3 - 2 * home));
      mover.position.y = Math.abs(Math.sin(t * Math.PI * 6)) * 0.04;
    }, back ? 1600 : 800);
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
      const body = { samples: pivots.robot }[zone] ?? pivots[zone];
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
    // Roche rangée : elle vole jusqu'au bac et le robot QrX16 vient vérifier.
    store(id, bin, index) {
      const node = rockNodes.get(id);
      if (!node) return;
      node.userData.place = bin;
      const from = node.position.clone();
      const to = binSpot(bin, index);
      animate(`rock:${id}`, (t) => {
        node.position.lerpVectors(from, to, t);
        node.position.y += Math.sin(t * Math.PI) * 0.6;
        node.rotation.z = 0;
        if (t === 1) ripple(to.clone().setY(0.6), '#79dfc8', 0, 0.8);
      }, 450);
      robotTo(PLACES[bin][0] - 0.9, PLACES[bin][2] + 0.3);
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
          if (t - lastDust > 0.04 && t < 0.4) {
            lastDust = t;
            ripple(new Vector3(PLACES.lander[0], 0.2, PLACES.lander[2]), '#c9d1e0', 0, 1.6);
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
      pivots.robot.position.copy(robotHome);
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
  async function load(file) {
    const url = FILES[`../../Assets/${file}`];
    if (!url) throw new Error(`Modèle absent : ${file}`);
    const gltf = await loader.loadAsync(url);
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
      // L'antenne fournie est un réseau horizontal : on la pose en haut du mât généré, qui reste visible.
      if (role === 'dish' && previous) {
        old.visible = true;
        previous.visible = false;
        holder.position.y = previous.position.y - 0.1;
        holder.userData.anchorY = height * 0.6;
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
  const results = await Promise.allSettled([...Object.entries(MODELS).map(([id, spec]) => swap(id, spec)), swapEarth()]);
  if (!signal.aborted) results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
}
