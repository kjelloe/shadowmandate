// client/js/relief.js — the built shape of houses (BD-1, BD-2; specs/12, S15): bands and ridges on
// their roofs, and eaves, ledges, courses and piers on their walls.
//
// Everything here is poured into the mesh of the houses themselves (`addRelief`), behind its other
// triangles. So it costs no draw call, it opens with its house round the operative because it IS the
// house, and the lowest level of quality leaves it out by drawing fewer triangles of the same mesh.
//
// THREE RULES. Nothing on a roof is higher than its distance from the edge, so under a camera at 45
// degrees it covers its own roof and no street. Nothing stands further out than `eaves.out`, over ground nobody
// walks on. Piers and ledges give way to whatever hangs on a wall: windows, doors, signs, balconies.

import * as THREE from "three";
import { hash2 } from "./terrain3d.js";
import { CHUNK } from "./bake.js";
import { roomOf } from "./houses.js";

export const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EAST = 0, WEST = 1, SOUTH = 2, NORTH = 3;
// Which two sides lie at the ends of a side: the one toward lower numbers first.
const ENDS = [[NORTH, SOUTH], [NORTH, SOUTH], [WEST, EAST], [WEST, EAST]];
const LEVEL = 0.03;                      // two roofs nearer in height than this are one

// How a surface that lies flat or leans is drawn (citylook.js), one number to a corner: a kind, and behind the
// point the distance from joint to joint. 0 is felt, as roofs without a plan of their own have it.
export const DECK = { felt: 0, plain: 1, plates: 2, alongX: 3, alongZ: 4, edge: 5, glass: 6, quiet: 7, longX: 8, longZ: 9, gable: 10 };

const choose = (table, v) => {
  let sum = 0;
  const all = Object.entries(table), whole = all.reduce((s, [, share]) => s + share, 0);
  for (const [kind, share] of all) if (v * whole < (sum += share)) return kind;
  return all.at(-1)[0];
};
const pick = (list, v) => list[Math.floor(v * list.length) % list.length];

// What lies on the flat of a roof, as a number for the shader: hard square plates (works), quiet ones, or long ones laid
// like planks one way or the other; [form, how wide].
const coverOf = ([form, wide], v) => ({ hard: DECK.plates, quiet: DECK.quiet, long: v < 0.5 ? DECK.longX : DECK.longZ })[form] + wide;

