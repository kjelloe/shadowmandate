// test/landmarks.test.js — large things on roofs, lamps on walls, rails, and the rail over the avenue (BD-5; specs/12, S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt } from "../client/js/terrain3d.js";
import { dressingPlan, buildDressing } from "../client/js/dressing.js";
import { LARGE } from "../client/js/landmarks.js";
import { hungOn, FACES } from "../client/js/relief.js";
import { hidesStreet } from "../client/js/signage.js";
import { massIndex } from "../client/js/cutaway.js";
import { RAIL_HALF, POST_HALF } from "../client/js/trafficview.js";
import { TRAIN } from "../client/js/traffic.js";
import { makeWorld } from "./helpers.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look } = tokens, { facade } = terrain;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, relief: terrain.relief, door: facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: facade.storey, paints: tokens.traffic.paints };
const CITIES = [4711, 1000, 90210].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts);
  const make = (c) => dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road), groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, c), plan = make(cfg);
  return { seed, tiles, size, blocks, make, plan, base: plan.roofs.base, tile: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]) };
});
const large = (c) => c.plan.roof.filter((t) => LARGE[t.kind]);

test("a large thing stands alone on a flat cell, clear of the band, and hides no street", () => {
  const kinds = new Set();
  for (const city of CITIES) {
    const { plan, base, size, blocks, tile } = city, index = massIndex(blocks.instances, size);
    assert.ok(large(city).length >= 10, `${large(city).length} in ${city.seed}`);
    for (const t of large(city)) {
      const b = base.get(Math.floor(t.z) * size + Math.floor(t.x)), { inset } = plan.roofs.at(b), [hx, hz, high] = LARGE[t.kind];
      kinds.add(t.kind);
      assert.ok(plan.pads.has(b.y * size + b.x) && t.y === b.h, "it stands on ridges");
      assert.ok(t.x - hx >= b.x0 + inset[1] - 1e-9 && t.x + hx <= b.x1 - inset[0] + 1e-9 && t.z - hz >= b.z0 + inset[3] - 1e-9 && t.z + hz <= b.z1 - inset[2] + 1e-9, `${t.kind} in the band`);
      assert.ok(!hidesStreet(index, tile, { x: t.x, z: t.z, ax: Math.SQRT1_2, az: Math.SQRT1_2, half: hx, low: b.h, high: b.h + high }), `${t.kind} before a street`);
      assert.equal(plan.roof.filter((o) => o !== t && o.kind !== "rim" && Math.floor(o.x) === b.x && Math.floor(o.z) === b.y && o.kind !== "run").length, 0, `something beside a ${t.kind}`);
      assert.ok(!plan.signs.some((s) => s.pool && Math.floor(s.x) === b.x && Math.floor(s.z) === b.y));
    }
  }
  for (const kind of Object.keys(LARGE)) assert.ok(kinds.has(kind), `no ${kind} in three cities`);
});

test("one large dish or dome to a block of research, and none anywhere else", () => {
  let blocks = 0;
  for (const { plan, base, size } of CITIES) {
    const seen = new Set(), dishes = plan.roof.filter((t) => ["bigdish", "bigdome"].includes(t.kind)).map((t) => base.get(Math.floor(t.z) * size + Math.floor(t.x)));
    assert.ok(dishes.every((b) => b.style === "research"));
    for (const b of base.values()) {
      if (seen.has(b)) continue;
      const block = [b]; seen.add(b);
      for (let i = 0; i < block.length; i++) for (const [dx, dy] of FACES) { const n = base.get((block[i].y + dy) * size + block[i].x + dx); if (n && !seen.has(n)) { seen.add(n); block.push(n); } }
      const n = dishes.filter((d) => block.includes(d)).length;
      assert.ok(n <= 1, `${n} on one block`); blocks += n;
    }
  }
  assert.ok(blocks >= 8, `${blocks} in three cities`);
});

