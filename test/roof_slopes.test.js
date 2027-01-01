// test/roof_slopes.test.js — what stands and lies on the shaped roofs of works, port and research (CV-3b; S15).
//
// It lies on the slope or stands on a plinth that reaches it, hides no street, touches nothing, and other districts have none of it.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt } from "../client/js/terrain3d.js";
import { cityOf, cityTokens } from "../client/js/citylook.js";
import { highAt } from "../client/js/houses.js";
import { patchShape } from "../client/js/housetops.js";
import { dressingPlan, buildDressing, SPANS } from "../client/js/dressing.js";
import { ON_SLOPE } from "../client/js/landmarks.js";
import { boxOfThing } from "../client/js/roofroom.js";
import { hidesStreet } from "../client/js/signage.js";
import { massIndex } from "../client/js/cutaway.js";
import { makeWorld } from "./helpers.js";
import { json, openScene, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), KINDS = Object.keys(tokens.terrain.districtStyles), OURS = ["industrial", "port", "research"], LYING = ["panes", "bend", "trunk"];

// A real city with every district of one kind on habit `n`.
function city(seed, n, slopes = tokens.dressing.slopes, only = null) {
  const w = makeWorld({ seed }), own = cityOf(seed, tokens), t = cityTokens(tokens, { ...own, houses: Object.fromEntries(KINDS.map((k) => [k, n])) }), { terrain, look, dressing } = t, size = w.size, tiles = Array.from(w.map.cells);
  setTerrainTokens(terrain);
  const districts = { owner: Array.from(w.districtOwner), traits: w.districts.map((d, i) => (only ? KINDS.indexOf(only[i % only.length]) : d.trait)) }, blocks = blockMassing(tiles, size, seed, districts), surface = createSurface(tiles, size, seed, districts);
  const cfg = { ...dressing, slopes, relief: terrain.relief, door: terrain.facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon, lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: terrain.facade.storey, paints: t.traffic.paints };
  const plan = dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road), sites: w.sites, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, n, size, tiles, plan, cfg, look, blocks, on: plan.roof.filter((r) => r.cap), base: blocks.instances.filter((b) => !b.sub), at: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]) };
}
const CITIES = [0, 1, 2, 3].flatMap((n) => [4711, 1000].map((seed) => city(seed, n, undefined, OURS)));
const roofAt = (cap, x, z) => { const s = cap.axis === "x" ? (z - cap.z0) / (cap.z1 - cap.z0) : (x - cap.x0) / (cap.x1 - cap.x0); return cap.y + cap.rise * highAt(cap, s); };
const EMPTY = { roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], studs: [], air: [], vents: [], lamps: [], signs: [], rails: [], yard: [], hoods: [], displays: [] };
function corners(c, t) {
  const { group } = buildDressing({ ...EMPTY, roof: [t] }, c.cfg, { storey: c.cfg.storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 }, glowPixel: { value: 0 } }, look: c.look }), out = [], v = new THREE.Vector3();
  group.updateMatrixWorld(true);
  group.traverse((o) => { if (o.isMesh && !o.userData.role?.startsWith("glow")) for (let i = 0; i < o.geometry.attributes.position.count; i++) out.push(v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld).toArray()); });
  return out;
}

test("every kind of shaped roof is dressed, with every thing, and only those of works, port and research are", () => {
  const kinds = new Set(CITIES.flatMap((c) => c.on.map((t) => t.kind))), shapes = new Set(CITIES.flatMap((c) => c.on.map((t) => `${t.style} ${t.cap.shape}`)));
  for (const kind of Object.keys(ON_SLOPE)) assert.ok(kinds.has(kind), kind);
  for (const s of ["industrial saw", "industrial gable", "port gable", "port vault", "port monitor", "research vault", "research saw"]) assert.ok(shapes.has(s), `${s} in ${[...shapes]}`);
  for (const c of CITIES) {
    const cells = c.base.filter((b) => b.cap && ["saw", "gable", "vault", "monitor"].includes(b.cap.shape)).length;
    if (cells > 60) assert.ok(c.on.length > cells * 0.25, `${c.on.length} things on ${cells} cells, habit ${c.n} of ${c.seed}`);
  }
  for (let n = 0; n < 4; n++) {
    const c = city(1000, n, undefined, ["commercial", "government", "residential"]), before = city(1000, n, null, ["commercial", "government", "residential"]);
    assert.equal(c.on.length + c.plan.glazing.length + c.plan.patches.length, 0);
    assert.deepEqual(c.plan.roof.map((t) => [t.kind, t.x, t.z]), before.plan.roof.map((t) => [t.kind, t.x, t.z]));
  }
});

