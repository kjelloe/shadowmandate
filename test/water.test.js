// test/water.test.js — water looks like water (CV-4; specs/14; S15 "Water").
//
// It lies lower than its shore, dark, in one colour of its own on every surface that shows it, moves slowly, holds
// the lamps near it, and is no ground anybody would try to walk on.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { rawColour, paintColour, shownColour, onScreen, brightnessOf, colourApart } from "../debugging/feel_lib.mjs";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor, RING_DARK } from "../client/js/scene.js";
import { gradeAt } from "../client/js/grade.js";
import { buildGround, setTerrainTokens, createSurface, surfaceHeightAt, WATER_PAVED } from "../client/js/terrain3d.js";
import { splitMesh } from "../client/js/bake.js";
import { createCityLook, mistMap } from "../client/js/citylook.js";
import { createGlow } from "../client/js/glow.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { terrain, look, lighting, lightingDay, lightingDusk, marks } = tokens, { water } = terrain;
setTerrainTokens(terrain);
const SIZE = 9, WET = 10;
// A pool of one cell, a bend of three, and a pair that touch at a corner only.
const PLACES = { one: [[4, 4]], bend: [[3, 4], [4, 4], [4, 5]], corner: [[3, 3], [4, 4]], square: [[3, 3], [4, 3], [3, 4], [4, 4]] };
const map = (cells, ground = 0) => { const tiles = new Array(SIZE * SIZE).fill(ground); for (const [x, y] of cells) tiles[y * SIZE + x] = WET; return tiles; };
const trianglesOf = (mesh) => { const { position, normal, paving, color } = mesh.geometry.attributes, { array } = mesh.geometry.index, out = []; for (let i = 0; i < array.length; i += 3) { const v = [0, 1, 2].map((k) => array[i + k]); out.push({ at: v.map((k) => [position.getX(k), position.getY(k), position.getZ(k)]), up: normal.getY(v[0]), paved: v.map((k) => paving.getX(k)), color: v.map((k) => [color.getX(k), color.getY(k), color.getZ(k)]) }); } return out; };
const sum = (l) => l.reduce((a, b) => a + b, 0), areaOf = ({ at: [a, b, c] }) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;

test("water lies flat, deeper than its shore, inside a pale edge that stands up wherever there is land beside it", () => {
  for (const [name, cells] of Object.entries(PLACES)) {
    const all = trianglesOf(buildGround(map(cells), SIZE, 7)), wet = all.filter((t) => t.paved[0] === WATER_PAVED);
    assert.ok(wet.length && wet.every((t) => t.paved.every((p) => p === WATER_PAVED) && t.at.every((p) => Math.abs(p[1] - water.level) < 1e-6)), name);
    assert.ok(water.level <= -0.05, "no lower than a puddle");
    // Every part of a water cell is water or edge, and the whole map is covered once.
    assert.ok(Math.abs(sum(all.filter((t) => t.up > 0.5).map(areaOf)) - SIZE * SIZE) < 1e-6, `${name}: ${sum(all.filter((t) => t.up > 0.5).map(areaOf))}`);
    const isWet = (x, z) => cells.some(([cx, cy]) => cx === Math.floor(x) && cy === Math.floor(z));
    for (const t of wet) for (const [x, , z] of t.at) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(isWet(x + dx * (water.wide - 0.002), z + dz * (water.wide - 0.002)), `${name}: water without an edge at ${x},${z}`);
  }
  const pair = trianglesOf(buildGround(map(PLACES.square), SIZE, 7)).filter((t) => t.paved[0] === WATER_PAVED);
  assert.ok(Math.abs(sum(pair.map(areaOf)) - (2 - 2 * water.wide) ** 2) < 1e-6, "four cells are one basin");
});

test("a wall closes every step from the edge down to the water, and the shore is no slope into it", () => {
  const tiles = map(PLACES.bend), mesh = buildGround(tiles, SIZE, 7), ray = new THREE.Raycaster(), surface = createSurface(tiles, SIZE, 7);
  mesh.updateMatrixWorld(true);
  // Looked at as the four views look, nothing behind it shows through.
  for (let q = 0; q < 4; q++) for (let u = 2.6; u < 5.4; u += 0.07) for (let v = 3.6; v < 6.4; v += 0.07) {
    const az = azimuthFor(q), away = new THREE.Vector3(Math.sin(az), 1, Math.cos(az)).normalize();
    ray.set(new THREE.Vector3(u, water.level + 0.01, v).addScaledVector(away, 5), away.clone().negate());
    const hit = ray.intersectObject(mesh, false)[0];
    assert.ok(hit && hit.point.y > water.level - 0.01, `a hole at ${u.toFixed(2)},${v.toFixed(2)}`);
  }
  for (const [x, z] of [[2.9, 4.5], [4.5, 3.95], [5.05, 5.5]]) assert.ok(surfaceHeightAt(surface, x, z) > -0.03, "the shore sinks");
  assert.ok(Math.abs(surfaceHeightAt(surface, 4.5, 4.5) - water.level) < 1e-6);
  assert.ok(surfaceHeightAt(surface, 4.5, 4.02) > 0, "the edge stands up");
});

