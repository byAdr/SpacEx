import {
  BoxGeometry, CanvasTexture, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';

// Modèles low poly du casino orbital, générés dans le moteur : ils ne pèsent rien au téléchargement.
// Couleurs de l'ISS : modules clairs, panneaux solaires bleus, repères orange.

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

export function mesh(geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const node = new Mesh(geometry, typeof material === 'string' ? solid(material) : material);
  node.position.set(x, y, z);
  node.rotation.set(rx, ry, rz);
  return node;
}

export const WHITE = '#eef1f6';
export const PANEL = '#d9dee8';
export const BEIGE = '#d8cfb8';
export const ORANGE = '#f08a3c';
export const BLUE = '#2f5f9e';
export const DARK = '#2a3550';
export const FELT = '#1f6b4a';
export const WOOD = '#8a5a2b';
export const GOLD = '#d9a441';

// Texture dessinée sur un canvas (cartes, rouleaux, cadran, tableau). redraw() la met à jour.
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const redraw = (...args) => {
    context.clearRect(0, 0, width, height);
    draw(context, width, height, ...args);
    texture.needsUpdate = true;
  };
  redraw();
  return { texture, canvas, context, redraw };
}

export function wrapText(context, text, x, y, maxWidth, lineHeight, maxLines = 6) {
  const words = String(text).split(/\s+/);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (context.measureText(test).width > maxWidth && line) {
      if (lines === maxLines - 1) {
        context.fillText(`${line}…`, x, y + lines * lineHeight);
        return;
      }
      context.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) context.fillText(line, x, y + lines * lineHeight);
}

const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const SANS = 'system-ui, "Segoe UI", sans-serif';

