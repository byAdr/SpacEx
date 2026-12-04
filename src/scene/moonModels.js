import {
  BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, DoubleSide, Float32BufferAttribute,
  Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, TorusGeometry,
} from 'three';

// Modèles low poly générés dans le moteur : ils ne pèsent rien au téléchargement.
// Certains sont remplacés par les GLB du dossier Assets/ dès qu'ils sont chargés (voir moon.js).

const cache = new Map();
export function solid(color, extra = {}) {
  const key = `${color}|${JSON.stringify(extra)}`;
  if (!cache.has(key)) cache.set(key, new MeshLambertMaterial({ color, flatShading: true, ...extra }));
  return cache.get(key);
}
export function clearMaterials() {
  cache.forEach((material) => material.dispose());
  cache.clear();
}

function mesh(geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const node = new Mesh(geometry, typeof material === 'string' ? solid(material) : material);
  node.position.set(x, y, z);
  node.rotation.set(rx, ry, rz);
  node.castShadow = true;
  node.receiveShadow = true;
  return node;
}

const WHITE = '#eef1f6';
const HULL = '#d9dee8';
const ORANGE = '#f08a3c';
const DARK = '#2a3550';
const GOLD = '#d9a441';

// Habitat compact : un module couché, un sas sur l'avant et une balise sur le toit.
export const HABITAT_RADIUS = 1.15;
export const HABITAT_HEIGHT = 1.45;
export function habitat() {
  const group = new Group();
  const body = mesh(new CylinderGeometry(HABITAT_RADIUS, HABITAT_RADIUS, 3.4, 10), HULL, [0, HABITAT_HEIGHT, 0], [0, 0, Math.PI / 2]);
  body.name = 'hull';
  group.add(body);
  for (const x of [-1.7, 1.7]) group.add(mesh(new SphereGeometry(HABITAT_RADIUS, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), HULL, [x, HABITAT_HEIGHT, 0], [0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2]));
  for (const x of [-1.15, 1.15]) group.add(mesh(new CylinderGeometry(HABITAT_RADIUS + 0.04, HABITAT_RADIUS + 0.04, 0.16, 10), ORANGE, [x, HABITAT_HEIGHT, 0], [0, 0, Math.PI / 2]));
  group.add(mesh(new BoxGeometry(3.6, 0.34, 1.7), '#8a93a8', [0, 0.17, 0]));
  for (const x of [-1.3, 1.3]) for (const z of [-0.6, 0.6]) group.add(mesh(new CylinderGeometry(0.08, 0.12, 0.5, 6), '#6c7590', [x, 0.25, z]));
  // Hublots et sas.
  for (const x of [-0.55, 0.45]) group.add(mesh(new CylinderGeometry(0.2, 0.2, 0.08, 10), '#4a7fc4', [x, HABITAT_HEIGHT + 0.35, HABITAT_RADIUS - 0.06], [Math.PI / 2 - 0.3, 0, 0]));
  group.add(mesh(new CylinderGeometry(0.55, 0.55, 0.9, 10), HULL, [1.0, 1.0, HABITAT_RADIUS + 0.2], [Math.PI / 2, 0, 0]));
  group.add(mesh(new BoxGeometry(0.62, 0.82, 0.06), ORANGE, [1.0, 1.0, HABITAT_RADIUS + 0.67]));
  group.add(mesh(new BoxGeometry(0.16, 0.12, 0.05), DARK, [1.0, 1.15, HABITAT_RADIUS + 0.71]));
  // Balise de détresse sur le toit.
  group.add(mesh(new CylinderGeometry(0.06, 0.06, 0.5, 6), DARK, [-1.0, HABITAT_HEIGHT + HABITAT_RADIUS + 0.2, 0]));
  const beacon = mesh(new SphereGeometry(0.14, 8, 6), new MeshBasicMaterial({ color: '#7a2a2a' }), [-1.0, HABITAT_HEIGHT + HABITAT_RADIUS + 0.5, 0]);
  beacon.name = 'beacon';
  beacon.castShadow = false;
  group.add(beacon);
  return group;
}