// What every house has on its roof. `cfg`: tokens.terrain.relief. A house is a lot; cells of it at one height share a roof.
// `at(b)`: { kind, axis, pitch, high, joint, broad, sides, inset }, of a cell's own box. `sides`: "join" (the roof goes on), "wall" (a higher
// house), "edge" (it ends) or "party" (another house of the same height). `inset`: what the band takes of each side.
export function roofPlan(instances, size, seed, cfg) {
  const base = new Map(), lots = new Map(), known = new Map();
  for (const b of instances) {
    if (b.sub) continue;
    base.set(b.y * size + b.x, b);
    if (!lots.has(b.lot)) lots.set(b.lot, []);
    lots.get(b.lot).push(b);
  }
  const next = (b, side) => { const x = b.x + FACES[side][0]; return x < 0 || x >= size ? undefined : base.get((b.y + FACES[side][1]) * size + x); };
  const sideOf = (b, side) => {
    const n = next(b, side);
    if (!n || n.h < b.h - LEVEL) return "edge";
    if (n.h > b.h + LEVEL) return "wall";
    return n.lot === b.lot ? "join" : "party";
  };
  const houses = new Map();
  const house = (b) => {
    if (houses.has(b.lot)) return houses.get(b.lot);
    const cells = lots.get(b.lot), v = (salt) => hash2(seed ^ salt, b.like ?? b.lot, 0), table = cfg.roofs[b.style] ?? cfg.roofs.commercial;
    const wide = Math.max(...cells.map((c) => c.x)) - Math.min(...cells.map((c) => c.x)), deep = Math.max(...cells.map((c) => c.y)) - Math.min(...cells.map((c) => c.y));
    const kind = b.cap ? "cap" : b.hall ? "plates" : choose(table, v(0x7101));
    const made = { kind, axis: wide === deep ? (v(0x7102) < 0.5 ? "x" : "z") : wide > deep ? "x" : "z", pitch: pick(cfg.ridge.pitch, v(0x7103)), high: pick(cfg.ridge.high, v(0x7104)),
      cover: coverOf(pick(cfg.covers[b.style] ?? cfg.covers.commercial, v(0x7105)), v(0x7108)), band: kind === "broad" ? cfg.band.broad : cfg.band.narrow, rib: pick(cfg.band.rib, v(0x7106)), way: v(0x7107) < 0.5 ? 1 : -1 };
    houses.set(b.lot, made);
    return made;
  };
  return {
    base, next, sideOf, house,
    at(b) {
      // A tower on a roof has a small flat roof of its own.
      if (b.sub) { const h = house(base.get(b.y * size + b.x)); return { ...h, kind: "plates", band: cfg.band.narrow, sides: Array(4).fill("edge"), inset: Array(4).fill(cfg.band.narrow.at(-1)[0]) }; }
      const key = b.y * size + b.x;
      if (!known.has(key)) {
        const h = house(b), sides = [0, 1, 2, 3].map((s) => sideOf(b, s)), width = h.band.at(-1)[0];
        known.set(key, { ...h, sides, inset: sides.map((s) => (!b.cap && (s === "edge" || s === "party") ? width : 0)) });
      }
      return known.get(key);
    },
  };
}
export const RIDGED = new Set(["ridges", "teeth"]);
// How far a roof of this kind stands over the height of its house where things are put on it. `pads`: cells that are left flat.
export const deckOver = (roof, b, size, pads) => (RIDGED.has(roof.kind) && !b.sub && !pads.has(b.y * size + b.x) ? roof.high : 0);

// A surface with its corners the right way round for whoever looks from `out`.
export function quadTo(put) {
  return (a, b, c, d, out, shade, deck = DECK.plain) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const long = Math.hypot(nx, ny, nz);
    if (long < 1e-9) return;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? -1 : 1;
    nx *= flip / long; ny *= flip / long; nz *= flip / long;
    put(flip > 0 ? [a, b, c, d] : [a, d, c, b], [nx, ny, nz], shade, deck);
  };
}