// Module de la station vu de l'intérieur : quatre parois de baies, rampes orange, rangements bleus,
// éclairage au plafond et un grand hublot au fond, ouvert sur la Terre.
export const ROOM = { width: 5.2, height: 4.2, near: 7, far: -13, window: { x: 0, y: 2.1, radius: 1.55 } };
export function moduleInterior(random) {
  const group = new Group();
  const { width, height, near, far } = ROOM;
  const length = near - far;
  const midZ = (near + far) / 2;
  const half = width / 2;
  // Parois : sol, plafond et murs latéraux faits de baies (racks) de teintes proches.
  const rackDepth = 1.0;
  const racks = Math.round(length / rackDepth);
  const tones = [PANEL, '#e3e6ee', '#cfd5e1', BEIGE];
  for (let i = 0; i < racks; i += 1) {
    const z = near - rackDepth * (i + 0.5);
    const tone = () => tones[Math.floor(random.next() * tones.length)];
    group.add(mesh(new BoxGeometry(width, 0.12, rackDepth - 0.04), tone(), [0, -0.06, z]));
    group.add(mesh(new BoxGeometry(width, 0.12, rackDepth - 0.04), tone(), [0, height + 0.06, z]));
    group.add(mesh(new BoxGeometry(0.12, height, rackDepth - 0.04), tone(), [-half - 0.06, height / 2, z]));
    group.add(mesh(new BoxGeometry(0.12, height, rackDepth - 0.04), tone(), [half + 0.06, height / 2, z]));
    // Petits détails de rack : poignées, sacs bleus, écrans.
    for (const side of [-1, 1]) {
      if (random.chance(0.45)) group.add(mesh(new BoxGeometry(0.18, 0.5 + random.next() * 0.4, 0.5), random.chance(0.5) ? BLUE : '#5b7fb5', [side * (half - 0.08), 0.6 + random.next() * 2.4, z]));
      if (random.chance(0.3)) group.add(mesh(new BoxGeometry(0.05, 0.36, 0.5), '#1a2238', [side * (half - 0.03), 2.6 + random.next() * 0.6, z]));
    }
  }
  // Joints entre les baies : bandes grises.
  for (let i = 0; i <= racks; i += 1) {
    const z = near - rackDepth * i;
    group.add(mesh(new BoxGeometry(width + 0.2, 0.05, 0.05), '#9aa3b8', [0, 0.02, z]));
    group.add(mesh(new BoxGeometry(width + 0.2, 0.05, 0.05), '#9aa3b8', [0, height - 0.02, z]));
  }
  // Rampes orange le long des murs (les astronautes s'y tiennent).
  for (const side of [-1, 1]) {
    for (const y of [0.9, 3.2]) {
      group.add(mesh(new CylinderGeometry(0.035, 0.035, length - 1, 6), ORANGE, [side * (half - 0.18), y, midZ], [Math.PI / 2, 0, 0]));
    }
  }
  // Éclairage : bandeaux lumineux au plafond.
  const glow = new MeshBasicMaterial({ color: '#fffbea' });
  for (let z = near - 1.5; z > far + 1; z -= 3) group.add(mesh(new BoxGeometry(0.9, 0.04, 1.4), glow, [0, height - 0.02, z]));
  // Câbles qui pendent en arcs (rien ne tombe, mais ils ondulent).
  for (let i = 0; i < 5; i += 1) {
    const cable = mesh(new TorusGeometry(0.4 + random.next() * 0.3, 0.015, 4, 16, Math.PI), random.pick(['#c0392b', '#2f5f9e', '#f2c46a', '#1a1a1a']), [(-half + 0.3) * (random.chance(0.5) ? 1 : -1), height - 0.1, near - 2 - random.next() * (length - 5)], [0, Math.PI / 2, Math.PI]);
    group.add(cable);
  }
  // Mur du fond : cadre octogonal autour du hublot.
  const { x: wx, y: wy, radius } = ROOM.window;
  const frame = new Group();
  const wall = PANEL;
  frame.add(mesh(new BoxGeometry(width, wy - radius, 0.2), wall, [0, (wy - radius) / 2, far]));
  frame.add(mesh(new BoxGeometry(width, height - wy - radius, 0.2), wall, [0, (height + wy + radius) / 2, far]));
  frame.add(mesh(new BoxGeometry(half - radius, radius * 2, 0.2), wall, [-(half + radius) / 2, wy, far]));
  frame.add(mesh(new BoxGeometry(half - radius, radius * 2, 0.2), wall, [(half + radius) / 2, wy, far]));
  // Coins du carré bouchés en octogone.
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const corner = mesh(new BoxGeometry(radius * 0.62, radius * 0.62, 0.2), wall, [wx + sx * radius, wy + sy * radius, far], [0, 0, Math.PI / 4]);
    frame.add(corner);
  }
  const ring = mesh(new TorusGeometry(radius, 0.08, 6, 8), '#9aa3b8', [wx, wy, far + 0.08], [0, 0, Math.PI / 8]);
  frame.add(ring);
  const glass = mesh(new CircleGeometry(radius, 8), new MeshBasicMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.06, depthWrite: false }), [wx, wy, far - 0.02], [0, 0, Math.PI / 8]);
  glass.name = 'glass';
  frame.add(glass);
  group.add(frame);
  // Écoutille ronde derrière la caméra, dans le mur d'entrée.
  group.add(mesh(new BoxGeometry(width, height, 0.2), wall, [0, height / 2, near]));
  return group;
}

