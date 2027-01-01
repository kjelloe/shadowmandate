// test/tone.test.js — light and tone (LT-1, D105): five changes with a switch each, and what none of them may say or do.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { blockMassing, roadFeatures, setTerrainTokens, createSurface, surfaceHeightAt } from "../client/js/terrain3d.js";
import { cityOf, cityTokens, createCityLook } from "../client/js/citylook.js";
import { dressingPlan } from "../client/js/dressing.js";
import { capShape } from "../client/js/housetops.js";
import { heroBoards, beside } from "../client/js/grand.js";
import { DECK, roofRelief } from "../client/js/relief.js";
import { lightsOf } from "../client/js/cityscape.js";
import { readFileSync } from "node:fs";
import { PLAN_OF, KIT_NAMES } from "../debugging/interior_lib.mjs";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { buildAreaGrid, areaEntryDoors } from "../engine/areas.js";
import { RULES, makeWorld } from "./helpers.js";
import { json, openScene } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), SWITCHES = Object.keys(tokens.tone);
const only = (...on) => ({ ...tokens, tone: Object.fromEntries(SWITCHES.map((k) => [k, { ...tokens.tone[k], on: on.includes(k) }])) });
const { tone: _, ...before } = tokens;
// As one short word: an assert that lists where two cities differ needs all the memory there is.
const short = (...parts) => { const hash = createHash("sha256"); for (const part of parts.flat()) hash.update(typeof part === "string" ? part : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength) : JSON.stringify(part)); return hash.digest("hex"); };
const cityWord = (from) => { const { plan, roads } = planOf(4711, from); return short(JSON.stringify(plan), JSON.stringify(roads)); };

function planOf(seed, from) {
  const w = makeWorld({ seed }), { size } = w, tiles = Array.from(w.map.cells), districts = { owner: Array.from(w.districtOwner), traits: w.districts.map((d) => d.trait) }, t = cityTokens(from, cityOf(seed, from)), own = t.terrain;
  setTerrainTokens(own);
  const blocks = blockMassing(tiles, size, seed, districts), surface = createSurface(tiles, size, seed, districts), roads = roadFeatures(tiles, size, seed, own.road);
  const cfg = { ...t.dressing, relief: own.relief, door: own.facade.door, styles: own.districtStyles, walls: own.walls, beacon: own.roofDecor.beacon, lampWarm: t.look.lamps.warm.glow, lampCool: t.look.lamps.cool.glow, storey: own.facade.storey, paints: t.traffic.paints };
  return { districts, size, roads, blocks, relief: own.relief, plan: dressingPlan({ tiles, size, seed, districts, blocks, roads, sites: w.sites, groundAt: (x, z) => surfaceHeightAt(surface, x, z) }, cfg) };
}
const uniformsOf = (t) => { const { uniforms } = createCityLook(cityTokens(t, cityOf(4711, t)).look); return [uniforms.cityTone.value.toArray(), uniforms.cityWalls.value.toArray()]; };

test("with every switch off the city is what it was", () => {
  assert.equal(cityWord(only()), cityWord(before));
  assert.deepEqual(uniformsOf(only()), uniformsOf(before)); assert.deepEqual(uniformsOf(before), [[1, 1, 1, 0], [1, 0, 1]]);
  for (const k of ["lamps", "signs"]) assert.notEqual(cityWord(only(k)), cityWord(before), k);
  for (const k of ["roofs", "day"]) assert.notDeepEqual(uniformsOf(only(k)), uniformsOf(before), k);
});

