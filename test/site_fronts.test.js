// test/site_fronts.test.js — the house beside a site shows which place the site is (IN-4; S15, D59, D97): a sign and a shut door, one front for each
// of the seventeen places, on a free wall. It looks like no way in, no cover and no watcher, and costs no draw call.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLACES, kitsOf } from "../client/js/interior.js";
import { dressingPlan, FRONT_OF } from "../client/js/dressing.js";
import { PLACE_SIGNS, placeTile, pictureTile, PICTURES, buildSignData } from "../client/js/signs.js";
import { hungOn } from "../client/js/relief.js";
import { createSurface, surfaceHeightAt, roadFeatures, blockMassing, setTerrainTokens } from "../client/js/terrain3d.js";
import { makeWorld } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";
import { colourApart, shownPaint } from "../debugging/feel_lib.mjs";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look } = tokens, { fronts } = tokens.dressing;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, relief: terrain.relief, door: terrain.facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
  lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey: terrain.facade.storey, paints: tokens.traffic.paints };
const ALL = [...new Set(PLACES.flatMap((row) => Object.values(row).flat()))].sort();
const CITIES = [4711, 1000, 90210, 7].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world, districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts), roads = roadFeatures(tiles, size, seed, terrain.road);
  const make = (sites) => dressingPlan({ tiles, size, seed, districts, blocks, roads, sites, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg);
  return { seed, size, tiles, blocks, districts, sites: world.sites, make, plan: make(world.sites), bare: make(null), tile: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]) };
});

