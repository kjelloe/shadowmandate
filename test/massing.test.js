// test/massing.test.js — the block-massing pass (playtest 4, finding 1).
//
// The complaint being fixed: every building-mass CELL extruded into its own
// tower, so every city block read as a lone highriser and the city read as a
// bar chart. Massing now groups contiguous mass cells into BLOCKS and gives
// each block an architectural character. The properties protected here:
//   - grouping is by real 4-connectivity, interiors detected correctly;
//   - massing is deterministic per seed (two players see the same city);
//   - every block cell is drawn, and nothing is drawn off the block footprint
//     (the honesty rule: the visual mass IS the gameplay mass);
//   - multi-cell blocks join into one continuous building, not a tower row;
//   - the template set actually varies — low-rise blocks EXIST, which is the
//     entire point of the pass — while the skyline keeps real towers;
//   - courtyard blocks are hollow and podium towers rise above their slab.
//
// Since D75 (specs/10, "open the street") the walls stand back from a kerb by at
// most SETBACK, heights are whole storeys of human size, and no tower faces a
// road. The honesty rule keeps that one exception and no other.
//
// Also here: viewHalfSpans, the camera-rotation clamp maths for the 45-degree
// Syndicate-style view — pure, so it is tested where it can fail.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { makeWorld } from "./helpers.js";
import {
  setTerrainTokens, blockRegions, blockMassing, buildBlocks, buildWindowData,
  BLOCK_TILE, MASSING_MAX_H, MASSING_JOIN, SETBACK, SHEET_SLOTS, PARCEL_MAX, WIN_TEX, SLOT_TEX,
} from "../client/js/terrain3d.js";
import { clampMargin, clampCamera } from "../client/js/scene.js";

const root = new URL("../", import.meta.url);
const tokens = JSON.parse(readFileSync(new URL("client/assets/metadata/style_tokens.json", root)));
setTerrainTokens(tokens.terrain);
const { storey, parapet } = tokens.terrain.facade;

function rectMap(size, rects) {
  const tiles = new Uint8Array(size * size);
  for (const [x0, y0, w, h] of rects) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) tiles[y * size + x] = BLOCK_TILE;
    }
  }
  return tiles;
}

// A city's worth of block shapes, separated so each rect is its own region:
// singles, strips, squares — every size class the template picker branches on.
function varietyMap(size = 40) {
  const shapes = [[1, 1], [2, 1], [3, 1], [2, 2], [3, 2], [3, 3]];
  const rects = [];
  let i = 0;
  for (let y = 1; y + 4 < size; y += 5) {
    for (let x = 1; x + 4 < size; x += 5) {
      const [w, h] = shapes[i++ % shapes.length];
      rects.push([x, y, w, h]);
    }
  }
  return { tiles: rectMap(size, rects), size };
}

const regionOf = (regions, x, y) =>
  regions.find((r) => r.cells.some(([cx, cy]) => cx === x && cy === y));

test("regions: 4-connectivity grouping, and interiors detected correctly", () => {
  const size = 12;
  // A 3x3 square, an isolated single, and an L that touches neither.
  const tiles = rectMap(size, [[1, 1, 3, 3], [6, 1, 1, 1], [1, 6, 1, 2]]);
  tiles[7 * size + 2] = BLOCK_TILE;   // completes the L: (1,6),(1,7),(2,7)
  const regions = blockRegions(tiles, size);
  assert.equal(regions.length, 3, "three separated shapes must be three regions");
  const square = regionOf(regions, 2, 2);
  assert.equal(square.cells.length, 9);
  assert.deepEqual(square.interior, [[2, 2]],
    "a 3x3 square has exactly one interior cell — its centre");
  assert.equal(regionOf(regions, 6, 1).cells.length, 1);
  const ell = regionOf(regions, 2, 7);
  assert.equal(ell.cells.length, 3, "the L is one region — diagonals alone must NOT join");
  assert.equal(ell.interior.length, 0, "an L-shape has no interior");
});

test("massing is deterministic per seed, and different across seeds", () => {
  const { tiles, size } = varietyMap();
  const a = blockMassing(tiles, size, 4711);
  const b = blockMassing(tiles, size, 4711);
  assert.deepEqual(a.instances, b.instances,
    "the same seed must build the same city on every machine");
  assert.notDeepEqual(a.instances, blockMassing(tiles, size, 90210).instances,
    "different worlds should not share a skyline");
});