// The relief of one roof cell. `put(corners, normal, shade, deck)`: shade multiplies the wall's own colour.
export function roofRelief(b, plan, { size, pads }, cfg, put) {
  if (b.cap || b.cut) return;              // housetops.js has built it
  const roof = plan.at(b), quad = quadTo(put), top = (b.lift ?? 0) + b.h, limit = [b.x1, b.x0, b.z1, b.z0], S = cfg.shades;
  const banded = (s) => roof.inset[s] > 0;
  // ── The band along every edge ──
  // `line`: [[in from the edge, over the roof]], from the edge inwards. Round a corner it is cut at 45 degrees, inwards or outwards.
  const along = (side, line, shades, decks) => {
    const [dx, dz] = FACES[side], ends = ENDS[side].map((e, i) => {
      const n = roof.sides[e] === "join" ? plan.next(b, e) : null, goesOn = n && plan.at(n).inset[side] > 0;
      return { at: dx ? (i ? b.z1 : b.z0) : (i ? b.x1 : b.x0), way: i ? 1 : -1, turn: banded(e) ? -1 : n && !goesOn && plan.at(n).sides[side] === "join" ? 1 : 0 };
    });
    const point = ([off, up], e) => { const l = e.at + e.way * e.turn * off, w = limit[side] - (dx + dz) * off; return dx ? [w, top + up, l] : [l, top + up, w]; };
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]], rise = q[1] - p[1], run = q[0] - p[0];
      quad(point(p, ends[0]), point(p, ends[1]), point(q, ends[1]), point(q, ends[0]), [dx * rise, run, dz * rise], shades[i], decks[i]);
    }
  };
  const leaning = (side) => (roof.rib ? (FACES[side][0] ? DECK.alongX : DECK.alongZ) + roof.rib : DECK.plain);
  for (const side of [0, 1, 2, 3]) if (banded(side)) along(side, roof.band, [S.slope, S.edge, S.inner], [leaning(side), DECK.edge, DECK.plain]);

  const x0 = b.x0 + roof.inset[WEST], x1 = b.x1 - roof.inset[EAST], z0 = b.z0 + roof.inset[NORTH], z1 = b.z1 - roof.inset[SOUTH];
  const reach = [roof.sides[EAST] === "join" ? b.x + 1 : x1, roof.sides[WEST] === "join" ? b.x : x0, roof.sides[SOUTH] === "join" ? b.y + 1 : z1, roof.sides[NORTH] === "join" ? b.y : z0];
  // ── A second, lower frame round a sunk middle ──
  if (roof.kind === "frame") {
    const { from, wide, high } = cfg.frame, room = (s0, s1, w) => w - (banded(s0) ? from + wide : 0) - (banded(s1) ? from + wide : 0) > 0.12;
    if (room(EAST, WEST, b.x1 - b.x0) && room(SOUTH, NORTH, b.z1 - b.z0)) {
      for (const side of [0, 1, 2, 3]) if (banded(side)) along(side, [[from, 0], [from, high], [from + wide, high], [from + wide, 0]], [S.outer, S.edge, S.inner], [DECK.plain, DECK.edge, DECK.plain]);
      const m = (s) => (banded(s) ? from + wide : 0), y = top + 0.002, [ax, bx, az, bz] = [m(WEST) ? b.x0 + m(WEST) : reach[1], m(EAST) ? b.x1 - m(EAST) : reach[0], m(NORTH) ? b.z0 + m(NORTH) : reach[3], m(SOUTH) ? b.z1 - m(SOUTH) : reach[2]];
      quad([ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az], [0, 1, 0], S.sunk, roof.cover);
    }
  }
  // ── A flat roof has its own covering; under ridges nobody would see it ──
  if (!deckOver(roof, b, size, pads)) {
    const y = top + 0.0015, m = (s, i, w) => (banded(s) ? w : reach[i]);
    // A dark line where the band meets the roof.
    if (cfg.line) { const w = roof.band.at(-1)[0]; for (const side of [0, 1, 2, 3]) if (banded(side)) along(side, [[w, 0.0022], [w + cfg.line.wide, 0.0022]], [cfg.line.shade], [DECK.edge + 0.5]); }
    quad([m(WEST, 1, x0), y, m(SOUTH, 2, z1)], [m(EAST, 0, x1), y, m(SOUTH, 2, z1)], [m(EAST, 0, x1), y, m(NORTH, 3, z0)], [m(WEST, 1, x0), y, m(NORTH, 3, z0)], [0, 1, 0], S.deck, roof.cover);
    return;
  }
  // ── Ridges, or teeth with glass on their steep side, along the whole house ──
  const { pitch, high, axis, kind, way } = roof, ridge = cfg.ridge, X = axis === "x";
  const [from, to] = X ? [reach[3], reach[2]] : [reach[1], reach[0]], [start, end] = X ? [reach[1], reach[0]] : [reach[3], reach[2]];
  const p = (l, y, c) => (X ? [l, top + y, c] : [c, top + y, l]), up = (c) => (X ? [0, 0.2, c] : [c, 0.2, 0]);
  // Where one ridge is highest, as a share of the pitch, and its flat upper edge.
  const peak = kind === "teeth" ? (way > 0 ? 0.8 : 0.2) : 0.5, flat = ridge.edge / 2 / pitch;
  const height = (c) => { const s = c / pitch - Math.floor(c / pitch + 1e-9); return s < peak - flat ? (high * s) / (peak - flat) : s > peak + flat ? (high * (1 - s)) / (1 - peak - flat) : high; };
  const cuts = [from];
  for (let i = Math.floor(from / pitch) - 1; i * pitch < to; i++) for (const s of [0, peak - flat, peak + flat]) { const c = (i + s) * pitch; if (c > from + 1e-4 && c < to - 1e-4) cuts.push(c); }
  cuts.push(to);
  const other = (e) => { const n = roof.sides[e] === "join" ? plan.next(b, e) : null; if (!n || !deckOver(plan.at(n), n, size, pads)) return false;
    const r = plan.at(n); return X ? (r.inset[NORTH] > 0) === banded(NORTH) && (r.inset[SOUTH] > 0) === banded(SOUTH) : (r.inset[WEST] > 0) === banded(WEST) && (r.inset[EAST] > 0) === banded(EAST); };
  const [startSide, endSide] = X ? [WEST, EAST] : [NORTH, SOUTH], open = [other(startSide), other(endSide)].map((on) => !on);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [c0, c1] = [cuts[i], cuts[i + 1]], h0 = height(c0 + 1e-6), h1 = height(c1 - 1e-6), level = Math.abs(h1 - h0) < 1e-6 && h0 > high - 1e-6;
    const steep = kind === "teeth" && Math.abs(h1 - h0) / (c1 - c0) > (high / pitch) * 2;
    quad(p(start, h0, c0), p(end, h0, c0), p(end, h1, c1), p(start, h1, c1), level ? [0, 1, 0] : up(h0 - h1), level ? S.edge : steep ? S.glass : S.ridge, level ? DECK.edge : steep ? DECK.glass : (X ? DECK.alongX : DECK.alongZ) + ridge.rib);
    open.forEach((on, k) => { if (on) { const l = k ? end : start, w = k ? 1 : -1; quad(p(l, 0, c0), p(l, 0, c1), p(l, h1, c1), p(l, h0, c0), X ? [w, 0, 0] : [0, 0, w], S.gable, DECK.gable); } });
  }
  // What a cut through a ridge leaves open toward the band beside it.
  for (const [c, w] of [[from, -1], [to, 1]]) { const h = height(c - w * 1e-6); if (h > 0.004) quad(p(start, 0, c), p(end, 0, c), p(end, h, c), p(start, h, c), X ? [0, 0, w] : [w, 0, 0], S.gable, DECK.gable); }
}