// Six points de la coque, sur la face avant (visible depuis la caméra).
export function hullPoints() {
  const points = [];
  for (const angle of [0.95, 0.2]) {
    for (const x of [-1.25, -0.05, 1.5]) {
      points.push([x, HABITAT_HEIGHT + Math.sin(angle) * HABITAT_RADIUS, Math.cos(angle) * HABITAT_RADIUS]);
    }
  }
  return points;
}

// Astronaute en combinaison : casque à visière dorée, gants et module de commande sur la poitrine.
export function astronaut() {
  const group = new Group();
  const torso = new Group();
  torso.name = 'torso';
  torso.position.y = 1.0;
  group.add(torso);
  for (const x of [-0.14, 0.14]) {
    group.add(mesh(new BoxGeometry(0.22, 0.62, 0.26), WHITE, [x, 0.36, 0]));
    group.add(mesh(new BoxGeometry(0.26, 0.14, 0.34), '#9aa3b8', [x, 0.07, 0.04]));
  }
  torso.add(mesh(new BoxGeometry(0.6, 0.66, 0.38), WHITE, [0, 0.12, 0]));
  torso.add(mesh(new BoxGeometry(0.62, 0.7, 0.3), '#cfd5e1', [0, 0.16, -0.32]));
  const panel = mesh(new BoxGeometry(0.3, 0.18, 0.1), DARK, [0, 0.12, 0.22]);
  panel.name = 'valve';
  torso.add(panel);
  torso.add(mesh(new BoxGeometry(0.08, 0.06, 0.02), '#79dfc8', [-0.07, 0.14, 0.28]));
  torso.add(mesh(new BoxGeometry(0.06, 0.06, 0.02), '#ff8d82', [0.08, 0.14, 0.28]));
  // Drapeau de mission sur l'épaule.
  torso.add(mesh(new BoxGeometry(0.02, 0.1, 0.14), ORANGE, [-0.31, 0.32, 0]));
  for (const side of [-1, 1]) {
    const arm = new Group();
    arm.position.set(side * 0.38, 0.38, 0);
    arm.rotation.z = side * 0.18;
    arm.add(mesh(new BoxGeometry(0.18, 0.56, 0.2), WHITE, [0, -0.26, 0]));
    const glove = mesh(new SphereGeometry(0.11, 8, 6), '#c9ced8', [0, -0.58, 0]);
    glove.name = side < 0 ? 'glove-left' : 'glove-right';
    arm.add(glove);
    torso.add(arm);
  }
  const helmet = new Group();
  helmet.name = 'helmet';
  helmet.position.y = 0.68;
  helmet.add(mesh(new SphereGeometry(0.26, 12, 8), WHITE));
  helmet.add(mesh(new SphereGeometry(0.22, 12, 8, -Math.PI / 2.6, Math.PI / 1.3, Math.PI / 4, Math.PI / 2.3), solid(GOLD, { emissive: '#3a2a08' }), [0, 0, 0.07]));
  helmet.add(mesh(new TorusGeometry(0.24, 0.035, 6, 14), '#9aa3b8', [0, -0.2, 0], [Math.PI / 2, 0, 0]));
  torso.add(helmet);
  return group;
}

// Antenne parabolique : le socle reste fixe, la tête « dish » pivote.
export function antenna() {
  const group = new Group();
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    group.add(mesh(new CylinderGeometry(0.04, 0.05, 0.9, 5), '#6c7590', [Math.sin(angle) * 0.28, 0.4, Math.cos(angle) * 0.28], [Math.cos(angle) * 0.35, 0, -Math.sin(angle) * 0.35]));
  }
  // Moyeu au sommet du trépied : le mât (généré ou celui du GLB) s'y emboîte.
  group.add(mesh(new CylinderGeometry(0.16, 0.2, 0.18, 8), '#6c7590', [0, 0.82, 0]));
  const mast = mesh(new CylinderGeometry(0.07, 0.09, 1.5, 6), '#8a93a8', [0, 1.0, 0]);
  mast.name = 'mast';
  group.add(mast);
  const head = new Group();
  head.name = 'dish';
  head.position.y = 1.85;
  const tilt = new Group();
  tilt.rotation.x = 0.22;
  head.add(tilt);
  // Coupelle ouverte vers l'avant (-z).
  tilt.add(mesh(new SphereGeometry(0.8, 14, 6, 0, Math.PI * 2, 0, 0.75), solid(WHITE, { side: DoubleSide }), [0, 0, 0.42], [-Math.PI / 2, 0, 0]));
  tilt.add(mesh(new CylinderGeometry(0.02, 0.02, 0.75, 4), DARK, [0, 0, -0.15], [Math.PI / 2, 0, 0]));
  tilt.add(mesh(new SphereGeometry(0.07, 8, 6), ORANGE, [0, 0, -0.52]));
  tilt.add(mesh(new BoxGeometry(0.22, 0.22, 0.2), '#8a93a8', [0, 0, 0.5]));
  group.add(head);
  return group;
}