test("massing covers every block cell, and draws only on block cells", () => {
  const { tiles, size } = varietyMap();
  const { instances } = blockMassing(tiles, size, 4711);
  const baseAt = new Map();
  for (const inst of instances) {
    assert.equal(tiles[inst.y * size + inst.x], BLOCK_TILE,
      `instance at ${inst.x},${inst.y} sits off the block footprint — the honesty rule`);
    if (!inst.sub) baseAt.set(inst.y * size + inst.x, (baseAt.get(inst.y * size + inst.x) ?? 0) + 1);
  }
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== BLOCK_TILE) continue;
    assert.equal(baseAt.get(i), 1,
      `block cell ${i % size},${Math.floor(i / size)} must carry exactly one base box`);
  }
});

test("heights and footprints stay inside the caps", () => {
  const { tiles, size } = varietyMap();
  const { instances } = blockMassing(tiles, size, 4711);
  for (const inst of instances) {
    assert.ok(inst.h >= storey && (inst.lift ?? 0) + inst.h <= MASSING_MAX_H,
      `height ${inst.h} at ${inst.x},${inst.y} escapes [one storey, ${MASSING_MAX_H}]`);
    for (const [lo, hi, cell] of [[inst.x0, inst.x1, inst.x], [inst.z0, inst.z1, inst.y]]) {
      assert.ok(hi > lo && lo >= cell - MASSING_JOIN - 1e-9 && hi <= cell + 1 + MASSING_JOIN + 1e-9,
        `the box at ${inst.x},${inst.y} leaves its cell (${lo}..${hi})`);
    }
    assert.ok(inst.tone >= 0 && inst.tone <= 1, "tone must stay a 0..1 ramp position");
  }
});

test("no seam INSIDE a block, and a wall stands back only from a kerb (D75)", () => {
  const { tiles, size } = varietyMap();
  for (let x = 0; x < size; x++) tiles[5 * size + x] = 1;    // a street along some of the blocks
  const { regions, instances } = blockMassing(tiles, size, 4711);
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]);
  let seams = 0, kerbs = 0, flush = 0;
  for (const b of instances.filter((i) => !i.sub)) {
    const alone = regionOf(regions, b.x, b.y).cells.length === 1;
    // How far each wall stands inside its own cell line; negative overlaps.
    const sides = [[1, 0, b.x + 1 - b.x1], [-1, 0, b.x0 - b.x], [0, 1, b.y + 1 - b.z1], [0, -1, b.z0 - b.y]];
    for (const [dx, dy, gap] of sides) {
      const next = tileAt(b.x + dx, b.y + dy);
      if (next === BLOCK_TILE) {
        assert.ok(gap < 0, `a seam between ${b.x},${b.y} and its neighbour — the tower row is back`); seams++;
      } else if (next === 1) {
        assert.ok(Math.abs(gap - SETBACK) < 1e-9, `the wall at ${b.x},${b.y} is ${gap} from the kerb line`); kerbs++;
      } else if (alone) {
        assert.ok(gap > 0 && gap < SETBACK, "an isolated building should keep its street gap");
      } else {
        assert.equal(gap, 0, `the wall at ${b.x},${b.y} left the block line where there is no kerb`); flush++;
      }
    }
  }
  assert.ok(seams && kerbs && flush, `seams ${seams}, kerbs ${kerbs}, flush ${flush}: a case never came up`);
  assert.ok(SETBACK <= 0.2, "D75 allows 0.2 cell and no more");
});

test("every wall is a whole number of storeys, and what faces a road stays low", () => {
  for (const seed of [4711, 90210]) {
    const city = makeWorld({ seed }), { size } = city, tiles = Array.from(city.map.cells);
    const districts = { owner: Array.from(city.districtOwner), traits: city.districts.map((d) => d.trait) };
    const { instances } = blockMassing(tiles, size, seed, districts);
    const front = (b) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .some(([dx, dy]) => [1, 6].includes(tiles[(b.y + dy) * size + b.x + dx]));
    const heights = [];
    let tallest = 0;
    for (const b of instances.filter((i) => i.storeys && !i.sub)) {
      const over = b.h - b.storeys * storey;
      assert.ok(over >= parapet - 1e-9 && over <= parapet * 2 + 1e-9, `${b.h} is not ${b.storeys} storeys and a parapet`);
      tallest = Math.max(tallest, b.h);
      if (front(b)) heights.push(b.storeys);
    }
    heights.sort((a, b) => a - b);
    assert.ok(heights.at(-1) <= 5, `a street front of ${heights.at(-1)} storeys`);
    const middle = heights[heights.length >> 1];
    assert.ok(middle >= 3 && middle <= 4, `the middle street front has ${middle} storeys`);
    assert.ok(tallest >= 1.7, "no towers left behind the fronts — the skyline went flat");
    for (const s of instances.filter((i) => i.sub && i.storeys)) {
      assert.ok(!front(s), `a tower at ${s.x},${s.y} stands on the street front`);
    }
  }
});