// ── What hangs on the walls ────────────────────────────────────────────────

// The room each thing on a wall wants: a list for each wall, `${side},${cell}`, of { from, to, low, high } along it, in the city's own numbers.
// `plan`: dressing.js. `decor`: blockMassing's.
export function hungOn(plan, decor, facade, storey) {
  const walls = new Map(), sideOf = (nx, nz) => (nx > 0 ? EAST : nx < 0 ? WEST : nz > 0 ? SOUTH : NORTH);
  const take = (x, z, nx, nz, half, low, high) => {
    const side = sideOf(nx, nz), l = nx ? z : x, across = Math.floor((nx ? x : z) - (nx + nz) * 0.1);
    for (let c = Math.floor(l - half); c <= Math.floor(l + half); c++) {
      const key = nx ? `${side},${across},${c}` : `${side},${c},${across}`;
      if (!walls.has(key)) walls.set(key, []);
      walls.get(key).push({ from: l - half, to: l + half, low, high });
    }
  };
  for (const d of decor) {
    if (d.dirX === undefined) continue;
    const on = (along, half, low, high) => take(d.x + 0.5 + (d.dirX ? d.dirX * d.wall : along), d.y + 0.5 + (d.dirZ ? d.dirZ * d.wall : along), d.dirX, d.dirZ, half, low, high);
    if (d.kind === "door") on(0, facade.door.width / 2 + 0.015, 0, facade.door.height + 0.055);
    if (d.kind === "shopfront") { on(0, 0.25, 0.06, 0.18); on(0, 0.28, 0.2, 0.225); }
    if (d.kind === "bin") on(d.along, 0.03, 0, 0.12);
    if (d.kind === "balcony") for (let f = 1; f <= d.floors; f++) on(0, 0.5, (f + 1) * storey - 0.018, (f + 1) * storey + 0.018);
    if (d.kind === "pipes") { const at = (0.18 + d.variant * 0.5 - 0.5) * 0.6; on(at, 0.025, 0, d.top); on(at + 0.09, 0.1, d.top * (0.62 + d.variant * 0.25) - 0.025, d.top * (0.62 + d.variant * 0.25) + 0.025); }
  }
  for (const s of plan.signs) {
    const box = { blade: () => [0.02, (s.count * s.cell) / 2 + 0.01], banner: () => [(s.count * s.cell) / 2 + 0.008, s.cell / 2 + 0.008], shop: () => [(s.count * s.cell) / 2 + 0.008, s.cell / 2 + 0.008], stencil: () => [(s.count * s.cell) / 2, s.cell / 2],
      badge: () => [s.cell / 2 + 0.008, s.cell / 2 + 0.008], screen: () => [s.wide / 2 + 0.013, s.high / 2 + 0.013], grand: () => [s.wide / 2, s.high / 2], gate: () => [s.long / 2 + 0.01, 0.015], trim: () => [s.long / 2 + 0.01, 0.015],
      post: () => [0.017, s.long / 2 + 0.007], hanger: () => [0.02, s.cell / 2 + 0.025], tube: () => (s.roof ? null : [s.long / 2, 0.014]) }[s.kind]?.();
    if (box) take(s.x, s.z, s.nx, s.nz, box[0], s.y - box[1], s.y + box[1]);
  }
  for (const t of plan.fronts ?? []) take(t.x, t.z, t.nx, t.nz, t.wide / 2 + 0.01, 0, 0.56);
  for (const t of plan.displays ?? []) take(t.x, t.z, t.nx, t.nz, 0.225, 0.04, 0.188);
  for (const t of [...(plan.outs ?? []), ...(plan.feet ?? [])]) take(t.x, t.z, t.nx, t.nz, ...roomOf(t));
  for (const t of plan.hoods ?? []) take(t.x, t.z, t.nx, t.nz, 0.034, t.y - 0.03, t.y + 0.03);
  for (const t of plan.posts ?? []) take(t.x, t.z, t.nx, t.nz, t.half + 0.004, 0, 9);
  for (const t of plan.wall) t.kind === "unit" ? take(t.x, t.z, t.nx, t.nz, 0.042, t.y - 0.06, t.y + 0.058) : take(t.x, t.z, t.nx, t.nz, 0.122, storey - 0.01, t.storeys * storey);
  return walls;
}

