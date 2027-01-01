// client/js/dressing.js — what stands on the roofs, hangs on the walls and lines the
// streets (CF-6, specs/10 3.9, 5.4, 5.5; S15). Scenery from the static city alone.
//
// Two halves. `dressingPlan` is pure: it says WHAT stands WHERE, and that is what the
// tests read. `buildDressing` turns the plan into a few meshes.
//
// THE HONESTY RULE HOLDS. On the ground, things stand on the frontage nobody can walk
// on, or on the kerb line outside the 0.2 ring round a cell's centre; none is higher
// than a person except a tree and a lamp, and all of it opens in front of the
// operative. Overhead things begin 0.55 cell up (Q71).

import * as THREE from "three";
import { hash2, hexRgb, TRAIT_STYLES, SETBACK, LAMP_H, lampReach, fadeTexture, roundOnRoof, gardenBox, GARDEN_H } from "./terrain3d.js";
import { CHUNK, createPiles, pour } from "./bake.js";
import { createSignPile, glyphTile, pictureTile, placeTile, LETTER_WIDE, TUBE_WIDE } from "./signs.js";
import { grandSigns, heroBoards, beside, layBoard } from "./grand.js";
import { signagePlan, hidesStreet, PYLON_FOOT, CROWN_FOOT } from "./signage.js";
import { balanceSigns } from "./loudness.js";
import { massIndex } from "./cutaway.js";
import { roofPlan, deckOver, hungOn } from "./relief.js";
import { yardPlan, YARD_SPANS } from "./yards.js";
import { createRoom, boxOfThing, boxOfRail, boxOfSign, boxOfDecor } from "./roofroom.js";
import { postPlan, frameGround } from "./houses.js";
import { depthPlan, outAt, archRise } from "./fronts.js";
import { landmarkPlan, slopePlan, displayPlan, hoodPlan, railPlan, frontPlan } from "./landmarks.js";

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const STREET = 1, TRANSIT = 6, BLOCK = 4;

// What a district puts on its roofs, along its fronts and on its kerbs, with how often:
// the share of roof cells, and of places along a pavement. The first match of a hash
// against the running sum wins.
const ROOFS = {
  commercial: { ac: 0.3, duct: 0.16, vent: 0.16, stair: 0.12, dish: 0.08 },
  residential: { tower: 0.09, stair: 0.18, vent: 0.18, laundry: 0.14, dish: 0.14, ac: 0.08 },
  industrial: { bigvent: 0.24, duct: 0.3, skylight: 0.24, vent: 0.08 },
  port: { skylight: 0.24, duct: 0.16, bigvent: 0.12, crate: 0.2 },
  government: { solar: 0.24, ac: 0.18, stair: 0.12, flag: 0.06, vent: 0.1 },
  research: { solar: 0.18, dome: 0.1, dish: 0.16, ac: 0.22, vent: 0.1 },
};
const FRONTS = {
  commercial: { stall: 0.1, vending: 0.1, bin: 0.06, boxes: 0.06, planter: 0.03 },
  residential: { bench: 0.07, planter: 0.12, tree: 0.05, bike: 0.07, bin: 0.05 },
  industrial: { drums: 0.13, pallets: 0.12, pipes: 0.08, barrier: 0.07 },
  port: { crates: 0.15, coil: 0.08, drums: 0.05, barrier: 0.05 },
  government: { hedge: 0.16, bench: 0.05, plaque: 0.04 },
  research: { planter: 0.1, column: 0.08, vending: 0.03, bench: 0.03 },
};
const KERBS = {
  commercial: { bollard: 0.1, box: 0.05, hydrant: 0.03 },
  residential: { hydrant: 0.05, box: 0.05, post: 0.04 },
  industrial: { hazard: 0.14, box: 0.04 },
  port: { mooring: 0.14, hazard: 0.05 },
  government: { bollard: 0.32 },
  research: { bollard: 0.12, box: 0.05 },
};
const draw = (table, h) => {
  let sum = 0;
  for (const [kind, share] of Object.entries(table ?? {})) if (h < (sum += share)) return kind;
  return null;
};
// Half the ground each of them takes on a roof, along its front and from front to back; the tall ones want it flat.
export const SPANS = { ac: [0.165, 0.055], duct: [0.255, 0.18], vent: [0.082, 0.072], hatch: [0.045, 0.045], bigvent: [0.075, 0.075], stair: [0.09, 0.075], dish: [0.155, 0.07], tower: [0.1, 0.1], laundry: [0.155, 0.02],
  skylight: [0.219, 0.125], crate: [0.145, 0.065], solar: [0.15, 0.14], dome: [0.13, 0.13], flag: [0.125, 0.01], run: [0.5, 0.05], boiler: [0.12, 0.06], fans: [0.15, 0.055], tanks: [0.17, 0.17], bigdish: [0.2, 0.2], bigdome: [0.21, 0.21], lantern: [0.13, 0.13], panes: [0.2, 0.105], trunk: [0.62, 0.065], bend: [0.27, 0.17], flue: [0.05, 0.05] };
const TALL = new Set(["tower", "flag"]);
// Where a run of pipes may lie across two cells of one house, clear of their bands: [least, most].
const laneOf = (cells, alongZ, roofs) => [Math.max(...cells.map((c) => (alongZ ? c.x0 : c.z0) + (roofs?.at(c).inset[alongZ ? 1 : 3] ?? 0))) + 0.045, Math.min(...cells.map((c) => (alongZ ? c.x1 : c.z1) - (roofs?.at(c).inset[alongZ ? 0 : 2] ?? 0))) - 0.045];
// The pictures each district's signs show: its own language, whoever reads it.
export const DISTRICT_PICTURES = {
  commercial: ["bowl", "ring"], residential: ["moon", "leaf"], industrial: ["gear", "bolt"],
  port: ["hook", "waves"], government: ["shield", "columns"], research: ["flask", "cells"],
};