test("what was on the flat roofs is still there, and few of them are bare", () => {
  for (const c of CITIES) {
    const before = city(c.seed, c.n, null, OURS), key = (t) => `${t.kind} ${t.x.toFixed(3)} ${t.z.toFixed(3)}`, now = new Set(c.plan.roof.map((t) => (t.kind === "rim" ? "" : key(t)))), was = before.plan.roof.filter((t) => t.kind !== "rim");
    const kept = was.filter((t) => now.has(key(t))).length;
    assert.ok(kept >= was.length * 0.97, `${kept} of ${was.length}`);
    for (const list of ["signs", "front", "fronts", "displays", "lamps", "hoods", "rails", "wall"]) assert.equal(c.plan[list].length, before.plan[list].length, list);
  }
});

test("what lies on a slope lies on it, and what stands there stands on a plinth that reaches it everywhere", () => {
  const seen = {};
  for (const c of CITIES) for (const t of c.on) {
    const box = boxOfThing(t, SPANS[t.kind]);
    assert.ok(box.x0 >= t.cap.x0 && box.x1 <= t.cap.x1 && box.z0 >= t.cap.z0 && box.z1 <= t.cap.z1, `a ${t.kind} over the edge`);
    if (LYING.includes(t.kind)) {
      if ((seen[t.kind] = (seen[t.kind] ?? 0) + 1) > 60) continue;
      const over = corners(c, t).map(([x, y, z]) => y - roofAt(t.cap, x, z));
      assert.ok(Math.min(...over) <= 0.003, `a ${t.kind} floats by ${Math.min(...over)}`);
      assert.ok(Math.max(...over) > 0.008 && Math.max(...corners(c, t).map(([, y]) => y - t.y)) <= ON_SLOPE[t.kind] + SPANS[t.kind][1] * Math.tan(t.lean) + 0.003, `a ${t.kind} is ${Math.max(...over)} over a ${t.cap.shape}`);
      if (t.kind === "panes") assert.ok(over.every((v) => v > -0.022 && v < 0.034), `panes ${Math.min(...over)}..${Math.max(...over)} on a ${t.cap.shape}`);
    } else {
      const [w, h, d] = t.plinth, across = Math.abs(Math.sin(t.turn)) > 0.5, [hx, hz] = across ? [d / 2, w / 2] : [w / 2, d / 2];
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const y = roofAt(t.cap, t.x - hx + (i / 4) * hx, t.z - hz + (j / 4) * hz); assert.ok(t.y - h <= y + 0.012 && t.y >= y - 0.012, `a ${t.kind} on a ${t.cap.shape}: ${t.y - h}..${t.y}, the roof ${y}`); }
    }
  }
  for (const kind of LYING) assert.ok(seen[kind] > 20, `${seen[kind]} ${kind}`);
});

test("the table of heights says no less than is drawn", () => {
  for (const kind of Object.keys(ON_SLOPE)) { const top = Math.max(...[0, 0.3, 0.6, 0.99].flatMap((v) => corners(CITIES[0], { kind, style: "port", x: 0, y: 0, z: 0, turn: 0, v, lean: 0 }).map(([, y]) => y))); assert.ok(top <= ON_SLOPE[kind] && top > ON_SLOPE[kind] - 0.02, `${kind} ${top}`); }
});

test("it stands clear of chimneys and hides no street in any view", () => {
  let near = 0;
  for (const c of CITIES) {
    const index = massIndex(c.blocks.instances, c.size);
    for (const t of c.on) {
      const { cap } = t, X = cap.axis === "x", box = boxOfThing(t, SPANS[t.kind]);
      for (const { along, s, wide = 0.07 } of cap.chimneys ?? []) {
        const x = X ? cap.x0 + along * (cap.x1 - cap.x0) : cap.x0 + s * (cap.x1 - cap.x0), z = X ? cap.z0 + s * (cap.z1 - cap.z0) : cap.z0 + along * (cap.z1 - cap.z0); near++;
        assert.ok(box.x0 >= x + wide / 2 || box.x1 <= x - wide / 2 || box.z0 >= z + wide / 2 || box.z1 <= z - wide / 2, `a ${t.kind} in a chimney`);
      }
      const top = Math.max(...corners(c, t).map(([, y]) => y));
      assert.ok(!hidesStreet(index, c.at, { x: t.x, z: t.z, ax: X ? 1 : 0, az: X ? 0 : 1, half: SPANS[t.kind][0], low: t.y, high: top }), `a ${t.kind} before a street`);
    }
  }
  assert.ok(near > 50, `${near}`);
});

