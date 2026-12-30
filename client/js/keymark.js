// client/js/keymark.js — the mark that the arrow keys move over the ground (CF-9, S12;
// D86/Q145). Pure: keys, tiles and the turn of the camera in, a cell out.
//
// "UP" IS UP ON THE SCREEN. The camera looks along the diagonal of the grid, so every
// neighbour of a cell lies up-right, down-right, down-left or up-left of it, and each arrow
// has two of the four to choose from. Held down it zigzags about a straight line; pressed
// in turn with another arrow it goes along a street.
//
// It knows the ground and nothing else: no view is passed in, so nothing in the way of the
// mark can tell who stands there.
//
// THE CAMERA KEEPS HIM AND THE MARK IN THE PICTURE (CF-10): it moves no more than that takes
// and goes further out when it has to. Where both cannot be had (the zoom is the player's own,
// Q93, or both would be too small) the mark wins, because that is where Enter sends him;
// he is on the radar.

// Clockwise from up-right, in the first of the four views.
const AROUND = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// Which two each arrow can take; the first is the one it takes when nothing speaks for either.
const WAYS = { ArrowUp: [0, 3], ArrowRight: [1, 0], ArrowDown: [2, 1], ArrowLeft: [3, 2] };
const OPPOSITE = { ArrowUp: "ArrowDown", ArrowDown: "ArrowUp", ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" };
export const ARROWS = Object.keys(WAYS);

// Ground nobody walks on: buildings, walls and water (engine/terrain.js, engine/areas.js).
const SHUT = [4, 10];
export const openIn = (tiles, width) => (x, y) => !!tiles && !SHUT.includes(tiles[y * width + x]);

export function createKeyMark() {
  let cell = null, last = null;
  return {
    get cell() { return cell; },
    clear() { cell = last = null; },
    // One press. `from`: where he stands, for the first one. Returns the cell.
    press(key, { from, quarter, width, height, open }) {
      if (last?.quarter !== quarter) last = null;
      const at = cell ?? from;
      const to = (way) => { const [dx, dy] = AROUND[(((way - quarter) % 4) + 4) % 4]; return { x: at.x + dx, y: at.y + dy }; };
      const ways = WAYS[key].filter((way) => { const { x, y } = to(way); return x >= 0 && y >= 0 && x < width && y < height; });
      cell = at;
      if (!ways.length) return cell;
      const walkable = ways.filter((way) => open(to(way).x, to(way).y));
      const back = last && last.key === OPPOSITE[key] ? (last.way + 2) % 4 : null;
      const leaning = last && last.key === key ? ways.find((way) => way !== last.way) : last && ways.find((way) => WAYS[last.key].includes(way));
      const way = ways.includes(back) ? back : walkable.length === 1 ? walkable[0] : leaning ?? ways[0];
      last = { key, way, quarter };
      cell = to(way);
      return cell;
    },
  };
}

// Tab with a weapon in the hand: the next marked target, or null when there is none left on
// that side. Then the key does what it always does, so nobody is caught in the picture.
// `targets`: the marks of the scene, which are the engine's `aim[]`; `at`: the one chosen.
export function targetAfter(targets, at, back = false) {
  const i = targets.findIndex((t) => t.at === at), to = i < 0 ? (back ? targets.length - 1 : 0) : i + (back ? -1 : 1);
  return targets[to]?.at ?? null;
}

// ── How large it is, and where the camera looks (CF-10) ────────────────────
// A side of it as a share of a cell: half as much again as a figure is high. Far out it grows
// past that, so that it is never under so many pixels. `pixel`: cells to one of them.
export const MARK_SIDE = 0.28, LEAST_PIXELS = 16;
export const markSide = (pixel) => Math.max(MARK_SIDE, LEAST_PIXELS * pixel);

// The part of the picture that nothing stands over: a share of its width between the two stacks,
// and its height but for the row along the top and a rim at the bottom, in pixels, which weigh
// most in a low window (CF-12). And what a figure or the mark needs round its middle there, in
// cells and in pixels.
const ACROSS = 0.55, TOP = 56, BOTTOM = 12, ROUND = 0.24, ROUND_PIXELS = 12;
const openShare = (open, moved, size) => Math.max(0.12, open - (2 * (Math.abs(moved) + ROUND_PIXELS)) / size);
const openDown = (height, moved) => openShare(1 - (TOP + BOTTOM) / height, moved, height);

// `picture`: { width, height, shiftX, shiftY }, in pixels; the shift is a pane's. Distances
// are in cells on the screen. `low`: how far under the middle of the picture that part has its own.
export function openHalf(cells, { width, height, shiftX = 0, shiftY = 0 }) {
  return { right: Math.max(0, (cells * openShare(ACROSS, shiftX, width)) / 2 - ROUND),
    down: Math.max(0, (((cells * height) / width) * openDown(height, shiftY)) / 2 - ROUND), low: ((TOP - BOTTOM) / 2) * (cells / width) };
}
// How many cells across the picture has to be, for two that are so far apart.
export function cellsForBoth({ right, down }, { width, height, shiftX = 0, shiftY = 0 }) {
  return Math.max((Math.abs(right) + 2 * ROUND) / openShare(ACROSS, shiftX, width),
    (((Math.abs(down) + 2 * ROUND) / openDown(height, shiftY)) * width) / height);
}
// How far out it goes for that (CF-13): to eight cells, which is one of the zooms, and past it only
// while a cell is eighty pixels wide. Further out in a small window he is a dot of ten pixels, and
// so is whoever stands at the mark.
export const farthestOut = (width) => Math.max(8, width / 80);
// Along one side of the picture: the nearest place to `base` for its middle that has both
// within `half` of it, or the mark alone if there is none.
export function middleFor(base, him, mark, half) {
  const both = Math.abs(mark - him) <= 2 * half;
  const low = (both ? Math.max(him, mark) : mark) - half, high = (both ? Math.min(him, mark) : mark) + half;
  return Math.max(low, Math.min(high, base));
}
