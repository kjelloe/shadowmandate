// test/wet_ground.test.js — damp nights, and what stands in the ground (NV-2, D97/Q188, S15).

import { test } from "node:test";
import assert from "node:assert/strict";
import { json, openScene, operative, streetView } from "./feel_scene.js";
import { TRAIT_STYLES } from "../client/js/terrain3d.js";
import { createSprites } from "../client/js/glow.js";
import { createCityLook } from "../client/js/citylook.js";
import { KITS } from "../client/js/interior.js";
import { litWindows } from "../client/js/cityscape.js";

const SIZE = 24, tokens = json("client/assets/metadata/style_tokens.json"), { look } = tokens;
const crossing = () => Array.from({ length: SIZE * SIZE }, (_, i) => (i % SIZE % 6 === 3 || Math.floor(i / SIZE) % 6 === 3 ? 1 : 4));
const shops = { owner: new Array(SIZE * SIZE).fill(0), traits: [TRAIT_STYLES.indexOf("commercial")] };
const stageAt = async () => { const stage = await openScene({ tiles: crossing(), size: SIZE, districts: shops }); stage.client.setQuality("high"); return stage; };
const settle = (stage, hour, rain = 0) => { stage.client.stage({ hour, rain }); for (let i = 0; i < 80; i++) stage.draw(streetView(SIZE, { tick: 400 + i, agents: [operative(9, 9)] }), 0.25); };
const NIGHT = { dark: 1, dusk: 0 }, DAY = { dark: 0, dusk: 0 };

test("SCENE: every night is damp, every dry day is dry, and rain is wetter than both", async () => {
  const stage = await stageAt(), { city } = stage.client.inspect(), wet = () => [city.look.uniforms.cityWet.value, city.glow.uniforms.glowWet.value];
  settle(stage, NIGHT);
  for (const w of wet()) assert.ok(w > 0.5 && w < 0.62, `a dry night at ${w}`);       // under the 0.62 where puddles begin
  assert.ok(city.glow.parts.mirror.visible);
  settle(stage, DAY);
  for (const w of wet()) assert.ok(w < 0.01, `a dry day at ${w}`);
  assert.ok(!city.glow.parts.mirror.visible, "nothing is mirrored in dry ground, and nothing drawn for it");
  settle(stage, NIGHT, 1);
  for (const w of wet()) assert.equal(w, 1);
});

