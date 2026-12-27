// client/js/soundspace.js — how loud and from which side a place is heard (CF-5, S15).
// Pure. The ear is the middle of the picture: what is left on the screen is heard on the
// left whatever way the camera is turned, and zooming out takes the ear up and away.

const HEIGHT_PER_CELL = 0.18, FREE_CELLS = 3.5, WIDEST = 0.75;

// `eye`: { looksAt, camera, shownCells }, as the scene's inspect() gives them.
export function earOf({ looksAt, camera, shownCells }) {
  const e = camera.matrixWorld.elements;
  return { x: looksAt.x, z: looksAt.z, rightX: e[0], rightZ: e[2], cells: shownCells,
    height: Math.max(0, shownCells - FREE_CELLS) * HEIGHT_PER_CELL };
}

// Full at the ear, nothing at `reach` cells and beyond.
export function hear(ear, x, z, reach) {
  const dx = x - ear.x, dz = z - ear.z, away = Math.hypot(dx, dz, ear.height);
  const near = Math.max(0, 1 - away / reach), side = (dx * ear.rightX + dz * ear.rightZ) / (ear.cells / 2);
  return { gain: near * near, pan: Math.max(-1, Math.min(1, side)) * WIDEST };
}
