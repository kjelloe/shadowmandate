// test/mist.test.js — low mist, green things and shade (NV-6, S15): prettier, and nobody harder to see.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { rawColour, paintColour, shownColour, onScreen, brightnessOf, colourApart, hexParts } from "../debugging/feel_lib.mjs";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor, RING_DARK } from "../client/js/scene.js";
import { gradeAt } from "../client/js/grade.js";
import { mistMap, createCityLook } from "../client/js/citylook.js";
import { parkPlacements, setTerrainTokens, TRAIT_STYLES, HEDGE_H, SHRUB_H } from "../client/js/terrain3d.js";
import { FIGURE_HEIGHT } from "../client/js/asset_factory.js";
import { buildFoot } from "../client/js/dressing.js";
import { buildArea, setAreaTokens } from "../client/js/area3d.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { marks, terrain, look, body, lighting, lightingDay } = tokens;
setAreaTokens(tokens.areaPalette);
const linear = (hex) => paintColour(hex), mostOf = (share, dark, rain) => share * (look.mist.byDay + (1 - look.mist.byDay) * dark) * (1 + (look.mist.inRain - 1) * rain);
const GROUNDS = { port: [["paving", terrain.districtStyles.port.paving[0]], ["frontage", terrain.districtStyles.port.paving[1]], ["road", terrain.tiles["1"]], ["open", terrain.tiles["0"]]],
  residential: [["lawn", terrain.districtStyles.residential.park.lawn], ["path", terrain.districtStyles.residential.park.path], ["paving", terrain.districtStyles.residential.paving[0]], ["road", terrain.tiles["1"]]],
  // The one place with mist in it is the cold store.
  compound: ["floor_hall", "floor_room", "floor_goal"].map((k) => [k, tokens.areaPalette.interiors.coldstore[k]]) };

// As thick as it lies in the middle of a hall, where each cell has its neighbours' share too.
const INDOORS = Math.max(...mistMap(() => look.mist.indoors, 5, 5).image.data.filter((_, i) => i % 4 === 0)) / 255;

test("in the thickest mist a man stands out as much as without it, and every ring still stands out", () => {
  for (const [place, grounds] of Object.entries(GROUNDS)) for (const [hour, light, dark] of [["night", lighting, 1], ["day", lightingDay, 0]]) for (const rain of [0, 1]) {
    if (place === "compound" && rain) continue;
    const share = place === "compound" ? INDOORS : mostOf(look.mist[{ port: "port", residential: "park" }[place]], dark, rain), grade = gradeAt(look.grade, { [place]: 1 }, dark), view = { light, angles: lighting, azimuth: azimuthFor(0), place: lightFrom };
    assert.ok(share < 0.85, `${place}: ${share}`);
    const wet = 1 - look.wet.darker * (rain ? 1 : look.wet.night * dark) * 0.75, coat = brightnessOf(shownColour(paintColour(body.coat), [1, 0, 0], { ...view, grade }));
    for (const [what, hex] of grounds) {
      // The ground as light, before the curve; then the mist over it, as in the shader.
      const lit = shownColour(rawColour(hex, wet), [0, 1, 0], view).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
      const tone = place === "compound" ? lit.map((c) => c * look.mist.indoorsLift) : linear(dark ? look.mist.night : look.mist.day), clear = onScreen(lit, grade), misty = onScreen(lit.map((c, i) => c + (tone[i] - c) * share), grade), where = `${what}, ${place}, ${hour}, rain ${rain}`;
      assert.ok(brightnessOf(misty) >= brightnessOf(clear) - 1 && brightnessOf(misty) - coat >= Math.min(40, brightnessOf(clear) - coat), `${where}: the ground goes from ${brightnessOf(clear).toFixed(0)} to ${brightnessOf(misty).toFixed(0)}, the coat has ${coat.toFixed(0)}`);
      // Never paler than dry paving, on which every mark has to stand out anyway: mist asks nothing new of a ring.
      const paving = brightnessOf(shownColour(rawColour((terrain.districtStyles[place] ?? terrain.districtStyles.research).paving[0]), [0, 1, 0], { ...view, grade }));
      assert.ok(brightnessOf(misty) <= Math.max(paving, brightnessOf(clear)) + 2, `${where}: ${brightnessOf(misty).toFixed(0)}, dry paving ${paving.toFixed(0)}`);
      for (const mark of ["agentUnseen", "agentNoticed", "agentBurned", "protected", "rival", "patrol", "patrolAlert", "patrolDown", "objective", "aimClear"]) {
        const ring = onScreen(paintColour(marks[mark]), grade), edge = onScreen([RING_DARK, RING_DARK, RING_DARK], grade);
        assert.ok(colourApart(ring, misty) >= 0.10 || colourApart(edge, misty) >= 0.20, `${mark} on ${where}`);
      }
    }
  }
});