// What is left of a stretch from `a` to `b` when `holes` ([from, to]) are taken out, with `air` beside each.
export function leftOf(a, b, holes, air = 0) {
  let left = [[a, b]];
  for (const [from, to] of holes) left = left.flatMap(([p, q]) => (to + air <= p || from - air >= q ? [[p, q]] : [[p, from - air], [to + air, q]].filter(([m, n]) => n - m > 1e-6)));
  return left;
}

// The relief of one wall of a cell. `bays`: how many windows stand side by side on it, `pane`: which part of a bay is glass.
export function wallRelief(b, side, plan, { hung, bays, pane, storey }, cfg, put) {
  const [dx, dz] = FACES[side], quad = quadTo(put), S = cfg.shades, own = cfg.walls[b.style] ?? cfg.walls.commercial, cover = b.sub ? null : plan.next(b, side), v = (salt) => hash2(salt, b.lot ?? 0, 7);
  const [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dz > 0 ? b.z1 : b.z0), lift = b.lift ?? 0;
  const low = Math.max(lift, cover ? cover.h : 0), top = lift + b.h;
  if (top - low < 0.12 || !b.storeys) return;
  const taken = hung?.get(`${side},${b.x},${b.y}`) ?? [];
  // How a line goes on past each end of this wall: round a corner outwards (1), into an inner one (-1), straight on (0), or it ends there.
  const ends = ENDS[side].map((e) => {
    if (b.sub) return () => 1;
    const n = plan.next(b, e), ahead = n && plan.next(n, side);
    return (y) => {
      if (!n || n.h < y) return 1;
      if (ahead && ahead.h >= y) return -1;
      const same = dx ? (dx > 0 ? n.x1 : n.x0) : (dz > 0 ? n.z1 : n.z0);
      return Math.abs(same - wall) < 0.002 ? 0 : same * (dx + dz) > wall * (dx + dz) ? -1 : 1;
    };
  });
  const at = (l, y, out) => (dx ? [wall + dx * out, y, l] : [l, y, wall + dz * out]), outward = [dx, 0, dz], aside = (w) => (dx ? [0, 0, w] : [w, 0, 0]);
  // A bar along the wall, free of whatever hangs there.
  const bar = (y0, y1, out, front, upper, deck = DECK.plain) => {
    // What hangs round the corner's end is in its way there too.
    const holes = taken.filter((t) => t.low < y1 + 0.004 && t.high > y0 - 0.004).map((t) => [t.from < to + out && t.from >= to ? to - 0.001 : t.from, t.to > from - out && t.to <= from ? from + 0.001 : t.to]);
    for (const [l0, l1] of leftOf(from, to, holes, 0.006)) {
      const [t0, t1] = [l0 === from ? ends[0](y1 - 0.01) : 0, l1 === to ? ends[1](y1 - 0.01) : 0], a = l0 - t0 * out, c = l1 + t1 * out;
      if (l1 - l0 < 0.03) continue;
      quad(at(a, y0, out), at(c, y0, out), at(c, y1, out), at(a, y1, out), outward, front);
      quad(at(l0, y1, 0), at(l1, y1, 0), at(c, y1, out), at(a, y1, out), [0, 1, 0], upper, deck);
      if (l0 > from) quad(at(l0, y0, 0), at(l0, y0, out), at(l0, y1, out), at(l0, y1, 0), aside(-1), front * 0.8);
      if (l1 < to) quad(at(l1, y0, 0), at(l1, y0, out), at(l1, y1, out), at(l1, y1, 0), aside(1), front * 0.8);
    }
  };
  const { eaves, ledge, course } = cfg, pier = { ...cfg.pier, out: own.out ?? cfg.pier.out };
  bar(top - eaves.under, top - eaves.over, eaves.out, S.eaves, S.eavesTop, DECK.edge);
  // The shade under a bar, down to the head of the windows below it at most.
  const shadeUnder = (y1, deep) => {
    const y0 = Math.max(y1 - deep, lift + (Math.ceil((y1 - lift) / storey - 1e-6) - 1 + (pane.head ?? 0.76)) * storey);
    if (y1 - y0 < 0.004 || y0 < low) return;
    for (const [l0, l1] of leftOf(from, to, taken.filter((t) => t.high > y0 && t.low < y1).map((t) => [t.from, t.to]), 0.004)) if (l1 - l0 > 0.03) quad(at(l0, y0, 0.002), at(l1, y0, 0.002), at(l1, y1, 0.002), at(l0, y1, 0.002), outward, S.under);
  };
  shadeUnder(top - eaves.under, eaves.shade);
  if (!b.sub && low < storey - ledge.high - 0.02 && b.storeys >= 2) { bar(storey - ledge.high, storey - 0.002, ledge.out, S.ledge, S.ledgeTop); shadeUnder(storey - ledge.high, ledge.shade); }
  for (let s = 2; s < b.storeys; s++) {
    const y = lift + s * storey;
    if (y > low + 0.03 && (s % own.course === 0 || (b.sub && s % 3 === 0))) { bar(y, y + course.high, course.out, S.course, S.ledgeTop); shadeUnder(y, course.shade); }
  }
  // ── Piers, each on the masonry between two windows ──
  const slot = (to - from) / bays, room = (1 - (pane.to - pane.from)) * slot, wide = Math.min(pier.wide, room - 2 * pier.air), first = Math.floor(v(0x7201) * own.pier);
  if (wide < 0.012) return;
  const stand = (mid, y0, y1, half = wide / 2, most = room / 2 - 0.001) => {
    for (const [l, h] of leftOf(y0, y1, taken.filter((t) => t.from < mid + most && t.to > mid - most).map((t) => [t.low, t.high]), 0.006)) {
      if (h - l < 0.06) continue;
      quad(at(mid - half, l, pier.out), at(mid + half, l, pier.out), at(mid + half, h, pier.out), at(mid - half, h, pier.out), outward, S.pier);
      if (own.out) for (const w of [-1, 1]) quad(at(mid + w * half, l, 0), at(mid + w * half, l, pier.out), at(mid + w * half, h, pier.out), at(mid + w * half, h, 0), aside(w), S.pierSide);
      // Its two sides are a few pixels deep at most: one dark strip behind it does for both, and for its shade.
      const m = Math.min(half + pier.dark, most);
      quad(at(Math.max(from, mid - m), l, 0.0015), at(Math.min(to, mid + m), l, 0.0015), at(Math.min(to, mid + m), h, 0.0015), at(Math.max(from, mid - m), h, 0.0015), outward, S.pierSide);
      if (h < y1 - 1e-6) quad(at(mid - half, h, 0), at(mid + half, h, 0), at(mid + half, h, pier.out), at(mid - half, h, pier.out), [0, 1, 0], S.pier);
    }
  };
  const foot = Math.max(low, lift), head = top - eaves.under;
  // One at a corner of the house, inside the first window's own margin.
  const margin = Math.min(pane.from, 1 - pane.to) * slot;
  const corner = Math.min(wide, margin - pier.air) / 2;
  if (!b.sub && corner > 0.006) ends.forEach((turn, i) => { if (turn(head - 0.02) === 1) stand(i ? to - corner : from + corner, foot, head, corner, margin - corner - 0.001); });
  for (let i = 1; i < bays; i++) if ((i + first) % own.pier === 0) stand(from + i * slot, foot, head);
}

