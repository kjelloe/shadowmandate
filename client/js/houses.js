// client/js/houses.js — which houses a city builds (CV-2; specs/14, D103, S15).
//
// A block is laid out as one of a few FORMS: a row of equal houses, a long house, a great hall with its frame outside, a closed
// court, terraces that step back, or a broad foot with towers of a shape of their own (TOWERS). Which of them, and what stands on top, is the habit of the city for that
// kind of district (tokens.city.houses, drawn by citylook.js from the seed). Without a habit a block is carved as it always was.
//
// THE RULES. A house keeps to its cells; the drawn mass is the engine's. A roof with a shape of its own takes the place of a storey, so
// no front is higher than the highest of its district. A frame stands on the strip before a street that nobody walks on, and nowhere else.
// Nothing here is a passage, and nothing looks like one: houses of a row differ by their roofs and stand wall to wall.

// It is asked by terrain3d.js, dressing.js and cutaway.js and asks nobody; what is drawn of it is in housetops.js.

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const choose = (shares, v) => {
  const all = Object.entries(shares), whole = all.reduce((s, [, n]) => s + n, 0);
  let sum = 0;
  for (const [name, n] of all) if (v * whole < (sum += n)) return name;
  return all.at(-1)?.[0] ?? null;
};
const rowMajor = (a, b) => a[1] - b[1] || a[0] - b[0];

// ── How a block is laid out ────────────────────────────────────────────────

// Stretches of a block's edge along one street, longest first: { cells, dir }. A block without a street has none.
function frontRuns(cells, road) {
  const out = [];
  for (const [dx, dy] of FACES) {
    const on = new Map(cells.filter(([x, y]) => road(x + dx, y + dy)).map((c) => [c.join(), c])), step = dx ? [0, 1] : [1, 0];
    for (const [x, y] of on.values()) {
      if (on.has(`${x - step[0]},${y - step[1]}`)) continue;
      const run = [];
      for (let c = [x, y]; on.has(c.join()); c = [c[0] + step[0], c[1] + step[1]]) run.push(c);
      out.push({ cells: run, dir: [dx, dy] });
    }
  }
  return out.sort((a, b) => b.cells.length - a.cells.length || rowMajor(a.cells[0], b.cells[0]));
}
// The largest rectangle in a block that a hall may have, no longer than `most`: its cells, or null.
export function hallGround(cells, { least, most, cells: whole }) {
  const has = new Set(cells.map((c) => c.join()));
  let best = null;
  for (const [x, y] of cells) for (let h = 1, wide = most[0]; h <= most[0] && has.has(`${x},${y + h - 1}`); h++) {
    let w = 0;
    while (w < wide && has.has(`${x + w},${y + h - 1}`)) w++;
    wide = w;
    const use = h > most[1] ? Math.min(w, most[1]) : w, [short, long] = [Math.min(use, h), Math.max(use, h)];
    if (short < least[1] || long < least[0] || use * h < whole || use * h <= (best ? best.w * best.h : 0)) continue;
    best = { x, y, w: use, h };
  }
  if (!best) return null;
  return cells.filter(([x, y]) => x >= best.x && x < best.x + best.w && y >= best.y && y < best.y + best.h);
}