// `roads`: roadFeatures' lists. `blocks`: blockMassing's instances and decor. `sites`: where jobs are, of the city's plan (every page has them all).
export function dressingPlan({ tiles, size, seed, districts, blocks, roads, sites = null, groundAt = () => 0.03 }, cfg) {
  const styleAt = (x, y) => (districts?.owner ? TRAIT_STYLES[districts.traits[districts.owner[y * size + x]]] ?? null : null);
  const tile = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]);
  const road = (x, y) => tile(x, y) === STREET || tile(x, y) === TRANSIT;
  const h = (salt, x, y) => hash2(seed ^ salt, x, y);
  const out = { studs: [], air: [], roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], signs: [], vents: [], lamps: [], displays: [], hoods: [], rails: [], yard: [], fronts: [], posts: [], glazing: [], patches: [], outs: [], feet: [], glass: [], light: [] };

  const base = new Map(), onTop = new Set(), index = massIndex(blocks.instances, size);
  for (const b of blocks.instances) if (b.sub) onTop.add(b.y * size + b.x); else base.set(b.y * size + b.x, b);
  const capped = new Set(blocks.instances.filter((b) => b.cap).map((b) => b.y * size + b.x)), busy = new Set([...onTop, ...capped, ...blocks.decor.filter((d) => ["mast", "tank", "garden"].includes(d.kind)).map((d) => d.y * size + d.x)]);
  const written = signagePlan({ size, seed, tile, road, base, busy, instances: blocks.instances, decor: blocks.decor, styleAt, pictures: DISTRICT_PICTURES }, cfg);
  out.signs.push(...written.signs);

  // ── The large ones ──
  const worn = new Set(blocks.decor.filter((d) => ["balcony", "pipes"].includes(d.kind)).map((d) => `${d.x},${d.y}`));
  const inHues = Object.fromEntries(TRAIT_STYLES.map((s) => [s, cfg.styles?.[s]?.neon ?? cfg.signage[s]?.hues ?? [cfg.badge]]));
  const boardsOf = (boards) => (cfg.grand.board && districts?.owner ? heroBoards(boards, { size, seed, road, base, taken: worn, districtAt: (x, y) => (styleAt(x, y) === "commercial" ? districts.owner[y * size + x] : null), small: new Set(blocks.decor.filter((d) => d.kind === "neon").map((d) => `${d.x},${d.y}`)), hues: inHues, pictures: DISTRICT_PICTURES }, cfg.grand) : boards);
  const grand = boardsOf(grandSigns({ size, seed, tile, road, base, taken: worn, doors: new Set(blocks.decor.filter((d) => d.kind === "door").map((d) => `${d.x},${d.y}`)), hues: inHues, pictures: DISTRICT_PICTURES }, cfg.grand)), under = new Set(grand.flatMap((s) => s.cells));
  out.signs.push(...grand);
  // What the wall under a board would have had. It hangs there if the board has to go (loudness.js).
  const behind = new Map([...under].map((cell) => [cell, []])), hang = (x, y, s) => (behind.get(`${x},${y}`) ?? out.signs).push(s);
  for (const s of grand) s.instead = s.cells.map((cell) => behind.get(cell));

  // ── Walls and signs ──
  const wallOf = (b, dx, dy) => (dx ? Math.abs((dx > 0 ? b.x1 : b.x0) - b.x - 0.5) : Math.abs((dy > 0 ? b.z1 : b.z0) - b.y - 0.5));
  const otherStreets = (d) => FACES.filter(([dx, dy]) => (dx !== d.dirX || dy !== d.dirZ) && road(d.x + dx, d.y + dy))
    .map(([dx, dy]) => ({ dirX: dx, dirZ: dy, wall: wallOf(base.get(d.y * size + d.x), dx, dy) }));
  const signed = new Set(blocks.decor.filter((d) => d.kind === "neon").map((d) => `${d.x},${d.y}`));
  const taken = new Set();               // "x,y" of building cells whose front is spoken for
  for (const d of blocks.decor) {
    if (d.kind === "door" || d.kind === "shopfront" || d.kind === "bin") taken.add(`${d.x},${d.y}`);
    const at = (up, off, along = 0, on = d) => ({ x: d.x + 0.5 + on.dirX * (on.wall + off) + (on.dirX ? 0 : along), y: up, z: d.y + 0.5 + on.dirZ * (on.wall + off) + (on.dirZ ? 0 : along) });
    const hue = (salt) => {
      const list = cfg.styles?.[d.style]?.neon ?? [];
      return list.length ? list[Math.floor(h(salt, d.x, d.y) * list.length) % list.length] : null;
    };
    if (d.kind === "neon" && hue(0x7e02)) {
      const blade = d.variant < 0.6, n = 3 + Math.floor(h(0x7e03, d.x, d.y) * 4);
      const cell = cfg.styles[d.style].signCell ?? 0.1, tall = blade ? Math.min(n * cell, d.top - 0.42) : cell;
      if (tall < cell * 2 && blade) continue;
      const y = blade ? Math.max(0.36 + tall / 2, Math.min(d.top - tall / 2 - 0.06, 0.45 + tall / 2 + d.variant * 0.4)) : Math.min(d.top - 0.12, 0.42 + d.variant * 0.5);
      // A house on a corner says it in both streets.
      const walls = [d, ...otherStreets(d)], most = walls.length > 1 ? Math.floor((1 - 2 * SETBACK) / cell) : 9;
      for (const on of walls) hang(d.x, d.y, { kind: blade ? "blade" : "banner", ...at(y, blade ? cell / 2 + 0.025 : 0.022, 0, on), nx: on.dirX, nz: on.dirZ, style: d.style, piece: `wall ${d.x},${d.y}`, cell, count: blade ? Math.floor(tall / cell) : Math.min(most, 4 + Math.floor(h(0x7e04, d.x, d.y) * 3)),
        hex: hue(0x7e02), picture: DISTRICT_PICTURES[d.style][Math.floor(h(0x7e05, d.x, d.y) * 2)], v: h(0x7e06, d.x, d.y), mode: h(0x7e07, d.x, d.y) < cfg.faulty ? "neon" : "steady" });
    } else if (d.kind === "shopfront") {
      out.signs.push({ kind: "shop", ...at(0.29, 0.012), nx: d.dirX, nz: d.dirZ, cell: 0.062, count: 4 + Math.floor(h(0x5a10, d.x, d.y) * 2), hex: cfg.styles[d.style].shopfront,
        picture: DISTRICT_PICTURES[d.style][Math.floor(h(0x5a11, d.x, d.y) * 2)], v: h(0x5a12, d.x, d.y), mode: h(0x5a13, d.x, d.y) < cfg.faulty / 2 ? "neon" : "steady" });
    } else if (d.kind === "mast") {
      const [mx, mz] = roundOnRoof(d, base.get(d.y * size + d.x));
      out.lamps.push({ x: mx, y: d.top + d.h + 0.02, z: mz, hex: cfg.beacon, radius: 0.09, strength: 0.8, mode: "beacon", phase: h(0x0a58, d.x, d.y), floor: 0 });
    }
  }
  // One of the masts of a crown has a light.
  for (const { cap } of blocks.instances) if (cap?.shape === "crown") out.lamps.push({ x: cap.x1 - 0.07, y: cap.y + cap.rise + 0.02, z: cap.z1 - 0.029 - cap.cut, hex: cfg.beacon, radius: 0.09, strength: 0.8, mode: "beacon", phase: cap.v, floor: 0 });
  for (const b of base.values()) {
    const bare = under.has(`${b.x},${b.y}`);
    FACES.forEach(([dx, dy], side) => {
      if (!road(b.x + dx, b.y + dy)) return;
      const wall = wallOf(b, dx, dy);
      const at = (up, off, along) => ({ x: b.x + 0.5 + dx * (wall + off) + (dx ? 0 : along), y: up, z: b.y + 0.5 + dy * (wall + off) + (dy ? 0 : along), nx: dx, nz: dy, style: b.style });
      // Beside a street a wall is shorter than its cell.
      const middle = dx ? b.y + 0.5 : b.x + 0.5, onWall = (along) => Math.max((dx ? b.z0 : b.x0) - middle + 0.05, Math.min((dx ? b.z1 : b.x1) - middle - 0.05, along));
      const r = h(0x3a11 + side, b.x, b.y);
      if (bare) { /* no fire escape and no box through a board */ } else if (["commercial", "residential"].includes(b.style) && b.storeys >= 3 && r < 0.13 && !taken.has(`${b.x},${b.y}`)) {
        out.wall.push({ kind: "escape", ...at(0, 0, 0.18), storeys: b.storeys });
      } else if (r < 0.62 && b.storeys >= 3 && b.style !== "government") {
        const n = 1 + Math.floor(h(0x3a12 + side, b.x, b.y) * 2);
        for (let i = 0; i < n; i++) out.wall.push({ kind: "unit", ...at((1 + Math.floor(h(0x3a13 + i, b.x, b.y) * (b.storeys - 1)) + 0.14) * cfg.storey, 0.025, onWall((h(0x3a15 + i, b.x, b.y) - 0.5) * 0.7)) });
      }
      // Works and port number their sheds; offices of state hang a badge.
      if (["industrial", "port"].includes(b.style) && h(0x3b11, b.x, b.y) < 0.3) {
        hang(b.x, b.y, { kind: "stencil", ...at(0.33, 0.004, 0), cell: 0.11, count: 2, hex: cfg.stencil, picture: DISTRICT_PICTURES[b.style][Math.floor(h(0x3b12, b.x, b.y) * 2)], v: h(0x3b13, b.x, b.y), mode: "steady" });
      }
      if (b.style === "government" && h(0x3b14, b.x, b.y) < 0.1) {
        hang(b.x, b.y, { kind: "badge", ...at(0.62, 0.012, 0), cell: 0.2, count: 1, hex: cfg.badge, picture: DISTRICT_PICTURES.government[Math.floor(h(0x3b15, b.x, b.y) * 2)], v: 0, mode: "steady" });
      }
      // Pictures that move, on a wall. Those on a roof are signage.js's.
      if (b.style === "commercial" && !taken.has(`${b.x},${b.y}`) && !signed.has(`${b.x},${b.y}`) && h(0x3b16, b.x, b.y) < cfg.screens) {
        const list = cfg.styles.commercial.neon;
        hang(b.x, b.y, { kind: "screen", piece: `screen ${b.x},${b.y},${side}`, ...at(Math.min(b.h - 0.2, 0.8), 0.02, 0), wide: 0.44, high: 0.24,
          hex: list[Math.floor(h(0x3b17, b.x, b.y) * list.length) % list.length], v: h(0x3b18, b.x, b.y), mode: "steady" });
      }
    });
  }

  // A clock tower tells the time to all four sides.
  for (const b of blocks.instances) if (b.tower === "clock") for (const [dx, dy] of FACES) {
    const wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dy > 0 ? b.z1 : b.z0), [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
    out.signs.push({ kind: "badge", x: dx ? wall + dx * 0.012 : mx, z: dx ? mz : wall + dy * 0.012, y: b.lift + b.h - 0.3, nx: dx, nz: dy, style: b.style, cell: 0.34, count: 1, hex: cfg.badge, picture: "clock", v: 0, mode: "steady" });
  }

  // A tube along a ledge ends where a board hangs over it.
  const wallAt = (s) => `${Math.floor(s.x - s.nx * 0.1)},${Math.floor(s.z - s.nz * 0.1)},${s.nx},${s.nz}`;
  const boards = new Set(out.signs.filter((s) => ["banner", "screen"].includes(s.kind) && Math.abs(s.y - 3 * cfg.storey) < 0.16).map(wallAt)
    .concat(grand.flatMap((s) => s.cells.map((c) => `${c},${s.nx},${s.nz}`))));
  const free = (s) => s.kind !== "tube" || s.roof || !boards.has(wallAt(s));
  for (const hero of grand.filter((s) => s.hero)) { const gone = beside(hero, out.signs, cfg.grand.board); out.signs = out.signs.filter((s) => !gone.has(s.piece)); }
  // No view louder than it may be, and quiet houses given something (loudness.js).
  out.signs = balanceSigns({ signs: out.signs.filter(free), offers: written.offers, free, road, size, index, keep: cfg.grand.keep }, cfg.loudness);
  const lettered = new Set(out.signs.filter((s) => s.pool || s.kind === "mark").map((s) => Math.floor(s.z) * size + Math.floor(s.x)));

  // ── The house beside a site (IN-4) ── on a wall that has room for it; a box or a stair on that wall goes.
  if (sites?.length) {
    const facade = { storey: cfg.storey, door: cfg.door };
    out.fronts = frontPlan({ sites, traits: districts?.traits, size, tile, base, index, hung: hungOn({ signs: out.signs, wall: [] }, blocks.decor, facade, cfg.storey) }, cfg.fronts)
      .map((t) => ({ ...t, y: groundAt(t.x + t.nx * 0.05, t.z + t.nz * 0.05) }));
    out.wall = out.wall.filter((w) => !out.fronts.some((t) => beforeFront(t, w, 0.13)));
  }

  // ── The frames of great halls ── on the strip before the street; what may hang elsewhere, and stands there, gives way.
  const halls = [...new Set(blocks.instances.map((b) => b.hall).filter(Boolean))], frame = cfg.frames;
  if (halls.length) {
    out.posts = postPlan(halls, { road, hung: hungOn({ signs: out.signs, fronts: out.fronts, wall: [] }, blocks.decor, { storey: cfg.storey, door: cfg.door }, cfg.storey) }, frame);
    out.wall = out.wall.filter((w) => !out.posts.some((t) => t.nx === w.nx && t.nz === w.nz && Math.abs(t.x - w.x) + Math.abs(t.z - w.z) < 0.25));
  }

  // ── Small cold lights: over doors, at crossings, and one that hangs in the air ──
  for (const d of blocks.decor) {
    if (d.kind !== "door" || h(0x6b01, d.x, d.y) >= (cfg.trim.share[d.style] ?? 0)) continue;
    out.signs.push({ kind: "trim", x: d.x + 0.5 + d.dirX * (d.wall + 0.016), y: 0.262, z: d.y + 0.5 + d.dirZ * (d.wall + 0.016), nx: d.dirX, nz: d.dirZ, long: cfg.trim.long, hex: cfg.trim.hex, v: h(0x6b02, d.x, d.y), mode: "steady", style: d.style });
  }

  // ── What stands out from the walls, and the foot under it (fronts.js) ── Fire escapes keep their place; a box hangs on the new wall, or goes.
  // Shop windows were here first; hooded lamps come last (below) and take what masonry is left.
  if (cfg.relief && cfg.displays) out.displays = displayPlan({ seed, base, road, plan: out, decor: blocks.decor, facade: { storey: cfg.storey, door: cfg.door } }, cfg.displays);
  if (cfg.relief && cfg.depth) {
    const hung = hungOn({ signs: out.signs, fronts: out.fronts, posts: out.posts, displays: out.displays, wall: out.wall.filter((w) => w.kind === "escape") }, blocks.decor, { storey: cfg.storey, door: cfg.door }, cfg.storey);
    Object.assign(out, depthPlan({ seed, size, base, road, hung, styles: cfg.styles, storey: cfg.storey }, cfg.depth));
    const by = Map.groupBy(out.outs, (t) => `${t.nx},${t.nz},${t.b.x},${t.b.y}`), sides = (w) => by.get(`${w.nx},${w.nz},${Math.floor(w.x - w.nx * 0.1)},${Math.floor(w.z - w.nz * 0.1)}`) ?? [];
    out.wall = out.wall.flatMap((w) => {
      if (w.kind !== "unit") return [w];
      const l = w.nx ? w.z : w.x, near = sides(w).filter((t) => l + 0.042 > t.from && l - 0.042 < t.to && w.y + 0.058 > t.y0 - Math.SQRT2 * t.by && w.y - 0.06 < (t.top ?? t.y1)), on = outAt(near, l, w.y);
      if (!near.length) return [w];
      return on && w.y - 0.06 > on.y0 && w.y + 0.058 < on.y1 && l - 0.042 > on.from && l + 0.042 < on.to ? [{ ...w, x: w.x + w.nx * on.by, z: w.z + w.nz * on.by }] : [];
    });
  }

  for (const m of roads.markings) {
    if (!m.crossing) continue;
    for (const end of [-1, 1]) {
      const along = m.along + end * (m.len / 2 + 0.016);
      out.studs.push({ x: m.x + 0.5 + (m.axis ? m.lane : along), y: m.h + 0.004, z: m.y + 0.5 + (m.axis ? along : m.lane), ax: m.axis ? 0 : 1, az: m.axis ? 1 : 0 });
    }
  }

  // ── On the roofs ──
  // Their relief (relief.js): a cell that carries a sign, a tank or a tower stays flat. What stands on ridges has
  // a plinth, and everything keeps clear of the band along the edge.
  const roofs = cfg.relief ? roofPlan(blocks.instances, size, seed, cfg.relief) : null, pads = new Set([...onTop, ...busy, ...lettered]);
  out.roofs = roofs; out.pads = pads;
  const over = (b) => (roofs ? deckOver(roofs.at(b), b, size, pads) : 0), crest = (b) => (roofs?.at(b).inset.some((v) => v > 0) ? Math.max(...roofs.at(b).band.map(([, up]) => up)) : 0);
  // No two things on a roof may touch (roofroom.js). What cannot move has its room first: masts, tanks and gardens, towers and
  // stacks, higher houses, signs and landmarks; then rails, which end before them; then pipes and the small things.
  const room = createRoom(size), gardens = new Map();
  for (const d of blocks.decor) {
    const box = base.has(d.y * size + d.x) ? boxOfDecor(d, base.get(d.y * size + d.x)) : null;
    room.take(box); if (d.kind === "garden") gardens.set(d.y * size + d.x, box);
  }
  for (const b of blocks.instances) room.take(b.sub ? { kind: "tower", x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 } : null);
  for (const s of out.signs) room.take(boxOfSign(s));
  for (const hall of halls) for (const box of frameGround(hall, frame)) room.take(box);
  const settle = (t, b) => {
    if (!roofs) return t;
    // In a garden one stands in the garden, and on top of it.
    const garden = gardens.get(b.y * size + b.x), { inset } = roofs.at(b), rise = garden ? GARDEN_H : over(b), keep = (side) => (inset[side] ? inset[side] + rise : 0);
    const within = garden ? { x0: Math.max(garden.x0, b.x0 + keep(1)), x1: Math.min(garden.x1, b.x1 - keep(0)), z0: Math.max(garden.z0, b.z0 + keep(3)), z1: Math.min(garden.z1, b.z1 - keep(2)) } : b;
    for (const turned of [0, Math.PI / 2]) {
      const [w, d] = SPANS[t.kind], across = Math.abs(Math.sin(t.turn + turned)) > 0.5, [hx, hz] = across ? [d, w] : [w, d];
      // As far in as it is lifted, or it would cover more of the street than before.
      const edge = (side, half) => (garden ? half + 0.01 : inset[side] ? inset[side] + half + rise : 0), [lx, hix, lz, hiz] = [within.x0 + edge(1, hx), within.x1 - edge(0, hx), within.z0 + edge(3, hz), within.z1 - edge(2, hz)];
      if (lx > hix || lz > hiz) continue;
      // Where it wants to be, or the nearest place that is free, on its own cell.
      const at = (x, z) => ({ ...t, x, z, y: t.y + rise, turn: t.turn + turned, ...(rise && !garden ? { plinth: [2 * w + 0.02, rise, 2 * d + 0.02], b } : {}) }), x = Math.max(lx, Math.min(hix, t.x)), z = Math.max(lz, Math.min(hiz, t.z));
      const [ax, bx, az, bz] = [Math.max(lx, within.x0 + hx), Math.min(hix, within.x1 - hx), Math.max(lz, within.z0 + hz), Math.min(hiz, within.z1 - hz)], places = [];
      if (ax <= bx && az <= bz) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) places.push([ax + ((bx - ax) * i) / 6, az + ((bz - az) * j) / 6]);
      places.sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z));
      for (const [px, pz] of [[x, z], ...places]) {
        const got = at(px, pz), box = boxOfThing(got, SPANS[t.kind]);
        if (against(box, b) || !room.free(box, garden)) continue;
        room.take(box);
        return got;
      }
    }
    return null;                         // no room for it on this roof
  };
  // The few large ones first; their cell is flat and carries nothing else.
  const large = new Set();
  // Into the wall of a higher house next door.
  const against = (box, b) => [[box.x0, box.z0], [box.x1, box.z0], [box.x0, box.z1], [box.x1, box.z1]].some(([x, z]) => { const n = base.get(Math.floor(z) * size + Math.floor(x)); return !n || Math.abs(n.h - b.h) > 0.03; });
  if (roofs && cfg.landmarks) for (const t of landmarkPlan({ seed, size, tile, base, roofs, index, free: (b) => !pads.has(b.y * size + b.x) }, cfg.landmarks)) {
    out.roof.push({ kind: t.kind, style: t.b.style, x: t.x, y: t.y, z: t.z, turn: Math.floor(t.v * 4) * Math.PI / 2, v: t.v });
    room.take(boxOfThing(out.roof.at(-1), SPANS[t.kind]));
    large.add(t.b.y * size + t.b.x); pads.add(t.b.y * size + t.b.x);
  }
  if (roofs && cfg.rails) {
    out.rails = railPlan({ seed, size, tile, base, roofs, groundAt }, cfg.rails).filter((t) => t.kind !== "roof" || room.free(boxOfRail(t)));
    for (const t of out.rails) if (t.kind === "roof") room.take(boxOfRail(t));
  }
  const first = (b) => draw(ROOFS[b.style] ?? ROOFS.commercial, h(0x40f1, b.x, b.y));
  for (const b of base.values()) if (TALL.has(first(b))) pads.add(b.y * size + b.x);
  const onTo = (b, t) => { const got = settle(t, b); if (got) out.roof.push(got); };
  for (const s of out.signs) if (roofs && (s.pool || s.roof)) { const b = s.on ?? base.get(Math.floor(s.z) * size + Math.floor(s.x)); s.over = Math.max(crest(b), over(b)); }
  const open = [];
  for (const b of base.values()) {
    if (b.cap) continue;
    FACES.forEach(([dx, dy], side) => {
      const next = base.get((b.y + dy) * size + b.x + dx);
      if ((b.x + dx < 0 || b.x + dx >= size) || !next || next.h < b.h - 0.03) out.roof.push({ kind: "rim", b, side, style: b.style });
    });
    if (onTop.has(b.y * size + b.x) || lettered.has(b.y * size + b.x) || large.has(b.y * size + b.x)) continue;
    open.push(b);
    // Works and sheds have the widest roofs: pipes from cell to cell, and a second thing at the edge.
    const [ax, az] = h(0x42f1, b.lot, 0) < 0.5 ? [1, 0] : [0, 1], next = base.get((b.y + az) * size + b.x + ax), row = az ? b.x : b.y;
    if (next?.lot === b.lot && Math.abs(next.h - b.h) < 0.03 && h(0x42f2, b.lot, row) < (cfg.runs[b.style] ?? 0) && ![b, next].some((c) => large.has(c.y * size + c.x) || onTop.has(c.y * size + c.x) || lettered.has(c.y * size + c.x) || busy.has(c.y * size + c.x))) {
      const wanted = h(0x42f3, b.lot, row) < 0.5 ? -0.36 : 0.36, middle = az ? b.x + 0.5 : b.y + 0.5, [least, most] = laneOf([b, next], az, roofs);
      const off = Math.max(least, Math.min(most, middle + wanted)) - middle, rise = Math.max(over(b), over(next));
      const pipe = { kind: "run", style: b.style, rise, b, x: b.x + 0.5 + ax * 0.5 + az * off, y: Math.max(b.h, next.h) + rise, z: b.y + 0.5 + az * 0.5 + ax * off, turn: az ? Math.PI / 2 : 0, v: h(0x42f4, b.x, b.y) }, line = `${b.lot},${row}`, box = { ...boxOfThing(pipe, SPANS.run), line };
      if (least <= most && room.free(box, line)) { out.roof.push(pipe); room.take(box); }
    }
  }
  // Shaped roofs have a plan of their own.
  if (roofs && cfg.slopes) {
    const { things, glazing, patches } = slopePlan({ seed, size, tile, base, index, room, boxOf: (t) => boxOfThing(t, SPANS[t.kind]), spans: SPANS }, cfg.slopes);
    out.roof.push(...things); out.glazing = glazing; out.patches = patches;
  }
  for (const b of open) {
    const kind = first(b);
    if (!kind) continue;
    const spanX = Math.max(0, (b.x1 - b.x0) / 2 - 0.2), spanZ = Math.max(0, (b.z1 - b.z0) / 2 - 0.2);
    onTo(b, { kind, style: b.style, y: b.h, turn: Math.floor(h(0x40f4, b.x, b.y) * 4) * Math.PI / 2, v: h(0x40f5, b.x, b.y),
      x: (b.x0 + b.x1) / 2 + (h(0x40f2, b.x, b.y) - 0.5) * 2 * spanX, z: (b.z0 + b.z1) / 2 + (h(0x40f3, b.x, b.y) - 0.5) * 2 * spanZ });
  }
  for (const b of open) {
    const second = busy.has(b.y * size + b.x) ? null : draw(cfg.more[b.style], h(0x42f5, b.x, b.y));
    if (second) onTo(b, { kind: second, style: b.style, y: b.h, turn: Math.floor(h(0x42f6, b.x, b.y) * 2) * Math.PI / 2, v: h(0x42f7, b.x, b.y), x: (b.x0 + b.x1) / 2 + (h(0x42f8, b.x, b.y) < 0.5 ? -0.24 : 0.24), z: (b.z0 + b.z1) / 2 + (h(0x42f9, b.x, b.y) < 0.5 ? -0.2 : 0.2) });
  }
  // Works, port and research: what is still bare gets something after all.
  if (roofs && cfg.slopes) {
    const dressedCells = new Set(out.roof.filter((t) => t.kind !== "rim").map((t) => Math.floor(t.z) * size + Math.floor(t.x)));
    for (const b of open) {
      const at = b.y * size + b.x, table = cfg.slopes.things[b.style];
      if (!table || busy.has(at) || dressedCells.has(at)) continue;
      for (let i = 0; i < 2; i++) {
        const kind = draw(table, h(0xd401 + i, b.x, b.y));
        if (kind) onTo(b, { kind, style: b.style, y: b.h, lean: 0, turn: Math.floor(h(0xd403 + i, b.x, b.y) * 4) * Math.PI / 2, v: h(0xd405 + i, b.x, b.y), x: b.x0 + (b.x1 - b.x0) * (0.25 + 0.5 * h(0xd407 + i, b.x, b.y)), z: b.z0 + (b.z1 - b.z0) * (0.25 + 0.5 * h(0xd409 + i, b.x, b.y)) });
      }
    }
  }
  // Something small in one corner of every third roof.
  for (const b of open) if (h(0x41f1, b.x, b.y) < 0.36) {
    const [cx, cz] = [h(0x41f2, b.x, b.y) < 0.5 ? b.x0 + 0.13 : b.x1 - 0.13, h(0x41f3, b.x, b.y) < 0.5 ? b.z0 + 0.13 : b.z1 - 0.13];
    onTo(b, { kind: h(0x41f4, b.x, b.y) < 0.5 ? "hatch" : "vent", style: b.style, y: b.h, turn: 0, v: h(0x41f5, b.x, b.y), x: cx, z: cz });
  }

  for (const t of out.roof) if (t.kind === "panes") t.lit = t.v < cfg.slopes.lit;

  const facade = { storey: cfg.storey, door: cfg.door };
  if (roofs && cfg.hoods) out.hoods = hoodPlan({ seed, base, road, plan: out, decor: blocks.decor, facade }, cfg.hoods);

  // ── In yards, where the engine gives cover (Q195) ──
  // A loose crate gives way (looseIn in terrain3d.js).
  if (cfg.yards) out.yard = yardPlan({ tiles, size, seed }, cfg.yards).map((t) => ({ ...t, y: groundAt(t.x, t.z) - 0.012 }));

  // ── Along the streets ──
  const lampAt = new Set(roads.lamps.map((l) => `${l.x},${l.y},${Math.sign(Math.round(l.dx / 0.38))},${Math.sign(Math.round(l.dz / 0.38))}`));
  for (const s of roads.sidewalks) {
    const style = styleAt(s.x, s.y) ?? "commercial", behind = tile(s.x + s.dx, s.y + s.dy) === BLOCK;
    const spoken = taken.has(`${s.x + s.dx},${s.y + s.dy}`);
    const spot = (off, along) => ({ x: s.x + 0.5 + s.dx * off + (s.dx ? 0 : along), z: s.y + 0.5 + s.dy * off + (s.dy ? 0 : along), y: s.h + 0.006,
      nx: -s.dx, nz: -s.dy, turn: Math.atan2(-s.dx, -s.dy), style });
    [-0.32, 0.02, 0.33].forEach((along, i) => {
      if (behind && !(spoken && i === 1)) {
        const kind = draw(FRONTS[style], h(0x6f01 + i * 7 + s.dx * 31 + s.dy * 57, s.x, s.y));
        if (kind && !(spoken && ["stall", "vending", "tree"].includes(kind))) out.front.push({ kind, ...spot(0.5 + SETBACK * 0.52, along), v: h(0x6f02 + i, s.x, s.y) });
      }
      const kerb = draw(KERBS[style], h(0x6f05 + i * 7 + s.dx * 31 + s.dy * 57, s.x, s.y));
      if (kerb && !lampAt.has(`${s.x},${s.y},${s.dx},${s.dy}`)) out.kerb.push({ kind: kerb, ...spot(0.322, along + 0.11), v: h(0x6f06 + i, s.x, s.y) });
    });
  }
  // A tree has no room under a floor that stands out.
  const shaded = new Set(out.outs.map((t) => `${t.nx},${t.nz},${t.b.x},${t.b.y}`));
  out.front = out.front.filter((s) => s.kind !== "tree" || !shaded.has(`${s.nx},${s.nz},${Math.floor(s.x - s.nx * 0.12)},${Math.floor(s.z - s.nz * 0.12)}`));
  out.front = out.front.filter((s) => !out.fronts.some((t) => beforeFront(t, s, 0.14)) && !out.posts.some((t) => Math.abs(t.x - s.x) + Math.abs(t.z - s.z) < 0.26));
  // Over some stalls a picture hangs in the air, each on its own. Its lower edge is over every head.
  const { holo } = cfg, stalls = out.front.filter((t) => t.kind === "stall").map((t) => [h(0x6c01, Math.floor(t.x * 64), Math.floor(t.z * 64)), t]).sort((a, b) => a[0] - b[0]);
  for (const [v, t] of stalls) {
    if (out.air.some((o) => Math.max(Math.abs(o.x - t.x), Math.abs(o.z - t.z)) < holo.apart) || out.signs.some((s) => ["blade", "banner", "screen", "grand"].includes(s.kind) && s.nx === t.nx && s.nz === t.nz && Math.abs(s.x - t.x) < 0.6 && Math.abs(s.z - t.z) < 0.6)) continue;
    // Over a low roof one would see it from behind, before the street.
    if (hidesStreet(index, tile, { x: t.x, z: t.z, ax: t.nz, az: t.nx, half: holo.high / 2, low: holo.low, high: holo.low + holo.high })) continue;
    out.air.push({ x: t.x, y: holo.low + holo.high / 2, z: t.z, nx: t.nx, nz: t.nz, size: holo.high, hex: holo.hues[Math.floor(v * 997) % holo.hues.length], picture: DISTRICT_PICTURES[t.style][Math.floor(v * 499) % 2], v });
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!road(x, y)) continue;
      const ew = road(x - 1, y) || road(x + 1, y), ns = road(x, y - 1) || road(x, y + 1), style = styleAt(x, y) ?? "commercial";
      // In the middle of a junction lies a grating already (roadwork.js).
      if (!(ew && ns) && h(0x9a01, x, y) < 0.16) { const cx = x + 0.5 + (h(0x9a02, x, y) - 0.5) * 0.3, cz = y + 0.5 + (h(0x9a03, x, y) - 0.5) * 0.3; out.road.push({ kind: "manhole", x: cx, z: cz, y: groundAt(cx, cz) }); }
      if (ew === ns) continue;
      const crossing = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => road(x + dx, y + dy) && (ew ? dx : dy) && (ew ? road(x + dx, y + 1) || road(x + dx, y - 1) : road(x + 1, y + dy) || road(x - 1, y + dy)));
      const side = h(0x9b01, x, y) < 0.5 ? -1 : 1, place = (off, along) => (ew ? { x: x + 0.5 + along, z: y + 0.5 + off } : { x: x + 0.5 + off, z: y + 0.5 + along });
      if (h(0x9b02, x, y) < cfg.vents) { const p = place(side * 0.24, (h(0x9b03, x, y) - 0.5) * 0.6); out.vents.push({ ...p, y: groundAt(p.x, p.z), phase: h(0x9b04, x, y), ew }); }
      if (tile(x, y) === STREET && !crossing && h(0x9c01, x, y) < cfg.parked) {
        const p = place(side * PARKED_AT, (h(0x9c02, x, y) - 0.5) * 0.2);
        out.parked.push({ ...p, y: groundAt(p.x, p.z), turn: (ew ? Math.PI / 2 : 0) + (h(0x9c03, x, y) < 0.8 ? (side > 0) === ew ? 0 : Math.PI : (side > 0) === ew ? Math.PI : 0), v: h(0x9c04, x, y), w: h(0x9c05, x, y) });
      }
      // Overhead, from wall to wall: cables, and strings of small lights where people live and shop.
      const walls = ew ? [base.get((y - 1) * size + x), base.get((y + 1) * size + x)] : [base.get(y * size + x - 1), base.get(y * size + x + 1)];
      if (!crossing && walls[0] && walls[1] && h(0x9d01, x, y) < cfg.overhead) {
        const top = Math.min(walls[0].h, walls[1].h) - 0.08, up = Math.min(top, 0.72 + h(0x9d02, x, y) * 0.4);
        if (up >= 0.6) out.over.push({ kind: ["commercial", "residential"].includes(style) && h(0x9d03, x, y) < 0.6 ? "lights" : "cable", x: x + 0.5, z: y + 0.5, y: up, ew, along: (h(0x9d04, x, y) - 0.5) * 0.7, v: h(0x9d05, x, y) });
      }
    }
  }
  for (const l of roads.lamps) {
    if (l.state === "off") continue;
    const { ax, az } = lampReach(l);
    out.lamps.push({ x: l.x + 0.5 + l.dx + ax, y: LAMP_H, z: l.y + 0.5 + l.dz + az, hex: l.warm ? cfg.lampWarm : cfg.lampCool, radius: 0.15, strength: 0.55, mode: l.state === "lit" ? "steady" : l.state, phase: 0, floor: 0.03, post: true });
  }
  return out;
}
// Whether something stands or hangs on the wall of this front, within its width and `more`.
const beforeFront = (t, s, more) => s.nx === t.nx && s.nz === t.nz && Math.abs(t.nx ? s.x - t.x : s.z - t.z) < 0.25 && Math.abs(t.nx ? s.z - t.z : s.x - t.x) < t.wide / 2 + more;
// A parked car stands half on the kerb, outside the 0.2 ring round the cell's centre.
export const PARKED_AT = 0.262;

