// test/marks_win.test.js — marks before mood (specs/11, rule 1; D97).
//
// Every mark on every ground it can lie on: each district's paving, frontage and road, dry, damp and in rain,
// in the middle and at the rim of a lamp's pool, by day, dusk and night, all of it through the curve.
// Worked out from the tokens; debugging/dbg_neon_marks.mjs measures the same in the picture.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { rawColour, paintColour, shownColour, onScreen, colourApart, hueOf, hueApart, hexParts } from "../debugging/feel_lib.mjs";
import { lightFrom } from "../client/js/lighting.js";
import { azimuthFor, RING_DARK } from "../client/js/scene.js";
import { gradeAt, curveOf, districtsRound } from "../client/js/grade.js";
import { createCityLook, lampMap, lampFall } from "../client/js/citylook.js";
import { LINE_DARK } from "../client/js/handlayer.js";
import { json, openScene, operative, streetView } from "./feel_scene.js";

const tokens = json("client/assets/metadata/style_tokens.json"), { marks, terrain, look, lighting, lightingDay, lightingDusk } = tokens;
const HOURS = [["day", lightingDay, 0, [0, 1]], ["dusk", lightingDusk, 0.5, [0, 1]], ["night", lighting, 1, [look.wet.night, 1]]];
const LAMPS = [null, "warm", "cool"], districts = Object.entries(terrain.districtStyles);
const lampLight = (kind, part, dark) => (kind ? paintColour(look.lamps[kind][part]).map((c) => c * look.lamps[kind].strength * lampFall(part === "core" ? 1 : 0.5) * (look.lamps.day + (1 - look.lamps.day) * dark)) : [0, 0, 0]);

const GROUNDS = districts.flatMap(([name, style]) => HOURS.flatMap(([hour, light, dark, wets]) => {
  const grade = gradeAt(look.grade, { [name]: 1 }, dark), view = { light, angles: lighting, azimuth: azimuthFor(0), place: lightFrom, grade };
  return [["paving", style.paving[0]], ["frontage", style.paving[1]], ["road", terrain.tiles["1"]]].flatMap(([what, hex]) => wets.flatMap((wet) => LAMPS.flatMap((lamp) => (lamp ? ["core", "edge"] : ["none"]).map((part) => ({
    where: `${what} in ${name}, ${hour}, wet ${wet}, ${lamp ?? "no"} lamp, ${part}`, grade, dark,
    shown: shownColour(rawColour(hex, 1 - look.wet.darker * wet * 0.75), [0, 1, 0], { ...view, lamp: lampLight(lamp, part, dark) }),
  })))));
}));
const RINGS = ["agentUnseen", "agentNoticed", "agentBurned", "protected", "rival", "patrol", "patrolAlert", "patrolDown", "objective", "pinned", "ownHq", "rivalHq", "coverShop", "aimClear", "aimBlocked", "guestRuns"];
const seen = (hex, grade) => onScreen(paintColour(hex), grade);

// The edge does for a ring what no colour can: where a lamp has the mark's own colour, it stands
// against the edge, and where the ground is as dark as the edge, its colour does it.
const ENOUGH = 0.20, ALONE = 0.10;
test("every ring stands out from its dark edge or from the ground, on every ground there is", () => {
  assert.ok(GROUNDS.length > 300);
  for (const g of GROUNDS) for (const mark of RINGS) {
    const colour = seen(marks[mark], g.grade), edge = onScreen([RING_DARK, RING_DARK, RING_DARK], g.grade);
    const rim = colourApart(colour, edge), ground = colourApart(colour, g.shown);
    assert.ok(rim >= ENOUGH, `${mark} is ${rim.toFixed(3)} from its own edge`);
    // The edge has to be seen as an edge where the ring itself is lost.
    if (ground < ALONE) assert.ok(colourApart(edge, g.shown) >= ENOUGH, `${mark}, ${ground.toFixed(3)} from ${g.where}, and its edge no better`);
  }
});

test("a lamp has no mark's colour: what it throws on the ground is told from every ring about people", () => {
  for (const kind of ["warm", "cool"]) for (const part of ["core", "edge"]) for (const mark of ["agentNoticed", "agentBurned", "rival", "protected", "patrolAlert", "keyMark", "ownHq"]) {
    const light = hueOf(hexParts(look.lamps[kind][part])), m = hueOf(hexParts(marks[mark]));
    const far = colourApart(hexParts(look.lamps[kind][part]).map((c) => c * 255), hexParts(marks[mark]).map((c) => c * 255));
    assert.ok(far >= 0.08, `${kind} ${part} is ${far.toFixed(3)} from ${mark} (hues ${light.hue.toFixed(0)} and ${m.hue.toFixed(0)})`);
  }
});

