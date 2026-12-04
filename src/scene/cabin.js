import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshStandardMaterial, Plane, Vector3,
} from 'three';

const viewSlope = Math.tan(52 * Math.PI / 360);
const referenceAspect = 1.6;

// Lay out the visible structure from the pilot's neutral eye position.
function seatPoint([x, y, depth]) {
  return new Vector3(x * depth * viewSlope * referenceAspect, y * depth * viewSlope, -depth);
}

export function createCabin() {
  const cabin = new Group();
  const metal = (color) => new MeshStandardMaterial({ color, roughness: 0.63, side: DoubleSide });
  const graphite = metal('#202832');
  const steel = metal('#525d69');
  const edge = metal('#8795a0');
  const housing = metal('#33414a');
  const rubber = metal('#111921');
  const glass = new MeshStandardMaterial({
    color: '#0c252c', emissive: '#082328', roughness: .45, side: DoubleSide,
  });
  const copper = metal('#9a6548');
  const rivetGeometry = new CylinderGeometry(0.018, 0.018, 0.011, 8);

  function face(points, material) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points.flatMap((point) => point.toArray()), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    cabin.add(mesh);
    return mesh;
  }

  function bar(from, to, width, material, depth = width) {
    const axis = to.clone().sub(from);
    const mesh = new Mesh(new BoxGeometry(width, depth, axis.length()), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), axis.normalize());
    cabin.add(mesh);
  }

  function beam(from, to, width) {
    const a = seatPoint(from);
    const b = seatPoint(to);
    bar(a, b, width, graphite, width * 0.78);
    const trim = new Vector3(0, 0, width * 0.48);
    bar(a.clone().add(trim), b.clone().add(trim), width * 0.33, steel, width * 0.2);
  }

  function consoleFace(corners, mirrored = false) {
    if (mirrored) corners = [corners[1], corners[0], corners[3], corners[2]].map(([x, y, depth]) => [-x, y, depth]);
    const points = corners.map(seatPoint);
    const [topLeft, topRight, bottomRight, bottomLeft] = points;
    const panelPlane = new Plane().setFromCoplanarPoints(topLeft, topRight, bottomRight);
    bottomLeft.multiplyScalar(-panelPlane.constant / panelPlane.normal.dot(bottomLeft));
    function at(u, v, lift = 0) {
      return topLeft.clone().lerp(topRight, u).lerp(bottomLeft.clone().lerp(bottomRight, u), v)
        .add(new Vector3(0, 0, lift));
    }

    face(points, housing);
    face([bottomLeft, bottomRight, bottomRight.clone().setY(bottomRight.y - 0.16),
      bottomLeft.clone().setY(bottomLeft.y - 0.16)], graphite);
    face([at(.06, .08, .016), at(.94, .08, .016), at(.94, .91, .016), at(.06, .91, .016)], edge);
    face([at(.09, .12, .026), at(.91, .12, .026), at(.91, .87, .026), at(.09, .87, .026)], rubber);
    const display = [at(.105, .135, .038), at(.895, .135, .038), at(.895, .85, .038), at(.105, .85, .038)];
    face(display, glass);
    bar(at(.05, .96, .018), at(.95, .96, .018), .025, copper, .014);

    for (const [u, v] of [[.055, .15], [.945, .15], [.055, .84], [.945, .84]]) {
      const rivet = new Mesh(rivetGeometry, steel);
      rivet.rotation.x = Math.PI / 2;
      rivet.position.copy(at(u, v, .022));
      cabin.add(rivet);
    }
    return display;
  }

  beam([-1.38, .95, 1.9], [1.38, .95, 1.9], .16);
  for (const side of [-1, 1]) {
    beam([side * .89, 1.15, 2], [side * .29, -.39, 3.8], .10);
    beam([side * 1.34, .05, 2.25], [side * .29, -.39, 3.8], .085);
    beam([side * 1.25, -.36, 4.1], [side * .21, -.40, 4.2], .12);
  }

  face([[-1.5, -.55, 4.1], [1.5, -.55, 4.1], [1.65, -1.7, 4.1], [-1.65, -1.7, 4.1]]
    .map(seatPoint), graphite);
  const leftConsole = [[-.93, -.35, 2.85], [-.235, -.40, 3.8], [-.32, -.97, 2.4], [-1.04, -1.06, 1.65]];
  const screens = [
    consoleFace(leftConsole),
    consoleFace([[-.19, -.29, 3.8], [.19, -.29, 3.8], [.31, -.94, 2.45], [-.31, -.94, 2.45]]),
    consoleFace(leftConsole, true),
  ];

  return { cabin, screens };
}
