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
export const PITCH = Math.PI / 4;
const SIDES = [1, 3, 5, 7].map((k) => (k * Math.PI) / 4);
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
  const signs = [], offers = [], roofs = new Set(), h = (salt, x, y) => hash2(seed ^ salt, x, y), index = massIndex(instances, size);
  const pick = (list, v) => list[Math.floor(v * list.length) % list.length];
  const lotOf = (b, salt) => hash2(seed ^ salt, b.lot, 0);
  // Close to another district a street grows quiet, so that one does not write over the other.
  const calm = (b, reach) => FACES.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]).every(([dx, dy]) => (styleAt(b.x + dx * reach, b.y + dy * reach) ?? b.style) === b.style);
  // What is added for a quiet street stays out of the pictures of the next district.
  const deep = (b) => [1, 2, 3, 4].every((reach) => calm(b, reach));
  const wallOf = (b, [dx, dy]) => (dx ? Math.abs((dx > 0 ? b.x1 : b.x0) - b.x - 0.5) : Math.abs((dy > 0 ? b.z1 : b.z0) - b.y - 0.5));
  const onWall = (b, [dx, dy], up, off, along = 0) => ({ x: b.x + 0.5 + dx * (wallOf(b, [dx, dy]) + off) + (dx ? 0 : along), y: up,
    z: b.y + 0.5 + dy * (wallOf(b, [dx, dy]) + off) + (dy ? 0 : along), nx: dx, nz: dy, style: b.style });

  // Two of them side by side would be one long muddle.
  const crowded = (b) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => roofs.has((b.y + dy) * size + b.x + dx)));
  const lots = new Map();
  for (const b of base.values()) { if (!lots.has(b.lot)) lots.set(b.lot, []); lots.get(b.lot).push(b); }

  // A sign of this kind on this roof, or null where it would hide a street.
  function onRoof(b, own, kind, { hues, picture, v }) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, spanX = b.x1 - b.x0, spanZ = b.z1 - b.z0, long = Math.max(spanX, spanZ) - 0.06;
    const hides = (at) => hidesStreet(index, tile, { x: cx, z: cz, low: b.h, ...at });
    const [nx, nz] = spanX >= spanZ ? [0, 1] : [1, 0];     // along the longer side, in the middle of the roof
    const sign = { kind, x: cx, z: cz, hex: pick(hues, h(0x51a4, b.x, b.y)), v, mode: "steady", foot: b.h, pool: [spanX / 2, spanZ / 2], style: b.style, piece: `roof ${b.x},${b.y}` };
    const written = { ...sign, picture, cell: own.cell, mode: h(0x51a5, b.x, b.y) < own.run ? "run" : "steady" };
    if (kind === "pylon") {
      for (let count = 5; count >= 3; count--) {
        const y = b.h + PYLON_FOOT + (count * own.cell) / 2, half = own.cell * 0.75, corner = Math.SQRT1_2;
        if ([[corner, corner], [corner, -corner]].some(([ax, az]) => hides({ ax, az, half, high: y + (count * own.cell) / 2 }))) continue;
        return { ...written, y, nx: 1, nz: 0, count };
      }
      return null;
    }
    if (kind === "crown") {
      const count = Math.min(6, Math.floor(long / own.cell)), y = b.h + CROWN_FOOT + own.cell / 2;
      return count < 3 || hides({ ax: nz, az: nx, half: (count * own.cell) / 2, high: y + own.cell / 2 }) ? null : { ...written, y, nx, nz, count };
    }
    if (kind === "billboard") {
      const wide = Math.min(0.64, long), high = wide / 2, y = b.h + CROWN_FOOT + high / 2;
      return hides({ ax: nz, az: nx, half: wide / 2, high: y + high / 2 }) ? null : { ...sign, y, nx, nz, wide, high };
    }
    return { kind, x: cx, y: b.h + 0.004, z: cz, nx: 0, nz: 1, turn: Math.floor(h(0x51a6, b.x, b.y) * 4), cell: 0.3, count: 2, hex: cfg.stencil, picture, v, mode: "steady", style: b.style };
  }

  function line(b, own, [dx, dy], up, off, more) {
    const [from, to] = dx ? [b.z0, b.z1] : [b.x0, b.x1], mid = (from + to) / 2, wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0);
    return { kind: "tube", x: dx ? wall + dx * off : mid, z: dx ? mid : wall + dy * off, y: up, nx: dx, nz: dy, long: to - from,
      hex: pick(own.hues ?? cfg.styles[b.style].neon, lotOf(b, 0x51b2)), v: lotOf(b, 0x51b3), style: b.style, piece: `lot ${b.lot}`, ...more };
  }
  const ledge = (b, own) => (b.storeys < 4 ? [] : FACES.filter(([dx, dy]) => road(b.x + dx, b.y + dy))
    .map((dir) => line(b, own, dir, 3 * cfg.storey + 0.012, 0.012, { mode: lotOf(b, 0x51b4) < cfg.faulty ? "neon" : "steady" })));

  // ── On towers ── the edge of every step of one, or its name on the highest roof, in the colour of its house. First, because they are few.
  for (const t of instances) {
    const own = t.up !== undefined && cfg.signage[t.style]?.tower;
    if (!own || !calm(t, 1)) continue;
    const b = { ...t, h: t.lift + t.h }, hues = [pick(cfg.signage[t.style].hues ?? cfg.styles[t.style].neon, lotOf(t, 0x51b2))], roll = lotOf(t, 0x51e1), at = { x: Math.floor((t.x0 + t.x1) / 2), y: Math.floor((t.z0 + t.z1) / 2) };
    if (roll < (own.outline ?? 0)) FACES.forEach((dir) => signs.push(line(b, { hues }, dir, b.h + (t.last ? 0.036 : 0.012), -0.012, { mode: "steady", foot: b.h, roof: true, on: t, piece: `tower ${t.lot}` })));
    else if (t.last && roll > 1 - (own.crown ?? 0) && !crowded(at)) {
      const sign = onRoof(b, { cell: 0.17, run: 0.3 }, "crown", { hues, picture: pick(pictures[t.style], h(0x51a1, t.x, t.y)), v: roll });
      if (sign) { signs.push({ ...sign, on: t }); roofs.add(at.y * size + at.x); }
    }
  }

  for (const b of base.values()) {
    const own = cfg.signage[b.style];
    if (!own) continue;
    const hues = own.hues ?? cfg.styles[b.style].neon, key = b.y * size + b.x;
    const picture = pick(pictures[b.style], h(0x51a1, b.x, b.y)), v = h(0x51a2, b.x, b.y);
    const quiet = own.calm && !calm(b, own.calm);

    // ── On the roof ──
    if (!busy.has(key) && !quiet && !crowded(b)) {
      const roll = h(0x51a3, b.x, b.y), kind = roll < (own.pylon ?? 0) ? "pylon" : roll < (own.pylon ?? 0) + (own.crown ?? 0) ? "crown"
        : roll > 1 - (own.board ?? 0) ? "billboard" : roll > 1 - (own.mark ?? 0) ? "mark" : null;
      const sign = kind && onRoof(b, own, kind, { hues, picture, v });
      if (sign) { signs.push(sign); roofs.add(key); }
    }
    // What may be added where the street is quiet (loudness.js), asked in an order of its own.
    if (!busy.has(key) && deep(b) && !roofs.has(key) && h(0x51d1, b.x, b.y) < (own.offer ?? 0)) {
      offers.push([h(0x51d2, b.x, b.y), () => [onRoof(b, own, h(0x51d3, b.x, b.y) < 0.5 ? "crown" : "pylon", { hues, picture, v })].filter(Boolean)]);
    }

    // ── Along edges and ledges: one colour and one habit for a whole house ──
    const lot = lotOf(b, 0x51b1), outline = lots.get(b.lot).length <= OUTLINED ? own.outline ?? 0 : 0;
    if (lot < outline && !quiet && !b.cap) {
      FACES.forEach((dir) => {
        const next = base.get((b.y + dir[1]) * size + b.x + dir[0]);
        if (!next || next.h < b.h - 0.03) signs.push(line(b, own, dir, b.h + 0.036, -0.012, { mode: "steady", foot: b.h, roof: true }));
      });
    } else if (lot < outline + (own.ledge ?? 0)) signs.push(...ledge(b, own));
    else if (b === lots.get(b.lot)[0] && lotOf(b, 0x51d1) < (own.offer ?? 0) && lots.get(b.lot).every(deep)) offers.push([lotOf(b, 0x51d2), () => lots.get(b.lot).flatMap((c) => ledge(c, own))]);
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
  return { signs, offers: offers.sort((a, b) => a[0] - b[0]).map(([, make]) => make) };
}
// A tube round the roof of a house larger than this many cells is a runway.
const OUTLINED = 6;
export const PYLON_FOOT = 0.07, CROWN_FOOT = 0.05;
