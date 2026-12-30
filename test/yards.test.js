// test/yards.test.js — what stands in yards (BD-3, Q195; specs/12, S15).
//
// It looks like cover, so it stands only where the engine gives cover, and it may not hide who walks there.

import { test } from "node:test";
import assert from "node:assert/strict";
import { T_YARD, coverTier } from "../engine/terrain.js";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, parkPlacements, looseIn } from "../client/js/terrain3d.js";
import { dressingPlan } from "../client/js/dressing.js";
import { OFF, HIGHEST, YARD_KINDS, YARD_SPANS } from "../client/js/yards.js";
import { azimuthFor } from "../client/js/scene.js";
import { FIGURE_HEIGHT } from "../client/js/asset_factory.js";
import { makeWorld } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look } = tokens;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, relief: terrain.relief, door: terrain.facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: terrain.facade.storey, paints: tokens.traffic.paints };
const tileAt = (tiles, size, x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]);
const CITIES = [4711, 1000, 90210].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) }, surface = createSurface(tiles, size, seed, districts);
  const plan = dressingPlan({ tiles, size, seed, districts, blocks: blockMassing(tiles, size, seed, districts), roads: roadFeatures(tiles, size, seed, terrain.road), groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, tiles, size, districts, plan, boxes: plan.yard.map((t) => { const [w, d, high] = YARD_SPANS[t.kind], across = Math.abs(Math.sin(t.turn)) > 0.5, [hx, hz] = across ? [d, w] : [w, d]; return { ...t, x0: t.x - hx, x1: t.x + hx, z0: t.z - hz, z1: t.z + hz, high }; }) };
});

test("yards are full, and nothing of it stands on any ground but a yard, where the engine gives strong cover", () => {
  assert.equal(coverTier(T_YARD), 2);
  const kinds = new Set();
  for (const { seed, tiles, size, boxes, districts } of CITIES) {
    const lawns = new Set(parkPlacements(tiles, size, seed, districts).map((p) => p.y * size + p.x)), yards = tiles.filter((t, i) => t === T_YARD && !lawns.has(i)).length;
    assert.ok(boxes.length >= yards * 2, `${boxes.length} groups in ${yards} yard cells of ${seed}`);
    for (const b of boxes) {
      kinds.add(b.kind);
      for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) { const cell = Math.floor(z + (z === b.z1 ? -1e-6 : 1e-6)) * size + Math.floor(x + (x === b.x1 ? -1e-6 : 1e-6)); assert.equal(tiles[cell], T_YARD, `a ${b.kind} off its yard`); assert.ok(!lawns.has(cell), "on a lawn"); }
    }
  }
  for (const kind of Object.values(YARD_KINDS).flat()) assert.ok(kinds.has(kind), `no ${kind} in three cities`);
});

test("it stands clear of the lines people walk along, outside the ring round a cell's middle, and off the crates", () => {
  assert.ok(OFF > 0.2);
  for (const { seed, tiles, size, boxes } of CITIES) {
    const crates = looseIn(tiles, size, seed, terrain.clutter.density, boxes);
    assert.ok(crates.length > 20, "no crate is left");
    for (const b of boxes) {
      for (let cy = Math.floor(b.z0 + 1e-6); cy <= Math.floor(b.z1 - 1e-6); cy++) for (let cx = Math.floor(b.x0 + 1e-6); cx <= Math.floor(b.x1 - 1e-6); cx++) {
        const mx = cx + 0.5, mz = cy + 0.5, ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => ![-1, 4, 10].includes(tileAt(tiles, size, cx + dx, cy + dy)));
        assert.ok(b.x1 <= mx - OFF + 1e-9 || b.x0 >= mx + OFF - 1e-9 || b.z1 <= mz - OFF + 1e-9 || b.z0 >= mz + OFF - 1e-9, `a ${b.kind} in the ring`);
        // From the middle to every side one can leave by.
        for (const [dx, dy] of ways) for (let far = 0; far <= 0.5; far += 0.05) { const px = mx + dx * far, pz = mz + dy * far, r = OFF - 0.001; assert.ok(px + (dy ? r : 0) <= b.x0 + 1e-6 || px - (dy ? r : 0) >= b.x1 - 1e-6 || pz + (dx ? r : 0) <= b.z0 + 1e-6 || pz - (dx ? r : 0) >= b.z1 - 1e-6, `a ${b.kind} on a line`); }
      }
      for (const c of crates) { const x = c.x + 0.5 + c.dx, z = c.y + 0.5 + c.dz; assert.ok(x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1, "a crate inside it"); }
    }
  }
});

// How much of a man at (x, z) a box hides: the camera looks down at 45 degrees along a diagonal, so what stands t cells before him hides him up to its height less t.
const hidden = (b, x, z, azimuth) => {
  const dx = Math.sin(azimuth), dz = Math.cos(azimuth), spans = [[x, dx, b.x0, b.x1], [z, dz, b.z0, b.z1]].map(([p, d, lo, hi]) => [(lo - p) / d, (hi - p) / d].sort((m, n) => m - n)), near = Math.max(spans[0][0], spans[1][0], 0), far = Math.min(spans[0][1], spans[1][1]);
  return near < far ? Math.max(0, Math.min(1, (b.high - near) / (FIGURE_HEIGHT * tokens.scale.figure))) : 0;
};
test("it hides nobody who walks there, from any side", () => {
  let looked = 0;
  for (const { tiles, size, boxes } of CITIES) for (const b of boxes) {
    assert.ok(b.high <= HIGHEST);
    for (let cy = Math.floor(b.z0) - 1; cy <= Math.floor(b.z1) + 1; cy++) for (let cx = Math.floor(b.x0) - 1; cx <= Math.floor(b.x1) + 1; cx++) {
      if (cx < 0 || cy < 0 || cx >= size || cy >= size || [4, 10].includes(tiles[cy * size + cx])) continue;
      for (let s = -0.5; s <= 0.5; s += 0.125) for (const [x, z] of [[cx + 0.5 + s, cy + 0.5], [cx + 0.5, cy + 0.5 + s]].filter(([px, pz]) => ![-1, 4, 10].includes(tileAt(tiles, size, cx + Math.sign(px - cx - 0.5), cy + Math.sign(pz - cy - 0.5))))) for (const quarter of [0, 1, 2, 3]) { looked++; assert.ok(hidden(b, x, z, azimuthFor(quarter)) <= 0.02, `a ${b.kind} hides ${(100 * hidden(b, x, z, azimuthFor(quarter))).toFixed(0)}% of a man at ${x},${z}`); }
    }
  }
  assert.ok(looked > 10000);
  // The measure itself: right before him, the same thing hides him.
  assert.ok([0, 1, 2, 3].some((quarter) => hidden({ x0: 0.55, x1: 0.8, z0: 0.55, z1: 0.8, high: HIGHEST }, 0.5, 0.5, azimuthFor(quarter)) > 0.5));
});

test("SCENE: it is part of what stands about, so it opens round the operative and costs no mesh", async () => {
  const { tiles, size, seed, districts, plan } = CITIES[2], stage = await openScene({ tiles, size, seed, districts }), meshes = [];
  stage.scene.traverse((o) => { if (o.isMesh && o.userData.dressing) meshes.push(o); });
  assert.ok(plan.yard.length > 50 && meshes.length <= Math.ceil(size / 24) ** 2);
  const shader = { vertexShader: "#include <common>\n#include <project_vertex>", fragmentShader: "#include <common>\n#include <clipping_planes_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>", uniforms: {} };
  meshes[0].material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /cutShare > cutGrain/);
});
