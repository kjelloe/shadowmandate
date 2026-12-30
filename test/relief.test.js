// test/relief.test.js — the built shape of houses (BD-1, BD-2; specs/12, S15).
//
// Relief is scenery: it may hide no street, stand over no ground people walk on, lie over no window,
// door or sign, and it belongs to its house whatever the page does with that house.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { blockMassing, buildBlocks, buildGround, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt, hash2, baysOn, paintOf, SETBACK, TRAIT_STYLES, DARK_UV, GARDEN_H } from "../client/js/terrain3d.js";
import { dressingPlan, buildDressing, SPANS } from "../client/js/dressing.js";
import { roofPlan, roofRelief, wallRelief, hungOn, plinths, leftOf, addRelief, showRelief, deckOver, DECK, FACES, RIDGED } from "../client/js/relief.js";
import { hidesStreet } from "../client/js/signage.js";
import { massIndex } from "../client/js/cutaway.js";
import { splitMesh, CHUNK } from "../client/js/bake.js";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor } from "../client/js/scene.js";
import { gradeAt } from "../client/js/grade.js";
import { paler } from "../client/js/citylook.js";
import { shownColour, brightnessOf, hexParts } from "../debugging/feel_lib.mjs";
import { makeWorld } from "./helpers.js";
import { readFileSync } from "node:fs";
import { json, openScene, operative, streetView, at } from "./feel_scene.js";

const LOOK = readFileSync(new URL("../client/js/citylook.js", import.meta.url), "utf8");
const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look, lighting, lightingDay } = tokens, { relief, facade } = terrain, { storey } = facade;
setTerrainTokens(terrain);
const cfg = { ...tokens.dressing, relief, door: facade.door, styles: terrain.districtStyles, walls: terrain.walls, beacon: terrain.roofDecor.beacon,
  lampWarm: look.lamps.warm.glow, lampCool: look.lamps.cool.glow, storey, paints: tokens.traffic.paints };

// Four cities: between them every district, twice at least.
const CITIES = [4711, 1000, 90210, 2025].map((seed) => {
  const world = makeWorld({ seed }), tiles = Array.from(world.map.cells), { size } = world;
  const districts = { owner: Array.from(world.districtOwner), traits: world.districts.map((d) => d.trait) };
  const surface = createSurface(tiles, size, seed, districts), blocks = blockMassing(tiles, size, seed, districts);
  const make = (c = cfg) => dressingPlan({ tiles, size, seed, districts, blocks, roads: roadFeatures(tiles, size, seed, terrain.road), groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, c);
  const plan = make(), hung = hungOn(plan, blocks.decor, facade, storey), pieces = [];
  for (const b of blocks.instances) {
    const put = (of) => (corners, normal, shade, deck) => pieces.push({ b, of, corners, normal, shade, deck });
    if (b.storeys) roofRelief(b, plan.roofs, { size, pads: plan.pads }, relief, put("roof"));
    for (const side of [0, 1, 2, 3]) wallRelief(b, side, plan.roofs, { hung, storey, ...baysOn(b, FACES[side]) }, relief, put(`wall ${side}`));
  }
  return { seed, tiles, size, districts, blocks, make, plan, hung, pieces, base: plan.roofs.base };
});
const EPS = 1e-6, topOf = (b) => (b.lift ?? 0) + b.h;
// How far in from the nearest edge over which one looks down.
const inFrom = ({ plan }, b, [x, , z]) => {
  const sides = plan.roofs.at(b).sides;
  return Math.min(...[b.x1 - x, x - b.x0, b.z1 - z, z - b.z0].filter((_, s) => sides[s] === "edge"), Infinity);
};

test("nothing on a roof is higher than its distance from the edge", () => {
  for (const city of CITIES) {
    let highest = 0;
    for (const { b, of, corners } of city.pieces) {
      if (of !== "roof") continue;
      for (const c of corners) {
        const up = c[1] - topOf(b), far = inFrom(city, b, c);
        assert.ok(up <= far + EPS || up <= 0.0021, `${b.style}, ${city.plan.roofs.at(b).kind}: ${up.toFixed(3)} up at ${far.toFixed(3)} from the edge`);
        highest = Math.max(highest, up);
      }
    }
    assert.ok(highest >= 0.05, "the roofs are flat");
  }
});

test("relief stays on its roof, and before a wall within the strip nobody walks on", () => {
  for (const { pieces, base, size } of CITIES) for (const { b, of, corners, normal } of pieces) {
    const out = of === "roof" ? 0.0001 : 0.0351, over = (c, x, z) => x >= c.x0 - out && x <= c.x1 + out && z >= c.z0 - out && z <= c.z1 + out;
    for (const [x, y, z] of corners) {
      // Round an inner corner a band reaches into the next cell of its house.
      const next = of === "roof" && !b.sub ? base.get(Math.floor(z) * size + Math.floor(x)) : null;
      assert.ok(over(b, x, z) || (next?.lot === b.lot && over(next, x, z)), `${of} of ${b.x},${b.y} at ${x.toFixed(3)}, ${z.toFixed(3)}`);
      assert.ok(y >= -EPS && y <= topOf(b) + 0.0701, `${of} at ${y.toFixed(3)}`);
    }
    assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-6);
  }
  assert.ok(Math.max(relief.eaves.out, relief.ledge.out, relief.course.out, relief.pier.out) <= 0.035 && SETBACK > 0.1);
});