// Machine à sous solaire : un écran à trois rouleaux, un levier, une enseigne et des ampoules.
export function slotMachine(symbols) {
  const group = new Group();
  // Meuble généré : caché quand le modèle GLB de la borne est chargé.
  const body = new Group();
  body.add(mesh(new BoxGeometry(1.0, 1.9, 0.75), '#7b1e2b', [0, 0.95, 0]));
  body.add(mesh(new BoxGeometry(1.05, 0.12, 0.8), GOLD, [0, 1.92, 0]));
  body.add(mesh(new BoxGeometry(0.75, 0.6, 0.06), '#140b1e', [0, 1.35, 0.38]));
  body.add(mesh(new BoxGeometry(0.75, 0.1, 0.25), GOLD, [0, 0.75, 0.45]));
  const bulbs = [];
  for (let i = 0; i < 7; i += 1) {
    const bulb = mesh(new SphereGeometry(0.04, 6, 4), new MeshBasicMaterial({ color: '#ffd08b' }), [-0.39 + i * 0.13, 1.78, 0.39]);
    bulbs.push(bulb);
    body.add(bulb);
  }
  group.add(body);
  // Écran des trois rouleaux : chaque colonne fait défiler les symboles, la ligne rouge au milieu.
  // positions[i] = symbole sous la ligne (la partie décimale fait défiler la colonne).
  const screen = canvasTexture(384, 320, (context, width, height, positions = [0, 0, 0]) => {
    context.fillStyle = '#140b1e';
    context.fillRect(0, 0, width, height);
    const column = width / 3;
    const row = height / 3;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${Math.round(row * 0.7)}px ${EMOJI}`;
    positions.forEach((position, index) => {
      const x = column * index;
      context.fillStyle = index % 2 ? '#f1e7cf' : '#fbf6e9';
      context.fillRect(x + 6, 6, column - 12, height - 12);
      context.save();
      context.beginPath();
      context.rect(x + 6, 6, column - 12, height - 12);
      context.clip();
      const base = Math.floor(position);
      const shift = (position - base) * row;
      for (let k = -2; k <= 2; k += 1) {
        const symbol = symbols[(((base + k) % symbols.length) + symbols.length) % symbols.length];
        context.fillStyle = '#10182a';
        context.fillText(symbol, x + column / 2, height / 2 + (k * row) - shift + 4);
      }
      context.restore();
    });
    context.fillStyle = '#ff5d52';
    context.fillRect(0, height / 2 - 3, width, 6);
  });
  const display = new Mesh(new PlaneGeometry(0.62, 0.52), new MeshBasicMaterial({ map: screen.texture }));
  display.position.set(0, 1.35, 0.415);
  group.add(display);
  // Levier sur le côté droit.
  const lever = new Group();
  lever.name = 'lever';
  lever.position.set(0.56, 1.05, 0.1);
  lever.add(mesh(new CylinderGeometry(0.04, 0.04, 0.7, 6), '#c9ced8', [0, 0.35, 0]));
  lever.add(mesh(new SphereGeometry(0.1, 10, 8), '#ff5d52', [0, 0.72, 0]));
  lever.add(mesh(new CylinderGeometry(0.09, 0.09, 0.12, 8), GOLD, [-0.04, 0, 0], [0, 0, Math.PI / 2]));
  group.add(lever);
  // Enseigne « SOLAIRE ».
  const sign = canvasTexture(256, 64, (context, width, height) => {
    context.fillStyle = '#140b1e';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#ffd08b';
    context.font = `bold 40px ${SANS}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('☀ SOLAIRE ☀', width / 2, height / 2 + 2);
  });
  const board = new Group();
  board.position.set(0, 2.15, 0.1);
  board.add(mesh(new PlaneGeometry(1.0, 0.25), new MeshBasicMaterial({ map: sign.texture }), [0, 0, 0.04]));
  board.add(mesh(new BoxGeometry(1.05, 0.3, 0.06), '#140b1e'));
  group.add(board);
  return { group, body, display, screen, lever, bulbs, sign: board, textures: [screen.texture, sign.texture] };
}

