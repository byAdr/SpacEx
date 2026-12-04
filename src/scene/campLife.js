// Décor vivant du camp : feu, vent réel, ciel selon l'heure de Namibie et ombres douces.
// Uniquement des formes simples, pour ne presque rien ajouter au poids de la scène.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry,
  PointLight, Points, PointsMaterial,
} from 'three';

// Couleurs du ciel par heure locale, interpolées entre deux repères.
const SKY = [
  [0, '#141c33'], [5, '#1d2747'], [6.5, '#f2a98a'], [8.5, '#f3d3a2'],
  [17, '#f3d3a2'], [18.8, '#f09a6c'], [20, '#2a2f55'], [24, '#141c33'],
];

export function namibiaHour(date = new Date()) {
  const parts = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Windhoek', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(date);
  const value = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') + value('minute') / 60;
}

// 0 en plein jour, 1 en pleine nuit.
export function nightFactor(hour) {
  if (hour >= 8 && hour <= 17.5) return 0;
  if (hour <= 5 || hour >= 20) return 1;
  return hour < 12 ? (8 - hour) / 3 : (hour - 17.5) / 2.5;
}

export function skyColor(hour, target = new Color()) {
  const index = SKY.findIndex(([at]) => at > hour);
  const [fromAt, from] = SKY[Math.max(0, index - 1)];
  const [toAt, to] = SKY[index < 0 ? SKY.length - 1 : index];
  const t = toAt === fromAt ? 0 : (hour - fromAt) / (toAt - fromAt);
  return target.set(from).lerp(new Color(to), t);
}

