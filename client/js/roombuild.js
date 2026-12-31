// client/js/roombuild.js — the rooms behind the menus (IN-5, S15): what stands in each, in cells, a man being 0.18 of one.
//
// The light of a room never moves, so it is in the paint: every corner is given what the lamps lay on it, and the
// whole of it is drawn unlit. Things have the colours of the picture behind the same house's window (tokens.panes.rooms),
// so that whoever saw it from the street knows the room again.
//
// A room is four walls round a floor. What hangs on a wall or stands against it belongs to that wall and is put away with
// it when it is on the camera's side (rooms.js): walls 0 and 3 are the far ones as he comes in.

import * as THREE from "three";

export const THICK = 0.022, FOOT = 0.03;      // of a wall, and how far it goes on below the floor
const SILL = 0.018, GRID = 0.032;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

// What the lamps lay on a corner. `lamps`: [{ at, reach, strength }] in the room's own cells.
export function litBy(lamps, ambient, p, n) {
  let sum = ambient * (0.72 + 0.28 * n[1]);
  for (const { at, reach, strength } of lamps) {
    const way = sub(at, p), far = Math.hypot(...way) || 1e-6, faces = (way[0] * n[0] + way[1] * n[1] + way[2] * n[2]) / far;
    sum += (strength * Math.max(0, 0.22 + 0.78 * faces)) / (1 + (far / reach) ** 2);
  }
  return sum;
}

// Collects corners. `at` puts a point of this part of the room into the room; `shine`: lit by itself.
function brush(lamps, ambient, at = (p) => p) {
  const position = [], color = [], c = new THREE.Color();
  const face = (points, hex, k = 1, shine = false) => {
    const there = points.map(at), n = unit(cross(sub(there[1], there[0]), sub(there[2], there[0])));
    c.set(hex);
    for (let i = 1; i < there.length - 1; i++) for (const j of [0, i, i + 1]) {
      const s = (typeof k === "function" ? k(there[j]) : k) * (shine ? 1 : litBy(lamps, ambient, there[j], n));
      position.push(...there[j]); color.push(c.r * s, c.g * s, c.b * s);
    }
  };
  // A sheet in small squares, or the light on it would be one slope from corner to corner. a, b, d: three corners, b beside a, d beside a.
  const sheet = (a, b, d, hex, k = 1) => {
    const u = sub(b, a), v = sub(d, a), nu = Math.max(1, Math.round(Math.hypot(...u) / GRID)), nv = Math.max(1, Math.round(Math.hypot(...v) / GRID));
    const p = (i, j) => [0, 1, 2].map((x) => a[x] + (u[x] * i) / nu + (v[x] * j) / nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) face([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], hex, k);
  };
  // Standing on `y`, round (x, z), turned by `turn`; its top in steps of its own where it is broad.
  const box = (x, y, z, w, h, d, hex, { turn = 0, k = 1, top = hex, topK = k, narrow = 1, shine = false } = {}) => {
    const s = Math.sin(turn), t = Math.cos(turn), q = (px, py, pz) => [x + px * t + pz * s, y + py, z - px * s + pz * t], a = w / 2, b = d / 2, i = a * narrow, j = b * narrow;
    for (const [[x0, z0], [x1, z1], [x2, z2], [x3, z3]] of [[[-a, b], [a, b], [i, j], [-i, j]], [[a, b], [a, -b], [i, -j], [i, j]], [[a, -b], [-a, -b], [-i, -j], [i, -j]], [[-a, -b], [-a, b], [-i, j], [-i, -j]]]) face([q(x0, 0, z0), q(x1, 0, z1), q(x2, h, z2), q(x3, h, z3)], hex, k, shine);
    if (Math.max(w, d) > 0.1 && !shine) sheet(q(-i, h, j), q(i, h, j), q(-i, h, -j), top, topK); else face([q(-i, h, j), q(i, h, j), q(i, h, -j), q(-i, h, -j)], top, topK, shine);
  };
  // A pillar of `sides`; `lie`: along x instead.
  const rod = (x, y, z, r, h, hex, { sides = 8, k = 1, narrow = 1, lie = false, shine = false } = {}) => {
    const q = (i, up, f) => { const a = ((i + 0.5) / sides) * Math.PI * 2, u = Math.cos(a) * r * f, v = Math.sin(a) * r * f; return lie ? [x + up, y + u, z + v] : [x + u, y + up, z - v]; };
    for (let i = 0; i < sides; i++) face(lie ? [q(i, 0, 1), q(i, h, narrow), q(i + 1, h, narrow), q(i + 1, 0, 1)] : [q(i, 0, 1), q(i + 1, 0, 1), q(i + 1, h, narrow), q(i, h, narrow)], hex, k, shine);
    if (!lie) face(Array.from({ length: sides }, (_, i) => q(i, h, narrow)), hex, k, shine);
  };
  return { position, color, face, sheet, box, rod };
}
function meshOf({ position, color }, name, more = {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, ...more }));
  mesh.name = name;
  return mesh;
}