// What stands under a thing on ridges: one block, or four sleepers under a run of pipes. Of the house's own stuff, and always drawn, because
// the thing stands as high at every level of quality.
export function plinths(things, cfg, put) {
  const { deck, inner } = cfg.shades;
  for (const t of things) {
    const quad = quadTo((...a) => put(t.b, ...a)), across = Math.abs(Math.sin(t.turn)) > 0.5;
    const block = (x, z, w, high, d) => {
      const [hx, hz] = across ? [d / 2, w / 2] : [w / 2, d / 2], [x0, x1, z0, z1, y0, y1] = [x - hx, x + hx, z - hz, z + hz, t.y - high, t.y];
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], deck);
      for (const [px, sx] of [[x0, -1], [x1, 1]]) quad([px, y0, z0], [px, y0, z1], [px, y1, z1], [px, y1, z0], [sx, 0, 0], inner);
      for (const [pz, sz] of [[z0, -1], [z1, 1]]) quad([x0, y0, pz], [x1, y0, pz], [x1, y1, pz], [x0, y1, pz], [0, 0, sz], inner);
    };
    if (t.plinth) block(t.x, t.z, ...t.plinth);
    if (t.rise) for (const l of [-0.42, -0.14, 0.14, 0.42]) block(t.x + (across ? 0 : l), t.z + (across ? l : 0), 0.03, t.rise, 0.1);
  }
}

