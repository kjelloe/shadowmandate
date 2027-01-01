// test/roofs_apart.test.js — no two things on a roof touch, and what stands there stands on it (page audit 2, S15).
//
// The ground a thing takes is measured from what is drawn, not from the tables the plan is made with.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, buildBlocks, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt } from "../client/js/terrain3d.js";
import { dressingPlan, buildDressing, SPANS } from "../client/js/dressing.js";
import { boxOfSign } from "../client/js/roofroom.js";
import { makeWorld } from "./helpers.js";
import { json } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look } = tokens, { facade } = terrain;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, relief: terrain.relief, door: facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: facade.storey, paints: tokens.traffic.paints };
const EMPTY = { roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], studs: [], air: [], vents: [], lamps: [], signs: [], rails: [], yard: [], hoods: [], displays: [] };
const drawn = (part) => {
  const { group } = buildDressing({ ...EMPTY, ...part }, cfg, { storey: facade.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 }, glowPixel: { value: 0 } }, look });
  group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(group, true);
};
const flat = (kind, b, owner) => ({ kind, x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, low: b.min.y, high: b.max.y, owner });
const ROOF_SIGNS = ["pylon", "crown", "billboard", "mark"];

const CITIES = [[4711, 64], [1000, 64], [90210, 64], [2025, 64], [77, 64]].map(([seed, size]) => {
  const world = makeWorld({ seed, size }), tiles = Array.from(world.map.cells), districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts), houses = buildBlocks(tiles, size, seed, districts);
  const plan = dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road), groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, size, blocks, houses, plan, base: plan.roofs.base };
});

// Everything on the roofs of a city, each with the ground it is drawn on.
function onRoofs({ blocks, houses, plan }) {
  const out = [], m = new THREE.Matrix4();
  houses.updateMatrixWorld(true);
  houses.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const { parameters: p, type } = o.geometry, kind = type === "CylinderGeometry" && p.radiusTop === 0.09 ? "tank" : type === "BoxGeometry" && p.width === 0.03 ? "mast" : type === "BoxGeometry" && p.height === 0.05 && p.width > 0.5 ? "garden" : null;
    if (!kind) return;
    o.geometry.computeBoundingBox();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); out.push(flat(kind, o.geometry.boundingBox.clone().applyMatrix4(m))); }
  });
  for (const b of blocks.instances) if (b.sub) out.push({ kind: "tower", x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, low: b.lift ?? 0, high: (b.lift ?? 0) + b.h });
  for (const s of plan.signs) if (ROOF_SIGNS.includes(s.kind) || (s.kind === "tube" && s.roof)) out.push(flat(s.kind, drawn({ signs: [s] }), s.piece));
  for (const t of plan.rails) if (t.kind === "roof") out.push(flat("rail", drawn({ rails: [t] })));
  for (const t of plan.roof) {
    if (t.kind === "rim") continue;
    const box = flat(t.kind, drawn({ roof: [t] }), t.kind === "run" ? `run ${t.b.lot}` : null);
    // And the block it stands on.
    if (t.plinth) { const across = Math.abs(Math.sin(t.turn)) > 0.5, [w, d] = across ? [t.plinth[2], t.plinth[0]] : [t.plinth[0], t.plinth[2]]; box.x0 = Math.min(box.x0, t.x - w / 2); box.x1 = Math.max(box.x1, t.x + w / 2); box.z0 = Math.min(box.z0, t.z - d / 2); box.z1 = Math.max(box.z1, t.z + d / 2); }
    out.push({ ...box, thing: t });
  }
  return out;
}
// Lengths of one line meet: of one run of pipes, of tubes and rails round roofs, at their corners too. A mast may stand on a tower, and a slim tower
// inside a wide one is one tower.
const oneLine = (a, b) => (a.kind === b.kind && (["rail", "tower", "tube"].includes(a.kind) || (a.owner && a.owner === b.owner))) || [a, b].some((p) => p.kind === "mast" && [a, b].some((q) => q.kind === "tower" && p.low >= q.high - 1e-6));
const inGarden = (t, g) => g.kind === "garden" && t.x0 >= g.x0 && t.x1 <= g.x1 && t.z0 >= g.z0 && t.z1 <= g.z1 && t.low >= g.high - 0.004;