// Roulette murale : en apesanteur, on peut la fixer au mur. Cadran à 12 cases (dont 2 vertes).
export function rouletteWheel(sectors, greens) {
  const group = new Group();
  const face = canvasTexture(512, 512, (context, width) => {
    const center = width / 2;
    const step = (Math.PI * 2) / sectors;
    context.fillStyle = '#5c3a1a';
    context.beginPath();
    context.arc(center, center, center, 0, Math.PI * 2);
    context.fill();
    for (let i = 0; i < sectors; i += 1) {
      context.beginPath();
      context.moveTo(center, center);
      context.arc(center, center, center * 0.92, i * step - step / 2 - Math.PI / 2, (i + 1) * step - step / 2 - Math.PI / 2);
      context.closePath();
      context.fillStyle = greens.includes(i) ? '#1f8a4c' : i % 2 === 0 ? '#c0392b' : '#1a1a22';
      context.fill();
      context.strokeStyle = '#d9a441';
      context.lineWidth = 4;
      context.stroke();
      context.save();
      context.translate(center, center);
      context.rotate(i * step);
      context.fillStyle = '#fff';
      context.font = `bold 40px ${SANS}`;
      context.textAlign = 'center';
      context.fillText(String(i), 0, -center * 0.72);
      context.restore();
    }
    context.beginPath();
    context.arc(center, center, center * 0.36, 0, Math.PI * 2);
    context.fillStyle = '#8a5a2b';
    context.fill();
    context.fillStyle = '#d9a441';
    context.font = `bold 52px ${SANS}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('ISS', center, center);
  });
  const faceMaterial = new MeshLambertMaterial({ map: face.texture });
  const wheel = new Mesh(new CylinderGeometry(0.78, 0.82, 0.14, 36), [solid('#5c3a1a'), faceMaterial, solid('#3b2410')]);
  wheel.rotation.z = Math.PI / 2;
  const spinner = new Group();
  spinner.name = 'spinner';
  spinner.add(wheel);
  group.add(spinner);
  // Rebord doré fixe et pointeur.
  group.add(mesh(new TorusGeometry(0.86, 0.06, 6, 36), GOLD, [0, 0, 0], [0, Math.PI / 2, 0]));
  group.add(mesh(new ConeGeometry(0.06, 0.16, 4), '#ffd08b', [-0.12, 0.98, 0], [Math.PI, 0, 0]));
  group.add(mesh(new BoxGeometry(0.1, 2.0, 2.0), '#3b2410', [0.12, 0, 0]));
  const ball = mesh(new SphereGeometry(0.06, 12, 8), '#f6f4ed');
  ball.name = 'ball';
  group.add(ball);
  return { group, spinner, ball, textures: [face.texture] };
}

// Cartes à jouer : recto dessiné à la demande, verso aux couleurs de la mission.
const CARD = { width: 0.42, height: 0.6 };
export function cardBack() {
  return canvasTexture(256, 360, (context, width, height) => {
    context.fillStyle = '#18243c';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#d9a441';
    context.lineWidth = 10;
    context.strokeRect(14, 14, width - 28, height - 28);
    context.fillStyle = '#f08a3c';
    context.beginPath();
    context.arc(width / 2, height / 2, 62, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.font = `bold 46px ${SANS}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('ISS', width / 2, height / 2 + 2);
    context.font = `28px ${EMOJI}`;
    context.fillText('★', width / 2, 70);
    context.fillText('★', width / 2, height - 70);
  });
}
export function cardFace() {
  return canvasTexture(256, 360, (context, width, height, card = {}) => {
    context.fillStyle = card.state === 'good' ? '#d9fbe9' : card.state === 'bad' ? '#ffe0dc' : '#fbf6e9';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = card.state === 'good' ? '#2e9e5b' : card.state === 'bad' ? '#c0392b' : '#d9a441';
    context.lineWidth = 8;
    context.strokeRect(8, 8, width - 16, height - 16);
    context.fillStyle = '#10182a';
    context.font = `bold 64px ${SANS}`;
    context.textAlign = 'left';
    context.textBaseline = 'top';
    context.fillText(card.letter ?? '', 22, 18);
    context.font = `600 24px ${SANS}`;
    wrapText(context, card.text ?? '', 22, 100, width - 44, 30, 8);
    if (card.state) {
      context.font = `60px ${EMOJI}`;
      context.textAlign = 'right';
      context.fillText(card.state === 'good' ? '✔' : '✘', width - 20, 20);
    }
  });
}
export function playingCard(back) {
  const group = new Group();
  const face = cardFace();
  const front = new Mesh(new PlaneGeometry(CARD.width, CARD.height), new MeshLambertMaterial({ map: face.texture }));
  front.rotation.x = -Math.PI / 2;
  front.position.y = 0.006;
  const rear = new Mesh(new PlaneGeometry(CARD.width, CARD.height), new MeshLambertMaterial({ map: back }));
  rear.rotation.x = Math.PI / 2;
  rear.position.y = -0.006;
  const flip = new Group();
  flip.add(front, rear);
  group.add(flip);
  return { group, flip, face, front, rear };
}

// Grande carte de situation, posée debout face au joueur.
export function situationCard() {
  const face = canvasTexture(512, 300, (context, width, height, card = {}) => {
    context.fillStyle = '#fbf6e9';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#d9a441';
    context.lineWidth = 10;
    context.strokeRect(6, 6, width - 12, height - 12);
    context.fillStyle = '#7b1e2b';
    context.font = `bold 30px ${SANS}`;
    context.textAlign = 'left';
    context.textBaseline = 'top';
    wrapText(context, card.title ?? 'Faites vos jeux', 24, 22, width - 48, 34, 1);
    context.fillStyle = '#10182a';
    context.font = `500 24px ${SANS}`;
    wrapText(context, card.situation ?? 'Le croupier mélange les cartes…', 24, 70, width - 48, 30, 7);
  });
  const node = new Mesh(new PlaneGeometry(0.95, 0.56), new MeshLambertMaterial({ map: face.texture, side: DoubleSide }));
  return { node, face };
}