test("mended places lie flat on their roof, inside it; lit glass is on the steep side and stands out by a hair", () => {
  let patches = 0, panes = 0;
  for (const c of CITIES) {
    for (const p of c.plan.patches) patchShape(p, (quad, n) => {
      patches++; assert.ok(n[1] > 0.3, "a patch looks up");
      for (const [x, y, z] of quad) { assert.ok(x >= p.cap.x0 && x <= p.cap.x1 && z >= p.cap.z0 && z <= p.cap.z1); assert.ok(Math.abs(y - roofAt(p.cap, x, z) - 0.004) < 1e-6); }
    });
    for (const g of c.plan.glazing) { panes++; assert.ok(g.lean > 0.7, `${g.lean} ${g.b.cap.shape} ${g.b.cap.rise}`); assert.ok(["saw", "monitor"].includes(g.b.cap.shape), g.b.cap.shape); const [ox, oz] = [Math.sin(g.turn) * 1e-3, Math.cos(g.turn) * 1e-3], below = roofAt(g.b.cap, g.x + ox, g.z + oz), above = roofAt(g.b.cap, g.x - ox, g.z - oz); assert.ok(g.y - (g.deep / 2) * Math.sin(g.lean) > below - 0.1 * (g.lean < 1.5) - 0.01 && g.y < above + 0.02 && g.y > below - 0.02, `${below} ${g.y} ${above}`); }
  }
  assert.ok(patches > 100 && panes > 40, `${patches} patches, ${panes} lit`);
});

test("only the seed decides: the same city twice is the same, and no two are", () => {
  const same = (c) => JSON.stringify(c.on.map((t) => [t.kind, t.x, t.z, t.v]));
  assert.equal(same(city(4711, 0, undefined, OURS)), same(CITIES[0]));
  assert.notEqual(same(CITIES[0]), same(CITIES[1]));
});

test("nobody pays for the foot of a pipe that stands: only one that lies has both its ends", () => {
  const down = (kind) => { let n = 0; const { group } = buildDressing({ ...EMPTY, roof: [{ kind, style: "port", x: 0, y: 0, z: 0, turn: 0, v: 0.2, lean: 0 }] }, CITIES[0].cfg, { storey: 0.25, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 }, glowPixel: { value: 0 } }, look: CITIES[0].look }); group.traverse((o) => { if (o.isMesh) for (let i = 0; i < o.geometry.index.count; i += 3) if ([0, 1, 2].every((k) => o.geometry.attributes.normal.getY(o.geometry.index.getX(i + k)) < -0.99)) n++; }); return n; };
  assert.equal(down("flue"), 0); assert.equal(down("bigvent"), 0);
});

test("SCENE: a flue lets out steam in the one draw call of the smoke, which catches the light below it by night; the lowest level has none", async () => {
  const w = makeWorld({ seed: 8085 }), stage = await openScene({ tiles: Array.from(w.map.cells), size: w.size, seed: 8085, districts: { owner: Array.from(w.districtOwner), traits: w.districts.map(() => KINDS.indexOf("industrial")) }, sites: w.sites });
  stage.draw(streetView(w.size));
  const { city: own } = stage.client.inspect(), flues = own.plan.roof.filter((t) => t.kind === "flue"), all = []; stage.scene.traverse((o) => { if (o.userData.plumes) all.push(o); });
  assert.equal(all.length, 1); assert.ok(flues.length > 10, `${flues.length}`);
  const { plumeAt: at, plumeKind: kind } = all[0].geometry.attributes, mine = [];
  for (let i = 0; i < at.count; i++) if (Math.abs(kind.getY(i) - 0.4) < 1e-6) mine.push(i);
  assert.equal(mine.length, flues.length * 6);
  assert.ok(mine.every((i) => kind.getZ(i) > 0.1 && flues.some((t) => Math.abs(t.x - at.getX(i)) < 1e-4 && Math.abs(t.z - at.getZ(i)) < 1e-4 && at.getY(i) > t.y + 0.15)));
  for (let i = 0; i < at.count; i++) if (kind.getY(i) === 0 || kind.getY(i) === 1) assert.equal(kind.getZ(i), 0, "the vents of the street and the stacks are as they were");
  assert.match(all[0].material.vertexShader, /airNight/);
  own.setLevel(0); assert.equal(all[0].visible, false); own.setLevel(2); assert.equal(all[0].visible, true);
});