test("a wall's eaves hide no more of the street behind it than the rim of its roof did", () => {
  assert.ok(relief.eaves.out - relief.eaves.over <= 0.03, "one sees the kerb behind a house over its rim, not over its eaves");
});

test("no pier and no ledge lies before a window", () => {
  for (const { pieces } of CITIES.slice(0, 2)) for (const { b, of, corners } of pieces) {
    if (of === "roof") continue;
    const side = Number(of.at(-1)), [dx] = FACES[side], { bays, pane } = baysOn(b, FACES[side]), from = dx ? b.z0 : b.x0, slot = ((dx ? b.z1 : b.x1) - from) / bays;
    const ls = corners.map((c) => (dx ? c[2] : c[0])), ys = corners.map((c) => c[1]), l0 = Math.min(...ls), l1 = Math.max(...ls), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // Glass: from 9 to 24 of 32 parts of a storey, on every one but the ground floor.
    for (let s = b.sub ? 0 : 1; s < b.storeys; s++) {
      const low = (b.lift ?? 0) + (s + 9 / 32) * storey, high = (b.lift ?? 0) + (s + 24 / 32) * storey;
      if (y1 <= low + EPS || y0 >= high - EPS) continue;
      for (let i = 0; i < bays; i++) assert.ok(l1 <= from + (i + pane.from) * slot + EPS || l0 >= from + (i + pane.to) * slot - EPS, `${b.style} ${b.x},${b.y}: ${of} from ${l0.toFixed(3)} to ${l1.toFixed(3)} over a window`);
    }
  }
});

test("doors, signs, tubes, balconies, fire escapes and pipes keep their wall", () => {
  for (const city of CITIES) {
    const kinds = new Set(city.plan.signs.map((s) => s.kind).concat(city.plan.wall.map((t) => t.kind), city.blocks.decor.map((d) => d.kind)));
    for (const kind of ["door", "blade", "tube", "unit", "escape", "balcony"].filter((k) => k !== "balcony" || city.blocks.decor.some((d) => d.kind === k))) assert.ok(kinds.has(kind), `no ${kind} here`);
    let kept = 0;
    for (const { b, of, corners } of city.pieces) {
      if (of === "roof" || b.sub) continue;
      const side = Number(of.at(-1)), [dx] = FACES[side], ls = corners.map((c) => (dx ? c[2] : c[0])), ys = corners.map((c) => c[1]);
      for (const t of city.hung.get(`${side},${b.x},${b.y}`) ?? []) {
        kept++;
        assert.ok(Math.max(...ls) <= t.from + EPS || Math.min(...ls) >= t.to - EPS || Math.max(...ys) <= t.low + EPS || Math.min(...ys) >= t.high - EPS, `${of} of ${b.x},${b.y} lies over something that hangs there: ${JSON.stringify([ls, ys, t])}`);
      }
    }
    assert.ok(kept > 1000);
  }
});