// Along wall `side`: x to the right as one faces it from inside, y up, z out of it into the room.
const alongWall = (side, w, d) => ([x, y, z]) => [[x, y, z - d / 2], [w / 2 - z, y, x], [-x, y, d / 2 - z], [z - w / 2, y, -x]][side];
const wideOf = (side, w, d) => (side % 2 ? d : w);

// ── What stands where ─────────────────────────────────────────────────────
// `walls[side](p, C, wide)` in the wall's own terms; `things(p, C)` in the room's; `him`, `them` where they stand, turned to each
// other; `over`: the desk or counter between them, [x, z, half width, half depth]; `halos`: the shine round a lamp, how
// wide, and the wall it goes away with; `glass`: the window, or nothing; `under`: what stands on the floor, [x, z, half width, half depth], for the dark round its foot.
const shelfOf = (p, C, { x = 0, wide, rows, n, deep = 0.045, from = 0 }) => {
  for (const [row, y] of rows.entries()) {
    p.box(x, y - 0.007, deep / 2, wide, 0.007, deep, C.shelf);
    for (let i = 0; i < n; i++) if ((i * 5 + row * 3 + from) % 7) p.box(x - wide / 2 + ((i + 0.5) * wide) / n, y, deep / 2, (wide / n) * (0.6 + 0.12 * ((i + row) % 3)), 0.026 + 0.006 * ((i * 3 + row + from) % 4), deep * 0.66, C.goods[(i + row * 2 + from) % C.goods.length]);
  }
};
const windowIn = (p, C, x, y, w, h) => { for (const [cx, cy, a, b] of [[x, y - 0.012, w + 0.024, 0.012], [x, y + h, w + 0.024, 0.012], [x - w / 2 - 0.006, y, 0.012, h], [x + w / 2 + 0.006, y, 0.012, h], [x, y, 0.006, h]]) p.box(cx, cy, 0.006, a, b, 0.012, C.trim); };
const lampOn = (p, C, x, y, z) => { p.box(x, y, z, 0.03, 0.006, 0.03, C.stand); p.rod(x, y, z, 0.0035, 0.045, C.stand, { sides: 5 }); p.rod(x, y + 0.036, z, 0.022, 0.024, C.lamp, { narrow: 0.55, shine: true, k: 1.5 }); };
const doorIn = (p, C, x) => { p.box(x, 0, 0.005, 0.115, 0.225, 0.01, C.trim); p.box(x, 0, 0.009, 0.095, 0.212, 0.01, C.door); p.box(x + 0.034, 0.1, 0.018, 0.008, 0.012, 0.008, C.lamp, { k: 0.6 }); };

