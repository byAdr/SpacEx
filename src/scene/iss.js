import {
  AmbientLight, Box3, BoxGeometry, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Plane, Points, PointsMaterial, Raycaster, RingGeometry, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  cardBack, cardTable, cargoShip, chip, clearMaterials, croupierFallback, croupierOutfit, earthFallback, floatingDie, foodPack,
  GOLD, mesh, moduleInterior, ORANGE, playingCard, protocolTable, ROOM, roboticArm, rouletteWheel, scoreboard, situationCard, slotMachine, solarWing,
  solid, wrench,
} from './issModels.js';
import data from '../data/iss.json';
import { createRandom } from '../features/iss/scenario.js';

// Scène 3D du casino orbital : un module de l'ISS vu de l'intérieur, cinq machines et un hublot
// ouvert sur la Terre, le bras robotique et le cargo. Les GLB (Terre, astronaute) remplacent les
// formes générées dès qu'ils sont chargés ; sans eux, la scène reste complète.
const MODELS = {
  earth: 'earth.glb',
  croupier: 'astronaute-leger.glb',
  slot: 'Voting machine by jeremy - aT0tlNvHr4f.glb',
  claw: 'Drill by Kay Lousberg - 8uBbH7Dvmb.glb',
  sign: 'Casino by Poly by Google - ch4RRNmqTUI.glb',
};
const FILES = import.meta.glob([
  '../../Assets/{earth,astronaute-leger}.glb',
  '../../Assets/Voting machine by jeremy - aT0tlNvHr4f.glb',
  '../../Assets/Drill by Kay Lousberg - 8uBbH7Dvmb.glb',
  '../../Assets/Casino by Poly by Google - ch4RRNmqTUI.glb',
], { query: '?url', import: 'default', eager: true });

const PLACES = {
  slot: [-2.05, 0, -3.2],
  roulette: [2.45, 1.95, -3.2],
  cards: [0, 0, -6.6],
  croupier: [0, 0.75, -7.95],
  protocol: [-1.45, 0, -10.6],
  board: [2.5, 2.55, -9.6],
  die: [1.15, 3.05, -1.4],
  sign: [1.55, 0, -8.5],
};
// Plan extérieur du bras et du cargo, vu par le hublot.
const OUTSIDE = { z: -16.5, x: 1.8, y: 1.35, cy: ROOM.window.y };
const ARM_BASE = new Vector3(-1.6, 0.6, OUTSIDE.z);
const ANCHORS = {
  cards: [0, 2.05, -6.6],
  slot: [-2.05, 2.55, -3.2],
  roulette: [2.2, 3.05, -3.2],
  claw: [0, 3.85, -12.9],
  protocol: [-1.45, 1.45, -10.6],
  die: PLACES.die,
};
const CASES = Object.keys(data.protocols);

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
  return container;
}

const toOutside = ([x, y], target = new Vector3()) => target.set(x * OUTSIDE.x, OUTSIDE.cy + y * OUTSIDE.y, OUTSIDE.z);