test("the curve leaves every mark its hue, and any two marks as far apart as they were", () => {
  const list = ["agentUnseen", "agentNoticed", "agentBurned", "rival", "protected", "objective", "keyMark", "ownHq", "pinned"];
  for (const dark of [0, 0.5, 1]) for (const name of Object.keys(look.grade.districts)) {
    const grade = gradeAt(look.grade, { [name]: 1 }, dark), at = (m) => seen(marks[m], grade), raw = (m) => hexParts(marks[m]).map((c) => c * 255);
    for (const m of list) {
      if (hueOf(hexParts(marks[m])).saturation >= 0.3) assert.ok(hueApart(hueOf(at(m)).hue, hueOf(hexParts(marks[m])).hue) <= 5, `${m} turns by ${hueApart(hueOf(at(m)).hue, hueOf(hexParts(marks[m])).hue).toFixed(1)} degrees in ${name}, dark ${dark}`);
      for (const o of list) if (o !== m) assert.ok(colourApart(at(m), at(o)) >= 0.8 * colourApart(raw(m), raw(o)), `${m} and ${o} run together in ${name}, dark ${dark}: ${(colourApart(at(m), at(o)) / colourApart(raw(m), raw(o))).toFixed(2)}`);
    }
  }
});

test("the curve: rises everywhere, ends below white, leaves the middle alone, and full day has no colour of its own", () => {
  for (const dark of [0, 1]) {
    const grade = gradeAt(look.grade, { commercial: 1 }, dark), grey = (v) => curveOf([v, v, v], grade)[1];
    for (let v = 0, last = -1; v < 5; v += 0.01) { const now = grey(v); assert.ok(now > last && now < 1, `${v}: ${last} to ${now}`); last = now; }
  }
  const day = gradeAt(look.grade, { industrial: 0.5, compound: 0.5 }, 0), [r, g, b] = curveOf([0.2, 0.2, 0.2], day);
  assert.ok(Math.abs(r - g) < 1e-9 && Math.abs(b - g) < 1e-9);
  assert.ok(Math.abs(g - 0.2) < 0.02, `a middle grey by day becomes ${g}`);
  // Orange light far over white is still orange, and brighter than half of it.
  const lamp = (k) => curveOf(paintColour(look.lamps.warm.edge).map((c) => c * k), gradeAt(look.grade, { commercial: 1 }, 1));
  assert.ok(hueApart(hueOf(lamp(4)).hue, hueOf(lamp(0.5)).hue) < 6 && lamp(4)[0] > lamp(0.5)[0] * 1.4);
});

test("a border between districts is a slope", () => {
  const nameAt = (x) => (x < 8 ? "port" : "research");
  assert.deepEqual(districtsRound(2.5, 8.5, 16, nameAt), { port: 1 });
  let last = 0;
  for (let x = 5; x < 11; x += 0.25) {
    const w = districtsRound(x, 8.5, 16, nameAt), share = w.research ?? 0;
    assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.ok(share >= last - 1e-9 && share - last < 0.12, `from ${last} to ${share} at ${x}`);
    last = share;
  }
  assert.equal(last, 1);
  assert.deepEqual(districtsRound(-9, -9, 16, nameAt), { commercial: 1 });
});

test("the lamp map: a lamp is brightest under itself, gold there and orange at the rim, and ends at its reach", () => {
  const lamp = { x: 4.5, z: 4.5, reach: 1, ...look.lamps.warm }, { map, at } = lampMap([lamp], [], 0, 0, 9, 9), { data, width } = map.image, per = width / 9;
  assert.deepEqual(at, [0, 0, 1 / 9, 1 / 9]);
  const read = (x, z) => { const i = (Math.floor(z * per) * width + Math.floor(x * per)) * 4; return [data[i], data[i + 1], data[i + 2]].map((v) => (v / 255) ** 2); };
  const mid = read(4.5, 4.5), rim = read(5.1, 4.5);
  assert.ok(mid[0] > 5 * rim[0] && rim[0] > 0);
  assert.ok(mid[2] / mid[0] > 2 * (rim[2] / rim[0]), "the same colour in the middle and at the rim");
  assert.deepEqual(read(5.6, 4.5), [0, 0, 0]);
});