// Table de jeu ronde à tapis vert, fixée au plancher par un pied.
export function cardTable() {
  const group = new Group();
  group.add(mesh(new CylinderGeometry(1.25, 1.25, 0.1, 24), WOOD, [0, 0.86, 0]));
  group.add(mesh(new CylinderGeometry(1.12, 1.12, 0.03, 24), FELT, [0, 0.92, 0]));
  group.add(mesh(new CylinderGeometry(0.12, 0.2, 0.86, 8), '#3b2410', [0, 0.43, 0]));
  group.add(mesh(new CylinderGeometry(0.5, 0.55, 0.06, 12), '#3b2410', [0, 0.03, 0]));
  // Sangles : en apesanteur, les cartes sont tenues par des bandes velcro.
  group.add(mesh(new BoxGeometry(2.2, 0.012, 0.06), '#2a3550', [0, 0.94, 0.55]));
  return group;
}

// Jeton de casino : un cylindre bordé de blanc.
export function chip(color) {
  const group = new Group();
  group.add(mesh(new CylinderGeometry(0.09, 0.09, 0.03, 14), color));
  group.add(mesh(new TorusGeometry(0.075, 0.012, 4, 14), WHITE, [0, 0, 0], [Math.PI / 2, 0, 0]));
  return group;
}

// Table du protocole : tapis rectangulaire à trois cases.
export function protocolTable(labels) {
  const group = new Group();
  const felt = canvasTexture(512, 256, (context, width, height, odds = []) => {
    context.fillStyle = '#1f6b4a';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#f6f4ed';
    context.lineWidth = 4;
    labels.forEach((label, index) => {
      const x = 16 + index * ((width - 32) / 3);
      context.setLineDash([12, 8]);
      context.strokeRect(x + 6, 20, (width - 32) / 3 - 12, height - 40);
      context.setLineDash([]);
      context.fillStyle = '#f6f4ed';
      context.font = `bold 26px ${SANS}`;
      context.textAlign = 'center';
      context.textBaseline = 'top';
      wrapText(context, label, x + (width - 32) / 6, 40, (width - 32) / 3 - 30, 30, 2);
      const entry = odds[index];
      if (entry) {
        context.fillStyle = '#ffd08b';
        context.font = `bold 34px ${SANS}`;
        context.fillText(`${Math.round(entry.p * 100)} %`, x + (width - 32) / 6, 150);
      }
    });
  });
  group.add(mesh(new BoxGeometry(1.9, 0.1, 1.0), WOOD, [0, 0.8, 0]));
  group.add(mesh(new PlaneGeometry(1.76, 0.88), new MeshLambertMaterial({ map: felt.texture }), [0, 0.851, 0], [-Math.PI / 2, 0, 0]));
  group.add(mesh(new BoxGeometry(0.12, 0.8, 0.12), '#3b2410', [-0.8, 0.4, -0.35]));
  group.add(mesh(new BoxGeometry(0.12, 0.8, 0.12), '#3b2410', [0.8, 0.4, -0.35]));
  group.add(mesh(new BoxGeometry(0.12, 0.8, 0.12), '#3b2410', [-0.8, 0.4, 0.35]));
  group.add(mesh(new BoxGeometry(0.12, 0.8, 0.12), '#3b2410', [0.8, 0.4, 0.35]));
  return { group, felt, cases: [-0.59, 0, 0.59] };
}

