// client/js/fronts.js — depth on the walls along a street (CV-3; specs/14 candidate 7, Q224, S15): upper floors that stand out over the strip
// nobody walks on, canopies, and a base under them of columns, arches, glass or shutters, with some light.
//
// Which front a house has is part of the habit of its district (tokens.city.houses, `front`), so that a type is known by its foot as well.
//
// FOUR RULES. (1) Nobody is hidden who was in sight: what stands out by `by` ends that much times SLOPE under the roof and `by` short of a free corner, so that
// the camera, which looks down at 45 degrees along the diagonal, finds the old wall wherever it finds the new one. (2) What hangs on the wall is seen as before: no
// piece hides a door, a sign, a shop window or the front of a site; it leaves out that stretch. (3) Nothing below looks like a way in: arches
// have a wall up to the knee and glass above it, shutters are shut, and columns stand AT the wall and not before it. (4) Only over a street, so never over a door
// of the engine, which has no such strip.
//
// depthPlan is pure and says what is where; the shapes below are poured into the houses' own mesh (relief.js), so they open round the operative with it.

import { FACES, leftOf, DECK, quadTo } from "./relief.js";
import { baysOn, hash2, paneUv } from "./terrain3d.js";
import { SLOPE } from "./houses.js";

const EAST = 0, WEST = 1, SOUTH = 2, NORTH = 3, ENDS = [[NORTH, SOUTH], [NORTH, SOUTH], [WEST, EAST], [WEST, EAST]];
const EPS = 1e-6;

// What a wall is made of for whoever plans on it: where it runs, its window slots, and its neighbours in the same line.
function wallOf(b, side, { base, size }) {
  const [dx, dz] = FACES[side], [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], cell = dx ? b.y : b.x, { bays } = baysOn(b, FACES[side]);
  const next = ENDS[side].map((e) => { const [ex, ez] = FACES[e], x = b.x + ex; return x < 0 || x >= size ? null : base.get((b.y + ez) * size + x) ?? null; });
  return { dx, dz, from: Math.max(from, cell), to: Math.min(to, cell + 1), next, slot: (to - from) / bays, bays, edge: (i) => from + (i * (to - from)) / bays, at: dx ? (dx > 0 ? b.x1 : b.x0) : (dz > 0 ? b.z1 : b.z0) };
}

// The stretches of a wall that a piece between y0 and y1, standing out by `by`, may take. `most`: how high the shade of its upper edge reaches on the old wall.
function stretches(w, taken, { y0, y1, by, bays }) {
  const most = y1 + SLOPE * by, free = w.next.map((n) => !n || n.h < most - EPS), lo = w.from + (free[0] ? by : 0), hi = w.to - (free[1] ? by : 0);
  // Seen at an angle of 45 degrees along the wall as well: a thing beside it needs as much air as the piece stands out further than the thing.
  const holes = taken.filter((t) => t.high > y0 - SLOPE * by && t.low < y1 - 0.008).map((t) => [t.from - by, t.to + by]);
  if (bays) {
    const [wide, gap] = bays, n = Math.floor((w.bays + gap) / (wide + gap)), lead = Math.floor((w.bays - n * wide - (n - 1) * gap) / 2);
    return Array.from({ length: n }, (_, i) => [w.edge(lead + i * (wide + gap)), w.edge(lead + i * (wide + gap) + wide)]).filter(([a, c]) => a >= lo - EPS && c <= hi + EPS && !holes.some(([p, q]) => p < c && q > a));
  }
  // From window to window, so that no pane is cut.
  const up = (l) => w.edge(Math.ceil((l - w.edge(0)) / w.slot - 1e-4)), down = (l) => w.edge(Math.floor((l - w.edge(0)) / w.slot + 1e-4));
  return leftOf(lo, hi, holes).map(([a, c]) => [a <= w.from + EPS ? a : up(a), c >= w.to - EPS ? c : down(c)]).filter(([a, c]) => c - a >= 0.18);
}

