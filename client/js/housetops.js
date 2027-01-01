// client/js/housetops.js — the shapes that houses.js puts on roofs and before halls, as corners of the houses' own mesh (CV-2; S15).
//
// They are part of the house at every level of quality, because its height is counted with them, and they open round the operative with it.

import { DECK, quadTo } from "./relief.js";
import { lineOf, highAt, frameLines, wallsOf, ROUND } from "./houses.js";

// The outline of a box with its corners cut off, `by` further in (or out): its walls, as wallsOf gives them.
const outline = ({ x0, x1, z0, z1, cut = 0 }, by = 0) => wallsOf({ x0: x0 + by, x1: x1 - by, z0: z0 + by, z1: z1 - by, cut: cut && Math.max(0.001, cut - by * (2 - Math.SQRT2)) });
// A band from one outline to another above or inside it.
function band(quad, box, [by0, y0], [by1, y1], shade, deck = DECK.plain) {
  const low = outline(box, by0), high = outline(box, by1);
  low.forEach(([a, b, [nx, nz]], i) => { const [c, d] = high[i], rise = y1 - y0, run = by1 - by0; quad([a[0], y0, a[1]], [b[0], y0, b[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [nx * rise, run, nz * rise], Array.isArray(shade) ? shade[i % 2] : shade, deck); });
}
const blockOf = (quad, S) => (x, z, w, d, y0, y1) => {
  const [x0, x1, z0, z1] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], S.sunk);
  for (const [px, n] of [[x0, -1], [x1, 1]]) quad([px, y0, z0], [px, y0, z1], [px, y1, z1], [px, y1, z0], [n, 0, 0], S.eaves);
  for (const [pz, n] of [[z0, -1], [z1, 1]]) quad([x0, y0, pz], [x1, y0, pz], [x1, y1, pz], [x0, y1, pz], [0, 0, n], S.eaves);
};

// The walls and the flat roof of a tower with many corners: a bar at every third storey, a rib on each corner, a rim round the roof.
export function manySided(b, cfg, storey, put) {
  if (!b.storeys) return;
  const quad = quadTo(put), S = cfg.shades, top = b.lift + b.h, bars = [[top - cfg.eaves.under, top - cfg.eaves.over, cfg.eaves.out, S.eaves]];
  for (let s = 3; s < b.storeys; s += 3) bars.push([b.lift + s * storey, b.lift + s * storey + cfg.course.high, cfg.course.out, S.course]);
  for (const [y0, y1, out, shade] of bars) { band(quad, b, [-out, y0], [-out, y1], shade); band(quad, b, [-out, y1], [0, y1 + 1e-4], S.ledgeTop, DECK.edge); }
  for (const [[ax, az], , [nx, nz]] of wallsOf(b)) { const [tx, tz] = [-nz, nx], w = cfg.pier.wide / 2, o = cfg.pier.out, at = (l, y) => [ax + tx * l + nx * o, y, az + tz * l + nz * o]; quad(at(-w, b.lift), at(w, b.lift), at(w, top), at(-w, top), [nx, 0, nz], S.pier); }
  if (b.cap) return;
  for (const [p, q, shade, deck] of [[[0.004, top], [0.03, top + 0.03], S.slope, DECK.edge], [[0.03, top + 0.03], [0.05, top + 0.03], S.edge, DECK.edge], [[0.05, top + 0.03], [0.05, top + 0.001], S.inner, DECK.plain]]) band(quad, b, p, q, shade, deck);
}

// Dome, spire and crown of masts: the same from every side.
const DOME = [[1, 0], [0.97, 0.22], [0.84, 0.5], [0.58, 0.74], [0.24, 0.88], [0.1, 0.9]];
function roundShape(cap, cfg, put) {
  // They take the light as if they looked up more than they do, or the far half of a dome is as black as the roof round it.
  const bent = ([x, y, z]) => { const v = [x * 0.4, y * 0.4 + 0.6, z * 0.4], long = Math.hypot(...v); return v.map((c) => c / long); };
  const quad = quadTo((corners, n, ...more) => put(corners, bent(n), ...more)), S = cfg.shades, half = Math.min(cap.x1 - cap.x0, cap.z1 - cap.z0) / 2, x = (cap.x0 + cap.x1) / 2, z = (cap.z0 + cap.z1) / 2, block = blockOf(quad, S), up = (t) => cap.y + t * cap.rise;
  if (cap.shape === "dome") {
    for (let i = 0; i + 1 < DOME.length; i++) { const [p, q] = [DOME[i], DOME[i + 1]].map(([s, t]) => [(1 - s) * half, up(t)]); const k = S.dome * (0.7 + 0.12 * i); band(quad, cap, p, q, [k, k * 0.82]); }
    block(x, z, 0.13, 0.13, up(0.88), up(1));
  }
  if (cap.shape === "spire") {
    band(quad, cap, [0, up(0)], [half * 0.9, up(0.82)], [S.dome, S.dome * 0.82]);
    block(x, z, 0.03, 0.03, up(0.8), up(1));
  }
  if (cap.shape === "crown") outline(cap, 0.07).forEach(([[ax, az]], i) => block(ax, az, 0.026, 0.026, cap.y, up(i % 2 ? 0.62 : 1)));
}