test("SCENE: what shines in the water before a wall is a lit window of that very wall; all reflections are one mesh", async () => {
  const stage = await stageAt(), { city } = stage.client.inspect(), { parts } = city.glow, { terrain } = tokens;
  assert.ok(city.windows.length > 20, `${city.windows.length} lit windows`);
  // The same windows from the other side: the walls' own pictures.
  const walls = [];
  city.group.traverse((o) => { if (o.userData.role === "mass" && o.material.emissiveMap) walls.push(o.material.emissiveMap.image); });
  for (const { pane: [u, v], y } of city.windows) {
    const { data, width } = walls[0], slot = width / 16, i = (((v % 16) * slot + slot / 2) * width + (u % 16) * slot + slot / 2 - 3) * 4;
    assert.equal(data[i + 3], 255, `the window ${u},${v} is dark`);
    assert.ok(y > terrain.facade.storey && y < 3 * terrain.facade.storey);
  }
  const { glowAt, glowPool } = parts.mirror.geometry.attributes, rooms = Array.from({ length: parts.mirror.userData.all }, (_, i) => i).filter((i) => glowPool.array[i * 2] < 0);
  const nameOf = ({ x, y, z, pane }) => [x, y, z, ...pane].map((n) => Math.fround(n).toFixed(3)).join();
  assert.deepEqual(rooms.map((i) => nameOf({ x: glowAt.array[i * 4], y: glowAt.array[i * 4 + 1], z: glowAt.array[i * 4 + 2], pane: [-1 - glowPool.array[i * 2], glowPool.array[i * 2 + 1]] })).sort(), city.windows.map(nameOf).sort());
  for (const name of ["halo", "wash", "spill"]) { const { array } = parts[name].geometry.attributes.glowPool; for (let i = 0; i < array.length; i += 2) assert.ok(array[i] >= 0, `a room has a ${name}`); }
  assert.match(parts.mirror.material.vertexShader, /roomLight\(vec2\(-1\.0 - glowPool/);
  assert.equal(city.glow.group.children.length, 4);
});

test("SCENE: a city without lit windows has none in the water and no light before its walls", () => {
  const dark = { geometry: { attributes: {} }, material: {} };
  assert.deepEqual(litWindows([dark], [], 0, 0.22), []);
});

test("SCENE: below the highest level the ground looks once for the lamps, on it twice", async () => {
  const stage = await stageAt(), { city } = stage.client.inspect(), rich = (level) => { stage.client.setQuality(level); stage.draw(streetView(SIZE)); return [city.look.uniforms.cityRich.value, city.glow.uniforms.glowRich.value]; };
  assert.deepEqual([rich("high"), rich("medium"), rich("low")], [[1, 1], [0, 0], [0, 0]]);
});

test("SCENE: a car's lamps are drawn out toward the camera in all four views, at night on damp ground only", async () => {
  const stage = await stageAt(), { city } = stage.client.inspect(), found = () => {
    const g = city.light.mesh.geometry, at = g.attributes.sprite_at.array, shape = g.attributes.sprite_shape.array;
    return Array.from({ length: city.light.count }, (_, i) => ({ x: at[i * 3], z: at[i * 3 + 2], turn: shape[i * 4 + 2], long: shape[i * 4 + 1], kind: shape[i * 4 + 3] })).filter((s) => s.kind >= 4);
  };
  for (let quarter = 0; quarter < 4; quarter++) {
    settle(stage, NIGHT);
    const { camera } = stage.client.inspect(), e = camera.matrixWorld.elements, turn = Math.atan2(e[8], e[10]), streaks = found();
    assert.ok(streaks.length >= 4 && streaks.length % 4 === 0, `view ${quarter}: ${streaks.length} streaks`);
    for (const s of streaks) assert.ok(Math.abs(Math.sin(s.turn - turn)) < 0.02 && Math.cos(s.turn - turn) > 0.99, `view ${quarter}: turned ${s.turn}, the camera ${turn}`);
    assert.ok(Math.abs(city.light.mesh.material.uniforms.glowToward.value.x - Math.sin(turn)) < 0.02);
    stage.client.rotateBy(1);
  }
  settle(stage, DAY);
  assert.equal(found().length, 0);
});

test("a batch without the noise has none of it in its shader; the other two kinds of sprite are read as ever", () => {
  assert.doesNotMatch(createSprites(4).mesh.material.fragmentShader, /ragged/);
  const wet = createSprites(4, { noise: {} });
  assert.match(wet.mesh.material.fragmentShader, /vWet > 0\.5/);
  wet.push(0, 0, 0, "#ffffff", 1, 1, 1, 0, { flat: true, hard: true }); wet.push(0, 0, 0, "#ffffff", 1, 1, 1, 0, { flat: true, wet: true });
  assert.deepEqual([3, 7].map((i) => wet.mesh.geometry.attributes.sprite_shape.array[i]), [3, 5]);
});

test("under reduced motion no water runs down a wall", () => {
  const city = createCityLook(look), frame = { time: 12, dark: 1, wet: 1, rain: 1, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01 };
  city.frame(frame);
  assert.equal(city.uniforms.cityFlow.value, 12);
  city.frame({ ...frame, still: true });
  assert.equal(city.uniforms.cityFlow.value, 0);
});

test("a compound's floor is damp, and a lamp on the far side of a wall leaves no light in the hole that opens in it", async () => {
  const { createGlow } = await import("../client/js/glow.js"), lamp = { x: 1, y: 0.6, z: 1, color: "#ffffff", radius: 0.2, strength: 1, wall: [0, 1], floor: 0 };
  const facing = /shine\(\) \* step\(0\.0, dot\(glowWall\.xy, glowToward\)\)/, halo = (flat) => createGlow([lamp], look.glow, null, { flat }).parts.halo.material.vertexShader;
  assert.match(halo(true), facing);
  assert.doesNotMatch(halo(false), facing, "a sign stands out from its wall and is seen from both sides");
  for (const [name, { wet }] of Object.entries(KITS)) assert.ok(wet < 0.62, `puddles in a ${name}`);
});
