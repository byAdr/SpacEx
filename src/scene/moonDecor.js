import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DodecahedronGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PlaneGeometry, Points, PointsMaterial, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { solid } from './moonModels.js';

// Décor de la base lunaire : tout est tiré avec la graine de la partie, donc chaque partie a son paysage
// (cratères, rochers, caisses, traces de pas…) et « ?seed=1234 » rejoue exactement le même.
// Les objets du décor ne servent à aucun mini-jeu : ils évitent les zones de jeu et les axes des caméras.

// Cratères : quelques grands au loin, des petits plus près de la base.
export function craterField(random, clear) {
  const craters = [];
  const free = (x, z, radius) => clear.every(([cx, cz, room = 1.6]) => Math.hypot(x - cx, z - cz) > radius + room)
    && craters.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > (radius + r) * 0.8);
  const add = (count, near, far, small, big, shallow, deep) => {
    for (let tries = 0; craters.length < count && tries < count * 40; tries += 1) {
      const angle = random.next() * Math.PI * 2;
      const distance = near + random.next() * (far - near);
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      const radius = small + random.next() * (big - small);
      if (free(x, z, radius)) craters.push([x, z, radius, shallow + random.next() * (deep - shallow)]);
    }
  };
  add(9, 13, 32, 2.6, 5.6, 0.5, 1.3);
  add(19, 6.5, 15, 0.6, 1.6, 0.15, 0.4);
  return craters;
}

// Emplacements des rochers du décor : en couronne autour de la base, jamais sur une zone de jeu.
export function boulderSpots(random, clear, count = 60) {
  const spots = [];
  for (let tries = 0; spots.length < count && tries < count * 30; tries += 1) {
    const angle = random.next() * Math.PI * 2;
    const distance = 4 + random.next() * 28;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    // Plus loin, plus gros : les gros blocs dessinent la silhouette du paysage.
    const size = (0.35 + random.next() * 0.9) * (1 + Math.max(0, distance - 10) / 9);
    if (!clear.every(([cx, cz, room = 1.6]) => Math.hypot(x - cx, z - cz) > room + size * 0.6)) continue;
    if (spots.some((other) => Math.hypot(x - other.x, z - other.z) < (size + other.size) * 0.55)) continue;
    spots.push({ x, z, size, turn: random.next() * Math.PI * 2, tilt: (random.next() - 0.5) * 0.4, cluster: random.chance(0.35), shade: random.next() });
  }
  return spots;
}

// Horizon lunaire : pas de montagnes pointues, mais des remparts de cratères bas et arrondis,
// usés par des milliards d'années d'impacts. Deux couronnes : la plus proche cache le bord du sol.
export function horizon(random) {
  const group = new Group();
  for (const [radius, low, high, depth, color] of [[43, 0.4, 1.4, 5, '#7f899d'], [60, 1, 3.2, 8, '#8f99ad']]) {
    const steps = 160;
    // Relief doux : quelques ondulations lentes, plus de larges bosses (remparts de vieux cratères).
    const waves = Array.from({ length: 3 }, (_, k) => ({ k: 2 + k * 2 + random.int(0, 2), phase: random.next() * 6.3 }));
    const bumps = Array.from({ length: 5 }, () => ({ at: random.next() * Math.PI * 2, width: 0.15 + random.next() * 0.3, height: random.next() * (high - low) }));
    const heights = Array.from({ length: steps }, (_, i) => {
      const angle = (i / steps) * Math.PI * 2;
      let wave = waves.reduce((sum, { k, phase }) => sum + Math.sin(angle * k + phase), 0) / waves.length;
      for (const bump of bumps) {
        const gap = Math.atan2(Math.sin(angle - bump.at), Math.cos(angle - bump.at));
        wave += (bump.height / (high - low)) * Math.exp(-((gap / bump.width) ** 2)) * 2;
      }
      return low + ((wave + 1) / 2) * (high - low) * 0.7;
    });
    const positions = [];
    const p = (angle, y, r) => [Math.cos(angle) * r, y, Math.sin(angle) * r];
    for (let i = 0; i < steps; i += 1) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      const h0 = heights[i];
      const h1 = heights[(i + 1) % steps];
      // Pente intérieure douce jusqu'à la crête, puis la crête descend lentement vers l'extérieur.
      positions.push(...p(a0, -1, radius - depth), ...p(a1, -1, radius - depth), ...p(a0, h0, radius));
      positions.push(...p(a1, -1, radius - depth), ...p(a1, h1, radius), ...p(a0, h0, radius));
      positions.push(...p(a0, h0, radius), ...p(a1, h1, radius), ...p(a0, h0 * 0.7, radius + depth));
      positions.push(...p(a1, h1, radius), ...p(a1, h1 * 0.7, radius + depth), ...p(a0, h0 * 0.7, radius + depth));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const rim = new Mesh(geometry, new MeshLambertMaterial({ color, flatShading: true, side: DoubleSide }));
    rim.receiveShadow = true;
    group.add(rim);
  }
  return group;
}