test("everything that hangs on a wall has its room there, as large as it is drawn", () => {
  const { plan, blocks, hung } = CITIES[0];
  const at = (x, z, nx, nz, y) => (hung.get(nx ? `${nx > 0 ? 0 : 1},${Math.floor(x - nx * 0.1)},${Math.floor(z)}` : `${nz > 0 ? 2 : 3},${Math.floor(x)},${Math.floor(z - nz * 0.1)}`) ?? []).filter((t) => (nx ? z : x) >= t.from - EPS && (nx ? z : x) <= t.to + EPS && y >= t.low - EPS && y <= t.high + EPS);
  for (const s of plan.signs) if (!s.roof && s.nx + s.nz && !["pylon", "crown", "billboard", "mark"].includes(s.kind)) assert.ok(at(s.x, s.z, s.nx, s.nz, s.y).length, `a ${s.kind} without room`);
  for (const t of plan.wall) assert.ok(at(t.x, t.z, t.nx, t.nz, t.kind === "unit" ? t.y : 1.5 * storey).length, t.kind);
  for (const city of CITIES) for (const t of city.plan.wall.filter((u) => u.kind === "unit")) {
    const b = city.base.get(Math.floor(t.z - t.nz * 0.1) * city.size + Math.floor(t.x - t.nx * 0.1)), [l, lo, hi] = t.nx ? [t.z, b.z0, b.z1] : [t.x, b.x0, b.x1];
    assert.ok(l - 0.04 >= lo - EPS && l + 0.04 <= hi + EPS, "a box hangs beside its house");
  }
  for (const d of blocks.decor.filter((k) => k.kind === "door")) assert.ok(at(d.x + 0.5 + d.dirX * d.wall, d.y + 0.5 + d.dirZ * d.wall, d.dirX, d.dirZ, 0.24).length);
  assert.deepEqual(leftOf(0, 1, [[0.2, 0.3], [0.6, 2]], 0.05), [[0, 0.2 - 0.05], [0.3 + 0.05, 0.6 - 0.05]]);
});

test("a house has one kind of roof; a district has several, and houses of one kind are not alike", () => {
  const kinds = {}, looks = {};
  for (const { blocks, plan } of CITIES) {
    const of = new Map();
    for (const b of blocks.instances) {
      if (b.sub) continue;
      const r = plan.roofs.at(b);
      assert.equal(of.get(b.lot) ?? r.kind, r.kind, "two kinds on one house"); of.set(b.lot, r.kind);
      (kinds[b.style] ??= new Set()).add(r.kind);
      (looks[r.kind] ??= new Set()).add([r.axis, r.pitch, r.high, r.cover, r.way].join());
    }
  }
  for (const style of TRAIT_STYLES) assert.ok(kinds[style].size >= 2, `${style}: ${[...kinds[style]]}`);
  for (const [kind, all] of Object.entries(looks)) assert.ok(all.size >= 6, `${kind}: all alike`);
  // Works keep their hard square plates; a street of shops or offices has at least three other floors on its roofs, and long ones among them.
  for (const style of TRAIT_STYLES) {
    const covers = new Set(CITIES.flatMap(({ blocks, plan }) => blocks.instances.filter((b) => !b.sub && b.style === style).map((b) => plan.roofs.at(b).cover))), forms = new Set([...covers].map(Math.floor));
    if (["industrial", "port"].includes(style)) assert.deepEqual([...forms], [DECK.plates]); else assert.ok(covers.size >= 4 && !forms.has(DECK.plates) && forms.has(DECK.quiet) && (forms.has(DECK.longX) || forms.has(DECK.longZ)), `${style}: ${[...covers]}`);
  }
  assert.ok(!kinds.government.has("ridges") && !kinds.government.has("teeth") && kinds.port.has("ridges"), "an office of state has no shed roof");
});