// Tableau lumineux du casino.
export function scoreboard() {
  const screen = canvasTexture(512, 288, (context, width, height, info = {}) => {
    context.fillStyle = '#0b0718';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = info.gold ? '#ffd08b' : '#f08a3c';
    context.lineWidth = 8;
    context.strokeRect(6, 6, width - 12, height - 12);
    context.fillStyle = '#ffd08b';
    context.font = `bold 34px ${SANS}`;
    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.fillText('CASINO ORBITAL', width / 2, 20);
    context.textAlign = 'left';
    context.font = `600 26px ${SANS}`;
    const rows = [
      ['NAMIB', info.namib === 'received' ? 'SIGNAL REÇU' : info.namib === 'pending' ? 'EN ATTENTE' : 'NON JOUÉ', info.namib === 'received' ? '#79dfc8' : '#ff8d82'],
      ['PROTOCOLE', info.protocol ?? '— misez —', info.protocol ? '#79dfc8' : '#b7c7e9'],
      ['MACHINES', `${info.done ?? 0} / ${info.total ?? 5}`, '#f6f4ed'],
      ['JETONS', String(info.tokens ?? 0), '#ffd08b'],
    ];
    rows.forEach(([label, value, color], index) => {
      context.fillStyle = '#b7c7e9';
      context.fillText(label, 30, 84 + index * 48);
      context.fillStyle = color;
      context.textAlign = 'right';
      context.fillText(value, width - 30, 84 + index * 48);
      context.textAlign = 'left';
    });
  });
  const group = new Group();
  group.add(mesh(new BoxGeometry(0.08, 1.0, 1.72), DARK));
  const panel = mesh(new PlaneGeometry(1.6, 0.9), new MeshBasicMaterial({ map: screen.texture }), [-0.05, 0, 0], [0, -Math.PI / 2, 0]);
  group.add(panel);
  return { group, screen };
}

// Bras robotique (Canadarm) : deux segments blancs, coudes orange, effecteur à collets.
export function roboticArm() {
  const group = new Group();
  group.add(mesh(new CylinderGeometry(0.22, 0.28, 0.3, 10), PANEL));
  const shoulder = new Group();
  shoulder.name = 'shoulder';
  shoulder.add(mesh(new SphereGeometry(0.2, 10, 8), ORANGE));
  const upper = mesh(new CylinderGeometry(0.11, 0.11, 1.9, 10), WHITE, [0, 0.95, 0]);
  shoulder.add(upper);
  const elbow = new Group();
  elbow.name = 'elbow';
  elbow.position.y = 1.9;
  elbow.add(mesh(new SphereGeometry(0.17, 10, 8), ORANGE));
  elbow.add(mesh(new CylinderGeometry(0.1, 0.1, 1.9, 10), WHITE, [0, 0.95, 0]));
  const wrist = new Group();
  wrist.name = 'wrist';
  wrist.position.y = 1.9;
  wrist.add(mesh(new SphereGeometry(0.13, 8, 6), ORANGE));
  wrist.add(mesh(new CylinderGeometry(0.16, 0.16, 0.34, 10), '#c9ced8', [0, 0.2, 0]));
  const snares = [];
  for (let i = 0; i < 3; i += 1) {
    const snare = mesh(new BoxGeometry(0.04, 0.14, 0.04), DARK, [Math.cos((i * Math.PI * 2) / 3) * 0.12, 0.42, Math.sin((i * Math.PI * 2) / 3) * 0.12]);
    snares.push(snare);
    wrist.add(snare);
  }
  elbow.add(wrist);
  shoulder.add(elbow);
  group.add(shoulder);
  return { group, shoulder, elbow, wrist, snares };
}

// Cargo de ravitaillement (type Cygnus) : corps cylindrique, deux panneaux ronds, cible de capture.
export function cargoShip() {
  const group = new Group();
  const body = new Group();
  body.name = 'body';
  body.add(mesh(new CylinderGeometry(0.42, 0.42, 1.1, 12), '#e7e1d0', [0, 0, 0], [0, 0, Math.PI / 2]));
  body.add(mesh(new CylinderGeometry(0.44, 0.44, 0.3, 12), '#b9bfcc', [-0.62, 0, 0], [0, 0, Math.PI / 2]));
  body.add(mesh(new ConeGeometry(0.42, 0.3, 12), '#c9ced8', [0.7, 0, 0], [0, 0, -Math.PI / 2]));
  for (const side of [-1, 1]) {
    // Panneaux ronds à plat sur les côtés : le dessus reste libre pour la pince.
    body.add(mesh(new BoxGeometry(0.08, 0.08, 0.5), '#9aa3b8', [-0.62, 0, side * 0.6]));
    body.add(mesh(new CircleGeometry(0.42, 10), new MeshLambertMaterial({ color: BLUE, side: DoubleSide, flatShading: true }), [-0.62, 0, side * 1.0], [-Math.PI / 2, 0, 0]));
    body.add(mesh(new TorusGeometry(0.42, 0.03, 4, 10), GOLD, [-0.62, 0, side * 1.0], [-Math.PI / 2, 0, 0]));
  }
  // Point de capture : la cible que la pince doit saisir.
  const fixture = new Group();
  fixture.name = 'fixture';
  // Sur le dessus du cargo : la pince le saisit par en haut.
  fixture.position.set(0, 0.42, 0);
  fixture.add(mesh(new CylinderGeometry(0.1, 0.1, 0.04, 10), '#1a1a1a'));
  fixture.add(mesh(new CylinderGeometry(0.025, 0.025, 0.22, 6), '#f6f4ed', [0, 0.11, 0]));
  const light = mesh(new SphereGeometry(0.04, 6, 4), new MeshBasicMaterial({ color: '#79dfc8' }), [0.16, 0.02, 0.16]);
  light.name = 'light';
  fixture.add(light);
  body.add(fixture);
  group.add(body);
  return { group, body, fixture };
}

