// client/js/areashape.js — the built shape of a compound (BD-3; specs/12, S15): what lies on its walls, the piers
// and the ledge on them, frames at its doors, and paint on its floor.
//
// WHAT READS AS COVER HERE IS THE CRATES, AND THEY ALONE. The engine knows wall, door and crate, so everything new lies on the
// tops of walls, where nobody walks, hangs flat on a wall, or is paint. Nothing on a wall is higher than its distance from the wall's edge, so it
// hides no floor that the wall leaves in sight. Nothing shines, turns or looks anywhere (D83).

import { hash2 } from "./terrain3d.js";

export const WALL = 4, DOOR = 5, CRATE = 8;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// What lies on the long walls of each plan: warehouse, office, works, transit.
export const LONG_THINGS = ["containers", "coolers", "boiler", "belt"];
export const LONG = 3;                           // cells one of them takes

// Pure. `plain`: "x,y,dx,dy" of walls that carry a number or a panel over two cells. Returns
// { tops: [{ x, y, open: [4] }], long: [{ kind, x, y, alongX, v }], small: [{ kind, x, y, alongX, v }], piers: [{ x, y, dx, dy, end }], ledges, jambs, lines, joints, gratings, lanes }.
export function areaShape({ tiles, width: w, height: h, template = 0, id = 0 }, plain = new Set()) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : tiles[y * w + x]), v = (salt, x, y) => hash2(salt + template * 17, x + (id ?? 0) * 31, y);
  const out = { tops: [], long: [], small: [], piers: [], ledges: [], jambs: [], lines: [], joints: [], gratings: [], lanes: [] }, busy = new Set();
  // ── Long things, on straight runs of wall: one to each side of the compound, and one inside ──
  const runs = [];
  for (const alongX of [true, false]) for (let b = 0; b < (alongX ? h : w); b++) for (let a = 0, from = -1; a <= (alongX ? w : h); a++) {
    const wall = a < (alongX ? w : h) && (alongX ? at(a, b) : at(b, a)) === WALL;
    if (wall && from < 0) from = a;
    if (!wall && from >= 0) { if (a - from >= LONG + 2) runs.push({ alongX, b, from, to: a, outer: b === 0 || b === (alongX ? h : w) - 1 }); from = -1; }
  }
  const inner = runs.filter((r) => !r.outer).sort((p, q) => q.to - q.from - (p.to - p.from))[0];
  for (const r of [...runs.filter((o) => o.outer), ...(inner ? [inner] : [])]) {
    // Every eight cells of an outer wall, one inside; never on a corner.
    const room = r.to - r.from - 2 - LONG, n = r.outer ? Math.max(1, Math.floor((r.to - r.from) / 8)) : 1;
    for (let k = 0; k < n; k++) {
      const a = r.from + 1 + Math.min(room, Math.round(((k + 0.15 + 0.6 * v(0x9a1 + k, r.b, r.from)) / n) * room)), cells = Array.from({ length: LONG }, (_, i) => (r.alongX ? `${a + i},${r.b}` : `${r.b},${a + i}`));
      if (cells.some((c) => busy.has(c))) continue;
      cells.forEach((c) => busy.add(c));
      out.long.push({ kind: LONG_THINGS[template] ?? LONG_THINGS[0], x: r.alongX ? a + LONG / 2 : r.b + 0.5, y: r.alongX ? r.b + 0.5 : a + LONG / 2, alongX: r.alongX, v: v(0x9a7, r.b, a) });
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = at(x, y);
    if (t === WALL) {
      const open = SIDES.map(([dx, dy]) => at(x + dx, y + dy) !== WALL), alongX = at(x - 1, y) === WALL && at(x + 1, y) === WALL;
      out.tops.push({ x, y, open });
      if (!busy.has(`${x},${y}`)) { // At a corner or an end of a wall only what is small and flat.
        const straight = alongX || (at(x, y - 1) === WALL && at(x, y + 1) === WALL), r = straight ? v(0x9b1, x, y) : 0.75; if (r < 0.86) out.small.push({ kind: r < 0.34 ? "tray" : r < 0.56 ? "duct" : r < 0.7 ? "vents" : "hatch", x: x + 0.5, y: y + 0.5, alongX, v: v(0x9b2, x, y) }); }
      SIDES.forEach(([dx, dy], s) => {
        if (!open[s]) return;
        out.ledges.push({ x, y, dx, dy });
        // One where two cells of a wall meet, and at each end of it. A number painted over two cells keeps its wall.
        const [ax, ay] = [Math.abs(dy), Math.abs(dx)], goesOn = at(x + ax, y + ay) === WALL && at(x + ax + dx, y + ay + dy) !== WALL;
        if (!goesOn || !(plain.has(`${x},${y},${dx},${dy}`) && plain.has(`${x + ax},${y + ay},${dx},${dy}`))) out.piers.push({ x, y, dx, dy, end: 1, last: !goesOn });
        if (!(at(x - ax, y - ay) === WALL && at(x - ax + dx, y - ay + dy) !== WALL)) out.piers.push({ x, y, dx, dy, end: -1, last: true });
      });
    } else if (t === DOOR) {
      for (const [dx, dy] of SIDES) if (at(x + dx, y + dy) === WALL) out.jambs.push({ x, y, dx, dy });
    } else if (t !== CRATE) {
      // Paint round every group of crates, on the floor beside it.
      for (const [dx, dy] of SIDES) if (at(x + dx, y + dy) === CRATE) out.lines.push({ x, y, dx, dy });
    }
    // The floor is laid in slabs, half a cell deep and one long, each row half a slab on from the last. A grating here and there.
    const floorAt = (a, b) => ![WALL, CRATE].includes(at(a, b));
    if (floorAt(x, y)) {
      for (const row of [0, 1]) out.joints.push({ x: x + 0.5, y: y + row / 2, alongX: true, long: 1 }, { x: x + ((row + y * 2) % 2 ? 0.5 : 0), y: y + row / 2 + 0.25, alongX: false, long: 0.5 });
      if (t !== DOOR && v(0x9d1, x, y) < 0.12) out.gratings.push({ x: x + 0.5, y: y + 0.75, alongX: v(0x9d2, x, y) < 0.5 });
    }
    // A lane goes in from the gate as far as nothing stands in it: a broken line on both sides.
    if (t === DOOR && y === h - 1) for (const side of [0, 1]) if (at(x + (side ? 1 : -1), y) === WALL) for (let b = y - 1; b > 0 && floorAt(x, b) && floorAt(x + (side ? 1 : -1), b); b--) out.lanes.push({ x: x + side, y: b });
  }
  return out;
}