// { outs, feet, glass, light }. outs: [{ b, side, from, to, y0, y1, by, top, thin, open }]; feet: [{ b, side, kind, ... }]; glass and light as dressing.js and
// cityscape.js draw them. `hung`: relief.js's hungOn. `styles`: tokens.terrain.districtStyles as the city wears them. `cfg`: tokens.dressing.depth.
export function depthPlan({ seed, size, base, road, hung, styles, storey }, cfg) {
  const out = { outs: [], feet: [], glass: [], light: [] }, ends = new Map();
  for (const b of base.values()) {
    const front = styles?.[b.style]?.houses?.front;
    if (!front || !b.storeys) continue;
    const roll = (salt) => hash2(seed ^ salt, b.like ?? b.lot, 3), bright = front.lit && roll(0xf701) < front.lit.share;
    FACES.forEach(([dx, dz], side) => {
      if (!road(b.x + dx, b.y + dz)) return;
      const w = wallOf(b, side, { base, size }), taken = hung.get(`${side},${b.x},${b.y}`) ?? [], place = (l, o = 0) => (dx ? { x: w.at + dx * o, z: l } : { x: l, z: w.at + dz * o });
      const add = (piece) => {
        const t = { b, side, nx: dx, nz: dz, wide: piece.to - piece.from, ...place((piece.from + piece.to) / 2), ...piece };
        out.outs.push(t);
        for (const l of [t.from, t.to]) { const key = `${side},${w.at.toFixed(3)},${l.toFixed(3)},${t.y0.toFixed(3)},${t.y1.toFixed(3)},${t.by}`; ends.set(key, [...(ends.get(key) ?? []), t]); }
        t.lit = bright ? front.lit : null;
        if (bright) out.light.push({ a: place(t.from, 0.05), c: place(t.to, 0.05), tone: front.lit.tone, strength: front.lit.strength });
        return t;
      };
      // ── Above ──
      const from = Math.min(front.out?.from ?? 0, b.storeys - 2), y1 = (b.storeys - 1) * storey, y0 = from * storey + cfg.lift;
      if (front.out && from >= 1) for (const [a, c] of stretches(w, taken, { ...front.out, y0, y1 })) {
        // The uppermost floor stands back behind it: a ledge, or a small roof where nothing hangs so low.
        const busy = taken.some((t) => t.from < c && t.to > a && t.high > y1 - 0.008 && t.low < y1 + cfg.hood);
        add({ from: a, to: c, y0, y1, by: front.out.by, top: front.out.hood && !busy ? y1 + cfg.hood : null });
      }
      if (front.canopy && b.h >= front.canopy.y + SLOPE * front.canopy.by) for (const [a, c] of stretches(w, taken, { y0: front.canopy.y - cfg.thin, y1: front.canopy.y, by: front.canopy.by, bays: front.canopy.bays })) add({ from: a, to: c, y0: front.canopy.y - cfg.thin, y1: front.canopy.y, by: front.canopy.by, thin: true });
      // ── Below ──
      const { foot } = front, head = from >= 1 && front.out ? y0 : storey - 0.032, clear = (a, c, low, high) => !taken.some((t) => t.from < c + 0.006 && t.to > a - 0.006 && t.low < high && t.high > low);
      if (!foot) return;
      const put = (t) => out.feet.push({ b, side, nx: dx, nz: dz, wide: t.to - t.from, high: t.high ?? head, ...place((t.from + t.to) / 2), ...t });
      if (foot.columns) {
        // One at a free corner is as far in as it stands out, or it runs into the one round the corner; the next to it is left out.
        const { every, wide, by } = foot.columns, lead = Math.floor((w.bays % every) / 2), inset = by + wide * 0.75, near = (i) => (!w.next[0] && w.edge(i) < w.from + inset + wide * 2.5) || (!w.next[1] && w.edge(i) > w.to - inset - wide * 2.5);
        for (let i = 0; i <= w.bays; i++) {
          const corner = (i === 0 && !w.next[0]) || (i === w.bays && !w.next[1]), border = (i === 0 && w.next[0]) || (i === w.bays && w.next[1]);
          if (!corner && (border ? i === w.bays : (i - lead) % every || near(i))) continue;
          const mid = corner ? (i ? w.to - inset : w.from + inset) : i === 0 ? w.from : w.edge(i);
          if (clear(mid - wide * 0.5 - by, mid + wide * 0.5 + by, 0, head)) put({ kind: "column", from: mid - wide * 0.75, to: mid + wide * 0.75, mid, half: wide / 2, by });
        }
      }
      const { panel } = foot;
      if (!panel) return;
      // Panels stand side by side, each a number of windows wide, and all in one line.
      const { kind, wide } = panel, low = kind === "shutter" ? 0 : cfg.knee, high = Math.min(panel.high, head - 0.012), n = Math.floor(w.bays / wide), lead = Math.floor((w.bays - n * wide) / 2);
      for (let i = 0; i < n; i++) {
        const [a, c] = [w.edge(lead + i * wide) + cfg.jamb, w.edge(lead + (i + 1) * wide) - cfg.jamb];
        if (a < w.from || c > w.to || !clear(a, c, 0, high)) continue;
        if (kind === "shutter" && hash2(seed ^ 0xf702, b.x * 8 + i, b.y * 4 + side) > panel.share) continue;
        const own = bright && kind !== "shutter";
        put({ kind, from: a, to: c, low, high, lit: own });
        if (own) out.glass.push({ nx: dx, nz: dz, ...place((a + c) / 2), wide: c - a, low, high, kind, tone: front.lit.tone, k: front.lit.k, v: hash2(seed ^ 0xf703, b.x * 8 + i, b.y * 4 + side) });
      }
      if (bright && !front.out && !front.canopy) out.light.push({ a: place(w.from, 0.03), c: place(w.to, 0.03), tone: front.lit.tone, strength: front.lit.strength });
    });
  }
  // Where one piece goes on in the next house nobody sees its end.
  for (const list of ends.values()) if (list.length === 2) for (const t of list) { const other = list.find((o) => o !== t); t[Math.abs(other.from - t.to) < EPS + 1e-3 ? "goesRight" : "goesLeft"] = true; }
  return out;
}