export async function mountIss({ viewport, signal, onContextLost, onAnchors, onReady, onProgress, seed = 'iss' }) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';

  const scene = new Scene();
  scene.background = new Color('#02040a');
  const camera = new PerspectiveCamera(50, 1, 0.05, 260);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const eye = new Vector3();
  const look = new Vector3();
  const random = createRandom(`${seed}:decor`);
  const textures = [];
  let focused = null;
  let observer;
  let frame;
  let ticking;

  signal.addEventListener('abort', () => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(ticking);
    dispose(scene);
    textures.forEach((texture) => texture.dispose());
    clearMaterials();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.append(canvas);

  // Lumières : éclairage blanc du module, et un Soleil dehors pour la Terre et le cargo.
  const hemi = new HemisphereLight('#f4f7ff', '#5a6378', 1.5);
  const ambient = new AmbientLight('#ffffff', 0.35);
  const lamp = new DirectionalLight('#fff7e6', 1.1);
  lamp.position.set(1.5, 6, 3);
  const sun = new DirectionalLight('#fff2dc', 2.4);
  sun.position.set(6, 4, -10);
  sun.target.position.set(0, 0, -30);
  scene.add(hemi, ambient, lamp, sun, sun.target);

  // Module et décor.
  scene.add(moduleInterior(random));
  const glass = scene.getObjectByName('glass');

  // Dehors : étoiles, Terre, aile solaire, bras et cargo.
  const starGeometry = new BufferGeometry();
  const starPositions = [];
  for (let i = 0; i < 600; i += 1) {
    const direction = new Vector3(random.next() - 0.5, random.next() - 0.5, -random.next()).normalize();
    starPositions.push(...direction.multiplyScalar(220).toArray());
  }
  starGeometry.setAttribute('position', new Float32BufferAttribute(starPositions, 3));
  scene.add(new Points(starGeometry, new PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false })));
  const earth = new Group();
  earth.position.set(0, -34, -62);
  earth.add(earthFallback(30));
  scene.add(earth);
  const atmosphere = new Mesh(new SphereGeometry(31.2, 32, 16), new MeshBasicMaterial({ color: '#7fb8ff', transparent: true, opacity: 0.18 }));
  atmosphere.position.copy(earth.position);
  scene.add(atmosphere);
  const wing = solarWing();
  wing.position.set(4.5, 6.5, -24);
  wing.rotation.set(0.2, 0.5, 0.1);
  scene.add(wing);

  const arm = roboticArm();
  arm.group.position.copy(ARM_BASE);
  scene.add(arm.group);
  let clawHead = null;
  const cargo = cargoShip();
  cargo.group.scale.setScalar(0.6);
  scene.add(cargo.group);
  toOutside([0.4, 0.3], cargo.group.position);
  const effectorPoint = new Vector3();

  // Machines.
  const slot = slotMachine(data.slot.symbols);
  slot.group.position.set(...PLACES.slot);
  slot.group.rotation.y = Math.PI / 2;
  textures.push(...slot.textures);
  scene.add(slot.group);
  const wheel = rouletteWheel(data.roulette.sectors, data.roulette.greens);
  wheel.group.position.set(...PLACES.roulette);
  textures.push(...wheel.textures);
  scene.add(wheel.group);
  const table = cardTable();
  table.position.set(...PLACES.cards);
  scene.add(table);
  const back = cardBack();
  textures.push(back.texture);
  const answerCards = ['A', 'B', 'C'].map((letter, index) => {
    const card = playingCard(back.texture);
    card.group.position.set(-0.6 + index * 0.6, 0.96, -6.05);
    card.letter = letter;
    card.home = card.group.position.clone();
    textures.push(card.face.texture);
    scene.add(card.group);
    return card;
  });
  const deck = new Group();
  for (let i = 0; i < 6; i += 1) {
    const card = playingCard(back.texture);
    card.flip.rotation.z = Math.PI;
    card.group.position.y = i * 0.012;
    card.group.rotation.y = (random.next() - 0.5) * 0.2;
    deck.add(card.group);
    textures.push(card.face.texture);
  }
  deck.position.set(0.85, 0.95, -6.95);
  scene.add(deck);
  const situation = situationCard();
  textures.push(situation.face.texture);
  situation.node.position.set(0, 1.42, -7.25);
  situation.node.rotation.x = -0.25;
  scene.add(situation.node);
  // Pile de jetons du joueur, près de sa place à table.
  const stack = new Group();
  stack.position.set(-0.85, 0.95, -5.95);
  scene.add(stack);
  const chipColors = ['#c0392b', '#2f5f9e', '#1f8a4c', '#f2c46a'];

  const protocolDesk = protocolTable(CASES.map((id) => data.protocols[id].short));
  textures.push(protocolDesk.felt.texture);
  protocolDesk.group.position.set(...PLACES.protocol);
  protocolDesk.group.rotation.y = 0.25;
  scene.add(protocolDesk.group);
  let avatar = { color: ORANGE };
  let playerChip = chip(avatar.color);
  playerChip.position.set(0, 0.88, 0.42);
  protocolDesk.group.add(playerChip);
  const caseWorld = (id, target = new Vector3()) => {
    const index = CASES.indexOf(id);
    return protocolDesk.group.localToWorld(target.set(protocolDesk.cases[index] ?? 0, 0.9, 0));
  };

  const board = scoreboard();
  textures.push(board.screen.texture);
  board.group.position.set(...PLACES.board);
  scene.add(board.group);
  let boardInfo = {};

  // Croupier : astronaute flottant derrière la table (GLB chargé plus bas).
  const croupier = new Group();
  croupier.position.set(...PLACES.croupier);
  const croupierBody = croupierFallback();
  croupier.add(croupierBody);
  const outfit = croupierOutfit();
  outfit.position.set(0, 1.18, 0.3);
  croupier.add(outfit);
  scene.add(croupier);

  // Petits objets qui dérivent : dé, clé à molette, sachets repas, jetons perdus.
  const die = floatingDie();
  die.position.set(...PLACES.die);
  scene.add(die);
  const drifters = [];
  const addDrifter = (node, position) => {
    node.position.set(...position);
    node.userData = { home: node.position.clone(), phase: random.next() * 10, spin: new Vector3(random.next(), random.next(), random.next()).multiplyScalar(0.6) };
    scene.add(node);
    drifters.push(node);
  };
  addDrifter(wrench(), [-1.2, 3.2, -1.0]);
  addDrifter(foodPack('#f2c46a'), [1.6, 2.6, 0.8]);
  addDrifter(foodPack('#79dfc8'), [-0.6, 3.4, -9.0]);
  for (let i = 0; i < 4; i += 1) addDrifter(chip(chipColors[i]), [random.next() * 3 - 1.5, 2.5 + random.next(), -2 - random.next() * 8]);

  // Effets : anneaux, pièces qui jaillissent.
  const tweens = new Map();
  function animate(key, step, duration = 350) {
    tweens.set(key, { step, duration, start: performance.now() });
    ticking ??= requestAnimationFrame(tick);
  }
  const ringGeometry = new RingGeometry(0.16, 0.22, 24);
  function ripple(position, color) {
    if (reducedMotion.matches) return;
    const ring = new Mesh(ringGeometry, new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false }));
    ring.renderOrder = 11;
    ring.position.copy(position);
    ring.quaternion.copy(camera.quaternion);
    scene.add(ring);
    const key = Symbol('ripple');
    animate(key, (progress) => {
      ring.scale.setScalar(1 + progress * 3);
      ring.material.opacity = 0.9 * (1 - progress);
      if (progress === 1) {
        scene.remove(ring);
        ring.material.dispose();
      }
    }, 700);
  }
  const coinGeometry = chip('#000').children[0].geometry;
  function coinBurst(origin, count = 26, spread = 2.2, duration = 2600) {
    if (reducedMotion.matches) return;
    const coins = [];
    for (let i = 0; i < count; i += 1) {
      const coin = new Mesh(coinGeometry, solid(i % 3 ? GOLD : chipColors[i % 4]));
      coin.position.copy(origin);
      coin.userData = {
        velocity: new Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(spread * (0.5 + Math.random() * 0.6)),
        spin: new Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
      };
      scene.add(coin);
      coins.push(coin);
    }
    let last = 0;
    animate(Symbol('coins'), (progress) => {
      const dt = (progress - last) * (duration / 1000);
      last = progress;
      coins.forEach((coin) => {
        coin.position.addScaledVector(coin.userData.velocity, dt);
        coin.userData.velocity.multiplyScalar(0.985);
        coin.rotation.x += coin.userData.spin.x * dt;
        coin.rotation.y += coin.userData.spin.y * dt;
      });
      if (progress === 1) coins.forEach((coin) => scene.remove(coin));
    }, duration);
  }

  // Repères des bulles d'action : chaque « at » renvoie un point de la scène.
  function spotPoint(at, target) {
    if (Array.isArray(at)) return target.set(...at);
    if (at.startsWith('card-')) {
      const card = answerCards.find((item) => item.letter === at.slice(5));
      return target.copy(card.group.position).setY(card.group.position.y + 0.05);
    }
    if (at.startsWith('case-')) return caseWorld(at.slice(5), target).add(new Vector3(0, 0.12, 0));
    if (at === 'deck') return target.copy(deck.position).setY(deck.position.y + 0.2);
    if (at === 'lever') return slot.lever.getWorldPosition(target).add(new Vector3(0.1, 0.5, 0));
    if (at === 'wheel') return target.set(PLACES.roulette[0] - 0.2, PLACES.roulette[1] - 1.05, PLACES.roulette[2]);
    if (at === 'arm') return target.set(0, 0.75, -12.7);
    if (at === 'effector') return target.copy(effectorPoint);
    if (at === 'cargo') return cargo.fixture.getWorldPosition(target);
    if (at === 'croupier') return target.copy(croupier.position).setY(2.1);
    return target.set(...(ANCHORS[at] ?? [0, 1.5, -5]));
  }
  const markerGeometry = new RingGeometry(0.5, 0.62, 28);
  const markers = new Group();
  scene.add(markers);
  let onTargets = null;
  let lastTargets = '';
  function setTargets(items, onLayout) {
    markers.children.forEach((node) => node.material.dispose());
    markers.clear();
    onTargets = items ? onLayout : null;
    lastTargets = '';
    for (const item of items ?? []) {
      const node = new Mesh(markerGeometry, new MeshBasicMaterial({ color: item.color ?? '#f2c46a', transparent: true, opacity: 0.8, depthTest: false }));
      node.renderOrder = 10;
      node.userData = item;
      markers.add(node);
    }
    draw();
  }
  const projected = new Vector3();
  const clamp = (value, min, max) => Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;
  function layoutTargets(now) {
    if (!markers.children.length) return;
    const beat = alive ? 1 + Math.sin(now / 230) * 0.1 : 1;
    const positions = {};
    markers.children.forEach((node) => {
      const { id, at } = node.userData;
      spotPoint(at, node.position);
      node.quaternion.copy(camera.quaternion);
      node.scale.setScalar(node.position.distanceTo(camera.position) * 0.07 * beat);
      projected.copy(node.position).project(camera);
      positions[id] = { left: clamp((projected.x + 1) * 50, 4, 96), top: clamp((1 - projected.y) * 50, 8, 92) };
    });
    const key = `${window.innerWidth}x${window.innerHeight}${JSON.stringify(positions)}`;
    if (key === lastTargets) return;
    lastTargets = key;
    onTargets?.(positions);
  }

  // États reçus des machines.
  let reelState = { positions: [0, 0, 0], spinning: [false, false, false] };
  let wheelState = { angle: 0, ball: { mode: 'float', angle: 0 } };
  const ARM_REST = { effector: [0, 0.55], cargo: [0.3, -0.62], closed: false, progress: 0, phase: 'sweep' };
  let armState = { ...ARM_REST };
  let night = false;
  let zeroG = false;
  let gold = false;
  const applyReels = () => slot.screen.redraw(reelState.positions);
  const ballLocal = new Vector3();
  function applyWheel() {
    wheel.spinner.rotation.x = wheelState.angle;
    const { ball } = wheelState;
    const sectorStep = (Math.PI * 2) / data.roulette.sectors;
    if (ball.mode === 'rim' || ball.mode === 'pocket') {
      // Dans sa case, la bille tourne avec le cylindre : la case n° k est à -k crans sur la
      // face, et un point de la face tourné de θ apparaît à son angle moins θ.
      const a = ball.mode === 'pocket' ? -ball.sector * sectorStep - wheelState.angle : ball.angle;
      const r = ball.mode === 'pocket' ? 0.55 : 0.74;
      ballLocal.set(-0.12, Math.cos(a) * r, -Math.sin(a) * r);
    } else if (ball.mode === 'drift') {
      const t = ball.t ?? 0;
      ballLocal.set(-0.3 - t * 0.5, 0.3 + t * 0.25, Math.sin(t * 2) * 0.3);
    } else if (ball.mode === 'bounce') {
      const t = ball.t ?? 0;
      ballLocal.set(-0.2 - t * 1.6, 0.74 + t * 0.9, t * 0.4);
    } else {
      const t = performance.now() / 1000;
      ballLocal.set(-0.45 + Math.sin(t * 0.7) * 0.06, 0.1 + Math.sin(t * 1.1) * 0.12, Math.cos(t * 0.8) * 0.15);
    }
    wheel.ball.position.copy(ballLocal);
  }
  // Bras : cinématique inverse à deux segments dans le plan extérieur.
  const segment = 1.9;
  const local = new Vector3();
  function applyArm() {
    const target = toOutside(armState.effector, new Vector3());
    local.copy(target).sub(ARM_BASE);
    const distance = Math.min(segment * 2 - 0.01, Math.hypot(local.x, local.y));
    const base = Math.atan2(local.y, local.x);
    const bend = Math.acos(Math.min(1, distance / (2 * segment)));
    arm.shoulder.rotation.z = base + bend - Math.PI / 2;
    arm.elbow.rotation.z = -2 * bend;
    // La pince pointe toujours vers le bas, comme dans une machine à pince.
    arm.wrist.rotation.z = Math.PI - arm.shoulder.rotation.z - arm.elbow.rotation.z;
    arm.wrist.getWorldPosition(effectorPoint);
    arm.snares.forEach((snare, index) => {
      const angle = (index * Math.PI * 2) / 3;
      const r = armState.closed ? 0.05 : 0.12;
      snare.position.set(Math.cos(angle) * r, 0.42, Math.sin(angle) * r);
    });
    if (clawHead) clawHead.scale.set(armState.closed ? 0.78 : 1, 1, armState.closed ? 0.78 : 1);
    toOutside(armState.cargo, cargo.group.position);
    cargo.group.position.z = OUTSIDE.z - 0.45;
    const light = cargo.fixture.getObjectByName('light');
    if (light) light.material.color.set(armState.progress > 0 ? '#ffd08b' : '#79dfc8');
  }
  function applyNight() {
    sun.intensity = night ? 0.15 : 2.4;
    if (glass) glass.material.opacity = night ? 0.55 : 0.06;
    if (glass) glass.material.color.set(night ? '#02040a' : '#9fd0ff');
  }
  function applyGold() {
    const accent = gold ? '#ffd08b' : '#fff7e6';
    lamp.color.set(accent);
    hemi.color.set(gold ? '#ffe9b8' : '#f4f7ff');
  }

  // Cartes : recto, verso, retournement.
  function applyCards(state) {
    situation.face.redraw({ title: state?.title || 'Faites vos jeux', situation: state?.situation || 'Le croupier mélange les cartes…' });
    answerCards.forEach((card, index) => {
      const choice = state?.choices?.[index];
      card.group.visible = Boolean(choice);
      if (!choice) return;
      card.face.redraw({ letter: choice.letter, text: choice.text, state: choice.flipped ? (choice.correct ? 'good' : choice.letter === state.picked ? 'bad' : null) : null });
      // Au tirage, la carte est posée face visible ; au dévoilement, la bonne se soulève.
      const lift = choice.flipped && choice.correct ? 0.12 : 0;
      const tilt = choice.flipped ? 0.55 : 0;
      const from = { y: card.group.position.y, x: card.flip.rotation.x };
      animate(`card-${index}`, (progress) => {
        const ease = progress * progress * (3 - 2 * progress);
        card.group.position.y = from.y + (card.home.y + lift - from.y) * ease;
        card.flip.rotation.x = from.x + (tilt - from.x) * ease;
      }, reducedMotion.matches ? 1 : 450);
    });
    if (state?.phase === 'choose' && !reducedMotion.matches) {
      answerCards.forEach((card, index) => {
        const start = deck.position.clone();
        animate(`deal-${index}`, (progress) => {
          const t = Math.min(1, Math.max(0, progress * 1.6 - index * 0.25));
          const ease = 1 - (1 - t) ** 3;
          card.group.position.lerpVectors(start, card.home, ease);
          card.group.position.y += Math.sin(ease * Math.PI) * 0.35;
          card.group.rotation.y = (1 - ease) * 2;
        }, 900);
      });
    }
    draw();
  }

  // Vie du module : croupier qui flotte, objets qui dérivent, Terre qui tourne, ampoules qui clignotent.
  let alive = !reducedMotion.matches;
  let croupierMood = { kind: 'idle', at: 0 };
  function life(now) {
    const t = now / 1000;
    earth.rotation.y = t / 40;
    croupier.position.y = PLACES.croupier[1] + Math.sin(t * 0.9) * 0.06;
    croupier.rotation.y = zeroG ? t * 0.6 : Math.sin(t * 0.4) * 0.12;
    const mood = (now - croupierMood.at) / 1000;
    if (mood < 1) {
      if (croupierMood.kind === 'win') croupier.position.y += Math.sin(mood * Math.PI) * 0.25;
      if (croupierMood.kind === 'lose') croupier.rotation.z = Math.sin(mood * Math.PI * 6) * 0.08 * (1 - mood);
      if (croupierMood.kind === 'deal') croupier.rotation.y += Math.sin(mood * Math.PI) * 0.6;
    } else {
      croupier.rotation.z = zeroG ? Math.sin(t * 0.5) * 0.4 : 0;
    }
    die.rotation.set(t * 0.5, t * 0.7, t * 0.3);
    die.position.y = PLACES.die[1] + Math.sin(t * 0.8) * 0.12;
    const range = zeroG ? 0.9 : 0.2;
    drifters.forEach((node) => {
      const { home, phase, spin } = node.userData;
      node.position.set(home.x + Math.sin(t * 0.3 + phase) * range, home.y + Math.sin(t * 0.4 + phase * 2) * range * 0.6, home.z + Math.cos(t * 0.25 + phase) * range);
      node.rotation.set(t * spin.x, t * spin.y, t * spin.z);
    });
    if (zeroG) {
      answerCards.forEach((card, index) => { card.group.position.y = card.home.y + 0.3 + Math.sin(t + index) * 0.15; });
      stack.position.y = 1.3 + Math.sin(t * 0.7) * 0.2;
    }
    const busy = reelState.spinning.some(Boolean);
    slot.bulbs.forEach((bulb, index) => {
      bulb.material.color.set(busy ? (Math.sin(t * 12 + index) > 0 ? '#ffd08b' : '#5a3a10') : Math.sin(t * 2 + index * 0.7) > 0.3 ? '#ffd08b' : '#a87a30');
    });
    if (wheelState.ball.mode === 'float') applyWheel();
    // Cargo au repos : il oscille doucement en attendant la pince.
    if (!armState.progress) {
      cargo.body.rotation.z = Math.sin(t * 0.3) * 0.08;
      cargo.group.position.y = OUTSIDE.cy + armState.cargo[1] * OUTSIDE.y + Math.sin(t * 0.5) * 0.04;
    }
    const light = cargo.fixture.getObjectByName('light');
    if (light) light.visible = Math.sin(t * 4) > -0.2;
  }
  function tick(now) {
    tweens.forEach((tween, key) => {
      const progress = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
      tween.step(progress);
      if (progress === 1) tweens.delete(key);
    });
    const living = alive && !document.hidden;
    if (living) life(now);
    draw();
    ticking = tweens.size || living ? requestAnimationFrame(tick) : null;
  }
  const wake = () => { ticking ??= requestAnimationFrame(tick); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }, { signal });
  reducedMotion.addEventListener('change', () => {
    alive = !reducedMotion.matches;
    if (alive) wake();
  }, { signal });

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
        const { x, y, z } = new Vector3(...point).project(camera);
        return [id, z < 1 ? { left: (x + 1) * 50, top: (1 - y) * 50 } : null];
      }).filter(([, point]) => point && point.left > 2 && point.left < 98 && point.top > 2 && point.top < 98)));
    }
    layoutTargets(performance.now());
    renderer.render(scene, camera);
  }

  // En portrait, la caméra élargit son champ au lieu de reculer : sinon elle sortirait du module.
  function spread() {
    const wide = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    return Math.max(1, (Math.tan((50 * Math.PI) / 360) * 1.5) / wide);
  }
  const inside = (eye) => eye.set(eye.x, Math.min(eye.y, ROOM.height - 0.35), Math.min(eye.z, ROOM.near - 0.6));
  function framing() {
    const pull = spread() ** 0.8;
    const goal = shot(pull);
    inside(goal.eye);
    return goal;
  }
  function shot(pull) {
    if (!focused) return { eye: new Vector3(0, 2.5 + (pull - 1) * 0.5, 2.6 + 3.4 * (pull - 1)), look: new Vector3(0, 1.45, -8) };
    const near = (target, offset) => ({ eye: target.clone().add(offset.multiplyScalar(Math.max(1, (spread() * 0.93) ** 0.5))), look: target });
    if (focused === 'cards') return near(new Vector3(0, 1.15, -6.9), new Vector3(0, 2.1, 3.6));
    if (focused === 'slot') return near(new Vector3(-2.0, 1.4, -3.2), new Vector3(2.9, 0.4, 0.25));
    if (focused === 'roulette') return near(new Vector3(2.3, 1.75, -3.2), new Vector3(-3.0, 0.4, 0.2));
    // Pince : la caméra reste derrière le croupier (z -7,95) ; en portrait, le champ s'élargit.
    if (focused === 'claw') return { eye: new Vector3(0, 2.1, -9.1 + Math.min(0.5, (pull - 1) * 0.6)), look: new Vector3(0, 2.1, -16.5) };
    if (focused === 'protocol') return near(new Vector3(-1.4, 0.85, -10.5), new Vector3(0.35, 1.7, 2.1));
    return { eye: new Vector3(0, 2.3, 6.2 * pull), look: new Vector3(0, 1.75, -8) };
  }
  function move(immediate) {
    cancelAnimationFrame(frame);
    const goal = framing();
    const from = { eye: eye.clone(), look: look.clone() };
    const started = performance.now();
    function advance(now) {
      const progress = immediate ? 1 : Math.min(1, Math.max(0, (now - started) / 800));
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
    camera.fov = camera.aspect < 1 ? Math.min(72, 50 + (1 - camera.aspect) * 45) : 50;
    // La machine zoomée reste visible au-dessus du panneau, en bas de l'écran.
    if (focused) camera.setViewOffset(width, height, 0, height * (width > 720 ? 0.2 : 0.24), width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    move(true);
  }

  // Gestes dans la scène : lancer la roulette d'un geste, guider le bras du doigt.
  let gesture = null;
  let drag = null;
  const pointerRay = new Raycaster();
  const pointer = new Vector2();
  const outsidePlane = new Plane(new Vector3(0, 0, 1), -OUTSIDE.z);
  const hit = new Vector3();
  function steer(event) {
    const area = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - area.left) / area.width) * 2 - 1, -((event.clientY - area.top) / area.height) * 2 + 1);
    pointerRay.setFromCamera(pointer, camera);
    if (!pointerRay.ray.intersectPlane(outsidePlane, hit)) return;
    const x = Math.max(-0.9, Math.min(0.9, hit.x / OUTSIDE.x));
    const y = Math.max(-0.9, Math.min(0.9, (hit.y - OUTSIDE.cy) / OUTSIDE.y));
    gesture.onSteer?.([x, y]);
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!gesture) return;
    canvas.setPointerCapture?.(event.pointerId);
    drag = { x: event.clientX, t: performance.now(), speed: 0 };
    if (gesture.mode === 'steer') steer(event);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!gesture || !drag) return;
    if (gesture.mode === 'steer') steer(event);
    if (gesture.mode === 'spin') {
      const now = performance.now();
      const dt = Math.max(1, now - drag.t) / 1000;
      const instant = Math.abs(event.clientX - drag.x) / canvas.clientWidth / dt;
      drag.speed = drag.speed * 0.6 + instant * 0.4;
      drag.x = event.clientX;
      drag.t = now;
      gesture.onPreview?.(Math.min(90, drag.speed * 13));
    }
  }, { signal });
  const release = () => {
    if (gesture?.mode === 'spin' && drag) {
      const idle = performance.now() - drag.t > 120;
      const rpm = idle ? 0 : Math.min(90, drag.speed * 13);
      if (rpm > 2) gesture.onSpin?.(rpm);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });

  observer = new ResizeObserver(resize);
  observer.observe(viewport);
  resize();
  applyReels();
  applyWheel();
  applyArm();
  board.screen.redraw(boardInfo);
  if (alive) wake();

  function buildStack(count) {
    stack.clear();
    const shown = Math.min(30, count);
    for (let i = 0; i < shown; i += 1) {
      const piece = chip(i === shown - 1 ? avatar.color : chipColors[Math.floor(i / 5) % chipColors.length]);
      piece.position.set((i % 2) * 0.004, i * 0.032, 0);
      stack.add(piece);
    }
  }

  onReady?.({
    gesture(spec) {
      gesture = spec ?? null;
      drag = null;
      canvas.style.cursor = gesture ? ({ spin: 'ew-resize', steer: 'crosshair' })[gesture.mode] ?? '' : '';
      canvas.style.touchAction = gesture ? 'none' : '';
      draw();
    },
    targets: setTargets,
    focus(id) {
      const next = ['cards', 'slot', 'roulette', 'claw', 'protocol'].includes(id) ? id : null;
      if (next === focused) return;
      const start = { eye: eye.clone(), look: look.clone() };
      focused = next;
      resize();
      eye.copy(start.eye);
      look.copy(start.look);
      move(reducedMotion.matches);
    },
    cards: applyCards,
    reels(state) {
      reelState = state;
      applyReels();
      wake();
    },
    lever() {
      animate('lever', (progress) => {
        slot.lever.rotation.z = -Math.sin(progress * Math.PI) * 1.1;
      }, reducedMotion.matches ? 1 : 500);
    },
    night(on) {
      night = Boolean(on);
      applyNight();
      draw();
    },
    wheel(state) {
      wheelState = state;
      applyWheel();
      draw();
    },
    arm(state) {
      armState = state;
      applyArm();
      draw();
    },
    table({ odds = [], picked, confirmed } = {}) {
      protocolDesk.felt.redraw(CASES.map((id) => odds.find((item) => item.id === id) ?? null));
      const goal = picked ? caseWorld(picked, new Vector3()) : protocolDesk.group.localToWorld(new Vector3(0, 0.88, 0.42));
      const localGoal = protocolDesk.group.worldToLocal(goal.clone());
      const from = playerChip.position.clone();
      animate('chip', (progress) => {
        const ease = progress * progress * (3 - 2 * progress);
        playerChip.position.lerpVectors(from, localGoal, ease);
        playerChip.position.y += Math.sin(ease * Math.PI) * 0.3 + (confirmed && confirmed === picked ? 0 : 0);
      }, reducedMotion.matches ? 1 : 500);
    },
    board(info) {
      boardInfo = { ...info, gold };
      board.screen.redraw(boardInfo);
      draw();
    },
    tokens(count) {
      buildStack(count);
      draw();
    },
    avatar(next) {
      avatar = next;
      const position = playerChip.position.clone();
      protocolDesk.group.remove(playerChip);
      dispose(playerChip);
      playerChip = chip(avatar.color);
      playerChip.position.copy(position);
      protocolDesk.group.add(playerChip);
      buildStack(boardInfo.tokens ?? 0);
      draw();
    },
    croupier(kind) {
      croupierMood = { kind, at: performance.now() };
      wake();
    },
    burst(id, ok = true) {
      ripple(spotPoint(id, new Vector3()), ok ? '#79dfc8' : '#ff8d82');
    },
    celebrate(id) {
      const origin = new Vector3(...(ANCHORS[id] ?? ANCHORS.cards));
      origin.y -= 0.6;
      coinBurst(origin, 18, 1.6, 2000);
    },
    jackpot() {
      coinBurst(new Vector3(0, 2.2, -5), 70, 3.2, 4200);
      coinBurst(new Vector3(-2, 1.6, -3.2), 30, 2.4, 3600);
    },
    die() {
      animate('die', (progress) => {
        die.scale.setScalar(1 + Math.sin(progress * Math.PI) * 0.6);
      }, 600);
    },
    gold(on) {
      gold = Boolean(on);
      applyGold();
      board.screen.redraw({ ...boardInfo, gold });
      draw();
    },
    zeroG(on) {
      zeroG = Boolean(on);
      if (!zeroG) {
        answerCards.forEach((card) => card.group.position.copy(card.home));
        stack.position.y = 0.95;
      }
      wake();
    },
    reset() {
      night = false;
      applyNight();
      reelState = { positions: [0, 0, 0], spinning: [false, false, false] };
      wheelState = { angle: 0, ball: { mode: 'float', angle: 0 } };
      armState = { ...ARM_REST };
      applyReels();
      applyWheel();
      applyArm();
      applyCards(null);
      draw();
    },
    has3D: () => true,
  });

  // Modèles GLB : Terre, astronaute croupier, borne de la machine à sous, pince et pupitre « Casino ».
  const loader = new GLTFLoader();
  let loaded = 0;
  async function load(file) {
    const url = FILES[`../../Assets/${file}`];
    if (!url) throw new Error(`Modèle absent : ${file}`);
    const gltf = await loader.loadAsync(url).finally(() => {
      loaded += 1;
      if (!signal.aborted) onProgress?.((loaded / Object.keys(MODELS).length) * 100);
    });
    if (signal.aborted) {
      dispose(gltf.scene);
      return null;
    }
    return gltf.scene;
  }
  async function swapEarth() {
    const model = await load(MODELS.earth);
    if (!model) return;
    const sized = normalize(model, 62);
    sized.position.y = -31;
    earth.clear();
    earth.add(sized);
    draw();
  }
  async function swapCroupier() {
    const model = await load(MODELS.croupier);
    if (!model) return;
    const sized = normalize(model, 1.7);
    croupier.remove(croupierBody);
    dispose(croupierBody);
    croupier.add(sized);
    const height = new Box3().setFromObject(sized).getSize(new Vector3()).y;
    outfit.position.set(0, height * 0.68, 0.22);
    draw();
  }
  // Borne de la machine à sous : l'écran des rouleaux se pose sur l'écran incliné du modèle.
  async function swapSlot() {
    const model = await load(MODELS.slot);
    if (!model) return;
    const bounds = new Box3().setFromObject(model);
    const center = bounds.getCenter(new Vector3());
    const sized = normalize(model, 1.9);
    const k = sized.scale.x;
    // Écran du modèle : de (y 6,15 ; z 1,57) en bas à (y 8,68 ; z 0,29) en haut, 3,1 de large.
    slot.display.position.set(-center.x * k, (7.415 - bounds.min.y) * k, (0.99 - center.z) * k);
    slot.display.rotation.x = -Math.atan2(1.28, 2.53);
    slot.display.translateZ(0.03);
    slot.display.scale.set((3.0 * k) / 0.62, (2.7 * k) / 0.52, 1);
    slot.body.visible = false;
    slot.group.add(sized);
    draw();
  }
  // Tête de la pince : trois griffes rouges au bout du bras, tournées vers le bas.
  async function swapClaw() {
    const model = await load(MODELS.claw);
    if (!model) return;
    const sized = normalize(model, 0.45);
    sized.rotation.x = Math.PI;
    sized.position.y = 0.62;
    const head = new Group();
    head.add(sized);
    arm.snares.forEach((snare) => { snare.visible = false; });
    arm.wrist.add(head);
    clawHead = head;
    applyArm();
    draw();
  }
  // Petit pupitre « Casino » à l'entrée de la table du croupier.
  async function addSign() {
    const model = await load(MODELS.sign);
    if (!model) return;
    const stand = new Group();
    stand.position.set(...PLACES.sign);
    stand.rotation.y = -0.5;
    stand.add(mesh(new BoxGeometry(0.7, 0.85, 0.5), '#7b1e2b', [0, 0.425, 0]));
    stand.add(mesh(new BoxGeometry(0.8, 0.05, 0.6), GOLD, [0, 0.87, 0]));
    const sized = normalize(model, 0.8);
    sized.position.y = 0.9;
    stand.add(sized);
    scene.add(stand);
    draw();
  }
  const results = await Promise.allSettled([swapEarth(), swapCroupier(), swapSlot(), swapClaw(), addSign()]);
  if (!signal.aborted) results.filter((result) => result.status === 'rejected').forEach((result) => console.warn(result.reason));
}