// The lots of one block: [{ cells, form, like, axis, top, dir, ring }]. `like`: the cell whose dice a whole row shares. `own`: the city's
// habit for this kind. `carve(cells)`: how what is left over is cut up. Returns null where the block is to be as it always was.
export function layOut({ cells, anchor }, own, { road, hash, carve }) {
  const roll = (salt) => hash(salt, ...anchor), left = new Map(cells.map((c) => [c.join(), c])), lots = [];
  const ground = own.forms.hall ? hallGround(cells, own.hall) : null, runs = frontRuns(cells, road), whole = cells.length >= 9;
  const can = { hall: ground, row: runs.length, long: runs.length, court: whole, terrace: whole, towers: whole && cells.some(([x, y]) => FACES.every(([dx, dy]) => !road(x + dx, y + dy))), lots: true };
  const form = choose(Object.fromEntries(Object.entries(own.forms).filter(([name]) => can[name])), roll(0xc201)) ?? own.small ?? "lots";
  const take = (list, more) => { list.sort(rowMajor); for (const c of list) left.delete(c.join()); lots.push({ cells: list, like: list[0], ...more }); };

  if (["court", "terrace", "towers"].includes(form)) {
    // How far each cell is from a street, or from the edge of the block where no street is near.
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), box = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], alongX = box[1] - box[0] >= box[3] - box[2];
    const ring = new Map(cells.map(([x, y]) => [`${x},${y}`, 1 + Math.min(x - box[0], box[1] - x, y - box[2], box[3] - y)]));
    for (const { cells: run } of runs) for (const c of run) ring.set(c.join(), 1);
    const deepest = Math.max(...ring.values());
    // A large block is two houses of one kind, each with a door of its own.
    const middle = alongX ? (box[0] + box[1] + 1) / 2 : (box[2] + box[3] + 1) / 2, side = (c) => (cells.length > 24 && (alongX ? c[0] : c[1]) >= middle ? 1 : 0);
    for (const s of [0, 1]) { const list = cells.filter((c) => side(c) === s); if (list.length) take(list, { form, like: anchor, ring, deepest, ...(form === "towers" && { spots: spotsOf(list.filter((c) => ring.get(c.join()) > 1), ring, own.tower, alongX, roll(0xc203 + s)) }) }); }
    return lots;
  }
  if (form === "hall") take(ground, { form, top: own.hall.top, axis: axisOf(ground) });
  // What the hall leaves is built as the city's small houses are.
  const rest = form === "hall" ? own.small ?? "lots" : form;
  if (rest === "row" || rest === "long") for (const { dir: [dx, dy] } of runs) {
    // What an earlier side has left of this one, piece by piece.
    const want = own[rest];
    for (const run of frontRuns([...left.values()], road).filter((r) => r.dir[0] === dx && r.dir[1] === dy)) {
      const deep = (c) => { let n = 1; while (n < want.deep && left.has(`${c[0] - dx * n},${c[1] - dy * n}`)) n++; return n; }, across = dx ? "x" : "z", along = dx ? "z" : "x";
      const house = (part, n) => part.flatMap((c) => Array.from({ length: n }, (_, i) => [c[0] - dx * i, c[1] - dy * i]));
      if (rest === "long") {
        if (run.cells.length < want.least) continue;
        take(house(run.cells, Math.min(...run.cells.map(deep))), { form: "long", top: want.top, axis: along, dir: [dx, dy] });
        continue;
      }
      // Equal houses side by side, all as deep as the shallowest has room for.
      const count = Math.floor(run.cells.length / want.unit), n = Math.min(...run.cells.map(deep)), like = run.cells[0];
      if (count < 2) continue;
      for (let i = 0; i < count; i++) take(house(run.cells.slice(i * want.unit, (i + 1) * want.unit), n), { form: "row", top: want.top, axis: across, like, dir: [dx, dy] });
    }
  }
  if (left.size) for (const part of carve([...left.values()].sort(rowMajor))) lots.push({ cells: part, like: part[0], form: "lots", pool: own.pool, behind: form !== "lots" });
  return lots;
}
const axisOf = (cells) => { const w = new Set(cells.map((c) => c[0])).size, d = new Set(cells.map((c) => c[1])).size; return w >= d ? "x" : "z"; };

