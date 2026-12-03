import {
  AmbientLight, Box3, BoxGeometry, CatmullRomCurve3, CircleGeometry, DirectionalLight, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import earthUrl from '../../Assets/earth.glb?url';
import moonUrl from '../../Assets/moon.fbx?url';
import spaceshipUrl from '../../Assets/spaceship.obj?url';

const approachDuration = 650;

export function fitModel(model, diameter) {
  const bounds = new Box3().setFromObject(model);
  const { x, y, z } = bounds.getSize(new Vector3());
  const container = new Group();
  model.position.sub(bounds.getCenter(new Vector3()));
  container.add(model);
  container.scale.setScalar(diameter / Math.max(x, y, z));
  return container;
}

export function makeFlightPath(width, height) {
  return new CatmullRomCurve3([
    [0.09, 0.59], [0.35, 0.50], [0.63, 0.60], [0.82, 0.48],
  ].map(([x, y]) => new Vector3((x - 0.5) * width, (0.5 - y) * height, 0)));
}

function ease(progress) {
  return (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, progress)))) / 2;
}

export function flightPose(elapsed, from, to, pullback, travel) {
  const zoomStart = pullback + travel;
  return {
    overview: pullback ? ease(elapsed / pullback) : 1,
    position: travel ? from + (to - from) * ease((elapsed - pullback) / travel) : to,
    approach: ease((elapsed - zoomStart) / approachDuration),
  };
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

export async function mountOrbit({ viewport, signal, onContextLost, onFrame }) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 3000);
  camera.position.z = 1500;
  let path;
  let width;
  let height;
  let unit;
  let position = 0;
  let direction = 1;
  let flightPhase = 'idle';
  let arrivedAt = 0;
  const view = { x: 0, y: 0, zoom: 1 };
  let animation;
  let resize;
  let frame;

  signal.addEventListener('abort', () => {
    resize?.disconnect();
    cancelAnimationFrame(frame);
    disposeModels([scene]);
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  viewport.prepend(canvas);

  const [earthData, moonData] = await Promise.all([
    fetchModel(earthUrl, signal),
    fetchModel(moonUrl, signal),
  ]);
  if (signal.aborted) return;
  const { scene: earthModel } = await new GLTFLoader().parseAsync(earthData, '');
  if (signal.aborted) {
    disposeModels([earthModel]);
    return;
  }

  const earth = fitModel(earthModel, 1);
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
  const moon = fitModel(moonModel, 1);
  moon.rotation.set(0.12, -0.55, -0.3);

  const sun = new DirectionalLight('#fff0df', 2.4);
  sun.position.set(-4, 5, 6);
  const station = fitModel(makeStation(), 1);
  const spaceship = new Group();
  const models = [earth, station, moon];
  const modelScales = models.map(({ scale }) => scale.x);
  const diameters = [1, 0.70, 0.67];
  const zoomLevels = [2.4, 2.9, 3.0];
  const dotMaterial = new MeshBasicMaterial({ color: '#607f9a', transparent: true, depthWrite: false });
  const pathDots = new InstancedMesh(
    new CircleGeometry(1, 8), dotMaterial, 61,
  );
  pathDots.frustumCulled = false;
  scene.add(moon, station, spaceship, pathDots, new AmbientLight('#bcccee', 1.1), sun);
  const dotTransform = new Matrix4();
  const tangent = new Vector3();

  function project(point) {
    return {
      x: width / 2 + (point.x - camera.position.x) * view.zoom,
      y: height / 2 - (point.y - camera.position.y) * view.zoom,
    };
  }

  function draw(phase = flightPhase) {
    if (!path || document.hidden || signal.aborted) return;
    flightPhase = phase;
    path.getPoint(position / 3, spaceship.position);
    spaceship.position.z = 500;
    path.getTangent(position / 3, tangent);
    const heading = Math.atan2(tangent.y * direction, tangent.x * direction);
    spaceship.rotation.z = heading + Math.PI;
    spaceship.scale.setScalar(unit * 0.48 / view.zoom);
    dotMaterial.opacity = Math.max(0.26, 1 - (view.zoom - 1) * 0.5);
    camera.position.x = view.x * width;
    camera.position.y = view.y * height;
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    onFrame({
      targets: models.map((model, index) => ({
        ...project(model.position),
        diameter: unit * diameters[index] * view.zoom * (index === 2 ? 0.66 : 1),
      })),
      ship: { ...project(spaceship.position), heading: -heading },
      phase,
      arrivedAt,
    });
  }

  function focusView(stop) {
    const model = models[stop - 1];
    if (!model) return { x: 0, y: 0, zoom: 1 };
    const zoom = zoomLevels[stop - 1];
    return { x: model.position.x / width, y: model.position.y / height - 0.1 / zoom, zoom };
  }

  function resizeViewport() {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (!width || !height) return;

    path = makeFlightPath(width, height);
    unit = Math.min(width * 0.19, height * 0.23);
    const radius = Math.max(1.4, Math.min(3, unit * 0.015));
    path.getSpacedPoints(pathDots.count - 1).forEach(({ x, y }, index) => {
      dotTransform.makeScale(radius, radius, 1).setPosition(x, y, -10);
      pathDots.setMatrixAt(index, dotTransform);
    });
    pathDots.instanceMatrix.needsUpdate = true;
    models.forEach((model, index) => {
      path.getPoint((index + 1) / 3, model.position);
      model.position.y += unit * [0.58, 0.39, 0.32][index];
      model.scale.setScalar(unit * diameters[index] * modelScales[index]);
    });
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    renderer.setSize(width, height, false);
    if (arrivedAt && !animation) Object.assign(view, focusView(arrivedAt));
    draw();
  }

  function frameStep(now) {
    frame = undefined;
    if (document.hidden || !animation) return;
    const { started, from, to, pullback, duration, target, startView, onDone } = animation;
    const elapsed = now - started;
    const pose = flightPose(elapsed, from, to, pullback, duration);
    position = pose.position;
    const focus = focusView(target);
    const overviewRemaining = 1 - pose.overview;
    view.x = startView.x * overviewRemaining + focus.x * pose.approach;
    view.y = startView.y * overviewRemaining + focus.y * pose.approach;
    view.zoom = 1 + (startView.zoom - 1) * overviewRemaining + (focus.zoom - 1) * pose.approach;
    const finished = elapsed >= pullback + duration + (target ? approachDuration : 0);
    if (finished) {
      animation = null;
      arrivedAt = target;
      draw(target ? 'arrival' : 'idle');
      onDone?.();
      return;
    }
    const phase = elapsed < pullback ? 'overview' : elapsed < pullback + duration ? 'travel' : 'zoom';
    draw(phase);
    frame = requestAnimationFrame(frameStep);
  }

  function navigate(target, immediate, onDone) {
    cancelAnimationFrame(frame);
    frame = undefined;
    const to = target || position;
    if (to !== position) direction = Math.sign(to - position);
    const pullback = view.zoom > 1 ? 360 : 0;
    const duration = target && to !== position ? Math.max(360, Math.abs(to - position) * 440) : 0;
    animation = { target, from: position, to, pullback, duration, startView: { ...view }, started: performance.now(), onDone };
    if (immediate) frameStep(animation.started + pullback + duration + approachDuration + 1);
    else if (!document.hidden) frame = requestAnimationFrame(frameStep);
  }

  resize = new ResizeObserver(resizeViewport);
  resize.observe(viewport);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    frame = undefined;
    if (!document.hidden) {
      if (animation) frame = requestAnimationFrame(frameStep);
      else draw();
    }
  }, { signal });
  resizeViewport();

  fetchModel(spaceshipUrl, signal).then((data) => {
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
    const ship = fitModel(model, 1);
    ship.rotation.set(0.64, -0.72, Math.PI * 0.8);
    spaceship.add(ship);
    draw();
  }).catch(() => {
    // Keep destination navigation available if loading the decorative ship fails.
  });

  return { navigate };
}