// The roof of a whole house, once for all its cells. `put(corners, normal, shade, deck)` as in relief.js. `cfg`: tokens.terrain.relief.
export function capShape(cap, cfg, put) {
  if (ROUND[cap.shape]) return roundShape(cap, cfg, put);
  const quad = quadTo(put), S = cfg.shades, line = lineOf(cap), X = cap.axis === "x", [lo, hi, a, b] = X ? [cap.z0, cap.z1, cap.x0, cap.x1] : [cap.x0, cap.x1, cap.z0, cap.z1];
  const p = (l, s, t) => (X ? [l, cap.y + t * cap.rise, lo + s * (hi - lo)] : [lo + s * (hi - lo), cap.y + t * cap.rise, l]), rib = (X ? DECK.alongX : DECK.alongZ) + cfg.ridge.rib;
  // A hipped end leans back as steeply as the roof does.
  const hip = cap.hip ? Math.min((hi - lo) / 2, (b - a) / 2 - 0.02) : 0, ends = ([, t]) => [a + hip * t, b - hip * t];
  // quadTo asks the first corner and its two neighbours which way a piece looks: they may not lie on one point, as they do where it begins at nothing.
  const endOf = (four, from) => (from > 1e-6 ? four : [four[1], four[2], four[3], four[0]]);
  for (let i = 0; i + 1 < line.length; i++) {
    const [u, v] = [line[i], line[i + 1]], run = (v[0] - u[0]) * (hi - lo), up = (v[1] - u[1]) * cap.rise, level = Math.abs(up) < 1e-6, steep = Math.abs(up) > run * 1.05, out = X ? [0, run, -up] : [-up, run, 0], [[u0, u1], [v0, v1]] = [ends(u), ends(v)];
    quad(p(u0, ...u), p(u1, ...u), p(v1, ...v), p(v0, ...v), out, level && cap.shape !== "monitor" ? S.edge : up && !run ? S.eaves : steep ? S.glass : level ? S.deck : S.ridge, level && cap.shape !== "monitor" ? DECK.edge : steep ? DECK.glass : rib);
    if (Math.max(u[1], v[1]) < 1e-6 || Math.abs(run) < 1e-6) continue;
    for (const [k, w] of [[0, -1], [1, 1]]) quad(...endOf([p([a, b][k], u[0], 0), p([a, b][k], v[0], 0), p([v0, v1][k], ...v), p([u0, u1][k], ...u)], u[1]), hip ? (X ? [w * cap.rise, hip, 0] : [0, hip, w * cap.rise]) : X ? [w, 0, 0] : [0, 0, w], hip ? S.ridge : cap.wall, hip ? (X ? DECK.alongZ : DECK.alongX) + cfg.ridge.rib : DECK.plain);
  }
  // Seams that stand up, one to a cell, or a long roof is a blank field.
  if (cap.seams) for (let l = Math.ceil(a + hip + 0.2); l < b - hip - 0.2; l++) for (let i = 0; i + 1 < line.length; i++) {
    const [u, v] = [line[i], line[i + 1]], run = (v[0] - u[0]) * (hi - lo), up = (v[1] - u[1]) * cap.rise, at = (w, [s, t], h) => { const [x, y, z] = p(l + w * 0.016, s, t); return [x, y + h, z]; }, h = ([, t]) => (t > 0 ? 0.014 : 0);
    if (run < 1e-6) continue;
    quad(at(-1, u, h(u)), at(1, u, h(u)), at(1, v, h(v)), at(-1, v, h(v)), X ? [0, run, -up] : [-up, run, 0], S.edge, DECK.edge);
    for (const w of [-1, 1]) quad(at(w, u, 0), at(w, v, 0), at(w, v, h(v)), at(w, u, h(u)), X ? [w, 0, 0] : [0, 0, w], S.outer);
  }
  // A door for loads high up in each gable, shut and dark.
  if (cap.hatch) for (const [l, w] of [[a, -1], [b, 1]]) { const at = l + w * 0.002, q = (s, h) => { const [x, , z] = p(at, s, 0); return [x, cap.y + h, z]; }, m = 0.034 / (hi - lo); quad(q(0.5 - m, 0.02), q(0.5 + m, 0.02), q(0.5 + m, 0.115), q(0.5 - m, 0.115), X ? [w, 0, 0] : [0, 0, w], S.under); }
  const block = blockOf(quad, S);
  for (const { along, s, high, wide = 0.07 } of cap.chimneys ?? []) { const [x, , z] = p(a + along * (b - a), s, 0); block(x, z, wide, wide, cap.y, cap.y + cap.rise + high); }
}