// Panneau solaire vertical sur mât : au pôle sud, le Soleil reste bas sur l'horizon.
export function solarPanel() {
  const group = new Group();
  group.add(mesh(new CylinderGeometry(0.3, 0.38, 0.2, 8), '#6c7590', [0, 0.1, 0]));
  group.add(mesh(new CylinderGeometry(0.06, 0.06, 1.4, 6), '#8a93a8', [0, 0.8, 0]));
  const panel = new Group();
  panel.name = 'panel';
  panel.position.y = 1.75;
  panel.add(mesh(new BoxGeometry(1.9, 1.25, 0.05), '#9aa3b8'));
  // Cellules sur la face avant seulement (vers -z) : le dos gris montre qu'il tourne le dos au Soleil.
  const cells = new MeshLambertMaterial({ color: '#2f5f9e', emissive: '#0b1a33', flatShading: true });
  cells.name = 'cells';
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 3; j += 1) panel.add(mesh(new BoxGeometry(0.42, 0.36, 0.02), cells, [-0.68 + i * 0.453, -0.4 + j * 0.4, -0.035]));
  }
  panel.add(mesh(new BoxGeometry(1.7, 0.08, 0.06), '#6c7590', [0, 0, 0.05]));
  panel.add(mesh(new BoxGeometry(0.08, 1.1, 0.06), '#6c7590', [0, 0, 0.05]));
  group.add(panel);
  return group;
}

// Module de remontée : étage de descente doré, cabine blanche et tuyère.
export function lander() {
  const group = new Group();
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    group.add(mesh(new CylinderGeometry(0.05, 0.05, 1.3, 5), '#9aa3b8', [Math.sin(angle) * 0.85, 0.55, Math.cos(angle) * 0.85], [Math.cos(angle) * 0.6, 0, -Math.sin(angle) * 0.6]));
    group.add(mesh(new CylinderGeometry(0.2, 0.22, 0.05, 8), '#9aa3b8', [Math.sin(angle) * 1.15, 0.03, Math.cos(angle) * 1.15]));
  }
  group.add(mesh(new CylinderGeometry(0.75, 0.75, 0.7, 8), GOLD, [0, 0.95, 0]));
  const ascent = new Group();
  ascent.name = 'ascent';
  ascent.position.y = 1.3;
  ascent.add(mesh(new CylinderGeometry(0.55, 0.65, 0.8, 8), WHITE, [0, 0.4, 0]));
  ascent.add(mesh(new ConeGeometry(0.55, 0.55, 8), WHITE, [0, 1.07, 0]));
  ascent.add(mesh(new CylinderGeometry(0.16, 0.16, 0.05, 8), '#4a7fc4', [0, 0.55, 0.56], [Math.PI / 2, 0, 0]));
  ascent.add(mesh(new BoxGeometry(0.06, 0.3, 0.06), ORANGE, [0.5, 0.45, 0.25]));
  const flame = new Mesh(new ConeGeometry(0.22, 0.9, 7), new MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9 }));
  flame.name = 'flame';
  flame.rotation.x = Math.PI;
  flame.position.y = -0.5;
  flame.visible = false;
  ascent.add(flame);
  group.add(ascent);
  return group;
}