// Ciel : étoiles en trois couches qui scintillent à des rythmes différents, plus la Voie lactée.
export function sky(random) {
  const group = new Group();
  const layers = [];
  const onSphere = (height) => {
    const theta = random.next() * Math.PI * 2;
    const flat = Math.sqrt(1 - height * height);
    return [Math.cos(theta) * flat * 88, height * 88, Math.sin(theta) * flat * 88];
  };
  for (const [count, size, color] of [[420, 1.4, '#f6f4ed'], [260, 2, '#cfe0ff'], [90, 2.8, '#ffe6b8']]) {
    const positions = [];
    for (let i = 0; i < count; i += 1) positions.push(...onSphere(0.03 + random.next() * 0.97));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    const material = new PointsMaterial({ color, size, sizeAttenuation: false, transparent: true });
    layers.push({ material, speed: 600 + random.next() * 900, phase: random.next() * 10 });
    group.add(new Points(geometry, material));
  }
  // Voie lactée : une bande inclinée de points pâles.
  const band = [];
  const colors = [];
  const tint = [new Color('#9fb3d9'), new Color('#d9c8f0'), new Color('#f6f4ed')];
  for (let i = 0; i < 1600; i += 1) {
    const angle = random.next() * Math.PI * 2;
    const spread = (random.next() + random.next() + random.next() - 1.5) * 0.22;
    const direction = new Vector3(Math.cos(angle), spread, Math.sin(angle)).normalize();
    direction.applyAxisAngle(new Vector3(1, 0, 0.3).normalize(), 1.05);
    if (direction.y < 0.02) continue;
    band.push(...direction.multiplyScalar(86).toArray());
    const color = random.pick(tint);
    colors.push(color.r, color.g, color.b);
  }
  const bandGeometry = new BufferGeometry();
  bandGeometry.setAttribute('position', new Float32BufferAttribute(band, 3));
  bandGeometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  group.add(new Points(bandGeometry, new PointsMaterial({ size: 1.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.55, blending: AdditiveBlending })));
  return {
    group,
    twinkle(now) {
      layers.forEach(({ material, speed, phase }) => { material.opacity = 0.65 + Math.sin(now / speed + phase) * 0.35; });
    },
  };
}

// Petit mobilier de la base, en formes low poly.
function box(w, h, d, color, [x, y, z], turn = 0) {
  const node = new Mesh(new BoxGeometry(w, h, d), solid(color));
  node.position.set(x, y, z);
  node.rotation.y = turn;
  node.castShadow = true;
  node.receiveShadow = true;
  return node;
}
function cylinder(top, bottom, height, color, [x, y, z], segments = 8) {
  const node = new Mesh(new CylinderGeometry(top, bottom, height, segments), typeof color === 'string' ? solid(color) : color);
  node.position.set(x, y, z);
  node.castShadow = true;
  node.receiveShadow = true;
  return node;
}

