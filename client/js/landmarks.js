// client/js/landmarks.js — the few large things on roofs, lamps on walls, and rails where nobody walks
// (BD-5; specs/12, S15). It says WHAT stands WHERE, from the static city alone; dressing.js draws it.
//
// The rules of roofs hold: clear of the band along the edge, and nothing here may hide a street that its
// house leaves in sight (`hidesStreet`, from all four sides). Rails stand on roofs and in water: on ground a rail would say that there is
// no way, and there is one.

import { baysOn, hash2 } from "./terrain3d.js";
import { hidesStreet, PITCH } from "./signage.js";
import { massBefore } from "./cutaway.js";
import { kitsOf } from "./interior.js";
import { FACES, hungOn } from "./relief.js";

const WATER = 10;
// Half the ground each takes, and how high it stands.
export const LARGE = { tanks: [0.17, 0.17, 0.2], bigdish: [0.2, 0.2, 0.3], bigdome: [0.21, 0.21, 0.23], lantern: [0.13, 0.13, 0.09] };

// Which cells carry one: { kind, x, z, b, v }. `free(b)`: nothing is on that roof yet. `cfg`: tokens.dressing.landmarks.
export function landmarkPlan({ seed, size, tile, base, roofs, index, free }, cfg) {
  const out = [], seen = new Set(), h = (salt, a, b = 0) => hash2(seed ^ salt, a, b);
  const fits = (b, kind) => {
    const [hx, hz, high] = LARGE[kind], { inset } = roofs.at(b), room = (lo, hi, from, to, half) => [lo + from + half, hi - to - half], [x0, x1] = room(b.x0, b.x1, inset[1], inset[0], hx), [z0, z1] = room(b.z0, b.z1, inset[3], inset[2], hz);
    if (x0 > x1 || z0 > z1) return null;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    for (const [ax, az] of [[Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]]) if (hidesStreet(index, tile, { x, z, ax, az, half: hx, low: b.h, high: b.h + high })) return null;
    return { kind, x, z, b, y: b.h, v: h(0x8a03, b.x, b.y) };
  };
  // The first of these cells, in an order of its own, where it has room.
  const place = (cells, kind) => {
    for (const b of [...cells].sort((p, q) => h(0x8a02, p.x, p.y) - h(0x8a02, q.x, q.y))) { const got = free(b) ? fits(b, kind) : null; if (got) { out.push(got); return true; } }
    return false;
  };
  const lots = new Map();
  for (const b of base.values()) { if (!lots.has(b.lot)) lots.set(b.lot, []); lots.get(b.lot).push(b); }
  for (const [lot, cells] of lots) {
    const own = cfg.houses[cells[0].style];
    if (own && cells.length >= 2 && h(0x8a01, lot) < own.share) place(cells, own.kind);
  }
  // Research has one large dish or dome to a block, and not one to a house.
  for (const b of base.values()) {
    if (seen.has(b)) continue;
    const block = [b];
    seen.add(b);
    for (let i = 0; i < block.length; i++) for (const [dx, dy] of FACES) { const n = base.get((block[i].y + dy) * size + block[i].x + dx); if (n && !seen.has(n)) { seen.add(n); block.push(n); } }
    const mine = block.filter((c) => c.style === "research" && !out.some((t) => t.b === c));
    if (mine.length < cfg.blockLeast) continue;
    const kind = h(0x8a04, b.x, b.y) < 0.5 ? "bigdish" : "bigdome";
    if (!place(mine, kind)) place(mine, kind === "bigdish" ? "bigdome" : "bigdish");
  }
  return out;
}

// Lit shop windows without a sign, on street walls where nothing hangs. The shops with signs are terrain3d.js's: signage.js and loudness.js
// have weighed those, so these come after them and change none. `plan`: what hangs already.
export function displayPlan({ seed, base, road, plan, decor, facade }, cfg) {
  const out = [], hung = hungOn(plan, decor, facade, facade.storey), h = (salt, a, b) => hash2(seed ^ salt, a, b), half = cfg.wide / 2 + 0.03;
  for (const b of base.values()) FACES.forEach((dir, side) => {
    const [dx, dy] = dir;
    if (!road(b.x + dx, b.y + dy) || b.storeys < 2 || h(0x8d01 + side, b.x, b.y) >= (cfg.share[b.style] ?? 0)) return;
    const mid = dx ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2, wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0);
    if ((hung.get(`${side},${b.x},${b.y}`) ?? []).some((t) => t.from < mid + half && t.to > mid - half && t.low < 0.188)) return;
    out.push({ x: dx ? wall : mid, z: dx ? mid : wall, nx: dx, nz: dy, style: b.style, v: h(0x8d02, b.x, b.y) });
  });
  return out;
}

// Hooded lamps on the masonry of a ground floor, in pairs: { x, y, z, nx, nz, v }. They go where nothing hangs yet. `plan`: what does.
export function hoodPlan({ seed, base, road, plan, decor, facade }, cfg) {
  const out = [], hung = hungOn(plan, decor, facade, facade.storey), h = (salt, a, b) => hash2(seed ^ salt, a, b), { y, half, high } = cfg;
  for (const b of base.values()) FACES.forEach((dir, side) => {
    const [dx, dy] = dir;
    if (!road(b.x + dx, b.y + dy) || h(0x8b01 + side, b.x, b.y) >= (cfg.share[b.style] ?? 0)) return;
    const [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0), { bays } = baysOn(b, dir), taken = hung.get(`${side},${b.x},${b.y}`) ?? [];
    const third = Math.max(1, Math.round(bays / 3));
    for (const i of new Set([third, bays - third])) {
      const along = from + (i / bays) * (to - from);
      if (taken.some((t) => t.from < along + half + 0.02 && t.to > along - half - 0.02 && t.low < y + high && t.high > y - high)) continue;
      out.push({ x: dx ? wall : along, z: dx ? along : wall, y, nx: dx, nz: dy, style: b.style, v: h(0x8b02, b.x + i, b.y) });
    }
  });
  return out;
}