test("a wall shows one row of windows per storey, whatever its height or width", () => {
  // Read from the mesh the GPU gets: each lit stretch of wall maps height to
  // rows of the sheet, and a row must be one storey high.
  const city = makeWorld(), { size } = city, tiles = Array.from(city.map.cells);
  const districts = { owner: Array.from(city.districtOwner), traits: city.districts.map((d) => d.trait) };
  let walls = 0;
  for (const mesh of buildBlocks(tiles, size, 4711, districts).children.filter((m) => m.userData.role === "mass")) {
    const { position, uv } = mesh.geometry.attributes;
    const pitches = new Set();
    for (let i = 0; i < position.count; i += 4) {
      const rows = (uv.getY(i + 3) - uv.getY(i)) * SHEET_SLOTS;
      if (rows < 1e-6) continue;                         // plinth, ledge, parapet, roof
      const high = position.getY(i + 3) - position.getY(i);
      assert.ok(Math.abs(high / rows - storey) < 1e-4, `a window row ${high / rows} high, a storey is ${storey}`);
      const wide = Math.hypot(position.getX(i + 1) - position.getX(i), position.getZ(i + 1) - position.getZ(i));
      const bays = (uv.getX(i + 1) - uv.getX(i)) * SHEET_SLOTS;
      assert.ok(Math.abs(bays - Math.round(bays)) < 1e-4, "a window is cut in half at a corner");
      pitches.add((wide / bays).toFixed(2));
      walls++;
    }
    assert.ok([...pitches].every((p) => p >= 0.09 && p <= 0.29), `bays of ${[...pitches]} cells`);
  }
  assert.ok(walls > 1000, `only ${walls} walls had windows`);
});