// ── Building it ────────────────────────────────────────────────────────────

// Nobody ever sees the underside of a box, so it has none.
const openBox = () => { const g = new THREE.BoxGeometry(1, 1, 1); g.setIndex(Array.from(g.index.array).filter((_, i) => i < 18 || i >= 24)); return g; };
const BOX = openBox(), CYL = new THREE.CylinderGeometry(1, 1, 1, 8), CONE = new THREE.ConeGeometry(1, 1, 8);
// Nor the foot of whatever stands upright; one that lies or leans has both its ends.
const footless = (whole) => { const g = whole.clone(), { normal } = g.attributes, corners = Array.from(g.index.array), kept = []; for (let i = 0; i < corners.length; i += 3) if (normal.getY(corners[i]) > -0.99) kept.push(...corners.slice(i, i + 3)); g.setIndex(kept); return g; };
const THIN = new THREE.CylinderGeometry(1, 1, 1, 5), CYL_UP = footless(CYL), THIN_UP = footless(THIN), CONE_UP = footless(CONE), THIN_CONE = footless(new THREE.ConeGeometry(1, 1, 5));
// A pipe or post as thin as this has five sides: nearer than a player comes nobody can count them.
const SLIM = 0.0225;
const BALL = new THREE.IcosahedronGeometry(1, 1), DOME = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);

function createKit() {
  const piles = createPiles(CHUNK), frame = new THREE.Matrix4(), part = new THREE.Matrix4(), color = new THREE.Color();
  const pos = new THREE.Vector3(), scl = new THREE.Vector3(), quat = new THREE.Quaternion(), turn = new THREE.Euler();
  const add = (geometry) => (x, y, z, w, h, d, hex, { rx = 0, ry = 0, rz = 0, k = 1, pale = 0 } = {}) => {
    quat.setFromEuler(turn.set(rx, ry, rz));
    part.compose(pos.set(x, y, z), quat, scl.set(w, h, d)).premultiply(frame);
    const [r, g, b] = hexRgb(hex);
    pour(piles, geometry, part, color.setRGB(r * k, g * k, b * k), pale);
  };
  return {
    piles,
    at(x, y, z, ry = 0, s = 1) { frame.compose(pos.set(x, y, z), quat.setFromEuler(turn.set(0, ry, 0)), scl.set(s, s, s)); },
    box: add(BOX), cyl: (x, y, z, r, h, hex, more) => add(more?.rx || more?.rz ? (r < SLIM ? THIN : CYL) : r < SLIM ? THIN_UP : CYL_UP)(x, y, z, r, h, r, hex, more),
    cone: (x, y, z, r, h, hex, more) => add(more?.rx || more?.rz ? CONE : r < SLIM ? THIN_CONE : CONE_UP)(x, y, z, r, h, r, hex, more),
    ball: (x, y, z, r, hex, more) => add(BALL)(x, y, z, r, r, r, hex, more),
    dome: (x, y, z, r, hex, more) => add(DOME)(x, y, z, r, r, r, hex, more),
    // A geometry that has colours of its own.
    pour: (geometry) => pour(piles, geometry, frame, null, 0),
  };
}