// The piece as a box, as cutaway.js's massIndex takes them. Its small roof is left out: it is lower than the shade of its edge.
export const boxOfOut = (t) => ({ x: t.b.x, y: t.b.y, x0: t.nx < 0 ? t.x - t.by : t.nx ? t.x : t.from, x1: t.nx > 0 ? t.x + t.by : t.nx ? t.x : t.to, z0: t.nz < 0 ? t.z - t.by : t.nz ? t.z : t.from, z1: t.nz > 0 ? t.z + t.by : t.nz ? t.z : t.to, lift: t.y0, h: t.y1 - t.y0 });
// How far out the wall of a cell is at this height and place, for a box that hangs there.
export const outAt = (outs, l, y) => outs.find((t) => !t.thin && l >= t.from && l <= t.to && y > t.y0 - 0.06 && y < t.y1) ?? null;

// ── Shapes ─────────────────────────────────────────────────────────────────

const frameOf = ({ x, z, nx, nz }) => ({ at: (l, y, out) => (nx ? [x + nx * out, y, l] : [l, y, z + nz * out]), outward: [nx, 0, nz], aside: (w) => (nx ? [0, 0, w] : [w, 0, 0]), lean: (up, run) => { const long = Math.hypot(up, run); return [(nx * run) / long, up / long, (nz * run) / long]; } });

// One piece that stands out. `put(corners, normal, shade, deck, uvs)`; `seed`: the city's, for its windows; `S`: tokens.terrain.relief.shades.
export function outShape(t, { seed, upper }, S, put) {
  const { at, outward, aside, lean } = frameOf(t), quad = quadTo(put), { from, to, y0, y1, by, top } = t;
  if (t.thin) {
    quad(at(from, y1, 0), at(to, y1, 0), at(to, y1, by), at(from, y1, by), [0, 1, 0], S.canopy, DECK.plain);
    quad(at(from, y1 + 0.001, by - 0.012), at(to, y1 + 0.001, by - 0.012), at(to, y1 + 0.001, by), at(from, y1 + 0.001, by), [0, 1, 0], S.edge, DECK.edge);
    quad(at(from, y0, by), at(to, y0, by), at(to, y1, by), at(from, y1, by), outward, S.brow);
    if (!t.goesLeft) quad(at(from, y0, 0), at(from, y0, by), at(from, y1, by), at(from, y1, 0), aside(-1), S.outer);
    if (!t.goesRight) quad(at(to, y0, 0), at(to, y0, by), at(to, y1, by), at(to, y1, 0), aside(1), S.outer);
    return;
  }
  // Windows as they stood on the wall behind it.
  const uv = paneUv(t.b, t.side, seed), brow = 0.024, sheet = [[from, y0 + brow], [to, y0 + brow], [to, y1 - brow / 2], [from, y1 - brow / 2]], turned = t.nx < 0 || t.nz > 0 ? sheet : [sheet[1], sheet[0], sheet[3], sheet[2]];
  quad(at(from, y0, by), at(to, y0, by), at(to, y0 + brow, by), at(from, y0 + brow, by), outward, S.brow);
  put(turned.map(([l, y]) => at(l, y, by)), outward, upper, DECK.plain, turned.map(([l, y]) => uv(l, y)));
  quad(at(from, y1 - brow / 2, by), at(to, y1 - brow / 2, by), at(to, y1, by), at(from, y1, by), outward, S.eaves);
  for (const [l, way, on] of [[from, -1, t.goesLeft], [to, 1, t.goesRight]]) if (!on) {
    quad(at(l, y0, 0), at(l, y0, by), at(l, y1, by), at(l, y1, 0), aside(way), S.cheek);
    if (top) quad(at(l, y1, by), at(l, y1, 0), at(l, top, 0), at(l, (y1 + top) / 2, by / 2), aside(way), S.cheek);
  }
  if (top) quad(at(from, y1, by), at(to, y1, by), at(to, top, 0), at(from, top, 0), lean(by, top - y1), S.ridge, DECK.edge);
  else {
    quad(at(from, y1, 0), at(to, y1, 0), at(to, y1, by), at(from, y1, by), [0, 1, 0], S.deck, DECK.plain);
    quad(at(from, y1 + 0.001, by - 0.014), at(to, y1 + 0.001, by - 0.014), at(to, y1 + 0.001, by), at(from, y1 + 0.001, by), [0, 1, 0], S.edge, DECK.edge);
  }
}