// Everything a front is made of, as boxes from the wall: x along it, z out of it.
function partsOf(kind) {
  const parts = [], lit = [], signs = [], add = (x, y, z, w, h, d, hex, { rx = 0, rz = 0 } = {}) => {
    assert.match(hex ?? "", /^#[0-9A-F]{6}$/i, `${kind}: a part without a paint`);
    const [c, s] = [Math.abs(Math.cos(rx)), Math.abs(Math.sin(rx))], [cz, sz] = [Math.abs(Math.cos(rz)), Math.abs(Math.sin(rz))], tall = h * c + d * s, deep = h * s + d * c;
    parts.push({ x, y, z, w: w * cz + tall * sz, h: w * sz + tall * cz, d: deep, hex });
  };
  const kit = { box: add, cyl: (x, y, z, r, h, hex, o) => add(x, y, z, 2 * r, h, 2 * r, hex, o) };
  FRONT_OF[kind]({ kit, w: fronts.wide, C: { ...tokens.dressing.colors, ...fronts.common, ...fronts.kinds[kind] }, lit: (x, y, z, w, h, hex) => { assert.match(hex, /^#/); lit.push({ x, y, z, w, h }); }, sign: (x, y, z, size) => signs.push({ x, y, z, size }) });
  return { parts, lit, signs };
}

test("each of the seventeen places has a front, a paint and a picture of its own", () => {
  assert.equal(ALL.length, 17);
  for (const list of [Object.keys(FRONT_OF), Object.keys(fronts.kinds), PLACE_SIGNS]) assert.deepEqual([...list].sort(), ALL);
  const data = buildSignData(), wide = 512, tile = 64, draw = (n) => {
    let out = "";
    for (let y = 0; y < tile; y += 2) for (let x = 0; x < tile; x += 2) out += data[(((n >> 3) * tile + y) * wide + (n & 7) * tile + x) * 4] > 127 ? "#" : ".";
    return out;
  };
  const drawn = [...ALL.map(placeTile), ...PICTURES.map(pictureTile)].map(draw);
  for (const [i, a] of drawn.entries()) {
    const full = [...a].filter((c) => c === "#").length / a.length;
    assert.ok(full > 0.08 && full < 0.75, `${ALL[i]}: ${full.toFixed(2)} of its tile is lit`);
    for (const [k, b] of drawn.entries()) if (k < i && i < 17) assert.ok([...a].filter((c, n) => c !== b[n]).length > 90, `${ALL[i]} and ${ALL[k]} look alike`);
  }
  const shapes = ALL.map((kind) => JSON.stringify(partsOf(kind).parts.map(({ hex, ...at }) => at)));
  assert.equal(new Set(shapes).size, 17, "two places have the same house");
});

// What nobody else has, and how much of the house it takes; and how much of the house stands out from its own wall.
test("club, archive, studio and server hall have a thing of their own, large enough to be known by, and none is one dark patch", () => {
  const full = fronts.wide * fronts.top;
  for (const [kind, thing] of Object.entries({ club: "rib", archive: "drawer", studio: "reel", serverhall: "fan" })) {
    const { parts } = partsOf(kind), hex = fronts.kinds[kind][thing], face = shownPaint(fronts.kinds[kind].face), share = (is) => parts.filter(is).reduce((sum, p) => sum + p.w * p.h, 0) / full;
    assert.ok(hex && Object.entries(fronts.kinds).every(([other, paint]) => other === kind || !(thing in paint)), `${kind}: ${thing}`);
    assert.ok(share((p) => p.hex === hex) >= 0.05 && colourApart(shownPaint(hex), face) >= 0.08, `${kind}: its ${thing}, ${share((p) => p.hex === hex).toFixed(3)} of it, ${colourApart(shownPaint(hex), face).toFixed(3)} from its wall`);
    assert.ok(share((p) => colourApart(shownPaint(p.hex), face) >= 0.1) >= 0.12, `${kind}: ${share((p) => colourApart(shownPaint(p.hex), face) >= 0.1).toFixed(3)} of it stands out from its wall`);
  }
  // The archive is no bank: nothing on it is barred, and it has no columns.
  assert.ok(partsOf("archive").parts.every((p) => p.w >= 0.006 && !(p.h > 0.1 && p.w < 0.01 && Math.abs(p.x) > 0.02)));
});

test("a front stands on no ground anybody walks, over his head it hangs no lower than a lamp, and it has one sign", () => {
  for (const kind of ALL) {
    const { parts, signs, lit } = partsOf(kind);
    for (const p of parts) {
      const out = p.z + p.d / 2, low = p.y - p.h / 2;
      assert.ok(Math.abs(p.x) + p.w / 2 <= fronts.wide / 2 + 0.035, `${kind}: ${(Math.abs(p.x) + p.w / 2).toFixed(3)} wide`);
      assert.ok(p.y + p.h / 2 <= fronts.top + 0.035, `${kind}: ${(p.y + p.h / 2).toFixed(3)} high`);
      assert.ok(out <= (low >= 0.18 ? 0.133 : 0.088), `${kind}: ${out.toFixed(3)} out of the wall at ${low.toFixed(2)}`);
      // Only steps and thin rails come further out than a door frame does: nothing to crouch behind.
      if (low < 0.18 && out > 0.066) assert.ok(p.h <= 0.05 || p.w <= 0.1, `${kind}: ${p.w} x ${p.h} stands ${out.toFixed(3)} before the wall`);
    }
    assert.equal(signs.length, 1, kind);
    assert.ok(signs[0].y - signs[0].size / 2 >= 0.28, `${kind}: its sign is over the door`);
    // Shut, and nobody at home: under the sign nothing shines but a card and small lamps.
    for (const l of lit) assert.ok(l.y > 0.26 || l.w * l.h <= 0.0025, `${kind}: light behind its door`);
  }
});

test("a site has its front on a free wall of a house near it, and the sign says what stands inside", () => {
  let sites = 0, shown = 0, near = 0;
  for (const { seed, size, blocks, districts, sites: list, plan, tile } of CITIES) {
    const kinds = kitsOf(list, districts.traits), hung = hungOn({ signs: plan.signs, wall: plan.wall }, blocks.decor, { storey: cfg.storey, door: cfg.door }, cfg.storey), walls = new Set();
    assert.ok(plan.fronts.length <= 2 * list.length);
    for (const s of list) {
      const own = plan.fronts.filter((t) => t.siteId === s.id); sites++; shown += own.length > 0;
      assert.ok(own.length <= 2 && new Set(own.map((t) => `${t.nx},${t.nz}`)).size === own.length);
      near += own.some((t) => Math.hypot(t.x - s.cellX - 0.5, t.z - s.cellY - 0.5) < 2.6);
    }
    for (const t of plan.fronts) {
      const where = `${t.kind} at ${t.x},${t.z} in ${seed}`, along = t.nx ? t.z : t.x;
      assert.equal(t.kind, kinds.get(t.siteId), where);
      assert.ok(!walls.has(t.key), `two fronts on one wall: ${where}`); walls.add(t.key);
      assert.ok(t.b.h > fronts.top && t.wide <= fronts.wide && t.wide >= fronts.least, where);
      assert.equal(tile(t.b.x, t.b.y), 4, where);
      assert.ok(![4, 5, 7, 10, -1].includes(tile(t.b.x + t.nx, t.b.y + t.nz)), `before an entrance, a checkpoint, water or a wall: ${where}`);
      for (const h of hung.get(t.key) ?? []) assert.ok(h.to <= along - t.wide / 2 || h.from >= along + t.wide / 2 || h.low >= fronts.top, `something hangs before it: ${where}`);
      for (const s of plan.front) assert.ok(s.nx !== t.nx || s.nz !== t.nz || Math.hypot(s.x - t.x, s.z - t.z) >= t.wide / 2, `a ${s.kind} stands before it: ${where}`);
    }
    // The signs are the same city's as without it, and nothing is added but the fronts.
    assert.equal(plan.signs.length, CITIES.find((c) => c.seed === seed).bare.signs.length);
    assert.ok(size > 0);
  }
  assert.ok(shown / sites >= 0.95, `${shown} of ${sites} sites have a front`);
  assert.ok(near / sites >= 0.8, `${near} of ${sites} near by`);
});

test("without sites, and without districts, nothing of it is built", () => {
  for (const { bare } of CITIES) assert.deepEqual(bare.fronts, []);
});

test("the page hands the city its sites, which are the same for everybody, and the fronts cost no draw call", async () => {
  assert.match(readFileSync(new URL("../client/js/main.js", import.meta.url), "utf8"), /setTerrain\(session\.tiles, view\.size, view\.worldSeed \?\? 1, session\.districtMap, view\.sites\)/);
  const { tiles, size, seed, districts, sites } = CITIES[0], count = async (more) => {
    const { scene } = await openScene({ tiles, size, seed, districts, sites: more }); let meshes = 0, points = 0;
    scene.traverse((o) => { if (o.isMesh) { meshes++; points += o.geometry.attributes.position?.count ?? 0; } });
    return { meshes, points };
  };
  const before = await count(null), after = await count(sites);
  assert.equal(after.meshes, before.meshes);
  assert.ok(after.points > before.points + 1000 && after.points < before.points * 1.1, `${before.points} -> ${after.points}`);
});