// How many storeys a cell of such a lot has. `roll`: the lot's own; `ranges`: the district's; `rise`: the city's.
export function storeysOf(lot, x, y, { ranges, rise, roll, most, cap, frontMost, front, foot }) {
  const [lo, hi] = ranges.front, asked = lo + roll * (hi - lo), risen = Math.min(Math.round(asked * rise), Math.max(frontMost, Math.round(asked)), hi), even = Math.max(2, risen);
  const back = Math.min(most, Math.max(3, Math.round(ranges.back[1] * rise))), d = lot.ring?.get(`${x},${y}`) ?? 1, low = Math.max(2, Math.min(lo, even));
  // A shape on the roof stands in place of the uppermost storey of the highest front that hides nobody in the middle of a street. In a kind of
  // low houses that leaves three, which the front of a site beside it needs.
  if (cap) return Math.max(2, Math.min(even, Math.max(hi, frontMost) - 1));
  switch (lot.form) {
    // A closed wall and a row of ends are long: at the lower height they hide no more street than separate houses did.
    case "court": return front || d === 1 ? low : lot.deepest >= 3 && d === lot.deepest ? back : Math.max(1, low - 2);
    case "terrace": return front ? low : Math.min(back, low + (d - 1) * (back > 4 ? 2 : 1));
    // Behind the fronts the foot rises, by a storey or two to a ring, and is level under a tower.
    case "towers": return front || d === 1 ? low : Math.min(most, Math.max(low, Math.round(foot.storeys[lot.spots.some((s) => s.cells.some((c) => c[0] === x && c[1] === y)) ? 0 : Math.min(d - 2, foot.storeys.length - 1)] * rise)));
    case "hall": return hi;
    default: return even;
  }
}

// ── Towers ─────────────────────────────────────────────────────────────────

// Where the towers of one house stand, on cells that touch no street: [{ cells, axis, nth }]. `inner`: its cells away from the streets.
//   square: two by two cells; slab: a run of cells; twin: two cells with one between them, or side by side; single: one cell.
// The first stands as near to a street as may be, or nobody down there would see it (`behind`: as far from it, where it would hide too much); up to `count` more keep a cell away from each other.
function spotsOf(inner, ring, { spot, count = 1, behind = false }, alongX, roll) {
  const has = new Set(inner.map((c) => c.join())), out = [], [ax, ay] = alongX ? [1, 0] : [0, 1];
  const near = (list) => (behind ? -1 : 1) * list.reduce((s, c) => s + ring.get(c.join()), 0) / list.length;
  const best = (offs) => {
    const all = inner.map(([x, y]) => offs.map(([dx, dy]) => [x + dx, y + dy])).filter((s) => s.every((c) => has.has(c.join()))), least = Math.min(...all.map(near)), top = all.filter((s) => near(s) < least + 1e-9);
    return top.length ? top[Math.floor(roll * top.length) % top.length] : null;
  };
  const shapes = { square: [[[0, 0], [1, 0], [0, 1], [1, 1]]], slab: [4, 3, 2].flatMap((n) => [[ay, ax], [ax, ay]].map(([dx, dy]) => Array.from({ length: n }, (_, i) => [dx * i, dy * i]))), twin: [2, 1].flatMap((far) => [[ax, ay], [ay, ax]].map(([dx, dy]) => [[0, 0], [dx * far, dy * far]])), single: [] }[spot];
  for (let nth = 0; nth < count; nth++) {
    const cells = [...shapes, [[0, 0]]].reduce((got, offs) => got ?? best(offs), null);
    if (!cells) break;
    const axis = cells.length > 1 && cells[1][1] !== cells[0][1] ? "z" : "x";
    if (spot === "twin") out.push(...cells.map((c) => ({ cells: [c], axis, nth }))); else out.push({ cells, axis, nth });
    for (const [x, y] of cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) has.delete(`${x + dx},${y + dy}`);
  }
  return out;
}
// The pieces a tower is built of, from below: { x0, x1, z0, z1, up, storeys, cut }. `up`: storeys below it. A corner `cut` off makes eight walls of
// four. `storeys`: how many it has over the foot of the house.
const TOWERS = {
  // Each step a third narrower than the one below it.
  steps: ({ wide, storeys: n }) => { const a = Math.max(1, Math.round(n * 0.4)), b = Math.max(1, Math.round((n - a) * 0.55)); return [[wide, a], [wide * 0.68, b], [wide * 0.38, n - a - b]]; },
  slab: ({ long, storeys: n }) => [[[long, 0.56], n]],
  // The uppermost storey is a lantern on a flat roof.
  twin: ({ storeys: n }) => [[0.74, n - 1], [0.46, 1]],
  many: ({ wide, storeys: n }) => [[wide * 0.9, n - 1, 0.29], [wide * 0.56, 1, 0.29]],
  drum: ({ wide, storeys: n }) => [[wide, n, 0.29]],
  round: ({ wide, storeys: n }) => [[wide, n, 0.29]],
  clock: ({ storeys: n }) => [[0.66, n]],
};
export function towerPieces({ cells, axis }, shape, storeys) {
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1], [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const wide = Math.min(x1 - x0, z1 - z0) * 0.86, out = [];
  let up = 0;
  for (const [size, n, cut = 0] of TOWERS[shape]({ wide, long: Math.max(x1 - x0, z1 - z0) - 0.2, storeys })) {
    if (n < 1) continue;
    const [w, d] = Array.isArray(size) ? (axis === "z" ? [size[1], size[0]] : size) : [size, size];
    out.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, up, storeys: n, cut: cut * w });
    up += n;
  }
  return out;
}
// The walls of a box, or of one with its corners cut off: [[from, to, normal]], left to right seen from outside.
export function wallsOf({ x0, x1, z0, z1, cut = 0 }) {
  const c = cut, r = Math.SQRT1_2;
  const all = [[[x1, z1 - c], [x1, z0 + c], [1, 0]], [[x0, z0 + c], [x0, z1 - c], [-1, 0]], [[x0 + c, z1], [x1 - c, z1], [0, 1]], [[x1 - c, z0], [x0 + c, z0], [0, -1]]];
  return c ? [...all, [[x1 - c, z1], [x1, z1 - c], [r, r]], [[x1, z0 + c], [x1 - c, z0], [r, -r]], [[x0 + c, z0], [x0, z0 + c], [-r, -r]], [[x0, z1 - c], [x0 + c, z1], [-r, r]]] : all;
}
// The cells a box stands on: its own, or all of a tower's.
export const cellsUnder = (b) => b.cells ?? [[b.x, b.y]];