// Each thing in a frame of its own: x to its right, y up, z toward the street.
// `C`: tokens.dressing. Sizes in cells; a person is 0.18 high.
const THINGS = {
  // roofs
  ac: (k, C, t) => { k.box(0, 0.035, 0, 0.16, 0.07, 0.11, C.roofSteel); k.cyl(-0.035, 0.074, 0, 0.032, 0.012, C.dark); k.cyl(0.045, 0.074, 0, 0.032, 0.012, C.dark); if (t.v < 0.5) k.box(0.13, 0.03, 0.01, 0.07, 0.06, 0.09, C.roofSteel); },
  duct: (k, C, t) => { k.box(0, 0.045, 0, 0.42, 0.04, 0.05, C.roofPale); k.box(0.2, 0.045, 0.08, 0.05, 0.04, 0.2, C.roofPale); for (const x of [-0.17, -0.02, 0.13]) k.box(x, 0.013, 0, 0.012, 0.026, 0.06, C.dark); k.box(-0.23, 0.05, 0, 0.05, 0.09, 0.07, C.roofSteel); if (t.v < 0.4) k.cyl(-0.23, 0.12, 0, 0.022, 0.06, C.roofPale); },
  vent: (k, C, t) => { for (const [x, z, h] of [[-0.05, 0, 0.09], [0.03, 0.03, 0.06], [0.06, -0.05, 0.075]].slice(0, t.v < 0.5 ? 2 : 3)) { k.cyl(x, h / 2, z, 0.012, h, C.roofPale); k.cone(x, h + 0.008, z, 0.022, 0.016, C.roofSteel); } },
  hatch: (k, C) => { k.box(0, 0.012, 0, 0.09, 0.024, 0.09, C.roofPale); k.box(0, 0.027, 0, 0.075, 0.006, 0.075, C.roofSteel); k.box(0.0, 0.032, 0.03, 0.02, 0.005, 0.006, C.dark); },
  bigvent: (k, C) => { k.cyl(0, 0.05, 0, 0.075, 0.1, C.roofSteel); k.cyl(0, 0.104, 0, 0.062, 0.012, C.dark); k.box(0, 0.112, 0, 0.13, 0.006, 0.014, C.roofPale); k.box(0, 0.112, 0, 0.014, 0.006, 0.13, C.roofPale); },
  stair: (k, C) => { k.box(0, 0.075, 0, 0.16, 0.15, 0.13, C.roofPale); k.box(0, 0.155, 0, 0.18, 0.012, 0.15, C.roofSteel); k.box(0.0, 0.06, 0.068, 0.06, 0.11, 0.006, C.dark); },
  dish: (k, C, t) => { k.cyl(0, 0.04, 0, 0.01, 0.08, C.roofSteel); k.cone(0, 0.1, 0.02, 0.055, 0.03, C.roofPale, { rx: -2.2 }); k.box(0, 0.115, 0.045, 0.006, 0.006, 0.05, C.dark, { rx: 0.5 }); if (t.v < 0.4) { k.cyl(0.12, 0.09, 0.02, 0.005, 0.18, C.roofSteel); k.box(0.12, 0.16, 0.02, 0.07, 0.005, 0.005, C.roofSteel); k.box(0.12, 0.135, 0.02, 0.05, 0.005, 0.005, C.roofSteel); } },
  tower: (k, C) => { for (const [x, z] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) k.box(x, 0.07, z, 0.012, 0.14, 0.012, C.dark); k.cyl(0, 0.2, 0, 0.09, 0.14, C.wood); for (const y of [0.16, 0.24]) k.cyl(0, y, 0, 0.093, 0.008, C.dark); k.cone(0, 0.3, 0, 0.1, 0.06, C.roofSteel); },
  laundry: (k, C, t) => { k.box(-0.15, 0.06, 0, 0.01, 0.12, 0.01, C.dark); k.box(0.15, 0.06, 0, 0.01, 0.12, 0.01, C.dark); k.box(0, 0.118, 0, 0.3, 0.003, 0.003, C.dark); [C.cloth, C.cloth2, C.cloth3, C.cloth].forEach((hex, i) => { if ((t.v * 7 + i) % 1 > 0.25) k.box(-0.1 + i * 0.066, 0.09, 0, 0.045, 0.055, 0.004, hex, { k: 0.6 }); }); },
  skylight: (k, C) => { for (const x of [-0.13, 0, 0.13]) { k.box(x, 0.03, 0, 0.012, 0.06, 0.24, C.roofSteel); k.box(x + 0.045, 0.028, 0, 0.1, 0.006, 0.23, C.glass, { rz: -0.55 }); } },
  crate: (k, C, t) => { k.box(0, 0.05, 0, 0.13, 0.1, 0.1, [C.crate, C.crate2, C.crate3][Math.floor(t.v * 3)], { k: 0.6 }); k.box(0.11, 0.035, 0.03, 0.07, 0.07, 0.07, C.wood, { k: 0.6 }); },
  solar: (k, C) => { for (const z of [-0.09, 0.03]) { k.box(0, 0.05, z, 0.3, 0.006, 0.1, C.solar, { rx: 0.55 }); k.box(-0.12, 0.025, z - 0.02, 0.008, 0.05, 0.008, C.dark); k.box(0.12, 0.025, z - 0.02, 0.008, 0.05, 0.008, C.dark); } },
  dome: (k, C) => { k.cyl(0, 0.02, 0, 0.13, 0.04, C.roofSteel); k.dome(0, 0.04, 0, 0.12, C.roofPale); k.box(0.03, 0.12, 0.03, 0.03, 0.09, 0.03, C.dark, { rx: 0.4, rz: -0.4 }); },
  flag: (k, C) => { k.cyl(0, 0.17, 0, 0.006, 0.34, C.pale); k.box(0.065, 0.29, 0, 0.12, 0.07, 0.004, C.flag); },
  // From the middle of one cell to the middle of the next, with a collar where two meet.
  run: (k, C, t) => { for (const [z, r] of [[-0.028, 0.014], [0.012, 0.02]]) k.cyl(0, 0.055, z, r, 1.0, C.roofPale, { rz: Math.PI / 2 }); for (const x of [-0.42, -0.14, 0.14, 0.42]) k.box(x, 0.02, -0.006, 0.014, 0.04, 0.085, C.dark); for (const x of [-0.28, 0.28]) k.cyl(x, 0.055, 0.012, 0.025, 0.02, C.roofSteel, { rz: Math.PI / 2 }); if (t.v < 0.4) { k.cyl(0.05, 0.09, 0.012, 0.005, 0.05, C.dark); k.cyl(0.05, 0.115, 0.012, 0.024, 0.006, C.rust); } },
  boiler: (k, C) => { k.cyl(0, 0.07, 0, 0.055, 0.24, C.roofPale, { rz: Math.PI / 2 }); for (const x of [-0.08, 0.08]) { k.box(x, 0.02, 0, 0.02, 0.04, 0.09, C.dark); k.cyl(x, 0.07, 0, 0.0575, 0.012, C.roofSteel, { rz: Math.PI / 2 }); } k.cyl(0.03, 0.135, 0, 0.01, 0.04, C.rust); },
  fans: (k, C) => { k.box(0, 0.025, 0, 0.3, 0.05, 0.11, C.roofSteel); for (const x of [-0.095, 0, 0.095]) { k.cyl(x, 0.053, 0, 0.04, 0.008, C.dark); k.box(x, 0.058, 0, 0.07, 0.004, 0.01, C.roofPale, { ry: x * 9 }); } },
  // A group of tanks on one foot, with a ladder and a pipe from one to the next.
  tanks: (k, C, t) => {
    k.box(0, 0.012, 0, 0.32, 0.024, 0.32, C.dark);
    const all = [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]].slice(0, t.v < 0.5 ? 4 : 3), high = 0.13 + 0.02 * Math.floor(t.v * 3);
    for (const [x, z] of all) { k.cyl(x, 0.024 + high / 2, z, 0.062, high, C.roofPale); k.cyl(x, 0.024 + high * 0.7, z, 0.0645, 0.012, C.roofSteel); k.dome(x, 0.024 + high, z, 0.058, C.roofPale, { ry: 0.3 }); k.box(x, high + 0.045, z, 0.014, 0.07, 0.014, C.rust); }
    k.box(0, high + 0.086, -0.075, 0.15, 0.012, 0.012, C.rust); k.box(-0.075, high + 0.086, 0, 0.012, 0.012, 0.15, C.rust);
    for (const x of [-0.012, 0.012]) k.box(-0.075 + x, 0.024 + high / 2, 0.142, 0.004, high, 0.004, C.dark);
    for (let i = 0; i < 5; i++) k.box(-0.075, 0.04 + (i * high) / 5, 0.142, 0.024, 0.004, 0.004, C.dark);
  },
  bigdish: (k, C) => {
    k.cyl(0, 0.015, 0, 0.09, 0.03, C.roofSteel); k.cyl(0, 0.08, 0, 0.03, 0.12, C.roofPale); k.box(0, 0.14, 0, 0.09, 0.03, 0.05, C.roofSteel);
    // Two cones, one in the other: the hollow of it is dark, its rim pale.
    k.cone(0, 0.185, 0.0, 0.19, 0.075, C.roofPale, { rx: Math.PI - 0.6 }); k.cone(0, 0.195, 0.007, 0.165, 0.06, C.dark, { rx: Math.PI - 0.6 });
    for (const x of [-0.08, 0.08]) k.box(x * 0.5, 0.235, 0.03, 0.006, 0.1, 0.006, C.pale, { rx: 0.6, rz: x * 5 });
    k.box(0, 0.275, 0.055, 0.022, 0.022, 0.022, C.pale);
  },
  bigdome: (k, C) => {
    k.cyl(0, 0.02, 0, 0.2, 0.04, C.roofSteel); k.cyl(0, 0.044, 0, 0.205, 0.008, C.pale); k.dome(0, 0.045, 0, 0.18, C.roofPale);
    // The slit of an observatory, and a walk round its foot.
    for (let i = 0; i < 5; i++) { const a = 0.25 + i * 0.29; k.box(0, 0.045 + Math.sin(a) * 0.183, Math.cos(a) * 0.183, 0.04, 0.008, 0.055, C.dark, { rx: Math.PI / 2 - a }); }
  },
  // On a slope: z runs down it, and `lean` is how steep it is.
  panes: (k, C, t) => { const m = { rx: t.lean }; k.box(0, 0.004, 0, 0.4, 0.016, 0.21, C.roofSteel, m); for (const x of [-0.0665, 0.0665]) k.box(x, 0.014, 0, 0.009, 0.006, 0.2, C.dark, m); if (!t.lit) k.box(0, 0.0125, 0, 0.385, 0.003, 0.192, C.glass, m); },
  bend: (k, C, t) => {
    const fall = Math.tan(t.lean), at = (z) => 0.045 - z * fall;
    k.box(0.02, at(-0.12), -0.12, 0.44, 0.055, 0.07, C.roofPale); k.box(0.225, at(0.01), 0.01, 0.07, 0.055, 0.26 / Math.cos(t.lean), C.roofPale, { rx: t.lean });
    k.box(-0.215, at(-0.12) + 0.02, -0.12, 0.05, 0.095, 0.085, C.roofSteel); k.box(0.225, at(0.145) - 0.01, 0.145, 0.084, 0.09, 0.03, C.roofSteel);
    for (const x of [-0.1, 0.08]) k.box(x, at(-0.12) - 0.035, -0.12, 0.014, 0.05, 0.08, C.dark);
  },
  trunk: (k, C, t) => {
    const fall = Math.tan(t.lean), y = 0.05 + 0.05 * fall, foot = y + 0.05 * fall;
    k.box(0, y, 0, 1.12, 0.06, 0.1, C.roofPale); k.box(-0.57, y + 0.012, 0, 0.09, 0.1, 0.125, C.roofSteel); k.box(0.575, y + 0.005, 0, 0.085, 0.08, 0.12, C.roofSteel);
    for (const x of [-0.27, 0.02, 0.31]) k.box(x, y, 0, 0.014, 0.07, 0.112, C.roofSteel);
    for (const x of [-0.4, 0.45]) k.box(x, y - 0.03 - foot / 2, 0, 0.02, foot, 0.11, C.dark);
  },
  flue: (k, C, t) => { const high = 0.2 + 0.05 * t.v; k.cyl(0, high / 2, 0, 0.022, high, C.roofPale); k.cyl(0, high * 0.7, 0, 0.026, 0.012, C.roofSteel); k.cyl(0, 0.015, 0, 0.042, 0.03, C.roofSteel); k.cyl(0, high + 0.006, 0, 0.03, 0.012, C.roofSteel); },
  // A small lit room of glass on the roof: its panes are signs' stuff, drawn below.
  lantern: (k, C) => {
    k.box(0, 0.012, 0, 0.24, 0.024, 0.24, C.roofSteel); k.box(0, 0.05, 0, 0.18, 0.052, 0.18, C.roofPale);
    for (const x of [-0.09, 0, 0.09]) { k.box(x, 0.08, 0, 0.012, 0.012, 0.19, C.roofSteel); k.box(0, 0.08, x, 0.19, 0.012, 0.012, C.roofSteel); }
  },
  // yards: half the ground each has is YARD_SPANS'; a little of its foot is in the ground, which is not even
  yardTank: (k, C) => { k.box(0, 0.015, 0, 0.23, 0.03, 0.23, C.concrete); k.cyl(0, 0.125, 0, 0.098, 0.2, C.steel); for (const y of [0.07, 0.18]) k.cyl(0, y, 0, 0.101, 0.01, C.dark); k.cyl(0, 0.232, 0, 0.07, 0.016, C.steel); k.cyl(0.03, 0.25, 0.02, 0.013, 0.03, C.rust); k.box(0.1, 0.09, 0, 0.02, 0.03, 0.03, C.rust); },
  yardPipes: (k, C) => { for (const x of [-0.17, 0.17]) k.box(x, 0.015, 0, 0.03, 0.03, 0.23, C.wood); for (const [z, y] of [[-0.076, 0.058], [0, 0.058], [0.076, 0.058], [-0.038, 0.122], [0.038, 0.122]]) k.cyl(0, y, z, 0.036, 0.46, y > 0.1 ? C.concrete : C.steel, { rz: Math.PI / 2 }); for (const x of [-0.13, 0.13]) for (const z of [-0.115, 0.115]) k.box(x, 0.06, z, 0.012, 0.12, 0.012, C.dark); },
  yardBoiler: (k, C) => { for (const x of [-0.14, 0.14]) k.box(x, 0.04, 0, 0.04, 0.08, 0.2, C.concrete); k.cyl(0, 0.13, 0, 0.095, 0.44, C.wallUnit, { rz: Math.PI / 2 }); for (const x of [-0.21, 0, 0.21]) k.cyl(x, 0.13, 0, 0.099, 0.014, C.dark, { rz: Math.PI / 2 }); k.box(-0.08, 0.23, 0, 0.05, 0.016, 0.05, C.steel); k.box(0.1, 0.05, 0.1, 0.18, 0.012, 0.012, C.rust); },
  yardSteelRow: (k, C, t) => { const hex = [C.crate, C.crate2, C.crate3][Math.floor(t.v * 3)]; k.box(0, 0.118, 0, 0.46, 0.21, 0.22, hex); for (let i = 0; i < 7; i++) k.box(-0.2 + i * 0.0667, 0.118, 0, 0.012, 0.214, 0.232, hex, { k: 0.6 }); k.box(0, 0.228, 0, 0.47, 0.012, 0.23, C.dark); k.box(0.233, 0.118, 0, 0.004, 0.19, 0.19, C.dark); },
  yardFrame: (k, C, t) => { for (const x of [-0.105, 0.105]) for (const z of [-0.105, 0.105]) k.box(x, 0.145, z, 0.012, 0.29, 0.012, C.steel); for (const y of [0.03, 0.15, 0.26]) k.box(0, y, 0, 0.23, 0.012, 0.23, C.wood); k.box(-0.03, 0.075, 0.02, 0.12, 0.08, 0.13, C.crate2); k.box(0.02, 0.19, -0.01, 0.15, 0.07, 0.14, t.v < 0.5 ? C.wood : C.crate3); },
  yardReel: (k, C) => { for (const x of [-0.075, 0.075]) { k.cyl(x, 0.1, 0, 0.098, 0.016, C.wood, { rz: Math.PI / 2 }); k.cyl(x, 0.1, 0, 0.03, 0.02, C.dark, { rz: Math.PI / 2 }); } k.cyl(0, 0.1, 0, 0.07, 0.14, C.dark, { rz: Math.PI / 2 }); },
  // fronts
  stall: (k, C, t) => { k.box(0, 0.045, 0, 0.26, 0.09, 0.1, C.wood); k.box(0, 0.094, 0.005, 0.28, 0.008, 0.12, C.pale); for (const x of [-0.13, 0.13]) k.box(x, 0.11, 0.05, 0.008, 0.22, 0.008, C.dark); for (let i = 0; i < 5; i++) k.box(-0.112 + i * 0.056, 0.214, 0.02, 0.056, 0.008, 0.15, i % 2 ? C.cloth2 : [C.cloth, C.cloth3][Math.floor(t.v * 2)], { rx: 0.22 }); for (let i = 0; i < 4; i++) k.box(-0.09 + i * 0.06, 0.106, 0.01, 0.04, 0.018, 0.05, [C.cloth, C.green, C.cloth3, C.wood][i]); },
  vending: (k, C) => { k.box(0, 0.09, -0.02, 0.1, 0.18, 0.07, C.steel); k.box(0, 0.03, 0.017, 0.07, 0.02, 0.006, C.dark); },
  bin: (k, C) => { k.box(0, 0.045, 0, 0.065, 0.09, 0.055, C.bin); k.box(0, 0.094, 0, 0.072, 0.01, 0.062, C.dark); },
  boxes: (k, C, t) => { k.box(-0.02, 0.03, 0, 0.075, 0.06, 0.07, C.wood); k.box(0.055, 0.022, 0.01, 0.055, 0.044, 0.055, C.pale, { ry: 0.4 }); if (t.v < 0.5) k.box(-0.015, 0.082, 0, 0.055, 0.044, 0.055, C.pale, { ry: 0.25 }); k.ball(0.0, 0.02, 0.06, 0.024, C.dark); },
  planter: (k, C, t) => { k.box(0, 0.025, 0, 0.16, 0.05, 0.075, t.style === "research" ? C.white : C.concrete); for (const [x, r] of [[-0.045, 0.036], [0.01, 0.043], [0.055, 0.033]]) k.ball(x, 0.065, 0, r, t.v < 0.5 ? C.green : C.green2); },
  hedge: (k, C) => { k.box(0, 0.02, 0, 0.3, 0.04, 0.09, C.concrete); k.box(0, 0.07, 0, 0.28, 0.07, 0.07, C.green2); k.box(0, 0.108, 0, 0.26, 0.01, 0.055, C.green); },
  bench: (k, C) => { for (const z of [-0.02, 0.0, 0.02]) k.box(0, 0.046, z, 0.2, 0.007, 0.015, C.wood); k.box(0, 0.078, -0.036, 0.2, 0.03, 0.006, C.wood); for (const x of [-0.08, 0.08]) k.box(x, 0.022, 0, 0.01, 0.044, 0.05, C.dark); },
  tree: (k, C, t) => { k.box(0, 0.012, 0, 0.12, 0.024, 0.12, C.concrete); k.cyl(0, 0.09, 0, 0.012, 0.16, C.wood); for (const [x, y, z, r] of [[0, 0.22, 0, 0.07], [0.045, 0.19, 0.02, 0.05], [-0.04, 0.2, -0.02, 0.05], [0.01, 0.28, 0, 0.045]]) k.ball(x, y, z, r * (0.9 + t.v * 0.3), t.v < 0.5 ? C.green : C.green2, { pale: -1 }); },
  bike: (k, C) => { for (const x of [-0.045, 0.045]) k.cyl(x, 0.032, 0, 0.032, 0.006, C.dark, { rx: Math.PI / 2 }); k.box(0, 0.05, 0, 0.085, 0.007, 0.007, C.cloth3); k.box(-0.015, 0.045, 0, 0.007, 0.05, 0.007, C.cloth3, { rz: 0.4 }); k.box(0.045, 0.062, 0, 0.006, 0.055, 0.006, C.steel, { rz: -0.2 }); k.box(0.05, 0.088, 0, 0.006, 0.005, 0.045, C.steel); },
  drums: (k, C, t) => { k.cyl(-0.05, 0.05, 0, 0.034, 0.1, C.rust); k.cyl(0.03, 0.05, 0.012, 0.034, 0.1, C.crate2); k.cyl(-0.05, 0.075, 0, 0.0355, 0.006, C.dark); k.cyl(0.03, 0.075, 0.012, 0.0355, 0.006, C.dark); if (t.v < 0.4) k.cyl(0.1, 0.034, 0, 0.034, 0.1, C.rust, { rx: Math.PI / 2 }); },
  pallets: (k, C, t) => { const n = 2 + Math.floor(t.v * 4); for (let i = 0; i < n; i++) { k.box(0, 0.012 + i * 0.024, 0, 0.17, 0.007, 0.12, C.wood, { ry: i * 0.05 }); k.box(0, 0.003 + i * 0.024, 0, 0.16, 0.011, 0.018, C.wood, { k: 0.7 }); } if (t.v < 0.5) k.box(0, 0.03 + n * 0.024, 0, 0.12, 0.05, 0.09, C.crate); },
  pipes: (k, C) => { for (const [x, y] of [[-0.03, 0.018], [0.01, 0.018], [0.05, 0.018], [-0.01, 0.05], [0.03, 0.05]]) k.cyl(0, y, x, 0.017, 0.3, C.steel, { rz: Math.PI / 2 }); },
  barrier: (k, C) => { k.box(0, 0.03, 0, 0.24, 0.05, 0.04, C.concrete); k.box(0, 0.07, 0, 0.23, 0.035, 0.022, C.concrete); for (let i = 0; i < 4; i++) k.box(-0.085 + i * 0.057, 0.07, 0.0125, 0.024, 0.036, 0.003, C.hazard); },
  crates: (k, C, t) => { k.box(-0.035, 0.05, 0, 0.12, 0.1, 0.1, [C.crate, C.crate2, C.crate3][Math.floor(t.v * 3)]); for (const x of [-0.075, -0.035, 0.005]) k.box(x, 0.05, 0.052, 0.008, 0.096, 0.004, C.dark); k.box(0.075, 0.035, 0.01, 0.08, 0.07, 0.08, C.wood, { ry: 0.2 }); if (t.v < 0.45) k.box(-0.03, 0.13, 0, 0.09, 0.06, 0.08, C.crate2, { ry: -0.15 }); },
  coil: (k, C) => { for (const [y, r] of [[0.01, 0.055], [0.026, 0.05], [0.042, 0.043]]) k.cyl(0, y, 0, r, 0.014, C.rope); k.cyl(0, 0.05, 0, 0.022, 0.004, C.dark); },
  plaque: (k, C) => { k.box(0, 0.07, 0, 0.09, 0.14, 0.05, C.concrete); k.box(0, 0.095, 0.027, 0.06, 0.04, 0.004, C.flag); },
  column: (k, C) => { k.cyl(0, 0.08, 0, 0.018, 0.16, C.white); k.cyl(0, 0.165, 0, 0.022, 0.01, C.steel); },
  // kerbs
  bollard: (k, C) => { k.cyl(0, 0.032, 0, 0.0095, 0.064, C.steel); k.cyl(0, 0.056, 0, 0.0105, 0.008, C.pale); },
  box: (k, C) => { k.box(0, 0.04, 0, 0.05, 0.08, 0.03, C.bin); k.box(0, 0.083, 0, 0.055, 0.006, 0.035, C.dark); },
  hydrant: (k, C) => { k.cyl(0, 0.026, 0, 0.011, 0.052, C.hydrant); k.box(0, 0.034, 0, 0.04, 0.01, 0.01, C.hydrant); k.dome(0, 0.05, 0, 0.012, C.hydrant); },
  post: (k, C) => { k.box(0, 0.05, 0, 0.008, 0.1, 0.008, C.steel); k.box(0, 0.105, 0, 0.045, 0.035, 0.03, C.cloth3); },
  hazard: (k, C) => { for (let i = 0; i < 4; i++) k.cyl(0, 0.01 + i * 0.018, 0, 0.0115, 0.018, i % 2 ? C.dark : C.hazard); },
  mooring: (k, C) => { k.cyl(0, 0.022, 0, 0.014, 0.044, C.dark); k.cyl(0, 0.045, 0, 0.021, 0.012, C.dark); },
  // walls: frame turned so that z points away from the wall
  unit: (k, C) => { k.box(0, 0.028, 0, 0.08, 0.056, 0.05, C.wallUnit); k.box(0, 0.028, 0.026, 0.055, 0.04, 0.004, C.dark); k.box(0.02, -0.03, 0, 0.004, 0.06, 0.004, C.dark); },
};
export const THING_KINDS = Object.keys(THINGS);