// Rails: along the edges of some roofs, on the crest of their band, and round water, in the water's own cell. { x, y, z, alongX, long, high }.
// `foot`: how far its posts go down under y, through the band to the roof, since a slow machine draws no band.
export function railPlan({ seed, size, tile, base, roofs, groundAt }, cfg) {
  const out = [], h = (salt, a, b = 0) => hash2(seed ^ salt, a, b);
  for (const b of base.values()) {
    const { sides, band } = roofs.at(b);
    if (b.cap || h(0x8c01, b.lot) >= (cfg.roofs[b.style] ?? 0)) continue;
    const [off, up] = band.at(-2), inner = off - 0.005;
    sides.forEach((kind, side) => {
      if (kind !== "edge") return;
      const [dx, dz] = FACES[side], [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], ends = dx ? [sides[3], sides[2]] : [sides[1], sides[0]], a = from + (ends[0] === "edge" ? inner : 0), c = to - (ends[1] === "edge" ? inner : 0), wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dz > 0 ? b.z1 : b.z0), at = wall - (dx + dz) * inner;
      // Never higher over the roof than it is in from the edge.
      out.push({ kind: "roof", b, x: dx ? at : (a + c) / 2, z: dx ? (a + c) / 2 : at, y: b.h + up, alongX: !dx, long: c - a, high: Math.min(cfg.high, inner - up), foot: up });
    });
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (tile(x, y) !== WATER) continue;
    for (const [dx, dy] of FACES) {
      const n = tile(x + dx, y + dy);
      if (n === WATER || n === -1 || n === 4) continue;
      const rx = x + 0.5 + dx * (0.5 - cfg.inWater), rz = y + 0.5 + dy * (0.5 - cfg.inWater);
      out.push({ kind: "quay", x: rx, z: rz, y: groundAt(x + 0.5 + dx * 0.505, y + 0.5 + dy * 0.505), alongX: dx === 0, long: 1, high: cfg.quay });
    }
  }
  return out;
}

// ── The front beside a site (IN-4, specs/13, D59) ─────────────────────────────
// The house next to a site wears the sign and the door of the place that the site is: { siteId, kind, x, z, nx, nz, b, wide }. The door is SHUT and
// has no light: doors that open are the lit kiosks. The site's own marker stays what it is and says the rest.
//
// Which wall: a free one, near, and one that the first view shows; a second on the other side, for whoever has turned the city. `hung`: what
// hangs on the walls already (relief.js), in whose place nothing goes. `cfg`: tokens.dressing.fronts.
const NOT_BEFORE = [4, 5, 7, WATER, -1];                    // other houses, doors that open, a checkpoint, water, the edge of the map
export function frontPlan({ sites, traits, size, tile, base, index, hung }, cfg) {
  if (!sites?.length || !traits) return [];
  const out = [], taken = new Set(), kinds = kitsOf(sites, traits), { wide, least, top, reach } = cfg;
  const wallsBy = (site) => {
    const list = [];
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const b = base.get((site.cellY + dy) * size + site.cellX + dx);
      if (!b || site.cellX + dx < 0 || site.cellX + dx >= size || b.h < top + 0.02) continue;
      FACES.forEach(([nx, nz], side) => {
        const from = nx ? b.z0 : b.x0, to = nx ? b.z1 : b.x1, mid = (from + to) / 2, half = Math.min(wide, to - from - 0.04) / 2, fx = b.x + nx, fy = b.y + nz, key = `${side},${b.x},${b.y}`;
        if (NOT_BEFORE.includes(tile(fx, fy)) || 2 * half < least || taken.has(key) || (hung.get(key) ?? []).some((t) => t.from < mid + half && t.to > mid - half && t.low < top)) return;
        const wall = nx ? (nx > 0 ? b.x1 : b.x0) : (nz > 0 ? b.z1 : b.z0), t = { siteId: site.id, kind: kinds.get(site.id), x: nx ? wall : mid, z: nx ? mid : wall, nx, nz, b, wide: 2 * half, key };
        // How much of it the houses before it leave in sight, in the first view or in the one from behind.
        const first = nx + nz > 0, seen = [0.08, 0.2, top - 0.1].filter((y) => !massBefore(index, t.x + nx * 0.02, y, t.z + nz * 0.02, first ? Math.PI / 4 : (5 * Math.PI) / 4, PITCH)).length / 3;
        const far = Math.abs(fx - site.cellX) + Math.abs(fy - site.cellY);
        // Right behind the marker it is hidden by it; a yard has tanks and pipes before its walls.
        list.push({ t, first, seen, cost: (far || 1.2) + (tile(fx, fy) === 8 ? 2.5 : 0) + (1 - seen) * 3 });
      });
    }
    return list.sort((p, q) => p.cost - q.cost);
  };
  for (const site of [...sites].sort((a, b) => a.id - b.id)) for (const first of [true, false]) {
    const list = wallsBy(site), got = list.find((w) => w.first === first) ?? (first ? list[0] : null);
    if (!got || (!first && got.cost > cfg.second)) continue;
    taken.add(got.t.key); out.push(got.t);
  }
  return out;
}