export function createLife(scene, { groundHeight, pivots, lights, sunDisc, flame }) {
  const dummy = new Object3D();
  const fireAt = flame.position.clone();

  // Feu : cœur jaune, flamme qui vacille, braises qui montent et lueur orangée.
  const core = new Mesh(new ConeGeometry(0.1, 0.28, 5), new MeshBasicMaterial({ color: '#ffe27a' }));
  core.position.copy(fireAt).setY(fireAt.y - 0.06);
  scene.add(core);
  const glow = new PointLight('#ff8a3c', 1.2, 5, 1.6);
  glow.position.copy(fireAt).setY(fireAt.y + 0.4);
  scene.add(glow);
  const SPARKS = 14;
  const sparks = new InstancedMesh(new BoxGeometry(0.035, 0.035, 0.035), new MeshBasicMaterial({ color: '#ffb347' }), SPARKS);
  scene.add(sparks);

  // Fanion du camp : il flotte dans la direction du vent mesuré.
  const POLE = [-4.9, -3.4];
  const poleBase = groundHeight(POLE[0], POLE[1]);
  const pole = new Mesh(new CylinderGeometry(0.03, 0.04, 1.8, 5), new MeshLambertMaterial({ color: '#cfd8e6', flatShading: true }));
  pole.position.set(POLE[0], poleBase + 0.9, POLE[1]);
  scene.add(pole);
  const flagGeometry = new PlaneGeometry(0.7, 0.4, 10, 3);
  flagGeometry.translate(0.35, 0, 0);
  const rest = flagGeometry.attributes.position.array.slice();
  const flag = new Mesh(flagGeometry, new MeshLambertMaterial({ color: '#e8823f', side: DoubleSide, flatShading: true }));
  flag.position.set(POLE[0], poleBase + 1.55, POLE[1]);
  scene.add(flag);

  // Sable soufflé : traînées instanciées, plus nombreuses et rapides quand le vent forcit.
  const GUSTS = 48;
  const gusts = new InstancedMesh(
    new BoxGeometry(0.32, 0.012, 0.03),
    new MeshBasicMaterial({ color: '#fbe4bd', transparent: true, opacity: 0.75, depthWrite: false }),
    GUSTS,
  );
  scene.add(gusts);
  const seeds = Array.from({ length: GUSTS }, (_, i) => ({
    x: Math.sin(i * 12.9898) * 10,
    z: Math.cos(i * 78.233) * 6 - 0.5,
    lift: 0.04 + ((i * 7) % 5) * 0.04,
    pace: 0.7 + ((i * 13) % 7) * 0.08,
  }));

  // Ombres douces : disques sombres sous chaque équipement, ils suivent le robot.
  const shadowMaterial = new MeshBasicMaterial({ color: '#5a3416', transparent: true, opacity: 0.22, depthWrite: false });
  const SHADOWS = { tent: 1.5, pack: 0.5, solar: 1.1, radio: 0.9, robot: 0.9 };
  for (const [slot, radius] of Object.entries(SHADOWS)) {
    if (!pivots[slot]) continue;
    const blob = new Mesh(new CircleGeometry(radius, 20), shadowMaterial);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.015;
    blob.raycast = () => {};
    blob.scale.set(1.15, 0.8, 1);
    pivots[slot].add(blob);
  }
  const fireShadow = new Mesh(new CircleGeometry(0.45, 16), new MeshBasicMaterial({ color: '#3a2112', transparent: true, opacity: 0.35, depthWrite: false }));
  fireShadow.rotation.x = -Math.PI / 2;
  fireShadow.position.set(fireAt.x, 0.012, fireAt.z);
  scene.add(fireShadow);

  // Étoiles visibles seulement la nuit.
  const starPositions = [];
  for (let i = 0; i < 160; i += 1) {
    const angle = i * 2.399;
    const radius = 18 + (i % 9);
    starPositions.push(Math.cos(angle) * radius, 4 + ((i * 37) % 100) / 9, -Math.abs(Math.sin(angle) * radius) - 6);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute('position', new Float32BufferAttribute(starPositions, 3));
  const stars = new Points(starGeometry, new PointsMaterial({ color: '#f6f4ed', size: 0.12, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  scene.add(stars);

  let wind = { speed: 12, direction: 135 };
  let hour = namibiaHour();
  let hourCheckedAt = 0;
  const sky = new Color();

  function applyHour() {
    const night = nightFactor(hour);
    skyColor(hour, sky);
    scene.background = sky;
    lights.sun.intensity = 2.2 * (1 - night * 0.85);
    lights.ambient.intensity = 1.2 - night * 0.55;
    lights.ambient.color.set(night > 0.5 ? '#8fa0d8' : '#c4ccee');
    // Le soleil suit une arche de 6 h à 19 h, puis passe sous les dunes.
    const course = Math.min(1, Math.max(0, (hour - 6) / 13));
    sunDisc.position.set(-14 + course * 28, -2 + Math.sin(course * Math.PI) * 11, -16);
    sunDisc.visible = night < 0.9;
    stars.material.opacity = night;
    stars.visible = night > 0.05;
    glow.intensity = 1 + night * 5;
  }

  function update(now) {
    const seconds = now / 1000;
    if (now - hourCheckedAt > 60000) {
      hourCheckedAt = now;
      hour = namibiaHour();
      applyHour();
    }

    const flicker = 1 + Math.sin(seconds * 17) * 0.08 + Math.sin(seconds * 31) * 0.06;
    flame.scale.set(1, flicker, 1);
    flame.rotation.y = seconds * 2;
    core.scale.set(1, 2 - flicker, 1);
    glow.intensity = (1 + nightFactor(hour) * 5) * (0.85 + (flicker - 1) * 1.5);
    for (let i = 0; i < SPARKS; i += 1) {
      const life = (seconds * 0.6 + i / SPARKS) % 1;
      dummy.position.set(
        fireAt.x + Math.sin(i * 3 + seconds * 2) * 0.12 * life,
        fireAt.y + life * 1.4,
        fireAt.z + Math.cos(i * 5 + seconds * 2) * 0.12 * life,
      );
      dummy.scale.setScalar(1 - life);
      dummy.updateMatrix();
      sparks.setMatrixAt(i, dummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;

    // Le vent vient de « direction » (degrés, 0 = nord = -z) : le fanion et le sable vont à l'opposé.
    const toward = ((wind.direction + 180) * Math.PI) / 180;
    const dx = Math.sin(toward);
    const dz = -Math.cos(toward);
    const strength = Math.min(1, wind.speed / 40);
    flag.rotation.y = Math.atan2(-dz, dx);
    const positions = flagGeometry.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
      const x = rest[i * 3];
      const wave = Math.sin(x * 9 - seconds * (4 + strength * 8)) * x * (0.08 + strength * 0.25);
      positions.setZ(i, wave);
      positions.setY(i, rest[i * 3 + 1] - x * (1 - strength) * 0.5);
    }
    positions.needsUpdate = true;
    flagGeometry.computeVertexNormals();

    const shown = Math.round(GUSTS * Math.min(1, Math.max(0, (wind.speed - 6) / 30)));
    gusts.count = shown;
    seeds.slice(0, shown).forEach((seed, i) => {
      const travel = ((seconds * seed.pace * (1 + strength * 3) + i * 0.37) % 1) * 20 - 10;
      const x = seed.x + dx * travel;
      const z = seed.z + dz * travel;
      dummy.position.set(x, groundHeight(x, z) + seed.lift + Math.sin(seconds * 3 + i) * 0.03, z);
      dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
      dummy.scale.set(0.6 + strength, 1, 1);
      dummy.updateMatrix();
      gusts.setMatrixAt(i, dummy.matrix);
    });
    gusts.instanceMatrix.needsUpdate = true;
  }

  applyHour();
  update(0);
  return {
    update,
    setWind(speed, direction) {
      if (Number.isFinite(speed)) wind = { speed, direction: Number.isFinite(direction) ? direction : wind.direction };
    },
    setHour(value) {
      hour = value;
      hourCheckedAt = Infinity;
      applyHour();
    },
  };
}