export const ROOMS = {
  // Whoever he talks to sits behind the desk, the lamp between them, papers on the board, the blind half down.
  informant: {
    size: [0.78, 0.64, 0.3], him: { x: 0.03, z: 0.13 }, them: { x: 0.0, z: -0.17, sits: true, role: "civilianCoat" }, over: [0, -0.08, 0.16, 0.06],
    lamps: [{ at: [-0.11, 0.17, -0.07], reach: 0.17, strength: 2.3 }, { at: [-0.1, 0.4, 0.1], reach: 0.3, strength: 0.55 }],
    halos: [[-0.12, 0.135, -0.09, 0.1]], glass: { side: 3, x: -0.02, y: 0.12, w: 0.2, h: 0.12 },
    under: [[0.0, -0.08, 0.15, 0.05], [-0.0, -0.2, 0.03, 0.03]],
    walls: [
      (p, C) => { p.box(0.0, 0.13, 0.004, 0.19, 0.1, 0.008, C.board); for (const [x, y, w, h] of [[-0.06, 0.18, 0.034, 0.036], [-0.02, 0.15, 0.03, 0.04], [0.024, 0.182, 0.036, 0.028], [0.062, 0.148, 0.028, 0.036], [-0.066, 0.142, 0.026, 0.026]]) p.box(x, y, 0.009, w, h, 0.002, C.paper);
        for (const [i, x] of [0.21, 0.29].entries()) { p.box(x, 0, 0.04, 0.074, 0.13 + 0.03 * i, 0.075, C.cabinet); for (let y = 0.02; y < 0.12 + 0.03 * i; y += 0.04) { p.box(x, y, 0.078, 0.062, 0.03, 0.003, C.cabinet, { k: 1.35 }); p.box(x, y + 0.012, 0.081, 0.02, 0.006, 0.003, C.paper, { k: 0.8 }); } }
        p.box(0.21, 0.13, 0.04, 0.05, 0.03, 0.04, C.board); p.box(-0.29, 0, 0.045, 0.1, 0.2, 0.08, C.desk, { k: 0.8 }); for (const y of [0.03, 0.09, 0.15]) { p.box(-0.29, y, 0.083, 0.084, 0.045, 0.004, C.chair); for (let i = 0; i < 6; i++) p.box(-0.322 + i * 0.0128, y, 0.087, 0.009, 0.03 + 0.004 * ((i * 3) % 4), 0.004, [C.board, C.cabinet, C.blind][i % 3]); } },
      (p, C) => { doorIn(p, C, 0.12); },
      () => {},
      (p, C) => { windowIn(p, C, -0.02, 0.12, 0.2, 0.12); for (let i = 0; i < 6; i++) p.box(-0.02, 0.225 - i * 0.013, 0.016, 0.21, 0.009, 0.004, C.blind); p.box(0.2, 0, 0.05, 0.07, 0.075, 0.07, C.board, { k: 0.85 }); p.box(0.2, 0.075, 0.05, 0.05, 0.012, 0.045, C.paper, { k: 0.8, turn: 0.2 }); },
    ],
    things(p, C) {
      p.box(0.02, 0.0005, 0.03, 0.42, 0.002, 0.3, C.rug);
      p.box(0, 0.072, -0.08, 0.32, 0.01, 0.12, C.desk, { topK: 1.25 }); for (const x of [-0.115, 0.115]) p.box(x, 0, -0.08, 0.075, 0.072, 0.105, C.desk); p.box(0, 0.012, -0.045, 0.2, 0.06, 0.008, C.desk, { k: 0.85 });
      p.box(0, 0.0, -0.215, 0.065, 0.05, 0.05, C.chair); p.box(0, 0.05, -0.235, 0.07, 0.085, 0.012, C.chair, { k: 1.3 });
      lampOn(p, C, -0.125, 0.082, -0.095); p.box(-0.02, 0.082, -0.072, 0.045, 0.003, 0.034, C.paper, { turn: 0.15 }); p.box(0.1, 0.082, -0.085, 0.04, 0.014, 0.05, C.paper, { turn: -0.12, k: 0.8 }); p.box(0.04, 0.082, -0.06, 0.03, 0.003, 0.04, C.paper, { turn: -0.3, k: 0.9 });
      p.box(-0.17, 0.05, 0.13, 0.055, 0.008, 0.055, C.chair, { turn: 0.4, k: 1.3 }); for (const [x, z] of [[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]]) p.box(-0.17 + x, 0, 0.13 + z, 0.007, 0.05, 0.007, C.chair, { k: 1.2 }); p.box(-0.192, 0.055, 0.13, 0.01, 0.075, 0.05, C.chair, { k: 1.3 });
    },
  },
  // The three things that are for sale lie on the counter, as in the window: soles, a harness, a jammer.
  market: {
    size: [0.82, 0.6, 0.3], him: { x: 0.02, z: 0.12 }, them: { x: -0.03, z: -0.165, role: "civilian" }, over: [0, -0.07, 0.25, 0.048],
    lamps: [{ at: [0, 0.31, -0.12], reach: 0.24, strength: 1.9 }, { at: [-0.25, 0.4, 0.15], reach: 0.26, strength: 0.5 }],
    halos: [[0, 0.278, -0.26, 0.17, 0]], glass: { side: 3, x: 0.1, y: 0.13, w: 0.17, h: 0.11 },
    under: [[0, -0.07, 0.25, 0.045], [0.28, 0.17, 0.05, 0.05], [-0.31, 0.16, 0.05, 0.05]],
    walls: [
      (p, C, wide) => { shelfOf(p, C, { wide: wide - 0.12, rows: [0.05, 0.105, 0.16, 0.215], n: 12 }); for (const x of [-0.355, -0.12, 0.12, 0.355]) p.box(x, 0, 0.022, 0.01, 0.262, 0.046, C.shelf, { k: 0.8 }); p.box(0, 0.268, 0.03, 0.36, 0.012, 0.022, C.lamp, { shine: true, k: 1.4 }); },
      (p, C) => { doorIn(p, C, 0.12); },
      () => {},
      (p, C) => { windowIn(p, C, 0.1, 0.13, 0.17, 0.11); shelfOf(p, C, { x: -0.14, wide: 0.2, rows: [0.08, 0.15, 0.22], n: 4, from: 3 }); },
    ],
    things(p, C) {
      p.box(0, 0, -0.07, 0.48, 0.08, 0.075, C.counter); for (const x of [-0.16, 0, 0.16]) p.box(x, 0.012, -0.031, 0.145, 0.056, 0.004, C.counter, { k: 0.72 }); p.box(0, 0.08, -0.07, 0.5, 0.01, 0.095, C.top);
      for (const z of [-0.085, -0.052]) { p.box(-0.165, 0.09, z, 0.052, 0.009, 0.021, C.soles, { k: 1.6 }); p.box(-0.18, 0.099, z, 0.02, 0.02, 0.019, C.soles, { k: 2.2, narrow: 0.85 }); }
      p.box(-0.055, 0.09, -0.056, 0.055, 0.03, 0.022, C.harness, { narrow: 0.9 }); for (const x of [-0.07, -0.04]) p.box(x, 0.092, -0.044, 0.008, 0.03, 0.004, C.counter, { k: 0.6 }); p.box(-0.055, 0.1, -0.043, 0.05, 0.006, 0.004, C.counter, { k: 0.6 });
      p.box(0.075, 0.09, -0.066, 0.055, 0.026, 0.034, C.jammer, { k: 1.5 }); for (const x of [0.056, 0.075, 0.094]) p.box(x, 0.116, -0.07, 0.004, 0.032, 0.004, C.jammer, { k: 2.4 }); p.box(0.17, 0.09, -0.08, 0.05, 0.028, 0.04, C.shelf, { narrow: 0.8 });
      for (const [x, z, s, t] of [[0.28, 0.17, 0.09, 0.2], [-0.31, 0.16, 0.085, -0.15]]) { p.box(x, 0, z, s, s * 0.75, s, C.goods[0], { turn: t }); p.box(x, s * 0.36, z, s * 1.03, 0.006, s * 1.03, C.counter, { turn: t }); } p.box(0.28, 0.0675, 0.17, 0.06, 0.045, 0.06, C.goods[2], { turn: -0.3 });
    },
  },
  // Coats to choose from, heads with wigs over them, the tall mirror, a stool to try things on.
  coverShop: {
    size: [0.8, 0.62, 0.3], him: { x: 0.06, z: 0.12 }, them: { x: -0.08, z: -0.1, role: "civilianSkirt" },
    lamps: [{ at: [-0.18, 0.2, -0.05], reach: 0.24, strength: 1.7 }, { at: [0.2, 0.36, 0.0], reach: 0.26, strength: 0.9 }],
    halos: [[-0.3, 0.168, -0.19, 0.12, 3]], glass: null,
    under: [[0.08, -0.26, 0.24, 0.03], [-0.385, 0.08, 0.008, 0.06], [0.25, 0.02, 0.03, 0.03], [-0.345, -0.19, 0.04, 0.045]],
    walls: [
      (p, C) => {
        p.box(0.08, 0.212, 0.04, 0.5, 0.008, 0.07, C.shelf); p.rod(-0.17, 0.192, 0.045, 0.003, 0.5, C.rail, { lie: true, sides: 5 });
        for (let i = 0; i < 17; i++) { const x = -0.155 + i * 0.0294, low = 0.05 + ((i * 5) % 4) * 0.011; p.box(x, low, 0.045, 0.026, 0.188 - low, 0.05, C.coats[(i * 2) % C.coats.length], { k: i % 2 ? 0.95 : 1.35, narrow: 0.62 }); }
        for (const [i, x] of [-0.12, -0.05, 0.02, 0.23].entries()) { p.box(x, 0.22, 0.042, 0.014, 0.012, 0.014, C.frame); p.rod(x, 0.231, 0.042, 0.016, 0.03, C.wigs[i % 3], { sides: 7, narrow: 0.6 }); }
        p.rod(0.12, 0.22, 0.042, 0.032, 0.005, C.wigs[0], { sides: 9, k: 2.2 }); p.rod(0.12, 0.225, 0.042, 0.019, 0.019, C.wigs[0], { sides: 9, k: 2.2, narrow: 0.85 });
      },
      (p, C) => { doorIn(p, C, 0.12); },
      () => {},
      (p, C) => { p.box(-0.08, 0.012, 0.012, 0.125, 0.235, 0.016, C.frame, { k: 1.2 }); p.sheet([-0.133, 0.022, 0.0215], [-0.027, 0.022, 0.0215], [-0.133, 0.237, 0.0215], C.mirror); p.face([[-0.125, 0.09, 0.022], [-0.125, 0.06, 0.022], [-0.035, 0.18, 0.022], [-0.035, 0.21, 0.022]], C.mirror, 1.5);
        p.box(0.19, 0, 0.055, 0.09, 0.09, 0.08, C.frame); p.box(0.19, 0.09, 0.055, 0.1, 0.007, 0.09, C.shelf); lampOn(p, C, 0.19, 0.097, 0.06); },
    ],
    things(p, C) {
      p.box(0.04, 0.0005, 0.08, 0.36, 0.002, 0.24, C.rug); p.rod(0.25, 0.048, 0.02, 0.03, 0.01, C.shelf, { sides: 9 }); for (const [x, z] of [[-0.016, -0.016], [0.016, -0.016], [0, 0.018]]) p.box(0.25 + x, 0, 0.02 + z, 0.006, 0.048, 0.006, C.frame);
      p.box(0.25, 0.058, 0.02, 0.045, 0.01, 0.034, C.coats[1], { turn: 0.5, k: 1.3 });
    },
  },
  // Nobody comes here but he: a pipe, a lamp in its cage, a box to sit on.
  cubby: {
    size: [0.5, 0.44, 0.27], him: { x: 0.0, z: 0.03, crouches: true }, them: null,
    lamps: [{ at: [0.03, 0.2, -0.14], reach: 0.17, strength: 2.0 }], halos: [[0.03, 0.198, -0.19, 0.085, 0]], glass: null,
    under: [[-0.17, -0.1, 0.03, 0.03], [0.15, -0.14, 0.035, 0.03]],
    walls: [
      (p, C, wide) => { for (const y of [0.09, 0.18]) p.box(0, y, 0.001, wide, 0.003, 0.002, C.floor); p.box(0.03, 0.185, 0.008, 0.046, 0.03, 0.016, C.pipe); p.box(0.03, 0.19, 0.018, 0.034, 0.02, 0.012, C.lamp, { shine: true, k: 1.6 }); for (const x of [0.018, 0.03, 0.042]) p.box(x, 0.187, 0.026, 0.003, 0.026, 0.003, C.pipe); p.rod(-wide / 2 + 0.01, 0.235, 0.022, 0.011, wide - 0.04, C.pipe, { lie: true }); },
      (p, C) => { doorIn(p, C, 0.08); },
      () => {},
      (p, C, wide) => { for (const y of [0.09, 0.18]) p.box(0, y, 0.001, wide, 0.003, 0.002, C.floor); p.rod(0.13, 0, 0.03, 0.017, 0.262, C.pipe); for (const y of [0.06, 0.17]) p.rod(0.13, y, 0.03, 0.021, 0.014, C.pipe, { k: 1.4 }); p.rod(0.088, 0, 0.024, 0.009, 0.262, C.pipe, { k: 0.85 }); p.rod(0.13, 0.1, 0.05, 0.02, 0.005, C.crate, { sides: 10, k: 1.3 }); },
    ],
    things(p, C) { p.box(0.15, 0, -0.14, 0.075, 0.05, 0.06, C.crate, { turn: 0.15 }); p.box(0.15, 0.05, -0.14, 0.05, 0.006, 0.045, C.cloth, { turn: 0.3 }); p.rod(-0.1, 0.0003, 0.12, 0.034, 0.002, C.wall, { sides: 10, k: 0.6 }); },
  },
};
export const ROOM_KINDS = Object.keys(ROOMS);