test("what stands on a roof stands on its relief: over the ridges on a plinth, and clear of the band along the edge", () => {
  for (const { plan, base, size, blocks } of CITIES) {
    let lifted = 0, things = 0;
    for (const t of plan.roof) {
      if (t.kind === "rim") continue;
      const b = base.get(Math.floor(t.z) * size + Math.floor(t.x)) ?? t.b, r = plan.roofs.at(b);
      if (t.kind === "run") {
        const half = 0.04, [lo, hi] = t.turn ? [b.x0 + r.inset[1], b.x1 - r.inset[0]] : [b.z0 + r.inset[3], b.z1 - r.inset[2]], v = t.turn ? t.x : t.z;
        assert.ok(v - half >= lo - EPS && v + half <= hi + EPS, "pipes hang beside their roof");
        continue;
      }
      things++;
      const garden = blocks.decor.some((d) => d.kind === "garden" && d.x === b.x && d.y === b.y), rise = garden ? GARDEN_H : deckOver(r, b, size, plan.pads);
      assert.ok(Math.abs(t.y - b.h - rise) < EPS, `${t.kind} at ${(t.y - b.h).toFixed(3)} over a roof that is ${rise} high`);
      assert.equal(Boolean(t.plinth), rise > 0 && !garden); if (t.plinth) { lifted++; assert.equal(t.plinth[1], rise); }
      const [w, d] = SPANS[t.kind], across = Math.abs(Math.sin(t.turn)) > 0.5, [hx, hz] = across ? [d, w] : [w, d];
      [[b.x1 - t.x, hx, 0], [t.x - b.x0, hx, 1], [b.z1 - t.z, hz, 2], [t.z - b.z0, hz, 3]].forEach(([far, half, s]) => { if (r.inset[s]) assert.ok(far >= r.inset[s] + half - EPS, `${t.kind} stands in the band`); });
    }
    assert.ok(things > 700 && lifted > 40, `${things} things, ${lifted} on plinths`);
    for (const cell of plan.pads) { const b = base.get(cell); if (b) assert.equal(deckOver(plan.roofs.at(b), b, size, plan.pads), 0); }
    assert.ok(blocks.instances.some((b) => !b.sub && deckOver(plan.roofs.at(b), b, size, plan.pads) > 0));
  }
});

test("a thing that is lifted covers no more of the street than it did on the flat roof", () => {
  for (const city of CITIES.slice(0, 2)) {
    const { tiles, size, blocks, plan } = city, index = massIndex(blocks.instances, size), tile = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : tiles[y * size + x]);
    const flat = city.make({ ...cfg, relief: null }), high = { ac: 0.08, duct: 0.09, vent: 0.1, stair: 0.16, dish: 0.12, skylight: 0.07, crate: 0.1, boiler: 0.15, fans: 0.06, bigvent: 0.115, hatch: 0.035, laundry: 0.12, solar: 0.09, dome: 0.17, tower: 0.33, flag: 0.34 };
    const hiding = (p) => p.roof.filter((t) => high[t.kind] && hidesStreet(index, tile, { x: t.x, z: t.z, half: 0.05, low: t.y, high: t.y + high[t.kind] })).length;
    assert.ok(hiding(plan) <= hiding(flat), `${hiding(plan)} now, ${hiding(flat)} before`);
  }
});

test("the light of a roof sign lies on top of the relief, and inside the roof", () => {
  for (const { plan, base, size, pieces } of CITIES.slice(0, 2)) {
    const lit = plan.signs.filter((s) => s.pool || s.roof), highest = new Map();
    assert.ok(lit.length > 10);
    for (const p of pieces) if (p.of === "roof") highest.set(p.b, Math.max(highest.get(p.b) ?? 0, ...p.corners.map((c) => c[1])));
    for (const s of lit) {
      const b = base.get(Math.floor(s.z) * size + Math.floor(s.x)), { emitters } = buildDressing({ ...plan, roof: [], front: [], kerb: [], wall: [], road: [], parked: [], over: [], vents: [], lamps: [], studs: [], air: [], signs: [s] }, cfg, { storey, uniforms: { glowTick: { value: 0 }, glowNight: { value: 1 }, glowStill: { value: 0 }, glowPixel: { value: 0 } }, look });
      const pool = emitters.find((e) => e.pool);
      assert.ok(pool.floor > highest.get(b), `${s.kind}: its light at ${(pool.floor - b.h).toFixed(3)}, the relief up to ${(highest.get(b) - b.h).toFixed(3)}`);
      assert.ok(pool.floor < highest.get(b) + 0.03, "its light hangs in the air");
    }
  }
});

// ── In the mesh of the house ───────────────────────────────────────────────

const housesOf = ({ tiles, size, seed, districts, blocks, plan, hung }) => {
  const meshes = buildBlocks(tiles, size, seed, districts).children.filter((m) => m.userData.role === "mass").flatMap((m) => splitMesh(m)), before = meshes.map((m) => m.geometry.index.count);
  const count = addRelief(meshes, { instances: blocks.instances, size, plan: plan.roofs, pads: plan.pads, things: plan.roof, hung, storey, darkUv: DARK_UV, colourOf: paintOf, facadeOf: (b, side) => baysOn(b, FACES[side]) }, relief);
  return { meshes, before, count };
};