// Caisses de ravitaillement empilées.
export function crates(random) {
  const group = new Group();
  const count = random.int(3, 5);
  const tones = ['#c9ced9', '#f08a3c', '#8a93a8', '#d9a441'];
  for (let i = 0; i < count; i += 1) {
    const size = 0.45 + random.next() * 0.25;
    const stacked = i >= 3;
    const x = stacked ? (i - 3.5) * 0.5 : (i - 1) * 0.72;
    group.add(box(size, size * 0.8, size, random.pick(tones), [x, (stacked ? 0.6 : 0) + size * 0.4, (random.next() - 0.5) * 0.3], random.next() * 0.6));
  }
  return group;
}

// Réservoirs couchés près du module.
export function tanks() {
  const group = new Group();
  for (const z of [-0.4, 0.4]) {
    const tank = cylinder(0.32, 0.32, 1.6, '#e8ebf2', [0, 0.36, z], 10);
    tank.rotation.z = Math.PI / 2;
    group.add(tank);
    group.add(box(0.12, 0.3, 0.7, '#6c7590', [0.55, 0.15, z * 0.5]), box(0.12, 0.3, 0.7, '#6c7590', [-0.55, 0.15, z * 0.5]));
  }
  group.add(cylinder(0.04, 0.04, 0.9, '#f08a3c', [0.75, 0.45, 0], 5));
  return group;
}

// Mât d'éclairage avec un feu qui clignote.
export function lamp(color) {
  const group = new Group();
  group.add(cylinder(0.18, 0.24, 0.12, '#6c7590', [0, 0.06, 0]));
  group.add(cylinder(0.035, 0.05, 2.3, '#8a93a8', [0, 1.2, 0], 6));
  group.add(box(0.36, 0.1, 0.2, '#2a3550', [0.1, 2.32, 0]));
  const light = new Mesh(new SphereGeometry(0.08, 8, 6), new MeshBasicMaterial({ color }));
  light.position.set(0, 2.45, 0);
  light.name = 'light';
  group.add(light);
  const glow = new Mesh(new SphereGeometry(0.26, 8, 6), new MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending }));
  glow.position.copy(light.position);
  glow.name = 'glow';
  group.add(glow);
  return group;
}

// Drapeau de la mission (sans pays) : barre horizontale en haut, il n'y a pas de vent sur la Lune.
export function flag() {
  const group = new Group();
  group.add(cylinder(0.025, 0.03, 2.1, '#d9dee8', [0, 1.05, 0], 6));
  const bar = cylinder(0.015, 0.015, 1.0, '#d9dee8', [0.5, 2.02, 0], 4);
  bar.rotation.z = Math.PI / 2;
  group.add(bar);
  const cloth = new Mesh(new PlaneGeometry(1, 0.62, 4, 1), new MeshLambertMaterial({ color: '#1f6f8b', side: DoubleSide, flatShading: true }));
  cloth.position.set(0.5, 1.7, 0);
  // Petits plis figés : le tissu garde la forme du dépliage.
  const position = cloth.geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) position.setZ(i, Math.sin(position.getX(i) * 9) * 0.03);
  cloth.geometry.computeVertexNormals();
  cloth.castShadow = true;
  group.add(cloth);
  const stripe = new Mesh(new PlaneGeometry(1, 0.1), new MeshBasicMaterial({ color: '#f2c46a', side: DoubleSide }));
  stripe.position.set(0.5, 1.6, 0.035);
  group.add(stripe);
  const disc = new Mesh(new CircleGeometry(0.13, 12), new MeshBasicMaterial({ color: '#f6f4ed', side: DoubleSide }));
  disc.position.set(0.3, 1.78, 0.04);
  group.add(disc);
  return group;
}

