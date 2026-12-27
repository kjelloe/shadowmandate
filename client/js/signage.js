// client/js/signage.js — where a district writes, in light or in paint (S15; D84).
//
// The camera looks down, so most of a picture is roofs: what is to be seen from all four
// sides has to stand on them. Each district has a language of its own. Commercial writes
// on towers, along edges and on both streets of a corner house; research draws thin lines;
// people hang a small sign beside their door; works and port paint their roofs and light
// their gates; offices of state light the door and write nothing.
//
// This says WHAT hangs WHERE, from the static city alone. dressing.js draws it.
//
// NOTHING ON A ROOF HIDES A STREET. A sign may only cover ground that its house covers
// already, from each of the four sides (`hidesStreet`).

import { hash2 } from "./terrain3d.js";
import { massIndex, massBefore } from "./cutaway.js";

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const PITCH = Math.PI / 4, SIDES = [1, 3, 5, 7].map((k) => (k * Math.PI) / 4);
const BLOCK = 4, PERSON = 0.19;
export const ROOF_SIGNS = ["pylon", "crown", "billboard"];

// Does a flat or round thing at (x, z), `half` wide along (ax, az) and reaching from `low`
// to `high`, cover anybody on the ground whom the buildings leave in sight?
export function hidesStreet(index, tile, { x, z, ax = 1, az = 0, half, low, high }) {
  for (const azimuth of SIDES) {
    const dx = Math.sin(azimuth), dz = Math.cos(azimuth);
    for (const along of [-half, 0, half]) {
      for (let y = high; y >= low; y -= 0.05) {
        for (const up of [0.01, PERSON / 2, PERSON]) {
          const back = (y - up) / Math.tan(PITCH), gx = x + ax * along - dx * back, gz = z + az * along - dz * back;
          const t = tile(Math.floor(gx), Math.floor(gz));
          if (t !== BLOCK && t !== -1 && !massBefore(index, gx, up, gz, azimuth, PITCH)) return true;
        }
      }
    }
  }
  return false;
}

