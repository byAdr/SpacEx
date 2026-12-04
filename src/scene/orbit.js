import {
  AmbientLight, Box3, BoxGeometry, CircleGeometry, CubicBezierCurve3, DirectionalLight, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Quaternion,
  Raycaster, Scene, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';
import spaceshipUrl from '../../Assets/spaceship.obj?url';

const chargeDuration = 340;
const warpDuration = 780;
const brakeDuration = 580;
const jumpDuration = chargeDuration + warpDuration + brakeDuration;
const alignDuration = 600;
const orbitDepth = 13.5;

export function fitModel(model, diameter) {
  const bounds = new Box3().setFromObject(model);
  const { x, y, z } = bounds.getSize(new Vector3());
  const container = new Group();
  model.position.sub(bounds.getCenter(new Vector3()));
  container.add(model);
  container.scale.setScalar(diameter / Math.max(x, y, z));
  return container;
}

function ease(progress) {
  return (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, progress)))) / 2;
}

export function jumpPose(elapsed) {
  const charge = ease(elapsed / chargeDuration);
  const warp = ease((elapsed - chargeDuration) / warpDuration);
  const brake = ease((elapsed - chargeDuration - warpDuration) / brakeDuration);
  let phase = 'charge';
  if (elapsed >= jumpDuration) phase = 'arrival';
  else if (elapsed >= chargeDuration + warpDuration) phase = 'brake';
  else if (elapsed >= chargeDuration) phase = 'warp';
  return {
    approach: 0.07 * charge + 0.78 * warp + 0.15 * brake,
    speed: charge * (1 - brake),
    phase,
  };
}

export function flightPose(elapsed, alignmentDuration) {
  const jumpTime = elapsed - alignmentDuration;
  const jump = jumpPose(jumpTime);
  return {
    ...jump,
    phase: jumpTime < 0 ? 'align' : jump.phase,
    align: alignmentDuration ? ease(elapsed / alignmentDuration) : 1,
    settle: ease((jumpTime - chargeDuration - warpDuration) / brakeDuration),
  };
}

export function earthSites(earth) {
  const locations = [
    ['namib', -24.48685, 15.79614, -31.3],
    ['chartres', 48.44750, 1.48722, -13, -3.2],
    ['namibia', -17.50467, 24.27574, -30],
  ];
  const ray = new Raycaster();
  earth.updateMatrixWorld(true);
  return locations.map(([id, latitude, longitude, longitudeOffset, latitudeOffset = 0]) => {
    // Align each marker to its region on the stylized coastlines.
    const lat = (latitude + latitudeOffset) * Math.PI / 180;
    const lon = (longitude + longitudeOffset) * Math.PI / 180;
    const normal = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    ray.set(normal.clone().multiplyScalar(2), normal.clone().negate());
    const hit = ray.intersectObject(earth, true)[0]?.point ?? normal.clone().multiplyScalar(0.5);
    return { id, position: earth.worldToLocal(hit.addScaledVector(normal, 0.006)) };
  });
}

function disposeModels(models) {
  const resources = new Set();
  for (const model of models) {
    model.traverse((object) => {
      const { geometry, material } = object;
      if (object.isInstancedMesh) resources.add(object);
      if (geometry) resources.add(geometry);
      for (const surface of [material].flat()) {
        if (!surface) continue;
        if (surface.map) resources.add(surface.map);
        resources.add(surface);
      }
    });
  }
  resources.forEach((resource) => resource.dispose());
}