test("a lamp that blinks lights the ground in its own phase and in its own colour, and never the other's", () => {
  const lamps = [["A", false, 2], ["A", true, 5], ["B", false, 8], ["B", true, 11]].map(([blinks, cool, x]) => ({ x: x + 0.5, z: 2.5, reach: 0.9, blinks, cool, ...look.lamps[cool ? "cool" : "warm"] }));
  const { map, blink } = lampMap(lamps, [], 0, 0, 14, 5), { data, width } = blink.image, per = width / 14;
  lamps.forEach((l, k) => {
    const i = (Math.floor(l.z * per) * width + Math.floor(l.x * per)) * 4;
    assert.deepEqual([0, 1, 2, 3].map((c) => data[i + c] > 100), [0, 1, 2, 3].map((c) => c === k), `lamp ${k}`);
    assert.equal(map.image.data[i], 0, "it burns steadily as well");
  });
  const city = createCityLook(look), phase = (time) => { city.frame({ time, dark: 1, wet: 0, rain: 0, focus: { x: 0, z: 0 }, toward: { x: 0, z: 1 }, span: 4, pixel: 0.01 }); return city.uniforms.cityPhase.value.toArray(); };
  assert.deepEqual([phase(0.3), phase(0.9), phase(1.3)], [[1, 0], [0, 1], [1, 0]]);       // six ticks each, as the heads (scene.js)
});

test("SCENE: rings are drawn after the light on the ground, in their own colour, each with its edge", async () => {
  const size = 16, stage = await openScene({ tiles: new Array(size * size).fill(1), size }), found = [];
  for (let i = 0; i < 20; i++) stage.draw(streetView(size, { agents: [{ ...operative(8, 8), protectedTicks: 90 }], rivals: [{ id: 9, firmId: 1, x: 2200, y: 2200, facing: 0, state: 1, detection: 0, drawn: 0, protected: 0 }] }));
  let light = -Infinity;
  stage.scene.traverseVisible((o) => {
    if (!o.isMesh) return;
    if (o.userData.role === "glow" && o.material.blending === THREE.AdditiveBlending && !o.userData.glow) return;
    if (o.userData.glow) light = Math.max(light, o.renderOrder);
    if (o.userData.role === "hud" && o.geometry.attributes.color) found.push(o);
  });
  assert.equal(found.length, 3);
  for (const o of found) {
    assert.ok(o.material.isMeshBasicMaterial && o.material.transparent && !o.material.depthTest && o.renderOrder > light);
    const shades = new Set(Array.from(o.geometry.attributes.color.array, (v) => v.toFixed(2)));
    assert.deepEqual([...shades].sort(), [RING_DARK.toFixed(2), "1.00"]);
  }
});

test("SCENE: an aim line has a dark edge too, in the same mesh, and the line of a shot has none", async () => {
  const size = 16, tiles = new Array(size * size).fill(1), stage = await openScene({ tiles, size });
  const rival = { id: 9, firmId: 1, x: 2432, y: 2176, facing: 0, state: 1, detection: 0, drawn: 0, protected: 0 };
  const me = { ...operative(8, 8), drawn: 3, aim: [{ kind: "agent", id: 9, cellX: 9, cellY: 8, blocked: null }] }, view = streetView(size, { agents: [me], rivals: [rival] });
  const lines = () => { const out = []; stage.scene.traverseVisible((o) => { if (o.userData.role === "hud" && !o.geometry.type.startsWith("Torus") && o.scale.x > 0.5) out.push(o); }); return out; };
  for (let i = 0; i < 30; i++) stage.draw(view);
  const [line, ...more] = lines();
  assert.equal(more.length, 0);
  const { position, color } = line.geometry.attributes, wide = (dark) => Math.max(...Array.from({ length: color.count }, (_, i) => (color.getX(i) < 0.5 === dark ? Math.abs(position.getY(i)) : 0)));
  assert.ok(line.material.vertexColors && wide(true) > 1.8 * wide(false));
  assert.ok(Math.abs(color.getX(line.geometry.index.getX(0)) - LINE_DARK) < 1e-6, "the edge is drawn first");
  stage.client.shot({ type: "shotFired", agentId: 0, slot: 2, fromX: me.x, fromY: me.y, cellX: 9, cellY: 8, targetAgentId: 9, hit: 1 }, view);
  stage.draw(view);
  assert.equal(lines().filter((o) => !o.geometry.attributes.color).length, 2, "the line and its falloff (NV-5)");
});