test("relief is part of the mesh of its house: not one mesh more, behind the old triangles, and gone when it is not wanted", () => {
  const city = CITIES[1], { meshes, before, count } = housesOf(city);
  let blocks = 0, always = 0;
  plinths(city.plan.roof.filter((t) => t.plinth || t.rise), relief, (b, corners) => { blocks++; for (const c of corners) assert.ok(c[1] >= b.h - 0.01 && c[1] <= b.h + 0.07); });
  assert.ok(blocks > 100); assert.equal(count, (city.pieces.length + blocks) * 2);
  meshes.forEach((m, i) => {
    const { position, normal, color, uv, deck } = m.geometry.attributes, n = m.geometry.index.count;
    always += m.userData.plain - before[i]; assert.ok(n > m.userData.plain);
    for (const a of [normal, color, uv, deck]) assert.equal(a.count, position.count);
    for (let k = 0; k < before[i]; k++) assert.equal(deck.getX(m.geometry.index.getX(k)), 0);
    // Nothing shines out of it.
    for (let k = before[i]; k < n; k += 97) assert.equal(uv.getX(m.geometry.index.getX(k)), Math.fround(DARK_UV));
  });
  // Without relief the plinths stay, or what stands on them would hang in the air.
  assert.equal(always, blocks * 6);
  showRelief(meshes, false); meshes.forEach((m) => assert.equal(m.geometry.drawRange.count, m.userData.plain));
  showRelief(meshes, true); meshes.forEach((m) => assert.equal(m.geometry.drawRange.count, Infinity));
});

test("every triangle of relief looks the way its normal says", () => {
  const { meshes } = housesOf(CITIES[0]), [a, b, c, n, u, v] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (const m of meshes) {
    const { position, normal } = m.geometry.attributes, index = m.geometry.index;
    for (let i = m.userData.plain; i < index.count; i += 3 * 7) {
      a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2)); n.fromBufferAttribute(normal, index.getX(i));
      const across = u.subVectors(b, a).cross(v.subVectors(c, a));
      if (across.length() > 1e-9) assert.ok(across.normalize().dot(n) > 0.99, "turned away");
    }
  }
});

test("SCENE: relief costs no draw call, stays at the middle level and goes at the lowest, and opens with its house", async () => {
  const { tiles, size, seed, districts } = CITIES[0], stage = await openScene({ tiles, size, seed, districts });
  const houses = []; stage.scene.traverse((o) => { if (o.isMesh && o.userData.role === "mass") houses.push(o); });
  const styles = new Set(houses.map((o) => o.material)).size;
  assert.ok(houses.length <= styles * Math.ceil(size / CHUNK) ** 2);
  const drawn = () => houses.map((o) => o.geometry.drawRange.count);
  stage.client.setQuality("medium"); assert.ok(drawn().every((n) => n === Infinity));
  stage.client.setQuality("low"); assert.ok(drawn().every((n, i) => n === houses[i].userData.plain));
  stage.client.setQuality("high"); assert.ok(drawn().every((n) => n === Infinity));
  for (const { material } of houses) {
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
    material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /if \(cutShare > cutGrain\(gl_FragCoord\.xy\)\) discard/, "it would stay standing where its house is opened");
  }
});

// ── Brightness ─────────────────────────────────────────────────────────────

// How much paler citylook.js draws an upper edge; at night `look.edges` comes to it, as light of its own.
const LIP = 1 + 0.62 * 0.6;
// What one sees of the roofs or the walls of a district from one side, as one number: each surface by the area it shows.
const meanOf = (pieces, style, quarter, day, facesOnly) => {
  const azimuth = azimuthFor(quarter), light = day ? lightingDay : lighting, eye = [Math.sin(azimuth) * Math.SQRT1_2, Math.SQRT1_2, Math.cos(azimuth) * Math.SQRT1_2], own = terrain.districtStyles[style];
  const view = { light, angles: lighting, azimuth, place: lightFrom, grade: gradeAt(look.grade, { [style]: 1 }, day ? 0 : 1) }, base = paler(hexParts(own.walls[1]), day ? 1 - own.dayChroma : 0), seen = new Map();
  let sum = 0, area = 0;
  for (const { normal, shade, corners: [a, b, , d], deck } of pieces) {
    const toward = normal[0] * eye[0] + normal[1] * eye[1] + normal[2] * eye[2];
    if (toward <= 0 || !facesOnly(normal)) continue;
    const size = toward * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), key = [normal.map((v) => v.toFixed(2)), shade, deck === DECK.edge].join();
    if (!seen.has(key)) seen.set(key, brightnessOf(shownColour(base.map((c) => Math.min(1, c * shade) * (deck === DECK.edge ? LIP : 1)), normal, deck === DECK.edge && !day ? { ...view, lamp: Array(3).fill(look.edges) } : view)));
    sum += seen.get(key) * size; area += size;
  }
  return sum / area;
};
const flatRoof = (style, quarter, day) => meanOf([{ normal: [0, 1, 0], shade: facade.roofShade, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], deck: 0 }], style, quarter, day, () => true);