// What stands at the foot of a wall. It is relief: the lowest level of quality leaves it out.
export function footShape(t, S, put) {
  const { at, outward, aside } = frameOf(t), quad = quadTo(put), { from, to, low, high } = t;
  const flat = (a, c, y0, y1, out, shade) => quad(at(a, y0, out), at(c, y0, out), at(c, y1, out), at(a, y1, out), outward, shade);
  const block = (a, c, y0, y1, out, shade) => {
    flat(a, c, y0, y1, out, shade);
    quad(at(a, y1, 0), at(c, y1, 0), at(c, y1, out), at(a, y1, out), [0, 1, 0], shade * 0.7);
    for (const [l, w] of [[a, -1], [c, 1]]) quad(at(l, y0, 0), at(l, y0, out), at(l, y1, out), at(l, y1, 0), aside(w), shade * 0.55);
  };
  if (t.kind === "column") {
    // Three sides of eight, on a block, under a block.
    const { mid, half, by } = t, inner = half * 0.42, [nx, , nz] = outward, r = Math.SQRT1_2;
    block(mid - half * 1.4, mid + half * 1.4, 0, 0.04, by + 0.012, S.column * 0.85);
    flat(mid - inner, mid + inner, 0.04, high, by, S.column);
    for (const w of [-1, 1]) quad(at(mid + w * inner, 0.04, by), at(mid + w * half, 0.04, by * 0.35), at(mid + w * half, high, by * 0.35), at(mid + w * inner, high, by), [nx * r + (nx ? 0 : w * r), 0, nz * r + (nx ? w * r : 0)], S.column * 0.72);
    block(mid - half * 1.25, mid + half * 1.25, high - 0.024, high, by + 0.008, S.column);
    return;
  }
  const w = to - from, mid = (from + to) / 2;
  if (t.kind === "shutter") {
    flat(from, to, 0, high, 0.003, S.shutter);
    for (let i = 1; i < 6; i++) flat(from, to, (high * i) / 6, (high * i) / 6 + 0.005, 0.0045, S.under);
    block(from - 0.008, to + 0.008, high, high + 0.018, 0.022, S.frame);
    for (const [a, c] of [[from - 0.008, from + 0.006], [to - 0.006, to + 0.008]]) flat(a, c, 0, high, 0.012, S.frame);
    return;
  }
  // Up to the knee it is a wall.
  block(from - 0.006, to + 0.006, 0, low, 0.016, S.frame * 0.8);
  const bars = (top) => { const n = Math.max(1, Math.round(w / 0.12)); for (let i = 1; i < n; i++) flat(from + (i * w) / n - 0.004, from + (i * w) / n + 0.004, low, top, 0.009, S.frame * 0.8); };
  if (t.kind === "glass") {
    flat(from, to, low, high, 0.003, S.pane);
    bars(high);
    block(from - 0.006, to + 0.006, high, high + 0.014, 0.014, S.frame);
    return;
  }
  // An arch of straight pieces: the sheet of its glass, a bar across where it begins to turn, and a ring round it.
  const rise = archRise(t), spring = high - rise, half = w / 2, ring = 0.017, bend = [[1, 0], [0.76, 0.66], [0, 1]], at2 = (out, way) => bend.map(([x, y]) => [mid + way * x * (half + out), spring + y * (rise + out)]);
  flat(from, to, low, spring, 0.003, S.pane);
  bars(spring);
  for (let i = 0; i < 2; i++) { const [l, r] = [at2(0, -1), at2(0, 1)]; quad(at(...l[i], 0.003), at(...r[i], 0.003), at(...r[i + 1], 0.003), at(...l[i + 1], 0.003), outward, S.pane); }
  flat(from, to, spring - 0.005, spring + 0.005, 0.009, S.frame * 0.8);
  for (const way of [-1, 1]) {
    const [inner, outer] = [at2(0, way), at2(ring, way)], [a, c] = [inner[0][0], outer[0][0]].sort((p, q) => p - q);
    flat(a, c, low, spring, 0.012, S.frame);
    for (let i = 0; i < 2; i++) quad(at(...inner[i], 0.012), at(...outer[i], 0.012), at(...outer[i + 1], 0.012), at(...inner[i + 1], 0.012), outward, S.frame);
  }
}
// How high the round part of an arch is.
export const archRise = ({ wide, low, high }) => Math.min(wide * 0.45, (high - low) * 0.55);