// ── The fronts ── The door and the sign of a place, on the wall of the house beside a site: `kit` as above, x along the wall, z out of it, `w` its
// width. All of them are shut, nobody looks out, nothing stands about: what is on the ground reaches no further than FRONT_DEEP from the wall, over his
// head 0.13. `lit` and `sign` make light: the sign is on, the house is not.
const FRONT_DEEP = 0.085;
const S = 0.2, UP = 0.415;                 // of a sign, and how high its middle hangs
const board = ({ kit, C, w }, high = 0.28) => { kit.box(0, high / 2, 0.005, w, high, 0.012, C.face); kit.box(0, 0.012, 0.009, w, 0.024, 0.02, C.trim); kit.box(0, high + 0.006, 0.012, w + 0.02, 0.014, 0.026, C.trim); };
const leaf = ({ kit, C }, x, wide, high, hex = C.door, z = 0.013) => { kit.box(x, high / 2 + 0.008, z, wide + 0.03, high + 0.03, 0.012, C.trim); kit.box(x, high / 2 + 0.004, z + 0.006, wide, high, 0.012, hex); };
const slats = ({ kit }, x, y, wide, high, n, hex, z = 0.018) => { for (let i = 0; i < n; i++) kit.box(x, y + ((i + 0.5) * high) / n, z, wide, (high / n) * 0.62, 0.008, hex); };
const plate = ({ kit, C }, x, y, wide, high) => kit.box(x, y, 0.012, wide, high, 0.024, C.signBox);
const square = (p, x = 0, y = UP, size = S) => { plate(p, x, y, size + 0.03, size + 0.03); for (const way of [-1, 1]) p.kit.box(x, y + way * (size / 2 + 0.018), 0.014, size + 0.04, 0.008, 0.03, p.C.trim); p.sign(x, y, 0.026, size); };
const round = (p, x, y, r) => { p.kit.cyl(x, y, 0.014, r, 0.028, p.C.signBox, { rx: Math.PI / 2 }); p.kit.cyl(x, y, 0.011, r + 0.012, 0.022, p.C.trim, { rx: Math.PI / 2 }); p.sign(x, y, 0.03, r * 1.5, { cut: true }); };
const awning = ({ kit }, wide, y, a, b, deep = 0.11) => { const n = Math.round(wide / 0.066); for (let i = 0; i < n; i++) { const x = -wide / 2 + ((i + 0.5) * wide) / n, hex = i % 2 ? a : b; kit.box(x, y, deep / 2, wide / n, 0.008, deep, hex, { rx: 0.35 }); kit.box(x, y - deep * 0.17 - 0.012, deep * 0.94, wide / n, 0.026, 0.005, hex); } };
const steps = ({ kit, C }, x, wide, n) => { for (let i = 0; i < n; i++) kit.box(x, 0.009 + i * 0.018, ((n - i) * FRONT_DEEP) / n / 2, wide, 0.018, ((n - i) * FRONT_DEEP) / n, C.step, { k: 0.85 + i * 0.1 }); };
export const FRONT_OF = {
  office(p) { const { kit, C, w } = p; board(p); for (const x of [-0.36, 0.36]) { kit.box(x * w, 0.14, 0.013, w * 0.2, 0.22, 0.008, C.glass); kit.box(x * w, 0.14, 0.019, 0.006, 0.22, 0.006, C.trim); }
    for (const way of [-1, 1]) { leaf(p, way * 0.047, 0.086, 0.215, C.glass); kit.box(way * 0.014, 0.115, 0.03, 0.005, 0.09, 0.006, C.pale); } kit.box(0, 0.262, 0.055, 0.3, 0.012, 0.11, C.trim); square(p); },
  bank(p) { const { kit, C, w } = p; board(p, 0.29); steps(p, 0, w * 0.92, 2); leaf(p, 0, 0.13, 0.22); for (const [x, y] of [-0.03, 0.03].flatMap((a) => [0.07, 0.13, 0.19].map((b) => [a, b]))) kit.box(x, y, 0.028, 0.042, 0.042, 0.006, C.trim);
    for (const x of [-0.42, -0.24, 0.24, 0.42]) { kit.cyl(x * w, 0.155, 0.035, 0.02, 0.24, C.column); kit.box(x * w, 0.268, 0.035, 0.056, 0.016, 0.056, C.column); kit.box(x * w, 0.042, 0.035, 0.052, 0.014, 0.052, C.column); }
    kit.box(0, 0.292, 0.036, w, 0.03, 0.07, C.column); round(p, 0, UP + 0.012, 0.1); for (const way of [-1, 1]) kit.box(way * w * 0.29, 0.352, 0.02, w * 0.46, 0.014, 0.036, C.column, { rz: way * -0.34 }); },
  archive(p) { const { kit, C, w } = p; board(p);
    // A wall of card drawers on both sides of the door, each with its label.
    for (const way of [-1, 1]) for (let i = 0; i < 3; i++) for (let row = 0; row < 4; row++) { const x = way * (0.13 + i * 0.066), y = 0.056 + row * 0.054; kit.box(x, y, 0.015, 0.058, 0.046, 0.014, C.drawer, { k: 0.86 + ((i * 2 + row) % 3) * 0.12 }); kit.box(x, y + 0.006, 0.0235, 0.03, 0.013, 0.003, C.card); }
    leaf(p, 0, 0.13, 0.2); kit.box(0, 0.105, 0.028, 0.006, 0.19, 0.006, C.trim); for (const y of [0.05, 0.16]) kit.box(0, y, 0.027, 0.12, 0.01, 0.005, C.trim); square(p); },
  shop(p) { const { kit, C, w } = p; board(p); slats(p, 0.07, 0.02, w * 0.68, 0.17, 9, C.shutter); kit.box(0.07, 0.03, 0.027, 0.06, 0.012, 0.006, C.dark); leaf(p, -w * 0.38, 0.085, 0.175, C.glass); awning(p, w * 0.98, 0.232, C.stripe, C.linen); square(p, 0, UP + 0.005); },
  store(p) { const { kit, C, w } = p; board(p, 0.3); for (const x of [-0.33, 0.33]) { kit.box(x * w, 0.15, 0.012, w * 0.29, 0.21, 0.008, C.glass); slats(p, x * w, 0.05, w * 0.29, 0.2, 6, C.trim, 0.02); }
    // A door that turns, behind a grille.
    kit.cyl(0, 0.125, -0.008, 0.072, 0.24, C.glass); kit.cyl(0, 0.252, -0.008, 0.08, 0.014, C.trim); for (const x of [-0.05, -0.025, 0, 0.025, 0.05]) kit.box(x, 0.125, 0.0645 - Math.abs(x) * 0.6, 0.005, 0.24, 0.005, C.trim);
    kit.box(0, 0.312, 0.05, w, 0.014, 0.1, C.trim); for (const x of [-0.36, 0.36]) { kit.box(x * w, 0.43, 0.014, 0.05, 0.2, 0.028, C.signBox); for (let i = 0; i < 4; i++) p.lit(x * w, 0.36 + i * 0.046, 0.0285, 0.03, 0.026, C.sign, 0.35); } square(p, 0, 0.435); },
  restaurant(p) { const { kit, C, w } = p; board(p); for (const x of [-0.3, 0.33]) { kit.box(x * w, 0.13, 0.013, w * 0.26, 0.12, 0.008, C.glass); kit.box(x * w, 0.13, 0.019, w * 0.26, 0.006, 0.006, C.trim); kit.box(x * w, 0.13, 0.019, 0.006, 0.12, 0.006, C.trim); }
    leaf(p, 0.015, 0.1, 0.2); kit.box(0.015, 0.14, 0.027, 0.06, 0.07, 0.005, C.glass); awning(p, w * 0.98, 0.236, C.cloth, C.cloth4);
    // The card in its box, lit.
    kit.box(0.112, 0.125, 0.026, 0.05, 0.072, 0.02, C.trim); p.lit(0.112, 0.125, 0.0365, 0.038, 0.058, C.paperLight, 0.75); for (const y of [0.108, 0.12, 0.132]) kit.box(0.112, y, 0.0368, 0.026, 0.003, 0.001, C.dark); square(p, 0, UP + 0.005); },
  club(p) { const { kit, C, w } = p; board(p, 0.3);
    // Ribs like organ pipes, the highest beside the sign: by day the house is known by its outline, by night by its sign and three thin tubes.
    for (const way of [-1, 1]) for (let i = 0; i < 4; i++) { const high = 0.52 - i * 0.065; kit.box(way * (0.145 + i * 0.042), high / 2, 0.02, 0.026, high, 0.03, C.rib, { k: 1 - i * 0.09 }); }
    leaf(p, 0, 0.14, 0.225); for (const [x, y] of [-0.035, 0.035].flatMap((a) => [0.05, 0.11, 0.17].map((b) => [a, b]))) { kit.box(x, y, 0.028, 0.058, 0.05, 0.006, C.pad); kit.box(x, y, 0.032, 0.008, 0.008, 0.004, C.pale); } kit.box(0, 0.115, 0.034, 0.008, 0.07, 0.008, C.pale);
    kit.box(0, 0.268, 0.05, 0.25, 0.018, 0.1, C.dark); kit.box(0, 0.268, 0.101, 0.25, 0.018, 0.004, C.rib); p.lit(0, 0.268, 0.1035, 0.236, 0.006, C.sign, 0.5); for (const way of [-1, 1]) p.lit(way * 0.094, 0.125, 0.0275, 0.006, 0.22, C.sign, 0.35);
    round(p, 0, 0.422, 0.115); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; p.lit(Math.cos(a) * 0.108, 0.422 + Math.sin(a) * 0.108, 0.0295, 0.013, 0.013, C.sign, 0.8); } },
  laboratory(p) { const { kit, C, w } = p; board(p); kit.box(0, 0.2, 0.013, w, 0.02, 0.008, C.stripe); leaf(p, 0, 0.17, 0.215); kit.box(0, 0.11, 0.027, 0.005, 0.21, 0.004, C.dark);
    for (const x of [-0.042, 0.042]) { kit.cyl(x, 0.145, 0.028, 0.024, 0.008, C.trim, { rx: Math.PI / 2 }); kit.cyl(x, 0.145, 0.031, 0.018, 0.008, C.glass, { rx: Math.PI / 2 }); } for (const x of [-0.37, 0.37]) { kit.box(x * w, 0.12, 0.016, w * 0.17, 0.1, 0.018, C.trim); slats(p, x * w, 0.078, w * 0.14, 0.084, 5, C.dark, 0.027); }
    kit.cyl(w * 0.47, 0.27, 0.03, 0.014, 0.5, C.pale); kit.cyl(w * 0.47, 0.525, 0.03, 0.02, 0.012, C.trim); square(p); },
  clinic(p) { const { kit, C, w } = p; board(p); kit.box(0, 0.235, 0.014, w, 0.03, 0.01, C.stripe); for (const x of [-0.055, 0.055]) { leaf(p, x, 0.1, 0.19, C.glass); kit.box(x, 0.1, 0.028, 0.1, 0.05, 0.004, C.frosted); } for (const x of [-0.35, 0.35]) { kit.box(x * w, 0.14, 0.013, w * 0.22, 0.1, 0.008, C.frosted); kit.box(x * w, 0.14, 0.019, 0.005, 0.1, 0.006, C.trim); }
    // A ramp along the wall, with a rail.
    kit.box(w * 0.3, 0.012, 0.045, w * 0.4, 0.014, 0.07, C.step, { rz: -0.07 }); kit.box(w * 0.3, 0.085, 0.078, w * 0.4, 0.006, 0.006, C.pale, { rz: -0.07 }); for (const x of [0.12, 0.3, 0.48]) kit.box(x * w, 0.05, 0.078, 0.006, 0.07, 0.006, C.pale); square(p); },
  studio(p) { const { kit, C, w } = p; board(p, 0.3); const at = -w * 0.12, wide = w * 0.56; leaf(p, at, wide, 0.235); kit.box(at, 0.12, 0.027, 0.008, 0.235, 0.005, C.dark); for (const way of [-1, 1]) for (const y of [0.05, 0.12, 0.19]) kit.box(at + way * wide * 0.25, y, 0.0265, wide * 0.42, 0.008, 0.005, C.trim);
    // A clapper lies open over the door, and over it a reel.
    const slate = (x, y, rz) => { kit.box(x, y, 0.03, wide + 0.02, 0.036, 0.02, C.dark, { rz }); for (let n = -2; n <= 2; n++) { const d = n * 0.074; kit.box(x + d * Math.cos(rz), y + d * Math.sin(rz), 0.041, 0.03, 0.036, 0.004, C.chalk, { rz: rz - 0.45 }); } };
    slate(at, 0.28, 0); slate(at, 0.334, -0.1); kit.cyl(at + wide * 0.5, 0.3, 0.036, 0.014, 0.02, C.trim, { rx: Math.PI / 2 });
    kit.cyl(-0.2, 0.46, 0.022, 0.078, 0.024, C.reel, { rx: Math.PI / 2 }); for (let n = 0; n < 5; n++) { const a = (n * Math.PI * 2) / 5 + 0.3; kit.cyl(-0.2 + Math.cos(a) * 0.044, 0.46 + Math.sin(a) * 0.044, 0.0335, 0.02, 0.003, C.dark, { rx: Math.PI / 2 }); } kit.cyl(-0.2, 0.46, 0.034, 0.012, 0.004, C.dark, { rx: Math.PI / 2 });
    // The lamp that says that they are at work is off.
    leaf(p, w * 0.36, 0.075, 0.17, C.dark); kit.box(w * 0.36, 0.225, 0.022, 0.1, 0.034, 0.03, C.signBox); kit.box(w * 0.36, 0.225, 0.038, 0.086, 0.022, 0.004, C.lampOff); square(p, 0.14, 0.45); },
  serverhall(p) { const { kit, C, w } = p; board(p, 0.32); kit.box(-w * 0.34, 0.165, 0.015, w * 0.2, 0.25, 0.012, C.dark); slats(p, -w * 0.34, 0.045, w * 0.18, 0.24, 9, C.shutter, 0.022);
    // Two large fans that stand still, and the cables that come down the wall from the roof.
    for (const x of [0.065, 0.225]) { kit.box(x, 0.165, 0.014, 0.148, 0.158, 0.014, C.fan); kit.cyl(x, 0.165, 0.021, 0.068, 0.008, C.dark, { rx: Math.PI / 2 }); for (let i = 0; i < 3; i++) kit.box(x, 0.165, 0.027, 0.125, 0.024, 0.004, C.trim, { rz: (i * Math.PI) / 3 + 0.2 }); kit.cyl(x, 0.165, 0.031, 0.018, 0.008, C.pale, { rx: Math.PI / 2 }); }
    leaf(p, -w * 0.115, 0.085, 0.19); kit.box(-w * 0.115 + 0.062, 0.115, 0.022, 0.018, 0.028, 0.014, C.pale); for (let i = 0; i < 5; i++) { p.lit(0.145, 0.095 + i * 0.036, 0.0225, 0.01, 0.01, C.sign, 0.7); kit.cyl(0.18 + i * 0.024, 0.415, 0.022, 0.0095, 0.27, i % 2 ? C.cable : C.pale); } for (const y of [0.345, 0.42, 0.5]) kit.box(0.228, y, 0.03, 0.13, 0.012, 0.012, C.trim); square(p, -0.02, 0.445); },
  control(p) { const { kit, C, w } = p; board(p, 0.3); for (let i = 0; i < 5; i++) { const x = (i - 2) * w * 0.19; kit.box(x, 0.235, 0.03, w * 0.17, 0.075, 0.01, C.glass, { rx: -0.45 }); kit.box(x - w * 0.095, 0.235, 0.03, 0.008, 0.085, 0.02, C.trim, { rx: -0.45 }); } kit.box(0, 0.282, 0.035, w, 0.012, 0.07, C.trim);
    leaf(p, 0, 0.1, 0.165); kit.cyl(0, 0.095, 0.03, 0.026, 0.008, C.trim, { rx: Math.PI / 2 }); kit.cyl(0, 0.095, 0.033, 0.017, 0.008, C.door, { rx: Math.PI / 2 }); for (const x of [-0.34, 0.34]) { kit.box(x * w, 0.09, 0.02, w * 0.2, 0.12, 0.028, C.cabinet); for (const y of [0.06, 0.09, 0.12]) kit.box(x * w, y, 0.036, w * 0.15, 0.006, 0.004, C.dark); }
    kit.cyl(0.18, 0.44, 0.03, 0.005, 0.24, C.pale); for (const y of [0.45, 0.5, 0.54]) kit.box(0.18, y, 0.03, 0.09 - (y - 0.45) * 0.5, 0.005, 0.005, C.pale); square(p, -0.02); },
  power(p) { const { kit, C, w } = p; board(p, 0.3); for (const way of [-1, 1]) { leaf(p, way * 0.1, 0.18, 0.23); slats(p, way * 0.1, 0.13, 0.12, 0.08, 5, C.dark, 0.028); } for (let i = 0; i < 8; i++) kit.box((i - 3.5) * 0.048, 0.03, 0.0275, 0.024, 0.036, 0.004, i % 2 ? C.hazard : C.dark);
    for (const x of [-0.41, 0.41]) { kit.cyl(x * w, 0.2, 0.038, 0.017, 0.4, C.pipe); for (const y of [0.09, 0.25, 0.37]) kit.cyl(x * w, y, 0.038, 0.024, 0.014, C.trim); } for (const x of [-0.2, 0.2]) { kit.cyl(x, 0.35, 0.035, 0.007, 0.08, C.dark); for (const y of [0.33, 0.35, 0.37]) kit.cyl(x, y, 0.035, 0.02, 0.009, C.insulator); } square(p); },
  metro(p) { const { kit, C, w } = p, half = w * 0.36; kit.box(0, 0.15, 0.004, w, 0.3, 0.01, C.face); kit.box(0, 0.155, 0.01, 2 * half, 0.25, 0.01, C.dark);
    // Steps up to a gate that is shut, a rail on both sides and one in the middle.
    steps(p, 0, 2 * half, 4); for (let i = -6; i <= 6; i++) kit.box((i * half) / 6.6, 0.165, 0.0185, 0.006, 0.19, 0.005, C.gate); for (const y of [0.1, 0.17, 0.245]) kit.box(0, y, 0.0205, 2 * half, 0.007, 0.005, C.gate); kit.box(0, 0.17, 0.026, 0.03, 0.03, 0.01, C.pale);
    for (const x of [-half, 0, half]) { kit.box(x, 0.118, 0.052, 0.007, 0.007, 0.075, C.pale, { rx: 0.7 }); kit.box(x, 0.06, 0.079, 0.007, 0.076, 0.007, C.pale); } for (const way of [-1, 1]) kit.box(way * (half + w * 0.065), 0.155, 0.04, w * 0.12, 0.31, 0.08, C.face);
    kit.box(0, 0.302, 0.06, w * 0.98, 0.04, 0.12, C.signBox); p.lit(0, 0.302, 0.1205, w * 0.9, 0.014, C.sign, 0.5); round(p, 0, 0.44, 0.105); },
  depot(p) { const { kit, C, w } = p; board(p, 0.31); kit.box(-w * 0.1, 0.14, 0.014, w * 0.72, 0.27, 0.01, C.trim); slats(p, -w * 0.1, 0.008, w * 0.67, 0.25, 5, C.shutter, 0.02); for (let i = 0; i < 4; i++) kit.box(-w * 0.1 + (i - 1.5) * w * 0.155, 0.182, 0.026, w * 0.11, 0.03, 0.004, C.glass);
    // Two rails that end at the door.
    for (const x of [-0.055, 0.055]) kit.box(-w * 0.1 + x, 0.004, 0.05, 0.01, 0.008, 0.07, C.pale); leaf(p, w * 0.39, 0.08, 0.175); for (const x of [-0.47, 0.28]) for (let i = 0; i < 4; i++) kit.box(x * w, 0.02 + i * 0.03, 0.03, 0.02, 0.03, 0.02, i % 2 ? C.dark : C.hazard); square(p, 0, 0.44); },
  warehouse(p) { const { kit, C, w } = p; board(p, 0.31); kit.box(-w * 0.12, 0.022, 0.04, w * 0.7, 0.044, 0.08, C.step); slats(p, -w * 0.12, 0.046, w * 0.6, 0.21, 11, C.shutter); for (const way of [-1, 1]) { kit.box(-w * 0.12 + way * w * 0.33, 0.15, 0.022, 0.024, 0.22, 0.03, C.trim); kit.box(-w * 0.12 + way * 0.12, 0.024, 0.082, 0.05, 0.03, 0.006, C.dark); }
    kit.box(-w * 0.12, 0.266, 0.055, w * 0.7, 0.014, 0.11, C.trim); leaf(p, w * 0.385, 0.08, 0.175); square(p, 0, 0.44); },
  coldstore(p) { const { kit, C, w } = p; board(p, 0.31); kit.box(-0.03, 0.135, 0.024, 0.28, 0.25, 0.036, C.trim); kit.box(-0.03, 0.133, 0.03, 0.25, 0.225, 0.04, C.door); for (const y of [0.07, 0.2]) { kit.box(-0.09, y, 0.053, 0.17, 0.016, 0.008, C.pale); kit.cyl(-0.172, y, 0.05, 0.012, 0.034, C.pale); } kit.box(0.065, 0.135, 0.056, 0.014, 0.08, 0.014, C.pale); kit.box(0.045, 0.135, 0.056, 0.05, 0.014, 0.012, C.pale);
    // Rime along its edges, and the box that cools it.
    for (let i = 0; i < 9; i++) kit.box(-0.15 + i * 0.03, 0.258 - (i % 3) * 0.004, 0.044, 0.026, 0.012 + (i % 3) * 0.006, 0.014, C.rime); kit.box(-0.03, 0.013, 0.05, 0.27, 0.01, 0.03, C.rime); kit.box(w * 0.37, 0.09, 0.03, w * 0.2, 0.14, 0.05, C.cabinet); kit.cyl(w * 0.37, 0.095, 0.056, 0.042, 0.006, C.dark, { rx: Math.PI / 2 }); for (const a of [0.4, 1.45, 2.5]) kit.box(w * 0.37, 0.095, 0.061, 0.07, 0.01, 0.003, C.trim, { rz: a }); square(p, 0, 0.44); },
};

