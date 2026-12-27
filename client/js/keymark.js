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