// Numbers of corners as they come: lists of the page's own kind would take half the time of the whole city.
function growing() {
  const pile = { used: 0, always: 0, position: new Float32Array(3 << 12), normal: new Float32Array(3 << 12), color: new Float32Array(3 << 12), deck: new Float32Array(1 << 12), uv: new Float32Array(2 << 12),
    grow() { for (const name of ["position", "normal", "color", "deck", "uv"]) { const more = new Float32Array(pile[name].length * 2); more.set(pile[name]); pile[name] = more; } } };
  return pile;
}

// All of it, into the meshes of the houses as bake.js has cut them. `meshes`: of buildBlocks, already split; `colourOf(b)`: the colour its facade
// was painted in; `facadeOf(b)`: its bays and panes; `shapes`: [{ b, draw(put) }], what is drawn at every level and belongs to the house of `b`; `details`: the same, but gone at the lowest. Returns how many triangles came to it.
export function addRelief(meshes, { instances, size, plan, pads, hung, things = [], shapes = [], details = [], colourOf, facadeOf, storey, darkUv }, cfg) {
  const piles = new Map();
  let count = 0;
  const into = (b) => {
    const key = `${b.style ?? ""}|${Math.floor((b.x + 0.5) / CHUNK)},${Math.floor((b.y + 0.5) / CHUNK)}`;
    let pile = piles.get(key);
    if (!pile) piles.set(key, pile = growing());
    const [r, g, bl] = colourOf(b);
    const put = (corners, n, shade, deck, uvs) => {
      if (pile.used + 4 > pile.deck.length) pile.grow();
      const [kr, kg, kb] = [Math.min(1, r * shade), Math.min(1, g * shade), Math.min(1, bl * shade)], { position, normal, color } = pile;
      for (let k = 0; k < 4; k++) {
        const c = corners[k], i = pile.used * 3;
        position[i] = c[0]; position[i + 1] = c[1]; position[i + 2] = c[2];
        normal[i] = n[0]; normal[i + 1] = n[1]; normal[i + 2] = n[2];
        color[i] = kr; color[i + 1] = kg; color[i + 2] = kb;
        pile.uv[pile.used * 2] = uvs ? uvs[k][0] : darkUv; pile.uv[pile.used * 2 + 1] = uvs ? uvs[k][1] : darkUv;
        pile.deck[pile.used++] = deck;
      }
      count += 2;
    };
    return { pile, put };
  };
  plinths(things.filter((t) => t.plinth || t.rise), cfg, (b, ...a) => { const { pile, put } = into(b); put(...a); pile.always = pile.used; });
  for (const { b, draw } of shapes) { const { pile, put } = into(b); draw(put); pile.always = pile.used; }
  for (const { b, draw } of details) draw(into(b).put);
  for (const b of instances) {
    const { put } = into(b);
    if (b.storeys) roofRelief(b, plan, { size, pads }, cfg, put);
    if (!b.cut) for (const side of [0, 1, 2, 3]) wallRelief(b, side, plan, { hung, storey, ...facadeOf(b, side) }, cfg, put);
  }
  for (const mesh of meshes) {
    const pile = piles.get(`${mesh.material.userData.style ?? ""}|${mesh.userData.chunk}`), { geometry } = mesh, plain = geometry.index.count;
    mesh.userData.plain = plain + ((pile?.always ?? 0) / 4) * 6;
    if (!pile?.used) continue;
    const old = geometry.attributes.position.count, corners = pile.used, whole = new THREE.BufferGeometry();
    const joined = (name, per, more) => { const all = new Float32Array((old + corners) * per); if (geometry.attributes[name]) all.set(geometry.attributes[name].array); if (more) all.set(more.subarray(0, corners * per), old * per); whole.setAttribute(name, new THREE.BufferAttribute(all, per)); };
    joined("position", 3, pile.position); joined("normal", 3, pile.normal); joined("color", 3, pile.color); joined("deck", 1, pile.deck);
    joined("uv", 2, pile.uv);
    const index = new Uint32Array(plain + (corners / 4) * 6);
    index.set(geometry.index.array);
    for (let q = 0, i = plain, v = old; q < corners / 4; q++, v += 4) { index[i++] = v; index[i++] = v + 1; index[i++] = v + 2; index[i++] = v; index[i++] = v + 2; index[i++] = v + 3; }
    whole.setIndex(new THREE.BufferAttribute(index, 1));
    whole.computeBoundingSphere();
    geometry.dispose();
    mesh.geometry = whole;
    piles.delete(`${mesh.material.userData.style ?? ""}|${mesh.userData.chunk}`);
  }
  if ([...piles.values()].some((p) => p.used)) throw new Error("relief: a house without a mesh");
  return count;
}
// With or without it, from the same mesh.
export function showRelief(meshes, on) {
  for (const { geometry, userData } of meshes) geometry.setDrawRange(0, on ? Infinity : userData.plain);
}