test("roofs stay darker than walls, and by day no brighter than flat ones", () => {
  const all = CITIES.flatMap((c) => c.pieces);
  for (const style of TRAIT_STYLES) {
    const mine = all.filter(({ b, of }) => b.style === style && of === "roof");
    assert.ok(mine.length > 200, style);
    for (const quarter of [0, 1, 2, 3]) for (const day of [true, false]) {
      const roof = meanOf(mine, style, quarter, day, () => true), flat = flatRoof(style, quarter, day), azimuth = azimuthFor(quarter);
      const walls = [[Math.sign(Math.sin(azimuth)), 0, 0], [0, 0, Math.sign(Math.cos(azimuth))]].map((n) => meanOf([{ normal: n, shade: 1, corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], deck: 1 }], style, quarter, day, () => true));
      const where = `${style}, view ${quarter}, ${day ? "day" : "night"}: roofs ${roof.toFixed(1)}, flat ${flat.toFixed(1)}, walls ${walls.map((w) => w.toFixed(1))}`;
      assert.ok(roof < Math.min(...walls) - 8, where);
      if (day) assert.ok(roof <= flat + 0.5, where); else assert.ok(roof <= flat + 6, where);
    }
  }
});

test("at night the upper edges can be seen, and are no lamps", () => {
  assert.ok(/lip = 0\.6; glint = 1\.0;/.test(LOOK) && /\(1\.0 \+ 0\.62 \* lip\)/.test(LOOK), "the arithmetic here is not citylook.js's any more");
  for (const style of TRAIT_STYLES) for (const quarter of [0, 1, 2, 3]) {
    const one = (shade, deck) => meanOf([{ normal: [0, 1, 0], shade, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], deck }], style, quarter, false, () => true);
    const edge = one(relief.shades.edge, DECK.edge), roof = one(relief.shades.deck, DECK.plain), paving = brightnessOf(shownColour(hexParts(terrain.districtStyles[style].paving[0]), [0, 1, 0], { light: lighting, angles: lighting, azimuth: azimuthFor(quarter), place: lightFrom, grade: gradeAt(look.grade, { [style]: 1 }, 1) }));
    assert.ok(edge >= roof + 28 && edge <= paving - 10, `${style}, view ${quarter}: edge ${edge.toFixed(0)}, roof ${roof.toFixed(0)}, paving ${paving.toFixed(0)}`);
  }
});

test("the two tones of a house leave the city's walls as bright as they were", () => {
  const mean = (i) => facade.tones.reduce((s, t) => s + t[i], 0) / facade.tones.length;
  assert.ok(Math.abs(mean(1) - 1) < 0.02 && facade.tones.every(([, u]) => Math.abs(u - 1) <= 0.1));
  assert.ok(facade.tones.every(([base]) => base * facade.plinthShade <= 1.1) && new Set(facade.tones.map(String)).size >= 3);
});

// ── The wedge at yards ─────────────────────────────────────────────────────

test("no ground comes up through the paving beside a street", () => {
  let yards = 0;
  for (const { tiles, size, seed } of CITIES) {
    const ground = buildGround(tiles, size, seed).geometry.attributes.position, high = (x, y) => ground.getY(y * (size + 1) + x);
    for (const s of roadFeatures(tiles, size, seed, terrain.road).sidewalks) {
      if (tiles[s.y * size + s.x] !== 1) continue;
      if (tiles[(s.y + s.dy) * size + s.x + s.dx] === 8) yards++;
      for (const [x, y] of [[s.x, s.y], [s.x + 1, s.y], [s.x, s.y + 1], [s.x + 1, s.y + 1]]) assert.ok(high(x, y) < s.h - 0.006, `ground at ${high(x, y).toFixed(3)} under paving at ${s.h.toFixed(3)}, ${s.x},${s.y}`);
    }
  }
  assert.ok(yards > 50, `${yards} edges beside yards`);
});
