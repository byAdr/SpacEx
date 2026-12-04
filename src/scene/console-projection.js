import { Vector3 } from 'three';

function lowerEdgeAt(corners, x) {
  let lower = -Infinity;
  for (const [index, from] of corners.entries()) {
    const to = corners[(index + 1) % corners.length];
    if (x < Math.min(from.x, to.x) || x > Math.max(from.x, to.x)) continue;
    const span = to.x - from.x;
    const y = span === 0 ? Math.max(from.y, to.y) : from.y + (to.y - from.y) * (x - from.x) / span;
    lower = Math.max(lower, y);
  }
  return lower;
}

export function projectConsole(displays, panelMatrix, camera, width, height) {
  const aspect = 2.55;
  return displays.map((display) => {
    const corners = display.map((corner) => {
      const { x, y } = new Vector3().copy(corner).applyMatrix4(panelMatrix).project(camera);
      return { x: (x + 1) * width / 2, y: (1 - y) * height / 2 };
    });
    const x = corners.reduce((sum, point) => sum + point.x / 4, 0);
    const y = corners.reduce((sum, point) => sum + point.y / 4, 0);

    // Keep the touch surface inside the projected corners, with upright text.
    let vertical = Infinity;
    for (const [index, corner] of corners.entries()) {
      const next = corners[(index + 1) % corners.length];
      const nx = next.y - corner.y;
      const ny = corner.x - next.x;
      const support = Math.abs(nx) * aspect + Math.abs(ny);
      if (support === 0) continue;
      const clearance = Math.abs(nx * (x - corner.x) + ny * (y - corner.y));
      vertical = Math.min(vertical, clearance / support);
    }

    const halfHeight = Number.isFinite(vertical) ? vertical * .95 : 0;
    const halfWidth = halfHeight * aspect;
    const left = x - halfWidth;
    const right = x + halfWidth;
    const blockHeight = halfHeight * 2;
    // Both bottom corners must clear the glass edge, including when it slopes.
    const bottom = Math.min(lowerEdgeAt(corners, left), lowerEdgeAt(corners, right), height) - 5;
    const top = Math.max(y - halfHeight, bottom - blockHeight);
    return [left, top, halfWidth * 2, blockHeight].map(Math.round);
  });
}