// A place on such a roof that was mended: another sheet, a hair over the old one. `patch`: of landmarks.js's slopePlan.
export function patchShape({ cap, l0, l1, s0, s1, shade }, put) {
  const X = cap.axis === "x", lo = X ? cap.z0 : cap.x0, wide = (X ? cap.z1 : cap.x1) - lo, p = (l, s) => { const y = cap.y + cap.rise * highAt(cap, s) + 0.004, c = lo + s * wide; return X ? [l, y, c] : [c, y, l]; }, up = (highAt(cap, s1) - highAt(cap, s0)) * cap.rise, run = (s1 - s0) * wide;
  quadTo(put)(p(l0, s0), p(l1, s0), p(l1, s1), p(l0, s1), X ? [0, run, -up] : [-up, run, 0], shade, DECK.plain);
}

// One hall's frames: posts before the wall, leaning in at 45 degrees over the eaves, and a girder across the roof. No higher over the roof than
// it is in from the edge.
export function frameShape(hall, posts, cfg, S, put) {
  const quad = quadTo(put), X = hall.axis === "x", [c0, c1] = X ? [hall.z0, hall.z1] : [hall.x0, hall.x1], { half, out, high } = cfg, top = hall.y;
  const over = (c) => (hall.cap ? hall.cap.rise * highAt(hall.cap, (c - c0) / (c1 - c0)) : 0);
  for (const line of frameLines(hall, cfg)) {
    const p = (c, y, w) => (X ? [line + w * half, y, c] : [c, y, line + w * half]), has = [0, 1].map((e) => posts.some((t) => t.hall === hall && t.line === line && t.end === e));
    // Pieces of it: [from, its foot, its top] to [to, its foot, its top].
    const pieces = [], girder = [c0 + high];
    for (let i = 1; hall.cap && i < 6; i++) girder.push(c0 + high + ((c1 - c0 - 2 * high) * i) / 6);
    girder.push(c1 - high);
    const rim = (c) => top + Math.min(over(c) + (hall.cap ? 0.04 : high), c - c0, c1 - c);
    [[c0, -1, has[0], girder[0]], [c1, 1, has[1], girder.at(-1)]].forEach(([wall, n, post, inner]) => {
      if (post) pieces.push([[wall + n * out, 0, top - out], [wall, 0, top]]);
      pieces.push([[wall, top - 0.01, top], [inner, top - 0.01, rim(inner)]]);
      if (post) quad(p(wall + n * out, 0, -1), p(wall + n * out, 0, 1), p(wall + n * out, top - out, 1), p(wall + n * out, top - out, -1), X ? [0, 0, n] : [n, 0, 0], S.pier);
    });
    for (let i = 0; i + 1 < girder.length; i++) pieces.push([[girder[i], top - 0.01, rim(girder[i])], [girder[i + 1], top - 0.01, rim(girder[i + 1])]]);
    for (const [[a, a0, a1], [b, b0, b1]] of pieces) {
      const lean = ((a1 - b1) / (b - a)), up = [0, 0, 0]; up[1] = 1; up[X ? 2 : 0] = lean;
      quad(p(a, a1, -1), p(a, a1, 1), p(b, b1, 1), p(b, b1, -1), up, S.eaves, DECK.edge);
      for (const w of [-1, 1]) quad(p(a, a0, w), p(b, b0, w), p(b, b1, w), p(a, a1, w), X ? [w, 0, 0] : [0, 0, w], S.outer);
    }
  }
}