// Station scientifique : sismomètre sous sa couverture dorée, réflecteur laser et petite antenne.
export function station() {
  const group = new Group();
  group.add(cylinder(0.3, 0.38, 0.22, '#d9a441', [0, 0.11, 0], 10));
  const reflector = box(0.7, 0.06, 0.5, '#2a3550', [0.85, 0.35, 0.1]);
  reflector.rotation.x = -0.5;
  group.add(reflector, box(0.08, 0.32, 0.08, '#8a93a8', [0.85, 0.16, 0.1]));
  for (let i = 0; i < 6; i += 1) group.add(box(0.1, 0.01, 0.1, '#7fa8d9', [0.65 + (i % 3) * 0.18, 0.39 - Math.floor(i / 3) * 0.08, 0.02 + Math.floor(i / 3) * 0.14]));
  group.add(cylinder(0.015, 0.015, 0.9, '#8a93a8', [-0.45, 0.45, -0.2], 4));
  const light = new Mesh(new SphereGeometry(0.05, 6, 4), new MeshBasicMaterial({ color: '#79dfc8' }));
  light.position.set(-0.45, 0.93, -0.2);
  light.name = 'light';
  group.add(light);
  return group;
}

// Serre gonflable : dôme translucide, plantes et lampes de culture violettes qui pulsent doucement.
export function greenhouse() {
  const group = new Group();
  group.add(cylinder(1.25, 1.3, 0.22, '#8a93a8', [0, 0.11, 0], 12));
  // Plantes : un seul matériau, qui jaunit et des plants qui s'affaissent quand la pression baisse.
  const leaves = new MeshLambertMaterial({ color: '#6cc870', flatShading: true });
  leaves.name = 'plants';
  const plants = new Group();
  plants.name = 'plants';
  plants.position.y = 0.22;
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const radius = i === 6 ? 0 : 0.6;
    const plant = new Mesh(new ConeGeometry(0.16, 0.45, 5), leaves);
    plant.position.set(Math.cos(angle) * radius, 0.23, Math.sin(angle) * radius);
    plants.add(plant);
  }
  group.add(plants);
  const grow = new Mesh(new BoxGeometry(1.4, 0.05, 0.12), new MeshBasicMaterial({ color: '#d68cff' }));
  grow.position.y = 0.95;
  grow.name = 'grow';
  group.add(grow);
  const dome = new Mesh(
    new SphereGeometry(1.2, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshLambertMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.32, depthWrite: false, flatShading: true }),
  );
  dome.position.y = 0.2;
  dome.renderOrder = 2;
  group.add(dome);
  return group;
}

// Cinq points du dôme de la serre, sur la face avant (vers +z, côté caméra) : [position, normale].
export function domePoints() {
  return [[-50, 28], [-18, 55], [8, 24], [32, 50], [58, 26]].map(([azimuth, elevation]) => {
    const a = (azimuth * Math.PI) / 180;
    const e = (elevation * Math.PI) / 180;
    const normal = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    return [normal.clone().multiplyScalar(1.2).add(new Vector3(0, 0.2, 0)), normal];
  });
}

// Rangée de petits panneaux solaires de secours, tournés vers le Soleil.
export function panelRow() {
  const group = new Group();
  for (let i = 0; i < 3; i += 1) {
    group.add(cylinder(0.04, 0.04, 0.6, '#8a93a8', [i * 1.1, 0.3, 0], 5));
    const panel = box(0.95, 0.04, 0.65, '#2f5f9e', [i * 1.1, 0.62, 0]);
    panel.rotation.x = -0.7;
    group.add(panel);
  }
  return group;
}

// Câble électrique posé au sol entre deux points.
export function cable(from, to, groundHeight, color = '#3a4566') {
  const points = [];
  for (let i = 0; i <= 8; i += 1) {
    const t = i / 8;
    const x = from[0] + (to[0] - from[0]) * t + Math.sin(t * Math.PI * 2) * 0.25;
    const z = from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI) * 0.4;
    points.push(new Vector3(x, groundHeight(x, z) + 0.04, z));
  }
  const node = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), 32, 0.035, 4), solid(color));
  node.receiveShadow = true;
  return node;
}