test("one large board in each commercial district, and fewer signs beside it", () => {
  const commercial = 2; let bare = 0, found = 0;
  for (const seed of [4711, 1000, 90210, 555, 2, 6, 12]) {
    const { plan, districts, size } = planOf(seed, only("signs")), was = planOf(seed, only()).plan, heroes = plan.signs.filter((s) => s.hero);
    const at = (s) => districts.owner[Math.floor(s.z - s.nz * 0.1) * size + Math.floor(s.x - s.nx * 0.1)], homes = heroes.map(at);
    assert.equal(new Set(homes).size, heroes.length, `${seed}: two in one district`);
    // In 12 a house of this style stands over the border of the district.
    assert.ok(homes.every((d) => districts.traits[d] === commercial) && heroes.every((s, i) => s.cells.every((c) => { const [x, y] = c.split(",").map(Number); return districts.owner[y * size + x] === homes[i]; })), `${seed}: a board outside its district`);
    for (const s of heroes) assert.ok(s.high >= 0.55 && s.wide / s.high < 3.6, `${seed}: a long low band`);
    // No wall high enough, no board, and the small signs stay as they were.
    if (!heroes.length) { bare++; assert.equal(JSON.stringify(plan), JSON.stringify(was)); } else found++;
    for (const hero of heroes) {
      const near = (signs) => new Set(signs.filter((s) => !s.hero && s.piece && !s.roof && Math.abs(hero.nx ? s.z - hero.z : s.x - hero.x) <= tokens.tone.signs.reach && Math.abs(hero.nx ? s.x - hero.x : s.z - hero.z) < 1.7).map((s) => s.piece)).size;
      assert.ok(near(plan.signs) < near(was.signs), `${seed}: as many signs beside it`);
    }
  }
  assert.ok(found >= 3 && bare >= 2);
});

test("a lamp stands every so many cells, and what it lights leaves dark between two", () => {
  const { lamps } = cityTokens(only("lamps"), cityOf(4711, tokens)).look;
  assert.ok(tokens.tone.lamps.gap >= 2 * lamps.reach + 0.4);
  // Fewer lamps pale the light of signs on the ground less, so there is less of it.
  const glowOf = (t) => cityTokens(t, cityOf(4711, t)).look.glow.spill; assert.equal(glowOf(only()), tokens.look.glow.spill); assert.ok(glowOf(only("lamps")) <= 0.85 * tokens.look.glow.spill);
  const count = (t) => planOf(4711, t).roads.lamps.length;
  assert.ok(count(only("lamps")) < 0.7 * count(only()));
});

test("the warm lamp of a compound is at the door and says nothing about what a job is about", () => {
  const { width, height } = RULES.areas;
  const made = (template, objective) => {
    const g = buildAreaGrid(4711, 3, RULES.areas, template), group = buildArea({ id: 0, siteId: 3, template, width, height, tiles: Array.from(g.tiles), objective: objective ?? g.objective, doors: areaEntryDoors(g.tiles, width, height) }, 0, 0, { look: tokens.look }), parts = [];
    group.traverse((o) => { if (o.isMesh) parts.push(o.geometry.attributes.position.array, o.material.color?.toArray() ?? []); });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    group.children[0].material.onBeforeCompile(shader);
    return { word: short(parts), map: shader.uniforms.cityLamps.value.image, doors: areaEntryDoors(g.tiles, width, height) };
  };
  setAreaTokens(tokens.areaPalette, only("compounds").tone.compounds);
  const calm = [0, 1, 2, 3].map((t) => [null, { x: 2, y: 2 }].map((goal) => made(t, goal)));
  setAreaTokens(tokens.areaPalette, only().tone.compounds);
  const off = made(2);
  // Where it is brighter than before, and warm: by the door, wherever the job is.
  for (const t of [0, 1, 2, 3]) [null, { x: 2, y: 2 }].forEach((goal, i) => {
    const was = made(t, goal).map, now = calm[t][i].map, doors = calm[t][i].doors, across = was.width, step = across / width;
    let best = [0];
    for (let k = 0; k < was.data.length; k += 4) { const more = (now.data[k] - now.data[k + 2]) - (was.data[k] - was.data[k + 2]); if (more > best[0]) best = [more, ((k / 4) % across) / step, Math.floor(k / 4 / across) / step]; }
    assert.ok(best[0] > 20 && doors.some((d) => Math.hypot(d.x + 0.5 - best[1], d.y + 0.5 - best[2]) < 1.6), `plan ${t}: ${best.map((v) => v.toFixed(1))}`);
  });
  setAreaTokens(tokens.areaPalette); const bare = made(2); assert.equal(off.word, bare.word); assert.equal(short([off.map.data]), short([bare.map.data]));
});

test("as built four of the five are on, and compounds waits for the owner (D105)", () => {
  assert.deepEqual(Object.fromEntries(SWITCHES.map((k) => [k, tokens.tone[k].on])), { roofs: true, lamps: true, compounds: false, signs: true, day: true });
});