// Of the same hue, `share` of the way to white.
const paler = (hex, share) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * share).toString(16).padStart(2, "0"); }).join("")}`;

// All of it as a group: one mesh per chunk for what is painted, one for what is lit,
// and the soft shade where walls meet the ground. `emitters` go to glow.js.
export function buildDressing(plan, cfg, { storey, uniforms, look, patchThing, patchSign, vehicle }) {
  const kit = createKit(), C = cfg.colors, signs = createSignPile(look.signs), emitters = [];
  const shine = (x, y, z, hex, more) => emitters.push({ x, y, z, color: hex, radius: 0.12, strength: 0.6, floor: 0.045, ...more });
  const wallHex = (b) => cfg.styles?.[b.style]?.walls?.[b.paint] ?? cfg.walls[b.paint];

  for (const t of plan.roof) {
    if (t.kind === "rim") {
      const { b, side } = t, [dx, dz] = FACES[side], w = 0.024, hi = 0.034;
      const cx = dx ? (dx > 0 ? b.x1 - w / 2 : b.x0 + w / 2) : (b.x0 + b.x1) / 2, cz = dz ? (dz > 0 ? b.z1 - w / 2 : b.z0 + w / 2) : (b.z0 + b.z1) / 2;
      kit.at(cx, b.h + hi / 2 - 0.004, cz);
      kit.box(0, 0, 0, dx ? w : b.x1 - b.x0, hi, dz ? w : b.z1 - b.z0, wallHex(b), { k: cfg.rimShade, pale: 1 - (cfg.styles?.[b.style]?.dayChroma ?? 1) });
      continue;
    }
    kit.at(t.x, t.y, t.z, t.turn);
    THINGS[t.kind](kit, C, t);
    if (t.kind === "panes" && t.lit) {
      const hex = (t.v * 7) % 1 < 0.7 ? cfg.stallLight : cfg.lampCool, [nx, nz] = [Math.round(Math.sin(t.turn)), Math.round(Math.cos(t.turn))], up = 0.0135 / Math.cos(t.lean);
      for (const i of [-1, 0, 1]) signs.slant(t.x + nz * i * 0.1325, t.y + up, t.z - nx * i * 0.1325, nx, nz, 0.118, 0.188, t.lean, hex, { k: cfg.slopes.k * (0.75 + 0.5 * ((t.v * 13 + i * 0.37 + 1) % 1)) });
      emitters.push({ x: t.x, y: t.y + 0.05, z: t.z, color: hex, strength: 0.2, radius: 0.2, floor: 0, far: true });
    }
    if (t.kind !== "lantern") continue;
    const hex = t.v < 0.6 ? cfg.stallLight : cfg.lampCool;
    for (const [nx, nz] of FACES) for (const along of [-0.045, 0.045]) signs.solid(t.x + nx * 0.0915 + nz * along, t.y + 0.052, t.z + nz * 0.0915 + nx * along, nx, nz, 0.076, 0.034, hex, { k: 0.7 });
    for (const px of [-0.045, 0.045]) for (const pz of [-0.045, 0.045]) signs.plate(t.x + px, t.y + 0.0785, t.z + pz, 1, 0, 0.074, 0.074, hex, { k: 0.34 + 0.2 * ((t.v * 5 + px * 9 + pz * 31 + 2) % 1) });
    emitters.push({ x: t.x, y: t.y + 0.045, z: t.z, color: hex, strength: 0.28, radius: 0, floor: t.y + 0.004, pool: [0.22, 0.22], far: true });
  }
  // Lit glass in saw-teeth and roof lights.
  for (const t of plan.glazing ?? []) {
    const hex = t.v < 0.75 ? cfg.stallLight : cfg.lampCool, [nx, nz] = [Math.round(Math.sin(t.turn)), Math.round(Math.cos(t.turn))], out = 0.004, n = 4;
    for (let i = 0; i < n; i++) { const along = ((i + 0.5) / n - 0.5) * t.wide; signs.slant(t.x + nx * out * Math.sin(t.lean) + nz * along, t.y + out * Math.cos(t.lean), t.z + nz * out * Math.sin(t.lean) - nx * along, nx, nz, t.wide / n - 0.014, t.deep, t.lean, hex, { k: cfg.slopes.k * (0.55 + 0.7 * ((t.v * 11 + i * 0.41) % 1)) }); }
  }
  // Lit shop windows: glass in three panes, a frame, and an awning over it.
  for (const t of plan.displays ?? []) {
    const { wide, low, high, k, strength } = cfg.displays, tall = high - low, y = (low + high) / 2, hex = t.v < 0.7 ? cfg.stallLight : cfg.lampCool, ax = t.nz, az = -t.nx;
    kit.at(t.x, 0, t.z, Math.atan2(t.nx, t.nz));
    kit.box(0, y, 0.004, wide + 0.03, tall + 0.024, 0.012, C.dark); kit.box(0, low - 0.012, 0.014, wide + 0.04, 0.012, 0.03, C.concrete);
    kit.box(0, high + 0.024, 0.05, wide + 0.06, 0.008, 0.105, cfg.styles?.[t.style]?.accent ?? C.cloth, { rx: 0.22 });
    for (const i of [-1, 0, 1]) signs.solid(t.x + t.nx * 0.0115 + (ax * i * wide) / 3, y, t.z + t.nz * 0.0115 + (az * i * wide) / 3, t.nx, t.nz, wide / 3 - 0.012, tall, hex, { k: k * (0.8 + 0.4 * ((t.v * 7 + i * 0.37 + 1) % 1)) });
    // What stands in it.
    for (const [x, w, h] of [[-0.3, 0.05, 0.6], [0.02, 0.09, 0.35], [0.33, 0.04, 0.75]]) kit.box(x * wide, low + (h * tall) / 2, 0.0125, w, h * tall, 0.002, C.dark);
    shine(t.x + t.nx * 0.02, y, t.z + t.nz * 0.02, hex, { tall: tall / 2, width: wide / 2, radius: 0.06, strength, wall: [t.nx, t.nz], far: true });
  }
  // The lit glass of a base: between its bars, and lower at the shoulders of an arch.
  for (const t of plan.glass ?? []) {
    const hex = cfg.depth.tones[t.tone], high = t.high - t.low, arch = t.kind === "arch", tall = high - (arch ? archRise(t) : 0), n = Math.max(1, Math.round(t.wide / 0.12)), wide = t.wide / n;
    const pane = (along, y0, y1, w, k) => signs.solid(t.x + t.nx * 0.006 + t.nz * along, t.low + (y0 + y1) / 2, t.z + t.nz * 0.006 - t.nx * along, t.nx, t.nz, w, y1 - y0, hex, { k: t.k * k });
    // Brightest under its ceiling; something stands before it lower down.
    for (let i = 0; i < n; i++) { const v = (t.v * 13 + i * 0.37) % 1, along = (i + 0.5 - n / 2) * wide, own = 0.75 + 0.5 * v, sill = tall * (0.18 + 0.35 * ((v * 7) % 1)); pane(along, sill, tall * 0.72, wide - 0.012, own); pane(along, tall * 0.72, tall - 0.004, wide - 0.012, own * 1.7); pane(along, 0.004, sill, wide - 0.012, own * 0.35); }
    if (arch) pane(0, tall + 0.006, tall + (high - tall) * 0.62, t.wide * 0.74, 0.9);
  }
  // A thin line of light along the lower edge of what stands out.
  for (const t of plan.outs ?? []) if (t.lit) signs.solid(t.x + t.nx * (t.by + 0.0015), t.y0 + (t.thin ? 0.005 : 0.009), t.z + t.nz * (t.by + 0.0015), t.nx, t.nz, t.wide - 0.02, t.thin ? 0.008 : 0.012, cfg.depth.tones[t.lit.tone], { k: t.lit.edge ?? cfg.depth.edge });
  for (const t of plan.fronts ?? []) {
    const put = { kit, C: { ...C, ...cfg.fronts.common, ...cfg.fronts.kinds[t.kind] }, w: t.wide }, at = (x, y, z) => [t.x + t.nz * x + t.nx * z, t.y + y, t.z - t.nx * x + t.nz * z, t.nx, t.nz];
    kit.at(t.x, t.y, t.z, Math.atan2(t.nx, t.nz));
    put.lit = (x, y, z, w, h, hex, k = 1) => signs.solid(...at(x, y, z), w, h, hex, { k });
    // Its sign: the picture of the place, and nothing written.
    put.sign = (x, y, z, size, { cut = false, k = 1 } = {}) => { signs.glyph(...at(x, y, z), size, placeTile(t.kind), put.C.sign, { k, mode: cut ? "cut" : "steady" }); shine(...at(x, y, z).slice(0, 3), put.C.sign, { tall: size / 2, width: size / 2, radius: 0.07, strength: cfg.fronts.light, self: cfg.self.shop, wall: [t.nx, t.nz], far: true }); };
    FRONT_OF[t.kind](put);
  }
  for (const t of plan.yard ?? []) { kit.at(t.x, t.y, t.z, t.turn); THINGS[t.kind](kit, C, t); }
  // Hooded lamps on walls: they light the wall under them and the pavement at its foot.
  for (const t of plan.hoods ?? []) {
    kit.at(t.x, t.y, t.z, Math.atan2(t.nx, t.nz));
    kit.box(0, 0, 0.012, 0.022, 0.03, 0.024, C.dark); kit.box(0, 0.012, 0.03, 0.06, 0.008, 0.055, C.roofPale, { rx: 0.25 });
    signs.solid(t.x + t.nx * 0.05, t.y + 0.001, t.z + t.nz * 0.05, t.nx, t.nz, 0.045, 0.007, cfg.lampWarm);
    shine(t.x + t.nx * 0.03, t.y - 0.03, t.z + t.nz * 0.03, cfg.lampWarm, { tall: 0.03, width: 0.012, radius: cfg.hoods.radius, strength: cfg.hoods.strength, wall: [t.nx, t.nz], far: true });
  }
  // Rails: posts and one bar on a roof, two bars at a quay.
  for (const t of plan.rails ?? []) {
    const n = Math.max(1, Math.round(t.long / 0.5)), bars = t.kind === "quay" ? [1, 0.5] : [1];
    const foot = t.foot ?? 0;
    kit.at(t.x, t.y, t.z, t.alongX ? 0 : Math.PI / 2);
    for (const up of bars) kit.box(0, t.high * up - 0.003, 0, t.long, 0.006, 0.006, C.steel);
    for (let i = 0; i < n; i++) kit.box(-t.long / 2 + ((i + 0.5) * t.long) / n, (t.high - 0.006 - foot) / 2, 0, 0.007, t.high - 0.006 + foot, 0.007, C.steel);
  }
  for (const t of [...plan.front, ...plan.kerb]) {
    kit.at(t.x, t.y, t.z, t.turn);
    THINGS[t.kind](kit, C, t);
    if (t.kind === "vending") {
      const hex = cfg.vending[Math.floor(t.v * cfg.vending.length) % cfg.vending.length], [x, z] = [t.x + t.nx * 0.0165, t.z + t.nz * 0.0165];
      signs.solid(x, t.y + 0.115, z, t.nx, t.nz, 0.078, 0.1, hex, { k: 0.75, mode: t.v < 0.2 ? "neon" : "steady", phase: t.v });
      shine(x, t.y + 0.11, z, hex, { tall: 0.05, radius: 0.09, strength: 0.5, wall: [t.nx, t.nz], width: 0.04 });
    } else if (t.kind === "stall") {
      signs.solid(t.x + t.nx * 0.09, t.y + 0.192, t.z + t.nz * 0.09, t.nx, t.nz, 0.24, 0.012, cfg.stallLight, { k: 0.95 });
      shine(t.x + t.nx * 0.05, t.y + 0.17, t.z + t.nz * 0.05, cfg.stallLight, { radius: 0.12, strength: 0.5, width: 0.12, wall: [t.nx, t.nz] });
    } else if (t.kind === "column") {
      shine(t.x, t.y + 0.15, t.z, cfg.columnLight, { radius: 0.07, strength: 0.5 });
      signs.solid(t.x + t.nx * 0.019, t.y + 0.1, t.z + t.nz * 0.019, t.nx, t.nz, 0.012, 0.1, cfg.columnLight);
    }
  }
  for (const t of plan.wall) {
    kit.at(t.x, t.y, t.z, Math.atan2(t.nx, t.nz));
    if (t.kind === "unit") { THINGS.unit(kit, C, t); continue; }
    for (let s = 1; s < t.storeys; s++) {
      const y = s * storey;
      kit.box(0, y, 0.045, 0.24, 0.007, 0.085, C.iron);
      kit.box(0, y + 0.075, 0.086, 0.24, 0.005, 0.005, C.iron);
      for (const x of [-0.118, 0.118, 0]) kit.box(x, y + 0.038, 0.086, 0.005, 0.075, 0.005, C.iron);
      if (s > 1) kit.box(0.0, y - storey / 2, 0.045, 0.012, 0.29, 0.04, C.iron, { rz: s % 2 ? 0.75 : -0.75 });
    }
  }
  for (const t of plan.road) { kit.at(t.x, t.y, t.z); kit.cyl(0, 0.0015, 0, 0.055, 0.004, C.manhole); kit.box(0, 0.004, 0, 0.07, 0.001, 0.006, C.dark); kit.box(0, 0.004, 0.018, 0.055, 0.001, 0.006, C.dark); kit.box(0, 0.004, -0.018, 0.055, 0.001, 0.006, C.dark); }
  for (const t of plan.vents) { kit.at(t.x, t.y, t.z, t.ew ? 0 : Math.PI / 2); kit.box(0, 0.0015, 0, 0.13, 0.004, 0.05, C.dark); for (let i = 0; i < 6; i++) kit.box(-0.05 + i * 0.02, 0.004, 0, 0.007, 0.002, 0.045, C.steel); }
  for (const t of plan.parked) {
    kit.at(t.x, t.y, t.z, t.turn);
    kit.pour(vehicle(Math.floor(t.v * 3) % 3, cfg.paints[Math.floor(t.w * cfg.paints.length) % cfg.paints.length]));
  }
  for (const t of plan.over) {
    const n = 7, half = 0.72, at = (i) => ({ across: -half + (2 * half * i) / n, y: t.y - 0.09 * (1 - ((2 * i) / n - 1) ** 2) });
    for (let i = 0; i < n; i++) {
      const a = at(i), b = at(i + 1), mid = (a.across + b.across) / 2, len = Math.hypot(b.across - a.across, b.y - a.y), lift = Math.atan2(b.y - a.y, b.across - a.across);
      const x = t.x + (t.ew ? t.along : mid), z = t.z + (t.ew ? mid : t.along);
      kit.at(x, (a.y + b.y) / 2, z);
      if (t.ew) kit.box(0, 0, 0, 0.006, 0.006, len, C.dark, { rx: -lift }); else kit.box(0, 0, 0, len, 0.006, 0.006, C.dark, { rz: lift });
      if (t.kind !== "lights" || !i) continue;
      const hex = cfg.lanterns[(i + Math.floor(t.v * 9)) % cfg.lanterns.length], [lx, lz] = [t.x + (t.ew ? t.along : a.across), t.z + (t.ew ? a.across : t.along)];
      for (const [nx, nz] of FACES) signs.solid(lx + nx * 0.01, a.y - 0.022, lz + nz * 0.01, nx, nz, 0.02, 0.026, hex);
      shine(lx, a.y - 0.02, lz, hex, { radius: 0.055, strength: 0.4 });
    }
  }

  // What stands on a roof lights the roof. Its reflection lies in the street, if anywhere.
  const onRoof = (s, tall, width, strength) => {
    shine(s.x, s.y, s.z, s.hex, { tall, width, radius: 0.13, strength, mode: s.mode, phase: s.v, far: true });
    emitters.push({ x: s.x, y: s.y, z: s.z, color: s.hex, strength: 0.55, radius: 0, floor: s.foot + (s.over ?? 0) + 0.004, mode: s.mode, phase: s.v, pool: s.pool.map((half) => half - (s.over ?? 0)), far: true });
  };
  for (const s of plan.signs) {
    const ax = s.nz, az = -s.nx, turn = Math.atan2(s.nx, s.nz), more = { mode: s.mode, phase: s.v };
    const glyph = (i) => glyphTile(hash2(0x916 + i, Math.floor(s.v * 4096), s.count));
    if (s.kind === "blade") {
      // Out from the wall like a flag, so that both directions of the street read it.
      const tall = s.count * s.cell;
      kit.at(s.x, s.y, s.z, turn);
      kit.box(0, 0, 0, 0.022, tall + 0.02, s.cell + 0.02, C.signBox);
      for (const y of [-tall * 0.35, tall * 0.35]) kit.box(0, y, -0.055, 0.008, 0.008, 0.05, C.dark);
      for (const way of [1, -1]) for (let i = 0; i < s.count; i++) {
        const tile = i ? glyph(i) : pictureTile(s.picture);
        signs.glyph(s.x + ax * 0.0125 * way, s.y + tall / 2 - (i + 0.5) * s.cell, s.z + az * 0.0125 * way, ax * way, az * way, s.cell * 0.96, tile, s.hex, more);
      }
      shine(s.x, s.y, s.z, s.hex, { tall: tall / 2, radius: 0.11, strength: 0.6, self: cfg.self.blade, wall: [s.nx, s.nz], ...more });
    } else if (s.kind === "pylon" || s.kind === "crown") {
      // Four walls of writing, or two: whoever looks from wherever reads one of them.
      const tower = s.kind === "pylon", tall = tower ? s.count * s.cell : s.cell, wide = tower ? s.cell : s.count * s.cell, deep = tower ? s.cell + 0.024 : 0.03;
      const low = s.y - tall / 2, foot = tower ? PYLON_FOOT : CROWN_FOOT;
      kit.at(s.x, s.y, s.z, turn);
      kit.box(0, 0, 0, wide + 0.024, tall + 0.02, deep, C.signBox);
      for (const x of [-wide * 0.38, wide * 0.38]) kit.box(x, low - s.y - foot / 2, 0, 0.018, foot, tower ? deep * 0.8 : 0.018, C.iron);
      if (tower) { kit.box(0, tall / 2 + 0.018, 0, wide * 0.6, 0.02, deep * 0.6, C.iron); kit.box(0, tall / 2 + 0.07, 0, 0.008, 0.1, 0.008, C.iron); }
      for (const [nx, nz] of tower ? FACES : [[s.nx, s.nz], [-s.nx, -s.nz]]) {
        const out = (tower ? s.cell / 2 + 0.012 : 0.015) + 0.002;
        for (let i = 0; i < s.count; i++) {
          const along = tower ? 0 : (i - (s.count - 1) / 2) * s.cell, y = tower ? s.y + tall / 2 - (i + 0.5) * s.cell : s.y;
          signs.glyph(s.x + nx * out + nz * along, y, s.z + nz * out - nx * along, nx, nz, s.cell * 0.96, i ? glyph(i) : pictureTile(s.picture), s.hex, { mode: s.mode, phase: s.mode === "run" ? i / s.count : s.v });
        }
      }
      onRoof(s, tall / 2, tower ? 0 : wide / 3, 0.55);
    } else if (s.kind === "tube") {
      const w = TUBE_WIDE, along = [Math.abs(s.nz), Math.abs(s.nx)];
      signs.tube(s.x, s.y, s.z, along[0], along[1], s.long, s.hex, more);
      for (const way of s.roof ? [1, -1] : [1]) signs.solid(s.x + s.nx * way * w / 2, s.y - 0.007, s.z + s.nz * way * w / 2, s.nx * way, s.nz * way, s.long, w, s.hex, more);
      // Its light lies along the wall under it, and along the roof behind it.
      emitters.push({ x: s.x, y: s.y, z: s.z, color: s.hex, radius: 0.075, width: s.long / 2 - 0.06, strength: 0.6, wall: [s.nx, s.nz], floor: 0.045, tube: true, far: true, ...more });
      if (s.roof) emitters.push({ x: s.x - s.nx * (0.09 + (s.over ?? 0)), y: s.y, z: s.z - s.nz * (0.09 + (s.over ?? 0)), color: s.hex, radius: 0, strength: 0.6, floor: s.foot + (s.over ?? 0) + 0.004, pool: [along[0] ? s.long * 0.6 : 0.16, along[1] ? s.long * 0.6 : 0.16], far: true, ...more });
    } else if (s.kind === "grand") {
      // A dark box, a plate that glows from below, a thin frame, a picture and a name.
      const grand = s.hero ? { ...cfg.grand, letterMost: cfg.grand.board.letterMost } : cfg.grand, laid = layBoard(s, grand), face = (x, y, out) => [s.x + ax * x + s.nx * out, s.y + y, s.z + az * x + s.nz * out, s.nx, s.nz];
      kit.at(s.x, s.y, s.z, turn);
      kit.box(0, 0, -0.012, s.wide, s.high, 0.024, C.signBox);
      const band = (s.high - 0.02) / grand.fill.length;
      grand.fill.forEach((k, i) => signs.solid(...face(0, -s.high / 2 + 0.01 + (i + 0.5) * band, 0.002), s.wide - 0.02, band, s.hex, { ...more, k }));
      for (const way of [1, -1]) {
        signs.solid(...face(0, way * (s.high / 2 - 0.012), 0.005), s.wide - 0.02, grand.frame, s.hex, more);
        signs.solid(...face(way * (s.wide / 2 - 0.012), 0, 0.005), grand.frame, s.high - 0.02, s.hex, more);
      }
      signs.glyph(...face(laid.picture.x, laid.picture.y, 0.006), laid.picture.size, pictureTile(s.picture), s.hex, { ...more, mode: "cut" });
      for (const line of laid.lines) [...line.text].forEach((key, i) => {
        const along = (i - (line.text.length - 1) / 2) * laid.size * LETTER_WIDE, [x, y] = laid.down ? [line.x, line.y - along] : [line.x + along, line.y];
        if (key !== " ") signs.letter(...face(x, y, 0.006), laid.size, key, paler(s.hex, grand.write), { ...more, mode: "cut", down: laid.down });
      });
      shine(s.x, s.y, s.z, s.hex, { tall: s.high / 2, width: s.wide / 2, radius: grand.halo.radius, strength: grand.halo.strength, self: cfg.self.grand, wall: [s.nx, s.nz], ...more });
    } else if (["gate", "post", "trim"].includes(s.kind)) {
      const [wide, high] = s.kind !== "post" ? [s.long, 0.016] : [0.013, s.long];
      kit.at(s.x, s.y, s.z, turn);
      kit.box(0, 0, -0.008, wide + 0.02, high + 0.014, 0.014, C.signBox);
      signs.solid(s.x, s.y, s.z, s.nx, s.nz, wide, high, s.hex, more);
      shine(s.x, s.y, s.z, s.hex, { tall: high / 2, width: wide / 2, radius: 0.08, strength: 0.5, wall: [s.nx, s.nz], ...more });
    } else if (s.kind === "hanger") {
      kit.at(s.x, s.y, s.z, turn);
      kit.box(0, 0, 0, 0.02, s.cell + 0.016, s.cell + 0.016, C.signBox);
      kit.box(0, s.cell / 2 + 0.014, -0.02, 0.007, 0.007, s.cell + 0.03, C.iron);
      for (const way of [1, -1]) signs.glyph(s.x + ax * 0.0115 * way, s.y, s.z + az * 0.0115 * way, ax * way, az * way, s.cell * 0.94, pictureTile(s.picture), s.hex, more);
      shine(s.x, s.y, s.z, s.hex, { tall: s.cell / 2, radius: 0.085, strength: 0.5, wall: [s.nx, s.nz], ...more });
    } else if (s.kind === "mark") {
      const [rx, rz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][s.turn];
      for (let i = 0; i < s.count; i++) {
        const along = (i - (s.count - 1) / 2) * s.cell * 0.94;
        signs.laid(s.x + rx * along, s.y, s.z + rz * along, rx, rz, s.cell * 0.9, i ? glyph(i) : pictureTile(s.picture), s.hex, { k: cfg.markShade, mode: "paint" });
      }
    } else if (s.kind === "screen" || s.kind === "billboard") {
      kit.at(s.x, s.y, s.z, turn);
      const board = s.kind === "billboard", back = board ? 0.045 : 0.02;
      kit.box(0, 0, -back / 2 - 0.002, s.wide + 0.025, s.high + 0.025, back, C.signBox);
      signs.screen(s.x, s.y, s.z, s.nx, s.nz, s.wide, s.high, s.hex, s.v);
      if (!board) { shine(s.x, s.y, s.z, s.hex, { tall: s.high / 2, width: s.wide / 2, radius: 0.12, strength: 0.4, self: cfg.self.screen, wall: [s.nx, s.nz] }); continue; }
      // The other side shows another picture to the other two views.
      const other = back + 0.004;
      signs.screen(s.x - s.nx * other, s.y, s.z - s.nz * other, -s.nx, -s.nz, s.wide, s.high, s.hex, (s.v + 0.37) % 1);
      for (const x of [-0.2, 0.2]) { kit.box(x, (s.foot - s.y) / 2 - s.high / 4, -back / 2, 0.016, s.y - s.foot - s.high / 2 + 0.03, 0.016, C.iron); }
      onRoof(s, s.high / 2, s.wide / 3, 0.4);
    } else {
      const wide = s.count * s.cell, dull = s.kind === "stencil";
      if (!dull) { kit.at(s.x, s.y, s.z, turn); kit.box(0, 0, -0.008, wide + 0.016, s.cell + 0.016, 0.014, C.signBox); }
      for (let i = 0; i < s.count; i++) {
        const along = (i - (s.count - 1) / 2) * s.cell, tile = i ? glyph(i) : pictureTile(s.picture);
        signs.glyph(s.x + ax * along, s.y, s.z + az * along, s.nx, s.nz, s.cell * 0.94, tile, s.hex, { ...more, k: dull ? 0.35 : 1 });
      }
      if (!dull) shine(s.x, s.y, s.z, s.hex, { tall: s.cell / 2, width: wide / 2, radius: 0.09, strength: s.kind === "shop" ? 0.5 : 0.45, self: cfg.self[s.kind], wall: [s.nx, s.nz], ...more });
    }
  }
  for (const s of plan.studs) signs.plate(s.x, s.y, s.z, s.ax, s.az, cfg.stud.long, cfg.stud.wide, cfg.stud.hex, { k: cfg.stud.k, mode: "night" });
  for (const s of plan.air) {
    for (const way of [1, -1]) signs.glyph(s.x, s.y, s.z, s.nx * way, s.nz * way, s.size, pictureTile(s.picture), s.hex, { k: cfg.holo.k, mode: "holo", phase: s.v });
    shine(s.x, s.y, s.z, s.hex, { tall: s.size / 2, width: s.size / 4, radius: 0.14, strength: 0.35 });
  }
  for (const l of plan.lamps) emitters.push({ x: l.x, y: l.y, z: l.z, color: l.hex, radius: l.radius, strength: l.strength, mode: l.mode, phase: l.phase, floor: l.floor, post: l.post });

  const group = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  patchThing?.(paint);
  for (const geometry of kit.piles.geometries({ extra: "pale" })) {
    const mesh = new THREE.Mesh(geometry, paint);
    mesh.userData.role = "fitting"; mesh.userData.dressing = true; mesh.userData.live = true;
    group.add(mesh);
  }
  const lit = signs.build(uniforms, patchSign);
  if (lit) group.add(lit);
  return { group, emitters };
}

// Where a wall meets the ground it is darker, outside too. One quad per open side.
// And of what stands about: a soft patch under it, as under a car. How wide and deep each kind stands on the ground.
const STANDS = { bin: [0.065, 0.055], box: [0.05, 0.03], drums: [0.15, 0.07], stall: [0.27, 0.12], boxes: [0.13, 0.08], vending: [0.1, 0.08], planter: [0.16, 0.075], crates: [0.2, 0.1], pallets: [0.17, 0.12],
  hedge: [0.3, 0.09], tree: [0.12, 0.12], bench: [0.2, 0.05], barrel: [0.07, 0.07], crate: [0.1, 0.1], ...Object.fromEntries(Object.entries(YARD_SPANS).map(([kind, [w, d]]) => [kind, [2 * w - 0.02, 2 * d - 0.02]])) };
export function buildFoot(instances, tiles, size, groundAt, { reach, opacity, color, under }, things = []) {
  const position = [], uv = [], index = [];
  const cells = new Set(instances.filter((b) => !b.sub).map((b) => b.y * size + b.x));
  for (const b of instances) {
    if (b.sub) continue;
    for (const [dx, dz] of FACES) {
      if (cells.has((b.y + dz) * size + b.x + dx) || b.x + dx < 0 || b.x + dx >= size || b.y + dz < 0 || b.y + dz >= size) continue;
      const wall = dx ? (dx > 0 ? b.x1 : b.x0) : (dz > 0 ? b.z1 : b.z0), far = wall + (dx || dz) * reach;
      const [a, c] = dx ? [b.z0, b.z1] : [b.x0, b.x1], at = (w, l) => (dx ? [w, l] : [l, w]);
      const base = position.length / 3;
      for (const [w, l, v] of [[wall, a, 1], [wall, c, 1], [far, c, 0], [far, a, 0]]) {
        const [x, z] = at(w, l), out = dx ? [x + dx * 0.02, z] : [x, z + dz * 0.02];
        position.push(x, groundAt(...out) + 0.004, z); uv.push(0.5, v);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  for (const t of things) {
    const stands = STANDS[t.kind];
    if (!stands) continue;
    const [w, d] = stands.map((v) => v / 2), c = Math.cos(t.turn ?? 0), s = Math.sin(t.turn ?? 0), base = position.length / 3;
    // Dark under the thing itself, and nothing at `under` cells beside it: ten triangles, because a city has two thousand of them.
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const put = (x, z, v) => { const px = t.x + x * c + z * s, pz = t.z - x * s + z * c; position.push(px, groundAt(px, pz) + 0.0045, pz); uv.push(0.5, v); };
    for (const [ix, iz] of corners) put(ix * w, iz * d, 0.9);
    for (const [ix, iz] of corners) put(ix * (w + under * 0.8), iz * (d + under * 0.8), 0);
    index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; index.push(base + i, base + j, base + j + 4, base + i, base + j + 4, base + i + 4); }
  }
  if (!index.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(color), alphaMap: fadeTexture((u, v) => v * v), opacity,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.userData.role = "shade"; mesh.userData.live = true;
  return mesh;
}