// Traces de pas : paires d'empreintes sombres le long d'un chemin légèrement sinueux.
export function footprints(paths, groundHeight, random) {
  const marks = [];
  for (const path of paths) {
    for (let leg = 0; leg < path.length - 1; leg += 1) {
      const [ax, az] = path[leg];
      const [bx, bz] = path[leg + 1];
      const length = Math.hypot(bx - ax, bz - az);
      const steps = Math.floor(length / 0.35);
      const angle = Math.atan2(bz - az, bx - ax);
      const wobble = random.next() * 10;
      for (let i = 0; i < steps; i += 1) {
        const t = i / steps;
        const side = i % 2 ? 0.11 : -0.11;
        const x = ax + (bx - ax) * t - Math.sin(angle) * side + Math.sin(t * 6 + wobble) * 0.12;
        const z = az + (bz - az) * t + Math.cos(angle) * side;
        marks.push([x, z, angle]);
      }
    }
  }
  const prints = new InstancedMesh(new CircleGeometry(0.075, 6), new MeshBasicMaterial({ color: '#5d667b', transparent: true, opacity: 0.75, depthWrite: false }), marks.length);
  const dummy = new Object3D();
  marks.forEach(([x, z, angle], index) => {
    dummy.position.set(x, groundHeight(x, z) + 0.025, z);
    dummy.rotation.set(-Math.PI / 2, 0, -angle);
    dummy.scale.set(1.6, 1, 1);
    dummy.updateMatrix();
    prints.setMatrixAt(index, dummy.matrix);
  });
  prints.renderOrder = 1;
  return prints;
}

// Cailloux : un seul appel de dessin pour une centaine de petites pierres.
export function pebbles(random, groundHeight, clear) {
  const count = 140;
  const mesh = new InstancedMesh(new DodecahedronGeometry(0.16), solid('#7c869b'), count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new Object3D();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 10; tries += 1) {
    const angle = random.next() * Math.PI * 2;
    const distance = 3 + random.next() * 24;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    if (!clear.every(([cx, cz, room = 1.6]) => Math.hypot(x - cx, z - cz) > room * 0.7)) continue;
    dummy.position.set(x, groundHeight(x, z) + 0.04, z);
    dummy.rotation.set(random.next() * 6, random.next() * 6, random.next() * 6);
    const size = 0.4 + random.next() * 1.6;
    dummy.scale.set(size, size * (0.5 + random.next() * 0.4), size * (0.7 + random.next() * 0.5));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  mesh.count = placed;
  return mesh;
}

// Satellite lointain qui traverse le ciel (la Lune n'a pas d'atmosphère : pas d'étoiles filantes).
export function orbiter() {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(0.5, 0.35, 0.35), new MeshBasicMaterial({ color: '#d9dee8' })));
  for (const side of [-1, 1]) {
    const wing = new Mesh(new BoxGeometry(1.1, 0.03, 0.4), new MeshBasicMaterial({ color: '#4a7fc4' }));
    wing.position.x = side * 0.8;
    group.add(wing);
  }
  const light = new Mesh(new ConeGeometry(0.08, 0.2, 5), new MeshBasicMaterial({ color: '#ff5d52' }));
  light.position.y = 0.3;
  light.name = 'light';
  group.add(light);
  return group;
}

// Teintes des rochers du décor : du gris bleuté sombre au clair, matériaux partagés.
const BOULDER_TONES = ['#6f788c', '#7d879b', '#8d97ab', '#9aa3b8'];
export const boulderMaterial = (shade) => solid(BOULDER_TONES[Math.min(BOULDER_TONES.length - 1, Math.floor(shade * BOULDER_TONES.length))]);