async function fetchModel(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Modèle 3D indisponible (${response.status})`);
  return response.arrayBuffer();
}

function makeStation() {
  const station = new Group();
  const geometry = new BoxGeometry();
  const hull = new MeshLambertMaterial({ color: '#d8e2eb' });
  const solar = new MeshLambertMaterial({ color: '#4673b8' });
  for (const [material, x, width, height, depth] of [
    [hull, 0, 1.7, 0.08, 0.1],
    [hull, 0, 0.32, 0.25, 0.67],
    [solar, -0.59, 0.41, 0.055, 0.82],
    [solar, 0.59, 0.41, 0.055, 0.82],
  ]) {
    const part = new Mesh(geometry, material);
    part.position.x = x;
    part.scale.set(width, height, depth);
    station.add(part);
  }
  station.rotation.set(0.52, -0.35, -0.24);
  return station;
}

export async function mountOrbit({ viewport, signal, onContextLost, onFrame, reducedMotion, moonLocked = false }) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new Scene();
  const camera = new PerspectiveCamera(44, 1, 0.1, 150);
  let frame;
  let resize;
  let boarding;

  function cancelBoarding() {
    if (!boarding) return;
    boarding.resolve(null);
    boarding = undefined;
    camera.position.z = 0;
    camera.near = 0.1;
    camera.fov = 44;
    camera.updateProjectionMatrix();
    resetFrame();
  }

  signal.addEventListener('abort', () => {
    cancelBoarding();
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeModels([scene]);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.prepend(canvas);

  const [earthData, moonData] = await Promise.all([fetchModel(earthUrl, signal), fetchModel(moonUrl, signal)]);
  if (signal.aborted) return;
  const { scene: earthModel } = await new GLTFLoader().parseAsync(earthData, '');
  if (signal.aborted) {
    disposeModels([earthModel]);
    return;
  }

  const earth = fitModel(earthModel, 1);
  const sites = earthSites(earth);
  earth.rotation.set(-0.15, -1.4, -0.07);
  scene.add(earth);
  const moonModel = new FBXLoader().parse(moonData, '');
  const moonSurfaces = new Set();
  moonModel.traverse(({ material }) => {
    for (const surface of [material].flat()) {
      if (surface?.color) moonSurfaces.add(surface);
    }
  });
  moonSurfaces.forEach(({ color }) => color.multiplyScalar(5));
  const moonColors = new Map([...moonSurfaces].map((surface) => [surface, surface.color.clone()]));
  const tintMoon = (locked) => moonColors.forEach((color, surface) => surface.color.copy(color).multiplyScalar(locked ? 0.12 : 1));
  tintMoon(moonLocked);
  const moon = fitModel(moonModel, 1);
  moon.rotation.set(0.12, -0.55, -0.3);
  const station = fitModel(makeStation(), 1);
  const models = new Map([
    ['earth', { model: earth, scale: earth.scale.x, size: 5.3, yaw: -1.4, site: null }],
    ['station', { model: station, scale: station.scale.x, size: 4.6, yaw: 0, site: 'analysis' }],
    ['moon', { model: moon, scale: moon.scale.x, size: 5.1, yaw: -0.55, site: 'lunar-base' }],
  ]);
  let visibleIds = ['earth', 'moon'];
  let onwardIds = [];
  let targetId = 'earth';

  const ship = new Group();
  const starMaterial = new MeshBasicMaterial({ color: '#b8dcff' });
  const stars = new InstancedMesh(new BoxGeometry(), starMaterial, 144);
  stars.frustumCulled = false;
  const seeds = Array.from({ length: stars.count }, () => ({
    x: (Math.random() - 0.5) * 90,
    y: (Math.random() - 0.5) * 65,
    depth: Math.random() * 98,
    size: 0.025 + Math.random() * 0.065,
  }));
  const sun = new DirectionalLight('#e5f3ff', 2.4);
  sun.position.set(-4, 5, 6);
  scene.add(station, moon, ship, stars, new AmbientLight('#b7c8f5', 1.15), sun);

  const fovSlope = Math.tan(camera.fov * Math.PI / 360);
  const starTransform = new Matrix4();
  const starBasis = new Matrix4();
  const starHeading = new Quaternion();
  const starPosition = new Vector3();
  const starScale = new Vector3();
  const neutralHeading = new Quaternion();
  const arrivalPosition = new Vector3();
  const projected = new Vector3();
  const world = new Vector3();
  const surfaceNormal = new Vector3();
  const toCamera = new Vector3();
  const viewDirection = new Vector3();
  const swaySeed = Math.random() * Math.PI * 2;
  let width = 0;
  let height = 0;
  let previousTime;
  let elapsedTime = 0;
  let distance = 0;
  let flight;
  let arrived = false;
  let orbitTime = 0;
  let hasFrame = false;

  function schedule() {
    if (frame === undefined && !document.hidden && !signal.aborted) frame = requestAnimationFrame(draw);
  }

  function project(position) {
    projected.copy(position).project(camera);
    return { x: (projected.x / 2 + 0.5) * width, y: (0.5 - projected.y / 2) * height };
  }

  function placeTargets(pose, reduced) {
    const projections = [];
    const dual = visibleIds.length > 1;
    const departure = flight?.departure;
    const traveled = departure ? (departure.distance - orbitDepth) * pose.approach : 0;
    viewDirection.set(0, 0, -1).applyQuaternion(camera.quaternion);
    for (const [id, entry] of models) {
      const { model, size, scale, yaw } = entry;
      const selected = id === targetId;
      const displaySize = size * Math.min(1, camera.aspect * 1.35);
      if (departure?.previousBody?.id === id && pose.phase !== 'arrival') {
        model.position.copy(departure.previousBody.position)
          .addScaledVector(departure.axis, -(3.2 * pose.align + traveled));
        model.scale.setScalar(displaySize * scale);
        const depth = world.subVectors(model.position, camera.position).dot(viewDirection);
        model.visible = depth > displaySize / 2 + camera.near;
        if (model.visible) projections.push({ id, model, size: displaySize });
        continue;
      }
      if (departure && !selected && (pose.phase === 'align' || pose.phase === 'charge')) continue;
      const approach = selected ? pose.approach : 0;
      const onwardIndex = pose.phase === 'arrival' ? onwardIds.indexOf(id) : -1;
      model.visible = (pose.phase === 'cruise' || pose.phase === 'charge')
        ? visibleIds.includes(id) : selected || onwardIndex !== -1;
      if (!model.visible) continue;

      const distance = dual && id === 'moon' ? 67 : 60;
      const depth = distance + (orbitDepth - distance) * approach;
      const viewHeight = depth * 2 * fovSlope;
      const offset = dual ? (id === 'earth' ? -0.08 : 0.14) : 0;
      const x = onwardIndex === -1 ? offset + (0.075 - offset) * approach
        : onwardIds.length === 2 && onwardIndex === 0 ? -0.32 : 0.34;
      const y = onwardIndex === -1 ? 0.15 - 0.035 * approach : 0.34;
      model.position.set(
        viewHeight * camera.aspect * x,
        viewHeight * y,
        -depth,
      );
      model.scale.setScalar(displaySize * scale);
      const angularOffset = id === 'earth' ? Math.sin(orbitTime * 0.24) * 0.42 : orbitTime * 0.16;
      model.rotation.y = yaw + (reduced ? 0 : angularOffset);
      if (selected && departure && pose.phase !== 'arrival') {
        const arrivalHeight = orbitDepth * 2 * fovSlope;
        arrivalPosition.set(arrivalHeight * camera.aspect * 0.075, arrivalHeight * 0.115, -orbitDepth);
        model.position.copy(departure.origin).addScaledVector(departure.axis, departure.distance - traveled)
          .lerp(arrivalPosition, pose.settle);
        model.rotation.y = departure.yaw + (yaw - departure.yaw) * pose.settle;
      }
      projections.push({ id, model, size: displaySize });
    }
    return projections;
  }

  function projectSites() {
    const target = models.get(targetId);
    if (target.site) return [{ id: target.site, visible: true, ...project(target.model.position) }];
    return sites.map(({ id, position }) => {
      world.copy(position).applyMatrix4(earth.matrixWorld);
      surfaceNormal.subVectors(world, earth.position);
      toCamera.subVectors(camera.position, world);
      return { id, visible: surfaceNormal.dot(toCamera) > 0, ...project(world) };
    });
  }

  function draw(now) {
    frame = undefined;
    if (!width || !height || document.hidden || signal.aborted) return;
    if (boarding) {
      if (boarding.complete) return;
      const step = boarding.previousTime === undefined ? 0 : Math.min(0.06, (now - boarding.previousTime) / 1000);
      boarding.previousTime = now;
      boarding.elapsed += step;
      const amount = reducedMotion.matches ? 1 : Math.min(1, boarding.elapsed / 1.35);
      boarding.path.getPoint(ease(amount), camera.position);
      boarding.heading.setFromRotationMatrix(boarding.view.lookAt(camera.position, boarding.focus, boarding.up));
      camera.quaternion.copy(boarding.fromHeading).slerp(boarding.heading, ease(amount * 1.5));
      camera.fov = 44 - 5 * ease(amount);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (amount < 1) {
        schedule();
      } else {
        boarding.complete = true;
        const snapshot = document.createElement('canvas');
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        const context = reducedMotion.matches ? null : snapshot.getContext('2d');
        if (context) {
          context.fillStyle = '#070a16';
          context.fillRect(0, 0, snapshot.width, snapshot.height);
          context.drawImage(canvas, 0, 0);
        }
        boarding.resolve(context ? snapshot : null);
      }
      return;
    }
    const reduced = reducedMotion.matches;
    const delta = reduced || previousTime === undefined ? 0 : Math.min(0.06, (now - previousTime) / 1000);
    previousTime = now;
    elapsedTime += delta;
    const departure = flight?.departure;
    const alignment = departure ? alignDuration : 0;
    const pose = flight ? flightPose(reduced ? alignment + jumpDuration : now - flight.started, alignment) : {
      approach: arrived ? 1 : 0,
      speed: 0,
      phase: arrived ? 'arrival' : 'cruise',
    };
    if (pose.phase === 'arrival') orbitTime += delta;
    const t = elapsedTime + swaySeed;
    const sway = reduced ? 0 : (Math.sin(t * 0.83) + 0.42 * Math.sin(t * 1.49)) * (1 - 0.67 * pose.speed);
    camera.position.x = sway * 0.12;
    camera.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.05;
    camera.quaternion.identity();
    starHeading.identity();
    if (departure) {
      camera.quaternion.copy(departure.fromHeading).slerp(departure.heading, pose.align)
        .slerp(neutralHeading, pose.settle);
      starHeading.slerp(departure.heading, pose.speed);
    }

    distance += delta * (pose.phase === 'arrival' ? 0.8 : 5.5 + 150 * pose.speed);
    starBasis.makeRotationFromQuaternion(starHeading);
    seeds.forEach(({ x, y, depth, size }, index) => {
      const z = 2.2 + ((depth - distance) % 98 + 98) % 98;
      const length = Math.min(z * 0.88, 0.10 + 26 * pose.speed);
      starPosition.set(x, y, -z).applyMatrix4(starBasis);
      starTransform.copy(starBasis).scale(starScale.set(size, size, length)).setPosition(starPosition);
      stars.setMatrixAt(index, starTransform);
    });
    stars.instanceMatrix.needsUpdate = true;

    const shipDepth = 4.1 + 1.0 * pose.speed;
    const shipHeight = shipDepth * 2 * fovSlope;
    const shipSpan = shipHeight * Math.min(camera.aspect, 1);
    const orbitBlend = pose.approach * pose.approach + (departure?.fromOrbit ? 1 - pose.align : 0);
    const bank = departure ? departure.axis.x * Math.sin(Math.PI * pose.align) : 0;
    const bob = reduced ? 0 : Math.sin(elapsedTime * 1.6) * 0.028 * orbitBlend;
    ship.position.set(
      sway * shipSpan * 0.075 - shipHeight * camera.aspect * 0.24 * orbitBlend,
      -shipHeight * (0.275 - 0.11 * orbitBlend - bob) + sway * shipSpan * 0.03,
      -shipDepth,
    ).applyQuaternion(camera.quaternion);
    ship.rotation.set(
      -0.10 + 0.04 * sway, 0.12 * sway - 0.76 * orbitBlend - 0.32 * bank,
      -0.12 * sway + 0.10 * orbitBlend + 0.42 * bank,
    );
    ship.quaternion.premultiply(camera.quaternion);
    ship.scale.setScalar(shipSpan * (0.52 - 0.10 * pose.speed - 0.17 * orbitBlend));

    const projections = placeTargets(pose, reduced);
    renderer.render(scene, camera);
    hasFrame = true;
    onFrame({
      bodies: projections.map(({ id, model, size }) => {
        const depth = world.copy(model.position).applyMatrix4(camera.matrixWorldInverse).z;
        return { id, diameter: size / (-depth * 2 * fovSlope) * height, ...project(model.position) };
      }),
      sites: pose.phase === 'arrival' ? projectSites() : [],
      phase: pose.phase,
      speed: pose.speed,
    });

    if (flight && pose.phase === 'arrival') {
      const { onDone } = flight;
      flight = undefined;
      arrived = true;
      onDone?.();
    }
    if (!reduced) schedule();
  }

  function resetFrame() {
    cancelAnimationFrame(frame);
    frame = undefined;
    previousTime = undefined;
    if (boarding) boarding.previousTime = undefined;
    schedule();
  }

  function aimAt(ids) {
    cancelBoarding();
    visibleIds = ids;
    onwardIds = [];
    targetId = ids[0];
    flight = undefined;
    arrived = false;
    orbitTime = 0;
    resetFrame();
  }

  function navigate(id, onward, immediate, onDone) {
    cancelBoarding();
    const model = models.get(id).model;
    let departure;
    if (!immediate && hasFrame && model.visible) {
      const origin = camera.position.clone();
      const path = model.position.clone().sub(origin);
      const heading = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(origin, model.position, camera.up));
      departure = {
        origin, axis: path.clone().normalize(), distance: path.length(), heading,
        fromHeading: camera.quaternion.clone(), yaw: model.rotation.y, fromOrbit: arrived,
      };
      if (arrived && targetId !== id) {
        departure.previousBody = { id: targetId, position: models.get(targetId).model.position.clone() };
      }
    }
    if (!visibleIds.includes(id)) visibleIds = [id];
    targetId = id;
    onwardIds = onward;
    arrived = false;
    orbitTime = 0;
    flight = { started: performance.now() - (immediate ? jumpDuration : 0), onDone, departure };
    resetFrame();
  }

  resize = new ResizeObserver(() => {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    schedule();
  });
  resize.observe(viewport);
  document.addEventListener('visibilitychange', resetFrame, { signal });
  reducedMotion.addEventListener('change', resetFrame, { signal });
  aimAt(['earth', 'moon']);

  const shipReady = fetchModel(spaceshipUrl, signal).then((data) => {
    if (signal.aborted) return;
    const model = new OBJLoader().parse(new TextDecoder().decode(data));
    const colors = new Map([
      ['lambert2SG', '#a8bed9'],
      ['lambert3SG', '#79dfc8'],
      ['lambert4SG', '#425779'],
    ]);
    model.traverse(({ material }) => {
      for (const surface of [material].flat()) {
        if (surface?.color) surface.color.set(colors.get(surface.name) ?? '#a8bed9');
      }
    });
    const fitting = fitModel(model, 1);
    // The OBJ's nose points along +Z and the camera looks along -Z.
    fitting.rotation.y = Math.PI;
    ship.add(fitting);

    const engine = new CircleGeometry(0.034, 12);
    const engineLight = new MeshBasicMaterial({ color: '#a9eeff' });
    for (const side of [-1, 1]) {
      const glow = new Mesh(engine, engineLight);
      glow.position.set(side * 0.116, 0, 0.505);
      ship.add(glow);
    }
    schedule();
  }).catch(() => {
    // The destination links still work if the spaceship asset fails.
  });

  function enterCockpit() {
    if (signal.aborted || reducedMotion.matches || !hasFrame || !ship.children.length) return Promise.resolve(null);
    cancelBoarding();
    ship.updateMatrixWorld(true);
    const localToWorld = (x, y, z) => ship.localToWorld(new Vector3(x, y, z));
    // Arrive just above the supplied model’s canopy.
    const path = new CubicBezierCurve3(
      camera.position.clone(),
      localToWorld(0, 1.35, 1.1),
      localToWorld(0, 0.65, 0.28),
      localToWorld(0, 0.11, 0.23),
    );
    const focus = localToWorld(0, 0.055, 0.19);
    const up = new Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
    camera.near = 0.005;
    camera.updateProjectionMatrix();
    return new Promise((resolve) => {
      boarding = {
        path, focus, up, view: new Matrix4(), heading: new Quaternion(),
        fromHeading: camera.quaternion.clone(), elapsed: 0, resolve,
      };
      resetFrame();
    });
  }

  return {
    aimAt, navigate, enterCockpit, cancelBoarding, shipReady,
    setMoonLocked(locked) { tintMoon(locked); resetFrame(); },
  };
}