test("no two things on a roof touch: tanks, masts, gardens, towers, signs, landmarks, rails, pipes and small things", () => {
  const seen = new Set();
  for (const city of CITIES) {
    const all = onRoofs(city), at = new Map(), pairs = new Map(), kinds = new Set(all.map((b) => b.kind));
    all.forEach((b, i) => { for (let y = Math.floor(b.z0); y <= Math.floor(b.z1); y++) for (let x = Math.floor(b.x0); x <= Math.floor(b.x1); x++) { const key = y * city.size + x; if (!at.has(key)) at.set(key, new Set()); at.get(key).add(i); } });
    for (const cell of at.values()) for (const i of cell) for (const j of cell) {
      const [a, b] = [all[i], all[j]];
      if (i >= j || a.x0 >= b.x1 || a.x1 <= b.x0 || a.z0 >= b.z1 || a.z1 <= b.z0 || oneLine(a, b) || inGarden(a, b) || inGarden(b, a)) continue;
      pairs.set(`${i},${j}`, `${[a.kind, b.kind].sort().join(" in ")} at ${a.x0.toFixed(1)},${a.z0.toFixed(1)}`);
    }
    assert.deepEqual([...pairs.values()], [], `${pairs.size} pairs in ${city.seed}`);
    for (const kind of kinds) seen.add(kind);
  }
  for (const kind of ["tank", "mast", "garden", "tower", "rail", ...ROOF_SIGNS, "tube", ...Object.keys(SPANS)]) assert.ok(seen.has(kind), `no ${kind} in five cities`);
});

test("nothing on a roof stands in the wall of a higher house, or over the edge", () => {
  for (const city of CITIES) for (const t of onRoofs(city)) {
    if (!t.thing) continue;
    const own = city.base.get(Math.floor(t.thing.z) * city.size + Math.floor(t.thing.x)) ?? t.thing.b;
    for (const x of [t.x0, t.x1]) for (const z of [t.z0, t.z1]) { const n = city.base.get(Math.floor(z) * city.size + Math.floor(x)); assert.ok(n && Math.abs(n.h - own.h) < 0.031, `${t.kind} at ${t.x0.toFixed(1)},${t.z0.toFixed(1)} of ${city.seed} in or over its neighbour`); }
  }
});

test("roofs are as full as they were: what had no room has moved", () => {
  // Counted before anything moved: 2753, 2712, 2682 and 2593 with the tanks and masts.
  const least = { 4711: 2200, 1000: 2200, 90210: 2200, 2025: 2050 };
  for (const { seed, plan } of CITIES) if (least[seed]) { const n = plan.roof.filter((t) => SPANS[t.kind]).length; assert.ok(n >= least[seed], `${n} things in ${seed}`); }
});

test("the table says no less than is drawn", () => {
  const { plan } = CITIES[0];
  for (const kind of Object.keys(SPANS)) for (const v of [0.1, 0.3, 0.45, 0.6, 0.95]) for (const lean of [0, 0.3]) {
    const box = drawn({ roof: [{ kind, style: "industrial", x: 0, y: 0, z: 0, turn: 0, v, lean }] }), [w, d] = SPANS[kind];
    assert.ok(Math.max(box.max.x, -box.min.x) <= w + 0.001 && Math.max(box.max.z, -box.min.z) <= d + 0.001, `${kind} takes ${Math.max(box.max.x, -box.min.x).toFixed(3)} x ${Math.max(box.max.z, -box.min.z).toFixed(3)}, the table says ${w} x ${d}`);
  }
  const turns = new Set();
  for (const city of CITIES) for (const s of city.plan.signs.filter((o) => ROOF_SIGNS.includes(o.kind) || (o.kind === "tube" && o.roof))) {
    const box = drawn({ signs: [s] }), said = boxOfSign(s);
    if (s.kind === "mark") turns.add(s.turn % 2);
    assert.ok(box.min.x >= said.x0 - 0.002 && box.max.x <= said.x1 + 0.002 && box.min.z >= said.z0 - 0.002 && box.max.z <= said.z1 + 0.002, `a ${s.kind} is drawn wider than its ground`);
  }
  assert.equal(turns.size, 2);
  assert.ok(plan.roof.every((t) => t.kind === "rim" || SPANS[t.kind]));
});

test("a rail stands on its roof, with and without the relief under it, and is no higher than it was", () => {
  for (const { plan } of CITIES) for (const t of plan.rails.filter((r) => r.kind === "roof")) {
    const box = drawn({ rails: [t] });
    assert.ok(Math.abs(box.min.y - t.b.h) < 1e-4, `a post ends ${(box.min.y - t.b.h).toFixed(3)} over the roof`);
    assert.ok(box.max.y <= t.y + t.high + 1e-6);
  }
});
