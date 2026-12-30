// client/js/yards.js — tanks, pipes and steel in yards (BD-3, Q195; specs/12, S15). It says WHAT stands WHERE; dressing.js draws it.
//
// THE ENGINE GIVES A YARD STRONG COVER AND SLOW GROUND, and until now the page drew asphalt there. So here, and on no other
// ground, things stand higher than the knee.
//
// They stand where four cells meet, and along walls. Whoever crosses a yard walks from middle to middle, along the lines between, so a group keeps OFF from both
// lines of every cell: outside the ring round its middle, in nobody's way. And since it is no higher than the ground between it and
// those lines, as the camera sees it, it hides nobody who walks there (test/yards.test.js).

import { hash2 } from "./terrain3d.js";

const BLOCK = 4, YARD = 8, WATER = 10;
export const OFF = 0.24, HIGHEST = 0.3;
const QUADS = [[-1, -1], [0, -1], [-1, 0], [0, 0]];            // cells round a corner of the grid
// By the ground they need: two quarters in a row, or one.
export const YARD_KINDS = { row: ["yardPipes", "yardBoiler", "yardSteelRow"], one: ["yardTank", "yardFrame", "yardReel"] };

// Returns [{ kind, x, z, turn, v }].
export function yardPlan({ tiles, size, seed }, cfg) {
  const out = [], at = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]), h = (salt, x, y) => hash2(seed ^ salt, x, y);
  const pick = (list, v) => list[Math.floor(v * list.length) % list.length], q = (0.5 - OFF) / 2;
  for (let y = 0; y <= size; y++) for (let x = 0; x <= size; x++) {
    if (h(0xd101, x, y) >= cfg.share) continue;
    const open = QUADS.map(([dx, dy]) => at(x + dx, y + dy) === YARD), v = h(0xd102, x, y), kind = h(0xd103, x, y);
    // `quarters`: the middle of each quarter of a cell it takes.
    const put = (name, dx, dz, turn, own) => out.push({ kind: name, x: x + dx, z: y + dz, turn, v, quarters: own.map((i) => [x + (QUADS[i][0] ? -0.25 : 0.25), y + (QUADS[i][1] ? -0.25 : 0.25)]) });
    // Two side by side along x (north or south of the corner), or along z.
    for (;;) {
      const row = [[0, 1, 0, -q, 0], [2, 3, 0, q, 0], [0, 2, -q, 0, Math.PI / 2], [1, 3, q, 0, Math.PI / 2]].find(([a, b]) => open[a] && open[b]);
      if (!row) break;
      const [a, b, dx, dz, turn] = row;
      put(pick(YARD_KINDS.row, (kind + a * 0.31) % 1), dx, dz, turn, [a, b]); open[a] = open[b] = false;
    }
    open.forEach((on, i) => { if (on) put(pick(YARD_KINDS.one, (kind + i * 0.37) % 1), QUADS[i][0] ? -q : q, QUADS[i][1] ? -q : q, v < 0.5 ? 0 : Math.PI / 2, [i]); });
  }
  // Before a wall or water nobody goes out of the cell on that side, so its middle is free as well.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (at(x, y) !== YARD) continue;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], side) => {
      if (![-1, BLOCK, WATER].includes(at(x + dx, y + dy)) || h(0xd201 + side, x, y) >= cfg.walls) return;
      const [cx, cz] = [x + 0.5 + dx * (OFF + q), y + 0.5 + dy * (OFF + q)], along = [Math.abs(dy) * 0.12, Math.abs(dx) * 0.12];
      out.push({ kind: pick(YARD_KINDS.row, h(0xd205 + side, x, y)), x: cx, z: cz, turn: dx ? Math.PI / 2 : 0, v: h(0xd209 + side, x, y), quarters: [-1, 1].map((s) => [cx + s * along[0], cz + s * along[1]]) });
    });
  }
  return out;
}
// Half the ground each takes, along its front and from front to back, and how high it is.
export const YARD_SPANS = { yardPipes: [0.24, 0.12, 0.17], yardBoiler: [0.24, 0.12, 0.24], yardSteelRow: [0.24, 0.12, 0.24], yardTank: [0.12, 0.12, 0.27], yardFrame: [0.12, 0.12, 0.29], yardReel: [0.12, 0.12, 0.2] };