// Croupier de secours (si le modèle d'astronaute ne charge pas) : astronaute en primitives.
export function croupierFallback() {
  const group = new Group();
  group.add(mesh(new CylinderGeometry(0.3, 0.34, 0.7, 10), WHITE, [0, 0.9, 0]));
  group.add(mesh(new SphereGeometry(0.27, 12, 10), WHITE, [0, 1.45, 0]));
  group.add(mesh(new SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#d9a441', [0, 1.46, 0.12], [Math.PI / 2, 0, 0]));
  for (const side of [-1, 1]) {
    group.add(mesh(new CylinderGeometry(0.09, 0.09, 0.6, 8), WHITE, [side * 0.42, 0.95, 0.1], [0.6, 0, side * 0.4]));
    group.add(mesh(new CylinderGeometry(0.11, 0.11, 0.6, 8), WHITE, [side * 0.15, 0.3, 0]));
  }
  group.add(mesh(new BoxGeometry(0.5, 0.5, 0.2), '#c9ced8', [0, 0.95, -0.28]));
  return group;
}

// Nœud papillon et visière verte du croupier, posés sur n'importe quel astronaute.
export function croupierOutfit() {
  const group = new Group();
  for (const side of [-1, 1]) group.add(mesh(new ConeGeometry(0.07, 0.12, 4), '#1a1a22', [side * 0.06, 0, 0], [0, 0, side * Math.PI / 2]));
  group.add(mesh(new SphereGeometry(0.03, 6, 4), '#c0392b'));
  return group;
}

// Dé flottant (easter egg) et petits objets qui dérivent dans le module.
export function floatingDie() {
  const group = new Group();
  group.add(mesh(new BoxGeometry(0.28, 0.28, 0.28), '#f6f4ed'));
  const dot = new SphereGeometry(0.025, 6, 4);
  const faces = [[0, 0, 0.141], [0, 0, -0.141], [0.141, 0, 0], [-0.141, 0, 0], [0, 0.141, 0], [0, -0.141, 0]];
  faces.forEach((position) => group.add(mesh(dot, '#c0392b', position)));
  return group;
}
export function wrench() {
  const group = new Group();
  group.add(mesh(new BoxGeometry(0.05, 0.4, 0.02), '#9aa3b8'));
  group.add(mesh(new TorusGeometry(0.05, 0.02, 4, 8, Math.PI * 1.5), '#9aa3b8', [0, 0.22, 0]));
  return group;
}
export function foodPack(color) {
  return mesh(new BoxGeometry(0.22, 0.3, 0.05), color);
}

// Terre de secours et étoiles autour de la station.
export function earthFallback(radius) {
  const group = new Group();
  group.add(mesh(new IcosahedronGeometry(radius, 3), '#2f6fb3'));
  return group;
}

// Panneau solaire de l'ISS vu par le hublot.
export function solarWing() {
  const group = new Group();
  group.add(mesh(new BoxGeometry(0.15, 0.15, 9), '#9aa3b8'));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) group.add(mesh(new BoxGeometry(2.2, 0.03, 1.9), BLUE, [side * 1.3, 0, -3.3 + i * 2.2]));
  }
  return group;
}