// Into the piles of area3d.js. `put(pile, shape, x, y, z, sx, sy, sz, hex, k, lean, extra)`: a "box" or a "cyl" (lying along x or z by `lean`).
export function buildAreaShape(plan, { WALL_H, P, put }) {
  const S = P.shape, on = (t, a, c) => (t.alongX ? [t.x + a, t.y + c] : [t.x + c, t.y + a]);
  const bar = (t, a, c, y, la, high, lc, hex, k = 1) => { const [x, z] = on(t, a, c); put("things", "box", x, y, z, t.alongX ? la : lc, high, t.alongX ? lc : la, hex, k); };
  const pipe = (t, a, c, y, long, r, hex, k = 1) => { const [x, z] = on(t, a, c); put("things", "cyl", x, y, z, r, long, r, hex, k, t.alongX ? "x" : "z"); };
  for (const { x, y, open } of plan.tops) {
    // Two flat plates, one on the other, back from every edge over the floor.
    const slab = (inset, y0, y1, k, deck) => { const [e, w, s, n] = open.map((o) => (o ? inset : 0)); put("walls", "box", x + 0.5 + (w - e) / 2, WALL_H + (y0 + y1) / 2, y + 0.5 + (n - s) / 2, 1 - e - w, y1 - y0, 1 - n - s, P.wallTop, k, null, deck); };
    slab(0.12, 0, 0.03, S.slab, S.deck);
  }
  for (const { x, y, dx, dy, end, last } of plan.piers) {
    const along = end * (last ? 0.5 - S.pier / 2 : 0.5), ax = Math.abs(dy), az = Math.abs(dx);
    put("things", "box", x + 0.5 + dx * (0.5 + S.pierOut / 2) + ax * along, WALL_H / 2 - 0.05, y + 0.5 + dy * (0.5 + S.pierOut / 2) + az * along, ax ? S.pier : S.pierOut, WALL_H - 0.1, az ? S.pier : S.pierOut, P.pier);
  }
  for (const { x, y, dx, dy } of plan.ledges) {
    const at = (out, up, high, k) => put("things", "box", x + 0.5 + dx * (0.5 + out / 2), up, y + 0.5 + dy * (0.5 + out / 2), dx ? out : 1, high, dy ? out : 1, P.pier, k);
    at(S.ledgeOut, WALL_H - 0.12, 0.035, 1.25); at(0.004, WALL_H - 0.16, 0.045, 0.35);
    // Joints between the plates of the wall, under everything that hangs on it.
    for (const up of [0.38, 0.74]) at(0.003, up, 0.016, 0.3);
  }
  for (const { x, y, dx, dy } of plan.jambs) for (const side of [-1, 1]) {
    const ax = Math.abs(dy), az = Math.abs(dx);
    put("things", "box", x + 0.5 + dx * 0.47 + ax * side * 0.47, WALL_H / 2, y + 0.5 + dy * 0.47 + az * side * 0.47, 0.06, WALL_H, 0.06, P.hatch, 0.8);
  }
  for (const { x, y, dx, dy } of plan.lines) put("floor", "box", x + 0.5 + dx * 0.4, 0.002, y + 0.5 + dy * 0.4, dx ? 0.028 : 1, 0.005, dy ? 0.028 : 1, P.lane);
  for (const { x, y, alongX, long } of plan.joints) put("floor", "box", x, 0.0008, y, alongX ? long : 0.016, 0.003, alongX ? 0.016 : long, P.skirting, 1.2);
  for (const t of plan.gratings) {
    const flat = (a, c, w, d, y, hex, k) => put("floor", "box", t.x + (t.alongX ? a : c), y, t.y + (t.alongX ? c : a), t.alongX ? w : d, 0.003, t.alongX ? d : w, hex, k);
    flat(0, 0, 0.42, 0.16, 0.0016, P.fixture, 1); flat(0, 0, 0.39, 0.13, 0.0026, P.skirting, 0.8); for (let i = 0; i < 7; i++) flat(-0.165 + i * 0.055, 0, 0.018, 0.13, 0.0036, P.fixture, 1.1);
  }
  for (const { x, y } of plan.lanes) put("floor", "box", x, 0.002, y + 0.5, 0.045, 0.005, 0.5, P.lane);
  const top = WALL_H + 0.03;
  for (const t of plan.small) {
    if (t.kind === "tray") { bar(t, 0, -0.14, top + 0.02, 1, 0.012, 0.16, P.fixture); for (const c of [-0.21, -0.07]) bar(t, 0, c, top + 0.035, 1, 0.03, 0.008, P.pipe, 1.4); for (const c of [-0.17, -0.13, -0.1]) pipe(t, 0, c, top + 0.036, 1, 0.012, P.pipe, 1 + c); }
    if (t.kind === "duct") { bar(t, 0, 0.08, top + 0.07, 0.9, 0.11, 0.2, P.fixture); for (const a of [-0.3, 0, 0.3]) bar(t, a, 0.08, top + 0.07, 0.02, 0.124, 0.214, P.pipe, 1.3); }
    if (t.kind === "vents") for (const a of [-0.2, 0.05, 0.27]) { const [x, z] = on(t, a, 0); put("things", "cyl", x, top + 0.07, z, 0.045, 0.14, 0.045, P.fixture); put("things", "cyl", x, top + 0.145, z, 0.065, 0.02, 0.065, P.cap, 0.6); }
    if (t.kind === "hatch") { bar(t, 0, 0, top + 0.02, 0.36, 0.04, 0.36, P.fixture); bar(t, 0, 0, top + 0.043, 0.28, 0.008, 0.28, P.skirting); }
  }
  for (const t of plan.long) {
    if (t.kind === "containers") for (const [i, a] of [-0.98, 0, 0.98].entries()) {
      // Steel boxes in steel's colours: what is brown here is a crate, and cover.
      const hex = [P.fixture, P.sheet, P.pier][Math.floor(t.v * 7 + i) % 3];
      bar(t, a, 0, top + 0.12, 0.9, 0.2, 0.38, hex); for (let k = 0; k < 7; k++) bar(t, a - 0.39 + k * 0.13, 0, top + 0.12, 0.02, 0.206, 0.392, hex, 0.62); bar(t, a, 0, top + 0.224, 0.92, 0.014, 0.4, P.cap, 0.7);
    }
    if (t.kind === "coolers") for (const a of [-1.05, -0.35, 0.35, 1.05]) {
      bar(t, a, 0, top + 0.1, 0.6, 0.18, 0.46, P.fixture); bar(t, a, 0, top + 0.02, 0.64, 0.03, 0.5, P.skirting);
      const [x, z] = on(t, a, 0); put("things", "cyl", x, top + 0.195, z, 0.17, 0.014, 0.17, P.skirting); put("things", "cyl", x, top + 0.205, z, 0.05, 0.016, 0.05, P.cap, 0.7); bar(t, a, 0, top + 0.206, 0.33, 0.006, 0.02, P.cap, 0.7); bar(t, a, 0, top + 0.206, 0.02, 0.006, 0.33, P.cap, 0.7);
      for (let k = 0; k < 4; k++) bar(t, a, 0.232, top + 0.05 + k * 0.035, 0.5, 0.01, 0.006, P.skirting);
    }
    if (t.kind === "boiler") {
      pipe(t, 0, 0, top + 0.18, 2.2, 0.175, P.fixture); for (const a of [-1.06, -0.55, 0, 0.55, 1.06]) pipe(t, a, 0, top + 0.18, 0.05, 0.186, P.cap, 0.62);
      for (const a of [-0.8, -0.27, 0.27, 0.8]) bar(t, a, 0, top + 0.05, 0.08, 0.1, 0.36, P.skirting);
      pipe(t, 0, 0.27, top + 0.06, 2.9, 0.028, P.pipe, 1.5); pipe(t, 0, -0.27, top + 0.06, 2.9, 0.028, P.pipe, 1.5);
      for (const a of [-0.3, 0.4]) { const [x, z] = on(t, a, 0); put("things", "cyl", x, top + 0.375, z, 0.03, 0.05, 0.03, P.pipe, 1.6); }
    }
    if (t.kind === "belt") {
      for (const c of [-0.17, 0.17]) bar(t, 0, c, top + 0.14, 2.9, 0.05, 0.02, P.cap, 0.62);
      for (let i = 0; i < 15; i++) pipeAcross(t, -1.35 + i * 0.193, top + 0.145);
      for (const a of [-1.3, -0.45, 0.45, 1.3]) for (const c of [-0.17, 0.17]) bar(t, a, c, top + 0.06, 0.03, 0.12, 0.03, P.skirting);
      for (const [a, s] of [[-0.9, 0.2], [-0.2, 0.15], [0.75, 0.22]]) bar(t, a + t.v * 0.2, 0, top + 0.165 + s * 0.35, s, s * 0.7, s, P.sheet, 1.2);
    }
  }
  function pipeAcross(t, a, y) { const [x, z] = on(t, a, 0); put("things", "cyl", x, y, z, 0.022, 0.32, 0.022, P.fixture, 1.2, t.alongX ? "z" : "x"); }
}
