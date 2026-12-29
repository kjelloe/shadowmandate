// engine/walk.js — the step of everybody on foot who is not an operative: patrols and
// passers-by (S02, specs/10 3.2). A LEAF: imports nothing.
//
// `x, y` is the CELL he is in, as everything that asks for a distance wants it; `offX, offY` is
// how far he is from its middle, in 256ths, -128 to 128. He is in the next cell once he is PAST
// the edge, from either side, so a mirrored city walks as the mirror image.
//
// He turns only in the middle of a cell. So what he is doing between two middles is said by
// `facing` alone, and nobody has to remember where he was going.

const CELL = 256, HALF = 128;
export const EAST = 0, NORTH = 2, WEST = 4, SOUTH = 6;
const DX = { [EAST]: 1, [NORTH]: 0, [WEST]: -1, [SOUTH]: 0 };
const DY = { [EAST]: 0, [NORTH]: -1, [WEST]: 0, [SOUTH]: 1 };

// Straight only, and east before south where both would do. -1: he is there.
export function headingTo(fromX, fromY, toX, toY) {
  if (toX !== fromX) return toX > fromX ? EAST : WEST;
  return toY === fromY ? -1 : toY > fromY ? SOUTH : NORTH;
}

// `whither()` is asked in the middle of a cell only: a heading, or -1 to stand.
export function walk(who, units, whither) {
  for (let left = units; left > 0;) {
    if (who.offX === 0 && who.offY === 0) {
      const heading = whither();
      if (heading < 0) return;
      who.facing = heading;
    }
    const dx = DX[who.facing], dy = DY[who.facing];
    const along = dx * who.offX + dy * who.offY;
    const step = Math.min(left, along >= 0 ? CELL - along : -along);
    const over = along >= 0 && along + step > HALF ? 1 : 0;
    who.x += dx * over;
    who.y += dy * over;
    who.offX = (who.offX + dx * (step - over * CELL)) | 0;
    who.offY = (who.offY + dy * (step - over * CELL)) | 0;
    left -= step;
  }
}

// Q80: whether a cell lies behind his back. Level with his shoulders is not behind.
export function isBehind(who, x, y) {
  return DX[who.facing] * (x - who.x) + DY[who.facing] * (y - who.y) < 0;
}