// ── The shapes on top ──────────────────────────────────────────────────────

const ARCH = Array.from({ length: 7 }, (_, i) => [i / 6, 4 * (i / 6) * (1 - i / 6)]);
// Across a house from 0 to 1, and how high, 0 to 1.
export const TOPS = {
  gable: [[0, 0], [0.485, 1], [0.515, 1], [1, 0]],
  saw: [[0, 0], [0.8, 1], [0.86, 1], [1, 0]],
  vault: ARCH,
  monitor: [[0, 0], [0.32, 0.4], [0.32, 1], [0.68, 1], [0.68, 0.4], [1, 0]],
};
export const lineOf = ({ shape, turned }) => (turned ? TOPS[shape].map(([s, t]) => [1 - s, t]).reverse() : TOPS[shape]);
export const highAt = (cap, s) => {
  const line = lineOf(cap);
  for (let i = 0; i + 1 < line.length; i++) { const [[a, p], [b, q]] = [line[i], line[i + 1]]; if (s <= b && b > a) return p + ((q - p) * (s - a)) / (b - a); }
  return 0;
};
// What stands on a tower is the same from all sides; as boxes: [share of its width, from, to of its rise]. The masts of a crown hide nothing.
export const ROUND = { dome: [[0.86, 0, 0.45], [0.55, 0.45, 0.85], [0.12, 0.85, 1]], spire: [[0.75, 0, 0.35], [0.4, 0.35, 0.8]], crown: [] };
// What stands between him and the camera takes the shape on the roof with it (cutaway.js): boxes over one cell, four to its width.
export function capBoxes(b) {
  if (ROUND[b.cap.shape]) return ROUND[b.cap.shape].map(([share, from, to]) => { const { x0, x1, z0, z1, y, rise } = b.cap, w = ((x1 - x0) * share) / 2, d = ((z1 - z0) * share) / 2; return { x0: (x0 + x1) / 2 - w, x1: (x0 + x1) / 2 + w, z0: (z0 + z1) / 2 - d, z1: (z0 + z1) / 2 + d, lift: y + from * rise, h: (to - from) * rise }; });
  const { cap } = b, X = cap.axis === "x", [lo, hi, from, to] = X ? [cap.z0, cap.z1, b.z0, b.z1] : [cap.x0, cap.x1, b.x0, b.x1], out = [], wide = (to - from) / 4;
  for (let i = 0; i < 4; i++) {
    const a = from + i * wide, h = cap.rise * highAt(cap, (a + wide / 2 - lo) / (hi - lo));
    if (h > 0.01) out.push(X ? { x0: b.x0, x1: b.x1, z0: a, z1: a + wide, lift: cap.y, h } : { x0: a, x1: a + wide, z0: b.z0, z1: b.z1, lift: cap.y, h });
  }
  return out;
}