// Rover lunaire : il va chercher les roches et les rapporte aux bacs. Il avance vers +x.
export function rover() {
  const group = new Group();
  // Benne arrière où il dépose la roche ramassée.
  for (const [x, z, w, d] of [[0.62, 0, 0.05, 0.8], [0.15, -0.4, 0.95, 0.05], [0.15, 0.4, 0.95, 0.05]]) group.add(mesh(new BoxGeometry(w, 0.16, d), ORANGE, [x, 0.58, z]));
  group.add(mesh(new BoxGeometry(1.5, 0.12, 0.9), '#9aa3b8', [0, 0.45, 0]));
  group.add(mesh(new BoxGeometry(0.5, 0.3, 0.5), WHITE, [-0.3, 0.65, 0]));
  group.add(mesh(new CylinderGeometry(0.02, 0.02, 0.6, 4), DARK, [0.5, 0.8, 0.3]));
  group.add(mesh(new CircleGeometry(0.2, 8), solid(WHITE, { side: DoubleSide }), [0.5, 1.1, 0.3], [0, 0.6, 0]));
  for (const x of [-0.6, 0.6]) {
    for (const z of [-0.5, 0.5]) {
      const wheel = mesh(new CylinderGeometry(0.25, 0.25, 0.16, 10), '#3a4566', [x, 0.25, z], [Math.PI / 2, 0, 0]);
      wheel.name = 'wheel';
      group.add(wheel);
    }
  }
  return group;
}

// Bac à échantillons ouvert, avec un liseré à la couleur de la roche attendue.
export function sampleBin(rim) {
  const group = new Group();
  group.add(mesh(new BoxGeometry(0.9, 0.06, 0.7), '#6c7590', [0, 0.03, 0]));
  for (const [x, z, w, d] of [[0, -0.33, 0.9, 0.05], [0, 0.33, 0.9, 0.05], [-0.43, 0, 0.05, 0.7], [0.43, 0, 0.05, 0.7]]) {
    group.add(mesh(new BoxGeometry(w, 0.36, d), '#8a93a8', [x, 0.2, z]));
  }
  for (const [x, z, w, d] of [[0, -0.35, 0.96, 0.08], [0, 0.35, 0.96, 0.08], [-0.45, 0, 0.08, 0.7], [0.45, 0, 0.08, 0.7]]) {
    group.add(mesh(new BoxGeometry(w, 0.07, d), rim, [x, 0.41, z]));
  }
  return group;
}

// Échantillon de roche : sombre (basalte) ou claire (anorthosite).
export function sampleRock(color) {
  const group = new Group();
  // Légère lueur propre : la teinte reste lisible même dans l'ombre d'un Soleil rasant.
  const rock = mesh(new DodecahedronGeometry(0.28), solid(color, { emissive: new Color(color).multiplyScalar(0.35) }), [0, 0.22, 0]);
  rock.scale.set(1.15, 0.8, 1);
  group.add(rock);
  return group;
}

// Satellite relais : petit caisson et deux ailes de panneaux.
export function relaySatellite() {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(0.6, 0.6, 0.6), new MeshBasicMaterial({ color: '#f6f4ed' })));
  for (const side of [-1, 1]) group.add(new Mesh(new BoxGeometry(1.4, 0.04, 0.5), new MeshBasicMaterial({ color: '#4a7fc4' })).translateX(side * 1.05));
  return group;
}

// Terre stylisée : océans, continents en aplats et calottes blanches, colorés par sommet.
export function earth(radius) {
  const geometry = new IcosahedronGeometry(radius, 2).toNonIndexed();
  const position = geometry.attributes.position;
  const colors = [];
  const ocean = new Color('#3f7fd9');
  const land = new Color('#6cc070');
  const sand = new Color('#e7b164');
  const ice = new Color('#f6f4ed');
  for (let i = 0; i < position.count; i += 3) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = 0; k < 3; k += 1) {
      x += position.getX(i + k) / 3;
      y += position.getY(i + k) / 3;
      z += position.getZ(i + k) / 3;
    }
    const n = Math.sin(x * 2.1 / radius * 3) + Math.cos(z * 1.7 / radius * 3 + y) + Math.sin(y * 2.9 / radius * 2);
    const polar = Math.abs(y) / radius > 0.82;
    const color = polar ? ice : n > 0.9 ? (n > 1.6 ? sand : land) : ocean;
    for (let k = 0; k < 3; k += 1) colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#1c2c4c' }));
}