// `base`: cell -> its building box. `busy`: cells whose roof carries something already.
// `styles`: tokens.terrain.districtStyles. `cfg`: tokens.dressing.
export function signagePlan({ size, seed, tile, road, base, busy, instances, decor, styleAt, pictures }, cfg) {
  const signs = [], roofs = new Set(), h = (salt, x, y) => hash2(seed ^ salt, x, y), index = massIndex(instances, size);
  const pick = (list, v) => list[Math.floor(v * list.length) % list.length];
  const lotOf = (b, salt) => hash2(seed ^ salt, b.lot, 0);
  // Close to another district a street grows quiet, so that one does not write over the other.
  const calm = (b, reach) => FACES.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]).every(([dx, dy]) => (styleAt(b.x + dx * reach, b.y + dy * reach) ?? b.style) === b.style);
  const wallOf = (b, [dx, dy]) => (dx ? Math.abs((dx > 0 ? b.x1 : b.x0) - b.x - 0.5) : Math.abs((dy > 0 ? b.z1 : b.z0) - b.y - 0.5));
  const onWall = (b, [dx, dy], up, off, along = 0) => ({ x: b.x + 0.5 + dx * (wallOf(b, [dx, dy]) + off) + (dx ? 0 : along), y: up,
    z: b.y + 0.5 + dy * (wallOf(b, [dx, dy]) + off) + (dy ? 0 : along), nx: dx, nz: dy, style: b.style });

  // Two of them side by side would be one long muddle.
  const crowded = (b) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => roofs.has((b.y + dy) * size + b.x + dx)));
  const lots = new Map();
  for (const b of base.values()) lots.set(b.lot, (lots.get(b.lot) ?? 0) + 1);

  for (const b of base.values()) {
    const own = cfg.signage[b.style];
    if (!own) continue;
    const hues = own.hues ?? cfg.styles[b.style].neon, key = b.y * size + b.x;
    const picture = pick(pictures[b.style], h(0x51a1, b.x, b.y)), v = h(0x51a2, b.x, b.y);
    const streets = FACES.filter(([dx, dy]) => road(b.x + dx, b.y + dy)), quiet = own.calm && !calm(b, own.calm);

    // ── On the roof ──
    if (!busy.has(key) && !quiet && !crowded(b)) {
      const roll = h(0x51a3, b.x, b.y), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hex = pick(hues, h(0x51a4, b.x, b.y));
      if (roll < (own.pylon ?? 0)) {
        for (let count = 5; count >= 3; count--) {
          const y = b.h + PYLON_FOOT + (count * own.cell) / 2, half = own.cell * 0.75, corner = Math.SQRT1_2;
          if ([[corner, corner], [corner, -corner]].some(([ax, az]) => hidesStreet(index, tile, { x: cx, z: cz, ax, az, half, low: b.h, high: y + (count * own.cell) / 2 }))) continue;
          signs.push({ kind: "pylon", x: cx, y, z: cz, nx: 1, nz: 0, cell: own.cell, count, hex, picture, v, mode: h(0x51a5, b.x, b.y) < own.run ? "run" : "steady", foot: b.h,
            pool: [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2], style: b.style });
          roofs.add(key);
          break;
        }
      } else if (roll < (own.pylon ?? 0) + (own.crown ?? 0)) {
        // Along the longer side, in the middle of the roof.
        const wideX = b.x1 - b.x0 >= b.z1 - b.z0, room = Math.max(b.x1 - b.x0, b.z1 - b.z0) - 0.06, count = Math.min(6, Math.floor(room / own.cell));
        const y = b.h + CROWN_FOOT + own.cell / 2, [nx, nz] = wideX ? [0, 1] : [1, 0];
        if (count >= 3 && !hidesStreet(index, tile, { x: cx, z: cz, ax: nz, az: nx, half: (count * own.cell) / 2, low: b.h, high: y + own.cell / 2 })) {
          signs.push({ kind: "crown", x: cx, y, z: cz, nx, nz, cell: own.cell, count, hex, picture, v, mode: h(0x51a5, b.x, b.y) < own.run ? "run" : "steady", foot: b.h,
            pool: [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2], style: b.style });
          roofs.add(key);
        }
      } else if (roll > 1 - (own.board ?? 0)) {
        const wideX = b.x1 - b.x0 >= b.z1 - b.z0, [nx, nz] = wideX ? [0, 1] : [1, 0], wide = Math.min(0.64, Math.max(b.x1 - b.x0, b.z1 - b.z0) - 0.06), high = wide / 2, y = b.h + CROWN_FOOT + high / 2;
        if (!hidesStreet(index, tile, { x: cx, z: cz, ax: nz, az: nx, half: wide / 2, low: b.h, high: y + high / 2 })) {
          signs.push({ kind: "billboard", x: cx, y, z: cz, nx, nz, wide, high, hex, v, mode: "steady", foot: b.h, pool: [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2], style: b.style });
          roofs.add(key);
        }
      } else if (roll > 1 - (own.mark ?? 0)) {
        signs.push({ kind: "mark", x: cx, y: b.h + 0.004, z: cz, nx: 0, nz: 1, turn: Math.floor(h(0x51a6, b.x, b.y) * 4), cell: 0.3, count: 2, hex: cfg.stencil, picture, v, mode: "steady", style: b.style });
        roofs.add(key);
      }
    }

    // ── Along edges and ledges: one colour and one habit for a whole house ──
    const lot = lotOf(b, 0x51b1), lit = pick(hues, lotOf(b, 0x51b2)), outline = lots.get(b.lot) <= OUTLINED ? own.outline ?? 0 : 0;
    const line = (dir, up, off, more) => {
      const [dx, dy] = dir, [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], mid = (from + to) / 2, wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0);
      signs.push({ kind: "tube", x: dx ? wall + dx * off : mid, z: dx ? mid : wall + dy * off, y: up, nx: dx, nz: dy, long: to - from, hex: lit, v: lotOf(b, 0x51b3), style: b.style, ...more });
    };
    if (lot < outline && !quiet) {
      FACES.forEach((dir) => {
        const next = base.get((b.y + dir[1]) * size + b.x + dir[0]);
        if (!next || next.h < b.h - 0.03) line(dir, b.h + 0.036, -0.012, { mode: "steady", foot: b.h, roof: true });
      });
    } else if (lot < outline + (own.ledge ?? 0) && b.storeys >= 4) {
      for (const dir of streets) line(dir, 3 * cfg.storey + 0.012, 0.012, { mode: lotOf(b, 0x51b4) < cfg.faulty ? "neon" : "steady" });
    }
  }

  // ── At the door ──
  for (const d of decor) {
    const own = cfg.signage[d.style];
    if (d.kind !== "door" || !own?.door || h(0x51c1, d.x, d.y) >= own.door.share) continue;
    const b = base.get(d.y * size + d.x), dir = [d.dirX, d.dirZ], hues = own.hues ?? cfg.styles[d.style].neon ?? [cfg.badge], hex = pick(hues, h(0x51c2, d.x, d.y));
    const common = { hex, picture: pick(pictures[d.style], h(0x51c3, d.x, d.y)), v: h(0x51c4, d.x, d.y), mode: "steady" };
    if (own.door.kind === "hanger") signs.push({ kind: "hanger", ...onWall(b, dir, 0.36, 0.085, 0.14), cell: 0.12, count: 1, ...common });
    if (own.door.kind === "gate") signs.push({ kind: "gate", ...onWall(b, dir, 0.3, 0.016), long: 0.24, ...common });
    if (own.door.kind === "posts") for (const along of [-0.13, 0.13]) signs.push({ kind: "post", ...onWall(b, dir, 0.27, 0.012, along), long: 0.16, ...common });
  }
  return { signs, roofs };
}
// A tube round the roof of a house larger than this many cells is a runway.
const OUTLINED = 6;
export const PYLON_FOOT = 0.07, CROWN_FOOT = 0.05;