test("what surfaceHeightAt says of water, edge and shore is what is drawn", () => {
  const tiles = map(PLACES.bend, 8), mesh = buildGround(tiles, SIZE, 11), surface = createSurface(tiles, SIZE, 11), ray = new THREE.Raycaster();
  mesh.updateMatrixWorld(true);
  for (let u = 2.03; u < 6; u += 0.11) for (let v = 3.03; v < 7; v += 0.11) {
    ray.set(new THREE.Vector3(u, 5, v), new THREE.Vector3(0, -1, 0));
    assert.ok(Math.abs(ray.intersectObject(mesh, false)[0].point.y - surfaceHeightAt(surface, u, v)) < 1e-4, `${u.toFixed(2)},${v.toFixed(2)}`);
  }
});

test("no colour of the water runs into the ground beside it, it costs no mesh, and cutting the map up keeps it whole", () => {
  const near = trianglesOf(buildGround(map(PLACES.one), SIZE, 7)).filter((t) => t.paved[0] === -1), want = rawColour(terrain.tiles["0"]);
  for (const t of near) for (const c of t.color) c.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, "the shore has the water's colour"));
  const group = new THREE.Group(), mesh = buildGround(map(PLACES.bend), SIZE, 7), before = trianglesOf(mesh).length;
  assert.ok(mesh.isMesh); group.add(mesh);
  const parts = splitMesh(mesh, 4);
  assert.equal(sum(parts.map((p) => p.geometry.index.count / 3)), before);
  assert.equal(new Set(parts.map((p) => p.material)).size, 1);
});

// As the shader draws it, without the glints that come and go: its own colour under the hour's light, never lit by the lamps as a floor is.
const HOURS = [["day", lightingDay, 0, [0, 1]], ["dusk", lightingDusk, 0.5, [0, 1]], ["night", lighting, 1, [look.wet.night, 1]]];
const KINDS = Object.entries(terrain.districtStyles);
test("water is told from dry and from wet ground by its darkness and its colour, at every hour and in rain; its edge from both", () => {
  for (const [hour, light, dark, wets] of HOURS) for (const [kind, style] of KINDS) {
    const view = { light, angles: lighting, azimuth: azimuthFor(0), place: lightFrom, grade: gradeAt(look.grade, { [kind]: 1 }, dark) }, on = (hex, k = 1) => shownColour(rawColour(hex, k), [0, 1, 0], view);
    const pool = on(terrain.tiles["10"]), rim = on(water.rim);
    for (const wet of wets) {
      const damp = 1 - look.wet.darker * wet * 0.75;
      for (const [what, hex] of [["road", terrain.tiles["1"]], ["open ground", terrain.tiles["0"]], ["paving", style.paving[0]], ["yard", terrain.tiles["8"]]]) {
        const ground = on(hex, damp), where = `${what}, ${kind}, ${hour}, wet ${wet}`;
        assert.ok(colourApart(pool, ground) >= 0.04, `water and ${where}: ${colourApart(pool, ground).toFixed(3)}`);
        assert.ok(brightnessOf(pool) < brightnessOf(ground), `lighter than ${where}`);
      }
    }
    assert.ok(brightnessOf(rim) - brightnessOf(pool) >= 25, `${kind}, ${hour}: the edge ${brightnessOf(rim).toFixed(0)}, the water ${brightnessOf(pool).toFixed(0)}`);
    // A mark that reaches over it from the cell beside it.
    const edge = onScreen([RING_DARK, RING_DARK, RING_DARK], view.grade);
    for (const mark of ["agentUnseen", "agentNoticed", "agentBurned", "protected", "rival", "patrol", "patrolAlert", "objective", "pinned", "ownHq"]) assert.ok(colourApart(onScreen(paintColour(marks[mark]), view.grade), pool) >= 0.10 || colourApart(edge, pool) >= 0.20, `${mark} is lost on water, ${hour}`);
  }
});