test("mist is in the shaders of the ground, of walls and of parks, and in nobody's; it has no edge", () => {
  const city = createCityLook(look), shaderOf = (surface, more) => { const m = new THREE.MeshLambertMaterial(), s = { ...THREE.ShaderLib.lambert, uniforms: {} }; city.patch(m, surface, more); m.onBeforeCompile(s); return s.fragmentShader; };
  for (const [surface, more] of [["ground"], ["mass"], ["thing", { mist: true }]]) assert.match(shaderOf(surface, more), /vMist > 0\.004/);
  assert.doesNotMatch(shaderOf("thing"), /vMist/, "cars and stalls stand in it, not under it");
  // One misty cell among clear ones: full at most in its middle, and a slope to nothing over two cells.
  const { data } = mistMap((x, z) => (x === 4 && z === 4 ? 1 : 0), 9, 9).image, at = (x, z) => data[(z * 9 + x) * 4];
  assert.ok(at(4, 4) > at(5, 4) && at(5, 4) > at(5, 5) && at(5, 5) > 0 && at(6, 4) === 0);
  assert.equal(mistMap(() => 1, 5, 5).image.data[(2 * 5 + 2) * 4], 255);
});

test("SCENE: mist lies in the port and in parks, and none in shopping streets; it and the leaves stand still where they should", async () => {
  const size = 16, tiles = Array.from({ length: size * size }, (_, i) => (Math.floor(i / size) === 8 ? 1 : 0)), stageOf = async (trait) => {
    const stage = await openScene({ tiles, size, districts: { owner: new Array(size * size).fill(0), traits: [TRAIT_STYLES.indexOf(trait)] } });
    stage.client.stage({ hour: { dark: 1, dusk: 0 }, rain: 0 });
    for (let i = 0; i < 40; i++) stage.draw(streetView(size, { agents: [operative(8, 8)] }));
    return stage.client.inspect().city.look.uniforms;
  };
  const most = (u) => Math.max(...u.cityMist.value.image.data.filter((_, i) => i % 4 === 0)) / 255;
  assert.ok(Math.abs(most(await stageOf("port")) - look.mist.port) < 0.31 && most(await stageOf("residential")) > 0.3);
  assert.equal(most(await stageOf("commercial")), 0);
  const low = await openScene({ tiles, size, districts: { owner: new Array(size * size).fill(0), traits: [TRAIT_STYLES.indexOf("port")] } }), there = (level) => { low.client.setQuality(level); low.draw(streetView(size)); return low.client.inspect().city.look.uniforms.cityMistTone.value.w > 0; };
  assert.deepEqual(["high", "medium", "low"].map(there), [true, true, false]);
  const city = createCityLook(look), frame = { time: 40, dark: 1, wet: 0, rain: 0, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01 };
  city.mistOf(mistMap(() => 1, 2, 2));
  city.frame(frame);
  assert.equal(city.uniforms.cityMistTone.value.w, 1);
  assert.ok(city.uniforms.cityFlow.value > 0);
  city.frame({ ...frame, still: true });
  assert.equal(city.uniforms.cityFlow.value, 0, "banks drift and leaves sway by this clock alone");
  const leaves = new THREE.MeshLambertMaterial(), shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
  city.patch(leaves, "thing", { mist: true }); leaves.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /transformed\.xz \+= citySway\(transformed, pale\)/);
  assert.match(shader.vertexShader, /cityFlow/);
  assert.doesNotMatch(shader.vertexShader, /cityTime/, "another clock, which does not stop");
});