test("no wall is missing: every open side of a building is drawn to its roof", () => {
  // Hidden walls are left out of the mesh. A ray from outside must still hit
  // the building at every height it stands above its neighbour.
  const { tiles, size } = varietyMap(20);
  const { instances } = blockMassing(tiles, size, 4711);
  const masses = buildBlocks(tiles, size, 4711).children.filter((m) => m.userData.role === "mass");
  masses.forEach((m) => m.updateMatrixWorld(true));
  const ray = new THREE.Raycaster();
  const base = new Map(instances.filter((b) => !b.sub).map((b) => [`${b.x},${b.y}`, b]));
  let checked = 0;
  for (const b of base.values()) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const beside = base.get(`${b.x + dx},${b.y + dy}`)?.h ?? 0;
      for (let y = beside + 0.013; y < b.h; y += 0.05) {
        ray.set(new THREE.Vector3(b.x + 0.5 + dx * 0.55, y, b.y + 0.5 + dy * 0.55), new THREE.Vector3(-dx, 0, -dy));
        const hit = ray.intersectObjects(masses, false)[0];
        assert.ok(hit && hit.distance < 0.25, `a hole in the wall of ${b.x},${b.y} at ${y.toFixed(2)}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 500);
});

test("every building with a street front has one door on it, and a shut one", () => {
  const city = makeWorld(), { size } = city, tiles = Array.from(city.map.cells);
  const { regions, decor } = blockMassing(tiles, size, 4711);
  const doors = decor.filter((d) => d.kind === "door");
  const road = (x, y) => [1, 6].includes(tiles[y * size + x]);
  const fronts = regions.flatMap((r) => r.parcels)
    .filter((p) => p.cells.some(([x, y]) => road(x + 1, y) || road(x - 1, y) || road(x, y + 1) || road(x, y - 1)));
  assert.equal(doors.length, fronts.length);
  for (const d of doors) {
    assert.ok(road(d.x + d.dirX, d.y + d.dirZ), `the door at ${d.x},${d.y} opens on no street`);
    assert.ok(Math.abs(d.wall - (0.5 - SETBACK)) < 1e-9, "a door hangs in the air or in the wall");
  }
  // D75/Q71 and D59: a door nobody can use must not look like one you can.
  const leaf = parseInt(tokens.terrain.facade.doorLeaf.slice(1), 16);
  assert.ok(Math.max(leaf >> 16, (leaf >> 8) & 255, leaf & 255) < 40, "the shut door glows");
});

test("the template set varies: low-rise blocks exist, and so do towers", () => {
  const { tiles, size } = varietyMap();
  const { regions, instances } = blockMassing(tiles, size, 4711);
  const used = new Set(regions.map((r) => r.template));
  assert.ok(used.size >= 4,
    `only ${[...used]} in a city of ${regions.length} blocks — the variety IS the feature`);
  const baseHeights = (region) => region.cells.map(([x, y]) =>
    instances.find((i) => !i.sub && i.x === x && i.y === y).h);
  const lowRise = regions.filter((r) => r.cells.length >= 4)
    .some((r) => Math.max(...baseHeights(r)) <= 1.6);
  assert.ok(lowRise,
    "no large block reads low-rise — every city block is still a highriser, the exact complaint");
  assert.ok(instances.some((i) => i.h >= 1.7), "no towers left at all — the skyline went flat");
});

test("courtyard blocks are hollow", () => {
  const { tiles, size } = varietyMap();
  const { regions, instances } = blockMassing(tiles, size, 4711);
  const courtyards = regions.filter((r) => r.template === "courtyard");
  assert.ok(courtyards.length > 0,
    "no courtyard block generated on this seed — the template never fires (a feature can silently do nothing)");
  for (const r of courtyards) {
    const inSet = new Set(r.interior.map(([x, y]) => `${x},${y}`));
    const hs = { interior: [], perimeter: [] };
    for (const [x, y] of r.cells) {
      const inst = instances.find((i) => !i.sub && i.x === x && i.y === y);
      hs[inSet.has(`${x},${y}`) ? "interior" : "perimeter"].push(inst.h);
    }
    assert.ok(Math.max(...hs.interior) < Math.min(...hs.perimeter),
      "a courtyard's well must sit below every perimeter wall or it is not a courtyard");
  }
});

test("podium towers rise above their slab", () => {
  const { tiles, size } = varietyMap();
  const { regions, instances } = blockMassing(tiles, size, 4711);
  const podiums = regions.filter((r) => r.template === "podium");
  assert.ok(podiums.length > 0,
    "no podium block generated on this seed — the template never fires");
  for (const r of podiums) {
    const cellKeys = new Set(r.cells.map(([x, y]) => `${x},${y}`));
    const subs = instances.filter((i) => i.sub && cellKeys.has(`${i.x},${i.y}`));
    assert.ok(subs.length >= 1, "a podium with no tower is just a slab");
    const baseMax = Math.max(...instances
      .filter((i) => !i.sub && cellKeys.has(`${i.x},${i.y}`)).map((i) => i.h));
    for (const s of subs) {
      assert.ok(s.x1 - s.x0 < 0.7, "a podium tower must be slimmer than its slab");
      assert.ok((s.lift ?? 0) + s.h > baseMax, "a podium tower must rise above the slab");
    }
  }
});

test("large blocks carve into parcels with different characters", () => {
  // Measured on the real seed-4711 map: half the mass regions run 21–69
  // cells. One template painted across a region that size is a monolith —
  // the exact wall-of-windows playtest 4 reported. An 8x8 region stands in
  // for those here.
  const size = 12;
  const tiles = rectMap(size, [[2, 2, 8, 8]]);
  const { regions } = blockMassing(tiles, size, 4711);
  assert.equal(regions.length, 1);
  const region = regions[0];
  assert.ok(region.cells.length > PARCEL_MAX);
  assert.ok(region.parcels.length >= 4,
    `a 64-cell block became only ${region.parcels.length} parcels — still a monolith`);
  const templates = new Set(region.parcels.map((p) => p.template));
  assert.ok(templates.size >= 2,
    "every parcel of a large block drew the same template — the carve changed nothing visible");
  assert.equal(region.template, "mixed", "a carved block must not claim a single template");
  const covered = new Set(region.parcels.flatMap((p) => p.cells.map(([x, y]) => `${x},${y}`)));
  assert.equal(covered.size, region.cells.length,
    "parcels must partition the block — every cell in exactly one parcel");
});

test("buildBlocks draws every massing box, windows intact", () => {
  const { tiles, size } = varietyMap();
  const { instances } = blockMassing(tiles, size, 4711);
  const group = buildBlocks(tiles, size, 4711);
  const massMeshes = group.children.filter((c) => c.userData?.role === "mass");
  const drawn = massMeshes.reduce((a, c) => a + c.userData.boxes, 0);
  assert.equal(drawn, instances.length,
    "the meshes and the massing disagree about how many boxes the city has");
  for (const mesh of massMeshes) {
    assert.ok(mesh.material.emissiveMap, "the massing pass lost the lit-window sheet");
  }
});

// ── The rotated-view clamp margin (the 45-degree camera) ───────────────────
// The first cut clamped the whole rotated view rectangle inside the map,
// which near a corner pushed the camera 18 cells off the agent — the followed
// operative left the screen entirely. The margin's ONE promise: wherever the
// target is on the map, its rotated screen offset after clamping fits inside
// the view. That promise is checked directly, over every map position.
test("clampMargin keeps a clamped target on screen at every map position", () => {
  const halfX = 13, halfY = 8.125, pitch = 40 * (Math.PI / 180);
  const azimuth = Math.PI / 4;
  const halfYg = halfY / Math.sin(pitch);
  const margin = clampMargin(halfX, halfY, pitch, azimuth);
  const size = 64;
  for (let y = 0; y <= size; y += 2) {
    for (let x = 0; x <= size; x += 2) {
      const c = clampCamera({ x, y }, size, margin, margin);
      const dx = x - c.x, dz = y - c.y;
      const screenX = dx * Math.cos(azimuth) - dz * Math.sin(azimuth);
      const groundY = dx * Math.sin(azimuth) + dz * Math.cos(azimuth);
      assert.ok(Math.abs(screenX) <= halfX + 1e-9 && Math.abs(groundY) <= halfYg + 1e-9,
        `target at ${x},${y} leaves the screen after clamping — the corner-drop bug is back`);
    }
  }
  assert.ok(margin < halfX + halfYg,
    "the margin must be tighter than the full rotated footprint, or corners over-clamp again");
});

// ── District identity (playtest 5) ─────────────────────────────────────────

test("TRAIT_STYLES mirrors the engine's trait constants — a deliberate duplicate", async () => {
  const { TRAIT_STYLES } = await import("../client/js/terrain3d.js");
  const engine = await import("../engine/citygen.js");
  // The client cannot import the engine at runtime, so the mapping is a
  // duplicate by design — and this is the guard that keeps the two in step.
  assert.equal(TRAIT_STYLES.length, engine.TRAIT_COUNT);
  assert.equal(TRAIT_STYLES[engine.TRAIT_INDUSTRIAL], "industrial");
  assert.equal(TRAIT_STYLES[engine.TRAIT_RESIDENTIAL], "residential");
  assert.equal(TRAIT_STYLES[engine.TRAIT_COMMERCIAL], "commercial");
  assert.equal(TRAIT_STYLES[engine.TRAIT_GOVERNMENT], "government");
  assert.equal(TRAIT_STYLES[engine.TRAIT_RESEARCH], "research");
  assert.equal(TRAIT_STYLES[engine.TRAIT_PORT], "port");
  // And every style the mapping names has tokens to back it.
  for (const key of TRAIT_STYLES) {
    assert.ok(tokens.terrain.districtStyles[key], `no districtStyles tokens for "${key}"`);
  }
});

// A map split into two districts down the middle, with a street between the
// blocks so facades have something to address.
function districtMap(size = 24, traitA = 0, traitB = 2) {
  const { tiles } = { tiles: new Uint8Array(size * size) };
  const rects = [];
  for (let y = 2; y + 3 < size; y += 5) {
    for (let x = 2; x + 3 < size; x += 5) rects.push([x, y, 3, 3]);
  }
  for (const [x0, y0, w, h] of rects) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) tiles[y * size + x] = BLOCK_TILE;
  }
  for (let x = 0; x < size; x++) tiles[(0) * size + x] = 1;   // a street row
  const owner = new Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) owner[y * size + x] = x < size / 2 ? 0 : 1;
  }
  return { tiles, size, districts: { owner, traits: [traitA, traitB] } };
}

test("district styles bend the massing: industrial stays low, commercial keeps its towers", () => {
  setTerrainTokens(tokens.terrain);
  const { tiles, size, districts } = districtMap(24, 0, 2);   // industrial | commercial
  const { regions, instances } = blockMassing(tiles, size, 4711, districts);
  assert.deepEqual(a4(blockMassing(tiles, size, 4711, districts).instances),
    a4(instances), "district massing must be deterministic");
  const mean = (style) => {
    const hs = instances.filter((i) => !i.sub && !i.lift && i.style === style).map((i) => i.h);
    assert.ok(hs.length > 0, `no base instances styled ${style}`);
    return hs.reduce((a, b) => a + b, 0) / hs.length;
  };
  assert.ok(mean("industrial") < mean("commercial") * 0.8,
    "the industrial half is not visibly lower — its storey range never applied");
  assert.ok(regions.every((r) => r.style === "industrial" || r.style === "commercial"),
    "a region escaped both districts");
  function a4(list) { return list.map((i) => `${i.x},${i.y},${i.h.toFixed(4)}`); }
});

test("residential districts grow balconies, gardens and shopfronts; industrial does not", () => {
  setTerrainTokens(tokens.terrain);
  const { tiles, size, districts } = districtMap(24, 1, 0);   // residential | industrial
  // Give every block column a street to face, so balconies are possible.
  for (let y = 0; y < size; y += 5) for (let x = 0; x < size; x++) tiles[y * size + x] = 1;
  const { decor } = blockMassing(tiles, size, 4711, districts);
  const kinds = new Set(decor.map((d) => d.kind));
  assert.ok(kinds.has("balcony"), "no balconies in a residential district");
  assert.ok(kinds.has("garden"), "no rooftop gardens in a residential district");
  assert.ok(kinds.has("shopfront"), "no lit shopfronts in a residential district");
  const half = size / 2;
  for (const d of decor) {
    if (["balcony", "garden", "shopfront"].includes(d.kind)) {
      assert.ok(d.x < half, `${d.kind} at ${d.x},${d.y} grew on the industrial side`);
    }
    assert.ok(tiles[d.y * size + d.x] === BLOCK_TILE,
      `${d.kind} anchored off the building mass at ${d.x},${d.y}`);
  }
});

test("roof furniture exists and stays on the roofs it claims", () => {
  setTerrainTokens(tokens.terrain);
  const { tiles, size, districts } = districtMap(24, 2, 2);
  const { instances, decor } = blockMassing(tiles, size, 4711, districts);
  const baseAt = new Map(instances.filter((i) => !i.sub)
    .map((i) => [`${i.x},${i.y}`, i.h]));
  const masts = decor.filter((d) => d.kind === "mast");
  const tanks = decor.filter((d) => d.kind === "tank");
  assert.ok(masts.length + tanks.length > 0, "no roof furniture at all on a commercial map");
  for (const d of [...masts, ...tanks]) {
    assert.equal(d.top, baseAt.get(`${d.x},${d.y}`),
      `${d.kind} at ${d.x},${d.y} floats at ${d.top}, roof is ${baseAt.get(`${d.x},${d.y}`)}`);
  }
  // Setback tops sit ON their building, never inside it.
  for (const s of instances.filter((i) => i.lift)) {
    assert.equal(s.lift, baseAt.get(`${s.x},${s.y}`), "a setback is not seated on its own roof");
    assert.ok(s.x1 - s.x0 < 1, "a setback must be slimmer than its building");
  }
});

test("bigger factory windows: scale actually widens the lit panes", () => {
  const windows = tokens.terrain.windows;
  const one = buildWindowData(4711, windows, 1);
  const two = buildWindowData(4711, { ...windows, density: 0.3 }, 2);
  const maxRun = (data) => {
    let best = 0;
    for (let y = 0; y < WIN_TEX; y++) {
      let run = 0;
      for (let x = 0; x < WIN_TEX; x++) {
        const lit = data[(y * WIN_TEX + x) * 4 + 3] > 0;
        run = lit ? run + 1 : 0;
        best = Math.max(best, run);
      }
    }
    return best;
  };
  assert.ok(maxRun(one) <= SLOT_TEX / 2, "scale-1 panes should be half a bay wide");
  assert.ok(maxRun(two) >= SLOT_TEX * 0.75, "scale-2 panes never got wider — factory glazing silently did nothing");
});

test("buildBlocks with districts yields one window sheet per style present", () => {
  setTerrainTokens(tokens.terrain);
  const { tiles, size, districts } = districtMap(24, 0, 2);
  const group = buildBlocks(tiles, size, 4711, districts);
  const massMeshes = group.children.filter((c) => c.userData?.role === "mass");
  assert.equal(massMeshes.length, 2,
    "two districts with different traits must draw as two styled meshes");
});