test("the end of a shaped roof has the colour of the roof, not of the wall, and a hipped one is roof", () => {
  const ends = (hip) => { const out = []; capShape({ shape: "gable", axis: "x", x0: 0, x1: 4, z0: 0, z1: 2, y: 1, rise: 0.4, wall: 1, hip }, tokens.terrain.relief, (corners, n, shade, deck) => out.push([Math.abs(n[0]) > 0.9, deck])); return out.filter(([end]) => end).map(([, deck]) => deck); };
  assert.ok(ends(false).length >= 2 && ends(false).every((deck) => deck === DECK.gable)); assert.ok(ends(true).every((deck) => deck !== DECK.gable));
  assert.ok(tokens.tone.day.walls >= 0.5 && tokens.tone.day.roof > 0 && tokens.tone.day.gable < 1);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, material = new THREE.MeshLambertMaterial();
  createCityLook(cityTokens(tokens, cityOf(4711, tokens)).look).patch(material, "mass", { kind: 0, pale: 0.5 }); material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /bool gable = vDeck > 9\.5 && cityWalls\.y > 0\.0;/);
  // Tones lie on what was laid there; bare felt, which is all low quality has, gets none.
  assert.match(shader.fragmentShader, /if \(\(deck > 1\.5 && deck < 4\.5\) \|\| deck > 6\.5\) \{\s+float which/);
});

test("compounds turned down: the warm light has a lamp on a post that stands on the floor, and every place has more cold strips, before shelves too", () => {
  const { width, height } = RULES.areas;
  const made = (kit, on) => {
    setAreaTokens(tokens.areaPalette, { ...tokens.tone.compounds, on });
    const g = buildAreaGrid(4711, 3, RULES.areas, PLAN_OF[kit]), doors = areaEntryDoors(g.tiles, width, height), group = buildArea({ id: 0, siteId: 3, template: PLAN_OF[kit], width, height, tiles: Array.from(g.tiles), objective: g.objective, doors }, 0, 0, { look: tokens.look, kit, measure: true });
    return { doors, ...group.userData };
  };
  // People stand out from a floor that is as bright as it was: at 0.56 of it a man in the warehouse was 23 steps apart where he had been 37.
  assert.ok(tokens.tone.compounds.floor >= 1 && tokens.tone.compounds.walls < 0.6 && tokens.tone.compounds.things < 0.6);
  for (const kit of KIT_NAMES) {
    const was = made(kit, false), now = made(kit, true), key = (b) => b.slice(0, 6).map((v) => v.toFixed(4)).join(), old = new Set(was.solids.map(key)), added = now.solids.filter((b) => !old.has(key(b)));
    const post = added.find(([, y0, , , y1]) => y0 === 0 && y1 > 1.1), kerbs = added.filter(([, y0, , , y1]) => y0 === 0 && Math.abs(y1 - 0.055) < 1e-6);
    assert.ok(post, `${kit}: no post`);
    const [x, z] = [(post[0] + post[3]) / 2, (post[2] + post[5]) / 2];
    assert.ok(now.doors.some((d) => Math.hypot(d.x + 0.5 - x, d.y + 0.5 - z) < 3), `${kit}: the lamp is not at the door`);
    const shade = added.find(([x0, y0, z0, x1, , z1]) => y0 > 1.1 && x0 <= x && x1 >= x && z0 <= z && z1 >= z && x1 - x0 > 0.1);
    assert.ok(shade && shade[1] < post[4], `${kit}: the lamp hangs in the air`);
    if (kit === "archive") assert.equal(kerbs.length, 0); else assert.ok(kerbs.length >= 4, `${kit}: ${kerbs.length} strips before what stands in a wall`);
    for (const b of kerbs) assert.ok(b[4] <= 0.06);
  }
  setAreaTokens(tokens.areaPalette);
});

test("the ends of ridges on a roof are of the roof too", () => {
  const c = planOf(4711, tokens), ends = [], S = c.relief.shades;
  for (const b of c.blocks.instances) if (b.storeys) roofRelief(b, c.plan.roofs, { size: c.size, pads: c.plan.pads }, c.relief, (corners, normal, shade, deck) => { if (shade === S.gable && normal[1] === 0) ends.push(deck); });
  assert.ok(ends.length > 50 && ends.every((deck) => deck === DECK.gable));
});