test("lamps and shop windows hang where nothing else hangs, on street walls, over nobody's pavement", () => {
  for (const { plan, blocks, base, size, tile } of CITIES) {
    assert.ok(plan.hoods.length > 100 && plan.displays.length > (plan.signs.some((s) => s.style === "commercial") ? 20 : 0), `${plan.hoods.length} lamps, ${plan.displays.length} windows`);
    const others = hungOn({ ...plan, hoods: [], displays: [] }, blocks.decor, facade, facade.storey);
    const roomOf = (t, half, low, high) => { const x = Math.floor(t.x - t.nx * 0.1), y = Math.floor(t.z - t.nz * 0.1), side = FACES.findIndex(([a, b]) => a === t.nx && b === t.nz), l = t.nx ? t.z : t.x; return (others.get(`${side},${x},${y}`) ?? []).filter((o) => o.from < l + half && o.to > l - half && o.low < high && o.high > low); };
    for (const t of plan.hoods) { assert.deepEqual(roomOf(t, 0.03, t.y - 0.02, t.y + 0.02), [], "a lamp over something"); assert.ok(t.y + 0.028 < facade.storey - terrain.relief.ledge.high + 1e-9, "a lamp in the ledge"); }
    for (const t of plan.displays) assert.deepEqual(roomOf(t, cfg.displays.wide / 2, cfg.displays.low, cfg.displays.high + 0.02), [], "a shop window over something");
    for (const t of [...plan.hoods, ...plan.displays]) {
      const b = base.get(Math.floor(t.z - t.nz * 0.1) * size + Math.floor(t.x - t.nx * 0.1));
      assert.ok(b && [1, 6].includes(tile(b.x + t.nx, b.y + t.nz)));
    }
    for (const t of plan.hoods) for (const o of plan.displays) if (o.nx === t.nx && o.nz === t.nz && Math.hypot(o.x - t.x, o.z - t.z) < 0.6) assert.ok(Math.abs(t.nx ? o.z - t.z : o.x - t.x) >= cfg.displays.wide / 2 + 0.02, "a lamp before a shop window");
  }
});

test("neither changes a sign: what loudness.js weighed is what hangs", () => {
  for (const { make, plan } of CITIES.slice(0, 2)) assert.deepEqual(make({ ...cfg, displays: null, hoods: null, rails: null }).signs, plan.signs);
});

test("rails only where nobody walks: on roofs, no higher than they are in from the edge, and in the water", () => {
  let quays = 0;
  for (const { plan, base, size, tile } of CITIES) {
    for (const t of plan.rails) {
      const cell = tile(Math.floor(t.x), Math.floor(t.z));
      if (t.kind === "quay") { quays++; assert.equal(cell, 10, "a rail on ground people walk on"); assert.ok(t.high <= 0.1); continue; }
      const { b } = t, off = Math.min(...[b.x1 - t.x, t.x - b.x0, b.z1 - t.z, t.z - b.z0].filter((v) => v > 0));
      assert.ok(base.get(b.y * size + b.x) === b && t.y + t.high - b.h <= off + 1e-9, `${(t.y + t.high - b.h).toFixed(3)} up at ${off.toFixed(3)} from the edge`);
      assert.ok(t.long > 0.1 && t.high > 0.02);
    }
    assert.ok(plan.rails.some((t) => t.kind === "roof"));
  }
  assert.ok(quays > 20);
});

test("the light of a lamp and of a small glass roof is weak, and the first to go on a slow machine", () => {
  // Pale: orange squares on roofs and walls would pass for NOTICED.
  const { plan } = CITIES[1], empty = { ...plan, front: [], kerb: [], wall: [], road: [], parked: [], over: [], signs: [], vents: [], lamps: [], studs: [], air: [], rails: [], roof: plan.roof.filter((t) => t.kind === "lantern") };
  const { emitters } = buildDressing(empty, cfg, { storey: facade.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 }, glowPixel: { value: 0 } }, look });
  assert.ok(emitters.length >= plan.hoods.length + plan.displays.length);
  for (const e of emitters) { assert.ok(e.far, "it stays when the machine is slow"); assert.ok(e.strength <= 0.5); if (e.pool) assert.ok(Math.max(...e.pool) <= 0.25, "a wide lit roof reads as a square"); }
  for (const hex of new Set(emitters.map((e) => e.color))) assert.ok([cfg.lampWarm, cfg.lampCool, cfg.stallLight].includes(hex));
});

test("the rail over the avenue is no wider than its train, and its posts stand outside the ring round a cell's middle", () => {
  assert.ok(2 * RAIL_HALF + 0.016 <= 0.15 && TRAIN.high - 0.043 >= 0.55);
  assert.ok(0.36 - POST_HALF - 0.01 > 0.3 && 0.36 + POST_HALF + 0.01 < 0.5, "a post in the lane or in a wall");
});