const shaderOf = (surface = "ground") => { const city = createCityLook(look), m = new THREE.MeshLambertMaterial(), s = { ...THREE.ShaderLib.lambert, uniforms: {} }; city.patch(m, surface); m.onBeforeCompile(s); return s; };
test("it moves by the clock that stands still under reduced motion, on every level, and takes no light as a floor", () => {
  const { fragmentShader } = shaderOf(), from = fragmentShader.indexOf("if (vPaving < -1.5)"), part = fragmentShader.slice(from, fragmentShader.indexOf("} else {", from));
  assert.ok(from > 0 && part.length > 200);
  assert.match(part, /cityFlow/);
  assert.doesNotMatch(part, /cityTime(?!\w)(?!, )/, "another clock, which does not stop");
  assert.match(part, /cityLampLight\(at - cityFocus\.zw/, "the lamps lie in it toward the camera");
  assert.match(part, /totalEmissiveRadiance \+= lamps \* cityPool\.w \* strokes \* cityNight/, "their light is added");
  assert.match(part, /falls = cityRain \*[^;]*cityDrops;\s*if \(falls > 0\.0\) totalEmissiveRadiance \+= [^;]*cityRipple/, "rain falls into it");
  assert.match(fragmentShader, /\(vPaving < -1\.5 \? 0\.\d+ : 1\.0\)/, "mist is thinner over it");
  assert.doesNotMatch(part, /cityLampHere = cityLampLight/, "a pool of lamp light on it is a floor");
});

test("a light mirrored in water has no joints of slabs in it, and beside it the ground has them as before", () => {
  const cells = mistMap(() => 0, 4, 4, (x, z) => x === 1 && z === 2).image.data;
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => cells[i * 4 + 1]), Array.from({ length: 16 }, (_, i) => (i === 9 ? 255 : 0)));
  const waterMap = mistMap(() => 0, 4, 4, () => true), glow = createGlow([{ x: 1, y: 0.4, z: 1, color: "#FFFFFF", strength: 1, radius: 0.1, floor: 0 }], look.glow, new THREE.Texture(), { water: waterMap });
  assert.equal(glow.uniforms.glowWater.value, waterMap);
  assert.match(glow.parts.mirror.material.fragmentShader, /texelFetch\(glowWater, ivec2\(floor\(world\)\), 0\)\.g/);
  assert.ok(createGlow([], look.glow, new THREE.Texture()).uniforms.glowWater.value.isTexture, "without a map there is no water");
});

test("SCENE: the radar has the water's own colour, the city draws it, and no draw call more than without", async () => {
  const size = 16, tiles = Array.from({ length: size * size }, (_, i) => (Math.floor(i / size) === 8 ? 1 : 0)), pool = tiles.slice();
  for (const [x, y] of [[7, 9], [8, 9], [8, 10]]) pool[y * size + x] = WET;
  const count = async (t) => { const stage = await openScene({ tiles: t, size, districts: { owner: new Array(size * size).fill(0), traits: [5] } }); for (let i = 0; i < 5; i++) stage.draw(streetView(size, { agents: [operative(8, 8)] })); let meshes = 0; const { city } = stage.client.inspect(); city.group.traverse((o) => { if (o.isMesh && o.userData.role === "ground") meshes++; }); return { meshes, city }; };
  const [dry, wet] = [await count(tiles), await count(pool)];
  assert.equal(wet.meshes, dry.meshes);
  const colours = []; wet.city.group.traverse((o) => { if (o.userData.role === "ground") for (const t of trianglesOf(o)) if (t.paved[0] === WATER_PAVED) colours.push(...t.color); });
  assert.ok(colours.length > 0);
  const [r, g, b] = rawColour(terrain.tiles["10"]);
  for (const c of colours) assert.ok(Math.abs(c[0] - r) < 1e-6 && Math.abs(c[1] - g) < 1e-6 && Math.abs(c[2] - b) < 1e-6, "another colour than the radar's token");
  // The lights of the city are told where that water is: signs, windows, and whatever moves.
  const { glow, light } = wet.city, green = (t) => Array.from({ length: size * size }, (_, i) => (t.value.image.data[i * 4 + 1] ? i : -1)).filter((i) => i >= 0), cells = pool.flatMap((t, i) => (t === WET ? [i] : []));
  assert.equal(glow.uniforms.glowWater.value.image.width, size); assert.deepEqual(green(glow.uniforms.glowWater), cells);
  const sprite = []; light.mesh.traverse((o) => { if (o.material?.uniforms?.glowWater) sprite.push(o.material.uniforms.glowWater); });
  assert.ok(sprite.length > 0); for (const u of sprite) { assert.equal(u.value.image.width, size); assert.deepEqual(green(u), cells); }
});