test("SCENE: the houses of the page are drawn with the tones of the tokens", async () => {
  const size = 12, { client } = await openScene({ tiles: Array.from({ length: size * size }, (_, i) => (i % size === 5 ? 1 : 4)), size, districts: { owner: new Array(size * size).fill(0), traits: [0] } }), seen = [];
  client.inspect().city.group.traverse((o) => {
    if (!o.isMesh || o.userData.role !== "mass") return;
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
    o.material.onBeforeCompile(shader); seen.push(shader);
  });
  const { roofs, day } = tokens.tone;
  assert.ok(seen.length);
  for (const { uniforms, fragmentShader } of seen) {
    assert.deepEqual(uniforms.cityTone.value.toArray(), [roofs.dark, roofs.pale, roofs.sheet, roofs.edge]); assert.deepEqual(uniforms.cityWalls.value.toArray(), [day.walls, day.roof, day.gable]);
    assert.match(fragmentShader, /diffuseColor\.rgb \*= which < 0\.34 \? cityTone\.x : which > 0\.72 \? cityTone\.y : 1\.0;/);
  }
  assert.ok(roofs.dark < 0.7 && roofs.pale > 1.3);
  // The switch of the compounds reaches the builder, or turning it on would do nothing.
  assert.match(readFileSync(new URL("../client/js/scene.js", import.meta.url), "utf8"), /setAreaTokens\(tokens\.areaPalette, tokens\.tone\?\.compounds\)/);
});

test("a dark line lies inside the band of a flat roof, and windows throw less on the street", () => {
  const lines = (t) => { const c = planOf(4711, t), { line } = tokens.tone.roofs; let n = 0; for (const b of c.blocks.instances) if (b.storeys) roofRelief(b, c.plan.roofs, { size: c.size, pads: c.plan.pads }, c.relief, (corners, normal, shade, deck) => { if (shade === line.shade && normal[1] > 0.9 && deck === DECK.edge + 0.5) n++; }); return n; };
  assert.equal(lines(only()), 0); assert.ok(lines(only("roofs")) > 100);
  const lit = (t) => lightsOf([], [{ x: 3, y: 0.3, z: 3, wall: [1, 0], wide: 0.3, warm: true }], [{ a: { x: 1, z: 1 }, c: { x: 2, z: 1 }, tone: Object.keys(tokens.dressing.depth.tones)[0], strength: 1 }], cityTokens(t, cityOf(4711, t)))[1].map((l) => l.strength), [was, now] = [lit(only()), lit(only("lamps"))];
  assert.equal(now.length, 2); now.forEach((v, i) => assert.ok(Math.abs(v - was[i] * tokens.tone.lamps.spill) < 1e-9 && v < 0.7 * was[i]));
});

test("a board keeps to the walls of its own district, takes the place of what hangs nearest, and is the last to go", () => {
  const size = 12, grand = { ...tokens.dressing.grand, board: tokens.tone.signs }, base = new Map([3, 4].map((x) => [5 * size + x, { x, y: 5, x0: x, x1: x + 1, z0: 5, z1: 5.9, h: 1.3, lot: 1, style: "commercial" }]));
  const boards = (districtAt) => heroBoards([], { size, seed: 1, road: (x, y) => y === 6, base, taken: new Set(), districtAt, small: new Set(), hues: { commercial: ["#ff0000"] }, pictures: { commercial: [0, 1] } }, grand);
  assert.equal(boards(() => 3).length, 1);
  assert.equal(boards(() => null).length, 0, "a house of commercial style outside a commercial district");
  assert.equal(boards((x) => x).length, 0, "one wall in two districts");
  const [hero] = boards(() => 3), piece = (d, more) => ({ kind: "blade", piece: `p${d}`, x: hero.x + d, z: hero.z + 0.1, ...more }), many = [3, 1, 2, 0.5, 3.5, 2.5, 1.5].map((d) => piece(d));
  const gone = beside(hero, [hero, ...many, piece(0.1, { roof: true }), piece(9)], tokens.tone.signs);
  assert.deepEqual([...gone].sort(), ["p0.5", "p1", "p1.5", "p2", "p2.5"]);
  // In a city too: what `beside` names is gone from it, and with a limit a fifth below the present one the board still hangs.
  const tight = only("signs"); tight.dressing = { ...tight.dressing, loudness: { ...tight.dressing.loudness, most: tight.dressing.loudness.most * 0.8 } };
  const was = planOf(4711, only()).plan, now = planOf(4711, only("signs")).plan, city = now.signs.find((s) => s.hero), named = beside(city, was.signs, tokens.tone.signs);
  assert.ok(named.size >= 4 && now.signs.every((s) => !named.has(s.piece)));
  assert.ok(planOf(4711, tight).plan.signs.some((s) => s.hero));
});