// The floor is darker toward the foot of whatever stands on it.
const underneath = (under) => ([x, , z]) => under.reduce((k, [cx, cz, a, b]) => { const far = Math.hypot(Math.max(0, Math.abs(x - cx) - a), Math.max(0, Math.abs(z - cz) - b)); return k * (1 - 0.5 * Math.max(0, 1 - far / 0.055)); }, 1);

// A fan that is brightest in the middle and nothing at its rim, laid on the picture as light.
function haloOf([x, y, z, r], hex, strength) {
  const position = [], color = [], c = new THREE.Color(hex).multiplyScalar(strength), N = 20, RINGS = [0, 0.25, 0.5, 0.75, 1], k = (s) => (1 - s) ** 2.2;
  for (let i = 0; i < N; i++) for (let j = 0; j < RINGS.length - 1; j++) {
    const p = (a, s) => [[Math.cos((a / N) * 2 * Math.PI) * r * s, Math.sin((a / N) * 2 * Math.PI) * r * s, 0], k(s)], q = [p(i, RINGS[j]), p(i, RINGS[j + 1]), p(i + 1, RINGS[j + 1]), p(i + 1, RINGS[j])];
    for (const n of [0, 1, 2, 0, 2, 3]) { position.push(...q[n][0]); color.push(c.r * q[n][1], c.g * q[n][1], c.b * q[n][1]); }
  }
  const mesh = meshOf({ position, color }, "halo", { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
  mesh.position.set(x, y, z);
  mesh.renderOrder = 3;
  return mesh;
}

export function buildRoom(kind, tokens) {
  const plan = ROOMS[kind], { rooms, panes } = tokens, C = { ...rooms.common, ...panes.rooms[kind], ...rooms.own[kind] }, [w, d, h] = plan.size, g = new THREE.Group();
  const people = [plan.him, plan.them].filter(Boolean).map(({ x, z }) => [x, z, 0.008, 0.008]), brushOf = (at) => brush(plan.lamps, rooms.ambient, at);
  const ground = brushOf(), foot = underneath([...plan.under, ...people]);
  ground.sheet([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [-w / 2, 0, -d / 2], C.floor, (p) => rooms.floor * foot(p));
  for (let z = -d / 2 + 0.06; z < d / 2 - 0.03; z += 0.06) ground.box(0, 0, z, w, 0.0006, 0.002, C.floor, { k: rooms.floor * 0.6 });
  // Where a wall is put away its foot stays, or the floor would hang in the dark.
  for (const [x, z, a, b] of [[0, -d / 2 - THICK / 2, w + 2 * THICK, THICK], [0, d / 2 + THICK / 2, w + 2 * THICK, THICK], [-w / 2 - THICK / 2, 0, THICK, d], [w / 2 + THICK / 2, 0, THICK, d]]) ground.box(x, -FOOT, z, a, FOOT + SILL, b, C.side, { k: 0.8 });
  g.add(meshOf(ground, "floor"));
  plan.walls.forEach((furnish, side) => {
    const p = brushOf(alongWall(side, w, d)), wide = wideOf(side, w, d), l = -wide / 2, r = wide / 2, hex = side % 2 ? C.side : C.wall;
    p.sheet([l, 0, 0], [r, 0, 0], [l, h, 0], hex, ([, y]) => 0.72 + 0.28 * Math.min(1, y / 0.08));
    p.face([[l - THICK, h, 0], [r, h, 0], [r, h, -THICK], [l - THICK, h, -THICK]], rooms.cut, 1, true);
    p.box(0, 0, 0.003, wide, 0.016, 0.006, C.trim);
    furnish(p, C, wide);
    const mesh = meshOf(p, `wall${side}`);
    if (plan.glass?.side === side) {
      const { x, y, w: gw, h: gh } = plan.glass, q = brush([], 1, alongWall(side, w, d));
      q.face([[x - gw / 2, y, 0.003], [x + gw / 2, y, 0.003], [x + gw / 2, y + gh, 0.003], [x - gw / 2, y + gh, 0.003]], "white", 1, true);
      mesh.add(meshOf(q, "glass"));
    }
    g.add(mesh);
  });
  const things = brushOf();
  plan.things(things, C);
  g.add(meshOf(things, "things"));
  for (const at of plan.halos) (g.getObjectByName(`wall${at[4]}`) ?? g).add(haloOf(at, C.lamp, rooms.halo));
  g.userData.room = kind;
  return g;
}