// ── The frame of a great hall ──────────────────────────────────────────────

// Where its frames stand: a line at every cell along the hall, and at both ends. `hall`: { x0, x1, z0, z1, y, axis, cells }.
export function frameLines(hall, { half }) {
  const [a, b] = hall.axis === "x" ? [hall.x0, hall.x1] : [hall.z0, hall.z1], lines = [a + half + 0.012];
  for (let l = Math.ceil(a + 0.3); l < b - 0.3; l++) lines.push(l);
  return [...lines, b - half - 0.012];
}
// The posts of all halls: { hall, line, end, x, z, nx, nz }. Only where the wall stands back from a street over the whole width of a post, and nothing hangs there.
// `hung`: relief.js's hungOn. `half` of a post's width, `out` before the wall.
export function postPlan(halls, { road, hung }, cfg) {
  const out = [];
  for (const hall of halls) for (const line of frameLines(hall, cfg)) for (const end of [0, 1]) {
    const X = hall.axis === "x", n = end ? 1 : -1, wall = X ? (end ? hall.z1 : hall.z0) : (end ? hall.x1 : hall.x0), across = Math.floor(wall - n * 0.1), cells = [...new Set([Math.floor(line - cfg.half), Math.floor(line + cfg.half)])];
    if (!cells.every((c) => (X ? road(c, across + n) : road(across + n, c)))) continue;
    const side = X ? (end ? 2 : 3) : (end ? 0 : 1);
    if (cells.some((c) => (hung.get(X ? `${side},${c},${across}` : `${side},${across},${c}`) ?? []).some((t) => t.from < line + cfg.half + 0.01 && t.to > line - cfg.half - 0.01))) continue;
    out.push({ hall, line, end, half: cfg.half, x: X ? line : wall, z: X ? wall : line, nx: X ? 0 : n, nz: X ? n : 0 });
  }
  return out;
}
// The ground on the roof that the frames of a hall take, for roofroom.js.
export const frameGround = (hall, cfg) => frameLines(hall, cfg).map((l) => (hall.axis === "x" ? { kind: "frame", x0: l - cfg.half, x1: l + cfg.half, z0: hall.z0, z1: hall.z1 } : { kind: "frame", x0: hall.x0, x1: hall.x1, z0: l - cfg.half, z1: l + cfg.half }));

// ── What stands out from a wall (fronts.js) ────────────────────────────────

// How far a line of sight climbs while it comes one cell nearer to a wall: the camera looks down at 45 degrees along the diagonal.
export const SLOPE = Math.SQRT2;
// The room such a piece takes on its wall: half its width, from, to. What stands out hides as much of the wall under it as it stands out.
export const roomOf = (t) => [t.wide / 2 - 0.0005, t.kind ? 0 : t.y0 - SLOPE * t.by, t.kind ? t.high : t.top ?? t.y1 + (t.thin ? 0.004 : 0.02)];