test("shrubs and hedges hide nobody: low, at the edge of their cell, and with a way through", () => {
  setTerrainTokens(terrain);
  const size = 24, tiles = new Array(size * size).fill(0).map((_, i) => (i % size % 8 === 0 ? 1 : 0)), parks = parkPlacements(tiles, size, 4711, { owner: new Array(size * size).fill(0), traits: [TRAIT_STYLES.indexOf("residential")] });
  assert.ok(parks.some((p) => p.shrubs.length) && parks.some((p) => p.hedges.length));
  assert.ok(Math.max(HEDGE_H, SHRUB_H * 1.2) < FIGURE_HEIGHT * tokens.scale.figure * 0.55, "as high as a man's middle");
  for (const p of parks) {
    // Seen at 45 degrees, a thing hides the ground behind it as far as it is high: never as far as where somebody stands.
    for (const b of p.shrubs) assert.ok(Math.hypot(b.dx, b.dz) - 0.09 - SHRUB_H * b.s > 0.2, `a shrub at ${b.dx},${b.dz}`);
    for (const h of p.hedges) assert.notEqual(tiles[(p.y + h.ez) * size + p.x + h.ex], 0, "a hedge across the middle of a park");
  }
});

test("shade under what stands about is part of the one mesh under the walls, soft and turned with the thing", () => {
  const cfg = look.foot_shade, foot = (things) => buildFoot([], [], 8, () => 0, cfg, things);
  assert.equal(foot([{ kind: "nothing we know", x: 1, z: 1 }]), null);
  const mesh = foot([{ kind: "bin", x: 2, z: 3, turn: 0 }, { kind: "stall", x: 5, z: 3, turn: Math.PI / 2 }]), { position, uv } = mesh.geometry.attributes;
  assert.equal(position.count, 16);
  const reach = (from, axis) => { const v = Array.from({ length: 8 }, (_, i) => position.array[(from + i) * 3 + axis]); return Math.max(...v) - Math.min(...v); };
  assert.ok(reach(8, 2) > reach(8, 0) * 1.5, "the stall was turned and its shade was not");
  for (let i = 4; i < 8; i++) assert.equal(uv.getY(i), 0, "it ends in nothing");
  assert.ok(reach(0, 0) < 0.2, "no wider than a bin and a little");
});

test("the mist of a compound has the colour of its floor by day and by night, and that of the street has its own", () => {
  const set = [], group = buildArea({ id: 0, width: 3, height: 3, tiles: new Array(9).fill(0), template: 0 }, 0, 0, { look });
  group.traverse((o) => { if (!o.isMesh || !o.material.vertexColors) return; const s = { ...THREE.ShaderLib.lambert, uniforms: {} }; o.material.onBeforeCompile(s); if (s.uniforms.cityMistOwn) set.push(s); });
  assert.ok(set.length);
  group.userData.frame({ tick: 40, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01, tilt: 0.8 });
  for (const s of set) assert.equal(s.uniforms.cityMistOwn.value, look.mist.indoorsLift);
  // The scene lights the floor by the hour, the mist is so many times that light: it can be no other colour.
  const ground = set.find((s) => /cityLampHere = cityLampLight/.test(s.fragmentShader));
  assert.match(ground.fragmentShader, /cityMistOwn > 0\.0 \? max\(outgoingLight - diffuseColor\.rgb \* cityLampHere, vec3\(0\.0\)\) \* cityMistOwn : cityMistTone\.rgb/);
  const street = createCityLook(look); street.frame({ time: 1, dark: 1, wet: 0, rain: 0, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01 });
  assert.equal(street.uniforms.cityMistOwn.value, 0);
});
